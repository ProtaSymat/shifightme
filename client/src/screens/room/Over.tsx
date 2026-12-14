import { useEffect, useState } from 'react'
import type { RoomState } from '../../../../shared/protocol'
import type { Players } from '../RoomScreen'
import { SIDE_CSS } from '../../game/colors'
import { VICTORY, VictoryStage } from './VictoryStage'
import './over.css'

interface Props {
  state: RoomState
  players: Players
  onRematch: () => void
  onLeave: () => void
}

export function Over({ state, players, onRematch, onLeave }: Props) {
  const { me, opponent } = players
  const won = state.winner === me.slot
  const winner = won ? me : opponent
  const loser = won ? opponent : me
  const elements = state.fight?.elements
  const [showResults, setShowResults] = useState(false)

  useEffect(() => {
    const t = setTimeout(() => setShowResults(true), VICTORY.results)
    return () => clearTimeout(t)
  }, [])

  return (
    <div className="over-screen">
      {elements && (
        <VictoryStage
          winner={elements[winner.slot]}
          loser={elements[loser.slot]}
          color={won ? SIDE_CSS.me : SIDE_CSS.them}
          won={won}
        />
      )}

      <div className="over-title">
        <span className="over-kicker">{won ? 'Victoire !' : 'Défaite…'}</span>
        <span className="over-winner">{winner.name}</span>
        <span className="over-sub">remporte le combat</span>
      </div>

      <div className={`over-results ${showResults ? 'shown' : ''}`}>
        <div className="over-card notebook">
          {won ? (
            <>
              <span className="grade">20/20</span>
              <span className="red-pen grade-comment">Bravo, excellent travail !</span>
            </>
          ) : (
            <>
              <span className="grade grade-low">8/20</span>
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
          <div className="sticky pink over-banner">{opponent.name} veut sa revanche !</div>
        )}
      </div>
    </div>
  )
}
