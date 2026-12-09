import type { Element } from '../../../shared/rules'
import { createRng, pick, between, type Rng } from './rng'
import {
  INK,
  ellipsePoints,
  makeCanvas,
  rectPoints,
  shade,
  sketchLine,
  sketchShape,
  type Point,
} from './sketch'

export const BOIL_FRAMES = 3
export const BOIL_INTERVAL_MS = 125

export const PAPER = '#fdfbf4'

export const FIGHTER_COLORS: Record<Element, string> = {
  pierre: '#a3a3a3',
  feuille: '#fffdf5',
  ciseaux: '#e53935',
}

export const FIGHTER_MARGIN = 10

export function drawFighter(element: Element, width: number, height: number, frame: number, scale = 2) {
  const m = FIGHTER_MARGIN
  const canvas = makeCanvas((width + m * 2) * scale, (height + m * 2) * scale)
  const ctx = canvas.getContext('2d')!
  ctx.scale(scale, scale)
  ctx.translate(m, m)
  const rng = createRng(1000 + frame * 97)
  if (element === 'pierre') drawRock(ctx, width, height, rng)
  if (element === 'feuille') drawSheet(ctx, width, height, rng)
  if (element === 'ciseaux') drawScissors(ctx, width, height, rng)
  return canvas
}

function drawEyes(ctx: CanvasRenderingContext2D, rng: Rng, eyes: Point[], r: number, angry: boolean) {
  for (const [x, y] of eyes) {
    sketchShape(ctx, ellipsePoints(x, y, r, r * 1.15, 10), rng, { fill: '#fff', width: 1.6, amp: 0.4 })
    ctx.fillStyle = INK
    ctx.beginPath()
    ctx.arc(x + r * 0.35, y + r * 0.1, r * 0.5, 0, Math.PI * 2)
    ctx.fill()
    if (angry) {
      sketchLine(ctx, [
        [x - r * 1.1, y - r * 1.6],
        [x + r * 1.1, y - r * 1.1],
      ], rng, INK, 1.8, 0.4)
    }
  }
}

function drawRock(ctx: CanvasRenderingContext2D, w: number, h: number, rng: Rng) {
  const shape = createRng(7)
  const cx = w / 2
  const cy = h * 0.55
  const pts: Point[] = Array.from({ length: 11 }, (_, i) => {
    const a = (i / 11) * Math.PI * 2
    const k = between(shape, 0.86, 1.04)
    const y = cy + Math.sin(a) * h * 0.45 * k
    return [cx + Math.cos(a) * w * 0.5 * k, Math.min(y, h)]
  })
  sketchShape(ctx, pts, rng, { fill: FIGHTER_COLORS.pierre, width: 2.6, amp: 0.8 })
  ctx.fillStyle = '#8c8c8c'
  for (const [x, y, r] of [
    [w * 0.25, h * 0.75, 3],
    [w * 0.7, h * 0.82, 2.4],
    [w * 0.4, h * 0.88, 1.8],
  ]) {
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()
  }
  sketchLine(ctx, [
    [w * 0.18, h * 0.4],
    [w * 0.3, h * 0.24],
  ], rng, '#d6d6d6', 3, 0.5)
  drawEyes(ctx, rng, [
    [w * 0.52, h * 0.48],
    [w * 0.76, h * 0.48],
  ], w * 0.08, true)
  sketchLine(ctx, [
    [w * 0.55, h * 0.72],
    [w * 0.66, h * 0.69],
    [w * 0.76, h * 0.72],
  ], rng, INK, 2, 0.4)
}

