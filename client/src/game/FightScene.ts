import * as Phaser from 'phaser'
import type { FighterSnapshot, HitEvent, RoomState } from '../../../shared/protocol'
import { otherSlot, type Slot } from '../../../shared/rules'
import type { GameSocket } from '../net/socket'
import { ELEMENT_INFO } from '../elements'
import { SPAWNS, WORLD } from '../../../shared/arena'
import { buildArena } from './arena'
import { Controls } from './controls'
import { popText } from './effects'
import { Boil, PAPER_KEY, createBaseTextures } from './textures'
import { Hud } from './Hud'
import { LocalFighter } from './LocalFighter'
import { RemoteFighter } from './RemoteFighter'

const SNAPSHOT_INTERVAL_MS = 33
const ULT_REQUEST_TIMEOUT_MS = 2000

export interface FightSceneOptions {
  socket: GameSocket
  mySlot: Slot
  initialState: RoomState
}

export class FightScene extends Phaser.Scene {
  private room!: RoomState
  private me!: LocalFighter
  private opponent!: RemoteFighter
  private controls!: Controls
  private hud!: Hud
  private lastSnapshotAt = 0
  private readonly boil = new Boil()

  constructor(private readonly opts: FightSceneOptions) {
    super('fight')
  }

  create() {
    const { socket, mySlot, initialState } = this.opts
    const theirSlot = otherSlot(mySlot)
    const fight = initialState.fight!
    const nameOf = (slot: Slot) => initialState.players.find((p) => p.slot === slot)?.name ?? '?'
    this.room = initialState

    createBaseTextures(this, WORLD.width, WORLD.height)
    this.add.image(0, 0, PAPER_KEY).setOrigin(0).setDepth(0)
    const arena = buildArena(this, fight.decorSeed, this.boil)
    this.controls = new Controls(this)
    this.hud = new Hud(this, mySlot)

    this.me = new LocalFighter(this, fight.elements[mySlot], nameOf(mySlot), SPAWNS[mySlot], mySlot === 0 ? 1 : -1, {
      sendHit: (hit) => socket.emit('fight:hit', hit),
      hasUltLeft: () => (this.room.fight?.ultsLeft[mySlot] ?? 0) > 0,
      requestUlt: () =>
        new Promise((resolve) =>
          socket.timeout(ULT_REQUEST_TIMEOUT_MS).emit('fight:ult', (err, res) => resolve(!err && res.ok)),
        ),
      reportKo: () => socket.emit('fight:ko'),
    })
    this.opponent = new RemoteFighter(
      this,
      fight.elements[theirSlot],
      nameOf(theirSlot),
      SPAWNS[theirSlot],
      theirSlot === 0 ? 1 : -1,
    )

    this.physics.add.collider(this.me.view.rect, arena.solids)
    this.physics.add.collider(this.me.view.rect, arena.oneWays, undefined, () => !this.me.isDropping(this.time.now))

    const onSnapshot = (s: FighterSnapshot) => this.opponent.onSnapshot(s, this.time.now)
    const onHit = (hit: HitEvent) => this.me.applyHit(hit, this.time.now)
    const onUlt = ({ slot }: { slot: Slot }) => {
      if (slot !== theirSlot) return
      popText(this, this.opponent.x, this.opponent.y - 60, `${ELEMENT_INFO[this.opponent.element].ult} !`, '#ff8a80')
    }
    const onState = (state: RoomState) => {
      this.room = state
    }
    socket.on('fight:snapshot', onSnapshot)
    socket.on('fight:hit', onHit)
    socket.on('fight:ult', onUlt)
    socket.on('room:state', onState)
    this.events.once(Phaser.Scenes.Events.DESTROY, () => {
      socket.off('fight:snapshot', onSnapshot)
      socket.off('fight:hit', onHit)
      socket.off('fight:ult', onUlt)
      socket.off('room:state', onState)
      this.me.destroy()
      this.opponent.destroy()
    })

    const go = this.add
      .text(WORLD.width / 2, WORLD.height / 2 - 80, 'GO !', {
        fontFamily: 'Chewy, cursive',
        fontSize: '120px',
        color: '#f7c948',
        stroke: '#2b2b2b',
        strokeThickness: 10,
      })
      .setOrigin(0.5)
      .setDepth(30)
    this.tweens.add({
      targets: go,
      alpha: 0,
      scale: 1.5,
      delay: 400,
      duration: 600,
      ease: 'Stepped',
      easeParams: [5],
      onComplete: () => go.destroy(),
    })
  }

  update(time: number, delta: number) {
    const dt = Math.min(delta, 50)
    this.boil.update(time)
    this.me.update(time, dt, this.controls.poll(), this.opponent)
    this.opponent.update(time, dt)

    if (time - this.lastSnapshotAt >= SNAPSHOT_INTERVAL_MS) {
      this.lastSnapshotAt = time
      this.opts.socket.emit('fight:snapshot', this.me.snapshot(time))
    }

    const fight = this.room.fight
    if (fight) {
      const damage: [number, number] = [0, 0]
      damage[this.opts.mySlot] = this.me.damage
      damage[otherSlot(this.opts.mySlot)] = this.opponent.damage
      this.hud.update(this.room.players, fight, damage)
    }
  }
}
