import * as Phaser from 'phaser'
import type { FighterAction, FighterSnapshot, GrabEvent, HitEvent, HitKind } from '../../../shared/protocol'
import type { Element } from '../../../shared/rules'
import { ELEMENT_INFO } from '../elements'
import { RESPAWN_DELAY_MS, RESPAWN_INVINCIBILITY_MS, RESPAWN_POINT, STAGE, STAGE_TOP, isOutOfBounds } from '../../../shared/arena'
import type { FrameInput } from './controls'
import { Gust, popText, shockwave } from './effects'
import {
  AIR_DODGE,
  ATTACK_LUNGE,
  FIGHTER_STATS,
  GRAB,
  LEDGE,
  SHIELD,
  STRONG,
  StaleMoves,
  THROWS,
  THROW_WINDUP_MS,
  ULTS,
  attackBox,
  grabBox,
  grabHoldMs,
  heldPosition,
  hitstopMs,
  influence,
  ledgeClimb,
  ledgeHang,
  ledgeInReach,
  ledgeStand,
  predictKo,
  staleDamage,
  stalePower,
  strongBox,
  strongSpec,
  hitstunMs,
  knockbackSpeed,
  CROUCH,
  moveSpec,
  throwGrip,
  type AttackDir,
  type FighterStats,
  type LedgeSide,
  type MoveId,
  type ThrowDir,
  type StrongDir,
  strongLaunch,
} from '../../../shared/fighters'
import { cry, sfx } from '../audio/sfx'
import { FighterView } from './FighterView'
import { PropLayer } from './props'
import {
  PEBBLE,
  PLANE,
  ROCK,
  STONE_THROW,
  TRAP,
  overlaps,
  planeTip,
  propBox,
  stepProp,
  toPropState,
  trapArmed,
  trapCatches,
  type LiveProp,
} from '../../../shared/specials'
import type { RemoteFighter } from './RemoteFighter'

const DROP_THROUGH_MS = 250
const FAST_FALL_SPEED = 950
const PUMMEL_ANIM_MS = 180

export interface HitInfo {
  x: number
  y: number
  damage: number
  kind: HitKind
  shielded: boolean
  dirX: number
  dirY: number
}

export interface LocalFighterHooks {
  sendHit: (hit: HitEvent) => void
  sendGrab: (event: GrabEvent) => void
  requestUlt: () => Promise<boolean>
  hasUltLeft: () => boolean
  reportKo: () => void
  onHitLanded: (info: HitInfo) => void
  onHurt: (info: { x: number; y: number; damage: number; knockback: number; strong?: boolean; dirX?: number; dirY?: number }) => void
  onShieldBreak: (x: number, y: number) => void
  onDeath: (x: number, y: number) => void
  onGrabbed: () => void
  onBreakFree: (x: number, y: number) => void
  onLethal: () => void
}

type UltState =
  | { kind: 'slam'; stage: 'falling' }
  | { kind: 'slam'; stage: 'shock'; until: number }
  | { kind: 'gust'; castUntil: number }
  | { kind: 'dash'; until: number; hasHit: boolean }

type SpecialState =
  | { kind: 'charge'; at: number }
  | { kind: 'cast'; until: number }
  | { kind: 'plane'; at: number; until: number }

type GrabState =
  | { phase: 'reach'; at: number }
  | { phase: 'hold'; since: number; nextPummelAt: number; pummelAt: number }
  | { phase: 'windup'; dir: ThrowDir; at: number }
  | { phase: 'throw'; until: number }

type StrongState =
  | { phase: 'hold'; at: number; dir: StrongDir }
  | { phase: 'charge'; at: number; dir: StrongDir }
  | { phase: 'swing'; at: number; dir: StrongDir; charge: number; hasHit: boolean }

type LedgeState = { side: LedgeSide; at: number; climbAt: number | null; attackAfter: boolean }

const HOLD_GRIP = -0.28

export class LocalFighter {
  readonly view: FighterView
  readonly body: Phaser.Physics.Arcade.Body
  facing: 1 | -1
  damage = 0
  private readonly stats: FighterStats
  private readonly color: number
  private airJumpsLeft: number
  private hitstunUntil = 0
  private invincibleUntil = 0
  private attack: { at: number; until: number; hasHit: boolean; dir: AttackDir } | null = null
  private attackReadyAt = 0
  private ult: UltState | null = null
  private ultPending = false
  private deadUntil: number | null = null
  private dropUntil = 0
  private crouching = false
  private gusts: Gust[] = []
  private destroyed = false

  private shield: number = SHIELD.max
  private shielding = false
  private shieldWasHeld = false
  private airDodge: { at: number; dirX: number; dirY: number } | null = null
  private airDodgeUsed = false
  private shieldStunUntil = 0
  private dizzyUntil = 0
  private grab: GrabState | null = null
  private grabbed: { until: number; holderLostAt: number | null } | null = null
  private grabImmuneUntil = 0
  private freezeUntil = 0
  private resumeVelocity: { x: number; y: number } | null = null
  private opponentElement: Element | undefined
  private viewAction: FighterAction = 'idle'
  private actionAt = 0
  private special: SpecialState | null = null
  private specialReadyAt = 0
  private specialCooldownMs = 1
  private planeUsed = false
  private props: LiveProp[] = []
  private propSeq = 0
  private readonly propLayer: PropLayer
  private trappedUntil = 0
  private trapImmuneUntil = 0
  private lastTrapAt = -1e9
  private lastChargeTick = 0
  private strong: StrongState | null = null
  private ledge: LedgeState | null = null
  private regrabAt = 0
  private readonly stale = new StaleMoves()
  private launching = false
  inputLocked = false

  constructor(
    private readonly scene: Phaser.Scene,
    readonly element: Element,
    name: string,
    spawn: { x: number; y: number },
    facing: 1 | -1,
    private readonly hooks: LocalFighterHooks,
  ) {
    this.stats = FIGHTER_STATS[element]
    this.color = ELEMENT_INFO[element].color
    this.facing = facing
    this.airJumpsLeft = this.stats.airJumps
    this.view = new FighterView(scene, element, name, spawn.x, spawn.y, true)
    scene.physics.add.existing(this.view.rect)
    this.body = this.view.rect.body as Phaser.Physics.Arcade.Body
    this.body.setGravityY(this.stats.gravityOffset)
    this.propLayer = new PropLayer(scene, 'me')
  }

  get x() {
    return this.body.center.x
  }
  get y() {
    return this.body.center.y
  }
  get isDead() {
    return this.deadUntil !== null
  }
  get isHolding() {
    return this.grab?.phase === 'hold' || this.grab?.phase === 'windup'
  }

