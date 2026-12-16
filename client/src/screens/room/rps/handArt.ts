import type { Element } from '../../../../../shared/rules'
import ciseaux1Url from '../../../assets/hands/ciseaux-1.png'
import ciseauxUrl from '../../../assets/hands/ciseaux.png'
import feuille1Url from '../../../assets/hands/feuille-1.png'
import feuilleUrl from '../../../assets/hands/feuille.png'
import fistMidUrl from '../../../assets/hands/fist-mid.png'
import fistUpUrl from '../../../assets/hands/fist-up.png'
import fistUrl from '../../../assets/hands/fist.png'
import pierreUrl from '../../../assets/hands/pierre.png'

export const FRAME_URLS = {
  fist: fistUrl,
  fistUp: fistUpUrl,
  fistMid: fistMidUrl,
  pierre: pierreUrl,
  'feuille-1': feuille1Url,
  feuille: feuilleUrl,
  'ciseaux-1': ciseaux1Url,
  ciseaux: ciseauxUrl,
} as const

export type FrameName = keyof typeof FRAME_URLS

export const ANCHOR = { x: 570, y: 252 }
export const FIST_H = 212
export const FIST_REACH = 104
export const ARM_ANGLE = (150 * Math.PI) / 180
export const ELBOW = 400

export const REVEAL_FRAMES: Record<Element, [FrameName, FrameName]> = {
  pierre: ['fistMid', 'pierre'],
  feuille: ['feuille-1', 'feuille'],
  ciseaux: ['ciseaux-1', 'ciseaux'],
}

let cache: Record<FrameName, HTMLImageElement> | null = null

export function loadFrames() {
  if (!cache) {
    cache = Object.fromEntries(
      Object.entries(FRAME_URLS).map(([name, url]) => {
        const img = new Image()
        img.src = url
        return [name, img]
      }),
    ) as Record<FrameName, HTMLImageElement>
  }
  return cache
}

const CUFF = { x: 370, y: 333, tilt: -0.52, length: 92, reach: 120, radius: 80, bow: 9 }
const LED_OFFSET = { along: 0, across: -14 }

export const LED_SPOT = {
  x: CUFF.x + Math.cos(CUFF.tilt) * LED_OFFSET.along - Math.sin(CUFF.tilt) * LED_OFFSET.across,
  y: CUFF.y + Math.sin(CUFF.tilt) * LED_OFFSET.along + Math.cos(CUFF.tilt) * LED_OFFSET.across,
}

const robotCache = new Map<FrameName, HTMLCanvasElement>()

export function robotFrame(name: FrameName): HTMLCanvasElement | null {
  const cached = robotCache.get(name)
  if (cached) return cached
  const img = loadFrames()[name]
  if (!img.complete || !img.naturalWidth) return null

  const canvas = document.createElement('canvas')
  canvas.width = img.naturalWidth
  canvas.height = img.naturalHeight
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(img, 0, 0)
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height)
  const d = pixels.data
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] === 0) continue
    const lum = (d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11 - 128) * 1.15 + 128
    d[i] = lum * 0.84 + 12
    d[i + 1] = lum * 0.88 + 16
    d[i + 2] = lum * 0.95 + 28
  }
  ctx.putImageData(pixels, 0, 0)

  ctx.globalCompositeOperation = 'source-atop'
  drawCuff(ctx)
  robotCache.set(name, canvas)
  return canvas
}

function noise(i: number) {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453
  return x - Math.floor(x)
}

function cuffPath(ctx: CanvasRenderingContext2D, inset = 0) {
  const { length, reach, bow } = CUFF
  const left = -length / 2 + inset
  const right = length / 2 - inset
  ctx.beginPath()
  ctx.moveTo(left, -reach)
  ctx.quadraticCurveTo(left + bow * 2, 0, left, reach)
  ctx.lineTo(right, reach)
  ctx.quadraticCurveTo(right + bow * 2, 0, right, -reach)
  ctx.closePath()
}

function rim(ctx: CanvasRenderingContext2D, x: number) {
  const { reach, bow } = CUFF
  const stroke = (dx: number, color: string, width: number) => {
    ctx.beginPath()
    ctx.moveTo(x + dx, -reach)
    ctx.quadraticCurveTo(x + dx + bow * 2, 0, x + dx, reach)
    ctx.strokeStyle = color
    ctx.lineWidth = width
    ctx.stroke()
  }
  stroke(-2.5, 'rgba(10,14,20,0.75)', 3)
  stroke(0.5, 'rgba(255,255,255,0.55)', 2)
  stroke(3, 'rgba(20,26,34,0.35)', 2)
}

