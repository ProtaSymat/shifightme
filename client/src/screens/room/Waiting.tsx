import type { PublicPlayer } from '../../../../shared/protocol'
import { Chalkboard, SchoolDesk } from '../../components/Classroom'
import { useTicker } from './hooks'

interface Props {
  code: string
  me: PublicPlayer
  onAddBot: () => void
}

export function Waiting({ code, me, onAddBot }: Props) {
  const link = `${location.origin}${location.pathname}?room=${code}`
  const dots = '.'.repeat((useTicker(400) % 3) + 1)

  return (
    <>
      <Chalkboard>
        <div className="board-center">
          <h3>Salle n°</h3>
          <div className="chalk-code boil">{code}</div>
          <p className="chalk-line">
            On attend un camarade<span className="dots">{dots}</span>
          </p>
          <p className="chalk-small">Donne-lui le code, ou envoie-lui le lien :</p>
          <div className="link-row">
            <code>{link}</code>
            <button className="btn btn-small" onClick={() => navigator.clipboard?.writeText(link)}>
              Copier le lien
            </button>
          </div>
        </div>
      </Chalkboard>

      <div className="desks">
        <SchoolDesk label={`${me.name} (toi)`} />
        <SchoolDesk label="Place libre" empty>
          {import.meta.env.DEV && (
            <button className="sticky bot-note" onClick={onAddBot}>
              Appeler un bot
              <br />
              <small>(pour tester)</small>
            </button>
          )}
        </SchoolDesk>
      </div>
    </>
  )
}
