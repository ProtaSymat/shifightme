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
  AIR_DODGE,
  ATTACK_LUNGE,
  FIGHTER_STATS,
  GRAB,
  FINALE_SLOWMO,
  GRAVITY,
  LEDGE,
  SHIELD,
  STRONG,
  StaleMoves,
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
  influence,
  ledgeClimb,
  ledgeHang,
  ledgeInReach,
  ledgeStand,
  predictKo,
  staleDamage,
  stalePower,
  strongBox,
  strongLaunch,
  strongSpec,
  type StrongDir,
  type Box,
  type LedgeSide,
  type MoveId,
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
  TournamentState,
} from '../shared/protocol'
import { ELEMENTS, MEDKIT, STAR, SUDDEN_DEATH_DAMAGE, otherSlot, type BotLevel, type Element, type Slot } from '../shared/rules'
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
} from '../shared/specials'

const TICK_MS = 1000 / 60
const SNAPSHOT_INTERVAL_MS = 33

interface Skill {
  reactMs: number
  attack: number
  ult: number
  shield: number
  airShield: boolean
  grab: number
  shieldGrab: number
  special: number
  recover: number
  dodgeTraps: boolean
  speed: number
  mash: number
  attackCooldown: number
  smartThrows: boolean
  punch: number
  itemNoticeMs: [number, number]
  itemChance: number
  itemRange: number
  strong: number
  di: boolean
  ledgeWaitMs: [number, number]
}

const SKILLS: Record<BotLevel, Skill> = {
  debutant: {
    reactMs: 330,
    attack: 0.022,
    ult: 0.004,
    shield: 0.12,
    airShield: false,
    grab: 0.004,
    shieldGrab: 0.05,
    special: 0.006,
    recover: 0.55,
    dodgeTraps: false,
    speed: 0.82,
    mash: 1.15,
    attackCooldown: 2.2,
    smartThrows: false,
    punch: 1,
    itemNoticeMs: [1600, 3200],
    itemChance: 0.45,
    itemRange: 320,
    strong: 0.004,
    di: false,
    ledgeWaitMs: [450, 1000],
  },
  expert: {
    reactMs: 110,
    attack: 0.11,
    ult: 0.02,
    shield: 0.55,
    airShield: true,
    grab: 0.018,
    shieldGrab: 0.35,
    special: 0.03,
    recover: 1,
    dodgeTraps: true,
    speed: 1,
    mash: 0.6,
    attackCooldown: 1.1,
    smartThrows: true,
    punch: 1,
    itemNoticeMs: [700, 1500],
    itemChance: 0.75,
    itemRange: 560,
    strong: 0.02,
    di: true,
    ledgeWaitMs: [150, 500],
  },
}

const BOT_DUEL: Skill = {
  reactMs: 60,
  attack: 0.22,
  ult: 0.06,
  shield: 0.2,
  airShield: true,
  grab: 0.03,
  shieldGrab: 0.4,
  special: 0.05,
  recover: 1,
  dodgeTraps: true,
  speed: 1,
  mash: 0.4,
  attackCooldown: 0.75,
  smartThrows: true,
  punch: 1.6,
  itemNoticeMs: [200, 500],
  itemChance: 1,
  itemRange: 2000,
  strong: 0.03,
  di: true,
  ledgeWaitMs: [80, 300],
}

type BotSocket = Socket<ServerToClientEvents, ClientToServerEvents>

export interface BotOptions {
  url: string
  code: string
  name?: string
  level?: BotLevel
  token?: string
  botKey?: string
}

