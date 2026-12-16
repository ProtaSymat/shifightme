import { randomUUID } from 'node:crypto'
import { medkitSpot } from '../shared/arena'
import type { FightState, Phase, PublicPlayer, RoomState, RoundResult } from '../shared/protocol'
import {
  BASE_ULTS,
  BONUS_ULTS,
  FIGHT_COUNTDOWN_MS,
  FIGHT_STOCKS,
  GAME_END_DELAY_MS,
  MEDKIT,
  REVEAL_DURATION_MS,
  STAR,
  RPS_WINS_TO_TAKE_BONUS,
  SUDDEN_DEATH_DAMAGE,
  TOURNAMENT,
  ELEMENTS,
  otherSlot,
  resolveRps,
  isMapChoice,
  resolveMap,
  type BotLevel,
  type Element,
  type MapChoice,
  type Slot,
} from '../shared/rules'
import { NAME_REFUSED, isNameAllowed } from './names'

const KO_DEBOUNCE_MS = 1500

type PickupKind = 'medkit' | 'star'
const PICKUPS = { medkit: MEDKIT, star: STAR } as const

interface Player {
  slot: Slot
  name: string
  bot: BotLevel | null
  token: string
  connected: boolean
  rpsWins: number
  choice: Element | null
  fightReady: boolean
  wantsRematch: boolean
  lastKoAt: number
  lastFinaleAt: number
  damage: number
}

export interface RoomHooks {
  onChange: (room: Room) => void
  schedule: (fn: () => void, ms: number) => () => void
  now: () => number
}

export const defaultHooks = (onChange: (room: Room) => void): RoomHooks => ({
  onChange,
  schedule: (fn, ms) => {
    const t = setTimeout(fn, ms)
    return () => clearTimeout(t)
  },
  now: () => Date.now(),
})

export interface RoomOptions {
  tournament?: boolean
  map?: MapChoice
}

type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string }

export class Room {
  readonly code: string
  private readonly hooks: RoomHooks
  private players: [Player | null, Player | null] = [null, null]
  private phase: Phase = 'waiting'
  private round = 1
  private history: RoundResult[] = []
  private fight: FightState | null = null
  private winner: Slot | null = null
  private cancelTimer: (() => void) | null = null
  private cancelPickup: Record<PickupKind, (() => void) | null> = { medkit: null, star: null }
  private pickupSeq = 0
  private deadlineAt: number | null = null
  private timeUp = false
  readonly tournament: boolean
  private mapChoice: MapChoice

  constructor(code: string, hooks: RoomHooks, options: RoomOptions = {}) {
    this.code = code
    this.hooks = hooks
    this.tournament = options.tournament ?? false
    this.mapChoice = options.map ?? 'montagnes'
  }

  private fightDuration(): number {
    const humans = this.players.every((p) => p !== null && p.bot === null)
    return humans ? TOURNAMENT.humanFightMs : TOURNAMENT.fightMs
  }

  setMap(slot: Slot, map: MapChoice): Result {
    if (this.tournament) return { ok: false, error: 'Le décor est choisi par l’organisateur du tournoi.' }
    if (!isMapChoice(map)) return { ok: false, error: 'Décor inconnu.' }
    const host = this.players[0] ?? this.players[1]
    if (host?.slot !== slot) return { ok: false, error: 'Seul l’organisateur choisit le décor.' }
    this.mapChoice = map
    this.changed()
    return { ok: true }
  }

  get currentWinner(): Slot | null {
    return this.winner
  }

  get isEmptySeat(): boolean {
    return this.players.some((p) => p === null)
  }

  get hasConnectedPlayer(): boolean {
    return this.players.some((p) => p !== null && p.connected)
  }

  get isEmpty(): boolean {
    return this.players.every((p) => p === null)
  }

  get currentPhase(): Phase {
    return this.phase
  }

  addPlayer(name: string, bot: BotLevel | null = null): Result<{ slot: Slot; token: string }> {
    const slot = this.players.findIndex((p) => p === null)
    if (slot === -1) return { ok: false, error: 'La room est pleine.' }
    if (!bot && !isNameAllowed(String(name ?? ''))) return { ok: false, error: NAME_REFUSED }
    const player: Player = {
      slot: slot as Slot,
      name: sanitizeName(name, bot ? 24 : 16),
      bot,
      token: randomUUID(),
      connected: true,
      rpsWins: 0,
      choice: null,
      fightReady: false,
      wantsRematch: false,
      lastKoAt: 0,
      lastFinaleAt: 0,
      damage: 0,
    }
    this.players[slot] = player
    if (this.players.every((p) => p !== null)) this.startMatch()
    this.changed()
    return { ok: true, slot: player.slot, token: player.token }
  }

