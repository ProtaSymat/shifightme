import type { RoomState } from '../../../../shared/protocol'
import { BONUS_ULTS, FIGHT_INTRO_DURATION_MS, otherSlot } from '../../../../shared/rules'
import { Chalkboard } from '../../components/Classroom'
import { Doodle } from '../../components/Doodle'
import { ELEMENT_INFO } from '../../elements'
import type { Players } from '../RoomScreen'
import { useCountdown } from './hooks'

export function FightIntro({ state, players }: { state: RoomState; players: Players }) {
  const fight = state.fight!
  const { me, opponent } = players
  const seconds = useCountdown(FIGHT_INTRO_DURATION_MS)
  const mine = fight.elements[me.slot]
  const theirs = fight.elements[otherSlot(me.slot)]
  const iHaveBonus = fight.bonusSlot === me.slot
  const winnerName = iHaveBonus ? 'Tu remportes' : `${opponent.name} remporte`

  return (
    <>
      <Chalkboard>
        <div className="board-center">
          <h2>Récré : combat !</h2>
          <p className="chalk-line">{winnerName} le chifoumi.</p>
          <div key={seconds} className="chalk-countdown pop-in">
            {seconds > 0 ? seconds : 'GO !'}
          </div>
        </div>
      </Chalkboard>

      <div className="desk vs-desk">
        <Fighter name={`${me.name} (toi)`} element={mine} bonus={iHaveBonus} />
        <span className="vs boil">VS</span>
        <Fighter name={opponent.name} element={theirs} bonus={!iHaveBonus} mirrored />
      </div>

      <div className="intro-notes">
        <div className="sticky">
          <strong>
            Ton ult : {ELEMENT_INFO[mine].ult} ({fight.ultsLeft[me.slot]}×)
          </strong>
          <p>Elle {ELEMENT_INFO[mine].ultHelp}.</p>
          <p>Pousse ton adversaire hors des crayons !</p>
        </div>
        <div className="sticky blue" style={{ ['--tilt' as string]: '-2deg' }}>
          <strong>Touches</strong>
          <ul>
            <li>← → ou Q / D : bouger</li>
            <li>↑, Z ou Espace : sauter (deux fois)</li>
            <li>↓ ou S : descendre, tomber vite</li>
            <li>J : attaque — K : ult</li>
          </ul>
        </div>
      </div>
    </>
  )
}

function Fighter({ name, element, bonus, mirrored }: { name: string; element: Parameters<typeof Doodle>[0]['element']; bonus: boolean; mirrored?: boolean }) {
  return (
    <div className="vs-fighter">
      <div className="pop-in">
        <Doodle element={element} height={150} mirrored={mirrored} />
      </div>
      <span className="label-card vs-name">
        {name} · {ELEMENT_INFO[element].label}
      </span>
      {bonus && (
        <span className="bon-point pop-in">
          <span>★ Bon point ★</span>
          <small>+{BONUS_ULTS} ult</small>
        </span>
      )}
    </div>
  )
}
