import type { PublicPlayer, RoomState } from '../../../shared/protocol'
import { otherSlot, type BotLevel, type Element, type Slot } from '../../../shared/rules'
import { Classroom } from '../components/Classroom'
import { FightIntro } from './room/FightIntro'
import { Over } from './room/Over'
import { Rps } from './room/Rps'
import { Waiting } from './room/Waiting'
import { FightView, loadFightGame } from './FightView'
import { leaveLandscape } from '../device'
import { useEffect } from 'react'
import './screens.css'

interface Props {
  state: RoomState
  mySlot: Slot
  connected: boolean
  error: string | null
  onChoose: (element: Element) => void
  onFightReady: () => void
  onRematch: () => void
  onLeave: () => void
  onAddBot: (level: BotLevel) => void
}

export interface Players {
  me: PublicPlayer
  opponent: PublicPlayer
}

export function RoomScreen({ state, mySlot, connected, error, onChoose, onFightReady, onRematch, onLeave, onAddBot }: Props) {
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
        {opponentGone && <div className="sticky pink fight-banner">Connexion de l’adversaire perdue…</div>}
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
          <Over state={state} players={players} onRematch={onRematch} onLeave={onLeave} />
        ) : state.phase === 'fight-intro' ? (
          <FightIntro state={state} players={players} onReady={onFightReady} />
        ) : (
          <Rps state={state} players={players} onChoose={onChoose} />
        )}
        <header className="rps-room-header">
          <span className="rps-room-code">Salle {state.code}</span>
          <button className="btn btn-small" onClick={onLeave}>
            Sortir
          </button>
        </header>
        {!connected && <div className="sticky pink rps-room-banner">Connexion perdue, on se reconnecte…</div>}
        {opponentGone && (
          <div className="sticky pink rps-room-banner">Connexion perdue avec {opponent.name}, on attend son retour…</div>
        )}
        {error && <p className="error rps-room-banner">{error}</p>}
      </>
    )
  }

  return (
    <Classroom>
      <main className="room-main">
        <header className="room-header">
          <span className="label-card room-tag">Salle {state.code}</span>
          <button className="btn btn-small" onClick={onLeave}>
            Sortir
          </button>
        </header>

        {!connected && <div className="sticky pink banner">Connexion perdue, on se reconnecte…</div>}
        {opponentGone && (
          <div className="sticky pink banner">Connexion perdue avec {opponent.name}, on attend son retour…</div>
        )}

        {state.phase === 'waiting' && me && <Waiting code={state.code} me={me} onAddBot={onAddBot} />}

        {error && <p className="error">{error}</p>}
      </main>
    </Classroom>
  )
}
