import { FIGHTER_STATS } from '../../../shared/fighters'
import type { Element } from '../../../shared/rules'
import { createRng, type Rng } from './rng'
import { INK, ellipsePoints, makeCanvas, sketchLine, sketchShape, tracePath, wobble, type Point } from './sketch'

export type Expression = 'normal' | 'blink' | 'effort' | 'hurt' | 'scared' | 'dizzy' | 'happy'

export interface Limb {
  x: number
  y: number
  rot?: number
}

export interface RigPose {
  bx: number
  by: number
  rot: number
  sx: number
  sy: number
  hands: [Limb, Limb]
  feet: [Limb, Limb]
  expression: Expression
  look: number
  bandages: number
  bandagePop: number
  smear: { from: Limb; to: Limb; alpha: number } | null
  stars: boolean
  flash: number
  sweat: boolean
}

interface Look {
  body: string
  limb: string
  limbDark: string
  foot: string
  footDark: string
  eyes: [Point, Point]
  eyeR: number
  mouth: Point
  grumpy: boolean
  cheeks: boolean
  bandages: { x: number; y: number; rot: number }[]
}

const LOOKS: Record<Element, Look> = {
  pierre: {
    body: '#a3a3a3',
    limb: '#b4b4b4',
    limbDark: '#8a8a8a',
    foot: '#6d6d6d',
    footDark: '#4f4f4f',
    eyes: [
      [0.03, -0.05],
      [0.27, -0.05],
    ],
    eyeR: 0.085,
    mouth: [0.17, 0.2],
    grumpy: true,
    cheeks: false,
    bandages: [
      { x: -0.25, y: -0.25, rot: -0.6 },
      { x: -0.3, y: 0.18, rot: 0.5 },
      { x: 0.32, y: -0.33, rot: 0.3 },
      { x: -0.05, y: 0.35, rot: -0.2 },
      { x: 0.36, y: 0.32, rot: 0.8 },
      { x: -0.38, y: -0.02, rot: 1.3 },
    ],
  },
  feuille: {
    body: '#fffdf5',
    limb: '#fffdf5',
    limbDark: '#e2dccb',
    foot: '#7fb0e8',
    footDark: '#5a8fcc',
    eyes: [
      [-0.05, 0],
      [0.2, 0],
    ],
    eyeR: 0.09,
    mouth: [0.08, 0.2],
    grumpy: false,
    cheeks: true,
    bandages: [
      { x: -0.28, y: -0.3, rot: -0.5 },
      { x: 0.28, y: 0.34, rot: 0.4 },
      { x: -0.3, y: 0.28, rot: 0.9 },
      { x: 0.3, y: -0.2, rot: -0.9 },
      { x: -0.05, y: -0.38, rot: 0.15 },
      { x: 0.05, y: 0.42, rot: -0.3 },
    ],
  },
  ciseaux: {
    body: '#cfd8dc',
    limb: '#ffffff',
    limbDark: '#dfe5e8',
    foot: '#e53935',
    footDark: '#b02a27',
    eyes: [
      [-0.04, -0.17],
      [0.16, -0.19],
    ],
    eyeR: 0.1,
    mouth: [0.06, -0.02],
    grumpy: true,
    cheeks: false,
    bandages: [
      { x: -0.22, y: 0.3, rot: 0.7 },
      { x: 0.25, y: 0.3, rot: -0.7 },
      { x: -0.18, y: -0.32, rot: -0.4 },
      { x: 0.22, y: -0.36, rot: 0.5 },
      { x: 0, y: 0.1, rot: 1.5 },
      { x: -0.3, y: 0.05, rot: 0.2 },
    ],
  },
}

export function rigLook(element: Element) {
  return LOOKS[element]
}

const BODY_RES = 4
const BODY_MARGIN = 8
const bodyCache = new Map<Element, HTMLCanvasElement>()

function bodyCanvas(element: Element) {
  let canvas = bodyCache.get(element)
  if (!canvas) {
    const { width: w, height: h } = FIGHTER_STATS[element]
    const m = BODY_MARGIN
    canvas = makeCanvas((w + m * 2) * BODY_RES, (h + m * 2) * BODY_RES)
    const ctx = canvas.getContext('2d')!
    ctx.scale(BODY_RES, BODY_RES)
    ctx.translate(m + w / 2, m + h / 2)
    const rng = createRng(1000)
    if (element === 'pierre') drawRockBody(ctx, w, h, rng)
    if (element === 'feuille') drawSheetBody(ctx, w, h, rng)
    if (element === 'ciseaux') drawScissorsBody(ctx, w, h, rng)
    bodyCache.set(element, canvas)
  }
  return canvas
}