  get grip() {
    const grab = this.grab
    const now = this.scene.time.now
    if (grab?.phase === 'hold') {
      const pummel = now - grab.pummelAt < PUMMEL_ANIM_MS ? Math.sin(((now - grab.pummelAt) / PUMMEL_ANIM_MS) * Math.PI) * 0.18 : 0
      return HOLD_GRIP + pummel
    }
    if (grab?.phase === 'windup') return HOLD_GRIP + throwGrip(grab.dir, (now - grab.at) / THROW_WINDUP_MS[grab.dir])
    return 0
  }

  heal(amount: number) {
    this.damage = Math.max(0, this.damage - amount)
  }
  get grounded() {
    return this.body.blocked.down || this.body.touching.down
  }

  isDropping(now: number) {
    return now < this.dropUntil
  }

  update(now: number, dtMs: number, input: FrameInput, opponent: RemoteFighter) {
    this.opponentElement = opponent.element
    this.updateProps(now, dtMs, opponent)
    this.gusts = this.gusts.filter((g) => {
      const alive = g.update(now, dtMs)
      if (alive && !g.hasHit && this.touches(opponent, () => intersectsCircle(g.circle, opponent.hurtbox))) {
        g.hasHit = true
        const u = ULTS.feuille
        this.hit(opponent, u.damage, u.power, g.dir, -0.5, 'ult', g.circle.x, g.circle.y)
      }
      return alive
    })

    if (this.deadUntil !== null) {
      if (now >= this.deadUntil) this.respawn(now)
      return this.syncView(now)
    }

    if (this.grabbed) {
      this.updateGrabbed(now, input, opponent)
      return this.syncView(now)
    }

    if (this.inputLocked) input = IDLE_INPUT
    if (now < this.freezeUntil) return this.syncView(now)
    if (this.resumeVelocity) {
      let { x: vx, y: vy } = this.resumeVelocity
      if (this.launching) {
        const di = influence(vx, vy, (input.right ? 1 : 0) - (input.left ? 1 : 0), (input.down ? 1 : 0) - (input.up ? 1 : 0))
        vx = di.vx
        vy = di.vy
        this.launching = false
      }
      this.body.moves = true
      this.body.setVelocity(vx, vy)
      this.resumeVelocity = null
    }

    if (this.ledge) {
      this.updateLedge(now, input)
      return this.syncView(now)
    }

    const grounded = this.grounded
    if (grounded) this.airJumpsLeft = this.stats.airJumps
    if (grounded && this.special?.kind !== 'plane') this.planeUsed = false
    if (grounded) this.airDodgeUsed = false
    if (this.airDodge) {
      const since = now - this.airDodge.at
      const landed = grounded && since > AIR_DODGE.landingMs
      if (landed || since >= AIR_DODGE.durationMs + AIR_DODGE.endLagMs) this.airDodge = null
    }
    const inHitstun = now < this.hitstunUntil
    const dizzy = now < this.dizzyUntil
    const trapped = now < this.trappedUntil
    const busy =
      inHitstun ||
      dizzy ||
      trapped ||
      this.ult?.kind === 'slam' ||
      this.ult?.kind === 'dash' ||
      this.grab !== null ||
      this.special !== null ||
      this.airDodge !== null ||
      this.strong !== null

    this.updateShield(now, dtMs, input, busy, grounded)
    this.crouching =
      grounded &&
      input.down &&
      !busy &&
      !this.shielding &&
      !this.attack &&
      !this.ult &&
      this.body.bottom >= STAGE_TOP - 4
    this.move(now, dtMs, input, grounded, inHitstun || dizzy || trapped, busy)
    if (!busy && !this.shielding) this.handleActions(now, input, grounded)
    else if (this.shielding) this.handleShieldActions(now, input, grounded)
    this.updateSpecial(now, dtMs, input, grounded, opponent)
    this.updateGrab(now, input, opponent)
    this.updateStrong(now, input, opponent)
    this.updateAttack(now, opponent)
    this.updateUlt(now, grounded, opponent)
    this.tryLedge(now, input, opponent)

    if (isOutOfBounds(this.x, this.y)) this.die(now)
    this.syncView(now)
  }

  applyHit(hit: HitEvent, now: number, opponent: RemoteFighter) {
    if (this.deadUntil !== null || now < this.invincibleUntil || this.intangible(now) || this.ledge) return
    if (this.ult && hit.kind !== 'throw') {
      this.damage += hit.damage
      this.view.hurt(0.2, 40)
      sfx.hit(Math.min(0.6, hit.damage / 30))
      this.hooks.onHurt({ x: this.x, y: this.y, damage: hit.damage, knockback: 0 })
      return
    }
    if (hit.kind === 'trap' && !this.shielding) {
      if (this.grabbed || now < this.trapImmuneUntil) return
      this.damage += hit.damage
      this.trappedUntil = now + TRAP.holdMs
      this.trapImmuneUntil = now + TRAP.holdMs + TRAP.immuneMs
      this.cancelSpecial(now)
      this.attack = null
      this.strong = null
      this.shielding = false
      if (this.grab?.phase === 'reach') this.grab = null
      this.body.setVelocity(0, Math.max(0, this.body.velocity.y))
      this.view.hurt(0.35, 80)
      sfx.trapSnap()
      cry(this.element, 'hurt', 0.8)
      this.hooks.onHurt({ x: this.x, y: this.y, damage: hit.damage, knockback: 0 })
      return
    }
    if (hit.kind === 'pummel') {
      this.damage += hit.damage
      sfx.pummel()
      cry(this.element, 'grabbed', 0.5)
      this.view.hurt(0.25, 60)
      this.hooks.onHurt({ x: this.x, y: this.y, damage: hit.damage, knockback: 0 })
      return
    }

    if (this.shielding && hit.kind !== 'throw') {
      this.shield -= hit.damage * SHIELD.hitMultiplier
      this.view.shieldHit()
      this.freeze(now, hitstopMs(hit.damage) * 0.6)
      this.resumeVelocity = { x: Math.sign(hit.dirX) * (90 + hit.power * 0.25), y: 0 }
      this.shieldStunUntil = now + 120 + hit.damage * 9
      sfx.shieldHit()
      if (this.shield <= 0) this.breakShield(now)
      return
    }

    if (this.grabbed) {
      const pos = heldPosition(opponent.element, this.element, opponent.x, opponent.y, opponent.facing, opponent.grip)
      this.body.reset(pos.x, pos.y)
      this.grabbed = null
      this.grabImmuneUntil = now + GRAB.immuneMs
    }
    this.releaseHold(true)
    this.grab = null
    this.cancelSpecial(now)
    this.trappedUntil = 0
    const damageBefore = this.damage
    this.damage += hit.damage
    const braced = this.crouching && hit.kind !== 'throw' && hit.kind !== 'strong'
    this.crouching = false
    const dirY = hit.dirY > 0 && this.grounded ? -0.7 : hit.dirY
    hit = { ...hit, dirY }
    const len = Math.hypot(hit.dirX, hit.dirY) || 1
    const base = knockbackSpeed(hit.power, this.damage, this.stats.weight) * (braced ? CROUCH.knockback : 1)
    const speed = hit.kind === 'strong' ? strongLaunch(base, damageBefore) : base
    this.cancelUlt()
    this.attack = null
    this.strong = null
    this.shielding = false
    this.airDodge = null
    this.airDodgeUsed = false
    this.dizzyUntil = 0
    const stop = hitstopMs(hit.damage) * (hit.kind === 'strong' ? 1.5 : 1)
    this.freeze(now, stop)
    this.resumeVelocity = { x: (hit.dirX / len) * speed, y: (hit.dirY / len) * speed }
    this.launching = true
    const stunMs = hitstunMs(speed) * (braced ? CROUCH.hitstun : 1)
    this.hitstunUntil = now + stop + stunMs
    if (predictKo(this.element, this.x, this.y, this.resumeVelocity.x, this.resumeVelocity.y, stunMs)) this.hooks.onLethal()
    if (hit.dirX !== 0) this.facing = hit.dirX > 0 ? -1 : 1
    this.view.hurt(Math.min(1, speed / 1400), stop)
    if (hit.kind === 'strong') sfx.strongHit()
    else sfx.hit(Math.min(1, Math.max(hit.damage / 20, speed / 1500)))
    cry(this.element, 'hurt', speed > 900 ? 1 : 0.75)
    this.hooks.onHurt({ x: this.x, y: this.y, damage: hit.damage, knockback: speed, strong: hit.kind === 'strong', dirX: hit.dirX, dirY: hit.dirY })
  }

