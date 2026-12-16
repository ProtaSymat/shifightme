import type { Element } from '../../../../../shared/rules'
import { ANCHOR, ARM_ANGLE, ELBOW, FIST_H, FIST_REACH, LED_SPOT, REVEAL_FRAMES, type FrameName } from './handArt'

export const PIXEL_H = 300
const MAX_SCALE = 4

export interface CanvasSize {
  w: number
  h: number
  scale: number
}

export function fitCanvas(canvas: HTMLCanvasElement): CanvasSize {
  const rect = canvas.getBoundingClientRect()
  const height = Math.max(1, rect.height)
  const scale = Math.min(MAX_SCALE, Math.max(1, (height * (window.devicePixelRatio || 1)) / PIXEL_H))
  const w = Math.max(1, (PIXEL_H * rect.width) / height)
  const pw = Math.round(w * scale)
  const ph = Math.round(PIXEL_H * scale)
  if (canvas.width !== pw || canvas.height !== ph) {
    canvas.width = pw
    canvas.height = ph
  }
  return { w, h: PIXEL_H, scale }
}

export function ledLevel(now: number) {
  const phase = (now % 1100) / 1100
  if (phase < 0.08) return phase / 0.08
  if (phase < 0.5) return 1
  if (phase < 0.6) return 1 - (phase - 0.5) / 0.1
  return 0
}

function drawLed(ctx: CanvasRenderingContext2D, level: number) {
  const x = LED_SPOT.x - ANCHOR.x
  const y = LED_SPOT.y - ANCHOR.y
  const well = ctx.createRadialGradient(x, y, 4, x, y, 11)
  well.addColorStop(0, '#0d0f13')
  well.addColorStop(0.7, '#2a2f36')
  well.addColorStop(1, 'rgba(255,255,255,0.45)')
  ctx.fillStyle = well
  ctx.beginPath()
  ctx.arc(x, y, 11, 0, Math.PI * 2)
  ctx.fill()
  const dome = ctx.createRadialGradient(x - 2.2, y - 2.6, 0.5, x, y, 7.5)
  dome.addColorStop(0, `rgb(255,${150 + 90 * level},${150 + 90 * level})`)
  dome.addColorStop(0.35, `rgb(${120 + 135 * level},${10 + 30 * level},${14 + 30 * level})`)
  dome.addColorStop(1, `rgb(${40 + 60 * level},4,6)`)
  ctx.fillStyle = dome
  ctx.beginPath()
  ctx.arc(x, y, 7.5, 0, Math.PI * 2)
  ctx.fill()
  if (level > 0.02) {
    const prev = ctx.globalCompositeOperation
    ctx.globalCompositeOperation = 'lighter'
    const glow = ctx.createRadialGradient(x, y, 2, x, y, 34)
    glow.addColorStop(0, `rgba(255,60,50,${0.75 * level})`)
    glow.addColorStop(0.4, `rgba(255,30,30,${0.25 * level})`)
    glow.addColorStop(1, 'rgba(255,0,0,0)')
    ctx.fillStyle = glow
    ctx.fillRect(x - 34, y - 34, 68, 68)
    ctx.globalCompositeOperation = prev
  }
  ctx.fillStyle = 'rgba(255,255,255,0.85)'
  ctx.beginPath()
  ctx.arc(x - 2.4, y - 2.8, 1.6, 0, Math.PI * 2)
  ctx.fill()
}

export type Outcome = 'win' | 'lose' | 'draw'
export type Side = 'me' | 'opponent'

export interface Reveal {
  mine: Element
  theirs: Element
  outcome: Outcome
}

export interface Pose {
  frame: FrameName
  angle: number
  dx: number
  dy: number
  squash: number
  dim: number
  glow: number
  scale: number
  alpha: number
}

const BEAT_MS = 400
const RAISE_MS = 170
const SLAM_MS = 120
const BEATS = [0, BEAT_MS, BEAT_MS * 2]
export const SYLLABLE_AT = BEATS.map((b) => b + RAISE_MS + SLAM_MS)
export const REVEAL_AT = SYLLABLE_AT[2]
const WINDUP_AT = REVEAL_AT + 230
export const CLASH_AT = WINDUP_AT + 110
export const HIT_AT = CLASH_AT + 150
export const VERDICT_AT = HIT_AT + 90
const SETTLE_MS = 450

const UP = -0.28
const LUNGE = 0.13

