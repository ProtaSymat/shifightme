import type { Ref } from 'react'

export function Backdrop({ ref }: { ref?: Ref<HTMLDivElement> }) {
  return (
    <div ref={ref} className="rps-bg" aria-hidden>
      <span className="rps-half rps-half-me" />
      <span className="rps-half rps-half-opponent" />
    </div>
  )
}
