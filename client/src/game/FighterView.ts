import * as Phaser from 'phaser'
import { AIR_DODGE, FIGHTER_STATS, GRAB, LEDGE, STRONG, attackBox, heldPosition, hurtBox, moveSpec, type Box } from '../../../shared/fighters'
import { sfx } from '../audio/sfx'
import { quality } from './quality'
import { IS_TOUCH } from '../device'
import type { FighterAction } from '../../../shared/protocol'
import type { Element } from '../../../shared/rules'
import { drawClampedTrap, drawHeldRock, drawPaperPlane, drawRig, rigLook, type Expression, type Limb, type RigPose } from '../art/fighterRig'
import { ROCK } from '../../../shared/specials'
import { dust, ring } from './effects'

import { SIDE_COLOR, SIDE_CSS } from './colors'

export { SIDE_COLOR, SIDE_CSS }

const RES = IS_TOUCH ? 1.6 : 2.5
const PAD = 90
const BANDAGE_EVERY = 20

export interface ViewState {
  x: number
  y: number
  vx: number
  vy: number
  facing: 1 | -1
  grounded: boolean
  action: FighterAction
  actionAt: number
  damage: number
  shield: number
  charge?: number
  grip?: number
  held?: Element
  blinking: boolean
  visible: boolean
}

let viewCounter = 0

export class FighterView {
  readonly rect: Phaser.GameObjects.Rectangle
  readonly color: number
  private readonly image: Phaser.GameObjects.Image
  private readonly texture: Phaser.Textures.CanvasTexture
  private readonly bubble: Phaser.GameObjects.Graphics
  private readonly tag: Phaser.GameObjects.Text
  private readonly w: number
  private readonly h: number

  private disp: RigPose | null = null
  private look = 1
  private lookTarget = 1
  private nextBlinkAt = 0
  private blinkUntil = 0
  private walkPhase = 0
  private spin = 0
  private wasGrounded = true
  private prevVy = 0
  private landAt = -1e9
  private flipAt = -1e9
  private hurtAt = -1e9
  private hurtStrength = 0
  private shakeUntil = 0
  private shieldFlashAt = -1e9
  private bandages = 0
  private bandagePopAt = -1e9
  private celebrating = false
  private trail: { x: number; y: number }[] = []
  private last: ViewState | null = null
  private readonly baseDepth: number
  private frame = 0
  private wasHolding = false
  private downAir = false
  private downAt = -1
  private dodgeAt = -1
  private dodgeSpin = 0
  private releasedAt = -1e9

  constructor(
    private readonly scene: Phaser.Scene,
    readonly element: Element,
    name: string,
    x: number,
    y: number,
    isLocal: boolean,
  ) {
    const { width, height } = FIGHTER_STATS[element]
    this.w = width
    this.h = height
    this.color = isLocal ? SIDE_COLOR.me : SIDE_COLOR.them
    this.rect = scene.add.rectangle(x, y, width, height).setVisible(false)

    const key = `rig-${element}-${viewCounter++}`
    const cw = Math.ceil((width + PAD * 2) * RES)
    const ch = Math.ceil((height + PAD * 2) * RES)
    this.texture = scene.textures.createCanvas(key, cw, ch)!
    this.image = scene.add
      .image(x, y, key)
      .setDisplaySize(width + PAD * 2, height + PAD * 2)
      .setDepth(isLocal ? 3.1 : 3)
    this.baseDepth = this.image.depth
    this.bubble = scene.add.graphics().setDepth(4)
    this.tag = scene.add
      .text(x, y, name, {
        fontFamily: '"Patrick Hand", cursive',
        fontSize: '17px',
        color: '#ffffff',
        backgroundColor: isLocal ? SIDE_CSS.me : SIDE_CSS.them,
        padding: { x: 7, y: 1 },
      })
      .setOrigin(0.5, 1)
      .setDepth(5)
    this.nextBlinkAt = scene.time.now + Phaser.Math.Between(800, 2500)
  }

  get width() {
    return this.w
  }

  lookAt(x: number) {
    if (!this.last) return
    this.lookTarget = Phaser.Math.Clamp(((x - this.last.x) * this.last.facing) / 160, -1, 1)
  }

  hurt(strength: number, freezeMs: number) {
    const now = this.scene.time.now
    this.hurtAt = now
    this.hurtStrength = Phaser.Math.Clamp(strength, 0.2, 1)
    this.shakeUntil = now + freezeMs
  }

  shieldHit() {
    this.shieldFlashAt = this.scene.time.now
  }

  celebrate() {
    this.celebrating = true
  }

  setFront(front: boolean) {
    this.image.setDepth(front ? 3.3 : this.baseDepth)
  }

  get bubbleRadius() {
    return Math.max(this.w, this.h) * 0.8
  }

  render(s: ViewState, now: number, dtMs: number) {
    if (!this.rect.body) this.rect.setPosition(s.x, s.y)
    this.trackEvents(s, now)
    this.last = s

    const visible = s.visible
    const alpha = s.blinking
      ? 0.55 + Math.sin(now / 45) * 0.35
      : s.action === 'dodge'
        ? 0.38 + Math.sin(now / 28) * 0.08
        : 1
    let ox = 0
    let oy = 0
    if (now < this.shakeUntil) {
      const amp = 2 + this.hurtStrength * 5
      ox = Phaser.Math.FloatBetween(-amp, amp)
      oy = Phaser.Math.FloatBetween(-amp, amp) * 0.5
    }
    this.image
      .setPosition(s.x + ox, s.y + oy)
      .setFlipX(s.facing < 0)
      .setVisible(visible)
      .setAlpha(alpha)
    const lift = s.action === 'special' && (s.charge ?? 0) > 0 ? ROCK.radius * 2 * (0.55 + 0.45 * (s.charge ?? 0)) : 0
    this.tag
      .setPosition(s.x, s.y - this.h / 2 - 26 - lift)
      .setVisible(visible && s.action !== 'grabbed')
      .setAlpha(alpha)

    this.frame++
    if (visible && (quality.level > 0 || this.frame % 2 === 0 || s.action !== 'idle')) {
      const pose = this.smooth(this.targetPose(s, now, dtMs), dtMs, s)
      this.paint(pose, s, now)
    }
    this.drawBubble(s, now, visible)
  }