const clamp01 = (x: number) => Math.min(1, Math.max(0, x))
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const progress = (t: number, from: number, dur: number) => clamp01((t - from) / dur)
const easeOutCubic = (x: number) => 1 - (1 - x) ** 3
const easeInCubic = (x: number) => x ** 3
const easeInOut = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2)
const easeOutBack = (x: number) => 1 + 2.4 * (x - 1) ** 3 + 1.4 * (x - 1) ** 2

const REST: Pose = { frame: 'fist', angle: 0, dx: 0, dy: 0, squash: 0, dim: 0, glow: 0, scale: 1, alpha: 1 }

export function idlePose(t: number, side: Side): Pose {
  const phase = side === 'me' ? 0 : 1.7
  const w = (t / 2600) * Math.PI * 2 + phase
  return { ...REST, angle: Math.sin(w) * 0.045, dy: Math.sin(w * 2) * 0.004 }
}

function beatAngle(local: number) {
  if (local < RAISE_MS) return UP * easeOutCubic(local / RAISE_MS)
  if (local < RAISE_MS + SLAM_MS) return lerp(UP, 0.07, easeInCubic((local - RAISE_MS) / SLAM_MS))
  return lerp(0.07, 0, easeOutCubic(progress(local, RAISE_MS + SLAM_MS, BEAT_MS - RAISE_MS - SLAM_MS)))
}

export function revealPose(t: number, choice: Element, role: 'winner' | 'loser' | 'draw'): Pose {
  const pose: Pose = { ...REST }

  if (t < BEATS[2] + BEAT_MS) {
    const beat = Math.min(2, Math.floor(t / BEAT_MS))
    const local = t - BEATS[beat]
    pose.angle = beatAngle(local)
    pose.frame = pose.angle < UP / 2 ? 'fistUp' : 'fist'
    const sinceImpact = t - SYLLABLE_AT[beat]
    if (sinceImpact >= 0) pose.squash = 0.07 * (1 - progress(sinceImpact, 0, 140))

    if (beat === 2 && local >= RAISE_MS) {
      const slam = (local - RAISE_MS) / SLAM_MS
      if (slam >= 1) pose.frame = REVEAL_FRAMES[choice][1]
      else if (slam >= 0.45) pose.frame = REVEAL_FRAMES[choice][0]
      else pose.frame = 'fistUp'
    }
    return pose
  }

  pose.frame = REVEAL_FRAMES[choice][1]

  if (t < CLASH_AT) {
    pose.dx = -0.025 * easeOutCubic(progress(t, WINDUP_AT, CLASH_AT - WINDUP_AT))
    return pose
  }
  if (t < HIT_AT) {
    pose.dx = lerp(-0.025, LUNGE, easeInCubic(progress(t, CLASH_AT, HIT_AT - CLASH_AT)))
    return pose
  }
  if (t < VERDICT_AT) {
    pose.dx = LUNGE
    pose.squash = 0.1
    return pose
  }

  const after = t - VERDICT_AT
  if (role === 'winner') {
    const push = easeOutCubic(progress(after, 0, 160))
    const back = easeInOut(progress(after, 160, 600))
    pose.dx = lerp(lerp(LUNGE, LUNGE * 1.12, push), LUNGE * 0.45, back)
    pose.glow = 0.35 + 0.65 * (1 - progress(after, 0, 500)) + 0.12 * Math.sin(after / 160)
    pose.squash = 0.1 * (1 - progress(after, 0, 160))
  } else if (role === 'loser') {
    const knock = easeOutCubic(progress(after, 0, SETTLE_MS))
    pose.dx = lerp(LUNGE, -0.09, knock)
    pose.angle = 0.5 * easeOutBack(progress(after, 0, SETTLE_MS + 100))
    pose.dim = 0.55 * knock
  } else {
    const bounce = easeOutBack(progress(after, 0, SETTLE_MS))
    pose.dx = lerp(LUNGE, -0.05, bounce)
    pose.angle = -0.12 * Math.sin(Math.PI * progress(after, 0, SETTLE_MS))
  }
  return pose
}

export function blendPose(from: Pose, to: Pose, k: number): Pose {
  const e = easeInOut(clamp01(k))
  return {
    frame: e < 0.5 ? from.frame : to.frame,
    angle: lerp(from.angle, to.angle, e),
    dx: lerp(from.dx, to.dx, e),
    dy: lerp(from.dy, to.dy, e),
    squash: lerp(from.squash, to.squash, e),
    dim: lerp(from.dim, to.dim, e),
    glow: lerp(from.glow, to.glow, e),
    scale: lerp(from.scale, to.scale, e),
    alpha: lerp(from.alpha, to.alpha, e),
  }
}

