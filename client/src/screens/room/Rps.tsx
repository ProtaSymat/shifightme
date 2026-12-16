import { useEffect, useMemo, useState, type ReactNode } from 'react'
import type { PublicPlayer, RoomState } from '../../../../shared/protocol'
import type { ClientRoomState } from '../../net/useRoom'
import { useCountdown } from './hooks'
import { ELEMENTS, RPS_WINS_TO_TAKE_BONUS, otherSlot, type Element } from '../../../../shared/rules'
import { ELEMENT_INFO } from '../../elements'
import type { Players } from '../RoomScreen'
import { HandIcon } from './rps/HandIcon'
import { RpsStage } from './rps/RpsStage'
import { CLASH_AT, HIT_AT, SYLLABLE_AT, VERDICT_AT, type Outcome, type Reveal } from './rps/stage'
import { sfx } from '../../audio/sfx'
import './rps/rps.css'
import { t } from '../../i18n'

interface Props {
  state: ClientRoomState
  players: Players
  onChoose: (element: Element) => void
}

const SYLLABLES = ['CHI', 'FOU', 'MI !']
const VERDICT_KEY = { win: 'rps.win', lose: 'rps.lose', draw: 'rps.draw' } as const
const MARKS = [...SYLLABLE_AT, VERDICT_AT]

function useRevealStep(key: number | null) {
  const [step, setStep] = useState(0)
  useEffect(() => {
    setStep(0)
    if (key === null) return
    const timers = MARKS.map((at, i) => setTimeout(() => setStep(i + 1), at))
    return () => timers.forEach(clearTimeout)
  }, [key])
  return key === null ? 0 : step
}

function useRevealSounds(key: number | null, outcome: Outcome) {
  useEffect(() => {
    if (key === null) return
    const cues: [number, () => void][] = [
      ...SYLLABLE_AT.map((at, i): [number, () => void] => [at, () => sfx.rpsBeat(i)]),
      [CLASH_AT, () => sfx.whoosh(0.8)],
      [HIT_AT, () => sfx.rpsClash()],
      [VERDICT_AT, () => sfx.verdict(outcome)],
    ]
    const timers = cues.map(([at, fn]) => setTimeout(fn, at))
    return () => timers.forEach(clearTimeout)
  }, [key])
}