  destroy() {
    for (const obj of [this.rect, this.image, this.bubble, this.tag]) obj.destroy()
    this.scene.textures.remove(this.texture)
  }

  private trackEvents(s: ViewState, now: number) {
    if (s.grounded && !this.wasGrounded && this.prevVy > 250 && s.visible) {
      this.landAt = now
      dust(this.scene, s.x, s.y + this.h / 2, 4)
      sfx.land()
    }
    if (!s.grounded && this.wasGrounded && s.vy < -300 && s.visible) dust(this.scene, s.x, s.y + this.h / 2, 2)
    if (!s.grounded && !this.wasGrounded && s.vy < -350 && this.prevVy > -150 && s.action === 'idle') {
      this.flipAt = now
    }
    this.wasGrounded = s.grounded
    this.prevVy = s.vy
    if (s.action === 'dodge' && s.actionAt !== this.dodgeAt) {
      this.dodgeAt = s.actionAt
      const moving = Math.hypot(s.vx, s.vy) > 120
      this.dodgeSpin = !moving ? 0 : Math.abs(s.vx) > 80 ? (s.vx * s.facing >= 0 ? 1 : -1) : s.vy < 0 ? -1 : 1
      if (s.visible) ring(this.scene, s.x, s.y, Math.max(this.w, this.h) * 0.7, 0xffffff, 240, 3)
    }
    if (s.action === 'attackDown' && s.actionAt !== this.downAt) {
      this.downAt = s.actionAt
      this.downAir = !s.grounded
    }
    if (this.wasHolding && !s.held) this.releasedAt = now
    this.wasHolding = !!s.held

    const count = Math.min(rigLook(this.element).bandages.length, Math.floor(s.damage / BANDAGE_EVERY))
    if (count > this.bandages) this.bandagePopAt = now
    this.bandages = count

    if (now >= this.nextBlinkAt) {
      this.blinkUntil = now + 110
      this.nextBlinkAt = now + (Math.random() < 0.2 ? 220 : Phaser.Math.Between(1800, 4200))
    }
  }

