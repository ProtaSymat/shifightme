import type { Element } from '../../../../../shared/rules'
import { ANCHOR, ARM_ANGLE, ELBOW, FIST_H, FIST_REACH, REVEAL_FRAMES, type FrameName } from './handArt'

export const PIXEL_H = 300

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

const BOLT: [number, number][] = [
  [0.55, 0],
  [0.44, 0.19],
  [0.53, 0.16],
  [0.45, 0.46],
  [0.56, 0.41],
  [0.48, 0.79],
  [0.58, 0.74],
  [0.52, 1],
]
const BLUE = '#3d35e6'
const RED = '#cc1a45'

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

export function drawBackground(ctx: CanvasRenderingContext2D, l: Layout, fx: Fx, outcome: Outcome | null) {
  const { w, h } = l
  const half = (side: Side) => {
    const edge = side === 'me' ? -20 : w + 20
    ctx.beginPath()
    ctx.moveTo(edge, -20)
    for (const [x, y] of BOLT) ctx.lineTo(x * w, y * h)
    ctx.lineTo(edge, h + 20)
    ctx.closePath()
  }
  ctx.fillStyle = RED
  ctx.fillRect(-20, -20, w + 40, h + 40)
  ctx.fillStyle = BLUE
  half('me')
  ctx.fill()

  for (const [cx, side] of [
    [0.25, 'me'],
    [0.75, 'opponent'],
  ] as const) {
    const g = ctx.createRadialGradient(cx * w, h * 0.45, 0, cx * w, h * 0.45, h * 0.75)
    g.addColorStop(0, 'rgba(255,255,255,0.16)')
    g.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, w, h)
    if (outcome && outcome !== 'draw' && fx.verdict > 0) {
      const losing = (outcome === 'win') === (side === 'opponent')
      if (losing) {
        ctx.fillStyle = `rgba(10,5,30,${0.35 * fx.verdict})`
        half(side)
        ctx.fill()
      }
    }
  }

  ctx.lineJoin = 'round'
  ctx.beginPath()
  BOLT.forEach(([x, y], i) => (i ? ctx.lineTo(x * w, y * h) : ctx.moveTo(x * w, y * h)))
  ctx.strokeStyle = '#1b1530'
  ctx.lineWidth = 6
  ctx.stroke()
  ctx.strokeStyle = fx.flash > 0.2 ? '#ffffff' : '#ffe259'
  ctx.lineWidth = 2.5
  ctx.stroke()

  if (fx.speed > 0) {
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
}

const tint = document.createElement('canvas')

export function drawHand(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  l: Layout,
  side: Side,
  pose: Pose,
) {
  if (!img.complete || !img.naturalWidth || pose.alpha <= 0.01) return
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
    tint.width = img.naturalWidth
    tint.height = img.naturalHeight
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

  const v = ctx.createRadialGradient(cx, h / 2, h * 0.35, cx, h / 2, Math.max(w, h) * 0.75)
  v.addColorStop(0, 'rgba(8,4,20,0)')
  v.addColorStop(1, 'rgba(8,4,20,0.6)')
  ctx.fillStyle = v
  ctx.fillRect(-20, -20, w + 40, h + 40)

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
