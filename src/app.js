import * as T from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { PRELUDE_STAGES, CHAPTERS, ORGANS, ABXY_META } from './narrative.js'
import { acoustic } from './audio.js'
import { GenerativeStage } from './generative.js'

const $ = s => document.querySelector(s)
const PI = Math.PI
const TAU = PI * 2
const V = T.Vector3
const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v))

const stageEl = $('#stage')
const bgCanvas = $('#bg-canvas')
const glCanvas = $('#gl-canvas')
const fxCanvas = $('#fx-canvas')
const preludeStageEl = $('#prelude-stage')
const preludeTrackEl = $('#prelude-track')
const editorialEl = $('#editorial')
const dockEl = $('#instrument-dock')
const bladeEl = $('#xray-blade')
const railTicksEl = $('#rail-ticks')
const railLabelEl = $('#rail-label')
const btnPrev = $('#btn-prev')
const btnNext = $('#btn-next')
const homeBtn = $('#mark-home')
const audioBtn = $('#audio-toggle')
const audioIcon = $('#audio-icon')
const studioBar = $('#studio-bar')
const studioExplodeBtn = $('#studio-explode-btn')
const loaderEl = $('#loader')

const gen = new GenerativeStage(bgCanvas, fxCanvas)
const motion = !matchMedia('(prefers-reduced-motion: reduce)').matches

// ============================================================================
// APPLICATION & NARRATIVE STATE
// ============================================================================
let actIdx = 0
let beatIdx = 0
let studioMode = false

let w = window.innerWidth
let h = window.innerHeight
let ratio = Math.min(window.devicePixelRatio || 1, 1.75)
let phone = false

// Per-act interactive state
let demoPad = false
let peekFrontInGrip = false
let organIndex = 0
let bladeFrac = 0.54
let bladeTarget = 0.54
let explodeTarget = 0.90
let explodeCurrent = 0
let studioExploded = false

// Hardware input & damped physics state
const input = { x: 0, y: 0, lt: 0, rt: 0, btn: '', bumper: '', dx: 0, dy: 0 }
const ease = { x: 0, y: 0, lt: 0, rt: 0, dx: 0, dy: 0 }
let rightStick = false
let clearBtnTimer = null
let clearBumperTimer = null
const pointer = { x: -999, y: -999, nx: 0, ny: 0 }

let liveRangeSync = null
let liveVectorEl = null
let liveOrganBrief = null
let organButtons = []
let userInteractedAct = false
let idlePulseClock = 0
let idleKeyIdx = 0

// 3D Stage, Exact Local Pivots & Animation State
let renderer, world, cam, model, mixer, track
let ready = false
let clock = 0
let lastTs = 0
let manualX = 0
let manualY = 0
let zoom = 1
let scale = 1
const ori = new T.Quaternion()
const pan = new V()
const pivot = new V(0, -0.014, 0.003)
const byName = {}
const basePose = {}
const localPivots = {
  center: new V(0, -0.014, 0.003),
  sticksTop: new V(0, 0.004, -0.014),
  stickRZone: new V(0.032, 0.004, 0.002),
  abxy: new V(0.044, 0.004, -0.016),
  dpad: new V(-0.024, 0.004, 0.006),
  shouldersAll: new V(0, -0.014, -0.044),
  shoulderR: new V(0.040, -0.018, -0.043),
  rearGripR: new V(0.052, -0.022, 0.014)
}
const materials = []
const pickables = []
const xrayLines = []
const limeColor = new T.Color(0xaaff5c)

// ============================================================================
// ACT 00 CONTINUOUS SCROLL-REVEAL PRELUDE RIVER
// ============================================================================
function formatParagraph(text) {
  return text
    .split('\n')
    .map(line => line.replace(/([。！？])$/, '<span class="hang-punc">$1</span>'))
    .join('<br>')
}

const preludeBlocks = PRELUDE_STAGES.map((stage, idx) => {
  const el = document.createElement('article')
  el.className = 'prelude-block'
  const titleHtml = stage.isHero
    ? `<h1 class="beat-hero">${stage.title}<i></i></h1>`
    : `<h2 class="beat-title">${stage.title}</h2>`
  const bodyList = stage.paragraphs || [stage.body]
  const bodyHtml = bodyList.map(p => `<p class="beat-p">${formatParagraph(p)}</p>`).join('')
  el.innerHTML = `
    <div class="beat-eyebrow">${stage.eyebrow}</div>
    ${titleHtml}
    ${bodyHtml}
  `
  if (stage.cta) {
    const row = document.createElement('div')
    row.className = 'inline-actions'
    const btn = makeButton(`${stage.cta} <span aria-hidden="true">→</span>`, 'primary-cta', () => goTo(1, 0))
    row.appendChild(btn)
    el.appendChild(row)
  }
  preludeTrackEl.appendChild(el)
  return el
})

function syncPreludeScroll() {
  if (CHAPTERS[actIdx].id !== 'prelude') return
  preludeBlocks.forEach((el, i) => {
    el.classList.toggle('is-far-past', i < beatIdx - 1)
    el.classList.toggle('is-past', i === beatIdx - 1)
    el.classList.toggle('is-current', i === beatIdx)
  })
  const active = preludeBlocks[beatIdx]
  if (!active) return
  const stageH = preludeStageEl.clientHeight || h * 0.78
  const targetTop = phone ? 28 : stageH * 0.28
  const offset = Math.max(0, active.offsetTop - targetTop)
  preludeTrackEl.style.transform = `translateY(${-offset}px)`
}

// ============================================================================
// AUDIO ICON & CHROME
// ============================================================================
function renderAudioIcon() {
  const on = acoustic.enabled
  audioBtn.setAttribute('aria-pressed', String(on))
  audioBtn.setAttribute('aria-label', on ? '关闭声音' : '开启声音')
  audioIcon.innerHTML = on
    ? '<path d="M3 9h4l5-4v14l-5-4H3zM16 8q4 4 0 8m3-11q7 7 0 14"/>'
    : '<path d="M3 9h4l5-4v14l-5-4H3zM17 10l5 5m0-5-5 5"/>'
}
renderAudioIcon()
audioBtn.addEventListener('click', () => {
  acoustic.toggle()
  renderAudioIcon()
})

homeBtn.addEventListener('click', () => {
  exitStudio()
  goTo(0, 0)
})

// ============================================================================
// BOTTOM NAVIGATION RAIL
// ============================================================================
const tickButtons = CHAPTERS.map((ch, idx) => {
  const btn = document.createElement('button')
  btn.type = 'button'
  btn.className = 'rail-tick'
  btn.setAttribute('role', 'tab')
  btn.setAttribute('aria-label', `${ch.short} · ${ch.name}`)
  btn.title = `${ch.short} · ${ch.name}`
  btn.addEventListener('click', () => {
    exitStudio()
    goTo(idx, 0)
  })
  railTicksEl.appendChild(btn)
  return btn
})

function updateRail() {
  const ch = CHAPTERS[actIdx]
  const beatPct = Math.round(((beatIdx + 1) / ch.beats.length) * 100)
  tickButtons.forEach((btn, i) => {
    btn.classList.toggle('is-active', i === actIdx)
    btn.classList.toggle('is-past', i < actIdx)
    btn.setAttribute('aria-selected', String(i === actIdx))
    if (i === actIdx) btn.style.setProperty('--beat-pct', beatPct + '%')
  })
  railLabelEl.textContent = `${ch.short} · ${ch.name}`
  const isFirst = actIdx === 0 && beatIdx === 0
  const isLast = actIdx === CHAPTERS.length - 1 && beatIdx === ch.beats.length - 1
  btnPrev.disabled = isFirst
  btnNext.disabled = isLast
}