  private targetPose(s: ViewState, now: number, dtMs: number): RigPose {
    const { w, h } = this
    const t = now - s.actionAt
    const tired = Math.min(s.damage, 150) / 150
    const breath = Math.sin(now / (430 - tired * 220))
    const footY = h / 2 - 3
    const p: RigPose = {
      bx: 0,
      by: -h * 0.1 + breath * (1 + tired * 1.5),
      rot: 0,
      sx: 1 - breath * 0.02,
      sy: 1 + breath * (0.025 + tired * 0.02),
      hands: [
        { x: -w * 0.62, y: h * 0.06 + breath * 1.5 },
        { x: w * 0.56, y: -h * 0.02 - breath * 1.5 },
      ],
      feet: [
        { x: -w * 0.27, y: footY },
        { x: w * 0.3, y: footY },
      ],
      expression: 'normal',
      look: this.look,
      bandages: this.bandages,
      bandagePop: Phaser.Math.Easing.Back.Out(Phaser.Math.Clamp((now - this.bandagePopAt) / 380, 0, 1)),
      smear: null,
      stars: false,
      flash: 0,
      sweat: s.damage >= 100,
    }
    let expression: Expression = 'normal'
    const speed = Math.abs(s.vx)

    switch (s.action) {
      case 'attack':
        expression = 'effort'
        this.kickPose(p, s, t)
        break
      case 'attackUp':
        expression = 'effort'
        this.upPose(p, t)
        break
      case 'attackDown':
        expression = 'effort'
        if (this.downAir) this.stompPose(p, t)
        else this.sweepPose(p, t)
        break
      case 'hitstun': {
        expression = 'hurt'
        const v = Math.hypot(s.vx, s.vy)
        if (v > 650) this.spin += (v / 220) * (dtMs / 1000) * -Math.sign(s.vx * s.facing || 1)
        else this.spin *= Math.pow(0.02, dtMs / 1000)
        p.rot = this.spin - 0.25 * Math.sign(s.vx * s.facing || -1)
        const f = now / 55
        p.hands = [
          { x: -w * 0.72 + Math.sin(f) * 4, y: -h * 0.38 },
          { x: w * 0.66, y: -h * 0.44 + Math.cos(f * 1.1) * 4 },
        ]
        p.feet = [
          { x: -w * 0.34, y: h * 0.4 + Math.cos(f) * 3, rot: 0.4 },
          { x: w * 0.36, y: h * 0.34 + Math.sin(f) * 3, rot: -0.4 },
        ]
        break
      }
      case 'shield':
        expression = 'effort'
        p.by = -h * 0.04
        p.sx = 1.05
        p.sy = 0.92
        p.hands = [
          { x: w * 0.36, y: -h * 0.1 },
          { x: w * 0.5, y: h * 0.06 },
        ]
        p.feet = [
          { x: -w * 0.38, y: footY },
          { x: w * 0.38, y: footY },
        ]
        p.look = 1
        break
      case 'dizzy':
        expression = 'dizzy'
        p.stars = true
        p.rot = Math.sin(now / 230) * 0.2
        p.bx = Math.sin(now / 230) * 3
        p.hands = [
          { x: -w * 0.55, y: h * 0.26 },
          { x: w * 0.5, y: h * 0.3 },
        ]
        break
      case 'grab': {
        expression = 'effort'
        const reachEnd = GRAB.startupMs + GRAB.activeMs
        const out = t < reachEnd ? Phaser.Math.Easing.Cubic.Out(t / reachEnd) : 1 - Phaser.Math.Clamp((t - reachEnd) / GRAB.whiffLagMs, 0, 1)
        const x = w * 0.45 + (w * 0.15 + GRAB.range * 0.9) * out
        p.hands = [
          { x: x - 4, y: -h * 0.12 },
          { x, y: h * 0.08 },
        ]
        p.rot = 0.14 * out
        p.bx = 4 * out
        break
      }
      case 'hold':
      case 'pummel': {
        expression = 'effort'
        p.rot = -0.08
        p.feet = [
          { x: -w * 0.36, y: footY },
          { x: w * 0.34, y: footY },
        ]
        if (s.action === 'pummel') {
          const k = Math.sin(Phaser.Math.Clamp(t / 180, 0, 1) * Math.PI)
          p.bx = w * 0.16 * k
          p.rot = 0.3 * k
        }
        this.gripHands(p, s)
        break
      }
      case 'throw':
        if (s.held) {
          expression = 'effort'
          const grip = s.grip ?? 0
          p.rot = Phaser.Math.Clamp(grip * 0.35, -0.6, 0.4)
          p.by -= Math.max(0, -Math.sin(grip)) * h * 0.06
          p.feet = [
            { x: -w * 0.4, y: footY },
            { x: w * 0.36, y: footY },
          ]
          this.gripHands(p, s)
          break
        }
        {
          expression = 'effort'
          const u = Phaser.Math.Easing.Cubic.Out(Phaser.Math.Clamp((now - this.releasedAt) / 220, 0, 1))
          const a = -u * Math.PI * 0.9
          p.hands = [
            { x: Math.cos(a) * w * 0.7 - 4, y: Math.sin(a) * h * 0.7 - h * 0.05 },
            { x: Math.cos(a) * w * 0.75, y: Math.sin(a) * h * 0.75 },
          ]
          p.rot = -0.3 * Math.sin(u * Math.PI)
        }
        break
      case 'grabbed': {
        expression = 'scared'
        p.bx = Math.sin(now / 28) * 2
        p.rot = Math.sin(now / 90) * 0.1
        p.hands = [
          { x: -w * 0.5 + Math.sin(now / 60) * 4, y: -h * 0.42 },
          { x: w * 0.3, y: -h * 0.48 + Math.cos(now / 55) * 4 },
        ]
        p.feet = [
          { x: -w * 0.3, y: footY - Math.abs(Math.sin(now / 80)) * h * 0.16 },
          { x: w * 0.28, y: footY - Math.abs(Math.cos(now / 80)) * h * 0.16 },
        ]
        break
      }
      case 'ult':
        expression = 'effort'
        this.ultPose(p, s, now)
        break
      case 'special':
        expression = 'effort'
        this.specialPose(p, s, now)
        break
      case 'plane':
        expression = 'effort'
        break
      case 'crouch':
        expression = this.crouchPose(p, now)
        break
      case 'ledge': {
        expression = 'effort'
        const sway = Math.sin(now / 260)
        p.by = h * 0.02
        p.rot = 0.06 + sway * 0.03
        p.sy = 1.06
        p.sx = 0.95
        p.hands = [
          { x: w / 2 + 4, y: -h / 2 + LEDGE.hangOffset - 6 },
          { x: w / 2 + 16, y: -h / 2 + LEDGE.hangOffset - 4 },
        ]
        p.feet = [
          { x: -w * 0.12 + sway * 4, y: h * 0.5, rot: 0.2 },
          { x: w * 0.1 - sway * 4, y: h * 0.47, rot: -0.1 },
        ]
        break
      }
      case 'climb': {
        expression = 'effort'
        const u = Phaser.Math.Clamp(t / LEDGE.climbMs, 0, 1)
        p.rot = 0.2 - 0.25 * u
        p.sy = 0.92 + 0.08 * u
        p.hands = [
          { x: w * 0.42 - u * w * 0.5, y: h * 0.18 - u * h * 0.2 },
          { x: w * 0.55 - u * w * 0.3, y: h * 0.12 - u * h * 0.2 },
        ]
        p.feet = [
          { x: -w * 0.2, y: h * 0.42 - u * 0.1 * h },
          { x: w * 0.28 * u, y: h * 0.18 + u * (h * 0.3 - 3) },
        ]
        break
      }
      case 'charge': {
        expression = 'effort'
        const k = Phaser.Math.Clamp(t / (STRONG.holdMs + STRONG.maxChargeMs), 0, 1)
        const tremble = Math.sin(now / 24) * (0.6 + 2.4 * k)
        p.bx = -w * 0.06 * k + tremble
        p.rot = -0.1 - 0.16 * k
        p.sy = 0.96 - 0.06 * k
        p.sx = 1.03 + 0.05 * k
        p.hands = [
          { x: -w * 0.74, y: h * 0.02 },
          { x: -w * 0.1 - w * 0.25 * k, y: -h * 0.18 },
        ]
        p.feet = [
          { x: -w * 0.42, y: footY },
          { x: w * 0.38, y: footY },
        ]
        p.flash = k * 0.35 * (0.5 + 0.5 * Math.sin(now / 55))
        break
      }
      case 'strong':
        expression = 'effort'
        this.strongPose(p, t)
        break
      case 'strongUp':
        expression = 'effort'
        this.strongUpPose(p, t)
        break
      case 'strongDown':
        expression = 'effort'
        this.strongDownPose(p, t)
        break
      case 'dodge':
        expression = this.dodgePose(p, t)
        break
      case 'trapped': {
        expression = 'scared'
        p.bx = Math.sin(now / 30) * 2.5
        p.sy *= 0.94
        p.rot = Math.sin(now / 70) * 0.06
        p.hands = [
          { x: -w * 0.72, y: -h * 0.34 + Math.sin(now / 50) * 4 },
          { x: w * 0.68, y: -h * 0.4 + Math.cos(now / 50) * 4 },
        ]
        p.feet = [
          { x: -w * 0.1, y: footY },
          { x: w * 0.12, y: footY },
        ]
        break
      }
      default:
        if (this.celebrating) {
          expression = 'happy'
          const hop = Math.abs(Math.sin(now / 170))
          p.by -= hop * h * 0.3
          p.hands = [
            { x: -w * 0.55, y: -h * 0.62 - hop * 4 },
            { x: w * 0.55, y: -h * 0.66 - hop * 4 },
          ]
          p.feet[0].y -= hop * h * 0.3
          p.feet[1].y -= hop * h * 0.3
        } else if (!s.grounded) this.airPose(p, s)
        else if (speed > 30) this.runPose(p, s, dtMs)
        else if (s.damage < 100 && (now % 7000) > 5600) {
          p.look = -0.9
          p.rot = -0.04
        }
    }

    if (s.grounded && now - this.landAt < 160) {
      const k = 1 - (now - this.landAt) / 160
      p.sy *= 1 - 0.22 * k
      p.sx *= 1 + 0.18 * k
      p.by += h * 0.08 * k
    }

    const hurtFor = now - this.hurtAt
    if (hurtFor < 380) expression = 'hurt'
    if (hurtFor < 110) {
      p.flash = 1 - hurtFor / 110
      p.sx *= 1 + 0.22 * this.hurtStrength * (1 - hurtFor / 110)
      p.sy *= 1 - 0.18 * this.hurtStrength * (1 - hurtFor / 110)
    }
    if (expression === 'normal' && now < this.blinkUntil) expression = 'blink'
    p.expression = expression
    return p
  }

