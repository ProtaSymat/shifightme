import type { ReactNode } from 'react'
import type { BracketMatch, Stage } from '../../../../shared/protocol'
import { Chalkboard } from '../../components/Classroom'
import { Watchers } from '../../components/Watchers'
import type { ClientTournamentState } from '../../net/useRoom'
import { useCountdown } from '../room/hooks'
import { STAGE_LABEL, startsAt, watcherNames } from './view'
import './bracket.css'
import { t as tr } from '../../i18n'
import { Fit } from '../../components/Fit'
import { useMedia } from '../../useMedia'
import { NARROW_PORTRAIT } from '../../device'

interface Props {
  t: ClientTournamentState
  playerId: string
  onWatch: (matchId: number) => void
}

const ROUND_TITLE = { quart: 'bk.quart', demi: 'bk.demi', 'petite-finale': 'stage.petite-finale', finale: 'bk.finale' } as const
const TREE: Stage[] = ['quart', 'demi', 'finale']


export function Bracket({ t, playerId, onWatch }: Props) {
  const stacked = useMedia(NARROW_PORTRAIT)
  const busy = t.matches.some((m) => m.status === 'playing' && m.players.includes(playerId))
  const rounds = TREE.map((stage) => t.matches.filter((m) => m.stage === stage).sort((a, b) => a.id - b.id)).filter((r) => r.length > 0)
  const small = t.matches.find((m) => m.stage === 'petite-finale')
  const canWatch = (m: BracketMatch) => !busy && m.status === 'playing' && !m.players.includes(playerId)

  const card = (m: BracketMatch) => <MatchCard key={m.id} t={t} match={m} playerId={playerId} onWatch={canWatch(m) ? () => onWatch(m.id) : null} />
  const finalRound = rounds[rounds.length - 1]
  const final = finalRound?.[0]

  if (stacked) {
    return (
      <Chalkboard className="t-board bk-stacked">
        <h3 className="t-board-title">{tr('bk.title')}</h3>
        {rounds.slice(0, -1).map((matches, r) => (
          <div key={r} className="bk-stack-round">
            <p className="bk-stack-title">{tr(ROUND_TITLE[matches[0].stage])}</p>
            <div className="bk-stack-grid">{matches.map(card)}</div>
            <StackArrow lit={matches.some(advanced)} />
          </div>
        ))}
        {final && (
          <div className="bk-stack-grid bk-stack-last">
            <div>
              <p className="bk-stack-title final">{tr('bk.finale')}</p>
              {card(final)}
            </div>
            {small && (
              <div className="bk-small">
                <p className="bk-stack-title">{tr('stage.petite-finale')}</p>
                {card(small)}
              </div>
            )}
          </div>
        )}
        <Legend />
      </Chalkboard>
    )
  }

  return (
    <Chalkboard className="t-board">
      <h3 className="t-board-title">{tr('bk.title')}</h3>
      <Fit axis="width" className="bk-scroll">
        <div className={`bk ${rounds.length < 3 ? 'bk-short' : ''}`}>
          {rounds.map((matches, r) => {
            const last = r === rounds.length - 1
            const pairs = last ? [matches] : chunk(matches, 2)
            return (
              <div key={r} className={`bk-round ${last ? 'bk-last' : ''}`}>
                <span className="bk-round-title">{tr(ROUND_TITLE[matches[0].stage])}</span>
                <div className="bk-round-body">
                  {pairs.map((pair, i) => (
                    <div key={i} className="bk-pair">
                      {/* Invisible twin of the petite finale above the final, so the final stays centred on its lines. */}
                      {last && small && <SmallFinal ghost>{card(small)}</SmallFinal>}
                      {pair.map((m) => (
                        <div key={m.id} className={`bk-slot ${r > 0 ? 'in' : ''} ${arrived(m) ? 'lit-in' : ''} ${!last ? outTone(m) : ''}`}>
                          {card(m)}
                        </div>
                      ))}
                      {last && small && <SmallFinal>{card(small)}</SmallFinal>}
                      {!last && pair.length === 2 && (
                        <>
                          <span className={`bk-join top ${joinTone(pair[0])}`} />
                          <span className={`bk-join bottom ${joinTone(pair[1])}`} />
                        </>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )
          })}
          {final && (
            <div className={`bk-trophy ${advanced(final) ? 'lit' : ''}`} aria-hidden>
              <Trophy />
            </div>
          )}
        </div>
      </Fit>
    </Chalkboard>
  )
}

function SmallFinal({ ghost = false, children }: { ghost?: boolean; children: ReactNode }) {
  return (
    <div className={`bk-small ${ghost ? 'bk-ghost' : ''}`} aria-hidden={ghost || undefined}>
      <span className="bk-small-title">{tr('bk.smallFrom')}</span>
      {children}
    </div>
  )
}

function Legend() {
  return (
    <p className="bk-legend">
      <span>
        <span className="ok">✓</span> {tr('bk.qualified')}
      </span>
      <span>
        <span className="ko">✗</span> {tr('bk.out')}
      </span>
      <span>
        <span className="live">●</span> {tr('bk.live')}
      </span>
      <span className="you">{tr('bk.mine')}</span>
    </p>
  )
}

function StackArrow({ lit }: { lit: boolean }) {
  return (
    <svg className={`bk-arrow ${lit ? 'lit' : ''}`} aria-hidden width="28" height="14" viewBox="0 0 28 14" fill="none" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 3 L14 11 L24 3" />
    </svg>
  )
}

function Trophy() {
  return (
    <svg width="110" height="120" viewBox="0 0 110 120" fill="none" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M28 10 H82 V40 C82 62 70 74 55 74 C40 74 28 62 28 40 Z" />
      <path d="M28 18 H14 C12 38 20 48 32 52 M82 18 H96 C98 38 90 48 78 52" />
      <path d="M55 74 V92 M40 92 H70 V104 H40 Z M32 112 H78" />
    </svg>
  )
}

const outTone = (m: BracketMatch) => (advanced(m) ? 'lit-out' : m.status === 'playing' ? 'live-out' : '')
const joinTone = (m: BracketMatch) => (advanced(m) ? 'lit' : m.status === 'playing' ? 'live' : '')

function chunk<T>(list: T[], size: number): T[][] {
  const out: T[][] = []
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size))
  return out
}

const advanced = (m: BracketMatch) => m.status === 'done' && m.winner !== null
const arrived = (m: BracketMatch) => m.players.some((id) => id !== null)

function MatchCard({
  t,
  match,
  playerId,
  onWatch,
}: {
  t: ClientTournamentState
  match: BracketMatch
  playerId: string
  onWatch: (() => void) | null
}) {
  const mine = match.players.includes(playerId)
  const watchers = match.status === 'playing' ? watcherNames(t, match.id) : []
  return (
    <div className={`bk-match ${onWatch ? 'has-watch' : ''}`}>
      <div className={`bk-card ${match.status} ${mine ? 'mine' : ''} ${match.stage === 'finale' ? 'final' : ''}`}>
        <MatchHead t={t} match={match} watchers={watchers} />
        {match.players.map((id, side) => (
          <Row key={side} t={t} match={match} id={id} side={side as 0 | 1} me={id === playerId} />
        ))}
      </div>
      {onWatch && (
        <button className="bk-watch" onClick={onWatch}>
          {tr('bk.watch')} ›
        </button>
      )}
    </div>
  )
}

function Row({ t, match, id, side, me }: { t: ClientTournamentState; match: BracketMatch; id: string | null; side: 0 | 1; me: boolean }) {
  const player = t.players.find((p) => p.id === id)
  const decided = match.status === 'done'
  const state = !decided || id === null ? '' : match.winner === id ? 'won' : 'lost'
  const label = player ? player.name : match.bye || (decided && id === null) ? tr('bk.bye') : tr('bk.tbd')
  const mark = state === 'won' ? (match.stage === 'finale' ? '🏆' : '✓') : state === 'lost' ? '✗' : ''
  return (
    <div className={`bk-row ${state} ${me ? 'me' : ''} ${id === null ? 'empty' : ''}`}>
      <span className="bk-mark">{mark}</span>
      <span className="bk-name">
        {label}
        {me && <small className="bk-you"> ({tr('common.youShort')})</small>}
        {player && !player.connected && !player.out && <small className="bk-offline"> {tr('bk.offline')}</small>}
      </span>
      <Score match={match} side={side} />
    </div>
  )
}

function Score({ match, side }: { match: BracketMatch; side: 0 | 1 }) {
  const live = match.live
  if (!live) return null
  if (live.stocks && (live.phase === 'fight' || live.phase === 'over' || match.status === 'done')) {
    return <span className="bk-score hearts">{'♥'.repeat(live.stocks[side])}</span>
  }
  if (match.status === 'done') return null
  return <span className="bk-score stars">{'★'.repeat(live.rpsWins[side])}</span>
}

function MatchHead({ t, match, watchers }: { t: ClientTournamentState; match: BracketMatch; watchers: string[] }) {
  const seconds = useCountdown(match.status === 'ready' ? startsAt(t, match) : null)
  let text = match.stage === 'finale' || match.stage === 'petite-finale' ? STAGE_LABEL[match.stage] : ''
  let tone = ''
  if (match.status === 'ready') {
    text = seconds ? tr('bk.in', { n: seconds }) : tr('bk.starting')
    tone = 'soon'
  } else if (match.status === 'playing') {
    const phase = match.live?.phase
    text = `${tr('bk.live')} · ${tr(phase === 'fight' ? 'bk.fight' : phase === 'fight-intro' ? 'bk.ready' : phase === 'over' ? 'bk.done' : 'bk.rps')}`
    tone = 'live'
  } else if (match.status === 'done') {
    const how = match.forfeit ? tr('bk.forfeit') : match.bye ? tr('bk.auto') : match.timeUp ? tr('bk.points') : tr('bk.done')
    text = text ? `${text}, ${how}` : how
  }
  if (!text && watchers.length === 0) return null
  return (
    <div className="bk-card-head">
      <span className={`bk-status ${tone}`}>{text}</span>
      <Watchers names={watchers} />
    </div>
  )
}