  onGrabEvent(event: GrabEvent, now: number, opponent: RemoteFighter) {
    if (event.type === 'release') {
      if (this.grab?.phase === 'hold' || this.grab?.phase === 'windup') {
        this.grab = null
        opponent.setHeldBy(null)
        this.body.setVelocity(-this.facing * 260, -120)
      }
      if (this.grabbed) this.breakFree(now, opponent, false)
      return
    }
    const refuse =
      this.deadUntil !== null ||
      now < this.invincibleUntil ||
      now < this.grabImmuneUntil ||
      this.isHolding ||
      this.ult !== null ||
      this.ledge !== null ||
      this.intangible(now)
    if (refuse) {
      this.hooks.sendGrab({ type: 'release' })
      return
    }
    this.cancelUlt()
    this.cancelSpecial(now)
    this.attack = null
    this.strong = null
    this.grab = null
    this.shielding = false
    this.dizzyUntil = 0
    this.hitstunUntil = 0
    this.trappedUntil = 0
    this.freezeUntil = 0
    this.resumeVelocity = null
    this.grabbed = { until: now + grabHoldMs(this.damage), holderLostAt: null }
    this.body.stop()
    this.body.moves = false
    sfx.grab()
    cry(this.element, 'grabbed')
  }

  snapshot(now: number): FighterSnapshot {
    return {
      x: Math.round(this.x),
      y: Math.round(this.y),
      vx: Math.round(this.resumeVelocity ? 0 : this.body.velocity.x),
      vy: Math.round(this.resumeVelocity ? 0 : this.body.velocity.y),
      facing: this.facing,
      damage: this.damage,
      action: this.currentAction(now),
      grounded: this.grounded,
      shield: Math.round((this.shield / SHIELD.max) * 100) / 100,
      grip: Math.round(this.grip * 100) / 100,
      charge: Math.round(this.charge(now) * 100) / 100,
      props: this.props.map(toPropState),
    }
  }

  get canUseSpecial() {
    return this.scene.time.now >= this.specialReadyAt && !(this.element === 'feuille' && this.planeUsed)
  }

  get specialGauge() {
    if (this.special || this.deadUntil !== null || (this.element === 'feuille' && this.planeUsed)) return 0
    const left = this.specialReadyAt - this.scene.time.now
    return left <= 0 ? 1 : Math.min(1, Math.max(0, 1 - left / this.specialCooldownMs))
  }

  private setCooldown(now: number, ms: number) {
    this.specialReadyAt = now + ms
    this.specialCooldownMs = ms
  }

  private charge(now: number) {
    const sp = this.special
    if (sp?.kind !== 'charge' || now - sp.at < STONE_THROW.tapMs) return 0
    return Math.min(1, (now - sp.at) / STONE_THROW.chargeMs)
  }

  celebrate() {
    this.view.celebrate()
  }

  destroy() {
    this.destroyed = true
    this.gusts.forEach((g) => g.destroy())
    this.propLayer.destroy()
    this.view.destroy()
  }

  private currentAction(now: number): FighterAction {
    if (this.deadUntil !== null) return 'dead'
    if (this.grabbed) return 'grabbed'
    if (this.ledge) return this.ledge.climbAt === null ? 'ledge' : 'climb'
    if (now < this.hitstunUntil) return 'hitstun'
    if (now < this.dizzyUntil) return 'dizzy'
    if (now < this.trappedUntil) return 'trapped'
    if (this.airDodge && now - this.airDodge.at < AIR_DODGE.durationMs) return 'dodge'
    if (this.ult) return 'ult'
    if (this.special?.kind === 'plane') return 'plane'
    if (this.special?.kind === 'cast' || (this.special?.kind === 'charge' && now - this.special.at >= STONE_THROW.tapMs)) return 'special'
    if (this.strong) {
      if (this.strong.phase !== 'swing') return 'charge'
      return this.strong.dir === 'up' ? 'strongUp' : this.strong.dir === 'down' ? 'strongDown' : 'strong'
    }
    if (this.attack) return this.attack.dir === 'up' ? 'attackUp' : this.attack.dir === 'side' ? 'attack' : 'attackDown'
    if (this.grab?.phase === 'reach') return 'grab'
    if (this.grab?.phase === 'hold') return now - this.grab.pummelAt < PUMMEL_ANIM_MS ? 'pummel' : 'hold'
    if (this.grab?.phase === 'windup' || this.grab?.phase === 'throw') return 'throw'
    if (this.shielding) return 'shield'
    if (now < this.invincibleUntil) return 'invincible'
    if (this.crouching) return 'crouch'
    return 'idle'
  }

