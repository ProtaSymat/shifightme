import { useEffect, useRef } from 'react'
import { HAND_H, HAND_W, SLEEVES, renderHand, type HandPose } from '../art/hands'

interface Props {
  pose: HandPose
  sleeve: keyof typeof SLEEVES
  scale?: number
  dy?: number
  mirrored?: boolean
  className?: string
}

export function PixelHand({ pose, sleeve, scale = 5, dy = 0, mirrored = false, className }: Props) {
  const ref = useRef<HTMLCanvasElement>(null)
  const key = JSON.stringify(pose)

  useEffect(() => {
    const ctx = ref.current!.getContext('2d')!
    ctx.clearRect(0, 0, HAND_W, HAND_H + PAD)
    ctx.drawImage(renderHand(pose, SLEEVES[sleeve]), 0, PAD + dy)
  }, [key, sleeve, dy])

  return (
    <canvas
      ref={ref}
      width={HAND_W}
      height={HAND_H + PAD}
      className={className}
      style={{
        width: HAND_W * scale,
        height: (HAND_H + PAD) * scale,
        imageRendering: 'pixelated',
        transform: mirrored ? 'scaleX(-1)' : undefined,
      }}
    />
  )
}

const PAD = 8