btnPrev.addEventListener('click', () => stepBeat(-1))
btnNext.addEventListener('click', () => stepBeat(1))

// ============================================================================
// EDITORIAL BEAT RENDERER & STORY/PLAY SEPARATION
// ============================================================================
function renderBeat() {
  const ch = CHAPTERS[actIdx]
  const beat = ch.beats[beatIdx]

  stageEl.dataset.act = ch.id
  stageEl.dataset.beat = String(beatIdx)
  stageEl.classList.toggle('is-studio', studioMode)

  manualX = 0
  manualY = 0
  zoom = 1
  demoPad = false
  peekFrontInGrip = false
  userInteractedAct = false
  idlePulseClock = 0
  releaseInputs()

  if (ch.id === 'sticks' && beatIdx === 1) {
    rightStick = true
  } else {
    rightStick = false
  }

  if (ch.id === 'xray') {
    bladeTarget = beat.bladeTarget ?? 0.54
    explodeTarget = beat.explodeTarget ?? 0.92
    if (beatIdx === 0) organIndex = 0
  }

  bladeEl.hidden = ch.id !== 'xray' || studioMode

  if (studioMode) {
    editorialEl.innerHTML = ''
    dockEl.className = ''
    dockEl.innerHTML = ''
    updateRail()
    return
  }

  // Act 00 Prelude uses continuous vertical scroll river (no separate #editorial swap)
  if (ch.id === 'prelude') {
    editorialEl.innerHTML = ''
    renderInstrument(null)
    requestAnimationFrame(syncPreludeScroll)
    updateRail()
    return
  }

  // Dynamic negative-space copy for Acts 01-07
  editorialEl.className = 'anchor-' + beat.anchor
  const parasHtml = (beat.paragraphs || []).map(p => `<p class="beat-p">${formatParagraph(p)}</p>`).join('')
  const emphasisHtml = beat.emphasis ? `<p class="beat-emphasis">${formatParagraph(beat.emphasis)}</p>` : ''
  const formattedTitle = beat.title.replace(/([。！？])$/, '<span class="hang-punc">$1</span>')
  editorialEl.innerHTML = `
    <div class="beat-eyebrow">${beat.eyebrow}</div>
    <h2 class="beat-title">${formattedTitle}</h2>
    <div class="beat-body">${parasHtml}${emphasisHtml}</div>
  `

  if (beat.inlineAction === 'epilogue-actions') {
    const row = document.createElement('div')
    row.className = 'inline-actions'
    row.append(
      makeButton('重头再看', 'ghost-btn', () => goTo(0, 0)),
      makeButton('自由赏析手柄', 'primary-cta', () => enterStudio())
    )
    editorialEl.appendChild(row)
  }

  renderInstrument(beat.instrument)
  updateRail()
}

function makeButton(label, cls, onClick) {
  const b = document.createElement('button')
  b.type = 'button'
  b.className = cls
  b.innerHTML = label
  b.addEventListener('click', onClick)
  return b
}

function makeSlider(label, initialPct, onChange) {
  const wrap = document.createElement('label')
  wrap.className = 'inline-range'
  wrap.innerHTML = `<span>${label}</span><input type="range" min="0" max="100" value="${Math.round(initialPct)}" aria-label="${label}"><output>${Math.round(initialPct)}%</output>`
  const inp = wrap.querySelector('input')
  const out = wrap.querySelector('output')
  const sync = v => {
    const rounded = Math.round(v)
    inp.value = String(rounded)
    inp.style.setProperty('--pct', rounded + '%')
    out.textContent = rounded + '%'
  }
  sync(initialPct)
  inp.addEventListener('input', () => {
    const val = Number(inp.value)
    sync(val)
    onChange(val / 100)
  })
  return { wrap, sync }
}

function renderInstrument(kind) {
  dockEl.replaceChildren()
  dockEl.className = ''
  liveRangeSync = null
  liveVectorEl = null
  liveOrganBrief = null
  organButtons = []

  if (!kind) return

  if (kind === 'abxy-lab') {
    dockEl.className = 'dock-bl'
    for (const key of ['A', 'B', 'X', 'Y']) {
      const kBtn = makeButton(key, 'key-cap', () => {
        userInteractedAct = true
        tapFaceButton(key)
      })
      kBtn.dataset.key = key
      kBtn.style.setProperty('--key', ABXY_META[key].color)
      dockEl.appendChild(kBtn)
    }
  } else if (kind === 'dpad-lab') {
    dockEl.className = 'dock-br'
    const padBtn = makeButton('八向滑行', 'chip-btn', () => {
      demoPad = !demoPad
      acoustic.click(540, 0.03)
      padBtn.classList.toggle('is-active', demoPad)
      if (!demoPad) { input.dx = 0; input.dy = 0 }
    })
    dockEl.appendChild(padBtn)
  } else if (kind === 'shoulder-lab') {
    dockEl.className = 'dock-br'
    const rbBtn = makeButton('点按 RB', 'chip-btn', () => {
      userInteractedAct = true
      pulseBumper('R')
    })
    const { wrap, sync } = makeSlider('RT 扳机', input.rt * 100, v => {
      userInteractedAct = true
      input.rt = v
    })
    liveRangeSync = sync
    dockEl.append(rbBtn, wrap)
  } else if (kind === 'grip-lab') {
    dockEl.className = 'dock-br'
    const flipBtn = makeButton('转回正面', 'chip-btn', () => {
      peekFrontInGrip = !peekFrontInGrip
      acoustic.step(peekFrontInGrip)
      flipBtn.classList.toggle('is-active', peekFrontInGrip)
      flipBtn.textContent = peekFrontInGrip ? '查看背面' : '转回正面'
    })
    dockEl.append(flipBtn)
  } else if (kind === 'xray-lab') {
    dockEl.className = 'dock-br'
    const brief = document.createElement('div')
    brief.className = 'organ-brief'
    brief.textContent = ORGANS[organIndex].brief
    liveOrganBrief = brief
    dockEl.appendChild(brief)

    ORGANS.forEach((org, idx) => {
      const b = makeButton(org.label, 'chip-btn' + (idx === organIndex ? ' is-active' : ''), () => {
        setOrganUI(idx)
        acoustic.click(600 + idx * 80, 0.035)
      })
      organButtons.push(b)
      dockEl.appendChild(b)
    })

    const isExp = explodeTarget > 0.5
    const explodeBtn = makeButton(isExp ? '一键合拢' : '一键炸开', 'chip-btn' + (isExp ? ' is-active' : ''), () => {
      const next = explodeTarget <= 0.5
      explodeTarget = next ? 0.96 : 0
      explodeBtn.textContent = next ? '一键合拢' : '一键炸开'
      explodeBtn.classList.toggle('is-active', next)
      acoustic.click(next ? 780 : 480, 0.04)
    })
    explodeBtn.id = 'xray-explode-btn'
    dockEl.appendChild(explodeBtn)
  }

  requestAnimationFrame(() => dockEl.classList.add('is-visible'))
}

function setOrganUI(idx) {
  organIndex = idx
  if (explodeTarget < 0.75) {
    explodeTarget = 0.94
    const expBtn = $('#xray-explode-btn')
    if (expBtn) {
      expBtn.textContent = '一键合拢'
      expBtn.classList.add('is-active')
    }
  }
  organButtons.forEach((el, j) => {
    el.classList.toggle('is-active', j === idx)
    el.setAttribute('aria-pressed', String(j === idx))
  })
  if (liveOrganBrief) liveOrganBrief.textContent = ORGANS[idx].brief
}

