import { useEffect, useMemo, useRef, useState } from 'react'
import { sfx } from '../../audio/sfx'
import type { ClientTournamentState } from '../../net/useRoom'
import { useTicker } from '../room/hooks'
import './podium.css'
import { t as tr } from '../../i18n'

interface Props {
  t: ClientTournamentState
  playerId: string
  isHost: boolean
  onReset: () => void
  onLeave: () => void
}

const AT = {
  third: 1500,
  second: 3600,
  suspense: 5400,
  first: 8400,
  done: 9600,
}
const END = AT.done + 1
const CONFETTI_COLORS = ['#ffd23f', '#ffffff', '#ff7aa8', '#7fd4ff', '#a5d6a7', '#ff9f43']
const PLACE_KEY = ['podium.1', 'podium.2', 'podium.3'] as const

export function Podium({ t, playerId, isHost, onReset, onLeave }: Props) {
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
      <h2 className="kp-title">
        {done ? (mine === 0 ? tr('podium.youWin') : tr('podium.title')) : suspense ? tr('podium.suspense') : tr('podium.loading')}
      </h2>

      <div className="kp-stage">
        {order.map((place) => {
          const id = places[place - 1]
          const visible = shown[place] && id !== null
          return (
            <div key={place} className={`kp-col kp-col-${place} ${visible ? 'shown' : ''} ${id === playerId ? 'me' : ''}`}>
              <div className="kp-name">
                {visible && (
                  <>
                    <span className="kp-name-text">{name(id)}</span>
                    {id === playerId && <span className="kp-you">{tr('common.youShort')}</span>}
                  </>
                )}
              </div>
              <div className="kp-block">
                <span className="kp-medal">{place}</span>
                <span className="kp-place">{tr(PLACE_KEY[place - 1])}</span>
              </div>
            </div>
          )
        })}
        {shown[1] && <Confetti />}
      </div>

      {done && (
        <div className="kp-foot">
          {fourth && (
            <p className="kp-fourth">
              {tr('podium.4')} <strong>{name(fourth)}</strong>
              {fourth === playerId && ` (${tr('common.youShort')})`}
            </p>
          )}
          <div className="kp-actions">
            {isHost ? (
              <button className="btn btn-green" onClick={onReset}>
                {tr('podium.again')}
              </button>
            ) : (
              <span className="kp-hint">{tr('podium.hostOnly')}</span>
            )}
            <button className="btn" onClick={onLeave}>
              {tr('podium.quit')}
            </button>
          </div>
        </div>
      )}
      {!done && (
        <button className="kp-skip" onClick={() => setStart(performance.now() - END)}>
          {tr('podium.skip')}
        </button>
      )}
    </section>
  )
}

function standings(t: ClientTournamentState): (string | null)[] {
  const final = t.matches.find((m) => m.stage === 'finale')
  const small = t.matches.find((m) => m.stage === 'petite-finale')
  const loserOf = (m: typeof final) => (m && m.winner ? (m.players.find((id) => id !== null && id !== m.winner) ?? null) : null)
  return [final?.winner ?? null, loserOf(final), small?.winner ?? null, loserOf(small)]
}

function Confetti() {
  const pieces = useMemo(
    () =>
      Array.from({ length: 60 }, (_, i) => ({
        left: Math.random() * 100,
        delay: Math.random() * 1.2,
        duration: 2.2 + Math.random() * 1.6,
        spin: (Math.random() - 0.5) * 900,
        drift: (Math.random() - 0.5) * 120,
        color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
        wide: Math.random() < 0.5,
      })),
    [],
  )
  return (
    <div className="kp-confetti" aria-hidden>
      {pieces.map((p, i) => (
        <span
          key={i}
          className={p.wide ? 'wide' : ''}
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