  private kickPose(p: RigPose, s: ViewState, t: number) {
    const { w, h } = this
    const { durationMs, range } = FIGHTER_STATS[this.element].attack
    const u = t / durationMs
    const chamber: Limb = { x: w * 0.06, y: h * 0.16, rot: -0.3 }
    const reach: Limb = { x: w / 2 + range * 0.72, y: -h * 0.02, rot: -0.15 }
    p.hands = [
      { x: -w * 0.74, y: -h * 0.18 },
      { x: w * 0.2, y: -h * 0.3 },
    ]
    if (!s.grounded) p.feet[0] = { x: -w * 0.3, y: h * 0.32, rot: 0.3 }
    if (u < 0.22) {
      const k = u / 0.22
      p.feet[1] = { x: w * 0.3 + (chamber.x - w * 0.3) * k, y: h / 2 - 3 + (chamber.y - h / 2 + 3) * k, rot: chamber.rot }
      p.rot = -0.1 * k
    } else {
      const k = Phaser.Math.Easing.Cubic.Out(Phaser.Math.Clamp((u - 0.22) / 0.22, 0, 1))
      p.feet[1] = {
        x: chamber.x + (reach.x - chamber.x) * k,
        y: chamber.y + (reach.y - chamber.y) * k,
        rot: reach.rot,
      }
      p.rot = -0.24
      p.bx = w * 0.08 * k
      p.sx = 1.06
      p.smear = { from: chamber, to: p.feet[1], alpha: 0.9 * (1 - Phaser.Math.Clamp((u - 0.4) / 0.6, 0, 1)) }
    }
  }

  private strongPose(p: RigPose, t: number) {
    const { w, h } = this
    const range = FIGHTER_STATS[this.element].attack.range * STRONG.rangeFactor
    const footY = h / 2 - 3
    if (t < STRONG.startupMs) {
      const k = t / STRONG.startupMs
      p.rot = -0.26 * k
      p.bx = -w * 0.08 * k
      p.hands = [
        { x: -w * 0.7, y: 0 },
        { x: -w * 0.42 * k, y: -h * 0.2 },
      ]
      p.feet = [
        { x: -w * 0.44, y: footY },
        { x: w * 0.36, y: footY },
      ]
      return
    }
    const u = Phaser.Math.Clamp((t - STRONG.startupMs) / STRONG.activeMs, 0, 1)
    const k = Phaser.Math.Easing.Cubic.Out(Math.min(1, u / 0.45))
    const from: Limb = { x: -w * 0.42, y: -h * 0.2 }
    const to: Limb = { x: w / 2 + range * 0.82, y: -h * 0.06 }
    p.hands = [
      { x: -w * 0.8, y: h * 0.06 },
      { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k },
    ]
    p.feet = [
      { x: -w * 0.5, y: footY, rot: 0.25 },
      { x: w * 0.44, y: footY },
    ]
    p.rot = 0.22
    p.bx = w * 0.14 * k
    p.sx = 1.12
    p.sy = 0.92
    p.smear = { from, to: p.hands[1], alpha: 0.95 * (1 - Phaser.Math.Clamp((u - 0.5) / 0.5, 0, 1)) }
  }