export function startBot({ url, code, name = 'Bot', level = 'debutant', token, botKey }: BotOptions): () => void {
  const socket: BotSocket = io(url, { transports: ['websocket'], reconnection: false })
  let duelSlot: Slot | null = null
  let playerId: string | null = null
  let tournament: TournamentState | null = null
  let roomCode: string | null = null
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
    socket.emit('room:join', { code, name, token, botKey }, (res) => {
      if (res.ok && res.kind === 'duel') duelSlot = res.slot
      else if (res.ok) playerId = res.playerId
      else {
        console.warn(`[bot] impossible de rejoindre ${code} : ${res.error}`)
        stop()
      }
    })
  })

  const versusBot = (state: RoomState, slot: Slot): boolean => {
    if (!state.tournament) return false
    const match = tournament?.matches.find((m) => m.roomCode === state.code)
    const opponent = match?.players[otherSlot(slot)]
    return !!tournament?.players.find((p) => p.id === opponent)?.bot
  }

  const slotIn = (state: RoomState): Slot | null => {
    if (!state.tournament) return duelSlot
    const match = tournament?.matches.find((m) => m.roomCode === state.code)
    const index = playerId ? (match?.players.indexOf(playerId) ?? -1) : -1
    return index === -1 ? null : (index as Slot)
  }

  let watchPlannedAt = 0

  const planWatch = (state: TournamentState) => {
    const me = state.players.find((p) => p.id === playerId)
    if (!me || state.phase !== 'running') return
    const live = state.matches.filter((m) => m.status === 'playing' && m.roomCode)
    if (live.some((m) => m.players.includes(me.id))) return
    if (me.watching !== null && live.some((m) => m.id === me.watching)) return
    if (live.length === 0 || Date.now() - watchPlannedAt < 8000) return
    watchPlannedAt = Date.now()
    later(() => {
      const fresh = tournament?.matches.filter((m) => m.status === 'playing' && !m.players.includes(me.id)) ?? []
      const pick = fresh[Math.floor(Math.random() * fresh.length)]
      if (pick) socket.emit('tournament:watch', { matchId: pick.id }, () => {})
    }, 1500 + Math.random() * 4000)
  }

  socket.on('tournament:state', (state) => {
    tournament = state
    planWatch(state)
  })

  socket.on('room:state', (state: RoomState) => {
    const slot = slotIn(state)
    if (slot === null) return
    if (!state.tournament && state.players.length < 2 && state.phase === 'waiting') return stop()
    if (roomCode !== state.code) {
      roomCode = state.code
      lastChoiceRound = 0
      readyAsked = false
      rematchAsked = false
      fight?.stop()
      fight = null
    }

    const me = state.players.find((p) => p.slot === slot)
    const quick = versusBot(state, slot)
    if (state.phase === 'rps' && me && !me.hasChosen && lastChoiceRound !== state.round) {
      lastChoiceRound = state.round
      later(() => {
        const element = ELEMENTS[Math.floor(Math.random() * ELEMENTS.length)]
        socket.emit('rps:choose', { element }, () => {})
      }, quick ? 150 + Math.random() * 250 : 500 + Math.random() * 1000)
    }

    if (state.phase === 'fight-intro' && me && !me.fightReady && !readyAsked) {
      readyAsked = true
      later(() => socket.emit('fight:ready', () => {}), quick ? 300 + Math.random() * 300 : 2000 + Math.random() * 1500)
    }
    if (state.phase !== 'fight-intro') readyAsked = false

    if (state.phase === 'fight' && state.fight) {
      if (!fight) fight = new BotFight(socket, slot, state, versusBot(state, slot) ? BOT_DUEL : SKILLS[level])
      else fight.updateState(state)
    } else if (fight) {
      fight.stop()
      fight = null
    }

    if (state.phase === 'over' && !rematchAsked && !state.tournament) {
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

type SpecialState =
  | { kind: 'charge'; at: number; releaseAt: number }
  | { kind: 'cast'; until: number }
  | { kind: 'plane'; at: number; until: number }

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
  private dodgeAt: number | null = null
  private dodgeUsed = false
  private shieldStunUntil = 0
  private dizzyUntil = 0
  private grab: GrabState | null = null
  private grabbed: { until: number; nextMashAt: number } | null = null
  private grabImmuneUntil = 0
  private freezeUntil = 0
  private resume: { vx: number; vy: number } | null = null
  private opponent: FighterSnapshot | null = null
  private seen: { at: number; s: FighterSnapshot }[] = []
  private special: SpecialState | null = null
  private specialReadyAt = 0
  private planeUsed = false
  private props: LiveProp[] = []
  private propSeq = 0
  private trappedUntil = 0
  private trapImmuneUntil = 0
  private lastTrapAt = -1e9
  private starClaimed = 0
  private itemPlans = new Map<string, { go: boolean; at: number }>()
  private recovering: boolean | null = null
  private strong: { at: number; releaseAt: number; swingAt: number | null; charge: number; hasHit: boolean; dir: StrongDir } | null = null
  private ledge: { side: LedgeSide; at: number; actAt: number; climbAt: number | null; attackAfter: boolean } | null = null
  private regrabAt = 0
  private readonly stale = new StaleMoves()
  private launching = false
  private slowUntil = 0
  private suddenDeath = false
  private readonly onFinale = () => {
    this.slowUntil = performance.now() + FINALE_SLOWMO.ms
  }
  private lastTick = performance.now()
  private lastSnapshotAt = 0
  private readonly loop: NodeJS.Timeout
  private readonly onHit = (hit: HitEvent) => this.applyHit(hit, performance.now())
  private readonly onGrab = (event: GrabEvent) => this.onGrabEvent(event, performance.now())
  private readonly onSnapshot = (s: FighterSnapshot) => {
    const now = performance.now()
    this.opponent = s
    this.seen.push({ at: now, s })
    while (this.seen.length > 2 && now - this.seen[1].at > this.skill.reactMs) this.seen.shift()
  }
  private lastSeenAction: FighterAction | null = null

  constructor(
    private readonly socket: BotSocket,
    private readonly slot: Slot,
    state: RoomState,
    private readonly skill: Skill,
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
    socket.on('fight:finale', this.onFinale)
    this.loop = setInterval(() => this.tick(), TICK_MS)
  }

  updateState(state: RoomState) {
    this.state = state
    if (state.fight?.suddenDeath && !this.suddenDeath) this.startSuddenDeath(performance.now())
  }

  private startSuddenDeath(now: number) {
    this.suddenDeath = true
    if (this.grab?.phase === 'hold' || this.grab?.phase === 'windup') this.socket.emit('fight:grab', { type: 'release' })
    this.ult = null
    this.attack = null
    this.strong = null
    this.ledge = null
    this.grab = null
    this.grabbed = null
    this.cancelSpecial(now)
    this.trappedUntil = 0
    this.hitstunUntil = 0
    this.dizzyUntil = 0
    this.freezeUntil = 0
    this.resume = null
    this.launching = false
    this.deadUntil = null
    this.dodgeAt = null
    this.shieldUntil = 0
    this.damage = SUDDEN_DEATH_DAMAGE
    this.shield = SHIELD.max
    this.airJumpsLeft = this.stats.airJumps
    this.invincibleUntil = now + 1200
    this.stale.reset()
    this.x = SPAWNS[this.slot].x
    this.y = SPAWNS[this.slot].y
    this.vx = 0
    this.vy = 0
    this.facing = this.slot === 0 ? 1 : -1
  }

  stop() {
    clearInterval(this.loop)
    this.socket.off('fight:hit', this.onHit)
    this.socket.off('fight:grab', this.onGrab)
    this.socket.off('fight:snapshot', this.onSnapshot)
    this.socket.off('fight:finale', this.onFinale)
  }

  private tick() {
    const now = performance.now()
    const dtMs = Math.min(now - this.lastTick, 50) * (now < this.slowUntil ? FINALE_SLOWMO.scale : 1)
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
    this.updateProps(now, dt)
    this.watchOpponent(now)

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
      if (this.launching && this.skill.di) {
        const di = influence(this.vx, this.vy, Math.sign(STAGE.x - this.x), -1)
        this.vx = di.vx
        this.vy = di.vy
      }
      this.launching = false
    }
    if (this.ledge) return this.updateLedge(now)

    const trapped = now < this.trappedUntil
    const stunned = now < this.hitstunUntil || now < this.dizzyUntil
    if (this.dodgeAt !== null) {
      const since = now - this.dodgeAt
      if ((this.grounded && since > AIR_DODGE.landingMs) || since >= AIR_DODGE.durationMs + AIR_DODGE.endLagMs) this.dodgeAt = null
    }
    const dodging = this.dodgeAt !== null && now - this.dodgeAt < AIR_DODGE.durationMs
    if (!this.grounded) this.shieldUntil = 0
    const shielding = this.isShielding(now)
    if (shielding) this.shield -= SHIELD.drainPerSec * dt
    else this.shield = Math.min(SHIELD.max, this.shield + SHIELD.regenPerSec * dt)

    if (this.ult?.kind === 'dash') {
      this.vx = this.facing * ULTS.ciseaux.speed
      this.vy = 0
    } else if (this.ult?.kind === 'slam') {
      this.vx = 0
      if (this.ult.stage === 'falling') this.vy = ULTS.pierre.slamSpeed
    } else if (trapped) {
      this.vx = 0
    } else if (stunned) {
      this.vx *= Math.pow(this.grounded ? 0.05 : 0.5, dtMs / 700)
    } else if (this.special) {
      this.updateSpecial(now, dtMs)
    } else if (dodging) {
      this.vx = approach(this.vx, 0, (1800 * dtMs) / 1000)
      this.vy = approach(this.vy, 30, (2600 * dtMs) / 1000) - (GRAVITY + this.stats.gravityOffset) * dt
    } else if (this.dodgeAt !== null) {
      this.vx = approach(this.vx, 0, (300 * dtMs) / 1000)
    } else if (this.strong) {
      this.vx = approach(this.vx, 0, (1400 * dtMs) / 1000)
    } else if (this.grab || shielding || (this.attack && this.grounded)) {
      this.vx = approach(this.vx, 0, ((this.attack ? 900 : 3000) * dtMs) / 1000)
    } else {
      this.think(now, dtMs)
    }

    const planing = this.special?.kind === 'plane'
    if (this.ult?.kind !== 'dash' && !planing) this.vy += (GRAVITY + this.stats.gravityOffset) * dt
    this.moveAndCollide(dt, now < this.dropUntil)
    if (this.grounded) {
      this.airJumpsLeft = this.stats.airJumps
      this.dodgeUsed = false
    }
    if (this.grounded && !planing) {
      this.planeUsed = false
      this.recovering = null
    }

    this.updateStrong(now)
    this.updateAttack(now)
    this.updateGrab(now)
    this.updateUlt(now)
    this.tryLedge(now)
    this.checkMedkit(now)
    this.checkStar(now)
    if (isOutOfBounds(this.x, this.y)) this.die(now)
  }

  private isShielding(now: number) {
    return (now < this.shieldUntil || now < this.shieldStunUntil) && this.deadUntil === null && now >= this.trappedUntil
  }

  private view(now: number): FighterSnapshot | null {
    let pick: FighterSnapshot | null = null
    for (const e of this.seen) if (now - e.at >= this.skill.reactMs) pick = e.s
    return pick ?? this.seen[0]?.s ?? null
  }

  private watchOpponent(now: number) {
    const opp = this.view(now)
    if (!opp) return
    const previous = this.lastSeenAction
    this.lastSeenAction = opp.action
    const threat = (opp.action.startsWith('attack') || opp.action === 'ult' || opp.action === 'plane') && previous !== opp.action
    if (threat) this.maybeShield(now, opp)
    if (!this.grounded && !this.skill.airShield) return
    for (const p of opp.props ?? []) {
      if (p.k === 'trap') continue
      const dx = p.x - this.x
      const coming = Math.sign(p.vx) === -Math.sign(dx) && Math.abs(dx) < (p.k === 'rock' ? 200 : 140) && Math.abs(p.y - this.y) < 80
      if (coming && Math.random() < this.skill.shield * 0.25) this.raiseShield(now, 260)
    }
  }

  private maybeShield(now: number, opp: FighterSnapshot) {
    if (!this.grounded && !this.skill.airShield) return
    if (Math.abs(opp.x - this.x) > 170 || Math.abs(opp.y - this.y) > 80) return
    if (Math.random() < this.skill.shield) this.raiseShield(now, 300 + Math.random() * 350)
  }

  private raiseShield(now: number, ms: number) {
    if (this.attack || this.strong || this.ledge || this.ult || this.grab || this.special || now < this.hitstunUntil || now < this.trappedUntil) return
    if (!this.grounded) {
      if (!this.dodgeUsed && this.dodgeAt === null && now >= this.dizzyUntil) {
        this.dodgeAt = now
        this.dodgeUsed = true
      }
      return
    }
    if (now < this.dizzyUntil || this.shield < SHIELD.minToRaise + 10) return
    this.shieldUntil = Math.max(this.shieldUntil, now + ms)
  }

  private think(now: number, dtMs: number) {
    const stageLeft = STAGE.x - STAGE.width / 2
    const stageRight = STAGE.x + STAGE.width / 2
    const opp = this.view(now)
    const skill = this.skill
    let dir = 0

    const offStage = this.x < stageLeft + 10 || this.x > stageRight - 10
    if (offStage && !this.grounded) {
      if (this.recovering === null) this.recovering = Math.random() < skill.recover
      dir = this.x < STAGE.x ? 1 : -1
      if (this.recovering) {
        const edgeGap = this.x < STAGE.x ? stageLeft - this.x : this.x - stageRight
        if (this.vy > 0 && this.y > STAGE_TOP - 120 && this.airJumpsLeft > 0) this.jump()
        else if (this.element === 'feuille' && this.canSpecial(now) && this.airJumpsLeft === 0 && edgeGap > 60 && this.y > STAGE_TOP - 200) {
          this.facing = dir as 1 | -1
          this.startSpecial(now, false)
          return
        }
      } else if (Math.random() < 0.5) dir = 0
    } else if (this.wantsStar(now)) {
      this.goTo(now, this.state.fight!.star!)
      dir = Math.abs(this.state.fight!.star!.x - this.x) > 10 ? Math.sign(this.state.fight!.star!.x - this.x) : 0
    } else if (this.wantsMedkit(now)) {
      const kit = this.state.fight!.medkit!
      this.goTo(now, kit)
      dir = Math.abs(kit.x - this.x) > 10 ? Math.sign(kit.x - this.x) : 0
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

      const canBeHit = !['invincible', 'grabbed', 'dodge', 'ledge', 'climb'].includes(opp.action)
      const close = Math.abs(dx) <= reach && Math.abs(dy) < 60
      const grabbable = opp.action !== 'invincible' && opp.action !== 'hitstun' && opp.grounded && this.grounded
      if (grabbable && Math.abs(dx) < this.stats.width / 2 + oppWidth / 2 + GRAB.range - 6 && Math.abs(dy) < 40) {
        const chance = opp.action === 'shield' || opp.action === 'trapped' ? skill.shieldGrab : skill.grab
        if (!this.ult && !this.attack && Math.random() < chance) {
          this.grab = { phase: 'reach', at: now }
          this.vx *= 0.3
          return
        }
      }
      const strongReach = Math.abs(dx) <= this.stats.width / 2 + this.stats.attack.range * STRONG.rangeFactor + oppWidth / 2 - 14
      const strongDir: StrongDir | null = dy < -60 && dy > -170 && Math.abs(dx) < 60 ? 'up' : Math.abs(dy) < 50 && strongReach ? (Math.random() < 0.3 ? 'down' : 'side') : null
      if (canBeHit && strongDir && this.grounded && now >= this.attackReadyAt && !this.ult && !this.attack) {
        const finisher = opp.damage >= 80 || opp.action === 'trapped' || opp.action === 'dizzy'
        if (Math.random() < skill.strong * (finisher ? 4 : 1)) {
          this.startStrong(now, finisher ? 0.35 + Math.random() * 0.65 : Math.random() * 0.4, strongDir)
          return
        }
      }
      if (canBeHit && close && now >= this.attackReadyAt && !this.ult && opp.action !== 'shield') {
        const chance = opp.action === 'trapped' ? skill.attack * 3 : skill.attack
        if (Math.random() < chance) this.startAttack(now, this.grounded && Math.random() < 0.25 ? 'down' : 'side')
      }
      if (canBeHit && now >= this.attackReadyAt && !this.ult && Math.abs(dx) < 50) {
        if (dy < -40 && dy > -140 && Math.random() < skill.attack) this.startAttack(now, 'up')
        if (dy > 40 && dy < 140 && !this.grounded && Math.random() < skill.attack) this.startAttack(now, 'downAir')
      }
      if (canBeHit && !this.attack && !this.ult && this.canSpecial(now) && Math.random() < skill.special) {
        if (this.trySpecial(now, opp, dx, dy)) return
      }
      if (canBeHit && opp.damage >= 50 && Math.abs(dx) < 260 && Math.abs(dy) < 80 && Math.random() < skill.ult) {
        this.requestUlt()
      }
      if (skill.dodgeTraps && this.grounded && dir !== 0 && this.trapAhead(opp, dir)) this.jump()
    } else {
      dir = Math.abs(this.x - STAGE.x) > 60 ? Math.sign(STAGE.x - this.x) : 0
    }

    const accel = this.grounded ? this.stats.groundAccel : this.stats.airAccel
    this.vx = approach(this.vx, dir * this.stats.runSpeed * skill.speed, (accel * dtMs) / 1000)
  }

  private goTo(now: number, spot: { x: number; y: number }) {
    if (spot.y < this.y - 60 && this.grounded && Math.random() < 0.08) this.jump()
    if (spot.y > this.y + 60 && this.grounded && this.y + this.stats.height / 2 < STAGE_TOP - 4) this.dropUntil = now + 250
  }

  private trapAhead(opp: FighterSnapshot, dir: number) {
    const feet = this.y + this.stats.height / 2
    return (opp.props ?? []).some((p) => {
      if (p.k !== 'trap' || p.vy !== 0) return false
      const ahead = (p.x - this.x) * dir
      return ahead > 0 && ahead < 70 + Math.abs(this.vx) * 0.15 && Math.abs(p.y - feet) < 24
    })
  }

  private canSpecial(now: number) {
    return now >= this.specialReadyAt && !this.special && !(this.element === 'feuille' && this.planeUsed)
  }

  private trySpecial(now: number, opp: FighterSnapshot, dx: number, dy: number) {
    const dist = Math.abs(dx)
    if (this.element === 'pierre') {
      if (Math.abs(dy) > 70) return false
      if (dist > 330 && dist < 460 && opp.action !== 'shield') {
        this.special = { kind: 'charge', at: now, releaseAt: now + STONE_THROW.chargeMs }
        return true
      }
      if (dist > 110 && dist < 320) {
        this.special = { kind: 'charge', at: now, releaseAt: now + 40 + Math.random() * 80 }
        return true
      }
      return false
    }
    if (this.element === 'feuille') {
      if (dist < 110 || dist > 380 || Math.abs(dy) > 60) return false
      this.startSpecial(now, this.grounded)
      return true
    }
    if (!this.grounded) return false
    const approaching = Math.sign(opp.vx) === -Math.sign(dx) && Math.abs(opp.vx) > 80
    const nearEdge = Math.abs(this.x - STAGE.x) > STAGE.width / 2 - 200
    if ((approaching && dist > 120 && dist < 380) || (nearEdge && dist < 300) || Math.random() < 0.15) {
      this.startSpecial(now, true)
      return true
    }
    return false
  }

  private startSpecial(now: number, grounded: boolean) {
    this.shieldUntil = 0
    if (this.element === 'feuille') {
      this.planeUsed = true
      this.special = { kind: 'plane', at: now, until: now + PLANE.durationMs }
      this.vx = this.facing * PLANE.speed
      this.vy = grounded ? -PLANE.liftOff : Math.min(this.vy, -PLANE.liftOff * 0.5)
      return
    }
    if (this.element === 'ciseaux') {
      const traps = this.props.filter((p) => p.k === 'trap')
      if (traps.length >= TRAP.max) this.props = this.props.filter((p) => p !== traps[0])
      this.props.push({
        id: ++this.propSeq,
        k: 'trap',
        x: this.x + this.facing * (this.stats.width / 2 + 8),
        y: this.y + this.stats.height / 2 - TRAP.height / 2 - 2,
        vx: 0,
        vy: 1,
        bornAt: now,
        landedAt: null,
        hasHit: false,
      })
      this.special = { kind: 'cast', until: now + TRAP.castMs }
      this.specialReadyAt = now + TRAP.cooldownMs * (this.skill.attackCooldown > 1.5 ? 2.5 : 1.5)
      this.vx *= 0.4
    }
  }

  private updateSpecial(now: number, dtMs: number) {
    const sp = this.special!
    if (sp.kind === 'cast') {
      this.vx = approach(this.vx, 0, (900 * dtMs) / 1000)
      if (now >= sp.until) this.special = null
      return
    }
    if (sp.kind === 'charge') {
      this.vx = approach(this.vx, 0, (1500 * dtMs) / 1000)
      const opp = this.opponent
      if (opp) this.facing = opp.x >= this.x ? 1 : -1
      const held = now - sp.at
      if (held >= STONE_THROW.chargeMs) this.throwStone(now, 'rock')
      else if (now >= sp.releaseAt) this.throwStone(now, 'pebble')
      return
    }
    const stageLeft = STAGE.x - STAGE.width / 2
    const stageRight = STAGE.x + STAGE.width / 2
    const off = this.x < stageLeft || this.x > stageRight
    const opp = this.opponent
    let target: number = PLANE.fall
    if (off && this.y > STAGE_TOP - 60) target = PLANE.climb
    else if (opp && !off && opp.y > this.y + 30) target = PLANE.dive * 0.5
    this.vy = approach(this.vy, target, (PLANE.steer * dtMs) / 1000)
    this.vx = approach(this.vx, this.facing * PLANE.speed, (900 * dtMs) / 1000)
    const tip = planeTip(this.x, this.y, this.facing, this.stats.width, this.stats.height)
    if (this.touches(tip)) {
      this.sendHit(PLANE.damage, PLANE.power, this.facing, -0.45, 'special', 'plane')
      this.endPlane(now)
      this.resume = { vx: -this.facing * 160, vy: -260 }
      return
    }
    if (now >= sp.until || (this.grounded && now - sp.at > 120)) this.endPlane(now)
  }

  private endPlane(now: number) {
    this.special = null
    this.vx *= 0.6
    this.specialReadyAt = now + PLANE.cooldownMs
  }

  private throwStone(now: number, kind: 'pebble' | 'rock') {
    const big = kind === 'rock'
    const spec = big ? ROCK : PEBBLE
    this.special = { kind: 'cast', until: now + STONE_THROW.castMs }
    this.specialReadyAt = now + spec.cooldownMs * (this.skill.attackCooldown > 1.5 ? 1.8 : 1)
    if (!big && this.props.filter((p) => p.k === 'pebble').length >= PEBBLE.maxInFlight) return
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
  }

  private cancelSpecial(now: number) {
    if (this.special?.kind === 'plane') this.specialReadyAt = now + PLANE.cooldownMs
    this.special = null
  }

  private updateProps(now: number, dt: number) {
    const opp = this.opponent
    this.props = this.props.filter((p) => {
      const life = p.k === 'trap' ? TRAP.lifeMs : p.k === 'rock' ? ROCK.lifeMs : PEBBLE.lifeMs
      if (now - p.bornAt > life) return false
      const step = stepProp(p, dt)
      if (step === 'gone') return false
      if (step === 'landed') p.landedAt = now
      if (!opp || !this.canHitOpponent()) return true
      const target = hurtBox(this.opponentElement, opp.x, opp.y)
      if (p.k === 'trap') {
        const ready = trapArmed(p, now) && opp.grounded && now - this.lastTrapAt > TRAP.holdMs + TRAP.immuneMs
        if (!ready || opp.action === 'grabbed' || !trapCatches(p, target)) return true
        this.lastTrapAt = now
        this.sendHit(TRAP.damage, 0, 0, 0, 'trap', 'trap')
        return false
      }
      if (!overlaps(propBox(p), target)) return true
      const spec = p.k === 'rock' ? ROCK : PEBBLE
      this.sendHit(spec.damage, spec.power, Math.sign(p.vx) || this.facing, p.k === 'rock' ? -0.6 : -0.35, 'special', p.k)
      return false
    })
  }

  private itemPlan(kind: 'star' | 'medkit', id: number, now: number) {
    const key = `${kind}:${id}`
    let plan = this.itemPlans.get(key)
    if (!plan) {
      const [min, max] = this.skill.itemNoticeMs
      plan = { go: Math.random() < this.skill.itemChance, at: now + min + Math.random() * (max - min) }
      this.itemPlans.set(key, plan)
      if (this.itemPlans.size > 20) this.itemPlans.delete(this.itemPlans.keys().next().value!)
    }
    return plan
  }

  private wantsItem(kind: 'star' | 'medkit', item: { id: number; x: number; y: number }, now: number) {
    const plan = this.itemPlan(kind, item.id, now)
    if (!plan.go || now < plan.at) return false
    if (Math.hypot(item.x - this.x, item.y - this.y) > this.skill.itemRange) return false
    const opp = this.opponent
    if (opp && opp.action !== 'dead' && Math.abs(opp.x - this.x) < 110 && Math.abs(opp.y - this.y) < 80) return false
    return true
  }

  private wantsStar(now: number) {
    const star = this.state.fight?.star
    const ults = this.state.fight?.ultsLeft[this.slot] ?? STAR.maxUlts
    if (!star || star.id === this.starClaimed || ults >= STAR.maxUlts) return false
    return this.wantsItem('star', star, now)
  }

  private checkStar(now: number) {
    const star = this.state.fight?.star
    const ults = this.state.fight?.ultsLeft[this.slot] ?? STAR.maxUlts
    if (!star || star.id === this.starClaimed || ults >= STAR.maxUlts) return
    if (now < this.itemPlan('star', star.id, now).at) return
    const box = { x: star.x - STAR.width / 2, y: star.y - STAR.height / 2, width: STAR.width, height: STAR.height }
    if (!boxesOverlap(box, hurtBox(this.element, this.x, this.y))) return
    this.starClaimed = star.id
    this.socket.timeout(2000).emit('fight:star', { id: star.id }, () => {})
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
    this.attackReadyAt = now + this.stats.attack.cooldownMs * this.skill.attackCooldown
    if (dir === 'side') {
      const lunge = this.grounded ? ATTACK_LUNGE : ATTACK_LUNGE * 0.5
      const max = this.stats.runSpeed * 1.25
      this.vx = Math.max(-max, Math.min(max, this.vx + this.facing * lunge))
    } else if (dir === 'downAir') this.vy = Math.max(this.vy, 260)
  }

  private startStrong(now: number, charge: number, dir: StrongDir) {
    const hold = STRONG.holdMs + charge * STRONG.maxChargeMs
    this.strong = { at: now, releaseAt: now + hold, swingAt: null, charge, hasHit: false, dir }
  }

  private updateStrong(now: number) {
    const st = this.strong
    if (!st) return
    if (st.swingAt === null) {
      if (now >= st.releaseAt) st.swingAt = now
      return
    }
    const t = now - st.swingAt
    if (st.dir === 'side' && t >= STRONG.startupMs && t - 17 < STRONG.startupMs) this.vx = this.facing * STRONG.lunge
    if (t >= STRONG.startupMs && t < STRONG.startupMs + STRONG.activeMs && !st.hasHit && this.touches(strongBox(this.element, this.x, this.y, this.facing, st.dir))) {
      st.hasHit = true
      const spec = strongSpec(this.element, st.charge, st.dir)
      const oppX = this.opponent?.x ?? this.x
      const dirX = st.dir === 'down' ? (Math.sign(oppX - this.x) || this.facing) * spec.dirX : spec.dirX * this.facing
      this.sendHit(spec.damage, spec.power, dirX, spec.dirY, 'strong', st.dir === 'up' ? 'strongUp' : st.dir === 'down' ? 'strongDown' : 'strong')
    }
    if (t >= STRONG.startupMs + STRONG.activeMs) {
      this.strong = null
      this.attackReadyAt = now + STRONG.endLagMs * this.skill.attackCooldown
    }
  }

  private tryLedge(now: number) {
    if (this.ledge || this.grounded || now < this.regrabAt || this.deadUntil !== null || this.recovering === false) return
    if (now < this.hitstunUntil || now < this.freezeUntil || this.grab || this.grabbed || this.ult || this.strong) return
    if (this.special && this.special.kind !== 'plane') return
    const side = ledgeInReach(this.element, this.x, this.y, this.vy)
    if (side === null) return
    const opp = this.opponent
    if (opp && (opp.action === 'ledge' || opp.action === 'climb') && Math.sign(opp.x - STAGE.x) === side) return
    if (this.special?.kind === 'plane') this.endPlane(now)
    this.attack = null
    this.dodgeAt = null
    this.dodgeUsed = false
    this.planeUsed = false
    this.airJumpsLeft = this.stats.airJumps
    this.facing = side === 1 ? -1 : 1
    const [lo, hi] = this.skill.ledgeWaitMs
    this.ledge = { side, at: now, actAt: now + lo + Math.random() * (hi - lo), climbAt: null, attackAfter: false }
    const pos = ledgeHang(this.element, side)
    this.x = pos.x
    this.y = pos.y
    this.vx = 0
    this.vy = 0
  }

  private updateLedge(now: number) {
    const ledge = this.ledge!
    if (ledge.climbAt !== null) {
      const u = (now - ledge.climbAt) / LEDGE.climbMs
      const pos = u < 1 ? ledgeClimb(this.element, ledge.side, u) : ledgeStand(this.element, ledge.side)
      this.x = pos.x
      this.y = pos.y
      if (u >= 1) {
        this.ledge = null
        this.grounded = true
        this.vx = 0
        this.vy = 0
        if (ledge.attackAfter) this.startAttack(now, 'side')
      }
      return
    }
    const pos = ledgeHang(this.element, ledge.side)
    this.x = pos.x
    this.y = pos.y
    if (now < ledge.actAt) return
    const roll = Math.random()
    if (roll < 0.25) {
      this.ledge = null
      this.regrabAt = now + LEDGE.regrabMs
      this.vx = -ledge.side * 140
      this.vy = -this.stats.jumpSpeed * LEDGE.jumpFactor
    } else {
      ledge.climbAt = now
      ledge.attackAfter = roll > 0.85 && this.skill.attack > 0.05
    }
  }

  private wantsMedkit(now: number) {
    const kit = this.state.fight?.medkit
    if (!kit || this.damage < 15 || kit.id === this.medkitClaimed) return false
    return this.wantsItem('medkit', kit, now)
  }

  private checkMedkit(now: number) {
    const kit = this.state.fight?.medkit
    if (!kit || this.damage <= 0 || kit.id === this.medkitClaimed) return
    if (now < this.itemPlan('medkit', kit.id, now).at) return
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
      this.sendHit(spec.damage, spec.power, dirX, spec.dirY, 'hit', dir)
    }
  }

  private updateGrab(now: number) {
    const grab = this.grab
    const opp = this.opponent
    if (!grab) return
    if (grab.phase === 'reach') {
      const t = now - grab.at
      const active = t >= GRAB.startupMs && t < GRAB.startupMs + GRAB.activeMs
      const grabbable = opp && !['dead', 'invincible', 'grabbed', 'hitstun', 'ult', 'dodge', 'ledge', 'climb'].includes(opp.action) && opp.grounded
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
      const dirs: ThrowDir[] = ['forward', 'back', 'up', 'down']
      const dirName: ThrowDir = !this.skill.smartThrows
        ? dirs[Math.floor(r * dirs.length)]
        : r < 0.15 ? 'up' : r < 0.25 ? 'down' : towardEdge === this.facing ? 'forward' : 'back'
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
    if (
      this.deadUntil !== null ||
      now < this.invincibleUntil ||
      now < this.grabImmuneUntil ||
      this.grab?.phase === 'hold' ||
      this.grab?.phase === 'windup' ||
      this.ult
    ) {
      this.socket.emit('fight:grab', { type: 'release' })
      return
    }
    this.ult = null
    this.attack = null
    this.grab = null
    this.cancelSpecial(now)
    this.shieldUntil = 0
    this.dizzyUntil = 0
    this.hitstunUntil = 0
    this.trappedUntil = 0
    this.freezeUntil = 0
    this.resume = null
    this.vx = 0
    this.vy = 0
    this.grabbed = { until: now + grabHoldMs(this.damage) * (0.6 + Math.random() * 0.3) * this.skill.mash, nextMashAt: now }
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
      const t = performance.now()
      const free = !this.grabbed && this.deadUntil === null && t >= this.hitstunUntil && t >= this.trappedUntil
      if (!err && res.ok && free) this.startUlt(performance.now())
    })
  }

  private startUlt(now: number) {
    this.attack = null
    this.grab = null
    this.cancelSpecial(now)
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
    return action !== undefined && !['dead', 'invincible', 'dodge', 'ledge', 'climb'].includes(action)
  }

  private touches(box: Box) {
    const opp = this.opponent
    return !!opp && this.canHitOpponent() && boxesOverlap(box, hurtBox(this.opponentElement, opp.x, opp.y))
  }

  private sendHit(damage: number, power: number, dirX: number, dirY: number, kind: HitKind, move?: MoveId) {
    if (move) {
      const f = this.stale.use(move)
      damage = staleDamage(damage, f)
      power = stalePower(power, f)
    }
    const k = this.skill.punch
    this.socket.emit('fight:hit', { damage: damage * k, power: power * k, dirX, dirY, kind })
    if (kind === 'throw' || kind === 'pummel') return
    if (kind === 'trap' || (kind === 'special' && this.element === 'pierre')) return
    const shielded = this.opponent?.action === 'shield'
    this.freeze(performance.now(), hitstopMs(damage) * (shielded ? 0.6 : kind === 'strong' ? 1.5 : 1))
  }

  private freeze(now: number, ms: number) {
    if (!this.resume) this.resume = { vx: this.vx, vy: this.vy }
    this.freezeUntil = Math.max(this.freezeUntil, now + ms)
  }

  private applyHit(hit: HitEvent, now: number) {
    if (this.deadUntil !== null || now < this.invincibleUntil || this.ledge) return
    if (this.dodgeAt !== null) {
      const since = now - this.dodgeAt
      if (since >= AIR_DODGE.intangibleFromMs && since < AIR_DODGE.intangibleToMs) return
    }
    if (this.ult && hit.kind !== 'throw') {
      this.damage += hit.damage
      return
    }
    if (hit.kind === 'trap' && !this.isShielding(now)) {
      if (this.grabbed || now < this.trapImmuneUntil) return
      this.damage += hit.damage
      this.trappedUntil = now + TRAP.holdMs
      this.trapImmuneUntil = now + TRAP.holdMs + TRAP.immuneMs
      this.cancelSpecial(now)
      this.attack = null
      this.strong = null
      this.shieldUntil = 0
      if (this.grab?.phase === 'reach') this.grab = null
      this.vx = 0
      return
    }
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
    this.cancelSpecial(now)
    this.trappedUntil = 0
    const damageBefore = this.damage
    this.damage += hit.damage
    const len = Math.hypot(hit.dirX, hit.dirY) || 1
    const base = knockbackSpeed(hit.power, this.damage, this.stats.weight)
    const speed = hit.kind === 'strong' ? strongLaunch(base, damageBefore) : base
    this.ult = null
    this.attack = null
    this.strong = null
    this.shieldUntil = 0
    this.dodgeAt = null
    this.dodgeUsed = false
    this.dizzyUntil = 0
    const stop = hitstopMs(hit.damage) * (hit.kind === 'strong' ? 1.5 : 1)
    this.freeze(now, stop)
    this.resume = { vx: (hit.dirX / len) * speed, vy: (hit.dirY / len) * speed }
    this.launching = true
    const stunMs = hitstunMs(speed)
    this.hitstunUntil = now + stop + stunMs
    const lastLife = this.state.fight?.stocks[this.slot] === 1 && this.state.winner === null
    if (lastLife && predictKo(this.element, this.x, this.y, this.resume.vx, this.resume.vy, stunMs)) {
      this.socket.emit('fight:finale')
      this.slowUntil = now + FINALE_SLOWMO.ms
    }
    if (hit.dirX !== 0) this.facing = hit.dirX > 0 ? -1 : 1
  }

  private die(now: number) {
    this.socket.emit('fight:ko')
    if (this.grab?.phase === 'hold' || this.grab?.phase === 'windup') this.socket.emit('fight:grab', { type: 'release' })
    this.ult = null
    this.attack = null
    this.strong = null
    this.ledge = null
    this.launching = false
    this.grab = null
    this.cancelSpecial(now)
    this.trappedUntil = 0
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
    else if (this.ledge) action = this.ledge.climbAt === null ? 'ledge' : 'climb'
    else if (now < this.hitstunUntil) action = 'hitstun'
    else if (now < this.dizzyUntil) action = 'dizzy'
    else if (now < this.trappedUntil) action = 'trapped'
    else if (this.dodgeAt !== null && now - this.dodgeAt < AIR_DODGE.durationMs) action = 'dodge'
    else if (this.ult) action = 'ult'
    else if (this.special?.kind === 'plane') action = 'plane'
    else if (this.special) action = 'special'
    else if (this.strong) action = this.strong.swingAt === null ? 'charge' : this.strong.dir === 'up' ? 'strongUp' : this.strong.dir === 'down' ? 'strongDown' : 'strong'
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
      charge: this.special?.kind === 'charge' ? Math.round(Math.min(1, (now - this.special.at) / STONE_THROW.chargeMs) * 100) / 100 : 0,
      props: this.props.map(toPropState),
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