  private move(now: number, dtMs: number, input: FrameInput, grounded: boolean, stunned: boolean, busy: boolean) {
    const v = this.body.velocity
    if (this.ult?.kind === 'dash') {
      this.body.setVelocity(this.facing * ULTS.ciseaux.speed, 0)
      return
    }
    if (this.ult?.kind === 'slam') {
      v.x = 0
      if (this.ult.stage === 'falling') v.y = ULTS.pierre.slamSpeed
      return
    }
    if (now < this.trappedUntil) {
      v.x = 0
      return
    }
    if (this.airDodge && now - this.airDodge.at < AIR_DODGE.durationMs) {
      const { dirX, dirY } = this.airDodge
      const dt = dtMs / 1000
      if (dirX === 0 && dirY === 0) {
        v.x = approach(v.x, 0, 1800 * dt)
        v.y = approach(v.y, 30, 2600 * dt)
      } else {
        const left = 1 - (now - this.airDodge.at) / AIR_DODGE.durationMs
        const speed = AIR_DODGE.speed * Math.pow(left, AIR_DODGE.falloff)
        v.x = dirX * speed
        v.y = dirY * speed
      }
      return
    }
    if (stunned) {
      v.x *= Math.pow(grounded ? 0.05 : 0.5, dtMs / 700)
      return
    }
    if (this.special?.kind === 'plane') return
    if (this.special?.kind === 'charge') {
      const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0)
      if (dir !== 0) this.facing = dir as 1 | -1
      const accel = grounded ? this.stats.groundAccel : this.stats.airAccel
      v.x = approach(v.x, dir * this.stats.runSpeed * STONE_THROW.chargeMoveFactor, (accel * dtMs) / 1000)
      return
    }
    if (this.strong?.phase === 'swing') {
      v.x = approach(v.x, 0, (1400 * dtMs) / 1000)
      return
    }
    if (this.grab || this.shielding || this.strong || (this.attack && grounded) || this.special?.kind === 'cast') {
      v.x = approach(v.x, 0, ((this.attack ? 900 : 3000) * dtMs) / 1000)
      return
    }

