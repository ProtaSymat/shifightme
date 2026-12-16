import type { Element } from '../../../shared/rules'
import { audio, buses, isMuted, noise, tone } from './engine'

const now = () => audio()?.currentTime ?? 0
const ready = () => audio() !== null && !isMuted()

export const hz = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12)

const lastPlayed = new Map<string, number>()
function throttle(key: string, ms: number) {
  const t = performance.now()
  if (t - (lastPlayed.get(key) ?? -1e9) < ms) return false
  lastPlayed.set(key, t)
  return true
}

export const sfx = {
  click() {
    if (!ready() || !throttle('click', 40)) return
    tone(900, 0.06, { to: 1400, gain: 0.18, type: 'triangle' })
    noise(0.02, { filter: 'highpass', freq: 4000, gain: 0.08 })
  },

  pop() {
    if (!ready()) return
    tone(500, 0.08, { to: 900, gain: 0.15, type: 'sine' })
  },

  whoosh(strength = 0.5) {
    if (!ready() || !throttle('whoosh', 50)) return
    noise(0.12 + strength * 0.12, { filter: 'bandpass', freq: 500, to: 2600 + strength * 1500, q: 1.4, gain: 0.12 + strength * 0.18, attack: 0.03 })
  },

  hit(strength: number) {
    if (!ready() || !throttle('hit', 30)) return
    const s = Math.min(1, Math.max(0.1, strength))
    tone(170 + s * 40, 0.12 + s * 0.14, { to: 45, gain: 0.5 + s * 0.4, type: 'sine' })
    noise(0.07 + s * 0.08, { filter: 'lowpass', freq: 3500, to: 600, gain: 0.35 + s * 0.3 })
    noise(0.03, { filter: 'highpass', freq: 2500, gain: 0.25 + s * 0.2 })
    if (s > 0.6) tone(70, 0.45, { to: 30, gain: 0.4, type: 'triangle' })
  },

  shieldHit() {
    if (!ready() || !throttle('shield', 40)) return
    tone(1250, 0.2, { gain: 0.14, type: 'triangle' })
    tone(1870, 0.16, { gain: 0.1, type: 'triangle' })
    noise(0.05, { filter: 'highpass', freq: 3000, gain: 0.12 })
  },

  shieldBreak() {
    if (!ready()) return
    const t = now()
    for (let i = 0; i < 9; i++) tone(2500 + Math.random() * 3500, 0.12, { at: t + i * 0.025, gain: 0.08, type: 'sine' })
    noise(0.4, { filter: 'highpass', freq: 2000, to: 6000, gain: 0.25 })
    tone(300, 0.5, { to: 80, gain: 0.25, type: 'square', lowpass: 900 })
  },

  grab() {
    if (!ready()) return
    noise(0.08, { filter: 'bandpass', freq: 1200, to: 400, q: 2, gain: 0.25 })
    tone(220, 0.1, { to: 330, gain: 0.25, type: 'triangle' })
  },

  pummel() {
    if (!ready() || !throttle('pummel', 60)) return
    tone(140, 0.09, { to: 60, gain: 0.45 })
    noise(0.05, { freq: 1800, gain: 0.25 })
  },

  jump() {
    if (!ready() || !throttle('jump', 60)) return
    tone(330, 0.09, { to: 660, gain: 0.1, type: 'square', lowpass: 2000 })
  },

  land() {
    if (!ready() || !throttle('land', 80)) return
    noise(0.07, { filter: 'lowpass', freq: 700, to: 200, gain: 0.25 })
  },

  ult() {
    if (!ready()) return
    tone(200, 0.45, { to: 1200, gain: 0.18, type: 'sawtooth', lowpass: 2500, attack: 0.05 })
    noise(0.4, { filter: 'bandpass', freq: 400, to: 4000, q: 1, gain: 0.15, attack: 0.1 })
  },

  quake() {
    if (!ready()) return
    tone(80, 0.6, { to: 28, gain: 0.7 })
    noise(0.5, { filter: 'lowpass', freq: 900, to: 120, gain: 0.5 })
  },

  ko() {
    if (!ready()) return
    tone(110, 0.9, { to: 30, gain: 0.8 })
    noise(1.1, { filter: 'lowpass', freq: 3000, to: 150, gain: 0.55 })
    tone(600, 0.7, { to: 2400, gain: 0.12, type: 'sawtooth', lowpass: 3000, attack: 0.02 })
  },

  strongHit() {
    if (!ready()) return
    const t = now()
    noise(0.12, { filter: 'highpass', freq: 1800, gain: 0.45 })
    tone(140, 0.5, { to: 38, gain: 0.85, type: 'triangle' })
    noise(0.45, { at: t + 0.02, filter: 'lowpass', freq: 1800, to: 100, gain: 0.55 })
  },

  finalHit() {
    if (!ready()) return
    const t = now()
    noise(0.25, { filter: 'highpass', freq: 2500, gain: 0.35 })
    tone(160, 1.2, { at: t + 0.02, to: 40, gain: 0.55, type: 'triangle' })
    tone(hz(84), 1.1, { at: t + 0.04, gain: 0.05, type: 'sine', attack: 0.3 })
  },

  bigKo() {
    if (!ready()) return
    const t = now()
    tone(70, 1.4, { to: 24, gain: 0.9 })
    noise(1.4, { filter: 'lowpass', freq: 2400, to: 90, gain: 0.6 })
    tone(hz(45), 0.35, { at: t + 0.32, gain: 0.5, type: 'square', lowpass: 900 })
    noise(0.5, { at: t + 0.32, filter: 'lowpass', freq: 1600, to: 120, gain: 0.45 })
  },

  suddenDeath() {
    if (!ready()) return
    const t = now()
    ;[0, 0.22, 0.44].forEach((d) => tone(hz(57), 0.18, { at: t + d, gain: 0.2, type: 'square', lowpass: 1800 }))
    tone(hz(45), 1.0, { at: t + 0.66, gain: 0.32, type: 'sawtooth', lowpass: 1200 })
  },

  gameSet() {
    if (!ready()) return
    const t = now()
    ;[60, 64, 67, 72].forEach((n, i) => tone(hz(n), 0.5, { at: t + i * 0.09, gain: 0.16, type: 'square', lowpass: 2600 }))
    tone(hz(48), 1.2, { at: t + 0.36, gain: 0.3, type: 'triangle' })
    noise(0.6, { at: t + 0.36, filter: 'highpass', freq: 5000, gain: 0.12 })
  },

  countdown(final: boolean) {
    if (!ready()) return
    if (final) {
      ;[72, 76, 79].forEach((n) => tone(hz(n), 0.6, { gain: 0.12, type: 'square', lowpass: 3500 }))
      noise(0.25, { filter: 'highpass', freq: 3000, gain: 0.15 })
    } else tone(hz(69), 0.18, { gain: 0.18, type: 'square', lowpass: 3000 })
  },

  rpsBeat(index: number) {
    if (!ready()) return
    tone(140 + index * 20, 0.16, { to: 50, gain: 0.55 + index * 0.1 })
    noise(0.08, { filter: 'bandpass', freq: 1500 + index * 300, q: 0.9, gain: 0.25 + index * 0.05 })
    if (index === 2) noise(0.2, { filter: 'highpass', freq: 3000, gain: 0.15 })
  },

  rpsClash() {
    if (!ready()) return
    tone(90, 0.5, { to: 35, gain: 0.8 })
    noise(0.35, { filter: 'lowpass', freq: 5000, to: 300, gain: 0.5 })
    noise(0.05, { filter: 'highpass', freq: 3000, gain: 0.3 })
  },

  verdict(outcome: 'win' | 'lose' | 'draw') {
    if (!ready()) return
    const t = now()
    const notes = outcome === 'win' ? [72, 76, 79, 84] : outcome === 'lose' ? [67, 63, 60, 55] : [67, 67]
    notes.forEach((n, i) =>
      tone(hz(n), outcome === 'lose' ? 0.32 : 0.22, { at: t + i * 0.1, gain: 0.14, type: outcome === 'lose' ? 'triangle' : 'square', lowpass: 3000 }),
    )
  },

  toss(big: boolean) {
    if (!ready() || !throttle('toss', 60)) return
    noise(big ? 0.22 : 0.1, { filter: 'bandpass', freq: big ? 300 : 900, to: big ? 1400 : 3200, q: 1.2, gain: big ? 0.3 : 0.16, attack: 0.02 })
    if (big) tone(140, 0.2, { to: 70, gain: 0.25, type: 'triangle' })
  },

  pebble() {
    if (!ready() || !throttle('pebble', 40)) return
    tone(1300 + Math.random() * 500, 0.05, { to: 600, gain: 0.12, type: 'triangle' })
    noise(0.04, { filter: 'highpass', freq: 3000, gain: 0.12 })
  },

  thud() {
    if (!ready() || !throttle('thud', 60)) return
    tone(110, 0.25, { to: 40, gain: 0.45 })
    noise(0.18, { filter: 'lowpass', freq: 1200, to: 200, gain: 0.35 })
  },

  charge(progress: number) {
    if (!ready() || !throttle('charge', 90)) return
    tone(220 + progress * 420, 0.08, { gain: 0.06 + progress * 0.05, type: 'triangle' })
  },

  plane() {
    if (!ready()) return
    noise(0.3, { filter: 'bandpass', freq: 1800, to: 900, q: 2, gain: 0.18, attack: 0.02 })
    tone(900, 0.12, { to: 1500, gain: 0.08, type: 'triangle' })
  },

  snip() {
    if (!ready() || !throttle('snip', 50)) return
    const t = now()
    noise(0.03, { at: t, filter: 'highpass', freq: 5000, gain: 0.25 })
    tone(2600, 0.04, { at: t, to: 1800, gain: 0.12, type: 'square', lowpass: 6000 })
    noise(0.03, { at: t + 0.06, filter: 'highpass', freq: 5500, gain: 0.25 })
  },

  trapSnap() {
    if (!ready()) return
    const t = now()
    noise(0.05, { at: t, filter: 'highpass', freq: 3500, gain: 0.5 })
    tone(1900, 0.08, { at: t, to: 700, gain: 0.25, type: 'square', lowpass: 5000 })
    tone(180, 0.2, { at: t, to: 60, gain: 0.35 })
  },

  starSpawn() {
    if (!ready()) return
    const t = now()
    ;[79, 83, 86, 91].forEach((n, i) => tone(hz(n), 0.3, { at: t + i * 0.07, gain: 0.09, type: 'sine' }))
  },

  starTaken() {
    if (!ready()) return
    const t = now()
    ;[72, 79, 84, 88, 91, 96].forEach((n, i) => tone(hz(n), 0.35, { at: t + i * 0.05, gain: 0.11, type: 'square', lowpass: 4200 }))
    noise(0.5, { at: t + 0.1, filter: 'highpass', freq: 6000, gain: 0.1 })
  },

  ultCutIn() {
    if (!ready()) return
    const t = now()
    noise(0.5, { at: t, filter: 'bandpass', freq: 300, to: 5000, q: 0.9, gain: 0.3, attack: 0.04 })
    tone(hz(45), 0.7, { at: t + 0.05, gain: 0.35, type: 'sawtooth', lowpass: 900 })
    tone(hz(57), 0.5, { at: t + 0.12, gain: 0.14, type: 'square', lowpass: 2500 })
  },

  medkitSpawn() {
    if (!ready()) return
    const t = now()
    tone(hz(84), 0.25, { at: t, gain: 0.1, type: 'sine' })
    tone(hz(91), 0.35, { at: t + 0.08, gain: 0.1, type: 'sine' })
  },

  heal() {
    if (!ready()) return
    const t = now()
    ;[72, 76, 79, 84, 88].forEach((n, i) => tone(hz(n), 0.3, { at: t + i * 0.06, gain: 0.12, type: 'triangle' }))
    noise(0.4, { at: t + 0.1, filter: 'highpass', freq: 6000, gain: 0.08 })
  },

  drumroll(seconds: number) {
    if (!ready()) return
    const t = now()
    const hits = Math.round(seconds * 22)
    for (let i = 0; i < hits; i++) {
      const k = i / hits
      noise(0.05, { at: t + i / 22, filter: 'bandpass', freq: 900 + k * 500, q: 1.1, gain: 0.06 + k * 0.16 })
      if (i % 2 === 0) tone(120 + k * 30, 0.06, { at: t + i / 22, to: 70, gain: 0.08 + k * 0.12 })
    }
  },

  podiumReveal(place: number) {
    if (!ready()) return
    const t = now()
    const chord = place === 3 ? [60, 64, 67] : place === 2 ? [62, 67, 71] : [64, 67, 72, 76]
    chord.forEach((n) => tone(hz(n), 0.7, { at: t, gain: 0.1, type: 'square', lowpass: 2600 }))
    tone(hz(chord[0] - 24), 0.8, { at: t, gain: 0.3, type: 'triangle' })
    noise(place === 1 ? 1.2 : 0.6, { at: t, filter: 'highpass', freq: 4500, gain: place === 1 ? 0.22 : 0.14 })
  },

  victory() {
    if (!ready()) return
    const t = now()
    const melody: [number, number, number][] = [
      [67, 0, 0.14],
      [67, 0.15, 0.14],
      [67, 0.3, 0.14],
      [72, 0.45, 0.5],
      [70, 0.98, 0.14],
      [72, 1.13, 0.14],
      [76, 1.28, 0.9],
    ]
    for (const [n, at, d] of melody) {
      tone(hz(n), d + 0.05, { at: t + at, gain: 0.14, type: 'square', lowpass: 2800 })
      tone(hz(n - 12), d + 0.05, { at: t + at, gain: 0.1, type: 'sawtooth', lowpass: 1500 })
    }
    tone(hz(48), 1.4, { at: t + 1.28, gain: 0.25, type: 'triangle' })
  },

  defeat() {
    if (!ready()) return
    const t = now()
    ;[
      [62, 0],
      [61, 0.35],
      [60, 0.7],
    ].forEach(([n, at]) => tone(hz(n), 0.34, { at: t + at, gain: 0.16, type: 'sawtooth', lowpass: 1200 }))
    tone(hz(59), 1.1, { at: t + 1.05, to: hz(55), gain: 0.18, type: 'sawtooth', lowpass: 1000 })
  },

  splash() {
    if (!ready()) return
    const t = now()
    noise(0.5, { at: t, filter: 'lowpass', freq: 2500, to: 200, gain: 0.45 })
    for (let i = 0; i < 5; i++) tone(500 + Math.random() * 500, 0.08, { at: t + 0.15 + i * 0.07, to: 1200, gain: 0.08 })
  },
}

