import type { PublicPlayer } from '../../../../shared/protocol'
import type { BotLevel } from '../../../../shared/rules'
import { Chalkboard, SchoolDesk } from '../../components/Classroom'
import { useTicker } from './hooks'
import { IS_TOUCH } from '../../device'

interface Props {
  code: string
  me: PublicPlayer
  onAddBot: (level: BotLevel) => void
}

export function Waiting({ code, me, onAddBot }: Props) {
  const dots = '.'.repeat((useTicker(400) % 3) + 1)

  return (
    <>
      <Chalkboard className="waiting-board">
        <div className="board-center">
          <h3>Salle n°</h3>
          <div className="chalk-code">{code}</div>
          <p className="chalk-line">
            On attend un camarade<span className="dots">{dots}</span>
          </p>
          <p className="chalk-small">Donne-lui le code, ou envoie-lui le lien :</p>
          <InviteLink code={code} text={`Viens te battre ! Salle ${code}`} />
        </div>
      </Chalkboard>

      <div className="desks">
        <SchoolDesk label={`${me.name} (toi)`} />
        <SchoolDesk label="Place libre" empty>
          <div className="bot-notes">
            <span className="bot-title">Pas de camarade ? Défie un bot :</span>
            <button className="sticky bot-note bot-easy" onClick={() => onAddBot('debutant')}>
              Débutant
              <br />
              <small>pour s'échauffer</small>
            </button>
            <button className="sticky bot-note bot-hard" onClick={() => onAddBot('expert')}>
              Expert
              <br />
              <small>sans pitié</small>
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
          Partager le lien
        </button>
      ) : (
        <button className="btn btn-small" onClick={() => navigator.clipboard?.writeText(link)}>
          Copier le lien
        </button>
      )}
    </div>
  )
}
