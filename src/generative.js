// Real-time Generative & 3D-Coupled Visual Engine (V3 — Pure Creative-Coding Prelude + Macro-Locked Showcase + Darkroom Finale)

import { ERAS, ABXY_META } from './narrative.js'

const PI = Math.PI
const TAU = PI * 2
const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v))
const lerp = (a, b, t) => a + (b - a) * t
const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}
const hash = i => {
  const v = Math.sin(i * 127.1 + 311.7) * 43758.5453123
  return v - Math.floor(v)
}

class GlyphSampler {
  constructor() {
    this.cache = new Map()
    this.off = document.createElement('canvas')
    this.off.width = 240
    this.off.height = 88
    this.ctx = this.off.getContext('2d', { willReadFrequently: true })
  }

  getMask(text) {
    if (this.cache.has(text)) return this.cache.get(text)
    const { width: W, height: H } = this.off
    const c = this.ctx
    c.clearRect(0, 0, W, H)
    c.fillStyle = '#ffffff'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    const size = text.length <= 1 ? 68 : text.length <= 4 ? 62 : 42
    c.font = `900 ${size}px "Segoe UI", "Arial Black", "Microsoft YaHei UI", sans-serif`
    c.fillText(text, W * 0.5, H * 0.53)
    const raw = c.getImageData(0, 0, W, H).data
    const alpha = new Float32Array(W * H)
    for (let i = 0; i < W * H; i++) alpha[i] = raw[i * 4 + 3] / 255
    const mask = { W, H, alpha }
    this.cache.set(text, mask)
    return mask
  }

  sample(mask, u, v) {
    if (!mask || u < 0 || u >= 1 || v < 0 || v >= 1) return 0
    const x = Math.min(mask.W - 1, Math.floor(u * mask.W))
    const y = Math.min(mask.H - 1, Math.floor(v * mask.H))
    return mask.alpha[y * mask.W + x]
  }
}

export class GenerativeStage {
  constructor(bgCanvas, fxCanvas) {
    this.bg = bgCanvas
    this.fx = fxCanvas
    this.bc = bgCanvas.getContext('2d')
    this.fc = fxCanvas.getContext('2d')
    this.glyphs = new GlyphSampler()

    this.w = 1280
    this.h = 720
    this.ratio = 1

    this.ripples = []
    this.bumperWave = new Float32Array(76)
    this.triggerWave = new Float32Array(76)
    this.waveAccum = 0
    this.stickTrail = []

    this.droplets = Array.from({ length: 68 }, (_, i) => ({
      side: i % 2 === 0 ? -1 : 1,
      u: (hash(i * 3.1) - 0.5) * 1.45,
      v: (hash(i * 7.3) - 0.5) * 1.65,
      vy: 0,
      phase: hash(i * 11.7) * TAU
    }))

    this.inParticles = Array.from({ length: 36 }, (_, i) => ({
      t: hash(i * 5.7),
      lane: i % 4,
      speed: 0.44 + hash(i * 9.3) * 0.34,
      size: 1.5 + hash(i * 2.1) * 1.4
    }))
    this.outRings = [0, 0.33, 0.66]

    // Prelude generative orbital telemetry particles
    this.preludeMotes = Array.from({ length: 72 }, (_, i) => ({
      ang: hash(i * 3.7) * TAU,
      rad: 0.22 + hash(i * 8.9) * 0.78,
      speed: (hash(i * 5.1) - 0.5) * 0.35,
      size: 1.0 + hash(i * 13.3) * 1.6,
      phase: hash(i * 17.7) * TAU
    }))

    this.eraMorph = { ...ERAS[0] }
    this.flashLetter = ''
    this.flashAlpha = 0
    this.flashColor = '#9EF74C'
  }

  resize(w, h, ratio) {
    this.w = w
    this.h = h
    this.ratio = ratio
    for (const [c, ctx] of [[this.bg, this.bc], [this.fx, this.fc]]) {
      c.width = Math.round(w * ratio)
      c.height = Math.round(h * ratio)
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
    }
  }

  emitChromaticRipple(key, x, y) {
    const meta = ABXY_META[key]
    if (!meta) return
    this.ripples.push({
      x, y,
      r: 12,
      maxR: Math.min(this.w, this.h) * 0.42,
      alpha: 0.98,
      color: meta.color,
      key
    })
    this.flashLetter = key
    this.flashAlpha = 1
    this.flashColor = meta.color
  }

  render(dt, state) {
    const { bc, fc, w, h } = this
    bc.clearRect(0, 0, w, h)
    fc.clearRect(0, 0, w, h)

    const { actId } = state

    if (actId === 'prelude') {
      this.drawPrelude(dt, state)
      return
    }

    this.drawStudioGlow(state)

    if (actId === 'reveal') {
      this.drawRevealAura(state)
    } else if (actId === 'sticks') {
      this.drawThumbVectorField(dt, state)
    } else if (actId === 'tactile') {
      this.drawTactileField(dt, state)
    } else if (actId === 'shoulders') {
      this.drawShoulderTelemetry(dt, state)
    } else if (actId === 'grips') {
      this.drawGripTopography(dt, state)
    } else if (actId === 'xray') {
      this.drawXRayAtmosphere(dt, state)
    } else if (actId === 'finale') {
      this.drawFinaleDarkroom(state)
    }
  }