  private strongUpPose(p: RigPose, t: number) {
    const { w, h } = this
    const range = FIGHTER_STATS[this.element].attack.range * STRONG.rangeFactor
    const footY = h / 2 - 3
    p.feet = [
      { x: -w * 0.3, y: footY },
      { x: w * 0.3, y: footY },
    ]
    if (t < STRONG.startupMs) {
      const k = t / STRONG.startupMs
      p.sy = 1 - 0.16 * k
      p.sx = 1 + 0.1 * k
      p.by += h * 0.08 * k
      p.hands = [
        { x: -w * 0.5, y: h * 0.2 },
        { x: w * 0.4, y: h * 0.22 },
      ]
      return
    }
    const u = Phaser.Math.Clamp((t - STRONG.startupMs) / STRONG.activeMs, 0, 1)
    const k = Phaser.Math.Easing.Cubic.Out(Math.min(1, u / 0.45))
    const from: Limb = { x: w * 0.3, y: h * 0.1 }
    const to: Limb = { x: w * 0.12, y: -h / 2 - range * 0.75 }
    p.hands = [
      { x: -w * 0.12, y: -h / 2 - range * 0.55 * k },
      { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k },
    ]
    p.sy = 1.18
    p.sx = 0.88
    p.by -= h * 0.1 * k
    p.feet = [
      { x: -w * 0.18, y: footY - h * 0.06 * k, rot: 0.3 },
      { x: w * 0.18, y: footY - h * 0.06 * k, rot: -0.3 },
    ]
    p.smear = { from, to: p.hands[1], alpha: 0.95 * (1 - Phaser.Math.Clamp((u - 0.5) / 0.5, 0, 1)) }
  }

  private strongDownPose(p: RigPose, t: number) {
    const { w, h } = this
    const range = FIGHTER_STATS[this.element].attack.range * STRONG.rangeFactor
    const footY = h / 2 - 4
    p.hands = [
      { x: -w * 0.3, y: h * 0.3 },
      { x: w * 0.3, y: h * 0.3 },
    ]
    if (t < STRONG.startupMs) {
      const k = t / STRONG.startupMs
      p.sy = 1 - 0.18 * k
      p.by += h * 0.06 * k
      p.feet = [
        { x: -w * 0.2, y: footY },
        { x: w * 0.2, y: footY },
      ]
      return
    }
    const u = Phaser.Math.Clamp((t - STRONG.startupMs) / STRONG.activeMs, 0, 1)
    const k = Phaser.Math.Easing.Cubic.Out(Math.min(1, u / 0.45))
    const reach = w / 2 + range * 0.75
    p.sy = 0.8
    p.sx = 1.16
    p.by = h * 0.02
    p.feet = [
      { x: -w * 0.15 - (reach - w * 0.15) * k, y: footY, rot: 0.3 },
      { x: w * 0.15 + (reach - w * 0.15) * k, y: footY, rot: -0.3 },
    ]
    const fade = 0.9 * (1 - Phaser.Math.Clamp((u - 0.5) / 0.5, 0, 1))
    p.smear = { from: { x: w * 0.15, y: footY }, to: p.feet[1], alpha: fade }
  }

  private gripHands(p: RigPose, s: ViewState) {
    if (!s.held) return
    const held = FIGHTER_STATS[s.held]
    const c = heldPosition(this.element, s.held, 0, 0, 1, s.grip ?? 0)
    const a = s.grip ?? 0
    const near = -held.width * 0.38
    const spread = held.height * 0.3
    const rot = (x: number, y: number): Limb => ({
      x: c.x + x * Math.cos(a) - y * Math.sin(a),
      y: c.y + x * Math.sin(a) + y * Math.cos(a),
    })
    p.hands = [rot(near + 4, -spread), rot(near, spread)]
  }

  private upPose(p: RigPose, t: number) {
    const { w, h } = this
    const { durationMs } = moveSpec(this.element, 'up')
    const u = t / durationMs
    const from: Limb = { x: w * 0.4, y: h * 0.05 }
    const to: Limb = { x: w * 0.18, y: -h * 0.5 - FIGHTER_STATS[this.element].attack.range * 0.6 }
    if (u < 0.22) {
      const k = u / 0.22
      p.hands[1] = { x: from.x, y: from.y + h * 0.12 * k }
      p.sy = 1 - 0.1 * k
      p.by += h * 0.05 * k
    } else {
      const k = Phaser.Math.Easing.Cubic.Out(Phaser.Math.Clamp((u - 0.22) / 0.22, 0, 1))
      p.hands[1] = { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k }
      p.sy = 1.12
      p.sx = 0.92
      p.rot = -0.12
      p.by -= h * 0.06 * k
      p.smear = { from, to: p.hands[1], alpha: 0.85 * (1 - Phaser.Math.Clamp((u - 0.4) / 0.6, 0, 1)) }
    }
    p.hands[0] = { x: -w * 0.5, y: h * 0.12 }
  }

  private sweepPose(p: RigPose, t: number) {
    const { w, h } = this
    const { durationMs } = moveSpec(this.element, 'down')
    const range = FIGHTER_STATS[this.element].attack.range
    const u = t / durationMs
    const footY = h / 2 - 4
    p.by = -h * 0.02
    p.sy = 0.86
    p.sx = 1.08
    p.hands = [
      { x: -w * 0.5, y: h * 0.3 },
      { x: w * 0.1, y: h * 0.32 },
    ]
    const k = Phaser.Math.Easing.Cubic.Out(Phaser.Math.Clamp((u - 0.15) / 0.3, 0, 1))
    const from: Limb = { x: -w * 0.5 - range * 0.4, y: footY, rot: 0.2 }
    const to: Limb = { x: w * 0.5 + range * 0.5, y: footY, rot: -0.1 }
    p.feet[1] = { x: from.x + (to.x - from.x) * k, y: footY, rot: -0.2 }
    p.feet[0] = { x: -w * 0.1, y: footY }
    p.rot = 0.06
    if (u > 0.15) p.smear = { from, to: p.feet[1], alpha: 0.8 * (1 - Phaser.Math.Clamp((u - 0.45) / 0.55, 0, 1)) }
  }