function goTo(newAct, newBeat = 0) {
  const targetAct = clamp(newAct, 0, CHAPTERS.length - 1)
  const maxBeat = CHAPTERS[targetAct].beats.length - 1
  const targetBeat = clamp(newBeat, 0, maxBeat)
  if (targetAct === actIdx && targetBeat === beatIdx && !studioMode) return
  const forward = targetAct > actIdx || (targetAct === actIdx && targetBeat > beatIdx)
  const leavingPrelude = CHAPTERS[actIdx].id === 'prelude' && CHAPTERS[targetAct].id !== 'prelude'
  actIdx = targetAct
  beatIdx = targetBeat
  acoustic.step(forward)
  renderBeat()
  // Dramatic materialization scale-in when emerging from Prelude into Centered Hero!
  if (leavingPrelude && ready) {
    scale *= 0.84
  }
}

function stepBeat(delta) {
  if (studioMode) return
  const ch = CHAPTERS[actIdx]
  const nextBeat = beatIdx + delta
  if (nextBeat >= 0 && nextBeat < ch.beats.length) {
    goTo(actIdx, nextBeat)
  } else if (delta > 0 && actIdx < CHAPTERS.length - 1) {
    goTo(actIdx + 1, 0)
  } else if (delta < 0 && actIdx > 0) {
    const prevCh = CHAPTERS[actIdx - 1]
    goTo(actIdx - 1, prevCh.beats.length - 1)
  }
}

// ============================================================================
// OPTIONAL 360 STUDIO TURNTABLE MODE (EPILOGUE BONUS)
// ============================================================================
function enterStudio() {
  studioMode = true
  manualX = 0
  manualY = 0
  zoom = 1
  studioBar.hidden = false
  studioExploded = false
  studioExplodeBtn.textContent = '一键炸开'
  studioExplodeBtn.classList.remove('is-active')
  acoustic.step(true)
  renderBeat()
}

function exitStudio() {
  if (!studioMode) return
  studioMode = false
  studioBar.hidden = true
  studioExploded = false
  renderBeat()
}

$('#studio-exit').addEventListener('click', () => {
  exitStudio()
  goTo(CHAPTERS.length - 1, 0)
})
$('#studio-reset').addEventListener('click', () => {
  manualX = 0
  manualY = 0
  zoom = 1
})
studioExplodeBtn.addEventListener('click', () => {
  studioExploded = !studioExploded
  studioExplodeBtn.textContent = studioExploded ? '一键合拢' : '一键炸开'
  studioExplodeBtn.classList.toggle('is-active', studioExploded)
  acoustic.click(studioExploded ? 780 : 480, 0.04)
})

// ============================================================================
// DIRECT HARDWARE INPUT ACTIONS
// ============================================================================
function releaseInputs() {
  input.x = 0; input.y = 0; input.lt = 0; input.rt = 0
  input.btn = ''; input.bumper = ''; input.dx = 0; input.dy = 0
}

function tapFaceButton(key) {
  const meta = ABXY_META[key]
  if (!meta) return
  input.btn = key
  acoustic.keyThock(meta.freq)
  const pt = ready ? projectNode('SM_Button_' + key) : null
  if (pt) gen.emitChromaticRipple(key, pt[0], pt[1])

  dockEl.querySelectorAll('.key-cap').forEach(el => {
    el.classList.toggle('is-active', el.dataset.key === key)
  })
  clearTimeout(clearBtnTimer)
  clearBtnTimer = setTimeout(() => {
    input.btn = ''
    dockEl.querySelectorAll('.key-cap').forEach(el => el.classList.remove('is-active'))
  }, 240)
}

function pulseBumper(side = 'R') {
  input.bumper = side
  acoustic.click(940, 0.032)
  clearTimeout(clearBumperTimer)
  clearBumperTimer = setTimeout(() => { input.bumper = '' }, 190)
}

// ============================================================================
// THREE.JS STUDIO LIGHTING, PBR & EXACT LOCAL PIVOT EXTRACTION
// ============================================================================
function buildStudioEnvironment() {
  const n = 512
  const m = 256
  const data = new Float32Array(n * m * 4)
  const lamps = [
    [-0.50, 0.80, 0.36, 44, 0.12, 0.22, [0.92, 0.97, 1.0]],
    [-0.10, 0.90, -0.72, 10, 0.30, 0.08, [0.82, 0.90, 1.0]],
    [0.92, 0.28, -0.22, 14, 0.08, 0.36, [0.80, 0.90, 0.96]],
    [-0.68, -0.22, -0.84, 34, 0.32, 0.07, [0.28, 1.0, 0.08]],
    [0.64, -0.36, 0.14, 24, 0.10, 0.38, [0.34, 0.84, 0.14]],
    [-0.82, -0.10, 0.36, 18, 0.10, 0.26, [0.64, 0.74, 0.84]]
  ]
  for (const a of lamps) {
    const norm = new V(a[0], a[1], a[2]).normalize()
    a[0] = norm.x; a[1] = norm.y; a[2] = norm.z
  }
  for (let v = 0; v < m; v++) {
    for (let u = 0; u < n; u++) {
      const phi = (u / n - 0.5) * TAU
      const theta = (v / m - 0.5) * PI
      const x = Math.cos(phi) * Math.cos(theta)
      const y = Math.sin(theta)
      const z = Math.sin(phi) * Math.cos(theta)
      let r = 0.062, g = 0.074, b = 0.088
      for (const [lx, ly, lz, l, sx, sy, c] of lamps) {
        const f = x * lx + y * ly + z * lz
        if (f < 0.65) continue
        const denom = Math.sqrt(Math.max(1e-5, 1 - ly * ly))
        const a1 = (x * lz - z * lx) / denom
        const a2 = (y - f * ly) / denom
        const amp = l * Math.exp(-Math.pow(a1 / sx, 4) - Math.pow(a2 / sy, 4))
        r += amp * c[0]; g += amp * c[1]; b += amp * c[2]
      }
      const idx = (v * n + u) * 4
      data[idx] = r; data[idx + 1] = g; data[idx + 2] = b; data[idx + 3] = 1
    }
  }
  const tex = new T.DataTexture(data, n, m, T.RGBAFormat, T.FloatType)
  tex.mapping = T.EquirectangularReflectionMapping
  tex.needsUpdate = true
  const pm = new T.PMREMGenerator(renderer)
  world.environment = pm.fromEquirectangular(tex).texture
  pm.dispose()
  tex.dispose()
  world.environmentIntensity = 0.70

  world.add(new T.HemisphereLight(0xe6ecef, 0x72867e, 0.50))
  const addDir = (x, y, z, col, intensity) => {
    const d = new T.DirectionalLight(col, intensity)
    d.position.set(x, y, z)
    world.add(d)
  }
  addDir(-0.42, 0.74, 0.92, 0xf2f6ff, 1.42)
  addDir(1.0, -0.22, -0.14, 0x92ff42, 1.55)
  addDir(-0.28, -0.36, -1.0, 0x6cff1a, 1.15)
}

