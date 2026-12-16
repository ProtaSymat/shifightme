import { useEffect, useRef } from 'react'
import { REVEAL_DURATION_MS, type BotLevel, type Element } from '../../../../../shared/rules'
import { Backdrop } from './Backdrop'
import { loadFrames, REVEAL_FRAMES } from './handArt'
import {
  NO_FX,
  fitCanvas,
  ledOn,
  type CanvasSize,
  blendPose,
  drawBurst,
  drawFx,
  drawHand,
  drawSpeedLines,
  layoutFor,
  paintBackdrop,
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
  bots: Record<Side, BotLevel | null>
}

export function IntroStage({ mine, theirs, iWon, bots }: Props) {
  const ref = useRef<HTMLCanvasElement>(null)
  const bgRef = useRef<HTMLDivElement>(null)
  const botsRef = useRef(bots)
  botsRef.current = bots

  useEffect(() => {
    const canvas = ref.current!
    const ctx = canvas.getContext('2d')!
    for (const level of Object.values(botsRef.current)) loadFrames(level ?? 'humain')
    const start = performance.now()
    let raf = 0

    let size: CanvasSize = fitCanvas(canvas)
    const resize = () => {
      size = fitCanvas(canvas)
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
      const { w, h } = size
      const layout = layoutFor(w, h)
      const spot = introSpot(w, h)
      const morph = (t - MORPH_AT) / MORPH_MS
      const fade = Math.min(1, Math.max(0, (t - MORPH_AT) / 400))

      ctx.setTransform(size.scale, 0, 0, size.scale, 0, 0)
      ctx.imageSmoothingEnabled = true
      ctx.imageSmoothingQuality = 'high'
      drawSpeedLines(ctx, layout, NO_FX)
      paintBackdrop(bgRef.current, { ...NO_FX, verdict: 1 - fade }, iWon ? 'win' : 'lose')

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
        const pose = blendPose(from, to, morph)
        const level = botsRef.current[side]
        drawHand(
          ctx,
          loadFrames(level ?? 'humain')[pose.frame],
          layout,
          side,
          pose,
          level ? { level, on: ledOn(now) } : null,
        )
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

  return (
    <>
      <Backdrop ref={bgRef} />
      <canvas ref={ref} className="rps-canvas" aria-hidden />
    </>
  )
}