interface Fx {
  flash: number
  shakeX: number
  shakeY: number
  ring: number
  sparks: number
  speed: number
  verdict: number
}

const IMPACTS = [
  { at: SYLLABLE_AT[0], amp: 1.5, dur: 160, flash: 0 },
  { at: SYLLABLE_AT[1], amp: 2, dur: 160, flash: 0 },
  { at: REVEAL_AT, amp: 4, dur: 240, flash: 0.35 },
  { at: HIT_AT, amp: 9, dur: 520, flash: 0.75 },
]

export function revealFx(t: number): Fx {
  let flash = 0
  let shake = 0
  for (const hit of IMPACTS) {
    const p = (t - hit.at) / hit.dur
    if (p < 0 || p > 1) continue
    shake = Math.max(shake, hit.amp * (1 - p) ** 2)
    flash = Math.max(flash, hit.flash * (1 - easeOutCubic(p)))
  }
  return {
    flash,
    shakeX: shake * Math.sin(t * 0.09),
    shakeY: shake * Math.cos(t * 0.113),
    ring: t >= HIT_AT ? (t - HIT_AT) / 520 : -1,
    sparks: t >= HIT_AT ? (t - HIT_AT) / 600 : -1,
    speed: t >= CLASH_AT && t < HIT_AT + 60 ? progress(t, CLASH_AT, HIT_AT - CLASH_AT) : 0,
    verdict: t >= VERDICT_AT ? easeOutCubic(progress(t, VERDICT_AT, 500)) : 0,
  }
}

export type { Fx }

export const NO_FX: Fx = { flash: 0, shakeX: 0, shakeY: 0, ring: -1, sparks: -1, speed: 0, verdict: 0 }

const SPARKS = Array.from({ length: 26 }, (_, i) => {
  const r = Math.sin(i * 91.7) * 0.5 + 0.5
  return { angle: (i / 26) * Math.PI * 2 + r * 0.4, speed: 0.55 + r * 0.6, len: 6 + r * 12 }
})

export interface Layout {
  w: number
  h: number
  k: number
  ax: number
  ay: number
}

export function layoutFor(w: number, h: number): Layout {
  const fit = Math.min(1, w / h / 1.55)
  const k = ((0.44 * h) / FIST_H) * fit
  const gap = 0.11 * w
  return { w, h, k, ax: w / 2 - gap - FIST_REACH * k, ay: h * 0.52 }
}

export function paintBackdrop(el: HTMLElement | null, fx: Fx, outcome: Outcome | null) {
  if (!el) return
  const dim = outcome && outcome !== 'draw' ? 0.38 * fx.verdict : 0
  el.style.setProperty('--dim-me', String(outcome === 'lose' ? dim : 0))
  el.style.setProperty('--dim-opponent', String(outcome === 'win' ? dim : 0))
}

export function drawSpeedLines(ctx: CanvasRenderingContext2D, l: Layout, fx: Fx) {
  const { w, h } = l
  ctx.clearRect(-40, -40, w + 80, h + 80)
  if (fx.speed <= 0) return
  ctx.strokeStyle = `rgba(255,255,255,${0.35 * fx.speed})`
  ctx.lineWidth = 1.5
  for (let i = 0; i < 14; i++) {
    const y = ((i * 37) % 100) / 100
    const len = (0.15 + ((i * 13) % 7) / 20) * w * fx.speed
    const x = i % 2 ? w * 0.08 : w * 0.92 - len
    ctx.beginPath()
    ctx.moveTo(x, y * h)
    ctx.lineTo(x + len, y * h)
    ctx.stroke()
  }
}

const tint = document.createElement('canvas')