function extractLocalPivots() {
  // Sample exact glTF local coordinates of every functional component at rest pose!
  model.position.set(0, 0, 0)
  model.quaternion.identity()
  model.scale.setScalar(1)
  model.updateMatrixWorld(true)

  const localOf = name => {
    const o = byName[name]
    if (!o) return null
    const wp = new V()
    o.getWorldPosition(wp)
    return model.worldToLocal(wp)
  }

  const sL = localOf('SM_Stick_L')
  const sR = localOf('SM_Stick_R')
  const bA = localOf('SM_Button_A')
  const bB = localOf('SM_Button_B')
  const bX = localOf('SM_Button_X')
  const bY = localOf('SM_Button_Y')
  const dp = localOf('SM_Dpad')
  const rt = localOf('SM_RT')
  const rb = localOf('SM_RB')

  if (bA && bB && bX && bY) {
    localPivots.abxy = new V().add(bA).add(bB).add(bX).add(bY).multiplyScalar(0.25)
  }
  if (sL && localPivots.abxy) {
    localPivots.sticksTop = new V().addVectors(sL, localPivots.abxy).multiplyScalar(0.5)
    localPivots.sticksTop.y -= 0.008
  }
  if (sR && localPivots.abxy) {
    localPivots.stickRZone = new V().lerpVectors(sR, localPivots.abxy, 0.36)
  }
  if (dp) {
    localPivots.dpad = dp.clone()
  }
  if (rt && rb) {
    localPivots.shoulderR = new V().lerpVectors(rt, rb, 0.35)
  }
}

async function boot3D() {
  renderer = new T.WebGLRenderer({ canvas: glCanvas, alpha: true, antialias: true, powerPreference: 'high-performance' })
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.08
  renderer.autoClear = false

  world = new T.Scene()
  cam = new T.OrthographicCamera(-w / 2, w / 2, h / 2, -h / 2, 1, 20000)
  cam.position.z = 8000
  resize()
  buildStudioEnvironment()

  const rawText = $('#glb').textContent.trim()
  const bytes = Uint8Array.from(atob(rawText), c => c.charCodeAt(0))
  $('#glb').remove()

  const gltf = await new GLTFLoader().parseAsync(bytes.buffer, '')
  model = gltf.scene

  const edgeMat = new T.LineBasicMaterial({ color: 0x9ef74c, transparent: true, opacity: 0.28 })

  model.traverse(o => {
    byName[o.name] = o
    basePose[o.name] = { p: o.position.clone(), q: o.quaternion.clone() }
    if (!o.isMesh) return
    pickables.push(o)
    const m = o.material = o.material.clone()
    if (m.name.includes('Carbon')) { m.roughness = 0.44; m.color.set(0x3a3e40) }
    if (m.name.includes('Elastomer')) { m.roughness = 0.50; m.color.set(0x252729) }
    if (m.name.includes('Backlit')) m.emissiveIntensity = 1.72
    if (m.name.includes('Legend')) m.emissiveIntensity = 0.50

    const keyName = o.name.startsWith('SM_') ? o.name : o.parent.name
    materials.push({
      obj: o,
      m,
      name: keyName,
      oldEmissive: m.emissive.clone()
    })

    if (keyName === 'SM_Faceplate' || keyName === 'SM_RearShell') {
      const edges = new T.EdgesGeometry(o.geometry, 26)
      const line = new T.LineSegments(edges, edgeMat)
      line.visible = false
      o.add(line)
      xrayLines.push(line)
    }
  })

  world.add(model)
  extractLocalPivots()
  mixer = new T.AnimationMixer(model)
  track = mixer.clipAction(gltf.animations[0])
  track.play()
  track.paused = true

  ready = true
  renderBeat()
  updateHardwarePose(0.016, true)
  loaderEl.classList.add('is-done')
  setTimeout(() => loaderEl.remove(), 480)
  renderer.setAnimationLoop(tick)
}

// ============================================================================
// CINEMATIC CAMERA RIG: MASSIVE CENTERED HERO -> AUTO-ROTATE + MACRO ZOOM
// ============================================================================
function getStagePoseTarget() {
  const ch = CHAPTERS[actIdx]
  const beat = ch.beats[beatIdx]
  const focus = beat?.focus || 'hero'

  if (studioMode) {
    return {
      x: w * 0.5,
      y: studioExploded ? h * 0.43 : h * 0.47,
      width: phone
        ? Math.min(w * 0.84, h * 0.44)
        : (studioExploded ? Math.min(w * 0.44, h * 0.58) : Math.min(w * 0.52, h * 0.72)),
      pitch: studioExploded ? -0.92 : 0.24,
      yaw: studioExploded ? -0.28 : -0.22,
      roll: studioExploded ? 0.03 : -0.06,
      pivot: new V(0, -0.012 + (studioExploded ? 0.034 : 0), 0.003)
    }
  }

  // Mobile / narrow portrait layout
  if (phone) {
    const baseW = Math.min(w * 0.82, h * 0.36)
    const map = {
      hero: { x: w * 0.5, y: h * 0.30, width: baseW * 1.06, pitch: 0.24, yaw: -0.18, roll: -0.06, pivot: localPivots.center },
      sticksTop: { x: w * 0.5, y: h * 0.30, width: baseW * 1.24, pitch: 0.14, yaw: 0.04, roll: 0, pivot: localPivots.sticksTop },
      stickR: { x: w * 0.5, y: h * 0.30, width: baseW * 1.56, pitch: 0.22, yaw: -0.22, roll: -0.04, pivot: localPivots.stickRZone },
      abxy: { x: w * 0.5, y: h * 0.30, width: baseW * 1.72, pitch: 0.26, yaw: -0.32, roll: -0.05, pivot: localPivots.abxy },
      dpad: { x: w * 0.5, y: h * 0.30, width: baseW * 1.76, pitch: 0.32, yaw: 0.24, roll: 0.05, pivot: localPivots.dpad },
      shouldersAll: { x: w * 0.5, y: h * 0.29, width: baseW * 1.08, pitch: 1.50, yaw: -0.08, roll: 0, pivot: localPivots.shouldersAll },
      shoulderR: { x: w * 0.5, y: h * 0.29, width: baseW * 1.48, pitch: 1.48, yaw: -0.28, roll: 0.04, pivot: localPivots.shoulderR },
      rearAll: { x: w * 0.5, y: h * 0.30, width: baseW * 1.05, pitch: 0.14, yaw: PI + 0.08, roll: 0, pivot: localPivots.center },
      rearGripL: { x: w * 0.5, y: h * 0.30, width: baseW * 1.56, pitch: 0.20, yaw: peekFrontInGrip ? -0.16 : PI + 0.42, roll: -0.06, pivot: peekFrontInGrip ? localPivots.center : localPivots.rearGripR },
      xrayFull: { x: w * 0.5, y: h * 0.28, width: baseW * 0.78, pitch: -0.96, yaw: -0.28, roll: 0.03, pivot: localPivots.center },
      epilogue: { x: w * 0.5, y: h * 0.72, width: baseW * 0.76, pitch: 0.34, yaw: 0, roll: 0, pivot: localPivots.center }
    }
    return map[focus] || map.hero
  }

  // Desktop & Compact Laptop (1180x750 & 1440x900)
  // Hero base width is LARGE & commanding; feature acts zoom 1.25x–1.95x directly onto exact 3D pivots!
  const heroW = Math.min(w * 0.56, h * 0.80)

  if (focus === 'hero') {
    // ACT 01 — MASSIVE CENTERED HERO lowered ~10% for generous top-copy breathing room!
    return {
      x: w * 0.50,
      y: h * 0.645,
      width: heroW * 0.96,
      pitch: 0.22,
      yaw: -0.16,
      roll: -0.05,
      pivot: localPivots.center
    }
  }
  if (focus === 'sticksTop') {
    // ACT 02 Beat 0 — Zooms 1.28x on upper symmetry plane, pushed lower-center (Copy in open Top-Center)
    return {
      x: w * 0.50,
      y: h * 0.57,
      width: heroW * 1.26,
      pitch: 0.14,
      yaw: 0.04,
      roll: 0,
      pivot: localPivots.sticksTop
    }
  }
  if (focus === 'stickR') {
    // ACT 02 Beat 1 — Auto-rotates & zooms 1.58x onto Right Stick + ABXY on LEFT-LOWER (Copy in open Top-Right!)
    return {
      x: w * 0.36,
      y: h * 0.56,
      width: heroW * 1.58,
      pitch: 0.22,
      yaw: -0.22,
      roll: -0.04,
      pivot: localPivots.stickRZone
    }
  }
  if (focus === 'abxy') {
    // ACT 03 Beat 0 — Auto-rotates & zooms 1.84x MACRO right onto ABXY jewel buttons on RIGHT (Copy in open Top-Left!)
    return {
      x: w * 0.74,
      y: h * 0.55,
      width: heroW * 1.84,
      pitch: 0.26,
      yaw: -0.34,
      roll: -0.06,
      pivot: localPivots.abxy
    }
  }
  if (focus === 'dpad') {
    // ACT 03 Beat 1 — Sweeps across faceplate & zooms 1.86x MACRO right onto 8-facet Hybrid D-Pad on LEFT (Copy in open Top-Right!)
    return {
      x: w * 0.25,
      y: h * 0.55,
      width: heroW * 1.86,
      pitch: 0.34,
      yaw: 0.26,
      roll: 0.06,
      pivot: localPivots.dpad
    }
  }
  if (focus === 'shouldersAll') {
    // ACT 04 Beat 0 — 88-degree flip panoramic shoulder skyline across UPPER-CENTER (Copy in open Bottom-Center!)
    return {
      x: w * 0.50,
      y: h * 0.39,
      width: heroW * 1.06,
      pitch: 1.50,
      yaw: -0.06,
      roll: 0,
      pivot: localPivots.shouldersAll
    }
  }
  if (focus === 'shoulderR') {
    // ACT 04 Beat 1 — Auto-rotates & zooms 1.58x MACRO onto Right Trigger & Bumper at UPPER-RIGHT (Copy in open Bottom-Left!)
    return {
      x: w * 0.64,
      y: h * 0.33,
      width: heroW * 1.58,
      pitch: 1.48,
      yaw: -0.32,
      roll: 0.04,
      pivot: localPivots.shoulderR
    }
  }
  if (focus === 'rearAll') {
    // ACT 05 Beat 0 — 180-degree flip panoramic matte rear shell CENTER-LOWER (Copy in open Top-Center!)
    return {
      x: w * 0.50,
      y: h * 0.60,
      width: heroW * 0.96,
      pitch: 0.14,
      yaw: PI + 0.06,
      roll: 0,
      pivot: localPivots.center
    }
  }
  if (focus === 'rearGripL') {
    // ACT 05 Beat 1 — Auto-rotates & zooms 1.66x MACRO onto sculpted micro-dot rear grip on LEFT (Copy in open Top-Right!)
    if (peekFrontInGrip) {
      return {
        x: w * 0.35,
        y: h * 0.54,
        width: heroW * 0.92,
        pitch: 0.14,
        yaw: 0.16,
        roll: 0.02,
        pivot: localPivots.center
      }
    }
    return {
      x: w * 0.24,
      y: h * 0.54,
      width: heroW * 1.66,
      pitch: 0.20,
      yaw: PI + 0.42,
      roll: -0.08,
      pivot: localPivots.rearGripR
    }
  }
  if (focus === 'xrayFull') {
    // ACT 06 — Dual-Pass X-Ray Climax with subtle organ zoom spotlight!
    const organZoom = organIndex === 0 ? 1.0 : 1.14
    const organY = organIndex === 1 ? h * 0.49 : organIndex === 3 ? h * 0.42 : h * 0.46
    return {
      x: w * 0.61,
      y: organY,
      width: Math.min(w * 0.36, h * 0.44) * organZoom,
      pitch: -0.96,
      yaw: -0.28,
      roll: 0.03,
      pivot: localPivots.center
    }
  }
  // ACT 07 — Serene Darkroom Sculptural Silhouette resting calmly at lower-center
  return {
    x: w * 0.50,
    y: h * 0.82,
    width: Math.min(w * 0.41, h * 0.48),
    pitch: 0.36,
    yaw: 0,
    roll: 0,
    pivot: localPivots.center
  }
}

