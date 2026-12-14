import { useEffect, useRef } from 'react'
import { REVEAL_DURATION_MS, type Element } from '../../../../../shared/rules'
import { loadFrames, REVEAL_FRAMES } from './handArt'
import {
  NO_FX,
  PIXEL_H,
  blendPose,
  drawBackground,
  drawBurst,
  drawFx,
  drawHand,
  layoutFor,
  revealPose,
  type Pose,
  type Side,
} from './stage'

export function introSpot(w: number, h: number) {
  return w / h < 1 ? { x: 0.25, y: 0.3 } : { x: 0.19, y: 0.4 }
}

export const MORPH_AT = 300
export const MORPH_MS = 450
export const BURST_AT = MORPH_AT + MORPH_MS - 80
const BURST_MS = 650

interface Props {
  mine: Element
  theirs: Element
  iWon: boolean
}

export function IntroStage({ mine, theirs, iWon }: Props) {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = ref.current!
    const ctx = canvas.getContext('2d')!
    const frames = loadFrames()
    const start = performance.now()
    let raf = 0

    const resize = () => {
      const rect = canvas.getBoundingClientRect()
      canvas.height = PIXEL_H
      canvas.width = Math.max(1, Math.round((PIXEL_H * rect.width) / Math.max(1, rect.height)))
    }
    const observer = new ResizeObserver(resize)
    observer.observe(canvas)
    resize()

    const sides: { side: Side; choice: Element; role: 'winner' | 'loser' }[] = [
      { side: 'me', choice: mine, role: iWon ? 'winner' : 'loser' },
      { side: 'opponent', choice: theirs, role: iWon ? 'loser' : 'winner' },
    ]

    const frame = (now: number) => {
      const t = now - start
      const w = canvas.width
      const h = canvas.height
      const layout = layoutFor(w, h)
      const spot = introSpot(w, h)
      const morph = (t - MORPH_AT) / MORPH_MS
      const fade = Math.min(1, Math.max(0, (t - MORPH_AT) / 400))

      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.imageSmoothingEnabled = true
      ctx.imageSmoothingQuality = 'high'
      drawBackground(ctx, layout, { ...NO_FX, verdict: 1 - fade }, iWon ? 'win' : 'lose')

      const order = iWon ? sides.slice().reverse() : sides
      for (const { side, choice, role } of order) {
        const from = revealPose(REVEAL_DURATION_MS, choice, role)
        const to: Pose = {
          ...from,
          frame: REVEAL_FRAMES[choice][1],
          angle: 0,
          dx: (spot.x * w - layout.ax) / w,
          dy: (spot.y * h - layout.ay) / h,
          scale: 0.3,
          alpha: 0,
          dim: 0,
          glow: 1,
          squash: 0,
        }
        drawHand(ctx, frames[from.frame], layout, side, blendPose(from, to, morph))
      }

      ctx.fillStyle = `rgba(10,5,30,${0.35 * fade})`
      ctx.fillRect(0, 0, w, h)
      for (const [x, color] of [
        [spot.x * w, '#ffd23f'],
        [(1 - spot.x) * w, '#ffd23f'],
      ] as const) {
        drawBurst(ctx, x, spot.y * h, h * 0.16, (t - BURST_AT) / BURST_MS, color)
      }
      drawFx(ctx, layout, NO_FX)

      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => {
      cancelAnimationFrame(raf)
      observer.disconnect()
    }
  }, [mine, theirs, iWon])

  return <canvas ref={ref} className="rps-canvas" aria-hidden />
}
