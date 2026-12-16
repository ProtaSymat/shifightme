import type { CSSProperties } from 'react'
import type { BracketMatch, TournamentPlayer } from '../../../../shared/protocol'
import { TOURNAMENT, type BotLevel } from '../../../../shared/rules'
import { Chalkboard, Classroom, SchoolDesk } from '../../components/Classroom'
import { Watchers } from '../../components/Watchers'
import type { ClientTournamentState } from '../../net/useRoom'
import { useCountdown, useTicker } from '../room/hooks'
import { InviteLink } from '../room/Waiting'
import { STAGE_LABEL, nextMatchFor, startsAt } from './view'
import '../screens.css'
import './tournament.css'

interface Props {
  t: ClientTournamentState
  playerId: string
  connected: boolean
  error: string | null
  onLeave: () => void
  onAddBot: (level: BotLevel) => void
  onKick: (playerId: string) => void
  onCapacity: (size: number) => void
  onWatch: (matchId: number) => void
  onStart: () => void
  onReset: () => void
}

export function TournamentScreen({ t, playerId, connected, error, onLeave, onAddBot, onKick, onCapacity, onWatch, onStart, onReset }: Props) {
  const isHost = t.hostId === playerId

  return (
    <Classroom>
      <main className="room-main tournament-main">
        <header className="room-header">
          <span className="label-card room-tag">Tournoi {t.code}</span>
          <button className="btn btn-small" onClick={onLeave}>
            Sortir
          </button>
        </header>

        {!connected && <div className="sticky pink banner">Connexion perdue, on se reconnecte…</div>}

        {t.phase === 'lobby' ? (
          <Lobby t={t} playerId={playerId} isHost={isHost} onAddBot={onAddBot} onKick={onKick} onCapacity={onCapacity} onStart={onStart} />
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

        {error && <p className="error banner">{error}</p>}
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
  onStart,
}: {
  t: ClientTournamentState
  playerId: string
  isHost: boolean
  onAddBot: (level: BotLevel) => void
  onKick: (playerId: string) => void
  onCapacity: (size: number) => void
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
          <h3>Tournoi n°</h3>
          <div className="chalk-code">{t.code}</div>
          <p className="chalk-line">
            {t.players.length}/{t.capacity} élèves inscrits
            {!full && <span className="dots">{dots}</span>}
          </p>
          <p className="chalk-small">Partage le code ou le lien à toute la classe :</p>
          <InviteLink code={t.code} text={`Tournoi de chifoumi ! Salle ${t.code}`} />
        </div>
      </Chalkboard>

      <div className="t-seats">
        {seats.map((p, i) => (
          <div key={p?.id ?? `free-${i}`} className={`t-seat ${p ? 'pop-in' : ''}`}>
            <SchoolDesk label={p ? seatLabel(p, playerId) : 'Place libre'} empty={!p}>
              {p && (p.id === t.hostId || p.bot) && (
                <span className={`t-seat-tag ${p.bot ? 'bot' : 'host'}`}>{p.bot ? 'bot' : 'organisateur'}</span>
              )}
              {p && isHost && p.id !== playerId && (
                <button className="t-kick" onClick={() => onKick(p.id)} aria-label={`Retirer ${p.name}`} title={`Retirer ${p.name}`}>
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
            <div className="t-capacity" aria-label="Nombre de places">
              Places :
              <button className="btn btn-small" disabled={t.capacity <= minSize} onClick={() => onCapacity(t.capacity - 1)} aria-label="Une place de moins">
                −
              </button>
              <strong>{t.capacity}</strong>
              <button
                className="btn btn-small"
                disabled={t.capacity >= TOURNAMENT.maxPlayers}
                onClick={() => onCapacity(t.capacity + 1)}
                aria-label="Une place de plus"
              >
                +
              </button>
            </div>
            {!full && (
              <div className="t-bot-notes">
                <span className="bot-title">Compléter avec un bot :</span>
                <button className="sticky bot-note bot-easy" onClick={() => onAddBot('debutant')}>
                  Débutant
                </button>
                <button className="sticky bot-note bot-hard" onClick={() => onAddBot('expert')}>
                  Expert
                </button>
              </div>
            )}
            <div className="t-start">
              <button className="btn btn-green t-start-btn" disabled={!enough} onClick={onStart}>
                Lancer le tournoi !
              </button>
              <span className="t-start-hint">
                {enough
                  ? `${t.players.length} joueurs : ${t.players.length > 4 ? 'quarts, demies' : 'demies'}, petite finale et finale`
                  : `Il faut au moins ${TOURNAMENT.minPlayers} joueurs`}
              </span>
            </div>
          </>
        ) : (
          <div className="sticky t-wait-note">
            On attend que <strong>{host?.name ?? 'l’organisateur'}</strong> lance le tournoi{dots}
          </div>
        )}
      </div>
    </>
  )
}

function seatLabel(p: TournamentPlayer, playerId: string) {
  return p.id === playerId ? `${p.name} (toi)` : p.name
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
        ? `C’est parti : ${STAGE_LABEL[next.stage].toLowerCase()} contre ${opponent} !`
        : `${STAGE_LABEL[next.stage]} contre ${opponent} dans ${seconds ?? '…'} s`
    tone = 'yellow-note'
  } else {
    const last = [...t.matches].reverse().find((m) => m.status === 'done' && m.players.includes(playerId))
    if (!last) text = 'Ton premier match arrive…'
    else if (last.stage === 'petite-finale') text = last.winner === playerId ? 'Tu finis 3e ! On attend la finale…' : 'Tu finis 4e. On attend la finale…'
    else if (last.winner === playerId) text = 'Qualifié ! En attente de ton prochain adversaire…'
    else if (last.stage === 'demi') text = 'Direction la petite finale ! En attente de ton adversaire…'
    else {
      text = `Éliminé en ${STAGE_LABEL[last.stage].toLowerCase()}. Suis la suite au tableau !`
      tone = 'pink'
    }
  }

  return (
    <div className={`sticky t-status ${tone}`} aria-live="polite">
      {text}
    </div>
  )
}

function Podium({
  t,
  playerId,
  isHost,
  onReset,
  onLeave,
}: {
  t: ClientTournamentState
  playerId: string
  isHost: boolean
  onReset: () => void
  onLeave: () => void
}) {
  const name = (id: string | undefined) => t.players.find((p) => p.id === id)?.name ?? '—'
  const steps = [
    { place: 2, id: t.podium[1] },
    { place: 1, id: t.podium[0] },
    { place: 3, id: t.podium[2] },
  ]
  const mine = t.podium.indexOf(playerId)

  return (
    <section className="t-podium">
      <h2 className="t-podium-title">{mine === 0 ? 'Tu remportes le tournoi !' : 'Fin du tournoi !'}</h2>
      <div className="t-steps">
        {steps.map(({ place, id }) => (
          <div key={place} className={`t-step t-step-${place} ${id === playerId ? 'me' : ''}`}>
            <span className="t-step-name">{name(id)}</span>
            <div className="t-step-block">{place}</div>
          </div>
        ))}
      </div>
      <div className="over-actions">
        {isHost ? (
          <button className="btn btn-green" onClick={onReset}>
            Nouveau tournoi
          </button>
        ) : (
          <span className="t-start-hint">L’organisateur peut relancer un tournoi.</span>
        )}
        <button className="btn" onClick={onLeave}>
          Quitter
        </button>
      </div>
    </section>
  )
}

function Bracket({ t, playerId, onWatch }: { t: ClientTournamentState; playerId: string; onWatch: (matchId: number) => void }) {
  const busy = t.matches.some((m) => m.status === 'playing' && m.players.includes(playerId))
  const byStage = (stage: BracketMatch['stage']) => t.matches.filter((m) => m.stage === stage)
  const finals = [...byStage('finale'), ...byStage('petite-finale')]
  const columns = [
    { title: 'Quarts', matches: byStage('quart') },
    { title: 'Demies', matches: byStage('demi') },
    { title: 'Finales', matches: finals },
  ].filter((c) => c.matches.length > 0)

  return (
    <Chalkboard className="t-board">
      <h3 className="t-board-title">Tableau du tournoi</h3>
      <div className="t-bracket" style={{ '--cols': columns.length } as CSSProperties}>
        {columns.map((col) => (
          <div key={col.title} className="t-col">
            <span className="t-col-title">{col.title}</span>
            <div className="t-col-matches">
              {col.matches.map((m) => (
                <MatchCard
                  key={m.id}
                  t={t}
                  match={m}
                  playerId={playerId}
                  labelled={col.title === 'Finales'}
                  onWatch={!busy && m.status === 'playing' && !m.players.includes(playerId) ? () => onWatch(m.id) : null}
                />
              ))}
            </div>
          </div>
        ))}
      </div>
    </Chalkboard>
  )
}

function MatchCard({
  t,
  match,
  playerId,
  labelled,
  onWatch,
}: {
  t: ClientTournamentState
  match: BracketMatch
  playerId: string
  labelled: boolean
  onWatch: (() => void) | null
}) {
  const mine = match.players.includes(playerId)
  const watchers = match.status === 'playing' ? watcherNames(t, match.id) : []
  return (
    <div className={`t-match ${match.status} ${mine ? 'mine' : ''} ${match.stage === 'finale' ? 'final' : ''}`}>
      {labelled && <span className="t-match-stage">{STAGE_LABEL[match.stage]}</span>}
      {match.players.map((id, side) => (
        <PlayerLine key={side} t={t} match={match} id={id} side={side as 0 | 1} me={id === playerId} />
      ))}
      <div className="t-match-foot">
        <MatchStatus t={t} match={match} />
        <Watchers names={watchers} />
        {onWatch && (
          <button className="t-watch-btn" onClick={onWatch}>
            Regarder
          </button>
        )}
      </div>
    </div>
  )
}

function PlayerLine({ t, match, id, side, me }: { t: ClientTournamentState; match: BracketMatch; id: string | null; side: 0 | 1; me: boolean }) {
  const player = t.players.find((p) => p.id === id)
  const decided = match.status === 'done'
  const state = !decided || id === null ? '' : match.winner === id ? 'won' : 'lost'
  const label = player ? player.name : match.bye || (decided && id === null) ? 'exempt' : '?'
  return (
    <div className={`t-line ${state} ${me ? 'me' : ''} ${player?.out ? 'out' : ''} ${id === null ? 'empty' : ''}`}>
      <span className="t-line-name">
        {label}
        {player && !player.connected && !player.out && <small className="t-offline"> (déconnecté)</small>}
      </span>
      <Score match={match} side={side} />
    </div>
  )
}

function Score({ match, side }: { match: BracketMatch; side: 0 | 1 }) {
  const live = match.live
  if (!live) return null
  if (live.stocks && (live.phase === 'fight' || live.phase === 'over' || match.status === 'done')) {
    return <span className="t-score hearts">{'♥'.repeat(live.stocks[side])}</span>
  }
  if (match.status === 'done') return null
  return <span className="t-score stars">{'★'.repeat(live.rpsWins[side])}</span>
}

function MatchStatus({ t, match }: { t: ClientTournamentState; match: BracketMatch }) {
  const seconds = useCountdown(match.status === 'ready' ? startsAt(t, match) : null)
  let text = ''
  if (match.status === 'ready') text = seconds ? `commence dans ${seconds} s` : 'ça commence !'
  else if (match.status === 'playing') {
    const phase = match.live?.phase
    text = phase === 'fight' ? 'combat en cours' : phase === 'fight-intro' ? 'prêts au combat' : phase === 'over' ? 'terminé' : 'chifoumi en cours'
  } else if (match.status === 'done') {
    text = match.forfeit ? 'forfait' : match.bye ? 'qualifié d’office' : match.timeUp ? 'gagné aux points' : ''
  }
  if (!text) return null
  return <span className={`t-match-status ${match.status === 'playing' ? 'live' : ''}`}>{text}</span>
}

export function watcherNames(t: ClientTournamentState, matchId: number): string[] {
  return t.players.filter((p) => p.watching === matchId && !p.out).map((p) => p.name)
}
