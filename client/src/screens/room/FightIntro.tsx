import { sfx } from '../../audio/sfx'
import { useEffect, useState } from 'react'
import { FIGHTER_STATS } from '../../../../shared/fighters'
import type { PublicPlayer, RoomState } from '../../../../shared/protocol'
import { BONUS_ULTS, ELEMENTS, FIGHT_COUNTDOWN_MS, FIGHT_STOCKS, otherSlot, type Element } from '../../../../shared/rules'
import { Doodle } from '../../components/Doodle'
import { ELEMENT_INFO } from '../../elements'
import type { Players } from '../RoomScreen'
import { useTicker } from './hooks'
import { HandIcon } from './rps/HandIcon'
import { IntroStage } from './rps/IntroStage'
import { IS_TOUCH, enterLandscape } from '../../device'
import './intro.css'

interface Props {
  state: RoomState
  players: Players
  onReady: () => void
}

const COUNT_STEP_MS = FIGHT_COUNTDOWN_MS / 4

function rank(element: Element, value: (e: Element) => number) {
  return 1 + ELEMENTS.filter((other) => value(other) < value(element)).length
}

export function FightIntro({ state, players, onReady: sendReady }: Props) {
  const onReady = () => {
    enterLandscape()
    sendReady()
  }
  const fight = state.fight!
  const { me, opponent } = players
  const mine = fight.elements[me.slot]
  const theirs = fight.elements[otherSlot(me.slot)]
  const iWon = fight.bonusSlot === me.slot
  const bothReady = me.fightReady && opponent.fightReady

  useEffect(() => {
    if (me.fightReady) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter') sendReady()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [me.fightReady, sendReady])

  return (
    <div className="intro-screen">
      <IntroStage mine={mine} theirs={theirs} iWon={iWon} />

      <header className="intro-title">
        <h1>Combat !</h1>
        <p>
          {iWon ? 'Tu as gagné le chifoumi' : `${opponent.name} a gagné le chifoumi`} : chacun se bat avec sa
          dernière main.
        </p>
      </header>

      <FighterPanel who="me" player={me} element={mine} ults={fight.ultsLeft[me.slot]} bonus={iWon} />
      <FighterPanel
        who="opponent"
        player={opponent}
        element={theirs}
        ults={fight.ultsLeft[opponent.slot]}
        bonus={!iWon}
      />

      <footer className="intro-bottom">
        <p className="intro-goal">
          Pousse ton adversaire hors des crayons. <strong>{FIGHT_STOCKS} vies</strong> chacun.
        </p>
        {IS_TOUCH ? <TouchHelp /> : (
        <ul className="intro-keys">
            <li>
              <kbd>←</kbd>
              <kbd>→</kbd> bouger
            </li>
            <li>
              <kbd>↑</kbd>
              <kbd>␣</kbd> sauter
            </li>
            <li>
              <kbd>↓</kbd> descendre
            </li>
            <li>
              <kbd>J</kbd> attaque
            </li>
            <li>
              <kbd>↑</kbd>/<kbd>↓</kbd>+<kbd>J</kbd> coup haut / bas
            </li>
            <li>
              <kbd>I</kbd> spécial
            </li>
            <li>
              <kbd>K</kbd> ult
            </li>
            <li>
              <kbd>L</kbd> bouclier
            </li>
            <li>
              <kbd>U</kbd> attraper
            </li>
          </ul>
        )}
        <button className={`intro-ready ${me.fightReady ? 'done' : ''}`} disabled={me.fightReady} onClick={onReady}>
          {me.fightReady ? 'Prêt ✓' : 'Je suis prêt !'}
        </button>
        <p className="intro-wait">
          {me.fightReady
            ? opponent.fightReady
              ? 'C’est parti !'
              : `On attend ${opponent.name}…`
            : IS_TOUCH
              ? ''
              : 'ou appuie sur Entrée'}
        </p>
      </footer>

      {bothReady && <Countdown />}
    </div>
  )
}

function TouchHelp() {
  return (
    <ul className="intro-keys intro-touch">
      <li>
        <span className="tchip stick" /> bouger, viser
      </li>
      <li>
        <span className="tchip">↑</span> saut
      </li>
      <li>
        <span className="tchip gold">✸</span> coup (+ joystick ↑ / ↓)
      </li>
      <li>
        <span className="tchip blue">◯</span> bouclier (maintenir)
      </li>
      <li>
        <span className="tchip">✋</span> prise, puis joystick : lancer
      </li>
      <li>
        <span className="tchip green">⚡</span> spécial
      </li>
      <li>
        <span className="tchip dark">★</span> ult
      </li>
    </ul>
  )
}

interface PanelProps {
  who: 'me' | 'opponent'
  player: PublicPlayer
  element: Element
  ults: number
  bonus: boolean
}

function FighterPanel({ who, player, element, ults, bonus }: PanelProps) {
  const info = ELEMENT_INFO[element]
  const stats = FIGHTER_STATS[element]
  const color = `#${info.color.toString(16).padStart(6, '0')}`
  const mine = who === 'me'

  return (
    <section className={`intro-side intro-side-${who}`} style={{ ['--el' as string]: color }}>
      <p className="intro-plays">{mine ? 'Tu joues' : `${player.name} joue`}</p>
      <div className="intro-fighter">
        <Doodle element={element} height={180} mirrored={!mine} />
        {player.fightReady && <span className="intro-ready-badge">Prêt !</span>}
      </div>
      <h2 className="intro-element">{info.label}</h2>
      <p className="intro-origin">
        <HandIcon element={element} mirrored={!mine} />
        <span>
          {mine ? 'Ta' : 'Sa'} dernière main devient {mine ? 'ton' : 'son'} combattant
        </span>
      </p>

      <div className="intro-card">
        <dl className="intro-stats">
          <dt>Vitesse</dt>
          <dd>
            <Pips value={rank(element, (e) => FIGHTER_STATS[e].runSpeed)} />
          </dd>
          <dt>Poids</dt>
          <dd>
            <Pips value={rank(element, (e) => FIGHTER_STATS[e].weight)} />
          </dd>
          <dt>Sauts</dt>
          <dd>{1 + stats.airJumps} d’affilée</dd>
        </dl>
        <p className="intro-ult intro-special">
          <strong>Spécial : {info.special}</strong>
          <span className="intro-ult-help">{info.specialHelp}.</span>
        </p>
        <p className="intro-ult">
          <strong>
            Ult : {info.ult} <span>×{ults}</span>
          </strong>
          <span className="intro-ult-help">Elle {info.ultHelp}.</span>
        </p>
        {bonus && (
          <p className="intro-bonus">
            ★ Bon point du chifoumi : +{BONUS_ULTS} ult
          </p>
        )}
      </div>
    </section>
  )
}

function Pips({ value }: { value: number }) {
  return (
    <span className="intro-pips" aria-label={`${value} sur 3`}>
      {[1, 2, 3].map((i) => (
        <span key={i} className={i <= value ? 'on' : ''} />
      ))}
    </span>
  )
}

function Countdown() {
  const [start] = useState(() => performance.now())
  useTicker(100)
  const step = Math.min(3, Math.floor((performance.now() - start) / COUNT_STEP_MS))
  const label = step < 3 ? String(3 - step) : 'GO !'
  useEffect(() => sfx.countdown(step === 3), [step])
  return (
    <div className="intro-countdown" aria-live="assertive">
      <span key={label} className={step === 3 ? 'go' : ''}>
        {label}
      </span>
    </div>
  )
}
