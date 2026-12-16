import type { BracketMatch, Stage } from '../../../../shared/protocol'
import { Chalkboard } from '../../components/Classroom'
import { Watchers } from '../../components/Watchers'
import type { ClientTournamentState } from '../../net/useRoom'
import { useCountdown } from '../room/hooks'
import { STAGE_LABEL, startsAt } from './view'
import './bracket.css'
import { t as tr } from '../../i18n'
import { Fit } from '../../components/Fit'

interface Props {
  t: ClientTournamentState
  playerId: string
  onWatch: (matchId: number) => void
}

const ROUND_TITLE = { quart: 'bk.quart', demi: 'bk.demi', 'petite-finale': 'stage.petite-finale', finale: 'bk.finale' } as const
const TREE: Stage[] = ['quart', 'demi', 'finale']

export function watcherNames(t: ClientTournamentState, matchId: number): string[] {
  return t.players.filter((p) => p.watching === matchId && !p.out).map((p) => p.name)
}

export function Bracket({ t, playerId, onWatch }: Props) {
  const busy = t.matches.some((m) => m.status === 'playing' && m.players.includes(playerId))
  const rounds = TREE.map((stage) => t.matches.filter((m) => m.stage === stage).sort((a, b) => a.id - b.id)).filter((r) => r.length > 0)
  const small = t.matches.find((m) => m.stage === 'petite-finale')
  const canWatch = (m: BracketMatch) => !busy && m.status === 'playing' && !m.players.includes(playerId)

  const card = (m: BracketMatch) => (
    <MatchCard key={m.id} t={t} match={m} playerId={playerId} onWatch={canWatch(m) ? () => onWatch(m.id) : null} />
  )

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
                      {pair.map((m) => (
                        <div key={m.id} className={`bk-slot ${r > 0 ? 'in' : ''} ${arrived(m) ? 'lit-in' : ''} ${!last && advanced(m) ? 'lit-out' : ''}`}>
                          {card(m)}
                          {last && small && (
                            <div className="bk-small">
                              <span className="bk-small-title">{tr('bk.smallFrom')}</span>
                              {card(small)}
                            </div>
                          )}
                        </div>
                      ))}
                      {!last && pair.length === 2 && (
                        <>
                          <span className={`bk-join top ${advanced(pair[0]) ? 'lit' : ''}`} />
                          <span className={`bk-join bottom ${advanced(pair[1]) ? 'lit' : ''}`} />
                        </>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )
          })}
        </div>
      </Fit>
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
    </Chalkboard>
  )
}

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
    <div className={`bk-card ${match.status} ${mine ? 'mine' : ''} ${match.stage === 'finale' ? 'final' : ''}`}>
      <MatchHead t={t} match={match} watchers={watchers} />
      {match.players.map((id, side) => (
        <Row key={side} t={t} match={match} id={id} side={side as 0 | 1} me={id === playerId} />
      ))}
      {onWatch && (
        <button className="bk-watch" onClick={onWatch}>
          {tr('bk.watch')}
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
    text = tr(phase === 'fight' ? 'bk.fight' : phase === 'fight-intro' ? 'bk.ready' : phase === 'over' ? 'bk.done' : 'bk.rps')
    tone = 'live'
  } else if (match.status === 'done') {
    const how = match.forfeit ? tr('bk.forfeit') : match.bye ? tr('bk.auto') : match.timeUp ? tr('bk.points') : ''
    if (how) text = text ? `${text}, ${how}` : how
  }
  if (!text && watchers.length === 0) return null
  return (
    <div className="bk-card-head">
      <span className={`bk-status ${tone}`}>{text}</span>
      <Watchers names={watchers} />
    </div>
  )
}
