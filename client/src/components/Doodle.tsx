import { useEffect, useMemo, useRef } from 'react'
import { FIGHTER_STATS } from '../../../shared/fighters'
import type { Element } from '../../../shared/rules'
import { FIGHTER_MARGIN, drawFighter } from '../art/doodles'

interface Props {
  element: Element
  height: number
  mirrored?: boolean
}

export function Doodle({ element, height, mirrored = false }: Props) {
  const ref = useRef<HTMLCanvasElement>(null)
  const { width: w, height: h } = FIGHTER_STATS[element]
  const image = useMemo(() => drawFighter(element, w, h, 3), [element, w, h])
  const ratio = (w + FIGHTER_MARGIN * 2) / (h + FIGHTER_MARGIN * 2)

  useEffect(() => {
    const ctx = ref.current?.getContext('2d')
    if (!ctx) return
    ctx.clearRect(0, 0, image.width, image.height)
    ctx.drawImage(image, 0, 0)
  }, [image])

  return (
    <canvas
      ref={ref}
      width={image.width}
      height={image.height}
      style={{ height, width: height * ratio, transform: mirrored ? 'scaleX(-1)' : undefined }}
    />
  )
}