export type CryKind = 'attack' | 'hurt' | 'ko' | 'win' | 'grab' | 'throw' | 'ult' | 'grabbed'

const VOICES: Record<Element, { pitch: number; formants: [number, number] }> = {
  pierre: { pitch: 330, formants: [700, 1150] },
  feuille: { pitch: 660, formants: [900, 2300] },
  ciseaux: { pitch: 520, formants: [1100, 2700] },
}

const CRIES: Record<CryKind, { dur: number; gain: number; curve: [number, number][]; vowel?: [number, number] }> = {
  attack: { dur: 0.16, gain: 0.22, curve: [[0, 1], [0.35, 1.3], [1, 0.95]] },
  hurt: { dur: 0.24, gain: 0.26, curve: [[0, 1.5], [0.3, 1.35], [1, 0.75]], vowel: [1, 0.7] },
  ko: { dur: 1.0, gain: 0.3, curve: [[0, 1.6], [0.15, 1.7], [1, 0.45]] },
  win: { dur: 0.42, gain: 0.26, curve: [[0, 1], [0.3, 1.3], [0.45, 1.1], [0.6, 1.6], [1, 1.75]], vowel: [0.8, 1.2] },
  grab: { dur: 0.12, gain: 0.2, curve: [[0, 0.9], [1, 1.25]] },
  throw: { dur: 0.26, gain: 0.26, curve: [[0, 0.95], [0.5, 1.45], [1, 1.2]] },
  ult: { dur: 0.45, gain: 0.3, curve: [[0, 1], [0.2, 1.5], [0.8, 1.6], [1, 1.3]] },
  grabbed: { dur: 0.2, gain: 0.2, curve: [[0, 1.3], [0.5, 1.5], [1, 1.2]], vowel: [1, 1.4] },
}