  reconnect(token: string): Result<{ slot: Slot }> {
    const player = this.players.find((p) => p?.token === token)
    if (!player) return { ok: false, error: 'Session inconnue pour cette room.' }
    player.connected = true
    this.changed()
    return { ok: true, slot: player.slot }
  }

  setDisconnected(slot: Slot): void {
    this.setConnected(slot, false)
  }

  setConnected(slot: Slot, connected: boolean): void {
    const player = this.players[slot]
    if (!player || player.connected === connected) return
    player.connected = connected
    this.changed()
  }

  isConnected(slot: Slot): boolean {
    return this.players[slot]?.connected ?? false
  }

  removePlayer(slot: Slot): void {
    if (!this.players[slot]) return
    this.players[slot] = null
    this.clearTimer()
    this.phase = 'waiting'
    this.resetMatch()
    this.changed()
  }

  choose(slot: Slot, element: Element): Result {
    if (this.phase !== 'rps') return { ok: false, error: "Ce n'est pas le moment de choisir." }
    const player = this.players[slot]
    if (!player) return { ok: false, error: 'Joueur inconnu.' }
    if (player.choice) return { ok: false, error: 'Tu as déjà choisi pour cette manche.' }
    player.choice = element

    const [a, b] = this.players
    if (a?.choice && b?.choice) this.revealRound(a.choice, b.choice)
    this.changed()
    return { ok: true }
  }

  setFightReady(slot: Slot): Result {
    if (this.phase !== 'fight-intro') return { ok: false, error: "Ce n'est pas le moment." }
    const player = this.players[slot]
    if (!player) return { ok: false, error: 'Joueur inconnu.' }
    if (player.fightReady) return { ok: true }
    player.fightReady = true
    if (this.players.every((p) => p?.fightReady)) this.startCountdown()
    this.changed()
    return { ok: true }
  }

  noteDamage(slot: Slot, damage: number): void {
    const player = this.players[slot]
    if (player && Number.isFinite(damage)) player.damage = damage
  }

  useUlt(slot: Slot): Result {
    if (this.phase !== 'fight' || !this.fight || this.winner !== null) return { ok: false, error: 'Pas de combat en cours.' }
    if (this.fight.ultsLeft[slot] <= 0) return { ok: false, error: "Plus d'ult disponible." }
    this.fight.ultsLeft[slot] -= 1
    this.changed()
    return { ok: true }
  }

  reportKo(slot: Slot): void {
    const player = this.players[slot]
    if (this.phase !== 'fight' || !this.fight || !player || this.winner !== null) return
    const now = this.hooks.now()
    if (now - player.lastKoAt < KO_DEBOUNCE_MS) return
    player.lastKoAt = now

    this.fight.stocks[slot] = Math.max(0, this.fight.stocks[slot] - 1)
    if (this.fight.stocks[slot] === 0) this.endFight(otherSlot(slot))
    this.changed()
  }

  claimMedkit(slot: Slot, id: number): Result<{ amount: number }> {
    if (!this.canClaim(slot)) return { ok: false, error: 'Pas de combat en cours.' }
    if (this.fight!.medkit?.id !== id) return { ok: false, error: 'Trop tard !' }
    this.takePickup('medkit')
    return { ok: true, amount: MEDKIT.heal }
  }

  claimStar(slot: Slot, id: number): Result {
    if (!this.canClaim(slot)) return { ok: false, error: 'Pas de combat en cours.' }
    const fight = this.fight!
    if (fight.star?.id !== id) return { ok: false, error: 'Trop tard !' }
    if (fight.ultsLeft[slot] >= STAR.maxUlts) return { ok: false, error: 'Ult déjà au maximum.' }
    fight.ultsLeft[slot] += 1
    this.takePickup('star')
    return { ok: true }
  }

  requestRematch(slot: Slot): void {
    const player = this.players[slot]
    if (this.phase !== 'over' || !player || this.tournament) return
    player.wantsRematch = true
    if (this.players.every((p) => p?.wantsRematch)) this.startMatch()
    this.changed()
  }

