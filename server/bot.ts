import { io, type Socket } from 'socket.io-client'
import {
  FLOATING,
  FLOATING_HEIGHT,
  RESPAWN_DELAY_MS,
  RESPAWN_INVINCIBILITY_MS,
  RESPAWN_POINT,
  SPAWNS,
  STAGE,
  STAGE_TOP,
  isOutOfBounds,
} from '../shared/arena'
import {
  ATTACK_LUNGE,
  FIGHTER_STATS,
  GRAB,
  GRAVITY,
  SHIELD,
  THROWS,
  THROW_WINDUP_MS,
  ULTS,
  attackBox,
  moveSpec,
  throwGrip,
  type AttackDir,
  grabBox,
  grabHoldMs,
  heldPosition,
  hitstopMs,
  hitstunMs,
  hurtBox,
  knockbackSpeed,
  type Box,
  type FighterStats,
  type ThrowDir,
} from '../shared/fighters'
import type {
  ClientToServerEvents,
  FighterAction,
  FighterSnapshot,
  GrabEvent,
  HitEvent,
  HitKind,
  RoomState,
  ServerToClientEvents,
} from '../shared/protocol'
import { ELEMENTS, MEDKIT, otherSlot, type Element, type Slot } from '../shared/rules'

const TICK_MS = 1000 / 60
const SNAPSHOT_INTERVAL_MS = 33
const ATTACK_CHANCE = 0.06
const ULT_CHANCE = 0.01
const SHIELD_CHANCE = 0.4
const GRAB_CHANCE = 0.012

type BotSocket = Socket<ServerToClientEvents, ClientToServerEvents>

export interface BotOptions {
  url: string
  code: string
  name?: string
}

export function startBot({ url, code, name = 'Bot' }: BotOptions): () => void {
  const socket: BotSocket = io(url, { transports: ['websocket'], reconnection: false })
  let slot: Slot | null = null
  let fight: BotFight | null = null
  let lastChoiceRound = 0
  let rematchAsked = false
  let readyAsked = false
  const timers = new Set<NodeJS.Timeout>()
  const later = (fn: () => void, ms: number) => {
    const t = setTimeout(() => {
      timers.delete(t)
      fn()
    }, ms)
    timers.add(t)
  }

  const stop = () => {
    fight?.stop()
    fight = null
    timers.forEach(clearTimeout)
    socket.close()
  }

  socket.on('connect', () => {
    socket.emit('room:join', { code, name }, (res) => {
      if (res.ok) slot = res.slot
      else {
        console.warn(`[bot] impossible de rejoindre ${code} : ${res.error}`)
        stop()
      }
    })
  })

  socket.on('room:state', (state: RoomState) => {
    if (slot === null) return
    if (state.players.length < 2 && state.phase === 'waiting') return stop()

    const me = state.players.find((p) => p.slot === slot)
    if (state.phase === 'rps' && me && !me.hasChosen && lastChoiceRound !== state.round) {
      lastChoiceRound = state.round
      later(() => {
        const element = ELEMENTS[Math.floor(Math.random() * ELEMENTS.length)]
        socket.emit('rps:choose', { element }, () => {})
      }, 500 + Math.random() * 1000)
    }

    if (state.phase === 'fight-intro' && me && !me.fightReady && !readyAsked) {
      readyAsked = true
      later(() => socket.emit('fight:ready', () => {}), 2000 + Math.random() * 1500)
    }
    if (state.phase !== 'fight-intro') readyAsked = false

    if (state.phase === 'fight' && state.fight) {
      if (!fight) fight = new BotFight(socket, slot, state)
      else fight.updateState(state)
    } else if (fight) {
      fight.stop()
      fight = null
    }

    if (state.phase === 'over' && !rematchAsked) {
      rematchAsked = true
      later(() => socket.emit('match:rematch'), 2500)
    }
    if (state.phase !== 'over') rematchAsked = false
  })

  socket.on('disconnect', stop)
  return stop
}

