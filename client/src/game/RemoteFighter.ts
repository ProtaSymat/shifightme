import * as Phaser from 'phaser'
import type { FighterSnapshot } from '../../../shared/protocol'
import type { Element } from '../../../shared/rules'
import { ELEMENT_INFO } from '../elements'
import { Gust, flashRect, shockwave } from './effects'
import { ULTS } from '../../../shared/fighters'
import { FighterView, attackHitbox, hurtbox } from './FighterView'

const MAX_EXTRAPOLATION_MS = 100
const SNAP_DISTANCE = 250

export class RemoteFighter {
  readonly view: FighterView
  x: number
  y: number
  facing: 1 | -1
  damage = 0
  action: FighterSnapshot['action'] = 'idle'
  private target: FighterSnapshot | null = null
  private receivedAt = 0
  private lastAfterimageAt = 0
  private gusts: Gust[] = []
  private readonly color: number

  constructor(
    private readonly scene: Phaser.Scene,
    readonly element: Element,
    name: string,
    spawn: { x: number; y: number },
    facing: 1 | -1,
  ) {
    this.x = spawn.x
    this.y = spawn.y
    this.facing = facing
    this.color = ELEMENT_INFO[element].color
    this.view = new FighterView(scene, element, name, spawn.x, spawn.y, false)
  }

  get canBeHit(): boolean {
    return this.action !== 'dead' && this.action !== 'invincible'
  }

  get hurtbox(): Phaser.Geom.Rectangle {
    return hurtbox(this.element, this.x, this.y)
  }

  onSnapshot(snapshot: FighterSnapshot, now: number) {
    const previous = this.action
    this.target = snapshot
    this.receivedAt = now
    this.facing = snapshot.facing
    this.damage = snapshot.damage
    this.action = snapshot.action
    if (snapshot.action !== previous) this.onActionStart(snapshot)
  }

  update(now: number, dtMs: number) {
    const t = this.target
    if (t) {
      const ahead = Math.min(now - this.receivedAt, MAX_EXTRAPOLATION_MS) / 1000
      const tx = t.x + t.vx * ahead
      const ty = t.y + t.vy * ahead
      if (Math.hypot(tx - this.x, ty - this.y) > SNAP_DISTANCE) {
        this.x = tx
        this.y = ty
      } else {
        const k = 1 - Math.exp(-dtMs / 45)
        this.x += (tx - this.x) * k
        this.y += (ty - this.y) * k
      }
    }

    if (this.action === 'ult' && this.element === 'ciseaux' && now - this.lastAfterimageAt > 30) {
      this.view.ghost()
      this.lastAfterimageAt = now
    }
    this.gusts = this.gusts.filter((g) => g.update(now, dtMs))

    this.view.place(this.x, this.y, this.facing, this.action !== 'dead', this.action === 'invincible')
  }

  destroy() {
    this.gusts.forEach((g) => g.destroy())
    this.view.destroy()
  }

  private onActionStart(s: FighterSnapshot) {
    if (s.action === 'hitstun') this.view.flash()
    if (s.action === 'attack') flashRect(this.scene, attackHitbox(this.element, s.x, s.y, s.facing))
    if (s.action !== 'ult') return
    if (this.element === 'pierre') shockwave(this.scene, s.x, s.y, ULTS.pierre.radius, this.color)
    if (this.element === 'feuille') {
      const u = ULTS.feuille
      this.gusts.push(new Gust(this.scene, s.x + s.facing * 40, s.y, s.facing, u.radius, u.speed, u.lifeMs, this.color))
    }
  }
}