  toState(): RoomState {
    const players: PublicPlayer[] = []
    for (const p of this.players) {
      if (!p) continue
      players.push({
        slot: p.slot,
        name: p.name,
        bot: p.bot,
        connected: p.connected,
        rpsWins: p.rpsWins,
        hasChosen: p.choice !== null,
        fightReady: p.fightReady,
        wantsRematch: p.wantsRematch,
      })
    }
    return {
      code: this.code,
      phase: this.phase,
      players,
      round: this.round,
      lastRound: this.history.at(-1) ?? null,
      history: [...this.history],
      fight: this.fight
        ? {
            ...this.fight,
            elements: [...this.fight.elements],
            stocks: [...this.fight.stocks],
            ultsLeft: [...this.fight.ultsLeft],
            medkit: this.fight.medkit ? { ...this.fight.medkit } : null,
            star: this.fight.star ? { ...this.fight.star } : null,
          }
        : null,
      winner: this.winner,
      timeUp: this.timeUp,
      msLeft: this.deadlineAt === null ? null : Math.max(0, this.deadlineAt - this.hooks.now()),
      tournament: this.tournament,
      mapChoice: this.mapChoice,
    }
  }

  dispose(): void {
    this.clearTimer()
    this.stopPickups()
  }

  private startMatch(): void {
    this.resetMatch()
    this.enterRps()
  }

  private enterRps(): void {
    this.phase = 'rps'
    if (this.tournament) this.setTimer(() => this.autoChoose(), TOURNAMENT.rpsChoiceMs)
  }

  private autoChoose(): void {
    if (this.phase !== 'rps') return
    for (const p of this.players) if (p && !p.choice) p.choice = ELEMENTS[Math.floor(Math.random() * ELEMENTS.length)]
    const [a, b] = this.players
    if (a?.choice && b?.choice) this.revealRound(a.choice, b.choice)
    this.changed()
  }

  private startCountdown(): void {
    this.setTimer(() => {
      this.phase = 'fight'
      this.schedulePickup('medkit', MEDKIT.firstDelayMs)
      this.schedulePickup('star', STAR.firstDelayMs)
      if (this.tournament) this.setTimer(() => this.timeOut(), this.fightDuration())
      this.changed()
    }, FIGHT_COUNTDOWN_MS)
    this.deadlineAt = null
  }

  private timeOut(): void {
    if (this.phase !== 'fight' || !this.fight || this.winner !== null) return
    const [a, b] = this.players
    const stocks = this.fight.stocks
    if (stocks[0] === stocks[1] && !this.fight.suddenDeath) return this.startSuddenDeath()
    let winner: Slot
    if (stocks[0] !== stocks[1]) winner = stocks[0] > stocks[1] ? 0 : 1
    else if ((a?.damage ?? 0) !== (b?.damage ?? 0)) winner = (a?.damage ?? 0) < (b?.damage ?? 0) ? 0 : 1
    else winner = this.fight.bonusSlot
    this.timeUp = true
    this.endFight(winner)
    this.changed()
  }

  private startSuddenDeath(): void {
    const fight = this.fight!
    fight.suddenDeath = true
    fight.stocks = [1, 1]
    fight.medkit = null
    fight.star = null
    this.stopPickups()
    for (const p of this.players) if (p) p.damage = SUDDEN_DEATH_DAMAGE
    this.setTimer(() => this.timeOut(), TOURNAMENT.suddenDeathMs)
    this.changed()
  }

  finale(slot: Slot): boolean {
    const player = this.players[slot]
    if (this.phase !== 'fight' || !this.fight || !player || this.winner !== null) return false
    if (this.fight.stocks[slot] !== 1) return false
    const now = this.hooks.now()
    if (now - player.lastFinaleAt < 1500) return false
    player.lastFinaleAt = now
    return true
  }

  private endFight(winner: Slot): void {
    this.winner = winner
    this.stopPickups()
    this.setTimer(() => {
      this.phase = 'over'
      this.changed()
    }, GAME_END_DELAY_MS)
    this.deadlineAt = null
  }