type UltState =
  | { kind: 'slam'; stage: 'falling' }
  | { kind: 'slam'; stage: 'shock'; until: number }
  | { kind: 'gust'; castUntil: number }
  | { kind: 'dash'; until: number; hasHit: boolean }

type GrabState =
  | { phase: 'reach'; at: number }
  | { phase: 'hold'; since: number; pummels: number; nextAt: number; pummelAt: number }
  | { phase: 'windup'; dir: ThrowDir; at: number }
  | { phase: 'throw'; until: number }

const HOLD_GRIP = -0.28

interface BotGust {
  x: number
  y: number
  dir: 1 | -1
  dieAt: number
  hasHit: boolean
}

class BotFight {
  private readonly element: Element
  private readonly opponentElement: Element
  private readonly stats: FighterStats
  private state: RoomState
  private x: number
  private y: number
  private vx = 0
  private vy = 0
  private facing: 1 | -1
  private damage = 0
  private grounded = false
  private airJumpsLeft: number
  private hitstunUntil = 0
  private invincibleUntil = 0
  private deadUntil: number | null = null
  private attack: { at: number; until: number; hasHit: boolean; dir: AttackDir } | null = null
  private medkitClaimed = 0
  private attackReadyAt = 0
  private ult: UltState | null = null
  private ultPending = false
  private dropUntil = 0
  private gusts: BotGust[] = []
  private shield: number = SHIELD.max
  private shieldUntil = 0
  private shieldStunUntil = 0
  private dizzyUntil = 0
  private grab: GrabState | null = null
  private grabbed: { until: number; nextMashAt: number } | null = null
  private grabImmuneUntil = 0
  private freezeUntil = 0
  private resume: { vx: number; vy: number } | null = null
  private opponent: FighterSnapshot | null = null
  private lastTick = performance.now()
  private lastSnapshotAt = 0
  private readonly loop: NodeJS.Timeout
  private readonly onHit = (hit: HitEvent) => this.applyHit(hit, performance.now())
  private readonly onGrab = (event: GrabEvent) => this.onGrabEvent(event, performance.now())
  private readonly onSnapshot = (s: FighterSnapshot) => {
    const previous = this.opponent?.action
    this.opponent = s
    if (s.action.startsWith('attack') && previous !== s.action) this.maybeShield(performance.now())
  }

  constructor(
    private readonly socket: BotSocket,
    private readonly slot: Slot,
    state: RoomState,
  ) {
    this.state = state
    this.element = state.fight!.elements[slot]
    this.opponentElement = state.fight!.elements[otherSlot(slot)]
    this.stats = FIGHTER_STATS[this.element]
    this.x = SPAWNS[slot].x
    this.y = SPAWNS[slot].y
    this.facing = slot === 0 ? 1 : -1
    this.airJumpsLeft = this.stats.airJumps
    socket.on('fight:hit', this.onHit)
    socket.on('fight:grab', this.onGrab)
    socket.on('fight:snapshot', this.onSnapshot)
    this.loop = setInterval(() => this.tick(), TICK_MS)
  }

  updateState(state: RoomState) {
    this.state = state
  }

  stop() {
    clearInterval(this.loop)
    this.socket.off('fight:hit', this.onHit)
    this.socket.off('fight:grab', this.onGrab)
    this.socket.off('fight:snapshot', this.onSnapshot)
  }

  private tick() {
    const now = performance.now()
    const dtMs = Math.min(now - this.lastTick, 50)
    this.lastTick = now
    this.step(now, dtMs)
    if (now - this.lastSnapshotAt >= SNAPSHOT_INTERVAL_MS) {
      this.lastSnapshotAt = now
      this.socket.emit('fight:snapshot', this.snapshot(now))
    }
  }