function drawSheet(ctx: CanvasRenderingContext2D, w: number, h: number, rng: Rng) {
  const x = w * 0.06
  const sw = w * 0.88
  const fold = w * 0.26
  ctx.save()
  ctx.translate(w / 2, h / 2)
  ctx.rotate(-0.05)
  ctx.translate(-w / 2, -h / 2)
  const outline: Point[] = [
    [x, 0],
    [x + sw - fold, 0],
    [x + sw, fold],
    [x + sw, h],
    [x, h],
  ]
  sketchShape(ctx, outline, rng, { fill: FIGHTER_COLORS.feuille, width: 2.4, amp: 0.7 })
  for (let y = h * 0.28; y < h - 3; y += h * 0.13) {
    sketchLine(ctx, [
      [x + 3, y],
      [x + sw - (y < fold ? fold - y + 2 : 3), y],
    ], rng, '#9fc3ec', 1.2, 0.4)
  }
  sketchLine(ctx, [
    [x + sw * 0.2, 3],
    [x + sw * 0.2, h - 3],
  ], rng, '#ef9a9a', 1.4, 0.4)
  sketchShape(ctx, [
    [x + sw - fold, 0],
    [x + sw - fold, fold],
    [x + sw, fold],
  ], rng, { fill: '#e9e2cf', width: 2, amp: 0.5 })
  ctx.restore()
  drawEyes(ctx, rng, [
    [w * 0.45, h * 0.5],
    [w * 0.7, h * 0.5],
  ], w * 0.085, false)
  ctx.fillStyle = 'rgba(244, 143, 177, 0.6)'
  for (const cx of [w * 0.3, w * 0.86]) {
    ctx.beginPath()
    ctx.ellipse(cx, h * 0.66, 4, 2.6, 0, 0, Math.PI * 2)
    ctx.fill()
  }
  sketchLine(ctx, [
    [w * 0.48, h * 0.68],
    [w * 0.58, h * 0.75],
    [w * 0.68, h * 0.68],
  ], rng, INK, 2, 0.4)
}

function drawScissors(ctx: CanvasRenderingContext2D, w: number, h: number, rng: Rng) {
  const pivot: Point = [w * 0.5, h * 0.56]
  const blade = (tip: Point, side: number) => {
    const [px, py] = pivot
    const nx = (tip[1] - py) * 0.12 * side
    sketchShape(ctx, [
      [px - 3 * side, py + 4],
      [px + nx - 4 * side, (py + tip[1]) / 2],
      tip,
      [px + nx + 5 * side, (py + tip[1]) / 2],
      [px + 4 * side, py],
    ], rng, { fill: '#cfd8dc', width: 2.2, amp: 0.6 })
  }
  blade([w * 0.24, 1], 1)
  blade([w * 0.8, 3], -1)
  for (const [cx, side] of [
    [w * 0.26, -1],
    [w * 0.74, 1],
  ] as const) {
    const cy = h * 0.83
    sketchLine(ctx, [pivot, [cx - side * 2, cy - h * 0.1]], rng, INK, 7, 0.5)
    sketchLine(ctx, [pivot, [cx - side * 2, cy - h * 0.1]], rng, FIGHTER_COLORS.ciseaux, 4, 0.5)
    sketchShape(ctx, ellipsePoints(cx, cy, w * 0.2, h * 0.13, 12), rng, { stroke: INK, width: 8, amp: 0.6 })
    sketchShape(ctx, ellipsePoints(cx, cy, w * 0.2, h * 0.13, 12), rng, {
      stroke: FIGHTER_COLORS.ciseaux,
      width: 4.5,
      amp: 0.6,
    })
  }
  ctx.fillStyle = '#555'
  ctx.beginPath()
  ctx.arc(pivot[0], pivot[1], 3, 0, Math.PI * 2)
  ctx.fill()
  drawEyes(ctx, rng, [
    [w * 0.46, h * 0.33],
    [w * 0.66, h * 0.31],
  ], w * 0.1, true)
}

const PENCIL_COLORS = ['#f7c948', '#e53935', '#1e88e5', '#43a047', '#fb8c00', '#8e24aa']
const PEN_COLORS = ['#1565c0', '#c62828', '#263238', '#2e7d32']

export interface PlatformDecor {
  kind: 'crayon' | 'stylo'
  color: string
  tipRight: boolean
}

export function rollPlatformDecor(seed: number, count: number): PlatformDecor[] {
  const rng = createRng(seed)
  return Array.from({ length: count }, () => {
    const kind = rng() < 0.5 ? 'crayon' : 'stylo'
    return { kind, color: pick(rng, kind === 'crayon' ? PENCIL_COLORS : PEN_COLORS), tipRight: rng() < 0.5 }
  })
}

export const PLATFORM_MARGIN = 6