const voiceCooldown = new Map<Element, number>()

export function cry(element: Element, kind: CryKind, chance = 1) {
  const c = audio()
  if (!c || isMuted() || Math.random() > chance) return
  const t0 = performance.now()
  const minGap = kind === 'ko' || kind === 'win' ? 0 : 220
  if (t0 - (voiceCooldown.get(element) ?? -1e9) < minGap) return
  voiceCooldown.set(element, t0)

  const v = VOICES[element]
  const spec = CRIES[kind]
  const t = c.currentTime
  const pitch = v.pitch * (0.94 + Math.random() * 0.12)

  const osc = c.createOscillator()
  osc.type = 'sawtooth'
  const sq = c.createOscillator()
  sq.type = 'triangle'
  osc.frequency.setValueAtTime(pitch * spec.curve[0][1], t)
  sq.frequency.setValueAtTime(pitch * spec.curve[0][1] * 2, t)
  for (const [k, r] of spec.curve.slice(1)) {
    osc.frequency.linearRampToValueAtTime(pitch * r, t + k * spec.dur)
    sq.frequency.linearRampToValueAtTime(pitch * r * 2, t + k * spec.dur)
  }
  const lfo = c.createOscillator()
  lfo.frequency.value = kind === 'ko' ? 9 : 6
  const lfoGain = c.createGain()
  lfoGain.gain.value = pitch * (kind === 'ko' ? 0.06 : 0.025)
  lfo.connect(lfoGain).connect(osc.frequency)

  const out = c.createGain()
  out.gain.setValueAtTime(0.0001, t)
  out.gain.exponentialRampToValueAtTime(spec.gain, t + 0.02)
  out.gain.setValueAtTime(spec.gain, t + spec.dur * 0.7)
  out.gain.exponentialRampToValueAtTime(0.0001, t + spec.dur)

  const [f1, f2] = v.formants
  const [k1, k2] = spec.vowel ?? [1, 1]
  for (const [f, k, g] of [
    [f1, k1, 1],
    [f2, k2, 0.6],
  ] as const) {
    const bp = c.createBiquadFilter()
    bp.type = 'bandpass'
    bp.Q.value = 5
    bp.frequency.setValueAtTime(f, t)
    bp.frequency.linearRampToValueAtTime(f * k, t + spec.dur)
    const gg = c.createGain()
    gg.gain.value = g * 2.2
    osc.connect(bp).connect(gg).connect(out)
  }
  const sqGain = c.createGain()
  sqGain.gain.value = 0.12
  sq.connect(sqGain).connect(out)
  out.connect(buses().sfx)
  for (const o of [osc, sq, lfo]) {
    o.start(t)
    o.stop(t + spec.dur + 0.05)
  }
}
