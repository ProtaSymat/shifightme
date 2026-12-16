import { useEffect, useMemo, useRef, useState } from 'react'
import { sfx } from '../../audio/sfx'
import type { ClientTournamentState } from '../../net/useRoom'
import { useTicker } from '../room/hooks'
import { Chalkboard } from '../../components/Classroom'
import { useMedia } from '../../useMedia'
import { NARROW_PORTRAIT } from '../../device'
import './podium.css'
import { t as tr } from '../../i18n'

interface Props {
  t: ClientTournamentState
  playerId: string
  isHost: boolean
  onReset: () => void
  onLeave: () => void
  onBracket: () => void
}

const AT = {
  third: 1500,
  second: 3600,
  suspense: 5400,
  first: 8400,
  done: 9600,
}
const END = AT.done + 1
const CONFETTI_COLORS = ['#ffd23f', '#ffffff', '#ec4f8f', '#1fb5be', '#58b947', '#ff9f43', '#4f7ac7']
const PLACE_KEY = ['podium.1', 'podium.2', 'podium.3'] as const

export function Podium({ t, playerId, isHost, onReset, onLeave, onBracket }: Props) {
  const places = useMemo(() => standings(t), [t])
  const key = `podium:${t.code}:${places.map((p) => p ?? '').join(',')}`
  const [start, setStart] = useState(() => (sessionStorage.getItem(key) ? performance.now() - END : performance.now()))
  useTicker(100)
  const elapsed = performance.now() - start
  const shown = {
    3: elapsed >= AT.third,
    2: elapsed >= AT.second,
    1: elapsed >= AT.first,
  }
  const suspense = elapsed >= AT.suspense && !shown[1]
  const done = elapsed >= AT.done
  const played = useRef(new Set<string>())

  useEffect(() => {
    const once = (id: string, fn: () => void) => {
      if (played.current.has(id) || elapsed >= END) return
      played.current.add(id)
      fn()
    }
    if (elapsed < AT.third) once('roll1', () => sfx.drumroll(AT.third / 1000))
    if (shown[3]) once('p3', () => sfx.podiumReveal(3))
    if (shown[2]) once('p2', () => sfx.podiumReveal(2))
    if (suspense) once('roll2', () => sfx.drumroll((AT.first - AT.suspense) / 1000))
    if (shown[1])
      once('p1', () => {
        sfx.podiumReveal(1)
        sfx.victory()
      })
    if (done) sessionStorage.setItem(key, '1')
  })

  const name = (id: string | null) => t.players.find((p) => p.id === id)?.name ?? '—'
  const mine = places.indexOf(playerId)
  const fourth = places[3]
  const order = [2, 1, 3] as const
  return (
    <section className={`kp ${suspense ? 'kp-suspense' : ''}`}>
      <Chalkboard className="kp-board">
        <p className="kp-honor">{tr('podium.honor')}</p>
        <h2 key={done ? 'done' : suspense ? 'suspense' : 'loading'} className="kp-title">
          {done ? (mine === 0 ? tr('podium.youWin') : tr('podium.title')) : suspense ? tr('podium.suspense') : tr('podium.loading')}
        </h2>
      </Chalkboard>

      <div className="kp-stage">
        {shown[1] && <Confetti />}
        {order.map((place) => {
          const id = places[place - 1]
          const visible = shown[place] && id !== null
          return (
            <div key={place} className={`kp-col kp-col-${place} ${visible ? 'shown' : ''} ${id === playerId ? 'me' : ''}`}>
              <div className="kp-plate-slot">
                {visible && (
                  <div className="kp-plate">
                    <Medal place={place} />
                    <span className="kp-plate-text">
                      <span className="kp-name">{name(id)}</span>
                      {id === playerId && <span className="kp-you">({tr('common.youShort')})</span>}
                    </span>
                  </div>
                )}
              </div>
              <div className="kp-books">
                <Books place={place} />
                <span className="kp-place">{tr(PLACE_KEY[place - 1])}</span>
              </div>
            </div>
          )
        })}
      </div>

      <div className={`kp-foot ${done ? '' : 'kp-foot-wait'}`}>
        {done && fourth && (
          <p className="kp-fourth">
            {tr('podium.4')} <strong>{name(fourth)}</strong>
            {fourth === playerId && ` (${tr('common.youShort')})`}
          </p>
        )}
        {done && (
          <div className="kp-actions">
            {isHost ? (
              <button className="btn btn-green kp-again" onClick={onReset}>
                {tr('podium.again')}
              </button>
            ) : (
              <span className="kp-hint">{tr('podium.hostOnly')}</span>
            )}
            <button className="btn" onClick={onLeave}>
              {tr('podium.quit')}
            </button>
            <button className="kp-link" onClick={onBracket}>
              {tr('podium.seeBracket')}
            </button>
          </div>
        )}
        {!done && (
          <button className="kp-skip" onClick={() => setStart(performance.now() - END)}>
            {tr('podium.skip')}
          </button>
        )}
      </div>
    </section>
  )
}