  drawStudioGlow(state) {
    const { bc, w, h } = this
    const [mx, my] = state.modelCenter
    const g = bc.createRadialGradient(mx, my, 16, mx, my, Math.max(w, h) * 0.50)
    const accent = state.actId === 'finale'
      ? 'rgba(110, 198, 60, 0.085)'
      : state.actId === 'xray'
        ? 'rgba(130, 232, 62, 0.14)'
        : 'rgba(104, 188, 58, 0.125)'
    g.addColorStop(0, accent)
    g.addColorStop(0.45, 'rgba(18, 34, 22, 0.18)')
    g.addColorStop(1, 'rgba(6, 9, 8, 0)')
    bc.fillStyle = g
    bc.fillRect(0, 0, w, h)

    // Grounded soft floor shadow strictly on full-body views
    if ((state.actId === 'reveal' || state.actId === 'studio') && !state.studioMode) {
      const sy = my + state.modelWidth * 0.39
      const sg = bc.createRadialGradient(mx, sy, 4, mx, sy, state.modelWidth * 0.44)
      sg.addColorStop(0, 'rgba(0, 0, 0, 0.68)')
      sg.addColorStop(1, 'rgba(0, 0, 0, 0)')
      bc.save()
      bc.translate(mx, sy)
      bc.scale(1, 0.12)
      bc.fillStyle = sg
      bc.beginPath()
      bc.arc(0, 0, state.modelWidth * 0.45, 0, TAU)
      bc.fill()
      bc.restore()
    }
  }

