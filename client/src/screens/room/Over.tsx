import { useEffect, useState } from 'react'
import type { RoomState } from '../../../../shared/protocol'
import type { Players, TournamentMatchInfo } from '../RoomScreen'
import type { Stage } from '../../../../shared/protocol'
import { SIDE_CSS } from '../../game/colors'
import { VICTORY, VictoryStage } from './VictoryStage'
import './over.css'
import { t } from '../../i18n'

interface Props {
  state: RoomState
  players: Players
  tournament?: TournamentMatchInfo
  onRematch: () => void
  onLeave: () => void
}

const note = (stage: Stage, won: boolean) => t(`over.${stage}.${won ? 'win' : 'lose'}`)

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
        <span className="over-kicker">{won ? t('over.win') : t('over.lose')}</span>
        <span className="over-winner">{winner.name}</span>
        <span className="over-sub">{state.timeUp ? t('over.byPoints') : t('over.wins')}</span>
      </div>

      <div className={`over-results ${showResults ? 'shown' : ''}`}>
        <div className="over-card notebook">
          {won ? (
            <>
              <span className="grade">20/20</span>
              <span className="red-pen grade-comment">
                {tournament ? note(tournament.stage, true) : t('over.good')}
              </span>
            </>
          ) : (
            <>
              <span className="grade grade-low">8/20</span>
              <span className="red-pen grade-comment">
                {tournament ? note(tournament.stage, false) : t('over.bad')}
              </span>
            </>
          )}
        </div>
        <div className="over-actions">
          {tournament ? (
            <button className="btn btn-yellow" onClick={tournament.onBack}>
              {t('over.board')}
            </button>
          ) : (
            <>
              <button className="btn btn-green" onClick={onRematch} disabled={me.wantsRematch}>
                {me.wantsRematch ? t('over.rematchAsked') : t('over.rematch')}
              </button>
              <button className="btn" onClick={onLeave}>
                {t('over.quit')}
              </button>
            </>
          )}
        </div>
        {!tournament && opponent.wantsRematch && !me.wantsRematch && (
          <div className="sticky pink over-banner">{t('over.wantsRematch', { name: opponent.name })}</div>
        )}
      </div>
    </div>
  )
}