  private step(now: number, dtMs: number) {
    const dt = dtMs / 1000
    this.updateGusts(now, dt)

    if (this.deadUntil !== null) {
      if (now >= this.deadUntil) this.respawn(now)
      return
    }
    if (this.grabbed) return this.updateGrabbed(now)
    if (now < this.freezeUntil) return
    if (this.resume) {
      this.vx = this.resume.vx
      this.vy = this.resume.vy
      this.resume = null
    }

    const stunned = now < this.hitstunUntil || now < this.dizzyUntil
    const shielding = this.isShielding(now)
    if (shielding) this.shield -= SHIELD.drainPerSec * dt
    else this.shield = Math.min(SHIELD.max, this.shield + SHIELD.regenPerSec * dt)

    if (this.ult?.kind === 'dash') {
      this.vx = this.facing * ULTS.ciseaux.speed
      this.vy = 0
    } else if (this.ult?.kind === 'slam') {
      this.vx = 0
      if (this.ult.stage === 'falling') this.vy = ULTS.pierre.slamSpeed
    } else if (stunned) {
      this.vx *= Math.pow(this.grounded ? 0.05 : 0.5, dtMs / 700)
    } else if (this.grab || shielding || (this.attack && this.grounded)) {
      this.vx = approach(this.vx, 0, ((this.attack ? 900 : 3000) * dtMs) / 1000)
    } else {
      this.think(now, dtMs)
    }

    if (this.ult?.kind !== 'dash') this.vy += (GRAVITY + this.stats.gravityOffset) * dt
    this.moveAndCollide(dt, now < this.dropUntil)
    if (this.grounded) this.airJumpsLeft = this.stats.airJumps
    if (!this.grounded) this.shieldUntil = 0

    this.updateAttack(now)
    this.updateGrab(now)
    this.updateUlt(now)
    this.checkMedkit()
    if (isOutOfBounds(this.x, this.y)) this.die(now)
  }

  private isShielding(now: number) {
    return (now < this.shieldUntil || now < this.shieldStunUntil) && this.grounded && this.deadUntil === null
  }

  private maybeShield(now: number) {
    const opp = this.opponent
    if (!opp || !this.grounded || this.attack || this.ult || this.grab || now < this.hitstunUntil) return
    if (now < this.dizzyUntil || this.shield < SHIELD.minToRaise + 10) return
    if (Math.abs(opp.x - this.x) > 150 || Math.abs(opp.y - this.y) > 70) return
    if (Math.random() < SHIELD_CHANCE) this.shieldUntil = now + 350 + Math.random() * 350
  }