function screenPos(v) {
  return [v.x + w / 2, h / 2 - v.y]
}

function projectNode(name, offset = [0, 0, 0]) {
  const o = byName[name]
  if (!o) return null
  return screenPos(o.localToWorld(new V(...offset)))
}

function projectLocal(vec) {
  if (!model) return null
  return screenPos(model.localToWorld(new V(...vec)))
}

function applyMaterialPass(isXRayPass) {
  const ch = CHAPTERS[actIdx]
  const id = ch.id

  for (const line of xrayLines) {
    line.visible = isXRayPass && explodeCurrent > 0.12
  }

  for (const item of materials) {
    const { obj, m, name, oldEmissive } = item
    const parentName = obj.parent?.name || ''
    let boost = 0
    let targetOpacity = 1

    if (isXRayPass) {
      if (name === 'SM_Faceplate') {
        targetOpacity = organIndex === 1 ? 0.14 : 0.26
      } else if (name === 'SM_RearShell') {
        targetOpacity = organIndex === 3 ? 0.48 : 0.78
      }
      if (organIndex === 1 && /Button_|KeyMembrane/.test(name)) boost = 0.27
      if (organIndex === 2 && (/Stick_|Gimbal|Thumbpad/.test(name) || /Gimbal/.test(parentName))) boost = 0.27
      if (organIndex === 3 && (/Motor_|Eccentric|Spindle/.test(name) || /Motor_/.test(parentName))) boost = 0.31
    } else if (!studioMode) {
      if (id === 'sticks' && name.includes('Thumbpad')) boost = 0.07
      if (id === 'tactile') {
        if (input.btn && name.includes('Button_' + input.btn) && !name.endsWith('Print')) {
          m.emissive.set(ABXY_META[input.btn].color).multiplyScalar(0.42)
          updateMatTransparency(m, targetOpacity)
          continue
        }
        if (beatIdx >= 1 && name.includes('Dpad')) boost = 0.05 + 0.09 * Math.hypot(ease.dx, ease.dy)
      }
      if (id === 'shoulders') {
        if (name === 'SM_RT' || parentName === 'SM_RT') boost = 0.065 + 0.29 * ease.rt
        if (name === 'SM_LT' || parentName === 'SM_LT') boost = 0.065 + 0.29 * ease.lt
        if (input.bumper && name === 'SM_' + input.bumper + 'B') boost = 0.38
      }
      if (id === 'grips' && name.includes('RearShell')) boost = 0.012
    }

    updateMatTransparency(m, targetOpacity)
    m.emissive.copy(oldEmissive)
    if (boost > 0) {
      m.emissive.r += limeColor.r * boost
      m.emissive.g += limeColor.g * boost
      m.emissive.b += limeColor.b * boost
    }
  }
}

function updateMatTransparency(m, opacity) {
  const transparent = opacity < 0.99
  if (m.transparent !== transparent) {
    m.transparent = transparent
    m.depthWrite = !transparent
    m.needsUpdate = true
  }
  m.opacity = opacity
}

