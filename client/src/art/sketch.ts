import { between, type Rng } from './rng'

export type Point = [number, number]

export const INK = '#2b2b2b'

export function makeCanvas(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = Math.ceil(width)
  canvas.height = Math.ceil(height)
  return canvas
}

export function wobble(points: Point[], rng: Rng, amp: number, closed = true, step = 14): Point[] {
  const out: Point[] = []
  const count = closed ? points.length : points.length - 1
  for (let i = 0; i < count; i++) {
    const [x1, y1] = points[i]
    const [x2, y2] = points[(i + 1) % points.length]
    const n = Math.max(1, Math.round(Math.hypot(x2 - x1, y2 - y1) / step))
    for (let k = 0; k < n; k++) {
      const t = k / n
      out.push([x1 + (x2 - x1) * t + between(rng, -amp, amp), y1 + (y2 - y1) * t + between(rng, -amp, amp)])
    }
  }
  if (!closed) {
    const [x, y] = points[points.length - 1]
    out.push([x + between(rng, -amp, amp), y + between(rng, -amp, amp)])
  }
  return out
}

export function tracePath(ctx: CanvasRenderingContext2D, pts: Point[], closed = true) {
  ctx.beginPath()
  if (pts.length < 2) return
  const mid = (a: Point, b: Point): Point => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
  if (closed) {
    const start = mid(pts[pts.length - 1], pts[0])
    ctx.moveTo(start[0], start[1])
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i]
      const m = mid(p, pts[(i + 1) % pts.length])
      ctx.quadraticCurveTo(p[0], p[1], m[0], m[1])
    }
    ctx.closePath()
  } else {
    ctx.moveTo(pts[0][0], pts[0][1])
    for (let i = 1; i < pts.length - 1; i++) {
      const m = mid(pts[i], pts[i + 1])
      ctx.quadraticCurveTo(pts[i][0], pts[i][1], m[0], m[1])
    }
    const last = pts[pts.length - 1]
    ctx.lineTo(last[0], last[1])
  }
}

export function rectPoints(x: number, y: number, w: number, h: number): Point[] {
  return [
    [x, y],
    [x + w, y],
    [x + w, y + h],
    [x, y + h],
  ]
}

export function ellipsePoints(cx: number, cy: number, rx: number, ry: number, n = 16): Point[] {
  return Array.from({ length: n }, (_, i): Point => {
    const a = (i / n) * Math.PI * 2
    return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]
  })
}

interface ShapeStyle {
  fill?: string | CanvasGradient
  stroke?: string
  width?: number
  amp?: number
  closed?: boolean
}

export function sketchShape(ctx: CanvasRenderingContext2D, points: Point[], rng: Rng, style: ShapeStyle) {
  const { fill, stroke = INK, width = 3, amp = 1.2, closed = true } = style
  const pts = wobble(points, rng, amp, closed)
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  if (fill) {
    tracePath(ctx, pts, closed)
    ctx.fillStyle = fill
    ctx.fill()
  }
  if (stroke && width > 0) {
    tracePath(ctx, pts, closed)
    ctx.strokeStyle = stroke
    ctx.lineWidth = width
    ctx.stroke()
    tracePath(ctx, wobble(points, rng, amp * 1.4, closed), closed)
    ctx.globalAlpha = 0.35
    ctx.lineWidth = Math.max(1, width * 0.5)
    ctx.stroke()
    ctx.globalAlpha = 1
  }
}

export function sketchLine(ctx: CanvasRenderingContext2D, points: Point[], rng: Rng, color = INK, width = 3, amp = 1) {
  sketchShape(ctx, points, rng, { stroke: color, width, amp, closed: false })
}

export function shade(hex: string, t: number): string {
  const n = parseInt(hex.slice(1), 16)
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) =>
    Math.round(t >= 0 ? c + (255 - c) * t : c * (1 + t)),
  )
  return `rgb(${ch[0]}, ${ch[1]}, ${ch[2]})`
}
