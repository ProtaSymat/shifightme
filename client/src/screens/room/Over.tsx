import type { RoomState } from '../../../../shared/protocol'
import { Chalkboard } from '../../components/Classroom'
import type { Players } from '../RoomScreen'

interface Props {
  state: RoomState
  players: Players
  onRematch: () => void
  onLeave: () => void
}

export function Over({ state, players, onRematch, onLeave }: Props) {
  const { me, opponent } = players
  const won = state.winner === me.slot

  return (
    <>
      <Chalkboard>
        <div className="board-center">
          <h2>Fin de la récré !</h2>
          <p className="chalk-line">{won ? 'Tu as gagné le combat.' : `${opponent.name} a gagné le combat.`}</p>
        </div>
      </Chalkboard>

      <div className="copy-sheet notebook pop-in">
        {won ? (
          <>
            <span className="grade boil">20/20</span>
            <span className="red-pen grade-comment">Bravo, excellent travail !</span>
          </>
        ) : (
          <>
            <span className="grade grade-low boil">8/20</span>
            <span className="red-pen grade-comment">Peut mieux faire… Revanche ?</span>
          </>
        )}
      </div>

      <div className="over-actions">
        <button className="btn btn-green" onClick={onRematch} disabled={me.wantsRematch}>
          {me.wantsRematch ? 'Revanche demandée…' : 'Revanche !'}
        </button>
        <button className="btn" onClick={onLeave}>
          Quitter la salle
        </button>
      </div>
      {opponent.wantsRematch && !me.wantsRematch && (
        <div className="sticky pink banner">{opponent.name} veut sa revanche !</div>
      )}
    </>
  )
}
