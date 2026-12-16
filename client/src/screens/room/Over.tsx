import { useEffect, useState } from 'react'
import type { RoomState } from '../../../../shared/protocol'
import type { Players, TournamentMatchInfo } from '../RoomScreen'
import type { Stage } from '../../../../shared/protocol'
import { SIDE_CSS } from '../../game/colors'
import { VICTORY, VictoryStage } from './VictoryStage'
import './over.css'

interface Props {
  state: RoomState
  players: Players
  tournament?: TournamentMatchInfo
  onRematch: () => void
  onLeave: () => void
}

const TOURNAMENT_NOTES: Record<Stage, [string, string]> = {
  quart: ['Qualifié pour les demies !', 'Éliminé… suis la suite au tableau'],
  demi: ['En finale !', 'Pas fini : direction la petite finale'],
  'petite-finale': ['Médaille de bronze !', '4e place, bien joué'],
  finale: ['Champion du tournoi !', 'Médaille d’argent, bravo'],
}

export function Over({ state, players, tournament, onRematch, onLeave }: Props) {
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
        <span className="over-sub">{state.timeUp ? 'remporte le combat aux points' : 'remporte le combat'}</span>
      </div>

      <div className={`over-results ${showResults ? 'shown' : ''}`}>
        <div className="over-card notebook">
          {won ? (
            <>
              <span className="grade">20/20</span>
              <span className="red-pen grade-comment">
                {tournament ? TOURNAMENT_NOTES[tournament.stage][0] : 'Bravo, excellent travail !'}
              </span>
            </>
          ) : (
            <>
              <span className="grade grade-low">8/20</span>
              <span className="red-pen grade-comment">
                {tournament ? TOURNAMENT_NOTES[tournament.stage][1] : 'Peut mieux faire… Revanche ?'}
              </span>
            </>
          )}
        </div>
        <div className="over-actions">
          {tournament ? (
            <button className="btn btn-yellow" onClick={tournament.onBack}>
              Voir le tableau
            </button>
          ) : (
            <>
              <button className="btn btn-green" onClick={onRematch} disabled={me.wantsRematch}>
                {me.wantsRematch ? 'Revanche demandée…' : 'Revanche !'}
              </button>
              <button className="btn" onClick={onLeave}>
                Quitter la salle
              </button>
            </>
          )}
        </div>
        {!tournament && opponent.wantsRematch && !me.wantsRematch && (
          <div className="sticky pink over-banner">{opponent.name} veut sa revanche !</div>
        )}
      </div>
    </div>
  )
}