export function drawPlatform(decor: PlatformDecor, width: number, height: number, frame: number) {
  const m = PLATFORM_MARGIN
  const canvas = makeCanvas(width + m * 2, height + m * 2)
  const ctx = canvas.getContext('2d')!
  ctx.translate(m, m)
  if (!decor.tipRight) {
    ctx.translate(width, 0)
    ctx.scale(-1, 1)
  }
  const rng = createRng(5000 + frame * 131)
  if (decor.kind === 'crayon') drawPencil(ctx, width, height, decor.color, rng)
  else drawPen(ctx, width, height, decor.color, rng)
  return canvas
}

function drawPencil(ctx: CanvasRenderingContext2D, w: number, h: number, color: string, rng: Rng) {
  const lw = Math.max(1.6, h * 0.07)
  const amp = Math.min(1, h * 0.04)
  const eraser = h * 0.9
  const ferrule = h * 0.7
  const cone = Math.min(h * 1.6, w * 0.18)
  const bodyStart = eraser + ferrule
  const bodyEnd = w - cone

  sketchShape(ctx, [
    [h * 0.25, 0],
    [eraser + 2, 0],
    [eraser + 2, h],
    [h * 0.25, h],
    [0, h * 0.75],
    [0, h * 0.25],
  ], rng, { fill: '#f48fb1', width: lw, amp })
  ctx.save()
  ctx.beginPath()
  ctx.rect(bodyStart, 0, bodyEnd - bodyStart, h)
  ctx.clip()
  ctx.fillStyle = shade(color, 0.35)
  ctx.fillRect(bodyStart, 0, bodyEnd - bodyStart, h * 0.32)
  ctx.fillStyle = color
  ctx.fillRect(bodyStart, h * 0.32, bodyEnd - bodyStart, h * 0.38)
  ctx.fillStyle = shade(color, -0.2)
  ctx.fillRect(bodyStart, h * 0.7, bodyEnd - bodyStart, h * 0.3)
  ctx.restore()
  sketchShape(ctx, rectPoints(bodyStart, 0, bodyEnd - bodyStart, h), rng, { width: lw, amp })
  if (h >= 30 && color === PENCIL_COLORS[0]) {
    ctx.fillStyle = INK
    ctx.font = `bold ${Math.round(h * 0.42)}px "Patrick Hand", sans-serif`
    ctx.textBaseline = 'middle'
    ctx.fillText('HB', bodyStart + h * 1.2, h * 0.53)
  }
  sketchShape(ctx, rectPoints(eraser, -h * 0.04, ferrule, h * 1.08), rng, { fill: '#b0bec5', width: lw, amp })
  for (let i = 1; i < 3; i++) {
    const x = eraser + (ferrule * i) / 3
    sketchLine(ctx, [
      [x, h * 0.05],
      [x, h * 0.95],
    ], rng, '#78909c', lw * 0.7, amp * 0.5)
  }
  sketchShape(ctx, [
    [bodyEnd, 0],
    [w, h / 2],
    [bodyEnd, h],
  ], rng, { fill: '#f2d2a0', width: lw, amp })
  const lead = 0.38
  sketchShape(ctx, [
    [w - cone * lead, h / 2 - (h / 2) * lead],
    [w, h / 2],
    [w - cone * lead, h / 2 + (h / 2) * lead],
  ], rng, { fill: color === PENCIL_COLORS[0] ? '#37474f' : color, width: lw * 0.8, amp: amp * 0.5 })
}

function drawPen(ctx: CanvasRenderingContext2D, w: number, h: number, color: string, rng: Rng) {
  const lw = Math.max(1.6, h * 0.07)
  const amp = Math.min(1, h * 0.04)
  const cap = w * 0.24
  const tip = Math.min(h * 1.4, w * 0.12)
  const bodyEnd = w - tip

  sketchShape(ctx, rectPoints(cap - 4, h * 0.08, bodyEnd - cap + 4, h * 0.84), rng, {
    fill: 'rgba(220, 236, 248, 0.95)',
    width: lw,
    amp,
  })
  sketchLine(ctx, [
    [cap, h * 0.5],
    [bodyEnd - tip * 0.2, h * 0.5],
  ], rng, color, Math.max(1.5, h * 0.12), amp * 0.4)
  sketchLine(ctx, [
    [cap + 6, h * 0.25],
    [bodyEnd - 8, h * 0.25],
  ], rng, '#ffffff', Math.max(1, h * 0.08), amp * 0.4)
  sketchShape(ctx, [
    [bodyEnd, h * 0.1],
    [w - tip * 0.25, h * 0.4],
    [w - tip * 0.25, h * 0.6],
    [bodyEnd, h * 0.9],
  ], rng, { fill: '#eceff1', width: lw, amp })
  sketchShape(ctx, rectPoints(w - tip * 0.27, h * 0.42, tip * 0.27, h * 0.16), rng, { fill: '#9e9e9e', width: lw * 0.7, amp: 0.3 })
  sketchShape(ctx, [
    [h * 0.2, 0],
    [cap, 0],
    [cap, h],
    [h * 0.2, h],
    [0, h * 0.8],
    [0, h * 0.2],
  ], rng, { fill: color, width: lw, amp })
  sketchShape(ctx, rectPoints(h * 0.4, -h * 0.18, cap * 1.1, h * 0.26), rng, { fill: shade(color, -0.25), width: lw * 0.8, amp })
}