  private resetMatch(): void {
    this.stopPickups()
    this.round = 1
    this.history = []
    this.fight = null
    this.winner = null
    this.timeUp = false
    for (const p of this.players) {
      if (!p) continue
      p.rpsWins = 0
      p.choice = null
      p.fightReady = false
      p.wantsRematch = false
      p.lastKoAt = 0
      p.lastFinaleAt = 0
      p.damage = 0
    }
  }

  private revealRound(a: Element, b: Element): void {
    const winner = resolveRps(a, b)
    this.history.push({ round: this.round, choices: [a, b], winner })
    if (winner !== null) this.players[winner]!.rpsWins += 1
    this.phase = 'rps-reveal'

    this.setTimer(() => {
      const bonusSlot = this.players.find((p) => p && p.rpsWins >= RPS_WINS_TO_TAKE_BONUS)?.slot
      if (bonusSlot === undefined) this.nextRound()
      else this.startFightIntro(bonusSlot, [a, b])
    }, REVEAL_DURATION_MS)
  }

  private nextRound(): void {
    this.round += 1
    for (const p of this.players) if (p) p.choice = null
    this.enterRps()
    this.changed()
  }

  private startFightIntro(bonusSlot: Slot, lastChoices: [Element, Element]): void {
    const ultsLeft: [number, number] = [BASE_ULTS, BASE_ULTS]
    ultsLeft[bonusSlot] += BONUS_ULTS
    this.fight = {
      elements: lastChoices,
      stocks: [FIGHT_STOCKS, FIGHT_STOCKS],
      ultsLeft,
      bonusSlot,
      decorSeed: Math.floor(Math.random() * 2 ** 31),
      map: resolveMap(this.mapChoice),
      suddenDeath: false,
      medkit: null,
      star: null,
    }
    for (const p of this.players) if (p) p.fightReady = false
    this.phase = 'fight-intro'
    if (this.tournament) this.setTimer(() => this.autoReady(), TOURNAMENT.readyMs)
    this.changed()
  }

  private autoReady(): void {
    if (this.phase !== 'fight-intro') return
    for (const p of this.players) if (p) p.fightReady = true
    this.startCountdown()
    this.changed()
  }

  private canClaim(slot: Slot) {
    return this.phase === 'fight' && !!this.fight && !!this.players[slot] && this.winner === null
  }

  private takePickup(kind: PickupKind): void {
    this.fight![kind] = null
    this.schedulePickup(kind, PICKUPS[kind].nextDelayMs)
    this.changed()
  }

  private schedulePickup(kind: PickupKind, [min, max]: readonly [number, number]): void {
    this.cancelPickup[kind]?.()
    this.cancelPickup[kind] = this.hooks.schedule(() => this.spawnPickup(kind), min + Math.random() * (max - min))
  }

  private spawnPickup(kind: PickupKind): void {
    if (this.phase !== 'fight' || !this.fight || this.winner !== null) return
    const spec = PICKUPS[kind]
    const id = ++this.pickupSeq
    const other = this.fight[kind === 'medkit' ? 'star' : 'medkit']
    let spot = medkitSpot(Math.random, spec.height)
    for (let i = 0; i < 4 && other && Math.abs(spot.x - other.x) < 120; i++) spot = medkitSpot(Math.random, spec.height)
    this.fight[kind] = { id, ...spot }
    this.cancelPickup[kind] = this.hooks.schedule(() => {
      if (this.fight?.[kind]?.id !== id) return
      this.fight[kind] = null
      this.schedulePickup(kind, spec.nextDelayMs)
      this.changed()
    }, spec.lifeMs)
    this.changed()
  }

  private stopPickups(): void {
    for (const kind of ['medkit', 'star'] as const) {
      this.cancelPickup[kind]?.()
      this.cancelPickup[kind] = null
      if (this.fight) this.fight[kind] = null
    }
  }

  private setTimer(fn: () => void, ms: number): void {
    this.clearTimer()
    this.deadlineAt = this.hooks.now() + ms
    this.cancelTimer = this.hooks.schedule(() => {
      this.cancelTimer = null
      this.deadlineAt = null
      fn()
    }, ms)
  }

  private clearTimer(): void {
    this.cancelTimer?.()
    this.cancelTimer = null
    this.deadlineAt = null
  }

  private changed(): void {
    this.hooks.onChange(this)
  }
}

function sanitizeName(name: string, max: number): string {
  const clean = String(name ?? '').trim().slice(0, max)
  return clean || 'Anonyme'
}