  private think(now: number, dtMs: number) {
    const stageLeft = STAGE.x - STAGE.width / 2
    const stageRight = STAGE.x + STAGE.width / 2
    const opp = this.opponent
    let dir = 0

    const offStage = this.x < stageLeft + 10 || this.x > stageRight - 10
    if (offStage && !this.grounded) {
      dir = this.x < STAGE.x ? 1 : -1
      if (this.vy > 0 && this.y > STAGE_TOP - 120 && this.airJumpsLeft > 0) this.jump()
    } else if (this.wantsMedkit()) {
      const kit = this.state.fight!.medkit!
      dir = Math.abs(kit.x - this.x) > 10 ? Math.sign(kit.x - this.x) : 0
      if (kit.y < this.y - 60 && this.grounded && Math.random() < 0.08) this.jump()
      if (kit.y > this.y + 60 && this.grounded && this.y + this.stats.height / 2 < STAGE_TOP - 4) this.dropUntil = now + 250
    } else if (opp && opp.action !== 'dead') {
      const dx = opp.x - this.x
      const dy = opp.y - this.y
      const oppWidth = FIGHTER_STATS[this.opponentElement].width
      const reach = this.stats.width / 2 + this.stats.attack.range + oppWidth / 2 - 12
      if (!this.attack) this.facing = dx >= 0 ? 1 : -1

      if (Math.abs(dx) > reach * 0.8) dir = Math.sign(dx)
      if ((dir < 0 && this.x < stageLeft + 40) || (dir > 0 && this.x > stageRight - 40)) dir = 0

      if (dy < -90 && Math.abs(dx) < 300) {
        if (this.grounded && Math.random() < 0.05) this.jump()
        else if (!this.grounded && this.vy > -150 && this.airJumpsLeft > 0) this.jump()
      }
      if (dy > 90 && this.grounded && this.y + this.stats.height / 2 < STAGE_TOP - 4 && Math.random() < 0.05) {
        this.dropUntil = now + 250
      }

      const canBeHit = opp.action !== 'invincible' && opp.action !== 'grabbed'
      const close = Math.abs(dx) <= reach && Math.abs(dy) < 60
      const grabbable = opp.action !== 'invincible' && opp.action !== 'hitstun' && opp.grounded && this.grounded
      if (grabbable && Math.abs(dx) < this.stats.width / 2 + oppWidth / 2 + GRAB.range - 6 && Math.abs(dy) < 40) {
        const chance = opp.action === 'shield' ? 0.25 : GRAB_CHANCE
        if (!this.ult && !this.attack && Math.random() < chance) {
          this.grab = { phase: 'reach', at: now }
          this.vx *= 0.3
          return
        }
      }
      if (canBeHit && close && now >= this.attackReadyAt && !this.ult && opp.action !== 'shield') {
        if (Math.random() < ATTACK_CHANCE) this.startAttack(now, this.grounded && Math.random() < 0.25 ? 'down' : 'side')
      }
      if (canBeHit && now >= this.attackReadyAt && !this.ult && Math.abs(dx) < 50) {
        if (dy < -40 && dy > -140 && Math.random() < ATTACK_CHANCE) this.startAttack(now, 'up')
        if (dy > 40 && dy < 140 && !this.grounded && Math.random() < ATTACK_CHANCE) this.startAttack(now, 'downAir')
      }
      if (canBeHit && opp.damage >= 50 && Math.abs(dx) < 260 && Math.abs(dy) < 80 && Math.random() < ULT_CHANCE) {
        this.requestUlt()
      }
    } else {
      dir = Math.abs(this.x - STAGE.x) > 60 ? Math.sign(STAGE.x - this.x) : 0
    }

    const accel = this.grounded ? this.stats.groundAccel : this.stats.airAccel
    this.vx = approach(this.vx, dir * this.stats.runSpeed, (accel * dtMs) / 1000)
  }

  private jump() {
    if (this.grounded) this.vy = -this.stats.jumpSpeed
    else if (this.airJumpsLeft > 0) {
      this.airJumpsLeft -= 1
      this.vy = -this.stats.jumpSpeed * 0.9
    }
  }

  private moveAndCollide(dt: number, dropping: boolean) {
    const halfW = this.stats.width / 2
    const halfH = this.stats.height / 2
    const prevBottom = this.y + halfH
    const prevTop = this.y - halfH
    this.x += this.vx * dt
    this.y += this.vy * dt
    this.grounded = false

    const left = STAGE.x - STAGE.width / 2
    const right = STAGE.x + STAGE.width / 2
    const bottom = STAGE.y + STAGE.height / 2
    if (this.x + halfW > left && this.x - halfW < right && this.y + halfH > STAGE_TOP && this.y - halfH < bottom) {
      const pushUp = this.y + halfH - STAGE_TOP
      const pushDown = bottom - (this.y - halfH)
      const pushSide = Math.min(this.x + halfW - left, right - (this.x - halfW))
      if (prevBottom <= STAGE_TOP + 1 || pushUp <= Math.min(pushDown, pushSide)) {
        this.y = STAGE_TOP - halfH
        this.vy = Math.min(this.vy, 0)
        this.grounded = true
      } else if (prevTop >= bottom - 1 || pushDown <= pushSide) {
        this.y = bottom + halfH
        this.vy = Math.max(this.vy, 0)
      } else {
        this.x = this.x < STAGE.x ? left - halfW : right + halfW
        this.vx = 0
      }
    }

    for (const p of dropping ? [] : FLOATING) {
      const top = p.y - FLOATING_HEIGHT / 2
      const overlapsX = this.x + halfW > p.x - p.width / 2 && this.x - halfW < p.x + p.width / 2
      if (overlapsX && this.vy >= 0 && prevBottom <= top + 1 && this.y + halfH >= top) {
        this.y = top - halfH
        this.vy = 0
        this.grounded = true
      }
    }
  }