function shadedShape(ctx: CanvasRenderingContext2D, pts: Point[], rng: Rng, base: string, light: string, dark: string, w: number, h: number, width = 2.6) {
  const path = wobble(pts, rng, 0.6)
  const g = ctx.createLinearGradient(-w * 0.5, -h * 0.5, w * 0.45, h * 0.5)
  g.addColorStop(0, light)
  g.addColorStop(0.45, base)
  g.addColorStop(1, dark)
  tracePath(ctx, path)
  ctx.fillStyle = g
  ctx.fill()
  ctx.save()
  tracePath(ctx, path)
  ctx.clip()
  const shine = ctx.createRadialGradient(-w * 0.22, -h * 0.28, 0, -w * 0.22, -h * 0.28, w * 0.4)
  shine.addColorStop(0, 'rgba(255,255,255,0.55)')
  shine.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = shine
  ctx.fillRect(-w, -h, w * 2, h * 2)
  ctx.restore()
  sketchShape(ctx, pts, rng, { width, amp: 0.6 })
}

function drawRockBody(ctx: CanvasRenderingContext2D, w: number, h: number, rng: Rng) {
  const shape = createRng(7)
  const pts: Point[] = Array.from({ length: 12 }, (_, i) => {
    const a = (i / 12) * Math.PI * 2
    const k = 0.9 + shape() * 0.12
    return [Math.cos(a) * w * 0.5 * k, Math.min(Math.sin(a) * h * 0.48 * k + h * 0.03, h * 0.5)]
  })
  shadedShape(ctx, pts, rng, '#a3a3a3', '#d2d2d2', '#6f6f6f', w, h)
  ctx.fillStyle = 'rgba(70,70,70,0.45)'
  for (const [x, y, r] of [
    [-0.28, 0.24, 2.6],
    [0.18, 0.33, 2],
    [-0.05, 0.4, 1.5],
    [0.36, 0.1, 1.4],
  ]) {
    ctx.beginPath()
    ctx.arc(x * w, y * h, r, 0, Math.PI * 2)
    ctx.fill()
  }
  sketchLine(ctx, [
    [-0.42 * w, -0.05 * h],
    [-0.3 * w, 0.02 * h],
    [-0.33 * w, 0.12 * h],
  ], rng, 'rgba(43,43,43,0.7)', 1.4, 0.3)
  sketchLine(ctx, [
    [0.3 * w, -0.4 * h],
    [0.22 * w, -0.3 * h],
  ], rng, 'rgba(43,43,43,0.6)', 1.2, 0.3)
}

function drawSheetBody(ctx: CanvasRenderingContext2D, w: number, h: number, rng: Rng) {
  const x0 = -w * 0.44
  const x1 = w * 0.44
  const y0 = -h * 0.5
  const y1 = h * 0.5
  const fold = w * 0.26
  ctx.save()
  ctx.rotate(-0.04)
  const outline: Point[] = [
    [x0, y0],
    [x1 - fold, y0],
    [x1, y0 + fold],
    [x1, y1],
    [x0, y1],
  ]
  shadedShape(ctx, outline, rng, '#fffdf5', '#ffffff', '#e8e0c8', w, h, 2.4)
  for (let y = y0 + h * 0.28; y < y1 - 3; y += h * 0.13) {
    sketchLine(ctx, [
      [x0 + 3, y],
      [x1 - (y < y0 + fold ? fold - (y - y0) + 2 : 3), y],
    ], rng, '#9fc3ec', 1.1, 0.3)
  }
  sketchLine(ctx, [
    [x0 + w * 0.17, y0 + 3],
    [x0 + w * 0.17, y1 - 3],
  ], rng, '#ef9a9a', 1.3, 0.3)
  sketchShape(ctx, [
    [x1 - fold, y0],
    [x1 - fold, y0 + fold],
    [x1, y0 + fold],
  ], rng, { fill: '#e9e2cf', width: 2, amp: 0.4 })
  ctx.restore()
}

