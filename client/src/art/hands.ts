import type { Element } from '../../../shared/rules'

export const HAND_W = 36
export const HAND_H = 44

export interface HandPose {
  fingers: [number, number, number, number]
  tilts: [number, number, number, number]
  thumb: number
}

export const POSES: Record<Element, HandPose> = {
  pierre: { fingers: [0, 0, 0, 0], tilts: [0, 0, 0, 0], thumb: 0 },
  feuille: { fingers: [1, 1, 1, 1], tilts: [-6, -2, 3, 9], thumb: 1 },
  ciseaux: { fingers: [1, 1, 0, 0], tilts: [-15, 13, 0, 0], thumb: 0 },
}

export function lerpPose(a: HandPose, b: HandPose, t: number): HandPose {
  const l = (x: number, y: number) => x + (y - x) * t
  return {
    fingers: a.fingers.map((v, i) => l(v, b.fingers[i])) as HandPose['fingers'],
    tilts: a.tilts.map((v, i) => l(v, b.tilts[i])) as HandPose['tilts'],
    thumb: l(a.thumb, b.thumb),
  }
}

export interface Sleeve {
  color: string
  cuff: string
}

export const SLEEVES: Record<'me' | 'opponent', Sleeve> = {
  me: { color: '#3b82f6', cuff: '#93c5fd' },
  opponent: { color: '#ef4444', cuff: '#fca5a5' },
}

const SKIN = hex('#f6c79c')
const SKIN_LIGHT = hex('#ffe2c6')
const SKIN_SHADE = hex('#dc9a68')
const OUTLINE = hex('#4a2516')
const DETAIL = hex('#b0653a')

const PALM = { x: 9, y: 22, w: 18, h: 16 }
const SLEEVE_Y = 36
const FINGER_X = [11, 15, 19, 23]
const FINGER_LEN = [11, 13, 11, 8]
const CURLED_LEN = 2

export function renderHand(pose: HandPose, sleeve: Sleeve): HTMLCanvasElement {
  const silhouette = drawMask((ctx) => {
    ctx.beginPath()
    ctx.roundRect(PALM.x, PALM.y, PALM.w, PALM.h, 3)
    ctx.fill()
    ctx.fillRect(PALM.x - 1, SLEEVE_Y, PALM.w + 2, HAND_H - SLEEVE_Y)
    drawFingers(ctx, pose)
    drawThumb(ctx, pose)
  })
  const thumb = drawMask((ctx) => drawThumb(ctx, pose))
  const sleeveColor = hex(sleeve.color)
  const cuffColor = hex(sleeve.cuff)

  const out = document.createElement('canvas')
  out.width = HAND_W
  out.height = HAND_H
  const ctx = out.getContext('2d')!
  const img = ctx.createImageData(HAND_W, HAND_H)
  const inside = (x: number, y: number, mask = silhouette) =>
    x >= 0 && y >= 0 && x < HAND_W && y < HAND_H && mask[y * HAND_W + x] === 1
  const put = (x: number, y: number, c: number[]) => {
    const i = (y * HAND_W + x) * 4
    img.data[i] = c[0]
    img.data[i + 1] = c[1]
    img.data[i + 2] = c[2]
    img.data[i + 3] = 255
  }

  for (let y = 0; y < HAND_H; y++) {
    for (let x = 0; x < HAND_W; x++) {
      if (!inside(x, y)) {
        if (inside(x - 1, y) || inside(x + 1, y) || inside(x, y - 1) || inside(x, y + 1)) put(x, y, OUTLINE)
        continue
      }
      if (y >= SLEEVE_Y) {
        put(x, y, y < SLEEVE_Y + 2 ? cuffColor : sleeveColor)
        continue
      }
      const onThumb = inside(x, y, thumb)
      const thumbEdge =
        onThumb &&
        [
          [x - 1, y],
          [x + 1, y],
          [x, y - 1],
          [x, y + 1],
        ].some(([nx, ny]) => inside(nx, ny) && !inside(nx, ny, thumb))
      if (thumbEdge) put(x, y, DETAIL)
      else if (!inside(x - 1, y)) put(x, y, SKIN_LIGHT)
      else if (!inside(x + 1, y) || y >= SLEEVE_Y - 2) put(x, y, SKIN_SHADE)
      else put(x, y, SKIN)
    }
  }

  pose.fingers.forEach((ext, i) => {
    if (ext > 0.5 || i === 3) return
    const x = FINGER_X[i] + 3
    for (let y = PALM.y; y < PALM.y + 3; y++) if (inside(x, y)) put(x, y, DETAIL)
  })

  ctx.putImageData(img, 0, 0)
  return out
}

function drawFingers(ctx: CanvasRenderingContext2D, pose: HandPose) {
  ctx.lineCap = 'round'
  ctx.lineWidth = 3
  pose.fingers.forEach((ext, i) => {
    const len = CURLED_LEN + (FINGER_LEN[i] - CURLED_LEN) * ext
    const angle = (pose.tilts[i] * Math.PI) / 180
    const baseX = FINGER_X[i] + 1.5
    const baseY = PALM.y + 3
    const reach = len + 3
    ctx.beginPath()
    ctx.moveTo(baseX, baseY)
    ctx.lineTo(baseX + Math.sin(angle) * reach, baseY - Math.cos(angle) * reach)
    ctx.stroke()
  })
}

function drawThumb(ctx: CanvasRenderingContext2D, pose: HandPose) {
  const angle = ((-5 + (-125 + 5) * pose.thumb) * Math.PI) / 180
  const pivot = { x: 10.5, y: 31 }
  const len = 9
  ctx.lineCap = 'round'
  ctx.lineWidth = 4
  ctx.beginPath()
  ctx.moveTo(pivot.x, pivot.y)
  ctx.lineTo(pivot.x + Math.cos(angle) * len, pivot.y + Math.sin(angle) * len)
  ctx.stroke()
}

function drawMask(draw: (ctx: CanvasRenderingContext2D) => void): Uint8Array {
  const canvas = document.createElement('canvas')
  canvas.width = HAND_W
  canvas.height = HAND_H
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = ctx.strokeStyle = '#000'
  draw(ctx)
  const { data } = ctx.getImageData(0, 0, HAND_W, HAND_H)
  const mask = new Uint8Array(HAND_W * HAND_H)
  for (let i = 0; i < mask.length; i++) mask[i] = data[i * 4 + 3] >= 110 ? 1 : 0
  return mask
}

function hex(color: string): number[] {
  const n = parseInt(color.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}