  private startAttack(now: number, dir: AttackDir) {
    const spec = moveSpec(this.element, dir)
    this.attack = { at: now, until: now + spec.durationMs, hasHit: false, dir }
    this.attackReadyAt = now + this.stats.attack.cooldownMs * 1.5
    if (dir === 'side') {
      const lunge = this.grounded ? ATTACK_LUNGE : ATTACK_LUNGE * 0.5
      const max = this.stats.runSpeed * 1.25
      this.vx = Math.max(-max, Math.min(max, this.vx + this.facing * lunge))
    } else if (dir === 'downAir') this.vy = Math.max(this.vy, 260)
  }

  private wantsMedkit() {
    const kit = this.state.fight?.medkit
    return !!kit && this.damage >= 15 && kit.id !== this.medkitClaimed
  }

  private checkMedkit() {
    const kit = this.state.fight?.medkit
    if (!kit || this.damage <= 0 || kit.id === this.medkitClaimed) return
    const box = { x: kit.x - MEDKIT.width / 2, y: kit.y - MEDKIT.height / 2, width: MEDKIT.width, height: MEDKIT.height }
    if (!boxesOverlap(box, hurtBox(this.element, this.x, this.y))) return
    this.medkitClaimed = kit.id
    this.socket.timeout(2000).emit('fight:medkit', { id: kit.id }, (err, res) => {
      if (!err && res.ok) this.damage = Math.max(0, this.damage - MEDKIT.heal)
    })
  }

  private updateAttack(now: number) {
    if (!this.attack) return
    if (now >= this.attack.until) {
      this.attack = null
      return
    }
    const { dir } = this.attack
    const spec = moveSpec(this.element, dir)
    if (now - this.attack.at < spec.durationMs * 0.25) return
    if (!this.attack.hasHit && this.touches(attackBox(this.element, this.x, this.y, this.facing, dir))) {
      this.attack.hasHit = true
      const oppX = this.opponent?.x ?? this.x
      const dirX = dir === 'down' ? (Math.sign(oppX - this.x) || this.facing) * spec.dirX : spec.dirX * this.facing
      this.sendHit(spec.damage, spec.power, dirX, spec.dirY, 'hit')
    }
  }

  private updateGrab(now: number) {
    const grab = this.grab
    const opp = this.opponent
    if (!grab) return
    if (grab.phase === 'reach') {
      const t = now - grab.at
      const active = t >= GRAB.startupMs && t < GRAB.startupMs + GRAB.activeMs
      const grabbable = opp && !['dead', 'invincible', 'grabbed', 'hitstun'].includes(opp.action) && opp.grounded
      if (active && opp && grabbable && boxesOverlap(grabBox(this.element, this.x, this.y, this.facing), hurtBox(this.opponentElement, opp.x, opp.y))) {
        this.grab = { phase: 'hold', since: now, pummels: Math.floor(Math.random() * 3), nextAt: now + 300, pummelAt: -1e9 }
        this.vx = 0
        this.socket.emit('fight:grab', { type: 'grab' })
        return
      }
      if (t >= GRAB.startupMs + GRAB.activeMs + GRAB.whiffLagMs) this.grab = null
    } else if (grab.phase === 'hold') {
      if (now - grab.since > GRAB.maxHoldMs) {
        this.grab = null
        this.socket.emit('fight:grab', { type: 'release' })
        return
      }
      if (now < grab.nextAt) return
      if (grab.pummels > 0) {
        grab.pummels -= 1
        grab.pummelAt = now
        grab.nextAt = now + GRAB.pummelCooldownMs + 80
        this.sendHit(GRAB.pummelDamage, 0, this.facing, 0, 'pummel')
        return
      }
      const towardEdge = this.x < STAGE.x ? -1 : 1
      const r = Math.random()
      const dirName: ThrowDir = r < 0.15 ? 'up' : r < 0.25 ? 'down' : towardEdge === this.facing ? 'forward' : 'back'
      this.grab = { phase: 'windup', dir: dirName, at: now }
    } else if (grab.phase === 'windup') {
      if (now - grab.at < THROW_WINDUP_MS[grab.dir]) return
      const th = THROWS[grab.dir]
      this.sendHit(th.damage, th.power, th.dirX * this.facing, th.dirY, 'throw')
      if (grab.dir === 'back') this.facing = this.facing === 1 ? -1 : 1
      this.grab = { phase: 'throw', until: now + GRAB.throwLagMs }
    } else if (now >= grab.until) {
      this.grab = null
    }
  }