  // ============================================================================
  // ACT 00 — PURE CREATIVE CODING PRELUDE (ZERO 3D MODEL!)
  // Evolves seamlessly across the 4 scroll-revealed story beats:
  // Beat 0: Living Micro-Dot Optical Matrix sculpting monumental "XBOX"
  // Beat 1: 2001 Duke giant generative CAD blueprint + dot-matrix "2001"
  // Beat 2: 2002->2013 Parametric spline shrinkage + ghost time-lapse shells
  // Beat 3: 2020 Series X|S tight contour + 8-year-old hand halo + converging motes
  // ============================================================================
  drawPrelude(dt, state) {
    const { bc, fc, w, h } = this
    const { beatIndex, clock, pointer, phone } = state

    const stageCx = phone ? w * 0.5 : w * 0.68
    const stageCy = phone ? h * 0.25 : h * 0.50
    const baseSpan = phone ? Math.min(w * 0.72, 300) : Math.min(w * 0.40, h * 0.56)

    // Subtle darkroom volumetric glow centered on right generative arena
    const glow = bc.createRadialGradient(stageCx, stageCy, 10, stageCx, stageCy, Math.max(w, h) * 0.46)
    glow.addColorStop(0, beatIndex === 3 ? 'rgba(158, 247, 76, 0.14)' : 'rgba(116, 208, 62, 0.10)')
    glow.addColorStop(0.5, 'rgba(14, 28, 19, 0.16)')
    glow.addColorStop(1, 'rgba(6, 9, 8, 0)')
    bc.fillStyle = glow
    bc.fillRect(0, 0, w, h)

    // Beat 0: Full-arena Optical Micro-Dot Field sculpting monumental "XBOX" + subtle orbital telemetry
    if (beatIndex === 0) {
      const mask = this.glyphs.getMask('XBOX')
      const spacing = phone ? 10 : Math.max(11, Math.round(w / 108))
      const boxW = phone ? w * 0.84 : w * 0.50
      const boxH = boxW * 0.36
      const boxX = stageCx - boxW * 0.5
      const boxY = stageCy - boxH * 0.5

      const fieldLeft = phone ? w * 0.05 : w * 0.40
      const fieldRight = w * 0.96
      const fieldTop = h * 0.10
      const fieldBot = phone ? h * 0.44 : h * 0.88

      for (let y = fieldTop; y <= fieldBot; y += spacing) {
        const vField = (y - fieldTop) / (fieldBot - fieldTop)
        const vGlyph = (y - boxY) / boxH
        for (let x = fieldLeft; x <= fieldRight; x += spacing) {
          const uField = (x - fieldLeft) / (fieldRight - fieldLeft)
          const uGlyph = (x - boxX) / boxW
          const g = (uGlyph >= 0 && uGlyph <= 1 && vGlyph >= 0 && vGlyph <= 1)
            ? this.glyphs.sample(mask, uGlyph, vGlyph)
            : 0

          const wave = 0.5 + 0.5 * Math.sin(uField * 6.4 - clock * 1.15 + vField * 2.6)
          const pd = Math.hypot(x - pointer.x, y - pointer.y)
          const lens = Math.exp(-(pd * pd) / (2 * 145 * 145))

          // Subtle optical displacement near pointer
          const push = lens * 4.5
          const ang = Math.atan2(y - pointer.y, x - pointer.x)
          const px = x + Math.cos(ang) * push
          const py = y + Math.sin(ang) * push

          const edge = smoothstep(0, 0.14, uField) * smoothstep(1, 0.86, uField) *
            smoothstep(0, 0.14, vField) * smoothstep(1, 0.86, vField)
          if (edge < 0.02) continue

          const alpha = clamp((0.05 + 0.04 * wave + lens * 0.18) * edge + g * (0.34 + 0.22 * wave + lens * 0.36), 0, 0.92)
          const rad = 0.85 + g * (1.55 + lens * 1.1) + lens * 0.5

          bc.fillStyle = g > 0.2
            ? `rgba(158, 247, 76, ${alpha.toFixed(3)})`
            : `rgba(186, 208, 196, ${alpha.toFixed(3)})`
          bc.beginPath()
          bc.arc(px, py, rad, 0, TAU)
          bc.fill()
        }
      }

      // Delicate rotating compass arcs framing the optical typography
      fc.save()
      fc.translate(stageCx, stageCy)
      fc.strokeStyle = 'rgba(158, 247, 76, 0.16)'
      fc.lineWidth = 1
      for (let i = 0; i < 2; i++) {
        const r = baseSpan * (0.58 + i * 0.12)
        const rot = clock * (i === 0 ? 0.12 : -0.08)
        fc.beginPath()
        fc.arc(0, 0, r, rot, rot + PI * 0.42)
        fc.stroke()
        fc.beginPath()
        fc.arc(0, 0, r, rot + PI, rot + PI * 1.42)
        fc.stroke()
      }
      fc.restore()
      return
    }

    // Beats 1, 2, 3: Real-Time Parametric CAD Silhouette Morph (2001 Duke -> 2005 360 -> 2020 Series X|S)
    const eraIdx = beatIndex === 1 ? 0 : beatIndex === 2 ? 2 : 3
    const targetEra = ERAS[eraIdx]
    const k = state.motion ? 1 - Math.exp(-5.2 * dt) : 1
    for (const prop of ['widthScale', 'heightScale', 'waistPinch', 'shoulderRound', 'gripFlare']) {
      this.eraMorph[prop] = lerp(this.eraMorph[prop], targetEra[prop], k)
    }

    // 1. Open-sky dot-matrix era year above generative contour
    const mask = this.glyphs.getMask(targetEra.year)
    const spacing = phone ? 8 : 9
    const yBoxW = phone ? w * 0.52 : Math.min(w * 0.28, 340)
    const yBoxH = yBoxW * 0.32
    const yBoxX = stageCx - yBoxW * 0.5
    const yBoxY = phone ? h * 0.04 : Math.max(54, stageCy - baseSpan * 0.64)

    for (let y = yBoxY; y <= yBoxY + yBoxH; y += spacing) {
      const v = (y - yBoxY) / yBoxH
      for (let x = yBoxX; x <= yBoxX + yBoxW; x += spacing) {
        const u = (x - yBoxX) / yBoxW
        const g = this.glyphs.sample(mask, u, v)
        if (g < 0.08) continue
        const pulse = 0.5 + 0.5 * Math.sin(clock * 1.5 + u * 4.2)
        const a = g * (0.34 + 0.16 * pulse)
        bc.fillStyle = `rgba(158, 247, 76, ${a.toFixed(3)})`
        bc.beginPath()
        bc.arc(x, y, 0.95 + g * 1.35, 0, TAU)
        bc.fill()
      }
    }

    // 2. Parametric Silhouette Builder (pure algorithmic geometry — NO 3D mesh!)
    const drawCadContour = (spec, strokeStyle, lineWidth, dashed = false, fillInternal = false) => {
      const hw = baseSpan * 0.48 * spec.widthScale
      const hh = baseSpan * 0.33 * spec.heightScale
      const pinch = spec.waistPinch * hh * 0.32
      const flare = spec.gripFlare
      const sr = spec.shoulderRound

      fc.save()
      fc.translate(stageCx, stageCy + baseSpan * 0.06)
      fc.strokeStyle = strokeStyle
      fc.lineWidth = lineWidth
      if (dashed) fc.setLineDash([4, 6])

      fc.beginPath()
      fc.moveTo(0, -hh * 0.96)
      fc.bezierCurveTo(hw * (0.48 + sr * 0.08), -hh * 0.96, hw * 0.85, -hh * (0.86 - sr * 0.08), hw * 0.93, -hh * 0.35)
      fc.bezierCurveTo(hw * 1.02 * flare, hh * 0.16, hw * 1.03 * flare, hh * 0.68, hw * 0.80 * flare, hh * 0.98)
      fc.bezierCurveTo(hw * 0.57, hh * 1.04, hw * 0.44, hh * (0.56 - pinch / hh), hw * 0.28, hh * (0.42 - pinch / hh))
      fc.bezierCurveTo(hw * 0.12, hh * (0.37 - pinch / hh), -hw * 0.12, hh * (0.37 - pinch / hh), -hw * 0.28, hh * (0.42 - pinch / hh))
      fc.bezierCurveTo(-hw * 0.44, hh * (0.56 - pinch / hh), -hw * 0.57, hh * 1.04, -hw * 0.80 * flare, hh * 0.98)
      fc.bezierCurveTo(-hw * 1.03 * flare, hh * 0.68, -hw * 1.02 * flare, hh * 0.16, -hw * 0.93, -hh * 0.35)
      fc.bezierCurveTo(-hw * 0.85, -hh * (0.86 - sr * 0.08), -hw * (0.48 + sr * 0.08), -hh * 0.96, 0, -hh * 0.96)
      fc.closePath()
      fc.stroke()

      if (fillInternal) {
        // Subtle architectural cross-axis & internal scanline mesh inside contour
        fc.save()
        fc.clip()
        fc.setLineDash([])
        fc.strokeStyle = 'rgba(158, 247, 76, 0.09)'
        fc.lineWidth = 1
        const step = 14
        const drift = (clock * 14) % step
        for (let y = -hh * 1.1 + drift; y < hh * 1.2; y += step) {
          fc.beginPath()
          fc.moveTo(-hw * 1.2, y)
          fc.lineTo(hw * 1.2, y)
          fc.stroke()
        }
        // Subtle symmetry crosshairs & primary thumb circles inside blueprint
        fc.strokeStyle = 'rgba(158, 247, 76, 0.26)'
        fc.beginPath()
        fc.arc(-hw * 0.42, -hh * 0.28, hw * 0.14, 0, TAU)
        fc.stroke()
        fc.beginPath()
        fc.arc(hw * 0.42, -hh * 0.28, hw * 0.14, 0, TAU)
        fc.stroke()
        fc.beginPath()
        fc.arc(hw * 0.18, hh * 0.06, hw * 0.11, 0, TAU)
        fc.stroke()
        fc.restore()
      }
      fc.restore()
    }

    // Ghost 2001 Duke outline on Beats 2 & 3 so the 20-year shrinkage is viscerally legible
    if (beatIndex >= 2) {
      drawCadContour(ERAS[0], 'rgba(196, 214, 204, 0.16)', 1, true, false)
    }
    if (beatIndex === 3) {
      drawCadContour(ERAS[2], 'rgba(196, 214, 204, 0.11)', 1, true, false)
    }

    // Active glowing parametric blueprint contour
    drawCadContour(this.eraMorph, 'rgba(158, 247, 76, 0.78)', 1.6, false, true)

    // Beat 3: 8-year-old hand inner comfort envelope + converging micro-dot anticipation energy
    if (beatIndex === 3) {
      const innerPulse = 0.34 + 0.18 * Math.sin(clock * 2.2)
      drawCadContour({
        widthScale: 0.90,
        heightScale: 0.90,
        waistPinch: 0.78,
        shoulderRound: 0.96,
        gripFlare: 0.92
      }, `rgba(158, 247, 76, ${innerPulse.toFixed(3)})`, 1.15, true, false)

      bc.save()
      for (const m of this.preludeMotes) {
        const pull = 1 - ((clock * 0.18 + m.rad) % 1)
        const r = baseSpan * (0.28 + pull * 0.65)
        const a = m.ang + clock * m.speed
        const x = stageCx + Math.cos(a) * r
        const y = stageCy + baseSpan * 0.06 + Math.sin(a) * r * 0.72
        const alpha = Math.sin(pull * PI) * 0.55
        bc.fillStyle = `rgba(158, 247, 76, ${alpha.toFixed(3)})`
        bc.beginPath()
        bc.arc(x, y, m.size, 0, TAU)
        bc.fill()
      }
      bc.restore()
    }

    // Caliper dimension line beneath blueprint
    const calY = stageCy + baseSpan * 0.49
    const halfSpan = baseSpan * 0.48 * this.eraMorph.widthScale
    fc.save()
    fc.strokeStyle = 'rgba(158, 247, 76, 0.46)'
    fc.lineWidth = 1
    fc.beginPath()
    fc.moveTo(stageCx - halfSpan, calY)
    fc.lineTo(stageCx + halfSpan, calY)
    fc.moveTo(stageCx - halfSpan, calY - 5)
    fc.lineTo(stageCx - halfSpan, calY + 5)
    fc.moveTo(stageCx + halfSpan, calY - 5)
    fc.lineTo(stageCx + halfSpan, calY + 5)
    fc.stroke()

    fc.fillStyle = 'rgba(220, 234, 224, 0.78)'
    fc.font = '500 12.5px "JetBrains Mono", "Consolas", "Microsoft YaHei UI", monospace'
    fc.textAlign = 'center'
    fc.textBaseline = 'top'
    fc.fillText(`${targetEra.code} · ${targetEra.note}`, stageCx, calY + 9)
    fc.restore()
  }