    const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0)
    if (dir !== 0 && !this.attack) this.facing = dir as 1 | -1
    if (this.crouching) {
      v.x = approach(v.x, 0, (CROUCH.brake * dtMs) / 1000)
      return
    }
    const accel = grounded ? this.stats.groundAccel : this.stats.airAccel
    v.x = approach(v.x, dir * this.stats.runSpeed, (accel * dtMs) / 1000)

    if (busy) return
    if (input.downPressed && grounded && this.body.bottom < STAGE_TOP - 4) {
      this.dropUntil = now + DROP_THROUGH_MS
    } else if (input.down && !grounded && v.y > -50) {
      v.y = Math.max(v.y, FAST_FALL_SPEED)
    }
  }

  private jump(grounded: boolean) {
    if (grounded) this.body.setVelocityY(-this.stats.jumpSpeed)
    else if (this.airJumpsLeft > 0) {
      this.airJumpsLeft -= 1
      this.body.setVelocityY(-this.stats.jumpSpeed * 0.9)
    } else return
    sfx.jump()
  }

  private handleActions(now: number, input: FrameInput, grounded: boolean) {
    if (input.jumpPressed) this.jump(grounded)

    if (input.grabPressed && grounded && !this.attack && !this.ult) {
      this.startGrab(now)
      return
    }

    if (input.attackPressed && now >= this.attackReadyAt && !this.ult && grounded) {
      this.strong = { phase: 'hold', at: now, dir: input.up ? 'up' : input.down ? 'down' : 'side' }
      return
    }

    if (input.attackPressed && now >= this.attackReadyAt && !this.ult) {
      const dir: AttackDir = input.up ? 'up' : input.down ? (grounded ? 'down' : 'downAir') : 'side'
      this.startAttack(now, dir, grounded)
    }

    if (input.specialPressed && !this.attack && !this.ult && this.canUseSpecial) {
      this.startSpecial(now, grounded)
      return
    }

    if (input.ultPressed && !this.ult && !this.ultPending && this.hooks.hasUltLeft()) {
      this.ultPending = true
      this.hooks.requestUlt().then((granted) => {
        this.ultPending = false
        const free = !this.grabbed && this.deadUntil === null && this.scene.time.now >= this.hitstunUntil
        if (granted && !this.destroyed && free) this.startUlt(this.scene.time.now)
      })
    }
  }

  private startAttack(now: number, dir: AttackDir, grounded: boolean) {
    const spec = moveSpec(this.element, dir)
    this.attack = { at: now, until: now + spec.durationMs, hasHit: false, dir }
    this.attackReadyAt = now + this.stats.attack.cooldownMs + (dir === 'side' ? 0 : 60)
    const v = this.body.velocity
    if (dir === 'side') {
      const lunge = grounded ? ATTACK_LUNGE : ATTACK_LUNGE * 0.5
      v.x = Phaser.Math.Clamp(v.x + this.facing * lunge, -this.stats.runSpeed * 1.25, this.stats.runSpeed * 1.25)
    } else if (dir === 'downAir') v.y = Math.max(v.y, 260)
    else if (dir === 'up' && !grounded) v.y = Math.min(v.y, -120)
    sfx.whoosh(dir === 'side' ? 0.45 : 0.6)
    cry(this.element, 'attack', 0.45)
  }

  private updateStrong(now: number, input: FrameInput, opponent: RemoteFighter) {
    const st = this.strong
    if (!st) return
    if (st.phase === 'hold') {
      if (!input.attack) {
        this.strong = null
        this.startAttack(now, st.dir, this.grounded)
      } else if (now - st.at >= STRONG.holdMs) {
        this.strong = { phase: 'charge', at: now, dir: st.dir }
        this.lastChargeTick = now
      }
      return
    }
    if (st.phase === 'charge') {
      const held = now - st.at
      if (!input.attack || held >= STRONG.maxChargeMs) {
        const charge = Math.min(1, held / STRONG.maxChargeMs)
        this.strong = { phase: 'swing', at: now, dir: st.dir, charge, hasHit: false }
        sfx.whoosh(0.9)
        cry(this.element, 'attack', 0.9)
      } else if (now - this.lastChargeTick > 120) {
        this.lastChargeTick = now
        sfx.charge(held / STRONG.maxChargeMs)
      }
      return
    }
    const t = now - st.at
    if (st.dir === 'side' && t >= STRONG.startupMs && t - 16 < STRONG.startupMs) {
      this.body.velocity.x = this.facing * STRONG.lunge
    }
    if (t >= STRONG.startupMs && t < STRONG.startupMs + STRONG.activeMs && !st.hasHit) {
      const b = strongBox(this.element, this.x, this.y, this.facing, st.dir)
      const box = new Phaser.Geom.Rectangle(b.x, b.y, b.width, b.height)
      if (this.touches(opponent, () => intersectsRect(box, opponent.hurtbox))) {
        st.hasHit = true
        const spec = strongSpec(this.element, st.charge, st.dir)
        const contact = Phaser.Geom.Rectangle.Intersection(box, opponent.hurtbox)
        const dirX = st.dir === 'down' ? (Math.sign(opponent.x - this.x) || this.facing) * spec.dirX : spec.dirX * this.facing
        const move: MoveId = st.dir === 'up' ? 'strongUp' : st.dir === 'down' ? 'strongDown' : 'strong'
        this.hit(opponent, spec.damage, spec.power, dirX, spec.dirY, 'strong', contact.centerX, contact.centerY, move)
      }
    }
    if (t >= STRONG.startupMs + STRONG.activeMs) {
      this.strong = null
      this.attackReadyAt = now + STRONG.endLagMs
    }
  }

  private tryLedge(now: number, input: FrameInput, opponent: RemoteFighter) {
    if (this.ledge || this.grounded || now < this.regrabAt || input.down || this.deadUntil !== null) return
    if (now < this.hitstunUntil || now < this.freezeUntil || this.grab || this.grabbed || this.ult || this.strong) return
    if (this.special && this.special.kind !== 'plane') return
    const side = ledgeInReach(this.element, this.x, this.y, this.body.velocity.y)
    if (side === null) return
    const taken = (opponent.action === 'ledge' || opponent.action === 'climb') && Math.sign(opponent.x - STAGE.x) === side
    if (taken) return
    if (this.special?.kind === 'plane') this.endPlane(now)
    this.attack = null
    this.airDodge = null
    this.airDodgeUsed = false
    this.planeUsed = false
    this.airJumpsLeft = this.stats.airJumps
    this.facing = side === 1 ? -1 : 1
    this.ledge = { side, at: now, climbAt: null, attackAfter: false }
    const pos = ledgeHang(this.element, side)
    this.body.reset(pos.x, pos.y)
    this.body.moves = false
    sfx.land()
  }

  private updateLedge(now: number, input: FrameInput) {
    const ledge = this.ledge!
    if (ledge.climbAt !== null) {
      const u = (now - ledge.climbAt) / LEDGE.climbMs
      if (u < 1) {
        const pos = ledgeClimb(this.element, ledge.side, u)
        this.body.reset(pos.x, pos.y)
        return
      }
      const stand = ledgeStand(this.element, ledge.side)
      this.ledge = null
      this.body.reset(stand.x, stand.y)
      this.body.moves = true
      if (ledge.attackAfter) this.startAttack(now, 'side', true)
      return
    }
    const pos = ledgeHang(this.element, ledge.side)
    this.body.reset(pos.x, pos.y)
    const t = now - ledge.at
    if (t < LEDGE.inputDelayMs) return
    const toward = ledge.side === 1 ? input.leftPressed : input.rightPressed
    const away = ledge.side === 1 ? input.rightPressed : input.leftPressed
    if (input.jumpPressed && !input.upTap) {
      this.leaveLedge(now)
      this.body.setVelocity(-ledge.side * 140, -this.stats.jumpSpeed * LEDGE.jumpFactor)
      sfx.jump()
    } else if (input.attackPressed) {
      ledge.climbAt = now
      ledge.attackAfter = true
    } else if (input.upTap || toward) {
      ledge.climbAt = now
      sfx.whoosh(0.3)
    } else if (input.downTap || away || t > LEDGE.maxHangMs) {
      this.leaveLedge(now)
      this.body.setVelocity(ledge.side * 30, 60)
    }
  }

  private leaveLedge(now: number) {
    this.ledge = null
    this.regrabAt = now + LEDGE.regrabMs
    this.body.moves = true
  }

  startSuddenDeath(now: number, spawn: { x: number; y: number }, facing: 1 | -1, damage: number) {
    this.releaseHold(false)
    this.cancelUlt()
    this.cancelSpecial(now)
    this.attack = null
    this.strong = null
    this.ledge = null
    this.grab = null
    this.grabbed = null
    this.shielding = false
    this.airDodge = null
    this.trappedUntil = 0
    this.hitstunUntil = 0
    this.dizzyUntil = 0
    this.freezeUntil = 0
    this.resumeVelocity = null
    this.launching = false
    this.deadUntil = null
    this.damage = damage
    this.facing = facing
    this.shield = SHIELD.max
    this.airJumpsLeft = this.stats.airJumps
    this.invincibleUntil = now + 1200
    this.stale.reset()
    this.body.enable = true
    this.body.moves = true
    this.body.setAllowGravity(true)
    this.body.reset(spawn.x, spawn.y)
  }

  private updateShield(now: number, dtMs: number, input: FrameInput, busy: boolean, grounded: boolean) {
    const dt = dtMs / 1000
    const tapped = input.shield && !this.shieldWasHeld
    this.shieldWasHeld = input.shield
    if (this.shielding) {
      const keep = (input.shield || now < this.shieldStunUntil) && !busy && grounded
      if (!keep) this.shielding = false
    } else if (!grounded) {
      if (tapped && !busy && !this.attack && !this.ult && !this.airDodgeUsed) this.startAirDodge(now, input)
    } else if (input.shield && !busy && !this.attack && !this.ult && this.shield >= SHIELD.minToRaise) {
      this.shielding = true
    }
    if (this.shielding) {
      this.shield -= SHIELD.drainPerSec * dt
      if (this.shield <= 0) this.breakShield(now)
    } else {
      this.shield = Math.min(SHIELD.max, this.shield + SHIELD.regenPerSec * dt)
    }
  }

  private startAirDodge(now: number, input: FrameInput) {
    let dirX = (input.right ? 1 : 0) - (input.left ? 1 : 0)
    let dirY = (input.down ? 1 : 0) - (input.up ? 1 : 0)
    const len = Math.hypot(dirX, dirY)
    if (len > 0) {
      dirX /= len
      dirY /= len
    }
    if (dirX !== 0) this.facing = (dirX > 0 ? 1 : -1) as 1 | -1
    this.airDodge = { at: now, dirX, dirY }
    this.airDodgeUsed = true
    this.crouching = false
    sfx.whoosh(0.35)
  }

  private intangible(now: number) {
    if (!this.airDodge) return false
    const since = now - this.airDodge.at
    return since >= AIR_DODGE.intangibleFromMs && since < AIR_DODGE.intangibleToMs
  }

  private handleShieldActions(now: number, input: FrameInput, grounded: boolean) {
    if (now < this.shieldStunUntil) return
    if (input.jumpPressed) {
      this.shielding = false
      this.jump(grounded)
    } else if ((input.attackPressed || input.grabPressed) && grounded) {
      this.shielding = false
      this.startGrab(now)
    } else if (input.attackPressed || input.specialPressed) {
      this.shielding = false
      this.handleActions(now, { ...input, jumpPressed: false }, grounded)
    }
  }

  private startSpecial(now: number, grounded: boolean) {
    this.shielding = false
    if (this.element === 'pierre') {
      this.special = { kind: 'charge', at: now }
      this.lastChargeTick = now
    } else if (this.element === 'feuille') {
      this.planeUsed = true
      this.special = { kind: 'plane', at: now, until: now + PLANE.durationMs }
      this.body.setAllowGravity(false)
      const v = this.body.velocity
      v.x = this.facing * PLANE.speed
      v.y = grounded ? -PLANE.liftOff : Math.min(v.y, -PLANE.liftOff * 0.5)
      sfx.plane()
      cry(this.element, 'attack', 0.6)
    } else {
      const traps = this.props.filter((p) => p.k === 'trap')
      if (traps.length >= TRAP.max) this.props = this.props.filter((p) => p !== traps[0])
      this.props.push({
        id: ++this.propSeq,
        k: 'trap',
        x: this.x + this.facing * (this.stats.width / 2 + 8),
        y: this.body.bottom - TRAP.height / 2 - 2,
        vx: 0,
        vy: 1,
        bornAt: now,
        landedAt: null,
        hasHit: false,
      })
      this.special = { kind: 'cast', until: now + TRAP.castMs }
      this.setCooldown(now, TRAP.cooldownMs)
      this.body.velocity.x *= 0.4
      sfx.snip()
    }
  }

  private updateSpecial(now: number, dtMs: number, input: FrameInput, grounded: boolean, opponent: RemoteFighter) {
    const sp = this.special
    if (!sp) return
    if (sp.kind === 'cast') {
      if (now >= sp.until) this.special = null
      return
    }
    if (sp.kind === 'charge') {
      const held = now - sp.at
      if (held >= STONE_THROW.chargeMs) return this.throwStone(now, 'rock')
      if (!input.special) return this.throwStone(now, 'pebble')
      if (held >= STONE_THROW.tapMs && now - this.lastChargeTick > 110) {
        this.lastChargeTick = now
        sfx.charge(held / STONE_THROW.chargeMs)
      }
      return
    }
    const v = this.body.velocity
    const target = input.up ? PLANE.climb : input.down ? PLANE.dive : PLANE.fall
    v.y = approach(v.y, target, (PLANE.steer * dtMs) / 1000)
    if (input.left || input.right) {
      const dir = input.right ? 1 : -1
      if (dir !== this.facing) {
        this.facing = dir
        v.x = -v.x * 0.6
      }
    }
    v.x = approach(v.x, this.facing * PLANE.speed, (900 * dtMs) / 1000)
    const tip = planeTip(this.x, this.y, this.facing, this.stats.width, this.stats.height)
    if (this.touches(opponent, () => intersectsRect(new Phaser.Geom.Rectangle(tip.x, tip.y, tip.width, tip.height), opponent.hurtbox))) {
      this.hit(opponent, PLANE.damage, PLANE.power, this.facing, -0.45, 'special', opponent.x, opponent.y, 'plane')
      this.endPlane(now)
      this.resumeVelocity = { x: -this.facing * 160, y: -260 }
      return
    }
    const landed = grounded && now - sp.at > 120
    const bail = now - sp.at > 150 && (input.specialPressed || input.attackPressed || input.shield)
    if (now >= sp.until || landed || bail) this.endPlane(now)
  }

  private endPlane(now: number) {
    this.special = null
    this.body.setAllowGravity(true)
    this.body.velocity.x *= 0.6
    this.setCooldown(now, PLANE.cooldownMs)
  }

  private throwStone(now: number, kind: 'pebble' | 'rock') {
    const big = kind === 'rock'
    const spec = big ? ROCK : PEBBLE
    const flying = this.props.filter((p) => p.k === 'pebble').length
    this.special = { kind: 'cast', until: now + STONE_THROW.castMs }
    this.setCooldown(now, spec.cooldownMs)
    if (!big && flying >= PEBBLE.maxInFlight) return
    const { width: w, height: h } = this.stats
    this.props.push({
      id: ++this.propSeq,
      k: kind,
      x: this.x + this.facing * (w / 2 + (big ? 4 : 8)),
      y: this.y - h * (big ? 0.55 : 0.2),
      vx: this.facing * spec.vx,
      vy: spec.vy,
      bornAt: now,
      landedAt: null,
      hasHit: false,
    })
    sfx.toss(big)
    if (big) cry(this.element, 'throw')
  }

  private cancelSpecial(now: number) {
    if (!this.special) return
    if (this.special.kind === 'plane') {
      this.body.setAllowGravity(true)
      this.setCooldown(now, PLANE.cooldownMs)
    }
    this.special = null
  }

  private updateProps(now: number, dtMs: number, opponent: RemoteFighter) {
    const dt = dtMs / 1000
    this.props = this.props.filter((p) => {
      const life = p.k === 'trap' ? TRAP.lifeMs : p.k === 'rock' ? ROCK.lifeMs : PEBBLE.lifeMs
      if (now - p.bornAt > life) return false
      const step = stepProp(p, dt)
      if (step === 'gone') return false
      if (step === 'landed') p.landedAt = now
      if (!opponent.canBeHit || opponent.isDead) return true
      const hurt = opponent.hurtbox
      const target = { x: hurt.x, y: hurt.y, width: hurt.width, height: hurt.height }
      if (p.k === 'trap') {
        const ready = trapArmed(p, now) && opponent.isGrounded && now - this.lastTrapAt > TRAP.holdMs + TRAP.immuneMs
        if (!ready || opponent.action === 'grabbed' || !trapCatches(p, target)) return true
        this.lastTrapAt = now
        this.hit(opponent, TRAP.damage, 0, 0, 0, 'trap', p.x, p.y, 'trap')
        return false
      }
      if (!overlaps(propBox(p), target)) return true
      const spec = p.k === 'rock' ? ROCK : PEBBLE
      this.hit(opponent, spec.damage, spec.power, Math.sign(p.vx) || this.facing, p.k === 'rock' ? -0.6 : -0.35, 'special', p.x, p.y, p.k)
      if (p.k === 'pebble') sfx.pebble()
      return false
    })
    this.propLayer.render(this.props, now, (p) => trapArmed(p as LiveProp, now))
  }

  private breakShield(now: number) {
    this.shielding = false
    this.shield = SHIELD.max * 0.375
    this.dizzyUntil = now + SHIELD.breakStunMs
    this.freezeUntil = 0
    this.resumeVelocity = null
    this.body.moves = true
    this.body.setVelocity(0, -SHIELD.breakLaunch)
    sfx.shieldBreak()
    cry(this.element, 'hurt')
    this.hooks.onShieldBreak(this.x, this.y)
  }

  private startGrab(now: number) {
    this.grab = { phase: 'reach', at: now }
    this.body.velocity.x *= 0.3
    sfx.whoosh(0.3)
  }

  private updateGrab(now: number, input: FrameInput, opponent: RemoteFighter) {
    const grab = this.grab
    if (!grab) return
    if (grab.phase === 'reach') {
      const t = now - grab.at
      const active = t >= GRAB.startupMs && t < GRAB.startupMs + GRAB.activeMs
      if (active && opponent.canBeGrabbed) {
        const box = grabBox(this.element, this.x, this.y, this.facing)
        const rect = new Phaser.Geom.Rectangle(box.x, box.y, box.width, box.height)
        if (intersectsRect(rect, opponent.hurtbox)) {
          this.grab = { phase: 'hold', since: now, nextPummelAt: now + 220, pummelAt: -1e9 }
          this.body.setVelocity(0, 0)
          opponent.setHeldBy(this)
          this.hooks.sendGrab({ type: 'grab' })
          this.hooks.onGrabbed()
          sfx.grab()
          cry(this.element, 'grab')
          return
        }
      }
      if (t >= GRAB.startupMs + GRAB.activeMs + GRAB.whiffLagMs) this.grab = null
    } else if (grab.phase === 'hold') {
      if (now - grab.since > GRAB.maxHoldMs) {
        this.releaseHold(true)
        return
      }
      const throwDir: ThrowDir | null = input.upTap
        ? 'up'
        : input.downTap
          ? 'down'
          : input.rightPressed
            ? this.facing === 1
              ? 'forward'
              : 'back'
            : input.leftPressed
              ? this.facing === -1
                ? 'forward'
                : 'back'
              : null
      if (throwDir) {
        this.grab = { phase: 'windup', dir: throwDir, at: now }
        sfx.whoosh(0.7)
        cry(this.element, 'throw')
      } else if ((input.attackPressed || input.grabPressed) && now >= grab.nextPummelAt) {
        grab.pummelAt = now
        grab.nextPummelAt = now + GRAB.pummelCooldownMs
        this.hit(opponent, GRAB.pummelDamage, 0, this.facing, 0, 'pummel', opponent.x, opponent.y)
      }
    } else if (grab.phase === 'windup') {
      if (now - grab.at < THROW_WINDUP_MS[grab.dir]) return
      const th = THROWS[grab.dir]
      const dirX = th.dirX * this.facing
      const release = heldPosition(this.element, opponent.element, this.x, this.y, this.facing, this.grip)
      this.grab = { phase: 'throw', until: now + GRAB.throwLagMs }
      opponent.setHeldBy(null)
      opponent.placeAt(release.x, release.y)
      this.hit(opponent, th.damage, th.power, dirX, th.dirY, 'throw', release.x, release.y)
      if (grab.dir === 'back') this.facing = this.facing === 1 ? -1 : 1
    } else if (now >= grab.until) {
      this.grab = null
    }
  }

  private releaseHold(notify: boolean) {
    if (this.grab?.phase !== 'hold' && this.grab?.phase !== 'windup') return
    this.grab = null
    if (notify) this.hooks.sendGrab({ type: 'release' })
  }

  private updateGrabbed(now: number, input: FrameInput, opponent: RemoteFighter) {
    const grabbed = this.grabbed!
    const throwing = opponent.action === 'throw'
    if (input.anyPressed && !throwing) grabbed.until = Math.max(now + 1, grabbed.until - GRAB.mashMs)
    if (throwing) grabbed.until = Math.max(grabbed.until, now + 200)
    const holding = throwing || opponent.action === 'hold' || opponent.action === 'pummel' || opponent.action === 'grab'
    if (holding) grabbed.holderLostAt = null
    else grabbed.holderLostAt ??= now
    const pos = heldPosition(opponent.element, this.element, opponent.x, opponent.y, opponent.facing, opponent.grip)
    this.body.reset(pos.x, pos.y)
    this.facing = opponent.facing === 1 ? -1 : 1
    const lost = grabbed.holderLostAt !== null && now - grabbed.holderLostAt > 400
    if (now >= grabbed.until || lost || opponent.action === 'dead') this.breakFree(now, opponent, true)
  }

  private breakFree(now: number, opponent: RemoteFighter, notify: boolean) {
    this.grabbed = null
    this.grabImmuneUntil = now + GRAB.immuneMs
    this.body.moves = true
    this.body.setVelocity(opponent.facing * 340, -300)
    this.hooks.onBreakFree(this.x, this.y)
    if (notify) this.hooks.sendGrab({ type: 'release' })
  }

  private updateAttack(now: number, opponent: RemoteFighter) {
    if (!this.attack) return
    if (now >= this.attack.until) {
      this.attack = null
      return
    }
    const { dir } = this.attack
    const spec = moveSpec(this.element, dir)
    if (now - this.attack.at < spec.durationMs * 0.25) return
    const b = attackBox(this.element, this.x, this.y, this.facing, dir)
    const box = new Phaser.Geom.Rectangle(b.x, b.y, b.width, b.height)
    if (!this.attack.hasHit && this.touches(opponent, () => intersectsRect(box, opponent.hurtbox))) {
      this.attack.hasHit = true
      const contact = Phaser.Geom.Rectangle.Intersection(box, opponent.hurtbox)
      const dirX = dir === 'down' ? (Math.sign(opponent.x - this.x) || this.facing) * spec.dirX : spec.dirX * this.facing
      this.hit(opponent, spec.damage, spec.power, dirX, spec.dirY, 'hit', contact.centerX, contact.centerY, dir)
    }
  }

  private startUlt(now: number) {
    popText(this.scene, this.x, this.y - 70, `${ELEMENT_INFO[this.element].ult} !`, '#ffeb3b')
    sfx.ult()
    cry(this.element, 'ult')
    this.attack = null
    this.shielding = false
    this.grab = null
    this.cancelSpecial(now)
    switch (this.element) {
      case 'pierre':
        this.ult = { kind: 'slam', stage: 'falling' }
        break
      case 'feuille': {
        const u = ULTS.feuille
        this.gusts.push(
          new Gust(this.scene, this.x + this.facing * 40, this.y, this.facing, u.radius, u.speed, u.lifeMs, this.color),
        )
        this.ult = { kind: 'gust', castUntil: now + u.castMs }
        break
      }
      case 'ciseaux':
        this.body.setAllowGravity(false)
        this.ult = { kind: 'dash', until: now + ULTS.ciseaux.durationMs, hasHit: false }
        break
    }
  }

  private updateUlt(now: number, grounded: boolean, opponent: RemoteFighter) {
    const ult = this.ult
    if (!ult) return

    if (ult.kind === 'slam' && ult.stage === 'falling' && grounded) {
      const u = ULTS.pierre
      this.ult = { kind: 'slam', stage: 'shock', until: now + u.shockMs }
      shockwave(this.scene, this.x, this.y + 20, u.radius, this.color)
      sfx.quake()
      this.scene.cameras.main.shake(180, 0.012)
      const dx = opponent.x - this.x
      const inRange = Math.hypot(dx, opponent.y - this.y) <= u.radius
      if (this.touches(opponent, () => inRange)) {
        this.hit(opponent, u.damage, u.power, Math.sign(dx) || this.facing, -0.9, 'ult', opponent.x, opponent.y)
      }
    } else if (ult.kind === 'slam' && ult.stage === 'shock' && now >= ult.until) {
      this.ult = null
    } else if (ult.kind === 'gust' && now >= ult.castUntil) {
      this.ult = null
    } else if (ult.kind === 'dash') {
      const blade = new Phaser.Geom.Rectangle(this.body.x - 20, this.body.y - 10, this.body.width + 40, this.body.height + 20)
      if (!ult.hasHit && this.touches(opponent, () => intersectsRect(blade, opponent.hurtbox))) {
        ult.hasHit = true
        const u = ULTS.ciseaux
        this.hit(opponent, u.damage, u.power, this.facing, -0.45, 'ult', opponent.x, opponent.y)
      }
      if (now >= ult.until) {
        this.cancelUlt()
        this.body.velocity.x *= 0.3
      }
    }
  }

  private cancelUlt() {
    if (this.ult?.kind === 'dash') this.body.setAllowGravity(true)
    this.ult = null
  }

  private touches(opponent: RemoteFighter, test: () => boolean) {
    return opponent.canBeHit && test()
  }

  private hit(opponent: RemoteFighter, damage: number, power: number, dirX: number, dirY: number, kind: HitKind, x: number, y: number, move?: MoveId) {
    const shielded = opponent.action === 'shield' && kind !== 'throw' && kind !== 'pummel'
    if (move) {
      const f = this.stale.use(move)
      damage = staleDamage(damage, f)
      power = stalePower(power, f)
    }
    this.hooks.sendHit({ damage, power, dirX, dirY, kind })
    if (shielded) sfx.shieldHit()
    else if (kind === 'pummel') sfx.pummel()
    else if (kind === 'trap') sfx.trapSnap()
    else if (kind === 'strong') {
      sfx.strongHit()
      cry(opponent.element, 'hurt', 1)
    } else {
      sfx.hit(Math.min(1, damage / 20 + (kind === 'ult' ? 0.4 : 0)))
      cry(opponent.element, 'hurt', 0.7)
    }
    const stop = kind === 'pummel' ? 60 : hitstopMs(damage) * (shielded ? 0.6 : kind === 'strong' ? 1.5 : 1)
    if (shielded) opponent.view.shieldHit()
    else opponent.view.hurt(kind === 'pummel' ? 0.25 : Math.min(1, power / 650), stop)
    if (kind !== 'throw' && kind !== 'pummel' && kind !== 'trap' && !(kind === 'special' && this.element === 'pierre')) {
      this.freeze(this.scene.time.now, stop)
    }
    this.hooks.onHitLanded({ x, y, damage, kind, shielded, dirX, dirY })
  }

  private freeze(now: number, ms: number) {
    if (!this.resumeVelocity) this.resumeVelocity = { x: this.body.velocity.x, y: this.body.velocity.y }
    this.freezeUntil = Math.max(this.freezeUntil, now + ms)
    this.body.moves = false
    this.body.setVelocity(0, 0)
  }

  private die(now: number) {
    cry(this.element, 'ko')
    this.hooks.onDeath(this.x, this.y)
    this.hooks.reportKo()
    this.releaseHold(true)
    this.cancelUlt()
    this.cancelSpecial(now)
    this.trappedUntil = 0
    this.attack = null
    this.strong = null
    this.ledge = null
    this.grab = null
    this.shielding = false
    this.airDodge = null
    this.launching = false
    this.deadUntil = now + RESPAWN_DELAY_MS
    this.body.stop()
    this.body.enable = false
  }

  private respawn(now: number) {
    this.deadUntil = null
    this.damage = 0
    this.hitstunUntil = 0
    this.dizzyUntil = 0
    this.freezeUntil = 0
    this.resumeVelocity = null
    this.shield = SHIELD.max
    this.invincibleUntil = now + RESPAWN_INVINCIBILITY_MS
    this.airJumpsLeft = this.stats.airJumps
    this.body.enable = true
    this.body.moves = true
    this.body.reset(RESPAWN_POINT.x, RESPAWN_POINT.y)
  }

  private syncView(now: number) {
    const action = this.currentAction(now)
    if (action !== this.viewAction) {
      this.viewAction = action
      this.actionAt = this.attack && action.startsWith('attack') ? this.attack.at : now
    }
    const frozen = now < this.freezeUntil
    const v = frozen && this.resumeVelocity ? this.resumeVelocity : this.body.velocity
    this.view.render(
      {
        x: this.x,
        y: this.y,
        vx: frozen ? 0 : v.x,
        vy: frozen ? 0 : v.y,
        facing: this.facing,
        grounded: this.grounded,
        action,
        actionAt: this.actionAt,
        damage: this.damage,
        charge: this.charge(now),
        shield: this.shield / SHIELD.max,
        grip: this.grip,
        held: this.isHolding ? this.opponentElement : undefined,
        blinking: action === 'invincible',
        visible: this.deadUntil === null,
      },
      now,
      this.scene.game.loop.delta,
    )
  }
}

const IDLE_INPUT: FrameInput = {
  left: false,
  right: false,
  up: false,
  down: false,
  jumpPressed: false,
  downPressed: false,
  upTap: false,
  downTap: false,
  leftPressed: false,
  rightPressed: false,
  attackPressed: false,
  attack: false,
  ultPressed: false,
  shield: false,
  grabPressed: false,
  specialPressed: false,
  special: false,
  anyPressed: false,
}

function approach(value: number, target: number, maxDelta: number) {
  if (value < target) return Math.min(value + maxDelta, target)
  return Math.max(value - maxDelta, target)
}

const intersectsRect = (a: Phaser.Geom.Rectangle, b: Phaser.Geom.Rectangle) =>
  Phaser.Geom.Intersects.RectangleToRectangle(a, b)
const intersectsCircle = (c: Phaser.Geom.Circle, r: Phaser.Geom.Rectangle) =>
  Phaser.Geom.Intersects.CircleToRectangle(c, r)
