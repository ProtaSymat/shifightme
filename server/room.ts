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
  otherSlot,
  resolveRps,
  type Element,
  type Slot,
} from '../shared/rules'

const KO_DEBOUNCE_MS = 1500

type PickupKind = 'medkit' | 'star'
const PICKUPS = { medkit: MEDKIT, star: STAR } as const

interface Player {
  slot: Slot
  name: string
  token: string
  connected: boolean
  rpsWins: number
  choice: Element | null
  fightReady: boolean
  wantsRematch: boolean
  lastKoAt: number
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

  constructor(code: string, hooks: RoomHooks) {
    this.code = code
    this.hooks = hooks
  }

  get isEmptySeat(): boolean {
    return this.players.some((p) => p === null)
  }

  get isEmpty(): boolean {
    return this.players.every((p) => p === null)
  }

  get currentPhase(): Phase {
    return this.phase
  }

  addPlayer(name: string): Result<{ slot: Slot; token: string }> {
    const slot = this.players.findIndex((p) => p === null)
    if (slot === -1) return { ok: false, error: 'La room est pleine.' }
    const player: Player = {
      slot: slot as Slot,
      name: sanitizeName(name),
      token: randomUUID(),
      connected: true,
      rpsWins: 0,
      choice: null,
      fightReady: false,
      wantsRematch: false,
      lastKoAt: 0,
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
    const player = this.players[slot]
    if (!player) return
    player.connected = false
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
    if (this.players.every((p) => p?.fightReady)) {
      this.setTimer(() => {
        this.phase = 'fight'
        this.schedulePickup('medkit', MEDKIT.firstDelayMs)
        this.schedulePickup('star', STAR.firstDelayMs)
        this.changed()
      }, FIGHT_COUNTDOWN_MS)
    }
    this.changed()
    return { ok: true }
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
    if (this.fight.stocks[slot] === 0) {
      this.winner = otherSlot(slot)
      this.stopPickups()
      this.setTimer(() => {
        this.phase = 'over'
        this.changed()
      }, GAME_END_DELAY_MS)
    }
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
    if (this.phase !== 'over' || !player) return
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
    }
  }

  dispose(): void {
    this.clearTimer()
    this.stopPickups()
  }

  private startMatch(): void {
    this.resetMatch()
    this.phase = 'rps'
  }

  private resetMatch(): void {
    this.stopPickups()
    this.round = 1
    this.history = []
    this.fight = null
    this.winner = null
    for (const p of this.players) {
      if (!p) continue
      p.rpsWins = 0
      p.choice = null
      p.fightReady = false
      p.wantsRematch = false
      p.lastKoAt = 0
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
    this.phase = 'rps'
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
      medkit: null,
      star: null,
    }
    for (const p of this.players) if (p) p.fightReady = false
    this.phase = 'fight-intro'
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
    this.cancelTimer = this.hooks.schedule(() => {
      this.cancelTimer = null
      fn()
    }, ms)
  }

  private clearTimer(): void {
    this.cancelTimer?.()
    this.cancelTimer = null
  }

  private changed(): void {
    this.hooks.onChange(this)
  }
}

function sanitizeName(name: string): string {
  const clean = String(name ?? '').trim().slice(0, 16)
  return clean || 'Anonyme'
}