  private onGrabEvent(event: GrabEvent, now: number) {
    if (event.type === 'release') {
      if (this.grab?.phase === 'hold' || this.grab?.phase === 'windup') {
        this.grab = null
        this.vx = -this.facing * 260
        this.vy = -120
      }
      if (this.grabbed) this.breakFree(now, false)
      return
    }
    if (this.deadUntil !== null || now < this.invincibleUntil || now < this.grabImmuneUntil || this.grab?.phase === 'hold' || this.grab?.phase === 'windup') {
      this.socket.emit('fight:grab', { type: 'release' })
      return
    }
    this.ult = null
    this.attack = null
    this.grab = null
    this.shieldUntil = 0
    this.dizzyUntil = 0
    this.hitstunUntil = 0
    this.freezeUntil = 0
    this.resume = null
    this.vx = 0
    this.vy = 0
    this.grabbed = { until: now + grabHoldMs(this.damage) * (0.6 + Math.random() * 0.3), nextMashAt: now }
  }

  private updateGrabbed(now: number) {
    const opp = this.opponent
    const grabbed = this.grabbed!
    if (opp) {
      const pos = heldPosition(this.opponentElement, this.element, opp.x, opp.y, opp.facing, opp.grip ?? 0)
      this.x = pos.x
      this.y = pos.y
      this.facing = opp.facing === 1 ? -1 : 1
    }
    const holding = opp && ['hold', 'pummel', 'grab', 'throw'].includes(opp.action)
    if (opp?.action === 'throw') grabbed.until = Math.max(grabbed.until, now + 200)
    if (now >= grabbed.until || !holding) this.breakFree(now, true)
  }

  private breakFree(now: number, notify: boolean) {
    const holderFacing = this.opponent?.facing ?? -this.facing
    this.grabbed = null
    this.grabImmuneUntil = now + GRAB.immuneMs
    this.vx = holderFacing * 300
    this.vy = -260
    if (notify) this.socket.emit('fight:grab', { type: 'release' })
  }

  private requestUlt() {
    const ultsLeft = this.state.fight?.ultsLeft[this.slot] ?? 0
    if (this.ultPending || this.ult || ultsLeft <= 0 || this.state.winner !== null) return
    this.ultPending = true
    this.socket.timeout(2000).emit('fight:ult', (err, res) => {
      this.ultPending = false
      const free = !this.grabbed && this.deadUntil === null && performance.now() >= this.hitstunUntil
      if (!err && res.ok && free) this.startUlt(performance.now())
    })
  }

  private startUlt(now: number) {
    this.attack = null
    this.grab = null
    this.shieldUntil = 0
    if (this.element === 'pierre') this.ult = { kind: 'slam', stage: 'falling' }
    if (this.element === 'feuille') {
      const u = ULTS.feuille
      this.gusts.push({ x: this.x + this.facing * 40, y: this.y, dir: this.facing, dieAt: now + u.lifeMs, hasHit: false })
      this.ult = { kind: 'gust', castUntil: now + u.castMs }
    }
    if (this.element === 'ciseaux') this.ult = { kind: 'dash', until: now + ULTS.ciseaux.durationMs, hasHit: false }
  }

