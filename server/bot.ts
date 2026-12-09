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
  FIGHTER_STATS,
  GRAVITY,
  ULTS,
  attackBox,
  hitstunMs,
  hurtBox,
  knockbackSpeed,
  type Box,
  type FighterStats,
} from '../shared/fighters'
import type {
  ClientToServerEvents,
  FighterSnapshot,
  HitEvent,
  RoomState,
  ServerToClientEvents,
} from '../shared/protocol'
import { ELEMENTS, otherSlot, type Element, type Slot } from '../shared/rules'

const TICK_MS = 1000 / 60
const SNAPSHOT_INTERVAL_MS = 33
const ATTACK_CHANCE = 0.06
const ULT_CHANCE = 0.01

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
  private attack: { until: number; hasHit: boolean } | null = null
  private attackReadyAt = 0
  private ult: UltState | null = null
  private ultPending = false
  private dropUntil = 0
  private gusts: BotGust[] = []
  private opponent: FighterSnapshot | null = null
  private lastTick = performance.now()
  private lastSnapshotAt = 0
  private readonly loop: NodeJS.Timeout
  private readonly onHit = (hit: HitEvent) => this.applyHit(hit, performance.now())
  private readonly onSnapshot = (s: FighterSnapshot) => (this.opponent = s)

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
    socket.on('fight:snapshot', this.onSnapshot)
    this.loop = setInterval(() => this.tick(), TICK_MS)
  }

  updateState(state: RoomState) {
    this.state = state
  }

  stop() {
    clearInterval(this.loop)
    this.socket.off('fight:hit', this.onHit)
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

    const inHitstun = now < this.hitstunUntil
    if (this.ult?.kind === 'dash') {
      this.vx = this.facing * ULTS.ciseaux.speed
      this.vy = 0
    } else if (this.ult?.kind === 'slam') {
      this.vx = 0
      if (this.ult.stage === 'falling') this.vy = ULTS.pierre.slamSpeed
    } else if (inHitstun) {
      this.vx *= Math.pow(0.5, dtMs / 700)
    } else {
      this.think(now, dtMs)
    }

    if (this.ult?.kind !== 'dash') this.vy += (GRAVITY + this.stats.gravityOffset) * dt
    this.moveAndCollide(dt, now < this.dropUntil)
    if (this.grounded) this.airJumpsLeft = this.stats.airJumps

    this.updateAttack(now)
    this.updateUlt(now)
    if (isOutOfBounds(this.x, this.y)) this.die(now)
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

      const canBeHit = opp.action !== 'invincible'
      if (canBeHit && Math.abs(dx) <= reach && Math.abs(dy) < 60 && now >= this.attackReadyAt && !this.ult) {
        if (Math.random() < ATTACK_CHANCE) this.startAttack(now)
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
      if (prevBottom <= STAGE_TOP + 1) {
        this.y = STAGE_TOP - halfH
        this.vy = 0
        this.grounded = true
      } else if (prevTop >= bottom - 1) {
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

  private startAttack(now: number) {
    const { durationMs, cooldownMs } = this.stats.attack
    this.attack = { until: now + durationMs, hasHit: false }
    this.attackReadyAt = now + cooldownMs * 1.5
  }

  private updateAttack(now: number) {
    if (!this.attack) return
    if (now >= this.attack.until) {
      this.attack = null
      return
    }
    if (!this.attack.hasHit && this.touches(attackBox(this.element, this.x, this.y, this.facing))) {
      this.attack.hasHit = true
      this.sendHit(this.stats.attack.damage, this.stats.attack.power, this.facing, -0.55)
    }
  }

  private requestUlt() {
    const ultsLeft = this.state.fight?.ultsLeft[this.slot] ?? 0
    if (this.ultPending || this.ult || ultsLeft <= 0) return
    this.ultPending = true
    this.socket.timeout(2000).emit('fight:ult', (err, res) => {
      this.ultPending = false
      if (!err && res.ok && this.deadUntil === null) this.startUlt(performance.now())
    })
  }

  private startUlt(now: number) {
    this.attack = null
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
        this.sendHit(u.damage, u.power, Math.sign(opp.x - this.x) || this.facing, -0.9)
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
        this.sendHit(ULTS.ciseaux.damage, ULTS.ciseaux.power, this.facing, -0.45)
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
          this.sendHit(u.damage, u.power, g.dir, -0.5)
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

  private sendHit(damage: number, power: number, dirX: number, dirY: number) {
    this.socket.emit('fight:hit', { damage, power, dirX, dirY })
  }

  private applyHit(hit: HitEvent, now: number) {
    if (this.deadUntil !== null || now < this.invincibleUntil) return
    this.damage += hit.damage
    const len = Math.hypot(hit.dirX, hit.dirY) || 1
    const speed = knockbackSpeed(hit.power, this.damage, this.stats.weight)
    this.ult = null
    this.attack = null
    this.vx = (hit.dirX / len) * speed
    this.vy = (hit.dirY / len) * speed
    this.hitstunUntil = now + hitstunMs(speed)
  }

  private die(now: number) {
    this.socket.emit('fight:ko')
    this.ult = null
    this.attack = null
    this.deadUntil = now + RESPAWN_DELAY_MS
  }

  private respawn(now: number) {
    this.deadUntil = null
    this.damage = 0
    this.hitstunUntil = 0
    this.invincibleUntil = now + RESPAWN_INVINCIBILITY_MS
    this.airJumpsLeft = this.stats.airJumps
    this.x = RESPAWN_POINT.x
    this.y = RESPAWN_POINT.y
    this.vx = 0
    this.vy = 0
  }

  private snapshot(now: number): FighterSnapshot {
    let action: FighterSnapshot['action'] = 'idle'
    if (this.deadUntil !== null) action = 'dead'
    else if (this.isUltVisible(now)) action = 'ult'
    else if (this.attack) action = 'attack'
    else if (now < this.hitstunUntil) action = 'hitstun'
    else if (now < this.invincibleUntil) action = 'invincible'
    return {
      x: Math.round(this.x),
      y: Math.round(this.y),
      vx: Math.round(this.vx),
      vy: Math.round(this.vy),
      facing: this.facing,
      damage: this.damage,
      action,
    }
  }

  private isUltVisible(now: number) {
    const ult = this.ult
    if (!ult) return false
    if (ult.kind === 'slam') return ult.stage === 'shock' && now < ult.until
    if (ult.kind === 'gust') return now < ult.castUntil
    return true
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
