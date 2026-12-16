import { sfx } from '../../audio/sfx'
import { useEffect, useState } from 'react'
import { FIGHTER_STATS } from '../../../../shared/fighters'
import type { PublicPlayer } from '../../../../shared/protocol'
import type { ClientRoomState } from '../../net/useRoom'
import { BONUS_ULTS, FIGHT_COUNTDOWN_MS, FIGHT_STOCKS, otherSlot, type Element } from '../../../../shared/rules'
import { Doodle } from '../../components/Doodle'
import { ELEMENT_INFO } from '../../elements'
import type { Players } from '../RoomScreen'
import { useCountdown, useTicker } from './hooks'
import { HandIcon } from './rps/HandIcon'
import { IntroStage } from './rps/IntroStage'
import { IS_TOUCH, NEEDS_HOME_SCREEN, enterLandscape } from '../../device'
import './intro.css'
import { t } from '../../i18n'
import { Rich } from '../../i18n/Rich'

interface Props {
  state: ClientRoomState
  players: Players
  onReady: () => void
}

const COUNT_STEP_MS = FIGHT_COUNTDOWN_MS / 4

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
  const autoStart = useCountdown(bothReady ? null : state.deadlineAt)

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
      <IntroStage mine={mine} theirs={theirs} iWon={iWon} bots={{ me: me.bot, opponent: opponent.bot }} />

      <header className="intro-title">
        <h1>{t('intro.title')}</h1>
        <p>
          {iWon ? t('intro.youWon') : t('intro.theyWon', { name: opponent.name })}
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
          <Rich k="intro.goal" params={{ n: FIGHT_STOCKS }} />
        </p>
        {IS_TOUCH ? <TouchHelp /> : (
        <ul className="intro-keys">
            <li>
              <kbd>←</kbd>
              <kbd>↑</kbd>
              <kbd>↓</kbd>
              <kbd>→</kbd> {t('intro.move')}
            </li>
            <li>
              <kbd>J</kbd> {t('intro.attack')} <small>{t('intro.attackHold')}</small>
            </li>
            <li>
              <kbd>I</kbd> {t('intro.special')}
            </li>
            <li>
              <kbd>K</kbd> {t('intro.ult')}
            </li>
            <li>
              <kbd>L</kbd> {t('intro.shield')}
            </li>
            <li>
              <kbd>U</kbd> {t('intro.grab')}
            </li>
          </ul>
        )}
        <button className={`intro-ready ${me.fightReady ? 'done' : ''}`} disabled={me.fightReady} onClick={onReady}>
          {me.fightReady ? t('intro.readyDone') : t('intro.ready')}
        </button>
        {NEEDS_HOME_SCREEN && <p className="intro-home-screen">{t('fight.homeScreen')}</p>}
        <p className="intro-wait">
          {me.fightReady ? (opponent.fightReady ? t('intro.go') : t('intro.waitFor', { name: opponent.name })) : IS_TOUCH ? '' : t('intro.enter')}
          {autoStart !== null && <small className="intro-auto">{t('intro.auto', { n: autoStart })}</small>}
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
        <span className="tchip stick" /> {t('intro.move')}
      </li>
      <li>
        <span className="tchip">↑</span> {t('intro.jump')}
      </li>
      <li>
        <span className="tchip gold">✸</span> {t('intro.attack')} <small>{t('intro.attackHold')}</small>
      </li>
      <li>
        <span className="tchip blue">◯</span> {t('intro.shield')}
      </li>
      <li>
        <span className="tchip">✋</span> {t('intro.grab')}
      </li>
      <li>
        <span className="tchip green">⚡</span> {t('intro.special')}
      </li>
      <li>
        <span className="tchip dark">★</span> {t('intro.ult')}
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
      <p className={`intro-plays ${!mine && player.name.length > 12 ? 'long' : ''}`}>
        {mine ? t('intro.youPlay') : t('intro.theyPlay', { name: player.name })}
      </p>
      <div className="intro-fighter">
        <Doodle element={element} height={180} mirrored={!mine} />
        {player.fightReady && <span className="intro-ready-badge">{t('common.ready')}</span>}
      </div>
      <h2 className="intro-element">{info.label}</h2>
      <p className="intro-origin">
        <HandIcon element={element} mirrored={!mine} />
        <span>
          {mine ? t('intro.myOrigin') : t('intro.theirOrigin')}
        </span>
      </p>

      <div className="intro-card">
        <p className="intro-stats">
          <span>{t('intro.jumps', { n: 1 + stats.airJumps })}</span>
        </p>
        <p className="intro-ult">
          <strong>{info.special}</strong>
          <span className="intro-ult-help">{info.specialHelp}</span>
        </p>
        <p className="intro-ult">
          <strong>
            {t('intro.ultLine', { name: info.ult })} <span>×{ults}</span>
          </strong>
          <span className="intro-ult-help">{info.ultHelp}</span>
        </p>
        {bonus && (
          <p className="intro-bonus">
            {t('intro.bonus', { n: BONUS_ULTS })}
          </p>
        )}
      </div>
    </section>
  )
}

function Countdown() {
  const [start] = useState(() => performance.now())
  useTicker(100)
  const step = Math.min(3, Math.floor((performance.now() - start) / COUNT_STEP_MS))
  const label = step < 3 ? String(3 - step) : t('fight.go')
  useEffect(() => sfx.countdown(step === 3), [step])
  return (
    <div className="intro-countdown" aria-live="assertive">
      <span key={label} className={step === 3 ? 'go' : ''}>
        {label}
      </span>
    </div>
  )
}