  private updateUlt(now: number) {
    const ult = this.ult
    if (!ult) return
    if (ult.kind === 'slam' && ult.stage === 'falling' && this.grounded) {
      const u = ULTS.pierre
      this.ult = { kind: 'slam', stage: 'shock', until: now + u.shockMs }
      const opp = this.opponent
      if (opp && this.canHitOpponent() && Math.hypot(opp.x - this.x, opp.y - this.y) <= u.radius) {
        this.sendHit(u.damage, u.power, Math.sign(opp.x - this.x) || this.facing, -0.9, 'ult')
      }
    } else if (ult.kind === 'slam' && ult.stage === 'shock' && now >= ult.until) {
      this.ult = null
    } else if (ult.kind === 'gust' && now >= ult.castUntil) {
      this.ult = null
    } else if (ult.kind === 'dash') {
      const { width, height } = this.stats
      const blade = { x: this.x - width / 2 - 20, y: this.y - height / 2 - 10, width: width + 40, height: height + 20 }
      if (!ult.hasHit && this.touches(blade)) {
        ult.hasHit = true
        this.sendHit(ULTS.ciseaux.damage, ULTS.ciseaux.power, this.facing, -0.45, 'ult')
      }
      if (now >= ult.until) {
        this.ult = null
        this.vx *= 0.3
      }
    }
  }

  private updateGusts(now: number, dt: number) {
    const u = ULTS.feuille
    this.gusts = this.gusts.filter((g) => {
      if (now >= g.dieAt) return false
      g.x += g.dir * u.speed * dt
      const opp = this.opponent
      if (!g.hasHit && opp && this.canHitOpponent()) {
        if (circleOverlapsBox(g.x, g.y, u.radius, hurtBox(this.opponentElement, opp.x, opp.y))) {
          g.hasHit = true
          this.sendHit(u.damage, u.power, g.dir, -0.5, 'ult')
        }
      }
      return true
    })
  }

  private canHitOpponent() {
    const action = this.opponent?.action
    return action !== undefined && action !== 'dead' && action !== 'invincible'
  }

  private touches(box: Box) {
    const opp = this.opponent
    return !!opp && this.canHitOpponent() && boxesOverlap(box, hurtBox(this.opponentElement, opp.x, opp.y))
  }

  private sendHit(damage: number, power: number, dirX: number, dirY: number, kind: HitKind) {
    this.socket.emit('fight:hit', { damage, power, dirX, dirY, kind })
    if (kind === 'throw' || kind === 'pummel') return
    const shielded = this.opponent?.action === 'shield'
    this.freeze(performance.now(), hitstopMs(damage) * (shielded ? 0.6 : 1))
  }

  private freeze(now: number, ms: number) {
    if (!this.resume) this.resume = { vx: this.vx, vy: this.vy }
    this.freezeUntil = Math.max(this.freezeUntil, now + ms)
  }

  private applyHit(hit: HitEvent, now: number) {
    if (this.deadUntil !== null || now < this.invincibleUntil) return
    if (hit.kind === 'pummel') {
      this.damage += hit.damage
      return
    }
    if (this.isShielding(now) && hit.kind !== 'throw') {
      this.shield -= hit.damage * SHIELD.hitMultiplier
      this.freeze(now, hitstopMs(hit.damage) * 0.6)
      this.resume = { vx: Math.sign(hit.dirX) * (90 + hit.power * 0.25), vy: 0 }
      this.shieldStunUntil = now + 120 + hit.damage * 9
      if (this.shield <= 0) {
        this.shield = SHIELD.max * 0.375
        this.shieldUntil = 0
        this.shieldStunUntil = 0
        this.dizzyUntil = now + SHIELD.breakStunMs
        this.resume = { vx: 0, vy: -SHIELD.breakLaunch }
      }
      return
    }
    if (this.grabbed) {
      this.grabbed = null
      this.grabImmuneUntil = now + GRAB.immuneMs
    }
    if (hit.dirY > 0 && this.grounded) hit = { ...hit, dirY: -0.7 }
    if (this.grab?.phase === 'hold' || this.grab?.phase === 'windup') this.socket.emit('fight:grab', { type: 'release' })
    this.grab = null
    this.damage += hit.damage
    const len = Math.hypot(hit.dirX, hit.dirY) || 1
    const speed = knockbackSpeed(hit.power, this.damage, this.stats.weight)
    this.ult = null
    this.attack = null
    this.shieldUntil = 0
    this.dizzyUntil = 0
    const stop = hitstopMs(hit.damage)
    this.freeze(now, stop)
    this.resume = { vx: (hit.dirX / len) * speed, vy: (hit.dirY / len) * speed }
    this.hitstunUntil = now + stop + hitstunMs(speed)
    if (hit.dirX !== 0) this.facing = hit.dirX > 0 ? -1 : 1
  }

