import { useEffect, useState } from 'react'
import logoUrl from '../assets/logo-chifoumi.png'
import './Logo.css'

type Stage = 'intro' | 'flash' | 'fight'

const FLASH_AT_MS = 1500

const FIGHT_LETTERS = [
  { char: 'F', color: '#f28c28', rotate: -8 },
  { char: 'I', color: '#1fb5be', rotate: 5 },
  { char: 'G', color: '#ec4f8f', rotate: -4 },
  { char: 'H', color: '#8e5ad1', rotate: 6 },
  { char: 'T', color: '#58b947', rotate: -5 },
]

export function Logo() {
  const [stage, setStage] = useState<Stage>('intro')
  const [run, setRun] = useState(0)

  useEffect(() => {
    setStage('intro')
    const t1 = setTimeout(() => setStage('flash'), FLASH_AT_MS)
    const t2 = setTimeout(() => setStage('fight'), FLASH_AT_MS + 120)
    return () => {
      clearTimeout(t1)
      clearTimeout(t2)
    }
  }, [run])

  return (
    <button
      className={`logo logo-${stage}`}
      onClick={() => setRun((r) => r + 1)}
      title="Rejouer l'animation"
      aria-label="Chifoumi, version fight"
    >
      <span className="logo-shake">
        <img key={run} src={logoUrl} alt="" className="logo-img boil pop-in" draggable={false} />
        {stage !== 'intro' && <FightSticker />}
      </span>
      {stage === 'flash' || stage === 'fight' ? <span key={`f${run}`} className="logo-flash" /> : null}
    </button>
  )
}

function FightSticker() {
  const text = (props: React.SVGProps<SVGTextElement>, colored = false) => (
    <text x="160" y="96" textAnchor="middle" fontFamily="Chewy, cursive" fontSize="104" {...props}>
      {FIGHT_LETTERS.map((l) => (
        <tspan key={l.char} rotate={l.rotate} fill={colored ? l.color : undefined}>
          {l.char}
        </tspan>
      ))}
    </text>
  )
  return (
    <span className="fight-sticker">
      <svg viewBox="0 0 320 130" className="burst" aria-hidden>
        <polygon
          points="160,0 182,32 222,8 222,46 270,34 250,66 304,74 258,94 290,124 236,112 214,130 186,104 160,128 136,104 106,130 86,108 30,124 64,92 14,76 68,64 48,30 98,44 100,6 140,32"
          fill="#f7c948"
          stroke="#2b2b2b"
          strokeWidth="4"
          strokeLinejoin="round"
        />
      </svg>
      <svg viewBox="0 0 320 130" className="fight-word boil" aria-hidden>
        <defs>
          <filter id="crumple" x="-10%" y="-10%" width="120%" height="120%">
            <feTurbulence type="fractalNoise" baseFrequency="0.06" numOctaves="3" seed="4" result="noise" />
            <feDiffuseLighting in="noise" lightingColor="#fff" surfaceScale="2.2" result="light">
              <feDistantLight azimuth="235" elevation="55" />
            </feDiffuseLighting>
            <feComposite in="SourceGraphic" in2="light" operator="arithmetic" k1="1.25" k2="0" k3="0" k4="0" result="lit" />
            <feComposite in="lit" in2="SourceAlpha" operator="in" />
          </filter>
        </defs>
        {text({ stroke: '#ec4f8f', strokeWidth: 30, strokeLinejoin: 'round', fill: '#ec4f8f' })}
        {text({ stroke: '#ffffff', strokeWidth: 16, strokeLinejoin: 'round', fill: '#fff' })}
        <g filter="url(#crumple)">{text({ stroke: '#2b2b2b', strokeWidth: 1.5, paintOrder: 'stroke' }, true)}</g>
      </svg>
    </span>
  )
}