  // ACT 01 — Subtle Museum Framing Rings around the MASSIVE CENTERED 3D HERO
  drawRevealAura(state) {
    const { bc, w, h } = this
    const [mx, my] = state.modelCenter
    const mw = state.modelWidth
    const { clock } = state

    // Delicate ambient dot constellation softly framing the wide stage edges
    bc.save()
    const step = 28
    for (let y = h * 0.24; y <= h * 0.86; y += step) {
      for (let x = w * 0.08; x <= w * 0.92; x += step) {
        const d = Math.hypot((x - mx) / (mw * 0.65), (y - my) / (mw * 0.45))
        if (d < 0.78 || d > 1.38) continue
        const ring = Math.sin(clamp((d - 0.78) / 0.60) * PI)
        const tw = 0.5 + 0.5 * Math.sin(clock * 1.1 + x * 0.01 + y * 0.01)
        const a = ring * (0.06 + 0.07 * tw)
        bc.fillStyle = `rgba(158, 247, 76, ${a.toFixed(3)})`
        bc.beginPath()
        bc.arc(x, y, 1.0, 0, TAU)
        bc.fill()
      }
    }
    bc.restore()
  }

  // ACT 02 — Clean Ergonomic Symmetry Axis & Thumb Pivot Arcs (No dipole clutter)
  drawThumbVectorField(dt, state) {
    const { fc } = this
    const { pts, ease, clock, beatIndex, rightStick } = state
    if (!pts.stickL || !pts.stickR || !pts.abxyCenter) return

    const [lx, ly] = pts.stickL
    const [rx, ry] = pts.stickR
    const [ax, ay] = pts.abxyCenter

    if (state.frontFacing > 0.35) {
      fc.save()
      // Horizontal primary symmetry axis uniting Left Stick and ABXY
      if (beatIndex === 0) {
        fc.strokeStyle = 'rgba(158, 247, 76, 0.72)'
        fc.lineWidth = 1.4
        fc.setLineDash([5, 6])
        fc.beginPath()
        fc.moveTo(lx, ly)
        fc.lineTo(ax, ay)
        fc.stroke()
        fc.setLineDash([])
      }

      // Beat 1: Crisp inward pivot arc from ABXY -> macro-zoomed Right Stick
      if (beatIndex >= 1) {
        fc.strokeStyle = 'rgba(158, 247, 76, 0.84)'
        fc.lineWidth = 1.8
        fc.beginPath()
        fc.moveTo(ax, ay)
        fc.quadraticCurveTo((ax + rx) * 0.5 + 22, (ay + ry) * 0.5 + 24, rx, ry)
        fc.stroke()
      }

      // Live tactile stick deflection halos + spring vector
      for (const side of ['L', 'R']) {
        if (beatIndex === 1 && side === 'L') continue
        const [sx, sy] = side === 'L' ? [lx, ly] : [rx, ry]
        const [tx, ty] = side === 'L' ? pts.stickTipL : pts.stickTipR
        const isActive = (side === 'R') === rightStick
        const mag = isActive ? Math.hypot(ease.x, ease.y) : 0
        const rad = state.scale * 0.0155
        const breath = 1 + 0.035 * Math.sin(clock * 2.2 + (side === 'R' ? 1.5 : 0))

        fc.strokeStyle = mag > 0.06 ? 'rgba(158, 247, 76, 0.94)' : 'rgba(158, 247, 76, 0.52)'
        fc.lineWidth = mag > 0.06 ? 2.1 : 1.35
        fc.beginPath()
        fc.arc(sx, sy, rad * breath, 0, TAU)
        fc.stroke()

        if (mag > 0.06) {
          const ex = sx + (tx - sx) * 2.6
          const ey = sy + (ty - sy) * 2.6
          fc.strokeStyle = '#9EF74C'
          fc.lineWidth = 2.4
          fc.beginPath()
          fc.moveTo(sx, sy)
          fc.lineTo(ex, ey)
          fc.stroke()
          fc.fillStyle = '#9EF74C'
          fc.beginPath()
          fc.arc(ex, ey, 3.6, 0, TAU)
          fc.fill()

          this.stickTrail.push({ x: ex, y: ey, a: 0.78 })
          if (this.stickTrail.length > 26) this.stickTrail.shift()
        }
      }

      if (this.stickTrail.length > 1) {
        for (let i = 1; i < this.stickTrail.length; i++) {
          const p0 = this.stickTrail[i - 1]
          const p1 = this.stickTrail[i]
          p0.a *= Math.exp(-3.4 * dt)
          if (p1.a < 0.02) continue
          fc.strokeStyle = `rgba(158, 247, 76, ${(p1.a * 0.58).toFixed(3)})`
          fc.lineWidth = 1.7
          fc.beginPath()
          fc.moveTo(p0.x, p0.y)
          fc.lineTo(p1.x, p1.y)
          fc.stroke()
        }
        this.stickTrail = this.stickTrail.filter(p => p.a > 0.025)
      }
      fc.restore()
    }
  }