  private stompPose(p: RigPose, t: number) {
    const { w, h } = this
    const { durationMs } = moveSpec(this.element, 'downAir')
    const range = FIGHTER_STATS[this.element].attack.range
    const u = t / durationMs
    const k = Phaser.Math.Easing.Cubic.Out(Phaser.Math.Clamp((u - 0.2) / 0.25, 0, 1))
    const from: Limb = { x: 0, y: h * 0.2 }
    const reach = h / 2 + range * 0.5
    p.feet = [
      { x: -w * 0.14, y: from.y + (reach - from.y) * k, rot: 0.5 },
      { x: w * 0.14, y: from.y + (reach - from.y) * k, rot: 0.3 },
    ]
    p.hands = [
      { x: -w * 0.7, y: -h * 0.42 },
      { x: w * 0.66, y: -h * 0.46 },
    ]
    p.sy = 1.08
    if (u > 0.2) p.smear = { from, to: p.feet[1], alpha: 0.85 * (1 - Phaser.Math.Clamp((u - 0.45) / 0.55, 0, 1)) }
  }

  private specialPose(p: RigPose, s: ViewState, now: number) {
    const { w, h } = this
    const charge = s.charge ?? 0
    if (this.element === 'pierre') {
      if (charge > 0) {
        const shake = charge >= 1 ? Math.sin(now / 25) * 1.5 : 0
        p.by += h * 0.05 * charge
        p.sx *= 1 + 0.06 * charge
        p.sy *= 1 - 0.05 * charge
        p.bx += shake
        p.hands = [
          { x: -w * 0.26, y: -h * 0.72 },
          { x: w * 0.26, y: -h * 0.74 },
        ]
      } else {
        p.rot = 0.14
        p.hands = [
          { x: -w * 0.5, y: h * 0.05 },
          { x: w * 0.82, y: -h * 0.18 },
        ]
      }
    } else if (this.element === 'ciseaux') {
      p.rot = 0.28
      p.by += h * 0.1
      p.sy *= 0.9
      p.hands = [
        { x: -w * 0.4, y: h * 0.1 },
        { x: w * 0.72, y: h * 0.42 },
      ]
    }
  }

  private ultPose(p: RigPose, s: ViewState, now: number) {
    const { w, h } = this
    if (this.element === 'pierre') {
      if (!s.grounded) {
        p.rot = now / 45
        p.sx = p.sy = 0.92
        p.hands = [
          { x: -w * 0.32, y: -h * 0.1 },
          { x: w * 0.32, y: -h * 0.12 },
        ]
        p.feet = [
          { x: -w * 0.2, y: h * 0.3 },
          { x: w * 0.2, y: h * 0.3 },
        ]
      } else {
        p.sx = 1.28
        p.sy = 0.74
        p.by = h * 0.04
        p.hands = [
          { x: -w * 0.8, y: h * 0.25 },
          { x: w * 0.8, y: h * 0.25 },
        ]
        p.feet = [
          { x: -w * 0.42, y: h / 2 - 3 },
          { x: w * 0.42, y: h / 2 - 3 },
        ]
      }
    } else if (this.element === 'feuille') {
      p.rot = -0.12
      p.hands = [
        { x: w * 0.72, y: -h * 0.12 },
        { x: w * 0.8, y: h * 0.06 },
      ]
    } else {
      p.sx = 1.3
      p.sy = 0.82
      p.rot = 0.16
      p.hands = [
        { x: w * 0.6, y: -h * 0.14 },
        { x: w * 0.68, y: h * 0.02 },
      ]
      p.feet = [
        { x: -w * 0.62, y: h * 0.26, rot: 0.6 },
        { x: -w * 0.42, y: h * 0.36, rot: 0.5 },
      ]
    }
  }

  private dodgePose(p: RigPose, t: number): Expression {
    const { w, h } = this
    const u = Phaser.Math.Clamp(t / AIR_DODGE.durationMs, 0, 1)
    const tuck = Math.sin(Math.PI * Math.min(1, u * 1.25))
    p.by = -h * 0.06
    p.hands = [
      { x: Phaser.Math.Linear(-w * 0.62, -w * 0.3, tuck), y: Phaser.Math.Linear(h * 0.06, h * 0.12, tuck) },
      { x: Phaser.Math.Linear(w * 0.56, w * 0.3, tuck), y: Phaser.Math.Linear(-h * 0.02, h * 0.1, tuck) },
    ]
    p.feet = [
      { x: Phaser.Math.Linear(-w * 0.27, -w * 0.16, tuck), y: Phaser.Math.Linear(h / 2 - 3, h * 0.24, tuck), rot: 0.3 * tuck },
      { x: Phaser.Math.Linear(w * 0.3, w * 0.18, tuck), y: Phaser.Math.Linear(h / 2 - 3, h * 0.22, tuck), rot: -0.3 * tuck },
    ]
    if (this.dodgeSpin === 0) {
      const pulse = Math.sin(u * Math.PI * 3)
      p.sx = 1 - 0.12 * tuck + pulse * 0.04
      p.sy = 1 - 0.1 * tuck - pulse * 0.04
      p.rot = Math.sin(u * Math.PI * 2) * 0.12
    } else {
      p.sx = 1 - 0.14 * tuck
      p.sy = 1 - 0.14 * tuck
      p.rot = this.dodgeSpin * Phaser.Math.Easing.Cubic.Out(u) * Math.PI * 2
    }
    return 'normal'
  }