export function drawSeyesPage(width: number, height: number, opts: { margin?: number; holes?: boolean } = {}) {
  const { margin = 120, holes = true } = opts
  const canvas = makeCanvas(width, height)
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = PAPER
  ctx.fillRect(0, 0, width, height)

  for (let y = 8; y < height; y += 8) {
    const major = y % 32 === 0
    ctx.fillStyle = major ? 'rgba(110, 140, 210, 0.55)' : 'rgba(150, 175, 225, 0.35)'
    ctx.fillRect(0, y, width, major ? 1.5 : 1)
  }
  for (let x = margin + 32; x < width; x += 32) {
    ctx.fillStyle = 'rgba(110, 140, 210, 0.35)'
    ctx.fillRect(x, 0, 1, height)
  }
  ctx.fillStyle = 'rgba(229, 80, 80, 0.75)'
  ctx.fillRect(margin, 0, 2, height)

  if (holes) {
    for (let y = 60; y < height; y += 110) {
      ctx.fillStyle = '#d9d3c3'
      ctx.beginPath()
      ctx.arc(margin / 2.6, y, 11, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = 'rgba(0, 0, 0, 0.12)'
      ctx.beginPath()
      ctx.arc(margin / 2.6 + 1.5, y + 1.5, 9, 0, Math.PI * 2)
      ctx.fill()
    }
  }

  const rng = createRng(42)
  ctx.globalAlpha = 0.45
  drawDoodleSun(ctx, rng, width - 90, height - 80)
  drawDoodleStar(ctx, rng, margin + 70, height - 60)
  drawDoodleHeart(ctx, rng, width - 200, height - 45)
  ctx.globalAlpha = 1

  const vignette = ctx.createRadialGradient(width / 2, height / 2, height * 0.3, width / 2, height / 2, width * 0.75)
  vignette.addColorStop(0, 'rgba(0,0,0,0)')
  vignette.addColorStop(1, 'rgba(120, 100, 60, 0.12)')
  ctx.fillStyle = vignette
  ctx.fillRect(0, 0, width, height)
  return canvas
}

function drawDoodleSun(ctx: CanvasRenderingContext2D, rng: Rng, x: number, y: number) {
  sketchShape(ctx, ellipsePoints(x, y, 18, 18, 12), rng, { stroke: '#666', width: 2 })
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2
    sketchLine(ctx, [
      [x + Math.cos(a) * 25, y + Math.sin(a) * 25],
      [x + Math.cos(a) * 36, y + Math.sin(a) * 36],
    ], rng, '#666', 2)
  }
}

function drawDoodleStar(ctx: CanvasRenderingContext2D, rng: Rng, x: number, y: number) {
  const pts: Point[] = Array.from({ length: 10 }, (_, i) => {
    const a = -Math.PI / 2 + (i / 10) * Math.PI * 2
    const r = i % 2 ? 9 : 22
    return [x + Math.cos(a) * r, y + Math.sin(a) * r]
  })
  sketchShape(ctx, pts, rng, { stroke: '#666', width: 2 })
}

function drawDoodleHeart(ctx: CanvasRenderingContext2D, rng: Rng, x: number, y: number) {
  const pts: Point[] = Array.from({ length: 20 }, (_, i) => {
    const t = (i / 20) * Math.PI * 2
    return [x + 16 * Math.sin(t) ** 3 * 1.1, y - (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) * 1.1]
  })
  sketchShape(ctx, pts, rng, { stroke: '#666', width: 2 })
}