  // ACT 03 — Macro ABXY Chromatic Ripple Field (Beat 0) & Macro 8-Way D-Pad Resonance (Beat 1)
  drawTactileField(dt, state) {
    const { bc, fc, w, h } = this
    const { pts, ease, clock, beatIndex, phone } = state
    const isDpadBeat = beatIndex >= 1

    this.flashAlpha = Math.max(0, this.flashAlpha - dt * 0.95)
    for (const rp of this.ripples) {
      rp.r += dt * 310
      rp.alpha = clamp(1 - rp.r / rp.maxR, 0, 1)
    }
    this.ripples = this.ripples.filter(rp => rp.alpha > 0.02)

    // Confine dot resonance field around the active macro subject (RIGHT on Beat 0, LEFT on Beat 1!)
    const minX = phone ? w * 0.05 : isDpadBeat ? w * 0.04 : w * 0.36
    const maxX = phone ? w * 0.95 : isDpadBeat ? w * 0.62 : w * 0.96
    const minY = h * 0.08
    const maxY = phone ? h * 0.52 : h * 0.88
    const step = 16
    const letterMask = (!isDpadBeat && this.flashAlpha > 0.05) ? this.glyphs.getMask(this.flashLetter) : null

    for (let y = minY; y <= maxY; y += step) {
      for (let x = minX; x <= maxX; x += step) {
        const edge = smoothstep(minX, minX + 48, x) * smoothstep(maxX, maxX - 48, x) *
          smoothstep(minY, minY + 42, y) * smoothstep(maxY, maxY - 42, y)
        if (edge < 0.02) continue

        let boost = 0
        let col = null
        for (const rp of this.ripples) {
          const dist = Math.abs(Math.hypot(x - rp.x, y - rp.y) - rp.r)
          if (dist < 36) {
            const wv = (1 - dist / 36) * rp.alpha
            if (wv > boost) { boost = wv; col = rp.color }
          }
        }

        let glyphBoost = 0
        if (letterMask && pts.abxyCenter) {
          const u = (x - (pts.abxyCenter[0] - 110)) / 220
          const v = (y - Math.max(36, pts.abxyCenter[1] - 255)) / 120
          glyphBoost = this.glyphs.sample(letterMask, u, v) * this.flashAlpha * 0.65
        }

        const ambient = 0.065 + 0.035 * Math.sin(clock * 1.45 + x * 0.014 - y * 0.014)
        const alpha = (ambient + boost * 0.74 + glyphBoost) * edge
        if (alpha < 0.02) continue

        if (boost > 0.08 || glyphBoost > 0.08) {
          bc.fillStyle = col || this.flashColor
          bc.globalAlpha = clamp(alpha, 0, 0.92)
        } else {
          bc.fillStyle = '#afc4b8'
          bc.globalAlpha = alpha
        }
        const rad = 0.9 + boost * 2.5 + glyphBoost * 1.8
        bc.beginPath()
        bc.arc(x, y, rad, 0, TAU)
        bc.fill()
      }
    }
    bc.globalAlpha = 1

    for (const rp of this.ripples) {
      fc.save()
      fc.strokeStyle = rp.color
      fc.globalAlpha = rp.alpha * 0.72
      fc.lineWidth = 2.0
      fc.beginPath()
      fc.arc(rp.x, rp.y, rp.r, 0, TAU)
      fc.stroke()
      fc.restore()
    }

    // Beat 0: Crisp diamond linkage on macro-zoomed ABXY
    if (!isDpadBeat && pts.btnA && pts.btnB && pts.btnX && pts.btnY && state.frontFacing > 0.35) {
      fc.save()
      fc.strokeStyle = 'rgba(224, 240, 230, 0.34)'
      fc.lineWidth = 1.35
      fc.beginPath()
      fc.moveTo(...pts.btnY)
      fc.lineTo(...pts.btnB)
      fc.lineTo(...pts.btnA)
      fc.lineTo(...pts.btnX)
      fc.closePath()
      fc.stroke()

      if (state.activeBtn && pts['btn' + state.activeBtn]) {
        const [bx, by] = pts['btn' + state.activeBtn]
        fc.strokeStyle = ABXY_META[state.activeBtn].color
        fc.lineWidth = 2.8
        fc.beginPath()
        fc.arc(bx, by, state.scale * 0.0085, 0, TAU)
        fc.stroke()
      }
      fc.restore()
    }

    // Beat 1: Precision 8-sector resonance dial on macro-zoomed Hybrid D-Pad
    if (isDpadBeat && pts.dpad && state.frontFacing > 0.35) {
      const [dx, dy] = pts.dpad
      const r = state.scale * 0.0165
      const mag = Math.hypot(ease.dx, ease.dy)
      const activeIdx = mag > 0.22 ? Math.round(Math.atan2(ease.dy, ease.dx) * 4 / PI + 8) % 8 : -1

      fc.save()
      fc.translate(dx, dy)
      for (let i = 0; i < 8; i++) {
        const ang = -i * PI / 4
        const isCardinal = i % 2 === 0
        const on = i === activeIdx
        fc.save()
        fc.rotate(ang)
        if (isCardinal) {
          fc.strokeStyle = on ? '#9EF74C' : 'rgba(182, 224, 174, 0.58)'
          fc.lineWidth = on ? 3.2 : 1.55
          fc.beginPath()
          fc.moveTo(r * 0.85, 0)
          fc.lineTo(r * (on ? 1.24 : 1.09), 0)
          fc.stroke()
        } else {
          fc.strokeStyle = on ? '#9EF74C' : 'rgba(158, 247, 76, 0.48)'
          fc.lineWidth = on ? 3.5 : 1.7
          fc.beginPath()
          fc.arc(0, 0, r * (on ? 1.05 : 0.96), -0.22, 0.22)
          fc.stroke()
        }
        fc.restore()
      }
      fc.restore()
    }
  }

