const MUTE_KEY = 'shifightme:muted'

let ctx: AudioContext | null = null
let master: GainNode
let sfxBus: GainNode
let musicBus: GainNode
let noiseBuffer: AudioBuffer
let muted = readMuted()
const listeners = new Set<(muted: boolean) => void>()
const unlockCallbacks: Array<() => void> = []

function readMuted() {
  try {
    return localStorage.getItem(MUTE_KEY) === '1'
  } catch {
    return false
  }
}

function build() {
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!AC) return null
  const c = new AC({ latencyHint: 'interactive' })
  const limiter = c.createDynamicsCompressor()
  limiter.threshold.value = -10
  limiter.knee.value = 6
  limiter.ratio.value = 8
  limiter.connect(c.destination)
  master = c.createGain()
  master.gain.value = muted ? 0 : 0.9
  master.connect(limiter)
  sfxBus = c.createGain()
  sfxBus.gain.value = 0.8
  sfxBus.connect(master)
  musicBus = c.createGain()
  musicBus.gain.value = 0.32
  musicBus.connect(master)
  noiseBuffer = c.createBuffer(1, c.sampleRate, c.sampleRate)
  const data = noiseBuffer.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  return c
}

export function installUnlock() {
  const unlock = () => {
    if (!ctx) ctx = build()
    if (!ctx) return
    if (ctx.state === 'suspended') void ctx.resume()
    window.removeEventListener('pointerdown', unlock, true)
    window.removeEventListener('keydown', unlock, true)
    unlockCallbacks.splice(0).forEach((fn) => fn())
  }
  window.addEventListener('pointerdown', unlock, true)
  window.addEventListener('keydown', unlock, true)
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return
    if (document.hidden) void ctx.suspend()
    else void ctx.resume()
  })
}

export function onUnlock(fn: () => void) {
  if (ctx) fn()
  else unlockCallbacks.push(fn)
}

export function audio() {
  return ctx && ctx.state !== 'closed' ? ctx : null
}

export const buses = () => ({ sfx: sfxBus, music: musicBus })

export function isMuted() {
  return muted
}

export function setMuted(value: boolean) {
  muted = value
  try {
    localStorage.setItem(MUTE_KEY, value ? '1' : '0')
  } catch {
  }
  if (ctx) master.gain.setTargetAtTime(value ? 0 : 0.9, ctx.currentTime, 0.03)
  listeners.forEach((fn) => fn(value))
}

export function onMuteChange(fn: (muted: boolean) => void) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

export interface ToneOptions {
  type?: OscillatorType
  gain?: number
  at?: number
  attack?: number
  to?: number
  bus?: AudioNode
  lowpass?: number
}

export function tone(freq: number, dur: number, o: ToneOptions = {}) {
  const c = audio()
  if (!c || muted) return
  const t = o.at ?? c.currentTime
  const osc = c.createOscillator()
  const g = c.createGain()
  osc.type = o.type ?? 'sine'
  osc.frequency.setValueAtTime(freq, t)
  if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), t + dur)
  const peak = o.gain ?? 0.3
  const attack = o.attack ?? 0.005
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(peak, t + attack)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  let out: AudioNode = g
  osc.connect(g)
  if (o.lowpass) {
    const f = c.createBiquadFilter()
    f.type = 'lowpass'
    f.frequency.value = o.lowpass
    g.connect(f)
    out = f
  }
  out.connect(o.bus ?? sfxBus)
  osc.start(t)
  osc.stop(t + dur + 0.02)
}

export interface NoiseOptions {
  gain?: number
  at?: number
  attack?: number
  filter?: BiquadFilterType
  freq?: number
  to?: number
  q?: number
  bus?: AudioNode
}

export function noise(dur: number, o: NoiseOptions = {}) {
  const c = audio()
  if (!c || muted) return
  const t = o.at ?? c.currentTime
  const src = c.createBufferSource()
  src.buffer = noiseBuffer
  src.loop = true
  const f = c.createBiquadFilter()
  f.type = o.filter ?? 'lowpass'
  f.frequency.setValueAtTime(o.freq ?? 2000, t)
  if (o.to) f.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), t + dur)
  f.Q.value = o.q ?? 0.8
  const g = c.createGain()
  const peak = o.gain ?? 0.3
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(peak, t + (o.attack ?? 0.003))
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  src.connect(f).connect(g).connect(o.bus ?? sfxBus)
  src.start(t, Math.random() * 0.5)
  src.stop(t + dur + 0.02)
}
