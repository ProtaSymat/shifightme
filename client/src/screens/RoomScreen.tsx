import type { PublicPlayer, Stage } from '../../../shared/protocol'
import type { ClientRoomState } from '../net/useRoom'
import { STAGE_LABEL } from './tournament/view'
import { FightClock } from './room/FightClock'
import { EmoteBurst } from '../components/Emotes'
import { Watchers } from '../components/Watchers'
import { otherSlot, type BotLevel, type Element, type MapChoice, type Slot } from '../../../shared/rules'
import { Classroom } from '../components/Classroom'
import { FightIntro } from './room/FightIntro'
import { Over } from './room/Over'
import { Rps } from './room/Rps'
import { Waiting } from './room/Waiting'
import { FightView, loadFightGame } from './FightView'
import { leaveLandscape } from '../device'
import { useEffect } from 'react'
import './screens.css'
import { t, tServer } from '../i18n'

export interface TournamentMatchInfo {
  stage: Stage
  watchers: string[]
  onBack: () => void
}

interface Props {
  state: ClientRoomState
  mySlot: Slot
  tournament?: TournamentMatchInfo
  connected: boolean
  error: string | null
  onChoose: (element: Element) => void
  onFightReady: () => void
  onRematch: () => void
  onLeave: () => void
  onAddBot: (level: BotLevel) => void
  onMap: (map: MapChoice) => void
}

export interface Players {
  me: PublicPlayer
  opponent: PublicPlayer
}

export function RoomScreen({ state, mySlot, tournament, connected, error, onChoose, onFightReady, onRematch, onLeave, onAddBot, onMap }: Props) {
  const title = tournament ? STAGE_LABEL[tournament.stage] : t('room.title', { code: state.code })
  const preload = state.phase === 'rps' || state.phase === 'rps-reveal' || state.phase === 'fight-intro'
  useEffect(() => {
    if (preload) void loadFightGame()
  }, [preload])

  const fighting = state.phase === 'fight' || state.phase === 'fight-intro'
  useEffect(() => {
    if (!fighting) leaveLandscape()
  }, [fighting])

  const me = state.players.find((p) => p.slot === mySlot)
  const opponent = state.players.find((p) => p.slot === otherSlot(mySlot))
  const opponentGone = opponent && !opponent.connected

  if (state.phase === 'fight' && state.fight) {
    return (
      <div className="fight">
        {opponentGone && <div className="sticky pink fight-banner">{t('common.lostWith', { name: opponent?.name ?? '' })}</div>}
        {state.timeUp && <div className="sticky fight-banner">{t('common.timeUp')}</div>}
        {tournament && <FightClock deadlineAt={state.winner === null ? state.deadlineAt : null} />}
        {tournament && <Watchers names={tournament.watchers} className="fight-watchers" />}
        {tournament && <EmoteBurst />}
        <FightView initialState={state} mySlot={mySlot} ultsLeft={state.fight.ultsLeft[mySlot]} />
      </div>
    )
  }

  const players = me && opponent ? { me, opponent } : null

  const fullscreen =
    state.phase === 'rps' || state.phase === 'rps-reveal' || state.phase === 'fight-intro' || state.phase === 'over'
  if (fullscreen && players) {
    return (
      <>
        {state.phase === 'over' ? (
          <Over state={state} players={players} tournament={tournament} onRematch={onRematch} onLeave={onLeave} />
        ) : state.phase === 'fight-intro' ? (
          <FightIntro state={state} players={players} onReady={onFightReady} />
        ) : (
          <Rps state={state} players={players} onChoose={onChoose} />
        )}
        <header className="rps-room-header">
          <span className="rps-room-code">{title}</span>
          {tournament && <Watchers names={tournament.watchers} />}
          {tournament && <EmoteBurst />}
          {tournament && state.phase === 'over' ? (
            <button className="btn btn-small" onClick={tournament.onBack}>
              {t('room.board')}
            </button>
          ) : (
            <button className="btn btn-small" onClick={onLeave}>
              {t('common.leave')}
            </button>
          )}
        </header>
        {!connected && <div className="sticky pink rps-room-banner">{t('common.lost')}</div>}
        {opponentGone && (
          <div className="sticky pink rps-room-banner">{t('common.lostWith', { name: opponent.name })}</div>
        )}
        {error && <p className="error rps-room-banner">{tServer(error)}</p>}
      </>
    )
  }

  return (
    <Classroom>
      <main className="room-main">
        <header className="room-header">
          <span className="label-card room-tag">{t('room.title', { code: state.code })}</span>
          <button className="btn btn-small" onClick={onLeave}>
            {t('common.leave')}
          </button>
        </header>

        {!connected && <div className="sticky pink banner">{t('common.lost')}</div>}
        {opponentGone && (
          <div className="sticky pink banner">{t('common.lostWith', { name: opponent.name })}</div>
        )}

        {state.phase === 'waiting' && me && <Waiting code={state.code} me={me} map={state.mapChoice ?? 'montagnes'} onAddBot={onAddBot} onMap={onMap} />}

        {error && <p className="error">{tServer(error)}</p>}
      </main>
    </Classroom>
  )
}
