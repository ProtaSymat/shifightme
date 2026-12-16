import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import './Fit.css'

export function Fit({ children, className = '', axis = 'both' }: { children: ReactNode; className?: string; axis?: 'both' | 'width' }) {
  const outer = useRef<HTMLDivElement>(null)
  const inner = useRef<HTMLDivElement>(null)
  const [fit, setFit] = useState({ scale: 1, height: 0 })

  useLayoutEffect(() => {
    const o = outer.current!
    const i = inner.current!
    const update = () => {
      const w = o.clientWidth / Math.max(1, i.scrollWidth)
      const h = axis === 'both' ? o.clientHeight / Math.max(1, i.scrollHeight) : 1
      const scale = Math.max(0.3, Math.min(1, w, h) - 0.001)
      const height = axis === 'width' ? Math.ceil(i.offsetHeight * scale) : 0
      setFit((f) => (Math.abs(f.scale - scale) < 0.004 && Math.abs(f.height - height) < 1 ? f : { scale, height }))
    }
    const ro = new ResizeObserver(update)
    ro.observe(o)
    ro.observe(i)
    for (const child of i.children) ro.observe(child)
    update()
    return () => ro.disconnect()
  }, [axis])

  return (
    <div ref={outer} className={`fit fit-${axis} ${className}`} style={axis === 'width' && fit.height ? { height: fit.height } : undefined}>
      <div
        ref={inner}
        className="fit-inner"
        style={axis === 'width' ? { transform: `translateX(-50%) scale(${fit.scale})` } : fit.scale < 1 ? { transform: `scale(${fit.scale})` } : undefined}
      >
        {children}
      </div>
    </div>
  )
}
