import { useState } from 'react'
import logoUrl from '../assets/logo-chifoumi.webp'
import './Logo.css'

/**
 * Papier-mâché logo. Once it has landed, the FIGHT sticker slams onto it,
 * then both float together as one piece. Click to replay.
 */
export function Logo() {
  const [take, setTake] = useState(0)
  return (
    <h1 className="logo" onClick={() => setTake((n) => n + 1)}>
      <span key={take} className="logo-piece">
        <img src={logoUrl} alt="Chifoumi Fight" className="logo-img" draggable={false} fetchPriority="high" />
        <span className="logo-tape" aria-hidden />
        <span className="logo-sticker" aria-hidden>
          FIGHT
        </span>
        <svg className="logo-burst" viewBox="0 0 200 100" aria-hidden>
          <path d="M14 30 L34 40 M8 58 L30 56 M18 82 L36 70 M186 28 L166 38 M192 56 L170 55 M182 80 L164 68" />
        </svg>
      </span>
    </h1>
  )
}
