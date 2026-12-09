import { useEffect, useMemo, useRef } from 'react'
import { FIGHTER_STATS } from '../../../shared/fighters'
import type { Element } from '../../../shared/rules'
import { BOIL_FRAMES, BOIL_INTERVAL_MS, FIGHTER_MARGIN, drawFighter } from '../art/doodles'

interface Props {
  element: Element
  height: number
  mirrored?: boolean
}

export function Doodle({ element, height, mirrored = false }: Props) {
  const ref = useRef<HTMLCanvasElement>(null)
  const { width: w, height: h } = FIGHTER_STATS[element]
  const frames = useMemo(
    () => Array.from({ length: BOIL_FRAMES }, (_, i) => drawFighter(element, w, h, i, 3)),
    [element, w, h],
  )
  const ratio = (w + FIGHTER_MARGIN * 2) / (h + FIGHTER_MARGIN * 2)

  useEffect(() => {
    let frame = 0
    const draw = () => {
      const canvas = ref.current
      if (!canvas) return
      const ctx = canvas.getContext('2d')!
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      ctx.drawImage(frames[frame], 0, 0)
      frame = (frame + 1) % frames.length
    }
    draw()
    const id = setInterval(draw, BOIL_INTERVAL_MS)
    return () => clearInterval(id)
  }, [frames])

  return (
    <canvas
      ref={ref}
      width={frames[0].width}
      height={frames[0].height}
      style={{ height, width: height * ratio, transform: mirrored ? 'scaleX(-1)' : undefined }}
    />
  )
}