function drawScissorsBody(ctx: CanvasRenderingContext2D, w: number, h: number, rng: Rng) {
  const pivot: Point = [0, h * 0.06]
  const blade = (tip: Point, side: number) => {
    const [px, py] = pivot
    const nx = (tip[1] - py) * 0.13 * side
    const pts: Point[] = [
      [px - 3 * side, py + 4],
      [px + nx - 5 * side, (py + tip[1]) / 2],
      tip,
      [px + nx + 5 * side, (py + tip[1]) / 2],
      [px + 4 * side, py],
    ]
    shadedShape(ctx, pts, rng, '#cfd8dc', '#ffffff', '#90a4ae', w, h, 2.2)
  }
  blade([-w * 0.26, -h * 0.49], 1)
  blade([w * 0.3, -h * 0.47], -1)
  for (const [cx, side] of [
    [-w * 0.24, -1],
    [w * 0.24, 1],
  ] as const) {
    const cy = h * 0.33
    sketchLine(ctx, [pivot, [cx - side * 2, cy - h * 0.1]], rng, INK, 7, 0.4)
    sketchLine(ctx, [pivot, [cx - side * 2, cy - h * 0.1]], rng, '#e53935', 4, 0.4)
    sketchShape(ctx, ellipsePoints(cx, cy, w * 0.2, h * 0.13, 12), rng, { stroke: INK, width: 8, amp: 0.5 })
    sketchShape(ctx, ellipsePoints(cx, cy, w * 0.2, h * 0.13, 12), rng, { stroke: '#e53935', width: 4.5, amp: 0.5 })
    sketchShape(ctx, ellipsePoints(cx - 1.5, cy - 2, w * 0.13, h * 0.07, 10), rng, {
      stroke: 'rgba(255,255,255,0.55)',
      width: 1.4,
      amp: 0.3,
    })
  }
  ctx.fillStyle = '#546e7a'
  ctx.beginPath()
  ctx.arc(pivot[0], pivot[1], 3.4, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#eceff1'
  ctx.beginPath()
  ctx.arc(pivot[0] - 1, pivot[1] - 1, 1.2, 0, Math.PI * 2)
  ctx.fill()
}

const flashCache = new Map<HTMLCanvasElement, HTMLCanvasElement>()

function flashCanvas(body: HTMLCanvasElement) {
  let canvas = flashCache.get(body)
  if (!canvas) {
    canvas = makeCanvas(body.width, body.height)
    const ctx = canvas.getContext('2d')!
    ctx.drawImage(body, 0, 0)
    ctx.globalCompositeOperation = 'source-in'
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    flashCache.set(body, canvas)
  }
  return canvas
}

export function drawRig(ctx: CanvasRenderingContext2D, element: Element, pose: RigPose, now: number) {
  const { width: w, height: h } = FIGHTER_STATS[element]
  const look = LOOKS[element]
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'

  drawFoot(ctx, pose.feet[0], w, h, look.footDark)
  drawHand(ctx, pose.hands[0], h, look.limbDark)

  ctx.save()
  ctx.translate(pose.bx, pose.by)
  ctx.rotate(pose.rot)
  ctx.scale(pose.sx, pose.sy)
  const body = bodyCanvas(element)
  const m = BODY_MARGIN
  ctx.drawImage(body, -w / 2 - m, -h / 2 - m, w + m * 2, h + m * 2)
  for (let i = 0; i < Math.min(pose.bandages, look.bandages.length); i++) {
    const b = look.bandages[i]
    const pop = i === pose.bandages - 1 ? pose.bandagePop : 1
    drawBandage(ctx, b.x * w, b.y * h, b.rot, Math.min(w, h) * 0.38, 1 + (1 - pop) * 0.8, pop)
  }
  drawFace(ctx, look, pose, w, h, now)
  if (pose.flash > 0.01) {
    const flash = flashCanvas(body)
    const prev = ctx.globalAlpha
    ctx.globalAlpha = prev * pose.flash * 0.9
    ctx.drawImage(flash, -w / 2 - m, -h / 2 - m, w + m * 2, h + m * 2)
    ctx.globalAlpha = prev
  }
  ctx.restore()

  if (pose.smear) drawSmear(ctx, pose.smear, h)
  drawFoot(ctx, pose.feet[1], w, h, look.foot)
  drawHand(ctx, pose.hands[1], h, look.limb)
  if (pose.stars) drawStars(ctx, h, now)
}

function drawHand(ctx: CanvasRenderingContext2D, hand: Limb, h: number, color: string) {
  const r = Math.max(6, h * 0.14)
  ctx.save()
  ctx.translate(hand.x, hand.y)
  ctx.rotate(hand.rot ?? 0)
  ctx.fillStyle = color
  ctx.strokeStyle = INK
  ctx.lineWidth = 2.2
  ctx.beginPath()
  ctx.arc(0, 0, r, 0, Math.PI * 2)
  ctx.fill()
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(r * 0.55, -r * 0.55, r * 0.42, 0, Math.PI * 2)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = 'rgba(255,255,255,0.45)'
  ctx.beginPath()
  ctx.arc(-r * 0.3, -r * 0.35, r * 0.3, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

function drawFoot(ctx: CanvasRenderingContext2D, foot: Limb, w: number, h: number, color: string) {
  const rx = Math.max(8, w * 0.2)
  const ry = Math.max(5, h * 0.1)
  ctx.save()
  ctx.translate(foot.x, foot.y)
  ctx.rotate(foot.rot ?? 0)
  ctx.fillStyle = color
  ctx.strokeStyle = INK
  ctx.lineWidth = 2.2
  ctx.beginPath()
  ctx.ellipse(rx * 0.2, 0, rx, ry, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.stroke()
  ctx.lineWidth = 1.6
  ctx.beginPath()
  ctx.moveTo(-rx * 0.7, ry * 0.45)
  ctx.lineTo(rx * 1.05, ry * 0.45)
  ctx.stroke()
  ctx.restore()
}

function drawBandage(ctx: CanvasRenderingContext2D, x: number, y: number, rot: number, len: number, scale: number, alpha: number) {
  const bw = len
  const bh = len * 0.36
  ctx.save()
  ctx.globalAlpha *= Math.min(1, alpha * 1.5)
  ctx.translate(x, y)
  ctx.rotate(rot)
  ctx.scale(scale, scale)
  ctx.fillStyle = '#f2c79c'
  ctx.strokeStyle = INK
  ctx.lineWidth = 1.4
  roundRect(ctx, -bw / 2, -bh / 2, bw, bh, bh / 2)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = '#e2a97a'
  roundRect(ctx, -bw * 0.17, -bh * 0.36, bw * 0.34, bh * 0.72, 2)
  ctx.fill()
  ctx.fillStyle = 'rgba(120,70,40,0.45)'
  for (const dx of [-0.34, -0.26, 0.26, 0.34]) {
    for (const dy of [-0.15, 0.15]) {
      ctx.beginPath()
      ctx.arc(dx * bw, dy * bh, 0.6, 0, Math.PI * 2)
      ctx.fill()
    }
  }
  ctx.restore()
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

function drawFace(ctx: CanvasRenderingContext2D, look: Look, pose: RigPose, w: number, h: number, now: number) {
  const r = look.eyeR * w
  const expr = pose.expression
  ctx.strokeStyle = INK
  ctx.fillStyle = INK
  ctx.lineWidth = 1.8

  look.eyes.forEach(([ex, ey], i) => {
    const x = ex * w
    const y = ey * h
    if (expr === 'blink' || expr === 'happy') {
      ctx.beginPath()
      if (expr === 'blink') {
        ctx.moveTo(x - r, y + 1)
        ctx.quadraticCurveTo(x, y + r * 0.7, x + r, y + 1)
      } else {
        ctx.moveTo(x - r, y + 2)
        ctx.quadraticCurveTo(x, y - r * 1.1, x + r, y + 2)
      }
      ctx.lineWidth = 2.2
      ctx.stroke()
      return
    }
    if (expr === 'hurt') {
      const s = i === 0 ? 1 : -1
      ctx.beginPath()
      ctx.moveTo(x - r * 0.9 * s, y - r * 0.8)
      ctx.lineTo(x + r * 0.7 * s, y)
      ctx.lineTo(x - r * 0.9 * s, y + r * 0.8)
      ctx.lineWidth = 2.3
      ctx.stroke()
      return
    }
    ctx.fillStyle = '#fff'
    ctx.lineWidth = 1.6
    const big = expr === 'scared' ? 1.25 : 1
    ctx.beginPath()
    ctx.ellipse(x, y, r * big, r * 1.15 * big, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
    if (expr === 'dizzy') {
      ctx.beginPath()
      for (let a = 0; a < Math.PI * 4; a += 0.3) {
        const rr = (a / (Math.PI * 4)) * r * 0.9
        const px = x + Math.cos(a + now / 120) * rr
        const py = y + Math.sin(a + now / 120) * rr
        if (a === 0) ctx.moveTo(px, py)
        else ctx.lineTo(px, py)
      }
      ctx.lineWidth = 1.3
      ctx.stroke()
      return
    }
    const pr = expr === 'scared' ? r * 0.32 : r * 0.52
    ctx.fillStyle = INK
    ctx.beginPath()
    ctx.arc(x + pose.look * r * 0.38, y + r * 0.1, pr, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#fff'
    ctx.beginPath()
    ctx.arc(x + pose.look * r * 0.38 - pr * 0.35, y - pr * 0.3, pr * 0.32, 0, Math.PI * 2)
    ctx.fill()
  })

  const frown = expr === 'effort' || (look.grumpy && (expr === 'normal' || expr === 'blink'))
  if (frown || expr === 'scared' || expr === 'hurt') {
    ctx.lineWidth = 2.2
    look.eyes.forEach(([ex, ey], i) => {
      const x = ex * w
      const y = ey * h - r * 1.6
      const inner = i === 0 ? 1 : -1
      const tilt = frown ? 0.5 : -0.45
      ctx.beginPath()
      ctx.moveTo(x - r * inner, y - r * tilt * 0.6)
      ctx.lineTo(x + r * 0.9 * inner, y + r * tilt * 0.6)
      ctx.stroke()
    })
  }

  if (look.cheeks && expr !== 'hurt') {
    ctx.fillStyle = 'rgba(244,143,177,0.55)'
    for (const cx of [look.eyes[0][0] - 0.13, look.eyes[1][0] + 0.13]) {
      ctx.beginPath()
      ctx.ellipse(cx * w, look.mouth[1] * h - 2, 3.6, 2.3, 0, 0, Math.PI * 2)
      ctx.fill()
    }
  }

  const mx = look.mouth[0] * w
  const my = look.mouth[1] * h
  const mw = w * 0.12
  ctx.lineWidth = 2
  ctx.strokeStyle = INK
  ctx.fillStyle = '#6d1b1b'
  ctx.beginPath()
  switch (expr) {
    case 'happy':
      ctx.moveTo(mx - mw, my - 2)
      ctx.quadraticCurveTo(mx, my + mw * 1.6, mx + mw, my - 2)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
      break
    case 'hurt':
    case 'scared':
      ctx.ellipse(mx, my + 1, mw * 0.55, mw * (expr === 'scared' ? 0.75 : 0.5), 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
      break
    case 'effort':
      ctx.fillStyle = '#fff'
      roundRect(ctx, mx - mw, my - 3, mw * 2, 6, 2)
      ctx.fill()
      ctx.stroke()
      ctx.beginPath()
      ctx.moveTo(mx - mw, my)
      ctx.lineTo(mx + mw, my)
      ctx.lineWidth = 1
      ctx.stroke()
      break
    case 'dizzy':
      ctx.moveTo(mx - mw, my)
      for (let i = 0; i <= 4; i++) ctx.lineTo(mx - mw + (i * mw) / 2, my + (i % 2 ? 2 : -2))
      ctx.stroke()
      break
    default:
      if (look.grumpy) {
        ctx.moveTo(mx - mw, my + 2)
        ctx.quadraticCurveTo(mx, my - 2, mx + mw, my + 2)
      } else {
        ctx.moveTo(mx - mw, my - 1)
        ctx.quadraticCurveTo(mx, my + mw * 0.8, mx + mw, my - 1)
      }
      ctx.stroke()
  }

  if (expr === 'hurt' || expr === 'scared' || pose.sweat) {
    const cycle = (now % 1400) / 1400
    const alpha = cycle < 0.15 ? cycle / 0.15 : 1 - (cycle - 0.15) / 0.85
    const size = Math.max(3, r * 0.75)
    const sx = look.eyes[1][0] * w + r * 1.7
    const sy = look.eyes[1][1] * h - r * 1.1 + cycle * r * 1.6
    const prev = ctx.globalAlpha
    ctx.globalAlpha = prev * Math.max(0, alpha)
    ctx.fillStyle = '#8fd3ff'
    ctx.strokeStyle = INK
    ctx.lineWidth = 1.1
    ctx.beginPath()
    ctx.moveTo(sx, sy - size * 1.3)
    ctx.quadraticCurveTo(sx + size, sy + size * 0.2, sx, sy + size * 0.8)
    ctx.quadraticCurveTo(sx - size, sy + size * 0.2, sx, sy - size * 1.3)
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = 'rgba(255,255,255,0.8)'
    ctx.beginPath()
    ctx.arc(sx - size * 0.3, sy, size * 0.22, 0, Math.PI * 2)
    ctx.fill()
    ctx.globalAlpha = prev
  }
}

function drawSmear(ctx: CanvasRenderingContext2D, smear: NonNullable<RigPose['smear']>, h: number) {
  const { from, to, alpha } = smear
  if (alpha <= 0.01) return
  const dx = to.x - from.x
  const dy = to.y - from.y
  const len = Math.hypot(dx, dy) || 1
  const nx = -dy / len
  const ny = dx / len
  const thick = h * 0.22
  ctx.save()
  ctx.globalAlpha *= alpha
  ctx.fillStyle = 'rgba(255,255,255,0.85)'
  ctx.strokeStyle = 'rgba(43,43,43,0.55)'
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.moveTo(from.x, from.y)
  ctx.quadraticCurveTo(from.x + dx * 0.5 + nx * thick, from.y + dy * 0.5 + ny * thick, to.x + nx * thick * 0.5, to.y + ny * thick * 0.5)
  ctx.lineTo(to.x - nx * thick * 0.5, to.y - ny * thick * 0.5)
  ctx.quadraticCurveTo(from.x + dx * 0.5, from.y + dy * 0.5, from.x, from.y)
  ctx.fill()
  ctx.stroke()
  for (let i = 0; i < 3; i++) {
    const k = (i + 1) / 4
    ctx.beginPath()
    ctx.moveTo(from.x + dx * k * 0.6 + nx * thick * (k - 0.5), from.y + dy * k * 0.6 + ny * thick * (k - 0.5))
    ctx.lineTo(to.x - dx * 0.15 + nx * thick * (k - 0.5), to.y - dy * 0.15 + ny * thick * (k - 0.5))
    ctx.stroke()
  }
  ctx.restore()
}

function drawStars(ctx: CanvasRenderingContext2D, h: number, now: number) {
  for (let i = 0; i < 3; i++) {
    const a = now / 260 + (i * Math.PI * 2) / 3
    const x = Math.cos(a) * h * 0.45
    const y = -h * 0.62 + Math.sin(a) * h * 0.12
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(a)
    ctx.fillStyle = '#ffd23f'
    ctx.strokeStyle = INK
    ctx.lineWidth = 1.4
    ctx.beginPath()
    for (let k = 0; k < 10; k++) {
      const r = k % 2 ? 2.6 : 6
      const t = (k / 10) * Math.PI * 2 - Math.PI / 2
      ctx.lineTo(Math.cos(t) * r, Math.sin(t) * r)
    }
    ctx.closePath()
    ctx.fill()
    ctx.stroke()
    ctx.restore()
  }
}

export function restPose(element: Element, expression: Expression = 'normal'): RigPose {
  const { width: w, height: h } = FIGHTER_STATS[element]
  return {
    bx: 0,
    by: -h * 0.1,
    rot: 0,
    sx: 1,
    sy: 1,
    hands: [
      { x: -w * 0.62, y: h * 0.06 },
      { x: w * 0.56, y: -h * 0.02 },
    ],
    feet: [
      { x: -w * 0.27, y: h / 2 - 3 },
      { x: w * 0.3, y: h / 2 - 3 },
    ],
    expression,
    look: 0.6,
    bandages: 0,
    bandagePop: 1,
    smear: null,
    stars: false,
    flash: 0,
    sweat: false,
  }
}

export function drawRigPortrait(element: Element, size: number, expression: Expression = 'normal') {
  const { width: w, height: h } = FIGHTER_STATS[element]
  const canvas = makeCanvas(size, size)
  const ctx = canvas.getContext('2d')!
  const span = Math.max(w * 1.9, h * 1.45)
  const k = size / span
  ctx.translate(size / 2, size / 2 + h * 0.04 * k)
  ctx.scale(k, k)
  drawRig(ctx, element, restPose(element, expression), 0)
  return canvas
}

export function drawPaperPlane(ctx: CanvasRenderingContext2D, w: number, h: number, angle: number, now: number, hurt: boolean) {
  const look = LOOKS.feuille
  const L = w * 1.55
  const H = h * 0.62
  ctx.save()
  ctx.rotate(angle)
  ctx.translate(0, Math.sin(now / 90) * 1.5)
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  ctx.strokeStyle = 'rgba(43,43,43,0.35)'
  ctx.lineWidth = 2
  for (let i = 0; i < 3; i++) {
    const y = -H * 0.25 + i * H * 0.22
    const x = -L * 0.55 - ((now / 3 + i * 23) % 26)
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(x - 14, y)
    ctx.stroke()
  }
  ctx.strokeStyle = INK
  ctx.lineWidth = 2.4
  ctx.fillStyle = look.limbDark
  ctx.beginPath()
  ctx.moveTo(L / 2, 0)
  ctx.lineTo(-L * 0.32, 2)
  ctx.lineTo(-L / 2, H * 0.42)
  ctx.closePath()
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = look.body
  ctx.beginPath()
  ctx.moveTo(L / 2, 0)
  ctx.lineTo(-L / 2, -H * 0.55)
  ctx.lineTo(-L * 0.32, 2)
  ctx.closePath()
  ctx.fill()
  ctx.stroke()
  ctx.strokeStyle = look.foot
  ctx.lineWidth = 3
  ctx.beginPath()
  ctx.moveTo(L * 0.3, -H * 0.06)
  ctx.lineTo(-L * 0.42, -H * 0.46)
  ctx.stroke()
  ctx.strokeStyle = INK
  ctx.lineWidth = 1.4
  ctx.beginPath()
  ctx.moveTo(L / 2, 0)
  ctx.lineTo(-L * 0.4, -H * 0.18)
  ctx.stroke()
  ctx.fillStyle = INK
  const ey = H * 0.12
  for (const ex of [L * 0.04, L * 0.17]) {
    if (hurt) {
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.moveTo(ex - 3, ey - 3)
      ctx.lineTo(ex + 3, ey + 3)
      ctx.moveTo(ex + 3, ey - 3)
      ctx.lineTo(ex - 3, ey + 3)
      ctx.stroke()
    } else {
      ctx.beginPath()
      ctx.ellipse(ex, ey, 2.6, 3.4, 0, 0, Math.PI * 2)
      ctx.fill()
    }
  }
  ctx.restore()
}

export function drawHeldRock(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.save()
  ctx.translate(x, y)
  ctx.lineJoin = 'round'
  ctx.beginPath()
  for (let i = 0; i <= 9; i++) {
    const a = (i / 9) * Math.PI * 2
    const k = r * (0.84 + 0.16 * Math.abs(Math.sin(a * 2.3 + 1.7)))
    if (i === 0) ctx.moveTo(Math.cos(a) * k, Math.sin(a) * k * 0.9)
    else ctx.lineTo(Math.cos(a) * k, Math.sin(a) * k * 0.9)
  }
  ctx.closePath()
  const g = ctx.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.1, 0, 0, r)
  g.addColorStop(0, '#d0d0d0')
  g.addColorStop(1, '#808080')
  ctx.fillStyle = g
  ctx.fill()
  ctx.strokeStyle = INK
  ctx.lineWidth = 2.4
  ctx.stroke()
  ctx.restore()
}

export function drawClampedTrap(ctx: CanvasRenderingContext2D, y: number, w: number, now: number) {
  ctx.save()
  ctx.translate(0, y)
  ctx.lineJoin = 'round'
  ctx.strokeStyle = INK
  ctx.lineWidth = 2
  const jitter = Math.sin(now / 35) * 0.04
  for (const side of [-1, 1]) {
    ctx.save()
    ctx.rotate(side * (0.12 + jitter))
    ctx.fillStyle = '#e3e9ec'
    ctx.beginPath()
    ctx.moveTo(-side * 4, 0)
    ctx.lineTo(side * w * 0.62, -3)
    ctx.lineTo(side * w * 0.55, 4)
    ctx.closePath()
    ctx.fill()
    ctx.stroke()
    ctx.restore()
  }
  ctx.fillStyle = '#e53935'
  for (const side of [-1, 1]) {
    ctx.beginPath()
    ctx.ellipse(side * w * 0.5, 7, 6, 4, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
  }
  ctx.restore()
}
