import * as Phaser from 'phaser'
import type { FighterSnapshot, HitEvent } from '../../../shared/protocol'
import type { Element } from '../../../shared/rules'
import { ELEMENT_INFO } from '../elements'
import { RESPAWN_DELAY_MS, RESPAWN_INVINCIBILITY_MS, RESPAWN_POINT, STAGE_TOP, isOutOfBounds } from '../../../shared/arena'
import type { FrameInput } from './controls'
import { Gust, flashRect, popText, shockwave } from './effects'
import { FIGHTER_STATS, ULTS, hitstunMs, knockbackSpeed, type FighterStats } from '../../../shared/fighters'
import { FighterView, attackHitbox } from './FighterView'
import type { RemoteFighter } from './RemoteFighter'

const DROP_THROUGH_MS = 250
const FAST_FALL_SPEED = 950

export interface LocalFighterHooks {
  sendHit: (hit: HitEvent) => void
  requestUlt: () => Promise<boolean>
  hasUltLeft: () => boolean
  reportKo: () => void
}

type UltState =
  | { kind: 'slam'; stage: 'falling' }
  | { kind: 'slam'; stage: 'shock'; until: number }
  | { kind: 'gust'; castUntil: number }
  | { kind: 'dash'; until: number; hasHit: boolean }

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
  private attack: { until: number; hasHit: boolean } | null = null
  private attackReadyAt = 0
  private ult: UltState | null = null
  private ultPending = false
  private deadUntil: number | null = null
  private dropUntil = 0
  private gusts: Gust[] = []
  private lastAfterimageAt = 0
  private destroyed = false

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
  }

  get x() {
    return this.body.center.x
  }
  get y() {
    return this.body.center.y
  }

  isDropping(now: number) {
    return now < this.dropUntil
  }

  update(now: number, dtMs: number, input: FrameInput, opponent: RemoteFighter) {
    this.gusts = this.gusts.filter((g) => {
      const alive = g.update(now, dtMs)
      if (alive && !g.hasHit && this.touches(opponent, () => intersectsCircle(g.circle, opponent.hurtbox))) {
        g.hasHit = true
        const u = ULTS.feuille
        this.hit(opponent, u.damage, u.power, g.dir, -0.5)
      }
      return alive
    })

    if (this.deadUntil !== null) {
      if (now >= this.deadUntil) this.respawn(now)
      else return this.syncView(now)
    }

    const grounded = this.body.blocked.down || this.body.touching.down
    if (grounded) this.airJumpsLeft = this.stats.airJumps
    const inHitstun = now < this.hitstunUntil
    const busy = inHitstun || this.ult?.kind === 'slam' || this.ult?.kind === 'dash'

    this.move(now, dtMs, input, grounded, inHitstun, busy)
    if (!busy) this.handleActions(now, input, grounded)
    this.updateAttack(now, opponent)
    this.updateUlt(now, grounded, opponent)

    if (isOutOfBounds(this.x, this.y)) this.die(now)
    this.syncView(now)
  }

  applyHit(hit: HitEvent, now: number) {
    if (this.deadUntil !== null || now < this.invincibleUntil) return
    this.damage += hit.damage
    const len = Math.hypot(hit.dirX, hit.dirY) || 1
    const speed = knockbackSpeed(hit.power, this.damage, this.stats.weight)
    this.cancelUlt()
    this.attack = null
    this.body.setVelocity((hit.dirX / len) * speed, (hit.dirY / len) * speed)
    this.hitstunUntil = now + hitstunMs(speed)
    this.view.flash()
  }

  snapshot(now: number): FighterSnapshot {
    let action: FighterSnapshot['action'] = 'idle'
    if (this.deadUntil !== null) action = 'dead'
    else if (this.isUltVisible(now)) action = 'ult'
    else if (this.attack) action = 'attack'
    else if (now < this.hitstunUntil) action = 'hitstun'
    else if (now < this.invincibleUntil) action = 'invincible'
    return {
      x: Math.round(this.x),
      y: Math.round(this.y),
      vx: Math.round(this.body.velocity.x),
      vy: Math.round(this.body.velocity.y),
      facing: this.facing,
      damage: this.damage,
      action,
    }
  }

  destroy() {
    this.destroyed = true
    this.gusts.forEach((g) => g.destroy())
    this.view.destroy()
  }

  private move(now: number, dtMs: number, input: FrameInput, grounded: boolean, inHitstun: boolean, busy: boolean) {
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
    if (inHitstun) {
      v.x *= Math.pow(0.5, dtMs / 700)
      return
    }

    const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0)
    if (dir !== 0 && !this.attack) this.facing = dir as 1 | -1
    const accel = grounded ? this.stats.groundAccel : this.stats.airAccel
    v.x = approach(v.x, dir * this.stats.runSpeed, (accel * dtMs) / 1000)

    if (busy) return
    if (input.downPressed && grounded && this.body.bottom < STAGE_TOP - 4) {
      this.dropUntil = now + DROP_THROUGH_MS
    } else if (input.down && !grounded && v.y > -50) {
      v.y = Math.max(v.y, FAST_FALL_SPEED)
    }
  }

  private handleActions(now: number, input: FrameInput, grounded: boolean) {
    if (input.jumpPressed) {
      if (grounded) this.body.setVelocityY(-this.stats.jumpSpeed)
      else if (this.airJumpsLeft > 0) {
        this.airJumpsLeft -= 1
        this.body.setVelocityY(-this.stats.jumpSpeed * 0.9)
      }
    }

    if (input.attackPressed && now >= this.attackReadyAt && !this.ult) {
      const { durationMs, cooldownMs } = this.stats.attack
      this.attack = { until: now + durationMs, hasHit: false }
      this.attackReadyAt = now + cooldownMs
      flashRect(this.scene, attackHitbox(this.element, this.x, this.y, this.facing), durationMs)
    }

    if (input.ultPressed && !this.ult && !this.ultPending && this.hooks.hasUltLeft()) {
      this.ultPending = true
      this.hooks.requestUlt().then((granted) => {
        this.ultPending = false
        if (granted && !this.destroyed && this.deadUntil === null) this.startUlt(this.scene.time.now)
      })
    }
  }

  private updateAttack(now: number, opponent: RemoteFighter) {
    if (!this.attack) return
    if (now >= this.attack.until) {
      this.attack = null
      return
    }
    const box = attackHitbox(this.element, this.x, this.y, this.facing)
    if (!this.attack.hasHit && this.touches(opponent, () => intersectsRect(box, opponent.hurtbox))) {
      this.attack.hasHit = true
      this.hit(opponent, this.stats.attack.damage, this.stats.attack.power, this.facing, -0.55)
    }
  }

  private startUlt(now: number) {
    popText(this.scene, this.x, this.y - 60, `${ELEMENT_INFO[this.element].ult} !`, '#ffeb3b')
    this.attack = null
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
      shockwave(this.scene, this.x, this.y, u.radius, this.color)
      this.scene.cameras.main.shake(150, 0.01)
      const dx = opponent.x - this.x
      const inRange = Math.hypot(dx, opponent.y - this.y) <= u.radius
      if (this.touches(opponent, () => inRange)) this.hit(opponent, u.damage, u.power, Math.sign(dx) || this.facing, -0.9)
    } else if (ult.kind === 'slam' && ult.stage === 'shock' && now >= ult.until) {
      this.ult = null
    } else if (ult.kind === 'gust' && now >= ult.castUntil) {
      this.ult = null
    } else if (ult.kind === 'dash') {
      if (now - this.lastAfterimageAt > 30) {
        this.view.ghost()
        this.lastAfterimageAt = now
      }
      const blade = new Phaser.Geom.Rectangle(this.body.x - 20, this.body.y - 10, this.body.width + 40, this.body.height + 20)
      if (!ult.hasHit && this.touches(opponent, () => intersectsRect(blade, opponent.hurtbox))) {
        ult.hasHit = true
        const u = ULTS.ciseaux
        this.hit(opponent, u.damage, u.power, this.facing, -0.45)
      }
      if (now >= ult.until) {
        this.cancelUlt()
        this.body.velocity.x *= 0.3
      }
    }
  }

  private isUltVisible(now: number) {
    const ult = this.ult
    if (!ult) return false
    if (ult.kind === 'slam') return ult.stage === 'shock' && now < ult.until
    if (ult.kind === 'gust') return now < ult.castUntil
    return true
  }

  private cancelUlt() {
    if (this.ult?.kind === 'dash') this.body.setAllowGravity(true)
    this.ult = null
  }

  private touches(opponent: RemoteFighter, test: () => boolean) {
    return opponent.canBeHit && test()
  }

  private hit(opponent: RemoteFighter, damage: number, power: number, dirX: number, dirY: number) {
    opponent.view.flash()
    this.hooks.sendHit({ damage, power, dirX, dirY })
  }

  private die(now: number) {
    this.hooks.reportKo()
    this.cancelUlt()
    this.attack = null
    this.deadUntil = now + RESPAWN_DELAY_MS
    this.body.stop()
    this.body.enable = false
  }

  private respawn(now: number) {
    this.deadUntil = null
    this.damage = 0
    this.hitstunUntil = 0
    this.invincibleUntil = now + RESPAWN_INVINCIBILITY_MS
    this.airJumpsLeft = this.stats.airJumps
    this.body.enable = true
    this.body.reset(RESPAWN_POINT.x, RESPAWN_POINT.y)
  }

  private syncView(now: number) {
    this.view.place(this.x, this.y, this.facing, this.deadUntil === null, now < this.invincibleUntil)
  }
}

function approach(value: number, target: number, maxDelta: number) {
  if (value < target) return Math.min(value + maxDelta, target)
  return Math.max(value - maxDelta, target)
}

const intersectsRect = (a: Phaser.Geom.Rectangle, b: Phaser.Geom.Rectangle) =>
  Phaser.Geom.Intersects.RectangleToRectangle(a, b)
const intersectsCircle = (c: Phaser.Geom.Circle, r: Phaser.Geom.Rectangle) =>
  Phaser.Geom.Intersects.CircleToRectangle(c, r)