  private die(now: number) {
    this.socket.emit('fight:ko')
    if (this.grab?.phase === 'hold' || this.grab?.phase === 'windup') this.socket.emit('fight:grab', { type: 'release' })
    this.ult = null
    this.attack = null
    this.grab = null
    this.deadUntil = now + RESPAWN_DELAY_MS
  }

  private respawn(now: number) {
    this.deadUntil = null
    this.damage = 0
    this.hitstunUntil = 0
    this.dizzyUntil = 0
    this.freezeUntil = 0
    this.resume = null
    this.shield = SHIELD.max
    this.invincibleUntil = now + RESPAWN_INVINCIBILITY_MS
    this.airJumpsLeft = this.stats.airJumps
    this.x = RESPAWN_POINT.x
    this.y = RESPAWN_POINT.y
    this.vx = 0
    this.vy = 0
  }

  private snapshot(now: number): FighterSnapshot {
    let action: FighterAction = 'idle'
    if (this.deadUntil !== null) action = 'dead'
    else if (this.grabbed) action = 'grabbed'
    else if (now < this.hitstunUntil) action = 'hitstun'
    else if (now < this.dizzyUntil) action = 'dizzy'
    else if (this.ult) action = 'ult'
    else if (this.attack) action = this.attack.dir === 'up' ? 'attackUp' : this.attack.dir === 'side' ? 'attack' : 'attackDown'
    else if (this.grab?.phase === 'reach') action = 'grab'
    else if (this.grab?.phase === 'hold') action = now - this.grab.pummelAt < 180 ? 'pummel' : 'hold'
    else if (this.grab?.phase === 'windup' || this.grab?.phase === 'throw') action = 'throw'
    else if (this.isShielding(now)) action = 'shield'
    else if (now < this.invincibleUntil) action = 'invincible'
    const frozen = now < this.freezeUntil
    return {
      x: Math.round(this.x),
      y: Math.round(this.y),
      vx: frozen ? 0 : Math.round(this.vx),
      vy: frozen ? 0 : Math.round(this.vy),
      facing: this.facing,
      damage: this.damage,
      action,
      grounded: this.grounded,
      shield: Math.round((Math.max(0, this.shield) / SHIELD.max) * 100) / 100,
      grip: Math.round(this.grip(now) * 100) / 100,
    }
  }

  private grip(now: number) {
    const grab = this.grab
    if (grab?.phase === 'hold') return HOLD_GRIP
    if (grab?.phase === 'windup') return HOLD_GRIP + throwGrip(grab.dir, (now - grab.at) / THROW_WINDUP_MS[grab.dir])
    return 0
  }
}

function approach(value: number, target: number, maxDelta: number) {
  if (value < target) return Math.min(value + maxDelta, target)
  return Math.max(value - maxDelta, target)
}

function boxesOverlap(a: Box, b: Box) {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y
}

function circleOverlapsBox(cx: number, cy: number, r: number, b: Box) {
  const nx = Math.max(b.x, Math.min(cx, b.x + b.width))
  const ny = Math.max(b.y, Math.min(cy, b.y + b.height))
  return (cx - nx) ** 2 + (cy - ny) ** 2 <= r * r
}