  // ACT 04 — Macro Shoulder Telemetry: Concentric Trigger Arcs + Dual Oscilloscope (Beat 1)
  drawShoulderTelemetry(dt, state) {
    const { fc, w, h } = this
    const { pts, ease, clock, bumperActive, beatIndex, phone } = state

    this.waveAccum += dt
    while (this.waveAccum >= 0.022) {
      this.waveAccum -= 0.022
      this.bumperWave.copyWithin(0, 1)
      this.triggerWave.copyWithin(0, 1)
      this.bumperWave[this.bumperWave.length - 1] = bumperActive ? 1 : 0
      this.triggerWave[this.triggerWave.length - 1] = Math.max(ease.rt, ease.lt)
    }

    if (!pts.rb || !pts.rt) return
    const [rbx, rby] = pts.rb
    const [rtx, rty] = pts.rt

    const pull = Math.max(ease.rt, ease.lt)
    fc.save()
    for (let i = 0; i < 4; i++) {
      const rad = 32 + i * 16 + pull * 30
      const a = (0.18 + pull * 0.58) * (1 - i * 0.2)
      fc.strokeStyle = `rgba(170, 255, 92, ${a.toFixed(3)})`
      fc.lineWidth = 1.4 + pull * 1.0
      fc.beginPath()
      fc.arc(rtx, rty + 10, rad, -PI * 0.78, -PI * 0.22)
      fc.stroke()
    }

    if (bumperActive) {
      fc.strokeStyle = '#9EF74C'
      fc.lineWidth = 2.4
      fc.beginPath()
      fc.arc(rbx, rby, 18 + Math.sin(clock * 18) * 2, 0, TAU)
      fc.stroke()
    }

    // Show clean oscilloscope on Beat 1 moved down cleanly into open lower-right space (no dock below it!)
    if (!phone && beatIndex >= 1) {
      const gw = Math.min(340, w * 0.30)
      const gx = w - gw - Math.max(44, w * 0.052)
      const gy = h - 184

      for (const [px, py, col] of [[rbx, rby, '#D8F5E3'], [rtx, rty, '#AAFF5C']]) {
        fc.fillStyle = col
        fc.beginPath()
        fc.arc(px, py, 3.2, 0, TAU)
        fc.fill()
      }

      this.drawOscTrace(fc, gx, gy, gw, 24, this.bumperWave, 'RB · 微动开关', bumperActive ? 'ON' : 'OFF', true)
      this.drawOscTrace(fc, gx, gy + 54, gw, 32, this.triggerWave, 'RT · 模拟行程', Math.round(pull * 100) + '%', false)
    }
    fc.restore()
  }

  drawOscTrace(ctx, x, y, w, h, buf, label, val, isDigital) {
    ctx.save()
    ctx.strokeStyle = 'rgba(200, 218, 208, 0.16)'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(x, y + h)
    ctx.lineTo(x + w, y + h)
    ctx.stroke()

    ctx.strokeStyle = isDigital ? '#D8F5E3' : '#9EF74C'
    ctx.lineWidth = isDigital ? 1.6 : 2.1
    ctx.beginPath()
    for (let i = 0; i < buf.length; i++) {
      const px = x + (i / (buf.length - 1)) * w
      const py = y + h - buf[i] * (h - 3)
      if (i === 0) ctx.moveTo(px, py)
      else if (isDigital) {
        const prevX = x + ((i - 1) / (buf.length - 1)) * w
        ctx.lineTo(prevX, py)
        ctx.lineTo(px, py)
      } else {
        ctx.lineTo(px, py)
      }
    }
    ctx.stroke()

    ctx.fillStyle = 'rgba(196, 208, 202, 0.80)'
    ctx.font = '500 12.5px "Microsoft YaHei UI", "PingFang SC", sans-serif'
    ctx.textAlign = 'left'
    ctx.textBaseline = 'bottom'
    ctx.fillText(label, x, y - 4)

    ctx.fillStyle = isDigital ? '#F3F6F4' : '#9EF74C'
    ctx.font = '500 12.5px "JetBrains Mono", "Consolas", monospace'
    ctx.textAlign = 'right'
    ctx.fillText(val, x + w, y - 4)
    ctx.restore()
  }

