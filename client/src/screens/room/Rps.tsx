import { useState } from 'react'
import type { RoomState } from '../../../../shared/protocol'
import { ELEMENTS, RPS_WINS_TO_TAKE_BONUS, otherSlot, type Element } from '../../../../shared/rules'
import { POSES, lerpPose } from '../../art/hands'
import { Chalkboard } from '../../components/Classroom'
import { PixelHand } from '../../components/PixelHand'
import { ELEMENT_INFO } from '../../elements'
import type { Players } from '../RoomScreen'
import { useStepper, useTicker } from './hooks'

interface Props {
  state: RoomState
  players: Players
  onChoose: (element: Element) => void
}

const HAND_SCALE = 5

export function Rps({ state, players, onChoose }: Props) {
  const { me, opponent } = players
  const [chosen, setChosen] = useState<{ round: number; element: Element } | null>(null)
  const myChoice = chosen?.round === state.round ? chosen.element : null
  const revealing = state.phase === 'rps-reveal' && state.lastRound

  const choose = (element: Element) => {
    setChosen({ round: state.round, element })
    onChoose(element)
  }

  return (
    <>
      <Chalkboard>
        <div className="board-score">
          <ScoreName name={`${me.name} (toi)`} wins={me.rpsWins} />
          <div className="board-center">
            <h2>Manche {state.round}</h2>
            <span className="chalk-small">premier à {RPS_WINS_TO_TAKE_BONUS} manches</span>
          </div>
          <ScoreName name={opponent.name} wins={opponent.rpsWins} />
        </div>
      </Chalkboard>

      <div className="desk rps-desk">
        {revealing ? (
          <Reveal key={state.lastRound!.round} state={state} players={players} />
        ) : (
          <IdleHands opponentReady={opponent.hasChosen} opponentName={opponent.name} />
        )}
      </div>

      {!revealing && (
        <div className="choices">
          {ELEMENTS.map((el, i) => (
            <button
              key={el}
              className={`choice-card ${myChoice === el ? 'chosen' : ''}`}
              style={{ ['--tilt' as string]: `${(i - 1) * 2.5}deg` }}
              disabled={me.hasChosen}
              onClick={() => choose(el)}
            >
              <PixelHand pose={POSES[el]} sleeve="me" scale={2.4} />
              <span>{ELEMENT_INFO[el].label}</span>
              {myChoice === el && <span className="stamp pop-in">Choisi !</span>}
            </button>
          ))}
        </div>
      )}

      {state.history.length > 0 && <History state={state} players={players} />}
    </>
  )
}

function ScoreName({ name, wins }: { name: string; wins: number }) {
  return (
    <div className="score-name">
      <span>{name}</span>
      <span className="tally">{'|'.repeat(wins)}</span>
    </div>
  )
}

function IdleHands({ opponentReady, opponentName }: { opponentReady: boolean; opponentName: string }) {
  const tick = useTicker(300)
  const bob = tick % 2 ? -1 : 0
  return (
    <div className="hands-arena">
      <PixelHand pose={POSES.pierre} sleeve="me" scale={HAND_SCALE} dy={bob} />
      <div className="arena-middle">
        <p className="hint">Choisis ton signe en dessous !</p>
      </div>
      <div className="opponent-hand">
        <div className={`bubble ${opponentReady ? 'ready' : ''}`}>
          {opponentReady ? 'Prêt !' : `${opponentName} réfléchit${'.'.repeat((tick % 3) + 1)}`}
        </div>
        <PixelHand pose={POSES.pierre} sleeve="opponent" scale={HAND_SCALE} mirrored dy={opponentReady ? 0 : bob} />
      </div>
    </div>
  )
}

const SHAKE = [-3, -7, -4, 0]
const SYLLABLES = ['CHI…', 'FOU…', 'MI !']
const MORPH = [0.34, 0.67, 1]
const STEP_MS = 110
const SHAKE_STEPS = SHAKE.length * SYLLABLES.length
const LAST_STEP = SHAKE_STEPS + MORPH.length

function Reveal({ state, players }: { state: RoomState; players: Players }) {
  const round = state.lastRound!
  const mySlot = players.me.slot
  const mine = round.choices[mySlot]
  const theirs = round.choices[otherSlot(mySlot)]
  const step = useStepper(LAST_STEP, STEP_MS)

  const shaking = step < SHAKE_STEPS
  const dy = shaking ? SHAKE[step % SHAKE.length] : 0
  const morph = shaking ? 0 : MORPH[Math.min(step - SHAKE_STEPS, MORPH.length - 1)]
  const syllable = shaking ? Math.floor(step / SHAKE.length) : -1
  const done = step >= LAST_STEP

  const verdict =
    round.winner === null ? 'draw' : round.winner === mySlot ? 'win' : 'lose'
  const verdictText = { win: 'Gagné !', lose: 'Perdu…', draw: 'Égalité, on rejoue !' }[verdict]

  return (
    <div className="hands-arena">
      <PixelHand pose={lerpPose(POSES.pierre, POSES[mine], morph)} sleeve="me" scale={HAND_SCALE} dy={dy} />
      <div className="arena-middle">
        {syllable >= 0 && (
          <span key={syllable} className="syllable pop-in">
            {SYLLABLES[syllable]}
          </span>
        )}
        {done && (
          <span className={`verdict verdict-${verdict} pop-in`}>
            {verdict === 'win' && <span className="gold-star">★</span>}
            {verdictText}
          </span>
        )}
      </div>
      <div className="opponent-hand">
        <PixelHand pose={lerpPose(POSES.pierre, POSES[theirs], morph)} sleeve="opponent" scale={HAND_SCALE} dy={dy} mirrored />
      </div>
    </div>
  )
}

function History({ state, players }: { state: RoomState; players: Players }) {
  const rounds = state.phase === 'rps-reveal' ? state.history.slice(0, -1) : state.history
  if (rounds.length === 0) return null
  return (
    <div className="sticky blue history">
      <strong>Manches précédentes</strong>
      <ul>
        {rounds.map((r) => (
          <li key={r.round}>
            <PixelHand pose={POSES[r.choices[players.me.slot]]} sleeve="me" scale={1} />
            <span>contre</span>
            <PixelHand pose={POSES[r.choices[players.opponent.slot]]} sleeve="opponent" scale={1} mirrored />
            <span className={r.winner === players.me.slot ? 'win' : r.winner === null ? '' : 'lose'}>
              {r.winner === null ? 'égalité' : r.winner === players.me.slot ? 'gagnée' : 'perdue'}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}
