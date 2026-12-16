import { useState } from 'react'
import type { TournamentPlayer } from '../../../../shared/protocol'
import { TOURNAMENT, type BotLevel, type MapChoice } from '../../../../shared/rules'
import { BotCard, CHAIR_COLORS, Chalkboard, Classroom, SchoolDesk, seatKindFor } from '../../components/Classroom'
import { MapPicker } from '../../components/MapPicker'
import type { ClientTournamentState } from '../../net/useRoom'
import { useCountdown, useTicker } from '../room/hooks'
import { InviteLink } from '../room/Waiting'
import { Bracket } from './Bracket'
import { Podium } from './Podium'
import { STAGE_LABEL, nextMatchFor, startsAt } from './view'

import '../screens.css'
import './tournament.css'
import { getLang, t as tr, tServer } from '../../i18n'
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
  const [showBracket, setShowBracket] = useState(false)

  return (
    <Classroom>
      <main className="room-main tournament-main">
        <header className="room-header">
          <button className="btn btn-small" onClick={onLeave}>
            ← {tr('common.leave')}
          </button>
        </header>

        {!connected && <div className="sticky pink banner">{tr('common.lost')}</div>}

        {t.phase === 'lobby' ? (
          <Lobby t={t} playerId={playerId} isHost={isHost} onAddBot={onAddBot} onKick={onKick} onCapacity={onCapacity} onMap={onMap} onStart={onStart} />
        ) : (
          <>
            {t.phase === 'done' ? (
              showBracket ? (
                <>
                  <button className="btn btn-small kp-back" onClick={() => setShowBracket(false)}>
                    ← {tr('podium.back')}
                  </button>
                  <Bracket t={t} playerId={playerId} onWatch={onWatch} />
                </>
              ) : (
                <Podium t={t} playerId={playerId} isHost={isHost} onReset={onReset} onLeave={onLeave} onBracket={() => setShowBracket(true)} />
              )
            ) : (
              <div className="t-live">
                <MyStatus t={t} playerId={playerId} />
                <Bracket t={t} playerId={playerId} onWatch={onWatch} />
              </div>
            )}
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
  const map = t.mapChoice ?? 'random'
  const picker = (where: string) => <MapPicker key={where} value={map} editable={isHost} onChange={onMap} />

  return (
    <>
      <Chalkboard className="t-lobby-board">
        <div className="board-split">
          <div className="board-info">
            <h3>{tr('t.number')}</h3>
            <div className="chalk-code">{t.code}</div>
            <p className="chalk-line">
              {tr('t.enrolled', { n: t.players.length, max: t.capacity })}
              {!full && <span className="dots">{dots}</span>}
            </p>
            <p className="chalk-small">{tr('t.shareCode')}</p>
            <InviteLink code={t.code} text={tr('t.shareText', { code: t.code })} />
          </div>
          <div className={`board-side ${isHost ? 't-board-map' : ''}`}>{picker('board')}</div>
        </div>
      </Chalkboard>

      <div className={`t-lobby-body ${isHost ? '' : 'guest'}`}>
        <section className="t-seats" aria-label={tr('t.seatsTitle')}>
          {seats.map((p, i) => {
            const kind = seatKindFor(p && { bot: p.bot ? (p.botLevel ?? 'debutant') : false, isMe: p.id === playerId, isHost: p.id === t.hostId })
            return (
              <div key={p?.id ?? `free-${i}`} className={`t-seat ${p ? 'pop-in' : ''}`}>
                <SchoolDesk
                  kind={kind}
                  name={p ? seatLabel(p, playerId) : tr('seat.waiting')}
                  color={p && p.id === playerId ? undefined : CHAIR_COLORS[i % CHAIR_COLORS.length]}
                  className={p?.id === playerId ? 'mine' : ''}
                >
                  {p && isHost && p.id !== playerId && (
                    <button className="t-kick" onClick={() => onKick(p.id)} aria-label={tr('t.kick', { name: p.name })} title={tr('t.kick', { name: p.name })}>
                      ✕
                    </button>
                  )}
                </SchoolDesk>
              </div>
            )
          })}
        </section>

        {isHost ? (
          <aside className="t-host" aria-label={tr('t.hostPanel')}>
            <div className="t-capacity" aria-label={tr('t.seatsLabel')}>
              <span>{tr('t.seats')}</span>
              <button className="btn t-step" disabled={t.capacity <= minSize} onClick={() => onCapacity(t.capacity - 1)} aria-label={tr('t.seatLess')}>
                −
              </button>
              <strong>{t.capacity}</strong>
              <button className="btn t-step" disabled={t.capacity >= TOURNAMENT.maxPlayers} onClick={() => onCapacity(t.capacity + 1)} aria-label={tr('t.seatMore')}>
                +
              </button>
              <span className="t-capacity-max">{tr('t.max', { n: TOURNAMENT.maxPlayers })}</span>
            </div>
            <div className="t-aside-map">
              <span className="t-aside-label">{tr('t.decor')}</span>
              {picker('aside')}
            </div>
            {!full && (
              <div className="t-fill">
                <span className="t-aside-label">
                  <span className="t-fill-long">{tr('t.fillBot')}</span>
                  <span className="t-fill-short">{tr('t.fillBotShort')}</span>
                </span>
                <div className="t-fill-cards">
                  <BotCard compact level="debutant" title={tr('common.easy')} onClick={() => onAddBot('debutant')} />
                  <BotCard compact level="expert" title={tr('common.hard')} onClick={() => onAddBot('expert')} />
                </div>
              </div>
            )}
            <button className="btn btn-green t-start-btn" disabled={!enough} onClick={onStart}>
              {tr('t.start')}
            </button>
            {!enough && <span className="t-start-hint">{tr('t.needMore', { n: TOURNAMENT.minPlayers })}</span>}
          </aside>
        ) : (
          <aside className="t-host">
            <div className="sticky t-wait-note">
              <Rich k="t.waitHost" params={{ name: host?.name ?? tr('t.theHost') }} />
              {dots}
            </div>
          </aside>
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
  const busy = t.matches.some((m) => m.status === 'playing' && m.players.includes(playerId))
  const live = busy ? undefined : t.matches.find((m) => m.status === 'playing' && !m.players.includes(playerId) && m.players.every((id) => id !== null))

  let title: string
  let tone = ''
  let count: string | null = null
  if (next) {
    const opponent = name(next.players.find((id) => id !== playerId) ?? null)
    if (next.status === 'playing' || seconds === 0) {
      title = tr('t.go', { stage: STAGE_LABEL[next.stage].toLowerCase(), name: opponent })
    } else {
      title = tr('t.nextVs', { stage: getLang() === 'de' ? STAGE_LABEL[next.stage] : STAGE_LABEL[next.stage].toLowerCase(), name: opponent })
      count = seconds === null ? '…' : tr('t.seconds', { n: seconds })
    }
    tone = 'yellow-note'
  } else {
    const last = [...t.matches].reverse().find((m) => m.status === 'done' && m.players.includes(playerId))
    if (!last) title = tr('t.first')
    else if (last.stage === 'petite-finale') title = last.winner === playerId ? tr('t.third') : tr('t.fourth')
    else if (last.winner === playerId) title = tr('t.qualified')
    else if (last.stage === 'demi') title = tr('t.toSmall')
    else {
      title = tr('t.out', { stage: STAGE_LABEL[last.stage].toLowerCase() })
      tone = 'pink'
    }
  }

  return (
    <div className={`sticky t-status ${tone}`} aria-live="polite">
      {count && <span className="t-status-count">{count}</span>}
      <span className="t-status-text">
        <span className="t-status-title">{title}</span>
        {live && <span className="t-status-sub">{tr('t.meanwhile', { a: name(live.players[0]), b: name(live.players[1]) })}</span>}
      </span>
    </div>
  )
}
