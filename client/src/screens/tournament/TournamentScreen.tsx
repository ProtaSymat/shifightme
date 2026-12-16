import type { TournamentPlayer } from '../../../../shared/protocol'
import { TOURNAMENT, type BotLevel, type MapChoice } from '../../../../shared/rules'
import { Chalkboard, Classroom, SchoolDesk } from '../../components/Classroom'
import { MapPicker } from '../../components/MapPicker'
import type { ClientTournamentState } from '../../net/useRoom'
import { useCountdown, useTicker } from '../room/hooks'
import { InviteLink } from '../room/Waiting'
import { Bracket } from './Bracket'
import { Podium } from './Podium'
import { STAGE_LABEL, nextMatchFor, startsAt } from './view'

export { watcherNames } from './Bracket'
import '../screens.css'
import './tournament.css'
import { t as tr, tServer } from '../../i18n'
import { Rich } from '../../i18n/Rich'

interface Props {
  t: ClientTournamentState
  playerId: string
  connected: boolean
  error: string | null
  onLeave: () => void
  onAddBot: (level: BotLevel) => void
  onKick: (playerId: string) => void
  onCapacity: (size: number) => void
  onMap: (map: MapChoice) => void
  onWatch: (matchId: number) => void
  onStart: () => void
  onReset: () => void
}

export function TournamentScreen({ t, playerId, connected, error, onLeave, onAddBot, onKick, onCapacity, onMap, onWatch, onStart, onReset }: Props) {
  const isHost = t.hostId === playerId

  return (
    <Classroom>
      <main className="room-main tournament-main">
        <header className="room-header">
          <span className="label-card room-tag">{tr('t.title', { code: t.code })}</span>
          <button className="btn btn-small" onClick={onLeave}>
            {tr('common.leave')}
          </button>
        </header>

        {!connected && <div className="sticky pink banner">{tr('common.lost')}</div>}

        {t.phase === 'lobby' ? (
          <Lobby t={t} playerId={playerId} isHost={isHost} onAddBot={onAddBot} onKick={onKick} onCapacity={onCapacity} onMap={onMap} onStart={onStart} />
        ) : (
          <>
            {t.phase === 'done' ? (
              <Podium t={t} playerId={playerId} isHost={isHost} onReset={onReset} onLeave={onLeave} />
            ) : (
              <MyStatus t={t} playerId={playerId} />
            )}
            <Bracket t={t} playerId={playerId} onWatch={onWatch} />
          </>
        )}

        {error && <p className="error banner">{tServer(error)}</p>}
      </main>
    </Classroom>
  )
}