function updateHardwarePose(dt, instant = false) {
  if (!ready) return getStagePoseTarget()
  const k = instant || !motion ? 1 : 1 - Math.exp(-6.8 * dt)
  const pose = getStagePoseTarget()
  const ch = CHAPTERS[actIdx]

  let yaw = pose.yaw
  let pitch = pose.pitch
  let roll = pose.roll
  if (motion && !drag && !studioMode) {
    if (ch.id === 'reveal') {
      yaw += 0.045 * Math.sin(clock * 0.55) + pointer.nx * 0.07
      pitch += 0.025 * Math.cos(clock * 0.62) - pointer.ny * 0.04
    } else if (ch.id === 'finale') {
      yaw += 0.055 * Math.sin(clock * 0.38)
      pitch += 0.018 * Math.cos(clock * 0.44)
    } else {
      yaw += 0.016 * Math.sin(clock * 0.45)
      pitch += 0.010 * Math.cos(clock * 0.52)
    }
  }

  const targetQuat = new T.Quaternion()
    .setFromEuler(new T.Euler(pitch + manualY, yaw + manualX, roll, 'ZXY'))
    .multiply(new T.Quaternion().setFromAxisAngle(new V(1, 0, 0), PI / 2))

  if (instant || drag) ori.copy(targetQuat)
  else ori.slerp(targetQuat, k)
  model.quaternion.copy(ori)

  const targetScale = Math.max(0.0001, pose.width / 0.152) * zoom
  scale += (targetScale - scale) * k
  model.scale.setScalar(scale)

  const floatY = motion && (ch.id === 'reveal' || ch.id === 'finale') && !studioMode ? 2.8 * Math.sin(clock * 0.9) : 0
  pan.lerp(new V(pose.x - w / 2, h / 2 - pose.y + floatY, 0), k)
  pivot.lerp(pose.pivot, k)
  model.position.copy(pan).sub(pivot.clone().multiplyScalar(scale).applyQuaternion(ori))

  // Smooth X-Ray blade & explosion interpolation
  bladeFrac += (bladeTarget - bladeFrac) * (instant ? 1 : 1 - Math.exp(-8 * dt))
  const desiredExplode = studioMode ? (studioExploded ? 1 : 0) : (ch.id === 'xray' ? explodeTarget : 0)
  explodeCurrent += (desiredExplode - explodeCurrent) * (instant ? 1 : 1 - Math.exp(-6.5 * dt))
  if (Math.abs(desiredExplode - explodeCurrent) < 0.001) explodeCurrent = desiredExplode

  if (ch.id === 'xray' && !studioMode) {
    const px = bladeFrac * w
    bladeEl.style.left = `${px}px`
    bladeEl.setAttribute('aria-valuenow', String(Math.round(bladeFrac * 100)))
  }

  for (const key of ['x', 'y', 'lt', 'rt', 'dx', 'dy']) {
    ease[key] += (input[key] - ease[key]) * (1 - Math.exp(-22 * dt))
  }

  // Living idle micro-demos (yield immediately on user interaction)
  idlePulseClock += dt
  if (ch.id === 'tactile' && !userInteractedAct && beatIdx === 0 && motion && idlePulseClock > 2.3) {
    idlePulseClock = 0
    const kKey = 'ABXY'[idleKeyIdx % 4]
    idleKeyIdx++
    input.btn = kKey
    const pt = projectNode('SM_Button_' + kKey)
    if (pt) gen.emitChromaticRipple(kKey, pt[0], pt[1])
    clearTimeout(clearBtnTimer)
    clearBtnTimer = setTimeout(() => { input.btn = '' }, 240)
  }
  if (ch.id === 'shoulders' && !userInteractedAct && beatIdx === 1 && motion) {
    const phase = (clock * 0.62) % 1
    input.rt = Math.pow(Math.sin(phase * PI), 2) * 0.68
    if (liveRangeSync) liveRangeSync(input.rt * 100)
    if (idlePulseClock > 2.8) {
      idlePulseClock = 0
      input.bumper = 'R'
      clearTimeout(clearBumperTimer)
      clearBumperTimer = setTimeout(() => { input.bumper = '' }, 180)
    }
  }
  if (ch.id === 'tactile' && demoPad && beatIdx >= 1) {
    const ang = (PI / 4) * Math.floor(clock * 2.4)
    input.dx = Math.cos(ang)
    input.dy = Math.sin(ang)
  }

  let gx = ease.x
  let gy = ease.y
  if (ch.id === 'xray' && organIndex === 2 && motion) {
    gx = Math.cos(clock * 1.9) * 0.85
    gy = Math.sin(clock * 1.9) * 0.85
  }

  for (const side of ['L', 'R']) {
    const stickName = 'SM_Stick_' + side
    const stick = byName[stickName]
    if (stick) {
      stick.quaternion.copy(basePose[stickName].q)
      const active = (ch.id === 'xray' && organIndex === 2) || (side === 'R' ? rightStick : !rightStick)
      if (active) {
        stick.rotateX(-0.265 * gy)
        stick.rotateZ(-0.265 * gx)
      }
    }
    const trig = byName['SM_' + side + 'T']
    if (trig) trig.rotation.x = -0.21 * ease[side === 'R' ? 'rt' : 'lt']
    const bump = byName['SM_' + side + 'B']
    if (bump) bump.position.z = basePose['SM_' + side + 'B'].p.z + (side === input.bumper ? 0.0018 : 0)
  }

  const autoKey = ch.id === 'xray' && organIndex === 1 && motion ? 'ABXY'[Math.floor(clock * 2.2) % 4] : ''
  for (const c of 'ABXY') {
    const bName = 'SM_Button_' + c
    const btn = byName[bName]
    if (btn) {
      const pressed = input.btn === c || autoKey === c
      btn.position.y += (basePose[bName].p.y - (pressed ? 0.0016 : 0) - btn.position.y) * (1 - Math.exp(-36 * dt))
    }
  }

  const dpad = byName.SM_Dpad
  if (dpad) dpad.rotation.set(0.075 * ease.dy, 0, 0.075 * ease.dx)

  const spinSpeed = ch.id === 'xray' && motion ? (organIndex === 3 ? 13 : 5.5) : 0
  for (const side of ['L', 'R']) {
    const ecc = byName['SM_Eccentric_' + side]
    if (ecc) ecc.rotation.y = spinSpeed ? clock * spinSpeed * (side === 'R' ? 1.25 : 1) : 0
  }

  if (ch.id === 'xray' && organIndex === 3 && !studioMode) {
    acoustic.setRumble(0.55)
  } else {
    acoustic.setRumble(0)
  }

  if (liveVectorEl && ch.id === 'sticks') {
    const sx = (ease.x >= 0 ? '+' : '') + ease.x.toFixed(2)
    const sy = (ease.y >= 0 ? '+' : '') + ease.y.toFixed(2)
    liveVectorEl.innerHTML = `${rightStick ? 'R' : 'L'} <b>${sx} , ${sy}</b>`
  }

  return pose
}

function setExplodeAnimation(factor) {
  if (!track || !mixer) return
  track.time = clamp(factor, 0, 1) * track.getClip().duration
  mixer.update(0)
  model.updateMatrixWorld(true)
}