  private crouchPose(p: RigPose, now: number): Expression {
    const { w, h } = this
    const footY = h / 2 - 3
    if (this.element === 'pierre') {
      const rumble = Math.sin(now / 40) * 0.7
      p.sx = 1.2
      p.sy = 0.7
      p.bx = rumble
      p.by = h * 0.07
      p.rot = 0
      p.hands = [
        { x: -w * 0.72, y: h * 0.4, rot: 0.4 },
        { x: w * 0.68, y: h * 0.4, rot: -0.4 },
      ]
      p.feet = [
        { x: -w * 0.44, y: footY, rot: 0.15 },
        { x: w * 0.44, y: footY, rot: -0.15 },
      ]
      p.look = 0.4
      return 'effort'
    }
    if (this.element === 'feuille') {
      const sway = Math.sin(now / 260)
      p.sx = 1.06
      p.sy = 0.66 + sway * 0.015
      p.bx = sway * 2
      p.by = h * 0.09
      p.rot = 0.26 + sway * 0.05
      p.hands = [
        { x: -w * 0.08, y: -h * 0.26 + sway * 2, rot: 0.6 },
        { x: w * 0.26, y: -h * 0.32 - sway * 2, rot: -0.5 },
      ]
      p.feet = [
        { x: -w * 0.2, y: footY, rot: 0.25 },
        { x: w * 0.14, y: footY, rot: -0.25 },
      ]
      p.look = 0.6
      return 'scared'
    }
    const tense = Math.sin(now / 120) * 0.02
    p.sx = 0.96
    p.sy = 0.74 + tense
    p.by = h * 0.05
    p.rot = 0.3
    p.hands = [
      { x: -w * 0.74, y: -h * 0.06, rot: -0.3 },
      { x: w * 0.64, y: h * 0.42, rot: -0.5 },
    ]
    p.feet = [
      { x: -w * 0.52, y: footY, rot: 0.35 },
      { x: w * 0.34, y: footY, rot: -0.1 },
    ]
    p.look = 1
    return 'normal'
  }

  private airPose(p: RigPose, s: ViewState) {
    const { w, h } = this
    if (s.vy < -100) {
      const k = Math.min(0.12, -s.vy / 6000)
      p.sy = 1 + k
      p.sx = 1 - k * 0.7
      p.hands = [
        { x: -w * 0.62, y: -h * 0.3 },
        { x: w * 0.54, y: -h * 0.38 },
      ]
      p.feet = [
        { x: -w * 0.2, y: h * 0.34, rot: 0.3 },
        { x: w * 0.22, y: h * 0.24, rot: -0.2 },
      ]
    } else {
      p.hands = [
        { x: -w * 0.72, y: -h * 0.14 },
        { x: w * 0.7, y: -h * 0.2 },
      ]
      p.feet = [
        { x: -w * 0.24, y: h * 0.48, rot: 0.15 },
        { x: w * 0.2, y: h * 0.52, rot: -0.1 },
      ]
    }
    p.rot = Phaser.Math.Clamp((s.vx * s.facing) / 3000, -0.1, 0.1)
  }

  private runPose(p: RigPose, s: ViewState, dtMs: number) {
    const { w, h } = this
    const k = Math.min(1, Math.abs(s.vx) / FIGHTER_STATS[this.element].runSpeed)
    const before = Math.floor(this.walkPhase / Math.PI)
    this.walkPhase += ((Math.abs(s.vx) * dtMs) / 1000 / (w * 1.5)) * Math.PI * 2
    if (Math.floor(this.walkPhase / Math.PI) !== before && k > 0.7) {
      dust(this.scene, s.x - s.facing * w * 0.2, s.y + h / 2, 1, 0.6)
    }
    const footY = h / 2 - 3
    const forward = Math.sign(s.vx * s.facing) || 1
    p.feet = [0, 1].map((i) => {
      const ph = this.walkPhase + i * Math.PI
      return {
        x: -Math.cos(ph) * w * 0.36 * k * forward + (i ? w * 0.05 : -w * 0.05),
        y: footY - Math.max(0, Math.sin(ph)) * h * 0.2 * k,
        rot: -Math.sin(ph) * 0.35 * k,
      }
    }) as [Limb, Limb]
    p.hands = [0, 1].map((i) => {
      const ph = this.walkPhase + i * Math.PI
      return { x: (i ? w * 0.5 : -w * 0.58) + Math.cos(ph) * w * 0.3 * k * forward, y: h * 0.02 - Math.abs(Math.sin(ph)) * 3 }
    }) as [Limb, Limb]
    p.by = -h * 0.1 - Math.abs(Math.sin(this.walkPhase)) * h * 0.07 * k
    p.rot = 0.15 * k * forward
  }