function standings(t: ClientTournamentState): (string | null)[] {
  const final = t.matches.find((m) => m.stage === 'finale')
  const small = t.matches.find((m) => m.stage === 'petite-finale')
  const loserOf = (m: typeof final) => (m && m.winner ? (m.players.find((id) => id !== null && id !== m.winner) ?? null) : null)
  return [final?.winner ?? null, loserOf(final), small?.winner ?? null, loserOf(small)]
}

const BOOK_COLORS = ['#1fb5be', '#ec4f8f', '#4f7ac7', '#58b947', '#f7c948', '#d62828', '#ff9f43', '#9b6bd6']
const BOOKS = {
  wide: { w: 230, sizes: [36, 28, 42, 32, 24, 38], h: { 1: 230, 2: 160, 3: 108 }, stroke: 3 },
  narrow: { w: 112, sizes: [26, 20, 30, 22, 18, 28], h: { 1: 236, 2: 160, 3: 112 }, stroke: 2.5 },
} as const
const MEDAL_FILL = { 1: '#f7c948', 2: '#c9cfd6', 3: '#c88f55' } as const

/** Deterministic little pseudo-random sequence, so the stacks look the same on every render. */
function seq(seed: number) {
  let x = seed * 9301 + 49297
  return () => {
    x = (x * 9301 + 49297) % 233280
    return x / 233280
  }
}

function Books({ place }: { place: 1 | 2 | 3 }) {
  const look = BOOKS[useMedia(NARROW_PORTRAIT) ? 'narrow' : 'wide']
  const { w, sizes, stroke } = look
  const h = look.h[place]
  const rand = seq(place)
  const books: { x: number; y: number; w: number; h: number; c: string }[] = []
  let y = h
  for (let i = 0; y > 1; i++) {
    const bh = Math.min(sizes[i % sizes.length], y)
    if (bh < 10) break
    const inset = Math.floor(rand() * w * 0.07)
    const bw = w - inset - Math.floor(rand() * w * 0.05)
    const bx = i % 2 ? inset : Math.floor(rand() * inset)
    books.push({ x: bx, y: y - bh, w: bw, h: bh, c: BOOK_COLORS[(place * 3 + i) % BOOK_COLORS.length] })
    y -= bh
  }
  return (
    <svg className="kp-books-art" viewBox={`-2 -2 ${w + 4} ${h + 4}`} width={w + 4} height={h + 4} aria-hidden>
      {books.map((b, i) => {
        const band = Math.max(8, Math.round(b.w * 0.08))
        return (
          <g key={i}>
            <rect x={b.x} y={b.y} width={b.w} height={b.h} rx="3" fill={b.c} stroke="#2b2b2b" strokeWidth={stroke} />
            <path d={`M${b.x + band} ${b.y + 3} V${b.y + b.h - 3} M${b.x + b.w - band} ${b.y + 3} V${b.y + b.h - 3}`} stroke="#2b2b2b" strokeOpacity="0.35" strokeWidth="2" />
          </g>
        )
      })}
    </svg>
  )
}

function Medal({ place }: { place: 1 | 2 | 3 }) {
  return (
    <svg className="kp-medal" aria-hidden width="38" height="51" viewBox="0 0 40 54">
      <path d="M10 0 L18 20 L22 20 L30 0" fill="#d62828" stroke="#2b2b2b" strokeWidth="3" strokeLinejoin="round" />
      <circle cx="20" cy="36" r="16" fill={MEDAL_FILL[place]} stroke="#2b2b2b" strokeWidth="3" />
      <text x="20" y="43" textAnchor="middle" fontFamily="Chewy, cursive" fontSize="20" fill="#2b2b2b">
        {place}
      </text>
    </svg>
  )
}

function Confetti() {
  const pieces = useMemo(
    () =>
      Array.from({ length: 48 }, (_, i) => ({
        left: Math.random() * 100,
        delay: Math.random() * 1.2,
        duration: 2.4 + Math.random() * 1.6,
        spin: (Math.random() - 0.5) * 900,
        drift: (Math.random() - 0.5) * 120,
        color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
        round: i % 3 === 0,
      })),
    [],
  )
  return (
    <div className="kp-confetti" aria-hidden>
      {pieces.map((p, i) => (
        <span
          key={i}
          className={p.round ? 'round' : ''}
          style={{
            left: `${p.left}%`,
            background: p.color,
            animationDelay: `${p.delay}s`,
            animationDuration: `${p.duration}s`,
            ['--spin' as string]: `${p.spin}deg`,
            ['--drift' as string]: `${p.drift}px`,
          }}
        />
      ))}
    </div>
  )
}
