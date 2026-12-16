import * as Phaser from 'phaser'
import type { FighterAction, FighterSnapshot, PropState } from '../../../shared/protocol'
import { stepProp } from '../../../shared/specials'
import { PropLayer } from './props'
import type { Element } from '../../../shared/rules'
import { ELEMENT_INFO } from '../elements'
import { Gust, shockwave } from './effects'
import { ULTS, heldPosition } from '../../../shared/fighters'
import { cry, sfx } from '../audio/sfx'
import { FighterView, hurtbox } from './FighterView'
import type { LocalFighter } from './LocalFighter'

const MAX_EXTRAPOLATION_MS = 100
const SNAP_DISTANCE = 250
const UNHITTABLE: FighterAction[] = ['dead', 'invincible', 'dodge', 'ledge', 'climb']
const UNGRABBABLE: FighterAction[] = ['dead', 'invincible', 'grabbed', 'hitstun', 'ult', 'dodge', 'ledge', 'climb']
const HOLDING: FighterAction[] = ['hold', 'pummel', 'throw']

export interface RemoteFighterHooks {
  onDeath: (x: number, y: number) => void
  onShieldBreak: (x: number, y: number) => void
}

export class RemoteFighter {
  readonly view: FighterView
  x: number
  y: number
  facing: 1 | -1
  damage = 0
  action: FighterAction = 'idle'
  grip = 0
  props: PropState[] = []
  private charge = 0
  private readonly propLayer: PropLayer
  private grounded = true
  private shield = 1
  private vx = 0
  private vy = 0
  private actionAt = 0
  private target: FighterSnapshot | null = null
  private receivedAt = 0
  private gusts: Gust[] = []
  private readonly color: number
  private shockShown = false
  private heldBy: LocalFighter | null = null
  private heldSince = 0

  constructor(
    private readonly scene: Phaser.Scene,
    readonly element: Element,
    name: string,
    spawn: { x: number; y: number },
    facing: 1 | -1,
    private readonly hooks: RemoteFighterHooks,
    private readonly myElement: Element,
  ) {
    this.x = spawn.x
    this.y = spawn.y
    this.facing = facing
    this.color = ELEMENT_INFO[element].color
    this.view = new FighterView(scene, element, name, spawn.x, spawn.y, false)
    this.propLayer = new PropLayer(scene, 'them')
  }

  get canBeHit(): boolean {
    return !UNHITTABLE.includes(this.action)
  }

  get canBeGrabbed(): boolean {
    return !UNGRABBABLE.includes(this.action) && this.grounded
  }

  get isGrounded() {
    return this.grounded
  }

  get isDead() {
    return this.action === 'dead'
  }

  get snapshotVelocity() {
    return { x: this.vx, y: this.vy }
  }

  get hurtbox(): Phaser.Geom.Rectangle {
    return hurtbox(this.element, this.x, this.y)
  }

  placeAt(x: number, y: number) {
    this.x = x
    this.y = y
  }

  setHeldBy(holder: LocalFighter | null) {
    this.heldBy = holder
    this.heldSince = this.scene.time.now
  }

  onSnapshot(snapshot: FighterSnapshot, now: number) {
    const previous = this.action
    this.target = snapshot
    this.receivedAt = now
    this.facing = snapshot.facing
    this.damage = snapshot.damage
    this.action = snapshot.action
    this.grounded = snapshot.grounded
    this.shield = snapshot.shield
    this.vx = snapshot.vx
    this.vy = snapshot.vy
    this.grip = snapshot.grip ?? 0
    this.charge = snapshot.charge ?? 0
    const fresh = Array.isArray(snapshot.props) ? snapshot.props : []
    const known = new Set(this.props.map((p) => p.id))
    for (const p of fresh) if (!known.has(p.id)) this.onPropSpawn(p)
    this.props = fresh.map((p) => ({ ...p }))
    if (snapshot.action !== previous) {
      this.actionAt = now
      this.onActionStart(snapshot, previous)
    }
    if (this.element === 'pierre' && snapshot.action === 'ult' && snapshot.grounded && !this.shockShown) {
      this.shockShown = true
      shockwave(this.scene, snapshot.x, snapshot.y + 20, ULTS.pierre.radius, this.color)
      sfx.quake()
      this.scene.cameras.main.shake(180, 0.012)
    }
    if (snapshot.action !== 'ult') this.shockShown = false
  }

  update(now: number, dtMs: number) {
    const holder = this.heldBy
    const held = holder && (this.action !== 'grabbed' ? now - this.heldSince < 400 : true)
    if (holder && held) {
      const pos = heldPosition(holder.element, this.element, holder.x, holder.y, holder.facing, holder.grip)
      this.x = pos.x
      this.y = pos.y
      this.facing = holder.facing === 1 ? -1 : 1
    } else {
      if (holder && !held) this.heldBy = null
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
    }

    this.gusts = this.gusts.filter((g) => g.update(now, dtMs))
    const dt = dtMs / 1000
    if (now - this.receivedAt < 250) this.props = this.props.filter((p) => stepProp(p, dt) !== 'gone')
    this.propLayer.render(this.props, now)

    this.view.render(
      {
        x: this.x,
        y: this.y,
        vx: this.vx,
        vy: this.vy,
        facing: this.facing,
        grounded: this.grounded,
        action: held ? 'grabbed' : this.action,
        actionAt: this.actionAt,
        damage: this.damage,
        shield: this.shield,
        charge: this.charge,
        grip: this.grip,
        held: HOLDING.includes(this.action) && this.grip !== 0 ? this.myElement : undefined,
        blinking: this.action === 'invincible',
        visible: this.action !== 'dead',
      },
      now,
      dtMs,
    )
  }

  destroy() {
    this.gusts.forEach((g) => g.destroy())
    this.propLayer.destroy()
    this.view.destroy()
  }

  private onPropSpawn(p: PropState) {
    if (p.k === 'trap') sfx.snip()
    else sfx.toss(p.k === 'rock')
  }

  private onActionStart(s: FighterSnapshot, previous: FighterAction) {
    if (s.action === 'dead') {
      this.heldBy = null
      cry(this.element, 'ko')
      this.hooks.onDeath(s.x, s.y)
    }
    if (s.action.startsWith('attack')) {
      sfx.whoosh(0.45)
      cry(this.element, 'attack', 0.45)
    }
    if (s.action === 'grab') sfx.whoosh(0.3)
    if (s.action === 'plane') sfx.plane()
    if (s.action === 'trapped') sfx.trapSnap()
    if (s.action === 'throw' && previous !== 'throw') cry(this.element, 'throw')
    if (s.action === 'ult') {
      sfx.ult()
      cry(this.element, 'ult')
    }
    if (s.action === 'dizzy' && previous === 'shield') sfx.shieldBreak()
    if (s.action === 'dizzy' && previous === 'shield') this.hooks.onShieldBreak(s.x, s.y)
    if (s.action === 'ult' && this.element === 'feuille') {
      const u = ULTS.feuille
      this.gusts.push(new Gust(this.scene, s.x + s.facing * 40, s.y, s.facing, u.radius, u.speed, u.lifeMs, this.color))
    }
  }
}