  // ACT 05 — Rear Grip Ergonomic Palm-Contact Isolines (No droplet toggle clutter)
  drawGripTopography(dt, state) {
    const { fc } = this
    const { pts, clock, scale, rearFacing, pointer, beatIndex } = state
    if (rearFacing < 0.25 || !pts.gripBackL || !pts.gripBackR) return

    const fade = smoothstep(0.25, 0.72, rearFacing)
    const rx = scale * 0.013
    const ry = scale * 0.027
    const sides = beatIndex === 0 ? [-1, 1] : [1]

    for (const side of sides) {
      const [gx, gy] = side === -1 ? pts.gripBackL : pts.gripBackR
      const pd = Math.hypot(pointer.x - gx, pointer.y - gy)
      const touchBoost = Math.exp(-(pd * pd) / (2 * 115 * 115))

      fc.save()
      fc.translate(gx, gy)
      fc.rotate(-side * 0.20)

      const grad = fc.createRadialGradient(0, 0, 2, 0, 0, ry * 1.15)
      grad.addColorStop(0, `rgba(158, 247, 76, ${((0.18 + touchBoost * 0.20) * fade).toFixed(3)})`)
      grad.addColorStop(1, 'rgba(158, 247, 76, 0)')
      fc.fillStyle = grad
      fc.beginPath()
      fc.ellipse(0, 0, rx * 1.38, ry * 1.12, 0, 0, TAU)
      fc.fill()

      for (let i = 0; i < 6; i++) {
        const k = 0.26 + i * 0.15 + 0.022 * Math.sin(clock * 1.6 - i * 0.6)
        const a = (0.40 - i * 0.045 + touchBoost * 0.16) * fade
        fc.strokeStyle = `rgba(158, 247, 76, ${a.toFixed(3)})`
        fc.lineWidth = 1.2
        fc.setLineDash([2, 3.5])
        fc.beginPath()
        fc.ellipse(0, 0, rx * k * 1.08, ry * k, 0, 0, TAU)
        fc.stroke()
      }
      fc.restore()
    }
  }