export function drawHand(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | HTMLCanvasElement,
  l: Layout,
  side: Side,
  pose: Pose,
  led: number | null = null,
) {
  if (img instanceof HTMLImageElement && (!img.complete || !img.naturalWidth)) return
  if (pose.alpha <= 0.01) return
  const k = l.k * pose.scale
  const px = l.ax + Math.cos(ARM_ANGLE) * ELBOW * l.k
  const py = l.ay + Math.sin(ARM_ANGLE) * ELBOW * l.k
  const cos = Math.cos(pose.angle)
  const sin = Math.sin(pose.angle)
  const rx = l.ax - px
  const ry = l.ay - py
  const x = px + rx * cos - ry * sin + pose.dx * l.w
  const y = py + rx * sin + ry * cos + pose.dy * l.h

  let source: CanvasImageSource = img
  if (pose.dim > 0.01) {
    tint.width = img.width
    tint.height = img.height
    const t = tint.getContext('2d')!
    t.globalCompositeOperation = 'source-over'
    t.drawImage(img, 0, 0)
    t.globalCompositeOperation = 'source-atop'
    t.fillStyle = `rgba(20,10,40,${pose.dim})`
    t.fillRect(0, 0, tint.width, tint.height)
    source = tint
  }

  ctx.save()
  if (side === 'opponent') {
    ctx.translate(l.w, 0)
    ctx.scale(-1, 1)
  }
  ctx.globalAlpha = pose.alpha
  ctx.translate(x, y)
  ctx.rotate(pose.angle)
  ctx.scale(k * (1 + pose.squash * 0.6), k * (1 - pose.squash))
  ctx.drawImage(source, -ANCHOR.x, -ANCHOR.y)
  if (led !== null) drawLed(ctx, led * (1 - pose.dim))
  if (pose.glow > 0.01) {
    ctx.globalCompositeOperation = 'lighter'
    ctx.globalAlpha = pose.alpha * Math.min(1, pose.glow) * 0.35
    ctx.drawImage(img, -ANCHOR.x, -ANCHOR.y)
  }
  ctx.restore()
}

export function drawFx(ctx: CanvasRenderingContext2D, l: Layout, fx: Fx) {
  const { w, h } = l
  const cx = w / 2
  const cy = l.ay - 0.02 * h

  if (fx.ring >= 0 && fx.ring <= 1) {
    for (const [delay, color] of [
      [0, '#ffffff'],
      [0.18, '#ffe259'],
    ] as const) {
      const p = clamp01((fx.ring - delay) / (1 - delay))
      if (p <= 0 || p >= 1) continue
      ctx.strokeStyle = color
      ctx.globalAlpha = 1 - p
      ctx.lineWidth = 9 * (1 - p) + 1
      ctx.beginPath()
      ctx.ellipse(cx, cy, easeOutCubic(p) * h * 0.75, easeOutCubic(p) * h * 0.55, 0, 0, Math.PI * 2)
      ctx.stroke()
    }
    ctx.globalAlpha = 1
  }

  if (fx.sparks >= 0 && fx.sparks <= 1) {
    const p = easeOutCubic(fx.sparks)
    ctx.lineCap = 'round'
    for (const s of SPARKS) {
      const r = p * s.speed * h * 0.6
      const len = s.len * (1 - fx.sparks)
      const dx = Math.cos(s.angle)
      const dy = Math.sin(s.angle)
      ctx.strokeStyle = s.speed > 0.9 ? '#ffffff' : '#ffd23f'
      ctx.lineWidth = 2.5 * (1 - fx.sparks) + 0.5
      ctx.beginPath()
      ctx.moveTo(cx + dx * r, cy + dy * r)
      ctx.lineTo(cx + dx * (r + len), cy + dy * (r + len))
      ctx.stroke()
    }
  }

  if (fx.flash > 0.01) {
    ctx.fillStyle = `rgba(255,255,255,${fx.flash})`
    ctx.fillRect(-20, -20, w + 40, h + 40)
  }
}

export function drawBurst(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, p: number, color: string) {
  if (p <= 0 || p >= 1) return
  const e = easeOutCubic(p)
  ctx.save()
  ctx.globalAlpha = (1 - p) ** 2 * 0.9
  ctx.fillStyle = '#ffffff'
  ctx.beginPath()
  ctx.arc(x, y, radius * (0.3 + 0.5 * e), 0, Math.PI * 2)
  ctx.fill()
  ctx.globalAlpha = 1 - p
  ctx.strokeStyle = color
  ctx.lineWidth = 6 * (1 - p) + 1
  ctx.beginPath()
  ctx.arc(x, y, radius * (0.4 + 0.9 * e), 0, Math.PI * 2)
  ctx.stroke()
  ctx.lineCap = 'round'
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + 0.2
    const r = radius * (0.5 + 1.1 * e)
    ctx.beginPath()
    ctx.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r)
    ctx.lineTo(x + Math.cos(a) * (r + 8 * (1 - p)), y + Math.sin(a) * (r + 8 * (1 - p)))
    ctx.stroke()
  }
  ctx.restore()
}
