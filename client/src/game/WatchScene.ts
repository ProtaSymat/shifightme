import * as Phaser from 'phaser'
import type { FighterSnapshot, RoomState } from '../../../shared/protocol'
import { otherSlot, type Element, type Slot } from '../../../shared/rules'
import { SPAWNS, STAGE, STAGE_TOP, WORLD } from '../../../shared/arena'
import type { GameSocket } from '../net/socket'
import { ELEMENT_INFO } from '../elements'
import { sfx } from '../audio/sfx'
import { buildArena } from './arena'
import { frameCamera } from './camera'
import { healBurst, popText, ring, shieldShatter, speedStreak } from './effects'
import { SIDE_COLOR } from './FighterView'
import type { HudScene } from './HudScene'
import { MedkitView, type PickupKind } from './medkit'
import { sampleFrame } from './quality'
import { RemoteFighter } from './RemoteFighter'
import { createBaseTextures } from './textures'

export interface WatchSceneOptions {
  socket: GameSocket
  initialState: RoomState
}

const SLOT_COLOR = [SIDE_COLOR.me, SIDE_COLOR.them] as const

export class WatchScene extends Phaser.Scene {
  private room!: RoomState
  private fighters!: [RemoteFighter, RemoteFighter]
  private hud: HudScene | null = null
  private zoomKick = 0
  private gameShown = false
  private lastStreakAt = 0
  private pickups: Record<PickupKind, MedkitView | null> = { medkit: null, star: null }

  constructor(private readonly opts: WatchSceneOptions) {
    super('fight')
  }

  create() {
    const { socket, initialState } = this.opts
    const fight = initialState.fight!
    const nameOf = (slot: Slot) => initialState.players.find((p) => p.slot === slot)?.name ?? '?'
    this.room = initialState

    const backdrop = createBaseTextures(this, WORLD.width, WORLD.height, STAGE_TOP)
    this.add.image(0, 0, backdrop).setOrigin(0).setDepth(0)
    buildArena(this, fight.decorSeed)

    const make = (slot: Slot) =>
      new RemoteFighter(
        this,
        fight.elements[slot],
        nameOf(slot),
        SPAWNS[slot],
        slot === 0 ? 1 : -1,
        {
          onDeath: (x, y) => this.knockOut(x, y, SLOT_COLOR[slot], nameOf(slot)),
          onShieldBreak: (x, y) => this.shieldBreak(x, y),
        },
        fight.elements[otherSlot(slot)],
      )
    this.fighters = [make(0), make(1)]

    const cam = this.cameras.main
    cam.setBounds(0, 0, WORLD.width, WORLD.height)
    cam.setZoom(1.1)
    cam.centerOn(STAGE.x, STAGE_TOP - 120)

    const onSnapshot = ({ slot, snapshot }: { slot: Slot; snapshot: FighterSnapshot }) =>
      this.fighters[slot]?.onSnapshot(snapshot, this.time.now)
    const onUlt = ({ slot }: { slot: Slot }) => {
      const who = this.fighters[slot]
      popText(this, who.x, who.y - 70, `${ELEMENT_INFO[who.element].ult} !`, '#ffd23f')
      this.ultFanfare(who.element, slot === 0)
    }
    const onState = (state: RoomState) => {
      this.room = state
      this.syncPickup('medkit')
      this.syncPickup('star')
    }
    const onStarred = ({ slot }: { slot: Slot }) => {
      const who = this.fighters[slot]
      if (this.pickups.star) this.pickups.star.taken = true
      ring(this, who.x, who.y, 70, 0xffd23f, 420, 7)
      popText(this, who.x, who.y - 80, '+1 ULT', '#ffd23f')
      sfx.starTaken()
    }
    const onHealed = ({ slot, amount }: { slot: Slot; amount: number }) => {
      const who = this.fighters[slot]
      if (this.pickups.medkit) this.pickups.medkit.taken = true
      healBurst(this, who.x, who.y)
      popText(this, who.x, who.y - 80, `-${amount} %`, '#66bb6a')
      sfx.heal()
    }
    socket.on('watch:snapshot', onSnapshot)
    socket.on('fight:ult', onUlt)
    socket.on('room:state', onState)
    socket.on('fight:healed', onHealed)
    socket.on('fight:starred', onStarred)
    this.events.once(Phaser.Scenes.Events.DESTROY, () => {
      socket.off('watch:snapshot', onSnapshot)
      socket.off('fight:ult', onUlt)
      socket.off('room:state', onState)
      socket.off('fight:healed', onHealed)
      socket.off('fight:starred', onStarred)
      this.fighters.forEach((f) => f.destroy())
    })

    this.events.once('hud-ready', (hud: HudScene) => {
      this.hud = hud
      hud.build(this.room.players, fight, 0)
    })
    this.syncPickup('medkit')
    this.syncPickup('star')
  }

