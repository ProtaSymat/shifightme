const nav = navigator as Navigator & { deviceMemory?: number }
const mobile = window.matchMedia('(pointer: coarse)').matches && !window.matchMedia('(pointer: fine)').matches
const weak = mobile || (nav.hardwareConcurrency ?? 8) <= 4 || (nav.deviceMemory ?? 8) <= 4

export const quality = {
  level: (weak ? 1 : 2) as 0 | 1 | 2,
}

let acc = 0
let frames = 0
let slowStreak = 0

export function sampleFrame(deltaMs: number) {
  if (deltaMs > 250) {
    acc = 0
    frames = 0
    return
  }
  acc += deltaMs
  frames++
  if (acc < 2000) return
  const fps = (frames * 1000) / acc
  acc = 0
  frames = 0
  if (fps < 48) slowStreak++
  else slowStreak = 0
  if (slowStreak >= 2 && quality.level > 0) {
    quality.level = (quality.level - 1) as 0 | 1
    slowStreak = 0
  }
}
