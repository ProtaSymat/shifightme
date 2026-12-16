import { useEffect, useRef } from 'react'
import type * as Phaser from 'phaser'
import type { BracketMatch, PublicPlayer } from '../../../../shared/protocol'
import { RPS_WINS_TO_TAKE_BONUS, type Element, type Slot } from '../../../../shared/rules'
import { Chalkboard, Classroom } from '../../components/Classroom'
import { EmoteBurst, EmotePicker } from '../../components/Emotes'
import { Watchers } from '../../components/Watchers'
import { socket } from '../../net/socket'
import type { ClientRoomState } from '../../net/useRoom'
import { loadFightGame } from '../FightView'
import { FightClock } from '../room/FightClock'
import { HandIcon } from '../room/rps/HandIcon'
import { STAGE_LABEL } from './view'
import '../screens.css'
import './tournament.css'
import { t as tr } from '../../i18n'

interface Props {
  state: ClientRoomState
  match: BracketMatch
  watchers: string[]
  onStop: () => void
}

export function WatchScreen({ state, match, watchers, onStop }: Props) {
  const fighting = state.phase === 'fight' && !!state.fight
  const bar = (
    <div className="watch-bar">
      <span className="watch-title">
        {tr('watch.title')}
        <span className="watch-stage">{STAGE_LABEL[match.stage]}</span>
        <Watchers names={watchers} className="watch-eyes" />
      </span>
      <button className="btn btn-small" onClick={onStop}>
        {tr('watch.back')}
      </button>
    </div>
  )

  if (fighting) {
    return (
      <div className="fight">
        <WatchView state={state} />
        {bar}
        {state.timeUp && <div className="sticky fight-banner">{tr('common.timeUp')}</div>}
        <FightClock deadlineAt={state.winner === null ? state.deadlineAt : null} />
        <EmoteBurst />
        <EmotePicker />
      </div>
    )
  }

  const [a, b] = [0, 1].map((slot) => state.players.find((p) => p.slot === slot)) as [PublicPlayer?, PublicPlayer?]
  const winner = state.winner === null ? null : state.players.find((p) => p.slot === state.winner)
  const reveal = state.phase === 'rps-reveal' ? state.lastRound : null

  return (
    <Classroom>
      <main className="room-main tournament-main">
        {bar}
        <Chalkboard className="t-board watch-board">
          <h3 className="t-board-title">{STAGE_LABEL[match.stage]}</h3>
          <div className="watch-versus">
            <Side player={a} slot={0} reveal={reveal?.choices[0] ?? null} />
            <span className="watch-vs">{tr('watch.vs')}</span>
            <Side player={b} slot={1} reveal={reveal?.choices[1] ?? null} />
          </div>
          <p className="chalk-line watch-phase">
            {winner
              ? tr('watch.wins', { name: winner.name })
              : state.phase === 'fight-intro'
                ? tr('watch.soon')
                : reveal
                  ? reveal.winner === null
                    ? tr('watch.draw')
                    : tr('watch.roundFor', { name: state.players.find((p) => p.slot === reveal.winner)?.name ?? '?' })
                  : tr('watch.round', { n: state.round })}
          </p>
        </Chalkboard>
      </main>
      <EmoteBurst />
      <EmotePicker />
    </Classroom>
  )
}

function Side({ player, slot, reveal }: { player?: PublicPlayer; slot: Slot; reveal: Element | null }) {
  return (
    <div className={`watch-side watch-side-${slot}`}>
      <span className="watch-name">{player?.name ?? '?'}</span>
      <span className="watch-stars">
        {Array.from({ length: RPS_WINS_TO_TAKE_BONUS }, (_, i) => (
          <span key={i} className={i < (player?.rpsWins ?? 0) ? 'on' : ''}>
            ★
          </span>
        ))}
      </span>
      <span className="watch-hand">
        {reveal ? <HandIcon element={reveal} label mirrored={slot === 1} /> : player?.hasChosen ? tr('watch.chose') : tr('watch.thinking')}
      </span>
    </div>
  )
}

function WatchView({ state }: { state: ClientRoomState }) {
  const containerRef = useRef<HTMLDivElement>(null)
  const initialRef = useRef(state)

  useEffect(() => {
    let game: Phaser.Game | null = null
    let cancelled = false
    loadFightGame().then(({ createWatchGame }) => {
      if (cancelled) return
      game = createWatchGame(containerRef.current!, { socket, initialState: initialRef.current })
    })
    return () => {
      cancelled = true
      game?.destroy(true)
    }
  }, [])

  return <div ref={containerRef} style={{ width: '100%', height: '100%' }} />
}
