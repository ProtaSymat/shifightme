import type { ReactNode } from 'react'

const FRIEZE_COLORS = ['--c-orange', '--c-teal', '--c-yellow', '--c-pink', '--c-purple', '--c-green', '--c-blue']

export function Classroom({ children }: { children: ReactNode }) {
  return (
    <div className="classroom">
      <div className="frieze" aria-hidden>
        {'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map((letter, i) => (
          <span key={letter} style={{ background: `var(${FRIEZE_COLORS[i % FRIEZE_COLORS.length]})` }}>
            {letter}
          </span>
        ))}
      </div>
      {children}
    </div>
  )
}

export function Chalkboard({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div className={className}>
      <div className="chalkboard">{children}</div>
      <div className="chalk-ledge" />
    </div>
  )
}

export function SchoolDesk({ label, children, empty = false }: { label: string; children?: ReactNode; empty?: boolean }) {
  return (
    <div style={{ position: 'relative', width: 240, textAlign: 'center' }}>
      <svg viewBox="0 0 240 150" width="240" height="150" className="boil" aria-hidden>
        <path d="M70 40 h100 v34 h-100z" fill="#4f7ac7" stroke="#2b2b2b" strokeWidth="3" opacity={empty ? 0.55 : 1} />
        <path d="M18 70 L222 70 L206 98 L34 98 Z" fill="#c88f55" stroke="#2b2b2b" strokeWidth="3" strokeLinejoin="round" />
        <path d="M34 98 h172 v12 h-172z" fill="#a86d3c" stroke="#2b2b2b" strokeWidth="3" />
        <path d="M44 110 v36 M196 110 v36" stroke="#5c5c5c" strokeWidth="6" strokeLinecap="round" />
        {!empty && <path d="M70 80 h70 l12 5 -12 5 h-70z" fill="#f7c948" stroke="#2b2b2b" strokeWidth="2" />}
      </svg>
      <div
        className="label-card"
        style={{ position: 'absolute', top: 6, left: '50%', translate: '-50% 0', padding: '4px 14px', fontSize: '1.1rem', whiteSpace: 'nowrap' }}
      >
        {label}
      </div>
      {children}
    </div>
  )
}
