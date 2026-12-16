import { useState } from 'react'
import type { PublicPlayer } from '../../../../shared/protocol'
import type { BotLevel, MapChoice } from '../../../../shared/rules'
import { BotCard, Chalkboard, SchoolDesk } from '../../components/Classroom'
import { MapPicker } from '../../components/MapPicker'
import { useTicker } from './hooks'
import { IS_TOUCH } from '../../device'
import { t } from '../../i18n'
import { Rich } from '../../i18n/Rich'

interface Props {
  code: string
  me: PublicPlayer
  map: MapChoice
  onAddBot: (level: BotLevel) => void
  onMap: (map: MapChoice) => void
}

export function Waiting({ code, me, map, onAddBot, onMap }: Props) {
  const dots = '.'.repeat((useTicker(400) % 3) + 1)

  return (
    <>
      <Chalkboard className="room-board">
        <div className="board-split">
          <div className="board-info">
            <h3>{t('room.number')}</h3>
            <div className="chalk-code">{code}</div>
            <p className="chalk-line">
              {t('room.waiting')}
              <span className="dots">{dots}</span>
            </p>
            <p className="chalk-small">{t('room.giveCode')}</p>
            <InviteLink code={code} text={t('room.shareText', { code })} />
          </div>
          <div className="board-side">
            <MapPicker value={map} editable onChange={onMap} />
          </div>
        </div>
      </Chalkboard>

      <section className="duel-seats" aria-label={t('room.players')}>
        <div className="duel-desks">
          <SchoolDesk kind="me" name={me.name} className="duel-desk" />
          <span className="duel-vs" aria-hidden>
            VS
          </span>
          <SchoolDesk kind="free" name={t('seat.waiting')} className="duel-desk" />
        </div>
        <div className="duel-bots">
          <p className="duel-bots-title">
            <Rich k="room.botTitle" />
          </p>
          <div className="duel-bot-cards">
            <BotCard level="debutant" title={t('room.botEasy')} short={t('common.easy')} hint={t('room.easyHint')} onClick={() => onAddBot('debutant')} />
            <BotCard level="expert" title={t('room.botHard')} short={t('common.hard')} hint={t('room.hardHint')} onClick={() => onAddBot('expert')} />
          </div>
        </div>
      </section>
    </>
  )
}

export function InviteLink({ code, text }: { code: string; text: string }) {
  const [copied, setCopied] = useState(false)
  const link = `${location.origin}${location.pathname}?room=${code}`
  const canShare = IS_TOUCH && !!navigator.share
  return (
    <div className="link-row">
      <code>{link}</code>
      {canShare ? (
        <button className="btn btn-small" onClick={() => navigator.share({ title: 'Chifoumi', text, url: link }).catch(() => {})}>
          {t('room.share')}
        </button>
      ) : (
        <button
          className="btn btn-small"
          onClick={() => {
            navigator.clipboard
              ?.writeText(link)
              .then(() => {
                setCopied(true)
                setTimeout(() => setCopied(false), 1600)
              })
              .catch(() => {})
          }}
        >
          {copied ? t('room.copied') : t('room.copy')}
        </button>
      )}
    </div>
  )
}
