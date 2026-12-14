import { useEffect, useRef } from 'react'
import { loadFrames } from './handArt'
import {
  NO_FX,
  PIXEL_H,
  blendPose,
  drawBackground,
  drawFx,
  drawHand,
  idlePose,
  layoutFor,
  revealFx,
  revealPose,
  type Pose,
  type Reveal,
  type Side,
} from './stage'

interface Props {
  reveal: Reveal | null
}

const BACK_TO_IDLE_MS = 500
const SIDES: Side[] = ['me', 'opponent']

export function RpsStage({ reveal }: Props) {
  const ref = useRef<HTMLCanvasElement>(null)
  const revealRef = useRef(reveal)
  const startRef = useRef(0)

  useEffect(() => {
    revealRef.current = reveal
    startRef.current = performance.now()
  }, [reveal])

  useEffect(() => {
    const canvas = ref.current!
    const ctx = canvas.getContext('2d')!
    const frames = loadFrames()
    const last: Record<Side, Pose> = { me: idlePose(0, 'me'), opponent: idlePose(0, 'opponent') }
    let from = { ...last }
    let wasRevealing = false
    let raf = 0

    const resize = () => {
      const rect = canvas.getBoundingClientRect()
      const h = PIXEL_H
      const w = Math.max(1, Math.round((h * rect.width) / Math.max(1, rect.height)))
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w
        canvas.height = h
      }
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
      const layout = layoutFor(canvas.width, canvas.height)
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

      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.imageSmoothingEnabled = true
      ctx.imageSmoothingQuality = 'high'
      ctx.translate(fx.shakeX, fx.shakeY)
      drawBackground(ctx, layout, fx, current?.outcome ?? null)
      const order = current?.outcome === 'win' ? (['opponent', 'me'] as const) : SIDES
      for (const side of order) drawHand(ctx, frames[last[side].frame], layout, side, last[side])
      drawFx(ctx, layout, fx)

      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => {
      cancelAnimationFrame(raf)
      observer.disconnect()
    }
  }, [])

  return <canvas ref={ref} className="rps-canvas" aria-hidden />
}