  // ACT 06 — Showstopper Half-Solid / Half-Exploded X-Ray Cut + Bidirectional Conduit
  drawXRayAtmosphere(dt, state) {
    const { bc, fc, w, h } = this
    const { pts, bladePx, explodeAmount, organIndex, manualRotated, phone } = state

    bc.save()
    bc.beginPath()
    bc.rect(bladePx, 0, w - bladePx, h)
    bc.clip()

    const grid = 34
    bc.strokeStyle = 'rgba(158, 247, 76, 0.055)'
    bc.lineWidth = 1
    bc.beginPath()
    for (let x = Math.floor(bladePx / grid) * grid; x < w; x += grid) {
      bc.moveTo(x, 0)
      bc.lineTo(x, h)
    }
    for (let y = 0; y < h; y += grid) {
      bc.moveTo(bladePx, y)
      bc.lineTo(w, y)
    }
    bc.stroke()
    bc.restore()

    fc.save()
    fc.beginPath()
    fc.rect(bladePx, 0, w - bladePx, h)
    fc.clip()

    if (pts.stickL && pts.board && pts.btnA && pts.membrane && explodeAmount > 0.25) {
      const paths = [
        [pts.stickL, pts.gimbalL || pts.board],
        [pts.stickR, pts.gimbalR || pts.board],
        [pts.btnA, pts.membrane, pts.board],
        [pts.btnY, pts.membrane, pts.board]
      ]

      fc.strokeStyle = 'rgba(156, 236, 255, 0.18)'
      fc.lineWidth = 1
      fc.setLineDash([2, 5])
      for (const path of paths) {
        fc.beginPath()
        fc.moveTo(...path[0])
        for (let k = 1; k < path.length; k++) fc.lineTo(...path[k])
        fc.stroke()
      }
      fc.setLineDash([])

      const boostInput = (organIndex === 1 || organIndex === 2) ? 1.35 : 1
      for (const p of this.inParticles) {
        p.t = (p.t + dt * p.speed * boostInput) % 1
        const path = paths[p.lane % paths.length]
        let px, py
        if (path.length === 2) {
          px = lerp(path[0][0], path[1][0], p.t)
          py = lerp(path[0][1], path[1][1], p.t)
        } else {
          const seg = p.t < 0.5 ? 0 : 1
          const lt = seg === 0 ? p.t * 2 : (p.t - 0.5) * 2
          px = lerp(path[seg][0], path[seg + 1][0], lt)
          py = lerp(path[seg][1], path[seg + 1][1], lt)
        }
        const a = Math.sin(p.t * PI) * 0.88 * clamp((explodeAmount - 0.2) * 2, 0, 1)
        fc.fillStyle = `rgba(182, 244, 255, ${a.toFixed(3)})`
        fc.beginPath()
        fc.arc(px, py, p.size, 0, TAU)
        fc.fill()
      }
    }

    if (pts.motorL && pts.motorR && explodeAmount > 0.25) {
      const motorBoost = organIndex === 3 ? 1.55 : 0.85
      for (let i = 0; i < this.outRings.length; i++) {
        this.outRings[i] = (this.outRings[i] + dt * 0.52 * motorBoost) % 1
        const phase = this.outRings[i]
        const rad = 10 + phase * (organIndex === 3 ? 82 : 54)
        const alpha = (1 - phase) * (organIndex === 3 ? 0.78 : 0.36)
        fc.strokeStyle = `rgba(158, 247, 76, ${alpha.toFixed(3)})`
        fc.lineWidth = organIndex === 3 ? 2.0 : 1.15
        for (const mPos of [pts.motorL, pts.motorR]) {
          fc.beginPath()
          fc.arc(mPos[0], mPos[1], rad, 0, TAU)
          fc.stroke()
        }
      }
    }

    if (!phone && !manualRotated && explodeAmount > 0.65) {
      const callout = (origin, tx, ty, label) => {
        if (!origin || origin[0] < bladePx + 10) return
        const [ox, oy] = origin
        const safeTx = Math.min(w - 36, Math.max(bladePx + 24, tx))
        const leftAlign = safeTx < ox
        fc.save()
        fc.fillStyle = '#9EF74C'
        fc.beginPath()
        fc.arc(ox, oy, 2.5, 0, TAU)
        fc.fill()
        fc.strokeStyle = 'rgba(158, 247, 76, 0.54)'
        fc.lineWidth = 1
        fc.beginPath()
        fc.moveTo(ox, oy)
        const elbowX = ox + Math.sign(safeTx - ox) * Math.min(Math.abs(safeTx - ox) * 0.55, 28)
        fc.lineTo(elbowX, ty)
        fc.lineTo(safeTx, ty)
        fc.stroke()
        fc.fillStyle = 'rgba(234, 244, 238, 0.90)'
        fc.font = '500 13px "PingFang SC", "Microsoft YaHei UI", sans-serif'
        fc.textAlign = leftAlign ? 'right' : 'left'
        fc.textBaseline = 'middle'
        fc.fillText(label, safeTx + (leftAlign ? -8 : 8), ty)
        fc.restore()
      }

      if (organIndex === 0) {
        callout(pts.faceplate, w * 0.87, h * 0.24, '炭黑前壳')
        callout(pts.board, w * 0.87, h * 0.45, '电路主板')
        callout(pts.motorR, w * 0.87, h * 0.63, '偏心马达')
      } else if (organIndex === 1) {
        callout(pts.btnB, w * 0.86, h * 0.20, '微弧键帽')
        callout(pts.membrane, w * 0.86, h * 0.42, '弹性硅胶垫')
      } else if (organIndex === 2) {
        callout(pts.stickR, w * 0.86, h * 0.24, '摇杆帽')
        callout(pts.gimbalR, w * 0.86, h * 0.46, '双轴电位模组')
      } else if (organIndex === 3) {
        callout(pts.motorR, w * 0.86, h * 0.49, '振动马达')
        callout(pts.eccentricR, w * 0.86, h * 0.63, '非对称偏心配重')
      }
    }
    fc.restore()

    const topY = 30
    const botY = phone ? h - 130 : h - 128
    fc.save()
    const bladeGlow = fc.createLinearGradient(bladePx - 24, 0, bladePx + 24, 0)
    bladeGlow.addColorStop(0, 'rgba(158, 247, 76, 0)')
    bladeGlow.addColorStop(0.5, 'rgba(158, 247, 76, 0.20)')
    bladeGlow.addColorStop(1, 'rgba(158, 247, 76, 0)')
    fc.fillStyle = bladeGlow
    fc.fillRect(bladePx - 24, topY, 48, botY - topY)

    const lineGrad = fc.createLinearGradient(0, topY, 0, botY)
    lineGrad.addColorStop(0, 'rgba(158, 247, 76, 0)')
    lineGrad.addColorStop(0.10, 'rgba(158, 247, 76, 0.88)')
    lineGrad.addColorStop(0.90, 'rgba(158, 247, 76, 0.88)')
    lineGrad.addColorStop(1, 'rgba(158, 247, 76, 0)')
    fc.strokeStyle = lineGrad
    fc.lineWidth = 1.5
    fc.beginPath()
    fc.moveTo(bladePx, topY)
    fc.lineTo(bladePx, botY)
    fc.stroke()

    if (!phone) {
      fc.font = '500 11px "JetBrains Mono", "Consolas", monospace'
      fc.textBaseline = 'top'
      fc.fillStyle = 'rgba(196, 210, 202, 0.56)'
      fc.textAlign = 'right'
      fc.fillText('CARBON', bladePx - 12, topY + 6)
      fc.fillStyle = 'rgba(158, 247, 76, 0.72)'
      fc.textAlign = 'left'
      fc.fillText('X-RAY', bladePx + 12, topY + 6)
    }
    fc.restore()
  }

  // ACT 07 — Serene Darkroom Sculptural Epilogue (ZERO NIGHT ROAD!)
  drawFinaleDarkroom(state) {
    const { bc, w, h } = this
    const { clock } = state
    const step = 22
    const cx = w * 0.5
    const cy = h * 0.74

    bc.save()
    for (let y = h * 0.48; y <= h * 0.94; y += step) {
      for (let x = w * 0.08; x <= w * 0.92; x += step) {
        const dx = (x - cx) / (w * 0.40)
        const dy = (y - cy) / (h * 0.24)
        const d = Math.hypot(dx, dy)
        if (d > 1.15) continue
        const env = smoothstep(1.15, 0.15, d)
        const wave = 0.5 + 0.5 * Math.sin(d * 5.2 - clock * 0.85)
        const a = env * (0.04 + 0.09 * wave)
        bc.fillStyle = `rgba(158, 247, 76, ${a.toFixed(3)})`
        bc.beginPath()
        bc.arc(x, y, 0.95 + wave * 0.65, 0, TAU)
        bc.fill()
      }
    }
    bc.restore()
  }
}