  update(time: number, delta: number) {
    const dt = Math.min(delta, 50)
    sampleFrame(delta)
    const [a, b] = this.fighters
    a.update(time, dt)
    b.update(time, dt)
    a.view.lookAt(b.x)
    b.view.lookAt(a.x)
    for (const f of this.fighters) f.view.setFront(['hold', 'pummel', 'throw'].includes(f.action))
    this.pickups.medkit?.update(time)
    this.pickups.star?.update(time)
    this.streaks(time)

    this.zoomKick *= Math.pow(0.001, dt / 1000)
    frameCamera(
      this.cameras.main,
      this.fighters.filter((f) => !f.isDead).map((f) => ({ x: f.x, y: f.y })),
      this.zoomKick,
      dt,
    )

    const fight = this.room.fight
    if (fight && this.hud) {
      this.hud.updateHud(fight, [a.damage, b.damage], time)
      const point = (f: RemoteFighter) => ({ ...this.toScreen(f.x, f.y), visible: !f.isDead })
      this.hud.updateIndicators([point(a), point(b)])
    }

    if (this.room.winner !== null && !this.gameShown) {
      this.gameShown = true
      this.fighters[this.room.winner].view.celebrate()
      const winner = this.room.players.find((p) => p.slot === this.room.winner)
      this.hud?.gameOver(winner?.name ?? '?', false)
      this.time.delayedCall(1100, () => sfx.gameSet())
    }
  }

  private toScreen(x: number, y: number) {
    const cam = this.cameras.main
    const view = cam.worldView
    return { x: (x - view.x) * cam.zoom, y: (y - view.y) * cam.zoom }
  }

  private syncPickup(kind: PickupKind) {
    const item = this.room.fight?.[kind] ?? null
    const view = this.pickups[kind]
    if (item && item.id === view?.id) return
    if (view) view.remove(view.taken)
    this.pickups[kind] = item ? new MedkitView(this, item, kind) : null
  }

  private shieldBreak(x: number, y: number) {
    shieldShatter(this, x, y, 50, 0xffffff)
    this.cameras.main.shake(200, 0.01)
    popText(this, x, y - 80, 'Bouclier brisé !', '#ffffff')
  }

  private ultFanfare(element: Element, left: boolean) {
    sfx.ultCutIn()
    this.hud?.cutIn(element, ELEMENT_INFO[element].ult, left)
    this.cameras.main.shake(260, 0.01)
    this.zoomKick = Math.max(this.zoomKick, 0.12)
  }

  private knockOut(x: number, y: number, color: number, name: string) {
    sfx.ko()
    const p = this.toScreen(x, y)
    this.hud?.ko(p.x, p.y, color, name)
    this.cameras.main.shake(320, 0.014)
    this.zoomKick = 0.05
  }

  private streaks(now: number) {
    if (now - this.lastStreakAt < 40) return
    this.lastStreakAt = now
    for (const f of this.fighters) {
      const v = f.snapshotVelocity
      if (!f.isDead && Math.hypot(v.x, v.y) > 800) speedStreak(this, f.x, f.y, v.x, v.y)
    }
  }
}