function collectProjectedPoints() {
  if (!ready) return {}
  const btnA = projectNode('SM_Button_A')
  const btnB = projectNode('SM_Button_B')
  const btnX = projectNode('SM_Button_X')
  const btnY = projectNode('SM_Button_Y')
  const abxyCenter = (btnA && btnB && btnX && btnY)
    ? [(btnA[0] + btnB[0] + btnX[0] + btnY[0]) * 0.25, (btnA[1] + btnB[1] + btnX[1] + btnY[1]) * 0.25]
    : null

  return {
    stickL: projectNode('SM_Stick_L'),
    stickR: projectNode('SM_Stick_R'),
    stickTipL: projectNode('SM_Stick_L', [0, 0.018, 0]),
    stickTipR: projectNode('SM_Stick_R', [0, 0.018, 0]),
    btnA, btnB, btnX, btnY, abxyCenter,
    dpad: projectNode('SM_Dpad', [0, 0.002, 0]),
    rb: projectNode('SM_RB', [0.018, 0, -0.004]),
    rt: projectNode('SM_RT', [0.002, -0.014, -0.004]),
    gripBackL: projectLocal([-0.054, -0.022, 0.014]),
    gripBackR: projectLocal([0.054, -0.022, 0.014]),
    faceplate: projectNode('SM_Faceplate', [0.036, 0, -0.026]),
    membrane: projectNode('SM_KeyMembrane', [0, -0.008, 0]),
    board: projectNode('SM_MainBoard', [0.025, 0, -0.015]),
    gimbalL: projectNode('SM_Gimbal_L', [0, 0.005, 0]),
    gimbalR: projectNode('SM_Gimbal_R', [0, 0.005, 0]),
    motorL: projectNode('SM_Motor_L'),
    motorR: projectNode('SM_Motor_R'),
    eccentricR: projectNode('SM_Eccentric_R', [0, 0.012, 0])
  }
}

// ============================================================================
// MAIN RENDER LOOP
// ============================================================================
let glClearedForPrelude = false

function tick(ms) {
  const dt = Math.min(0.08, (ms - lastTs) / 1000 || 0.016)
  lastTs = ms
  clock += dt

  pollGamepad()

  const ch = CHAPTERS[actIdx]
  const isPrelude = ch.id === 'prelude' && !studioMode
  const pose = updateHardwarePose(dt, false)
  cam.updateMatrixWorld(true)

  const bladePx = Math.round(bladeFrac * w)

  // Skip WebGL swapchain draws entirely during Act 00 Prelude (zero GPU stall & zero 3D spoiler!)
  if (isPrelude) {
    if (!glClearedForPrelude) {
      renderer.setScissorTest(false)
      renderer.clear(true, true, true)
      glClearedForPrelude = true
    }
  } else {
    glClearedForPrelude = false
    renderer.setScissorTest(false)
    renderer.clear(true, true, true)
    if (ch.id === 'xray' && !studioMode) {
      // Pass 1 (Left of blade): Intact solid Carbon Black shell
      setExplodeAnimation(0)
      applyMaterialPass(false)
      renderer.setScissorTest(true)
      renderer.setScissor(0, 0, bladePx, h)
      renderer.render(world, cam)

      // Pass 2 (Right of blade): Exploded X-Ray architecture
      setExplodeAnimation(explodeCurrent)
      applyMaterialPass(true)
      renderer.setScissor(bladePx, 0, Math.max(0, w - bladePx), h)
      renderer.clearDepth()
      renderer.render(world, cam)
      renderer.setScissorTest(false)
    } else {
      setExplodeAnimation(studioMode ? explodeCurrent : 0)
      applyMaterialPass(false)
      if (pose.width > 1) renderer.render(world, cam)
    }
  }

  const frontVec = new V(0, 1, 0).applyQuaternion(ori)
  const pts = isPrelude ? {} : collectProjectedPoints()

  gen.render(dt, {
    actId: studioMode ? 'studio' : ch.id,
    beatIndex: beatIdx,
    clock: motion ? clock : 0,
    motion,
    phone,
    studioMode,
    pointer,
    modelCenter: [pose.x, pose.y],
    modelWidth: pose.width,
    scale,
    pts,
    ease,
    rightStick,
    activeBtn: input.btn,
    bumperActive: Boolean(input.bumper),
    frontFacing: frontVec.z,
    rearFacing: -frontVec.z,
    bladePx,
    explodeAmount: explodeCurrent,
    organIndex,
    manualRotated: Math.abs(manualX) > 0.25 || Math.abs(manualY) > 0.22 || zoom > 1.18
  })
}

// ============================================================================
// DIRECT 3D INTERACTION, X-RAY BLADE DRAG, WHEEL & KEYBOARD
// ============================================================================
const ray = new T.Raycaster()
let drag = null

function pickHardwarePart(e) {
  if (!ready || (CHAPTERS[actIdx].id === 'prelude' && !studioMode)) return null
  ray.setFromCamera({ x: (e.clientX / w) * 2 - 1, y: 1 - (e.clientY / h) * 2 }, cam)
  const hit = ray.intersectObjects(pickables, false)[0]?.object
  if (!hit) return null
  let o = hit
  while (o && !o.name.startsWith('Layer_')) {
    const n = o.name
    if (n.includes('Stick_') || n.includes('Thumbpad_') || n.includes('Socket_')) return ['stick', n.endsWith('R')]
    if (n.startsWith('SM_Button_')) return ['btn', n.charAt(10)]
    if (n.includes('Dpad')) return ['dpad']
    if (/^SM_[LR][TB]$/.test(n)) return ['shoulder', n.charAt(3), n.charAt(4)]
    if (/Motor|Eccentric|Spindle/.test(n)) return ['organ', 3]
    if (/Gimbal/.test(n)) return ['organ', 2]
    if (/KeyMembrane/.test(n)) return ['organ', 1]
    o = o.parent
  }
  return ['body']
}

function updateDpadFromPointer(e) {
  const pt = projectNode('SM_Dpad')
  if (!pt) return
  const ang = Math.round((Math.atan2(pt[1] - e.clientY, e.clientX - pt[0]) * 4) / PI) * (PI / 4)
  input.dx = Math.cos(ang)
  input.dy = Math.sin(ang)
}

glCanvas.addEventListener('pointerdown', e => {
  if (!ready || e.button !== 0 || (CHAPTERS[actIdx].id === 'prelude' && !studioMode)) return
  const ch = CHAPTERS[actIdx]
  const picked = pickHardwarePart(e)
  drag = {
    id: e.pointerId,
    x: e.clientX,
    y: e.clientY,
    ox: manualX,
    oy: manualY,
    picked,
    moved: false
  }
  glCanvas.setPointerCapture(e.pointerId)

  if (picked) {
    if (picked[0] === 'btn' && (ch.id === 'tactile' || studioMode)) {
      userInteractedAct = true
      tapFaceButton(picked[1])
      return
    }
    if (picked[0] === 'stick' && (ch.id === 'sticks' || studioMode)) {
      rightStick = picked[1]
      return
    }
    if (picked[0] === 'dpad' && (ch.id === 'tactile' || studioMode)) {
      demoPad = false
      updateDpadFromPointer(e)
      acoustic.click(580, 0.025)
      return
    }
    if (picked[0] === 'shoulder' && (ch.id === 'shoulders' || studioMode)) {
      userInteractedAct = true
      if (picked[2] === 'B') {
        pulseBumper(picked[1])
      } else {
        const key = picked[1] === 'R' ? 'rt' : 'lt'
        input[key] = 0.25
        if (liveRangeSync) liveRangeSync(25)
      }
    }
  }
})

glCanvas.addEventListener('pointermove', e => {
  pointer.x = e.clientX
  pointer.y = e.clientY
  pointer.nx = (e.clientX / w - 0.5) * 2
  pointer.ny = (e.clientY / h - 0.5) * 2

  if (!drag) {
    if (!e.buttons && ready) {
      const p = pickHardwarePart(e)
      glCanvas.style.cursor = p && p[0] !== 'body' ? 'pointer' : 'grab'
    }
    return
  }
  if (drag.id !== e.pointerId) return
  const dx = e.clientX - drag.x
  const dy = e.clientY - drag.y
  if (Math.hypot(dx, dy) > 4) drag.moved = true

  const ch = CHAPTERS[actIdx]
  const p = drag.picked
  if (p && p[0] === 'stick' && (ch.id === 'sticks' || studioMode)) {
    const q = Math.max(36, scale * 0.011, Math.hypot(dx, dy))
    input.x = dx / q
    input.y = -dy / q
    return
  }
  if (p && p[0] === 'dpad' && (ch.id === 'tactile' || studioMode)) {
    updateDpadFromPointer(e)
    return
  }
  if (p && p[0] === 'shoulder' && p[2] === 'T' && (ch.id === 'shoulders' || studioMode)) {
    const val = clamp(0.25 + dy / 110, 0, 1)
    input[p[1] === 'R' ? 'rt' : 'lt'] = val
    if (liveRangeSync) liveRangeSync(val * 100)
    return
  }

  manualX = drag.ox + dx * 0.0075
  manualY = clamp(drag.oy + dy * 0.0075, -1.35, 1.35)
})