function cylinder(ctx: CanvasRenderingContext2D, x0: number, x1: number, light: number) {
  const r = CUFF.radius
  const g = ctx.createLinearGradient(0, -r, 0, r)
  g.addColorStop(0, `rgb(${34 * light},${38 * light},${44 * light})`)
  g.addColorStop(0.1, '#6e7782')
  g.addColorStop(0.24, '#d9dfe5')
  g.addColorStop(0.3, '#f7f9fb')
  g.addColorStop(0.38, '#b9c1ca')
  g.addColorStop(0.6, '#88919c')
  g.addColorStop(0.8, '#5b636d')
  g.addColorStop(0.93, '#363c44')
  g.addColorStop(1, '#1d2127')
  ctx.fillStyle = g
  ctx.fillRect(x0, -CUFF.reach, x1 - x0, CUFF.reach * 2)
}

function screw(ctx: CanvasRenderingContext2D, x: number, y: number, turn: number) {
  ctx.save()
  ctx.translate(x, y)
  ctx.fillStyle = 'rgba(8,10,14,0.55)'
  ctx.beginPath()
  ctx.arc(0.8, 1.2, 5.6, 0, Math.PI * 2)
  ctx.fill()
  const head = ctx.createRadialGradient(-1.6, -1.8, 0.4, 0, 0, 5)
  head.addColorStop(0, '#ffffff')
  head.addColorStop(0.35, '#c3cad2')
  head.addColorStop(1, '#4a525c')
  ctx.fillStyle = head
  ctx.beginPath()
  ctx.arc(0, 0, 4.8, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = 'rgba(20,24,30,0.8)'
  ctx.lineWidth = 0.8
  ctx.stroke()
  ctx.rotate(turn)
  ctx.strokeStyle = '#2a3038'
  ctx.lineWidth = 1.4
  ctx.beginPath()
  ctx.moveTo(-3, 0)
  ctx.lineTo(3, 0)
  ctx.moveTo(0, -3)
  ctx.lineTo(0, 3)
  ctx.stroke()
  ctx.restore()
}

function drawCuff(ctx: CanvasRenderingContext2D) {
  const { length, reach } = CUFF
  ctx.save()
  ctx.translate(CUFF.x, CUFF.y)
  ctx.rotate(CUFF.tilt)

  ctx.save()
  ctx.filter = 'blur(7px)'
  ctx.fillStyle = 'rgba(6,8,14,0.7)'
  ctx.translate(6, 4)
  cuffPath(ctx, -5)
  ctx.fill()
  ctx.restore()

  ctx.save()
  cuffPath(ctx)
  ctx.clip()
  cylinder(ctx, -length, length, 1)

  for (let i = 0; i < 240; i++) {
    const x = -length / 2 - 4 + noise(i) * (length + 20)
    const y = -reach + noise(i + 500) * reach * 2
    const len = 20 + noise(i + 900) * 70
    ctx.strokeStyle = noise(i + 77) > 0.5 ? `rgba(255,255,255,${0.05 + noise(i + 3) * 0.08})` : `rgba(0,0,0,${0.05 + noise(i + 5) * 0.08})`
    ctx.lineWidth = 0.5 + noise(i + 13) * 0.7
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(x + 2, y + len)
    ctx.stroke()
  }

  rim(ctx, -length / 2 + 7)
  rim(ctx, length / 2 - 7)

  const sheen = ctx.createLinearGradient(-length / 2, 0, length / 2, 0)
  sheen.addColorStop(0, 'rgba(0,0,0,0.28)')
  sheen.addColorStop(0.18, 'rgba(0,0,0,0)')
  sheen.addColorStop(0.82, 'rgba(0,0,0,0)')
  sheen.addColorStop(1, 'rgba(0,0,0,0.32)')
  ctx.fillStyle = sheen
  ctx.fillRect(-length, -reach, length * 2, reach * 2)

  screw(ctx, -length / 2 + 18, -46, 0.4)
  screw(ctx, length / 2 - 18 + 3, -46, 1.1)
  screw(ctx, -length / 2 + 18 + 4, 36, 0.8)
  screw(ctx, length / 2 - 18 + 7, 36, 0.2)
  ctx.restore()

  cuffPath(ctx)
  ctx.strokeStyle = 'rgba(8,10,14,0.6)'
  ctx.lineWidth = 1.5
  ctx.stroke()
  ctx.restore()
}
