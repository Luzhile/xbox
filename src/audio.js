// Procedural Web Audio Tactile Acoustic Engine
// Opt-in audio: silent until toggled on, zero external asset dependencies.

class AcousticEngine {
  constructor() {
    this.enabled = false
    this.ctx = null
    this.rumbleGain = null
    this.rumbleOsc = null
  }

  ensureContext() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext
      if (!AC) return null
      this.ctx = new AC()
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {})
    }
    return this.ctx
  }

  toggle() {
    this.enabled = !this.enabled
    if (this.enabled) {
      this.ensureContext()
      this.click(540, 0.055)
    } else {
      this.setRumble(0)
    }
    return this.enabled
  }

  // Soft step / chapter navigation tick
  step(forward = true) {
    if (!this.enabled) return
    const ctx = this.ensureContext()
    if (!ctx) return
    const t = ctx.currentTime
    const osc = ctx.createOscillator()
    const g = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(forward ? 420 : 350, t)
    osc.frequency.exponentialRampToValueAtTime(forward ? 520 : 280, t + 0.055)
    g.gain.setValueAtTime(0.032, t)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.065)
    osc.connect(g).connect(ctx.destination)
    osc.start(t)
    osc.stop(t + 0.07)
  }

  // Tactile elastomer dome press (ABXY)
  keyThock(freq = 523.25) {
    if (!this.enabled) return
    const ctx = this.ensureContext()
    if (!ctx) return
    const t = ctx.currentTime

    // Harmonic chime layer
    const osc = ctx.createOscillator()
    const g = ctx.createGain()
    osc.type = 'triangle'
    osc.frequency.setValueAtTime(freq, t)
    osc.frequency.exponentialRampToValueAtTime(freq * 0.72, t + 0.085)
    g.gain.setValueAtTime(0.06, t)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.095)
    osc.connect(g).connect(ctx.destination)
    osc.start(t)
    osc.stop(t + 0.1)

    // Physical tactile thock impulse
    const sub = ctx.createOscillator()
    const sg = ctx.createGain()
    sub.type = 'sine'
    sub.frequency.setValueAtTime(160, t)
    sub.frequency.exponentialRampToValueAtTime(58, t + 0.035)
    sg.gain.setValueAtTime(0.08, t)
    sg.gain.exponentialRampToValueAtTime(0.0001, t + 0.04)
    sub.connect(sg).connect(ctx.destination)
    sub.start(t)
    sub.stop(t + 0.045)
  }

  // Crisp micro-switch click (LB / RB bumpers & D-pad detents)
  click(freq = 920, dur = 0.032) {
    if (!this.enabled) return
    const ctx = this.ensureContext()
    if (!ctx) return
    const t = ctx.currentTime
    const osc = ctx.createOscillator()
    const g = ctx.createGain()
    osc.type = 'square'
    const filt = ctx.createBiquadFilter()
    filt.type = 'bandpass'
    filt.frequency.setValueAtTime(freq * 1.4, t)
    filt.Q.setValueAtTime(3.2, t)
    osc.frequency.setValueAtTime(freq, t)
    osc.frequency.exponentialRampToValueAtTime(freq * 0.42, t + dur)
    g.gain.setValueAtTime(0.048, t)
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    osc.connect(filt).connect(g).connect(ctx.destination)
    osc.start(t)
    osc.stop(t + dur + 0.01)
  }

  // Continuous low-frequency haptic / eccentric motor hum (0..1)
  setRumble(intensity) {
    if (!this.enabled || intensity <= 0.01) {
      if (this.rumbleGain && this.ctx) {
        this.rumbleGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.08)
      }
      return
    }
    const ctx = this.ensureContext()
    if (!ctx) return
    if (!this.rumbleOsc) {
      const osc = ctx.createOscillator()
      const filt = ctx.createBiquadFilter()
      const g = ctx.createGain()
      osc.type = 'sawtooth'
      osc.frequency.value = 54
      filt.type = 'lowpass'
      filt.frequency.value = 140
      g.gain.value = 0.0001
      osc.connect(filt).connect(g).connect(ctx.destination)
      osc.start()
      this.rumbleOsc = osc
      this.rumbleGain = g
    }
    const clamped = Math.max(0, Math.min(1, intensity))
    this.rumbleOsc.frequency.setTargetAtTime(48 + clamped * 38, ctx.currentTime, 0.08)
    this.rumbleGain.gain.setTargetAtTime(0.006 + clamped * 0.036, ctx.currentTime, 0.08)
  }
}

export const acoustic = new AcousticEngine()
