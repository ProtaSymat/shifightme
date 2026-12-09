import type { PublicPlayer, RoomState } from '../../../shared/protocol'
import { otherSlot, type Element, type Slot } from '../../../shared/rules'
import { Classroom } from '../components/Classroom'
import { FightIntro } from './room/FightIntro'
import { Over } from './room/Over'
import { Rps } from './room/Rps'
import { Waiting } from './room/Waiting'
import { FightView } from './FightView'
import './screens.css'

interface Props {
  state: RoomState
  mySlot: Slot
  connected: boolean
  error: string | null
  onChoose: (element: Element) => void
  onRematch: () => void
  onLeave: () => void
  onAddBot: () => void
}

export interface Players {
  me: PublicPlayer
  opponent: PublicPlayer
}

export function RoomScreen({ state, mySlot, connected, error, onChoose, onRematch, onLeave, onAddBot }: Props) {
  const me = state.players.find((p) => p.slot === mySlot)
  const opponent = state.players.find((p) => p.slot === otherSlot(mySlot))
  const opponentGone = opponent && !opponent.connected

  if (state.phase === 'fight' && state.fight) {
    return (
      <div className="fight">
        {opponentGone && <div className="sticky pink fight-banner">Connexion de l’adversaire perdue…</div>}
        <FightView initialState={state} mySlot={mySlot} />
      </div>
    )
  }

  const players = me && opponent ? { me, opponent } : null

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
        {(state.phase === 'rps' || state.phase === 'rps-reveal') && players && (
          <Rps state={state} players={players} onChoose={onChoose} />
        )}
        {state.phase === 'fight-intro' && players && <FightIntro state={state} players={players} />}
        {state.phase === 'over' && players && (
          <Over state={state} players={players} onRematch={onRematch} onLeave={onLeave} />
        )}

        {error && <p className="error">{error}</p>}
      </main>
    </Classroom>
  )
}
