import { useEffect, useRef } from 'react'
import type { BotLevel } from '../../../../../shared/rules'
import { Backdrop } from './Backdrop'
import { loadFrames } from './handArt'
import {
  NO_FX,
  fitCanvas,
  ledOn,
  blendPose,
  drawFx,
  drawHand,
  drawSpeedLines,
  idlePose,
  layoutFor,
  paintBackdrop,
  revealFx,
  revealPose,
  type Pose,
  type Reveal,
  type Side,
} from './stage'

interface Props {
  reveal: Reveal | null
  bots: Record<Side, BotLevel | null>
}

const BACK_TO_IDLE_MS = 500
const SIDES: Side[] = ['me', 'opponent']

export function RpsStage({ reveal, bots }: Props) {
  const ref = useRef<HTMLCanvasElement>(null)
  const bgRef = useRef<HTMLDivElement>(null)
  const revealRef = useRef(reveal)
  const botsRef = useRef(bots)
  botsRef.current = bots
  const startRef = useRef(0)

  useEffect(() => {
    revealRef.current = reveal
    startRef.current = performance.now()
  }, [reveal])

  useEffect(() => {
    const canvas = ref.current!
    const ctx = canvas.getContext('2d')!
    for (const level of Object.values(botsRef.current)) loadFrames(level ?? 'humain')
    const last: Record<Side, Pose> = { me: idlePose(0, 'me'), opponent: idlePose(0, 'opponent') }
    let from = { ...last }
    let wasRevealing = false
    let raf = 0

    let size = fitCanvas(canvas)
    const resize = () => {
      size = fitCanvas(canvas)
    }
    const observer = new ResizeObserver(resize)
    observer.observe(canvas)
    resize()

    const frame = (now: number) => {
      const current = revealRef.current
      const t = now - startRef.current
      if (!!current !== wasRevealing) {
        from = { ...last }
        wasRevealing = !!current
      }
      const layout = layoutFor(size.w, size.h)
      const fx = current ? revealFx(t) : NO_FX

      for (const side of SIDES) {
        if (current) {
          const choice = side === 'me' ? current.mine : current.theirs
          const role =
            current.outcome === 'draw'
              ? 'draw'
              : (current.outcome === 'win') === (side === 'me')
                ? 'winner'
                : 'loser'
          last[side] = revealPose(t, choice, role)
        } else {
          last[side] = blendPose(from[side], idlePose(now, side), t / BACK_TO_IDLE_MS)
        }
      }

      ctx.setTransform(size.scale, 0, 0, size.scale, 0, 0)
      ctx.imageSmoothingEnabled = true
      ctx.imageSmoothingQuality = 'high'
      ctx.translate(fx.shakeX, fx.shakeY)
      drawSpeedLines(ctx, layout, fx)
      paintBackdrop(bgRef.current, fx, current?.outcome ?? null)
      const order = current?.outcome === 'win' ? (['opponent', 'me'] as const) : SIDES
      for (const side of order) {
        const level = botsRef.current[side]
        const name = last[side].frame
        const img = loadFrames(level ?? 'humain')[name]
        drawHand(ctx, img, layout, side, last[side], level ? { level, on: ledOn(now) } : null)
      }
      drawFx(ctx, layout, fx)

      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => {
      cancelAnimationFrame(raf)
      observer.disconnect()
    }
  }, [])

  return (
    <>
      <Backdrop ref={bgRef} />
      <canvas ref={ref} className="rps-canvas" aria-hidden />
    </>
  )
}