function endDrag(e) {
  if (!drag || drag.id !== e.pointerId) return
  const { picked, moved } = drag
  drag = null

  const ch = CHAPTERS[actIdx]
  if (!moved && ch.id === 'xray' && picked && picked[0] === 'organ') {
    setOrganUI(picked[1])
    acoustic.click(680, 0.032)
    return
  }

  if (picked && (picked[0] === 'stick' || picked[0] === 'dpad' || picked[0] === 'shoulder')) {
    if (picked[0] === 'stick') { input.x = 0; input.y = 0 }
    if (picked[0] === 'dpad') { input.dx = 0; input.dy = 0 }
    if (picked[0] === 'shoulder' && picked[2] === 'T') {
      input.rt = 0; input.lt = 0
      if (liveRangeSync) liveRangeSync(0)
    }
  }
}
glCanvas.addEventListener('pointerup', endDrag)
glCanvas.addEventListener('pointercancel', endDrag)
glCanvas.addEventListener('lostpointercapture', endDrag)

// Optical X-Ray Blade Direct Drag & Keyboard Scrubbing
let draggingBlade = false
bladeEl.addEventListener('pointerdown', e => {
  e.stopPropagation()
  draggingBlade = true
  bladeEl.classList.add('is-dragging')
  bladeEl.setPointerCapture(e.pointerId)
})
bladeEl.addEventListener('pointermove', e => {
  if (!draggingBlade) return
  const minFrac = phone ? 0.14 : 0.36
  bladeTarget = clamp(e.clientX / w, minFrac, 0.88)
  bladeFrac = bladeTarget
})
const stopBlade = () => {
  draggingBlade = false
  bladeEl.classList.remove('is-dragging')
}
bladeEl.addEventListener('pointerup', stopBlade)
bladeEl.addEventListener('pointercancel', stopBlade)
bladeEl.addEventListener('keydown', e => {
  if (e.key === 'ArrowLeft') { bladeTarget = clamp(bladeTarget - 0.04, 0.36, 0.88); e.preventDefault() }
  if (e.key === 'ArrowRight') { bladeTarget = clamp(bladeTarget + 0.04, 0.36, 0.88); e.preventDefault() }
})

window.addEventListener('pointermove', e => {
  pointer.x = e.clientX
  pointer.y = e.clientY
  pointer.nx = (e.clientX / w - 0.5) * 2
  pointer.ny = (e.clientY / h - 0.5) * 2
})

// Smooth Debounced Wheel Stepping (Shift+Wheel or Studio Mode zooms 3D hardware)
let wheelLock = 0
window.addEventListener('wheel', e => {
  if (studioMode || e.shiftKey) {
    e.preventDefault()
    zoom = clamp(zoom * Math.exp(-e.deltaY * 0.001), 0.72, 1.75)
    return
  }
  const now = performance.now()
  if (now - wheelLock < 460 || Math.abs(e.deltaY) < 16) return
  wheelLock = now
  stepBeat(e.deltaY > 0 ? 1 : -1)
}, { passive: false })

// Keyboard Navigation (Supports ArrowDown/Up for vertical scroll Prelude + ArrowRight/Left/Space)
window.addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT') return
  const ch = CHAPTERS[actIdx]

  if (e.key === 'Escape') {
    if (studioMode) exitStudio()
    else goTo(0, 0)
    return
  }
  if (studioMode) return

  if (e.key === 'ArrowRight' || e.key === 'ArrowDown' || e.key === ' ' || e.key === 'PageDown') {
    e.preventDefault()
    stepBeat(1)
  } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp' || e.key === 'PageUp') {
    e.preventDefault()
    stepBeat(-1)
  } else if (/^[1-8]$/.test(e.key)) {
    goTo(Number(e.key) - 1, 0)
  } else if ('ABXY'.includes(e.key.toUpperCase()) && ch.id === 'tactile') {
    userInteractedAct = true
    tapFaceButton(e.key.toUpperCase())
  }
})

// Real Browser Gamepad API Support
let padActive = false
function pollGamepad() {
  let pad
  try {
    pad = Array.from(navigator.getGamepads?.() || []).find(p => p?.mapping === 'standard')
  } catch {}
  if (!pad) {
    if (padActive) { releaseInputs(); padActive = false }
    return
  }
  const a = pad.axes
  const b = pad.buttons
  const val = i => b[i]?.value || 0
  const engaged = [...b].some(o => o.pressed) || a.some(v => Math.abs(v) > 0.14)
  if (!engaged && !padActive) return
  padActive = engaged

  rightStick = Math.hypot(a[2], a[3]) > Math.hypot(a[0], a[1])
  input.x = a[rightStick ? 2 : 0] || 0
  input.y = -(a[rightStick ? 3 : 1] || 0)
  input.lt = val(6)
  input.rt = val(7)
  if (CHAPTERS[actIdx].id === 'shoulders' && liveRangeSync) {
    userInteractedAct = true
    liveRangeSync(Math.max(input.lt, input.rt) * 100)
  }
  const btnIdx = [0, 1, 2, 3].find(k => val(k) > 0.5)
  if (btnIdx !== undefined) {
    const k = 'ABXY'[btnIdx]
    if (input.btn !== k) { userInteractedAct = true; tapFaceButton(k) }
  }
  input.dx = val(15) - val(14)
  input.dy = val(12) - val(13)
  input.bumper = val(4) ? 'L' : val(5) ? 'R' : ''
}

// ============================================================================
// RESIZE & BOOT
// ============================================================================
function resize() {
  w = stageEl.clientWidth || window.innerWidth
  h = stageEl.clientHeight || window.innerHeight
  ratio = Math.min(window.devicePixelRatio || 1, 1.75)
  phone = matchMedia('(max-width: 820px), (max-aspect-ratio: 11/10)').matches
  gen.resize(w, h, ratio)
  if (renderer) {
    renderer.setPixelRatio(ratio)
    renderer.setSize(w, h, false)
    cam.left = -w / 2
    cam.right = w / 2
    cam.top = h / 2
    cam.bottom = -h / 2
    cam.updateProjectionMatrix()
  }
  syncPreludeScroll()
}
window.addEventListener('resize', resize)
resize()

window.__xboxExhibit = {
  goTo,
  stepBeat,
  enterStudio,
  exitStudio,
  setOrgan: i => setOrganUI(i),
  setBlade: f => { bladeTarget = f; bladeFrac = f },
  tapFaceButton,
  pulseBumper,
  setTrigger: v => { userInteractedAct = true; input.rt = v; if (liveRangeSync) liveRangeSync(v * 100) },
  getState: () => ({ actIdx, beatIdx, actId: CHAPTERS[actIdx].id, studioMode, ready })
}

boot3D().catch(err => {
  console.error(err)
  if (loaderEl) loaderEl.textContent = '无法启动三维视图，请使用支持 WebGL 2 的现代浏览器。'
})
