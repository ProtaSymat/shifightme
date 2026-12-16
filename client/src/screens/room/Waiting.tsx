import type { PublicPlayer } from '../../../../shared/protocol'
import type { BotLevel, MapChoice } from '../../../../shared/rules'
import { Chalkboard, SchoolDesk } from '../../components/Classroom'
import { MapPicker } from '../../components/MapPicker'
import { useTicker } from './hooks'
import { IS_TOUCH } from '../../device'
import { t } from '../../i18n'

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
      <Chalkboard className="waiting-board">
        <div className="board-center">
          <h3>Salle n°</h3>
          <div className="chalk-code">{code}</div>
          <p className="chalk-line">
            {t('room.waiting')}<span className="dots">{dots}</span>
          </p>
          <p className="chalk-small">{t('room.giveCode')}</p>
          <InviteLink code={code} text={t('room.shareText', { code })} />
          <MapPicker value={map} editable onChange={onMap} compact />
        </div>
      </Chalkboard>

      <div className="desks">
        <SchoolDesk label={t('common.you', { name: me.name })} />
        <SchoolDesk label={t('common.freeSeat')} empty>
          <div className="bot-notes">
            <span className="bot-title">{t('room.botTitle')}</span>
            <button className="sticky bot-note bot-easy" onClick={() => onAddBot('debutant')}>
              {t('common.easy')}
              <br />
              <small>{t('room.easyHint')}</small>
            </button>
            <button className="sticky bot-note bot-hard" onClick={() => onAddBot('expert')}>
              {t('common.hard')}
              <br />
              <small>{t('room.hardHint')}</small>
            </button>
          </div>
        </SchoolDesk>
      </div>
    </>
  )
}

export function InviteLink({ code, text }: { code: string; text: string }) {
  const link = `${location.origin}${location.pathname}?room=${code}`
  return (
    <div className="link-row">
      <code>{link}</code>
      {IS_TOUCH && navigator.share ? (
        <button className="btn btn-small" onClick={() => navigator.share({ title: 'Chifoumi', text, url: link }).catch(() => {})}>
          {t('room.share')}
        </button>
      ) : (
        <button className="btn btn-small" onClick={() => navigator.clipboard?.writeText(link)}>
          {t('room.copy')}
        </button>
      )}
    </div>
  )
}