function Lobby({
  t,
  playerId,
  isHost,
  onAddBot,
  onKick,
  onCapacity,
  onMap,
  onStart,
}: {
  t: ClientTournamentState
  playerId: string
  isHost: boolean
  onAddBot: (level: BotLevel) => void
  onKick: (playerId: string) => void
  onCapacity: (size: number) => void
  onMap: (map: MapChoice) => void
  onStart: () => void
}) {
  const dots = '.'.repeat((useTicker(400) % 3) + 1)
  const full = t.players.length >= t.capacity
  const enough = t.players.length >= TOURNAMENT.minPlayers
  const host = t.players.find((p) => p.id === t.hostId)
  const seats = Array.from({ length: t.capacity }, (_, i) => t.players[i] ?? null)
  const minSize = Math.max(TOURNAMENT.minPlayers, t.players.length)

  return (
    <>
      <Chalkboard className="waiting-board">
        <div className="board-center">
          <h3>{tr('t.number')}</h3>
          <div className="chalk-code">{t.code}</div>
          <p className="chalk-line">
            {tr('t.enrolled', { n: t.players.length, max: t.capacity })}
            {!full && <span className="dots">{dots}</span>}
          </p>
          <p className="chalk-small">{tr('t.shareCode')}</p>
          <InviteLink code={t.code} text={tr('t.shareText', { code: t.code })} />
        </div>
      </Chalkboard>

      <div className="t-seats">
        {seats.map((p, i) => (
          <div key={p?.id ?? `free-${i}`} className={`t-seat ${p ? 'pop-in' : ''}`}>
            <SchoolDesk label={p ? seatLabel(p, playerId) : tr('common.freeSeat')} empty={!p}>
              {p && (p.id === t.hostId || p.bot) && <span className={`t-seat-tag ${p.bot ? 'bot' : 'host'}`}>{p.bot ? tr('common.bot') : tr('t.host')}</span>}
              {p && isHost && p.id !== playerId && (
                <button className="t-kick" onClick={() => onKick(p.id)} aria-label={tr('t.kick', { name: p.name })} title={tr('t.kick', { name: p.name })}>
                  ✕
                </button>
              )}
            </SchoolDesk>
          </div>
        ))}
      </div>

      <div className="t-lobby-actions">
        {isHost ? (
          <>
            <div className="t-capacity" aria-label={tr('t.seatsLabel')}>
              {tr('t.seats')}
              <button className="btn btn-small" disabled={t.capacity <= minSize} onClick={() => onCapacity(t.capacity - 1)} aria-label={tr('t.seatLess')}>
                −
              </button>
              <strong>{t.capacity}</strong>
              <button
                className="btn btn-small"
                disabled={t.capacity >= TOURNAMENT.maxPlayers}
                onClick={() => onCapacity(t.capacity + 1)}
                aria-label={tr('t.seatMore')}
              >
                +
              </button>
            </div>
            {!full && (
              <div className="t-bot-notes">
                <span className="bot-title">{tr('t.fillBot')}</span>
                <button className="sticky bot-note bot-easy" onClick={() => onAddBot('debutant')}>
                  {tr('common.easy')}
                </button>
                <button className="sticky bot-note bot-hard" onClick={() => onAddBot('expert')}>
                  {tr('common.hard')}
                </button>
              </div>
            )}
            <MapPicker value={t.mapChoice ?? 'random'} editable onChange={onMap} />
            <div className="t-start">
              <button className="btn btn-green t-start-btn" disabled={!enough} onClick={onStart}>
                {tr('t.start')}
              </button>
              <span className="t-start-hint">
                {enough
                  ? tr(t.players.length > 4 ? 't.planBig' : 't.planSmall', { n: t.players.length })
                  : tr('t.needMore', { n: TOURNAMENT.minPlayers })}
              </span>
            </div>
          </>
        ) : (
          <>
            <div className="sticky t-wait-note">
              <Rich k="t.waitHost" params={{ name: host?.name ?? tr('t.theHost') }} />
              {dots}
            </div>
            <MapPicker value={t.mapChoice ?? 'random'} editable={false} onChange={onMap} />
          </>
        )}
      </div>
    </>
  )
}

function seatLabel(p: TournamentPlayer, playerId: string) {
  return p.id === playerId ? tr('common.you', { name: p.name }) : p.name
}

function MyStatus({ t, playerId }: { t: ClientTournamentState; playerId: string }) {
  const next = nextMatchFor(t, playerId)
  const seconds = useCountdown(next ? startsAt(t, next) : null)
  const name = (id: string | null) => t.players.find((p) => p.id === id)?.name ?? '?'

  let text: string
  let tone = ''
  if (next) {
    const opponent = name(next.players.find((id) => id !== playerId) ?? null)
    text =
      next.status === 'playing' || seconds === 0
        ? tr('t.go', { stage: STAGE_LABEL[next.stage].toLowerCase(), name: opponent })
        : tr('t.next', { stage: STAGE_LABEL[next.stage], name: opponent, n: seconds ?? '…' })
    tone = 'yellow-note'
  } else {
    const last = [...t.matches].reverse().find((m) => m.status === 'done' && m.players.includes(playerId))
    if (!last) text = tr('t.first')
    else if (last.stage === 'petite-finale') text = last.winner === playerId ? tr('t.third') : tr('t.fourth')
    else if (last.winner === playerId) text = tr('t.qualified')
    else if (last.stage === 'demi') text = tr('t.toSmall')
    else {
      text = tr('t.out', { stage: STAGE_LABEL[last.stage].toLowerCase() })
      tone = 'pink'
    }
  }

  return (
    <div className={`sticky t-status ${tone}`} aria-live="polite">
      {text}
    </div>
  )
}
