import { audio, buses, noise, onUnlock, tone } from './engine'
import { hz } from './sfx'

export type TrackName = 'lobby' | 'rps' | 'fight'

type Play = (step: number, t: number, spb: number, bus: AudioNode) => void

interface Track {
  bpm: number
  play: Play
}

const pluck = (n: number, t: number, d: number, g: number, bus: AudioNode) =>
  tone(hz(n), d, { at: t, gain: g, type: 'triangle', bus })
const lead = (n: number, t: number, d: number, g: number, bus: AudioNode) =>
  tone(hz(n), d, { at: t, gain: g, type: 'square', lowpass: 2200, attack: 0.01, bus })
const bass = (n: number, t: number, d: number, g: number, bus: AudioNode) =>
  tone(hz(n), d, { at: t, gain: g, type: 'triangle', attack: 0.01, bus })
const kick = (t: number, bus: AudioNode, g = 0.7) => tone(150, 0.16, { at: t, to: 45, gain: g, bus })
const snare = (t: number, bus: AudioNode, g = 0.35) => {
  noise(0.12, { at: t, filter: 'bandpass', freq: 1900, q: 0.7, gain: g, bus })
  tone(210, 0.06, { at: t, to: 150, gain: g * 0.6, bus })
}
const hat = (t: number, bus: AudioNode, g = 0.08) => noise(0.035, { at: t, filter: 'highpass', freq: 7500, gain: g, bus })

const LOBBY_CHORDS = [
  [60, 64, 67, 71],
  [57, 60, 64, 67],
  [53, 57, 60, 64],
  [55, 59, 62, 64],
]
const LOBBY_MELODY: (number | null)[] = [
  76, null, null, 79, null, 76, null, 74, 72, null, null, null, 71, null, 72, null,
  76, null, null, 72, null, 69, null, 72, 71, null, null, null, null, null, null, null,
  77, null, null, 76, null, 74, null, 72, 69, null, null, 72, null, 74, null, null,
  76, null, 74, null, 71, null, 67, null, 74, null, null, null, null, null, null, null,
]
const lobby: Track = {
  bpm: 100,
  play(step, t, spb, bus) {
    const bar = Math.floor(step / 16) % 4
    const s = step % 16
    const chord = LOBBY_CHORDS[bar]
    if (s % 2 === 0) pluck(chord[[0, 1, 2, 3, 2, 1, 2, 3][(s / 2) % 8]] + 12, t, spb * 2.2, 0.07, bus)
    if (s === 0 || s === 10) bass(chord[0] - 24, t, spb * 5, 0.16, bus)
    if (s % 4 === 2) hat(t, bus, 0.035)
    const note = LOBBY_MELODY[step % 64]
    if (note && Math.floor(step / 64) % 2 === 1) lead(note, t, spb * 2.5, 0.035, bus)
  },
}

const RPS_OSTINATO = [57, 64, 60, 64, 57, 64, 62, 64, 53, 60, 57, 60, 52, 59, 56, 59]
const rps: Track = {
  bpm: 116,
  play(step, t, spb, bus) {
    const s = step % 16
    const bar = Math.floor(step / 16) % 2
    if (s % 2 === 0) pluck(RPS_OSTINATO[(s / 2 + bar * 8) % 16], t, spb * 1.5, 0.07, bus)
    if (s % 2 === 0) noise(0.02, { at: t, filter: 'bandpass', freq: s % 4 === 0 ? 3200 : 2400, q: 6, gain: 0.07, bus })
    if (s % 4 === 0) tone(hz(33), spb * 3, { at: t, gain: 0.14, bus })
  },
}

const FIGHT_ROOTS = [45, 41, 48, 43]
const FIGHT_RIFF: (number | null)[] = [
  69, null, 72, 69, 74, null, 72, null, 76, null, 74, 72, 69, null, 67, null,
  69, null, 72, 69, 74, null, 76, null, 79, null, 76, 74, 76, null, null, null,
]
const fight: Track = {
  bpm: 148,
  play(step, t, spb, bus) {
    const s = step % 16
    const bar = Math.floor(step / 16) % 4
    const root = FIGHT_ROOTS[bar]
    if (s === 0 || s === 8 || (s === 10 && bar % 2 === 1)) kick(t, bus)
    if (s === 4 || s === 12) snare(t, bus)
    if (s % 2 === 0) hat(t, bus, s % 4 === 2 ? 0.07 : 0.04)
    if (s % 2 === 0) bass(root - 12 + (s % 4 === 2 ? 12 : 0), t, spb * 1.6, 0.16, bus)
    const phrase = Math.floor(step / 32) % 4
    const note = FIGHT_RIFF[step % 32]
    if (note && phrase !== 3) lead(note + (bar === 1 ? -4 : bar === 3 ? -2 : 0), t, spb * 1.4, 0.045, bus)
  },
}

const TRACKS: Record<TrackName, Track> = { lobby, rps, fight }

interface Running {
  name: TrackName
  gain: GainNode
  timer: number
}

let current: Running | null = null
let wanted: TrackName | null = null

function start(name: TrackName) {
  const c = audio()
  if (!c) return
  const track = TRACKS[name]
  const gain = c.createGain()
  gain.gain.setValueAtTime(0.0001, c.currentTime)
  gain.gain.exponentialRampToValueAtTime(1, c.currentTime + 0.8)
  gain.connect(buses().music)
  const spb = 60 / track.bpm / 4
  let step = 0
  let next = c.currentTime + 0.05
  const timer = window.setInterval(() => {
    if (next < c.currentTime - 0.5) next = c.currentTime + 0.05
    while (next < c.currentTime + 0.15) {
      track.play(step, next, spb, gain)
      step++
      next += spb
    }
  }, 40)
  current = { name, gain, timer }
}

function stopCurrent() {
  const c = audio()
  const running = current
  current = null
  if (!running || !c) return
  running.gain.gain.cancelScheduledValues(c.currentTime)
  running.gain.gain.setTargetAtTime(0.0001, c.currentTime, 0.2)
  window.setTimeout(() => {
    clearInterval(running.timer)
    running.gain.disconnect()
  }, 900)
}

export const music = {
  play(name: TrackName | null) {
    wanted = name
    if (current?.name === name) return
    if (!audio()) {
      onUnlock(() => music.play(wanted))
      return
    }
    stopCurrent()
    if (name) start(name)
  },
}
