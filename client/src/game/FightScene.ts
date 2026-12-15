import * as Phaser from 'phaser'
import type { FighterSnapshot, GrabEvent, HitEvent, RoomState } from '../../../shared/protocol'
import { otherSlot, type Element, type Slot } from '../../../shared/rules'
import type { GameSocket } from '../net/socket'
import { ELEMENT_INFO } from '../elements'
import { SPAWNS, STAGE, STAGE_TOP, WORLD } from '../../../shared/arena'
import { buildArena } from './arena'
import { Controls } from './controls'
import { dust, grabFlash, healBurst, hitSpark, popText, ring, shieldShatter, shieldSpark, speedStreak } from './effects'
import { MEDKIT, STAR } from '../../../shared/rules'
import { MedkitView, type PickupKind } from './medkit'
import { sampleFrame } from './quality'
import { sfx } from '../audio/sfx'
import { createBaseTextures } from './textures'
import type { HudScene } from './HudScene'
import { LocalFighter, type HitInfo } from './LocalFighter'
import { RemoteFighter } from './RemoteFighter'
import { SIDE_COLOR } from './FighterView'
import { VIEW } from './view'
import { IS_TOUCH } from '../device'
import { touchInput } from './touchInput'

const SNAPSHOT_INTERVAL_MS = 33
const ULT_REQUEST_TIMEOUT_MS = 2000
const ZOOM_MIN = 0.74
const ZOOM_MAX = 1.3
const FRAME_PAD = { x: 300, top: 260, bottom: 200 }
const HUD_SPACE = 110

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
  private hud: HudScene | null = null
  private lastSnapshotAt = 0
  private zoomKick = 0
  private gameShown = false
  private lastStreakAt = 0
  private pickups: Record<PickupKind, MedkitView | null> = { medkit: null, star: null }
  private claiming: Record<PickupKind, boolean> = { medkit: false, star: false }

  constructor(private readonly opts: FightSceneOptions) {
    super('fight')
  }

  create() {
    const { socket, mySlot, initialState } = this.opts
    const theirSlot = otherSlot(mySlot)
    const fight = initialState.fight!
    const nameOf = (slot: Slot) => initialState.players.find((p) => p.slot === slot)?.name ?? '?'
    this.room = initialState

    const backdrop = createBaseTextures(this, WORLD.width, WORLD.height, STAGE_TOP)
    this.add.image(0, 0, backdrop).setOrigin(0).setDepth(0)
    const arena = buildArena(this, fight.decorSeed)
    this.controls = new Controls(this)

    this.me = new LocalFighter(this, fight.elements[mySlot], nameOf(mySlot), SPAWNS[mySlot], mySlot === 0 ? 1 : -1, {
      sendHit: (hit) => socket.emit('fight:hit', hit),
      sendGrab: (event) => socket.emit('fight:grab', event),
      hasUltLeft: () => (this.room.fight?.ultsLeft[mySlot] ?? 0) > 0 && this.room.winner === null,
      requestUlt: () =>
        new Promise((resolve) =>
          socket.timeout(ULT_REQUEST_TIMEOUT_MS).emit('fight:ult', (err, res) => {
            const ok = !err && res.ok
            if (ok) this.ultFanfare(this.me.element, true)
            resolve(ok)
          }),
        ),
      reportKo: () => socket.emit('fight:ko'),
      onHitLanded: (info) => this.onHitLanded(info),
      onHurt: ({ damage, knockback }) => {
        this.impact(damage, knockback)
        if (IS_TOUCH && knockback > 0) navigator.vibrate?.(Math.min(60, 12 + damage * 2))
      },
      onShieldBreak: (x, y) => this.shieldBreak(x, y, SIDE_COLOR.me),
      onDeath: (x, y) => this.knockOut(x, y, SIDE_COLOR.me, nameOf(mySlot)),
      onGrabbed: () => grabFlash(this, (this.me.x + this.opponent.x) / 2, (this.me.y + this.opponent.y) / 2 - 10),
      onBreakFree: (x, y) => {
        ring(this, x, y, 50, 0xffffff, 260, 5)
        dust(this, x, y + 20, 4, 1.5)
        popText(this, x, y - 70, 'Libéré !', '#ffffff')
      },
    })
    this.opponent = new RemoteFighter(this, fight.elements[theirSlot], nameOf(theirSlot), SPAWNS[theirSlot], theirSlot === 0 ? 1 : -1, {
      onDeath: (x, y) => this.knockOut(x, y, SIDE_COLOR.them, nameOf(theirSlot)),
      onShieldBreak: (x, y) => this.shieldBreak(x, y, SIDE_COLOR.them),
    }, fight.elements[mySlot])

    this.physics.add.collider(this.me.view.rect, arena.solids)
    this.physics.add.collider(this.me.view.rect, arena.oneWays, undefined, () => !this.me.isDropping(this.time.now))

    const cam = this.cameras.main
    cam.setBounds(0, 0, WORLD.width, WORLD.height)
    cam.setZoom(1.1)
    cam.centerOn(STAGE.x, STAGE_TOP - 120)

    const onSnapshot = (s: FighterSnapshot) => this.opponent.onSnapshot(s, this.time.now)
    const onHit = (hit: HitEvent) => this.me.applyHit(hit, this.time.now, this.opponent)
    const onGrab = (event: GrabEvent) => this.me.onGrabEvent(event, this.time.now, this.opponent)
    const onUlt = ({ slot }: { slot: Slot }) => {
      if (slot !== theirSlot) return
      popText(this, this.opponent.x, this.opponent.y - 70, `${ELEMENT_INFO[this.opponent.element].ult} !`, '#ff8a80')
      this.ultFanfare(this.opponent.element, false)
    }
    const onState = (state: RoomState) => {
      this.room = state
      this.syncPickup('medkit')
      this.syncPickup('star')
    }
    const onStarred = ({ slot }: { slot: Slot }) => {
      const who = slot === mySlot ? this.me : this.opponent
      if (this.pickups.star) this.pickups.star.taken = true
      ring(this, who.x, who.y, 70, 0xffd23f, 420, 7)
      popText(this, who.x, who.y - 80, '+1 ULT', '#ffd23f')
      sfx.starTaken()
    }
    const onHealed = ({ slot, amount }: { slot: Slot; amount: number }) => {
      const who = slot === mySlot ? this.me : this.opponent
      if (this.pickups.medkit) this.pickups.medkit.taken = true
      healBurst(this, who.x, who.y)
      popText(this, who.x, who.y - 80, `-${amount} %`, '#66bb6a')
      sfx.heal()
    }
    socket.on('fight:snapshot', onSnapshot)
    socket.on('fight:hit', onHit)
    socket.on('fight:grab', onGrab)
    socket.on('fight:ult', onUlt)
    socket.on('room:state', onState)
    socket.on('fight:healed', onHealed)
    socket.on('fight:starred', onStarred)
    this.events.once(Phaser.Scenes.Events.DESTROY, () => {
      socket.off('fight:snapshot', onSnapshot)
      socket.off('fight:hit', onHit)
      socket.off('fight:grab', onGrab)
      socket.off('fight:ult', onUlt)
      socket.off('room:state', onState)
      socket.off('fight:healed', onHealed)
      socket.off('fight:starred', onStarred)
      this.me.destroy()
      this.opponent.destroy()
    })

    this.events.once('hud-ready', (hud: HudScene) => {
      this.hud = hud
      hud.build(this.room.players, fight, mySlot)
      hud.go()
    })
  }

  update(time: number, delta: number) {
    const dt = Math.min(delta, 50)
    sampleFrame(delta)
    this.me.update(time, dt, this.controls.poll(time), this.opponent)
    touchInput.specialGauge = this.me.specialGauge
    this.opponent.update(time, dt)
    this.me.view.lookAt(this.opponent.x)
    this.opponent.view.lookAt(this.me.x)

    if (time - this.lastSnapshotAt >= SNAPSHOT_INTERVAL_MS) {
      this.lastSnapshotAt = time
      this.opts.socket.emit('fight:snapshot', this.me.snapshot(time))
    }

    this.me.view.setFront(this.me.isHolding)
    this.opponent.view.setFront(['hold', 'pummel', 'throw'].includes(this.opponent.action))
    this.updatePickup('medkit', time)
    this.updatePickup('star', time)
    this.streaks(time)
    this.direct(dt)

    const fight = this.room.fight
    if (fight && this.hud) {
      const damage: [number, number] = [0, 0]
      damage[this.opts.mySlot] = this.me.damage
      damage[otherSlot(this.opts.mySlot)] = this.opponent.damage
      this.hud.updateHud(fight, damage, time)
      this.hud.updateSpecial(this.opts.mySlot, this.me.specialGauge, time)
      const points: [{ x: number; y: number; visible: boolean }, { x: number; y: number; visible: boolean }] = [
        { x: 0, y: 0, visible: false },
        { x: 0, y: 0, visible: false },
      ]
      points[this.opts.mySlot] = { ...this.toScreen(this.me.x, this.me.y), visible: !this.me.isDead }
      points[otherSlot(this.opts.mySlot)] = { ...this.toScreen(this.opponent.x, this.opponent.y), visible: !this.opponent.isDead }
      this.hud.updateIndicators(points)
    }

    if (this.room.winner !== null && !this.gameShown) {
      this.gameShown = true
      const won = this.room.winner === this.opts.mySlot
      if (won) this.me.celebrate()
      else this.opponent.view.celebrate()
      const winner = this.room.players.find((p) => p.slot === this.room.winner)
      this.hud?.gameOver(winner?.name ?? '?', won)
      this.time.delayedCall(1100, () => sfx.gameSet())
    }
  }

  private direct(dtMs: number) {
    const cam = this.cameras.main
    const pts: { x: number; y: number }[] = []
    if (!this.me.isDead) pts.push({ x: this.me.x, y: this.me.y })
    if (!this.opponent.isDead) pts.push({ x: this.opponent.x, y: this.opponent.y })
    if (pts.length === 0) pts.push({ x: STAGE.x, y: STAGE_TOP - 100 })
    const clamped = pts.map((p) => ({
      x: Phaser.Math.Clamp(p.x, 0, WORLD.width),
      y: Phaser.Math.Clamp(p.y, 0, WORLD.height),
    }))
    let minX = Math.min(...clamped.map((p) => p.x)) - FRAME_PAD.x
    let maxX = Math.max(...clamped.map((p) => p.x)) + FRAME_PAD.x
    const minY = Math.min(...clamped.map((p) => p.y)) - FRAME_PAD.top
    const maxY = Math.max(...clamped.map((p) => p.y), STAGE_TOP - 40) + FRAME_PAD.bottom
    minX = Math.min(minX, STAGE.x - 200)
    maxX = Math.max(maxX, STAGE.x + 200)
    const zoomTarget = Phaser.Math.Clamp(
      Math.min(VIEW.width / (maxX - minX), (VIEW.height - HUD_SPACE) / (maxY - minY)),
      ZOOM_MIN,
      ZOOM_MAX,
    )
    this.zoomKick *= Math.pow(0.001, dtMs / 1000)
    const kz = 1 - Math.exp(-dtMs / 260)
    const zoom = cam.zoom + (zoomTarget * (1 + this.zoomKick) - cam.zoom) * kz
    cam.setZoom(zoom)
    const cx = (minX + maxX) / 2
    const cy = (minY + maxY) / 2 + HUD_SPACE / 2 / zoom
    const kc = 1 - Math.exp(-dtMs / 170)
    const mid = cam.midPoint
    cam.centerOn(mid.x + (cx - mid.x) * kc, mid.y + (cy - mid.y) * kc)
  }

  private toScreen(x: number, y: number) {
    const cam = this.cameras.main
    const view = cam.worldView
    return { x: (x - view.x) * cam.zoom, y: (y - view.y) * cam.zoom }
  }

  private onHitLanded(info: HitInfo) {
    const color = SIDE_COLOR.me
    if (info.shielded) {
      shieldSpark(this, info.x, info.y, SIDE_COLOR.them)
      return
    }
    const strength = info.kind === 'pummel' ? 0.1 : Math.min(1, info.damage / 20)
    hitSpark(this, info.x, info.y, strength, color, Math.atan2(info.dirY, info.dirX))
    this.impact(info.damage, 0)
  }

  private impact(damage: number, knockback: number) {
    const k = Math.min(1, Math.max(damage / 20, knockback / 1500))
    this.cameras.main.shake(90 + k * 160, 0.003 + k * 0.009)
    this.zoomKick = Math.max(this.zoomKick, k * 0.07)
  }

  private shieldBreak(x: number, y: number, color: number) {
    shieldShatter(this, x, y, 50, color)
    this.cameras.main.shake(200, 0.01)
    popText(this, x, y - 80, 'Bouclier brisé !', '#ffffff')
  }

  private syncPickup(kind: PickupKind) {
    const item = this.room.fight?.[kind] ?? null
    const view = this.pickups[kind]
    if (item && item.id === view?.id) return
    if (view) view.remove(view.taken)
    this.pickups[kind] = item ? new MedkitView(this, item, kind) : null
    if (item) {
      if (kind === 'star') sfx.starSpawn()
      else sfx.medkitSpawn()
    }
  }

  private updatePickup(kind: PickupKind, now: number) {
    const item = this.pickups[kind]
    if (!item) return
    item.update(now)
    if (!item.ready || this.claiming[kind] || this.me.isDead) return
    if (kind === 'medkit' && this.me.damage <= 0) return
    if (kind === 'star' && (this.room.fight?.ultsLeft[this.opts.mySlot] ?? 0) >= STAR.maxUlts) return
    if (!Phaser.Geom.Intersects.RectangleToRectangle(item.bounds, this.me.view.rect.getBounds())) return
    this.claiming[kind] = true
    const done = (ok: boolean) => {
      this.claiming[kind] = false
      if (ok && kind === 'medkit') this.me.heal(MEDKIT.heal)
    }
    if (kind === 'medkit') this.opts.socket.timeout(2000).emit('fight:medkit', { id: item.id }, (err, res) => done(!err && res.ok))
    else this.opts.socket.timeout(2000).emit('fight:star', { id: item.id }, (err, res) => done(!err && res.ok))
  }

  private ultFanfare(element: Element, mine: boolean) {
    sfx.ultCutIn()
    this.hud?.cutIn(element, ELEMENT_INFO[element].ult, mine)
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
    const me = this.me.body.velocity
    if (!this.me.isDead && Math.hypot(me.x, me.y) > 800) speedStreak(this, this.me.x, this.me.y, me.x, me.y)
    const opp = this.opponent.snapshotVelocity
    if (!this.opponent.isDead && Math.hypot(opp.x, opp.y) > 800) {
      speedStreak(this, this.opponent.x, this.opponent.y, opp.x, opp.y)
    }
  }
}