export function Rps({ state, players, onChoose }: Props) {
  const { me, opponent } = players
  const [chosen, setChosen] = useState<{ round: number; element: Element } | null>(null)
  const myChoice = chosen?.round === state.round ? chosen.element : null
  const round = state.phase === 'rps-reveal' ? state.lastRound : null

  const reveal = useMemo<Reveal | null>(
    () =>
      round && {
        mine: round.choices[me.slot],
        theirs: round.choices[otherSlot(me.slot)],
        outcome: round.winner === null ? 'draw' : round.winner === me.slot ? 'win' : 'lose',
      },
    [round?.round, me.slot],
  )
  const step = useRevealStep(round?.round ?? null)
  useRevealSounds(round?.round ?? null, reveal?.outcome ?? 'draw')
  useEffect(() => {
    if (opponent.hasChosen && !round) sfx.pop()
  }, [opponent.hasChosen, round])
  const verdictShown = step > SYLLABLE_AT.length
  const secondsLeft = useCountdown(state.phase === 'rps' && !me.hasChosen ? state.deadlineAt : null)

  const shownWins = (p: PublicPlayer) => (round && !verdictShown && round.winner === p.slot ? p.rpsWins - 1 : p.rpsWins)
  const freshStar = (p: PublicPlayer) => verdictShown && round?.winner === p.slot

  const choose = (element: Element) => {
    setChosen({ round: state.round, element })
    onChoose(element)
  }

  return (
    <div className="rps-screen">
      <RpsStage reveal={reveal} bots={{ me: me.bot, opponent: opponent.bot }} />

      <div className="rps-top">
        <PlayerTag player={me} who="me" wins={shownWins(me)} fresh={freshStar(me)} />
        <div className="rps-round">
          <span>{t('rps.round', { n: round?.round ?? state.round })}</span>
          <small>{t('rps.firstTo', { n: RPS_WINS_TO_TAKE_BONUS })}</small>
        </div>
        <PlayerTag player={opponent} who="opponent" wins={shownWins(opponent)} fresh={freshStar(opponent)}>
          {!round && (
            <span className={`rps-bubble ${opponent.hasChosen ? 'ready' : ''}`}>
              {opponent.hasChosen ? t('common.ready') : t('rps.thinking')}
            </span>
          )}
        </PlayerTag>
      </div>

      <div className="rps-center" aria-live="polite">
        {!round && (
          <span key={state.round} className="rps-banner">
            {t('rps.round', { n: state.round })}
          </span>
        )}
        {round && step > 0 && !verdictShown && (
          <span key={step} className={`rps-syllable ${step === 3 ? 'last' : ''}`}>
            {SYLLABLES[step - 1]}
          </span>
        )}
        {reveal && verdictShown && (
          <span className={`rps-verdict ${reveal.outcome}`}>{t(VERDICT_KEY[reveal.outcome])}</span>
        )}
      </div>

      <div className={`rps-bottom ${round ? 'hidden' : ''}`}>
        <p className="rps-hint">
          {myChoice ? t('rps.waitOpponent') : t('rps.choose')}
          {secondsLeft !== null && (
            <span className={`rps-timer ${secondsLeft <= 5 ? 'urgent' : ''}`}> {secondsLeft} s</span>
          )}
        </p>
        <div className="rps-cards">
          {ELEMENTS.map((el) => (
            <button
              key={el}
              className={`rps-card ${myChoice === el ? 'chosen' : ''}`}
              disabled={me.hasChosen || !!round}
              onClick={() => choose(el)}
            >
              <HandIcon element={el} />
              <span>{ELEMENT_INFO[el].label}</span>
            </button>
          ))}
        </div>
      </div>

      <History state={state} players={players} hideLast={!!round && !verdictShown} />
    </div>
  )
}

interface TagProps {
  player: PublicPlayer
  who: 'me' | 'opponent'
  wins: number
  fresh: boolean
  children?: ReactNode
}

function PlayerTag({ player, who, wins, fresh, children }: TagProps) {
  return (
    <div className={`rps-tag rps-tag-${who}`}>
      <span className={`rps-tag-name ${player.name.length > 13 ? 'long' : ''}`}>
        {who === 'me' ? t('common.you', { name: player.name }) : player.name}
      </span>
      {player.bot && <span className="rps-bot-chip">{t(player.bot === 'expert' ? 'rps.botHard' : 'rps.botEasy')}</span>}
      <span className="rps-stars" aria-label={t('rps.wins', { n: wins })}>
        {Array.from({ length: RPS_WINS_TO_TAKE_BONUS }, (_, i) => (
          <span key={i} className={`${i < wins ? 'on' : ''} ${fresh && i === wins - 1 ? 'fresh' : ''}`}>
            ★
          </span>
        ))}
      </span>
      {children}
    </div>
  )
}

function History({ state, players, hideLast }: { state: RoomState; players: Players; hideLast: boolean }) {
  const rounds = hideLast ? state.history.slice(0, -1) : state.history
  if (rounds.length === 0) return null
  const { me, opponent } = players
  return (
    <ol className="rps-history" aria-label={t('rps.history')}>
      {rounds.map((r) => {
        const result = r.winner === null ? 'draw' : r.winner === me.slot ? 'win' : 'lose'
        return (
          <li key={r.round} className={result}>
            <HandIcon element={r.choices[me.slot]} label />
            <span>vs</span>
            <HandIcon element={r.choices[opponent.slot]} label mirrored />
          </li>
        )
      })}
    </ol>
  )
}