  private smooth(target: RigPose, dtMs: number, s: ViewState): RigPose {
    const prev = this.disp
    if (!prev) {
      this.disp = target
      return target
    }
    const fast =
      s.action.startsWith('attack') || s.action === 'hitstun' || s.action === 'pummel' || s.action === 'throw' || s.action === 'dodge'
    const k = 1 - Math.exp(-dtMs / (fast ? 14 : 38))
    const lerp = (a: number, b: number) => a + (b - a) * k
    const limb = (a: Limb, b: Limb): Limb => ({ x: lerp(a.x, b.x), y: lerp(a.y, b.y), rot: lerp(a.rot ?? 0, b.rot ?? 0) })
    const rotDiff = Phaser.Math.Angle.Wrap(target.rot - prev.rot)
    const out: RigPose = {
      ...target,
      bx: lerp(prev.bx, target.bx),
      by: lerp(prev.by, target.by),
      rot: Phaser.Math.Angle.Wrap(prev.rot + rotDiff * (Math.abs(rotDiff) > 1.2 ? 1 : k)),
      sx: lerp(prev.sx, target.sx),
      sy: lerp(prev.sy, target.sy),
      hands: [limb(prev.hands[0], target.hands[0]), limb(prev.hands[1], target.hands[1])],
      feet: [limb(prev.feet[0], target.feet[0]), limb(prev.feet[1], target.feet[1])],
    }
    if (s.action.startsWith('attack')) {
      out.feet = target.feet
      out.hands = target.hands
    }
    if (s.held) out.hands = target.hands
    this.look += (this.lookTarget - this.look) * (1 - Math.exp(-dtMs / 120))
    this.disp = out
    return out
  }

  private paint(pose: RigPose, s: ViewState, now: number) {
    const ctx = this.texture.context
    const { w, h } = this
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, this.texture.width, this.texture.height)
    ctx.setTransform(RES, 0, 0, RES, (PAD + w / 2) * RES, (PAD + h / 2) * RES)

    if (s.grounded && s.action !== 'grabbed') {
      ctx.fillStyle = 'rgba(43,43,43,0.16)'
      ctx.beginPath()
      ctx.ellipse(0, h / 2 + 2, w * 0.55, 5, 0, 0, Math.PI * 2)
      ctx.fill()
    }

    const flip = now - this.flipAt
    if (flip < 340) pose = { ...pose, rot: pose.rot + Phaser.Math.Easing.Cubic.Out(flip / 340) * Math.PI * 2 }

    this.trail.unshift({ x: s.x, y: s.y })
    if (this.trail.length > 5) this.trail.length = 5
    const speed = Math.hypot(s.vx, s.vy)
    const striking = s.action.startsWith('attack') && now - s.actionAt < FIGHTER_STATS[this.element].attack.durationMs * 0.6
    const ghosts = quality.level === 2 ? 6 : quality.level === 1 ? 3 : 0
    if (ghosts > 0 && s.action !== 'plane' && (speed > 620 || striking)) {
      const old = this.trail[this.trail.length - 1]
      let dx = (old.x - s.x) * s.facing
      let dy = old.y - s.y
      if (striking && Math.hypot(dx, dy) < 18) dx = -18
      const len = Math.hypot(dx, dy)
      if (len > PAD - 25) {
        dx *= (PAD - 25) / len
        dy *= (PAD - 25) / len
      }
      const ghost = { ...pose, flash: 0, smear: null, stars: false }
      const steps = ghosts
      for (let i = steps; i >= 1; i--) {
        ctx.save()
        ctx.globalAlpha = 0.22 * (1 - i / (steps + 1))
        ctx.translate((dx * i) / steps, (dy * i) / steps)
        drawRig(ctx, this.element, ghost, now)
        ctx.restore()
      }
    }
    if (s.action === 'plane') {
      const angle = Phaser.Math.Clamp(Math.atan2(s.vy, Math.max(80, Math.abs(s.vx))), -0.55, 0.65)
      drawPaperPlane(ctx, w, h, angle, now, pose.expression === 'hurt')
      this.texture.refresh()
      return
    }
    drawRig(ctx, this.element, pose, now)
    const charge = s.charge ?? 0
    if (s.action === 'special' && this.element === 'pierre' && charge > 0) {
      const r = ROCK.radius * (0.55 + 0.45 * charge)
      const hx = (pose.hands[0].x + pose.hands[1].x) / 2
      const hy = Math.min(pose.hands[0].y, pose.hands[1].y)
      drawHeldRock(ctx, hx + (charge >= 1 ? Math.sin(now / 25) * 1.5 : 0), hy - r * 0.7, r)
    }
    if (s.action === 'trapped') drawClampedTrap(ctx, h / 2 - 4, w, now)
    this.texture.refresh()
  }

  private drawBubble(s: ViewState, now: number, visible: boolean) {
    const g = this.bubble
    g.clear()
    const flashFor = now - this.shieldFlashAt
    if (!visible || (s.action !== 'shield' && flashFor > 120)) return
    const r = this.bubbleRadius * (0.32 + 0.68 * s.shield) * (1 + Math.sin(now / 80) * 0.015)
    const cx = s.x
    const cy = s.y - this.h * 0.04
    const flash = flashFor < 120 ? 1 - flashFor / 120 : 0
    g.fillStyle(this.color, 0.26 + flash * 0.3)
    g.fillCircle(cx, cy, r)
    g.fillStyle(0xffffff, 0.12 + flash * 0.5)
    g.fillCircle(cx, cy, r * 0.82)
    g.lineStyle(3, this.color, 0.95)
    g.strokeCircle(cx, cy, r)
    g.lineStyle(2, 0xffffff, 0.7)
    g.beginPath()
    g.arc(cx, cy, r * 0.82, Math.PI * 1.08, Math.PI * 1.42)
    g.strokePath()
    g.fillStyle(0xffffff, 0.75)
    g.fillEllipse(cx - r * 0.38, cy - r * 0.42, r * 0.34, r * 0.16)
  }
}

const toRect = (b: Box) => new Phaser.Geom.Rectangle(b.x, b.y, b.width, b.height)

export const attackHitbox = (element: Element, x: number, y: number, facing: 1 | -1) =>
  toRect(attackBox(element, x, y, facing))

export const hurtbox = (element: Element, x: number, y: number) => toRect(hurtBox(element, x, y))
