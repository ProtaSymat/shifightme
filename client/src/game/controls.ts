import * as Phaser from 'phaser'
import { touchInput } from './touchInput'

export interface FrameInput {
  left: boolean
  right: boolean
  up: boolean
  down: boolean
  jumpPressed: boolean
  downPressed: boolean
  upTap: boolean
  downTap: boolean
  leftPressed: boolean
  rightPressed: boolean
  attackPressed: boolean
  attack: boolean
  ultPressed: boolean
  shield: boolean
  grabPressed: boolean
  specialPressed: boolean
  special: boolean
  anyPressed: boolean
}

const K = Phaser.Input.Keyboard.KeyCodes

const BINDINGS = {
  left: [K.LEFT, K.Q, K.A],
  right: [K.RIGHT, K.D],
  up: [K.UP, K.Z, K.W],
  jump: [K.SPACE],
  down: [K.DOWN, K.S],
  attack: [K.J],
  ult: [K.K],
  shield: [K.L, K.SHIFT],
  grab: [K.U],
  special: [K.I],
}

type Action = keyof typeof BINDINGS

const DIRECTION_BUFFER_MS = 55

const STICK_X = 0.32
const STICK_Y = 0.55
const STICK_DROP = 0.88

interface StickDirs {
  left: boolean
  right: boolean
  up: boolean
  down: boolean
}

export class Controls {
  private readonly keys: Record<Action, Phaser.Input.Keyboard.Key[]>
  private readonly pressed = new Set<number>()
  private pendingUpAt: number | null = null
  private pendingDownAt: number | null = null
  private stickWas: StickDirs = { left: false, right: false, up: false, down: false }
  private stickDeepWas = false

  constructor(scene: Phaser.Scene) {
    const kb = scene.input.keyboard!
    const keys = {} as Record<Action, Phaser.Input.Keyboard.Key[]>
    for (const action of Object.keys(BINDINGS) as Action[]) keys[action] = BINDINGS[action].map((c) => kb.addKey(c))
    this.keys = keys
    kb.on('keydown', (event: KeyboardEvent) => {
      if (!event.repeat) this.pressed.add(event.keyCode)
    })
  }

  poll(now: number): FrameInput {
    const t = touchInput
    const stick: StickDirs = {
      left: t.x < -STICK_X,
      right: t.x > STICK_X,
      up: t.y < -STICK_Y,
      down: t.y > STICK_Y,
    }
    const flick = (d: keyof StickDirs) => stick[d] && !this.stickWas[d]
    const stickUp = flick('up')
    const stickDown = flick('down')
    const stickLeft = flick('left')
    const stickRight = flick('right')
    this.stickWas = stick
    const deep = t.y > STICK_DROP && Math.abs(t.x) < 0.6
    const stickDrop = deep && !this.stickDeepWas
    this.stickDeepWas = deep

    const keyUp = this.wasPressed('up')
    const keyDown = this.wasPressed('down')
    const downTap = keyDown || stickDown
    const upTap = keyUp || stickUp
    const attackPressed = this.wasPressed('attack') || t.pressed.has('attack')
    if (keyUp) this.pendingUpAt = now
    if (keyDown || stickDrop) this.pendingDownAt = now
    if (attackPressed) {
      this.pendingUpAt = null
      this.pendingDownAt = null
    }
    let jumpPressed = this.wasPressed('jump') || t.pressed.has('jump')
    let downPressed = false
    if (this.pendingUpAt !== null && now - this.pendingUpAt >= DIRECTION_BUFFER_MS) {
      jumpPressed = true
      this.pendingUpAt = null
    }
    if (this.pendingDownAt !== null && now - this.pendingDownAt >= DIRECTION_BUFFER_MS) {
      downPressed = true
      this.pendingDownAt = null
    }
    const input: FrameInput = {
      left: this.held('left') || stick.left,
      right: this.held('right') || stick.right,
      up: this.held('up') || stick.up,
      down: this.held('down') || stick.down,
      jumpPressed,
      downPressed,
      upTap,
      downTap,
      leftPressed: this.wasPressed('left') || stickLeft,
      rightPressed: this.wasPressed('right') || stickRight,
      attackPressed,
      attack: this.held('attack') || t.attack,
      ultPressed: this.wasPressed('ult') || t.pressed.has('ult'),
      shield: this.held('shield') || t.shield,
      grabPressed: this.wasPressed('grab') || t.pressed.has('grab'),
      specialPressed: this.wasPressed('special') || t.pressed.has('special'),
      special: this.held('special') || t.special,
      anyPressed: this.pressed.size > 0 || t.pressed.size > 0 || stickUp || stickDown || stickLeft || stickRight,
    }
    this.pressed.clear()
    t.pressed.clear()
    return input
  }

  private held(action: Action) {
    return this.keys[action].some((k) => k.isDown)
  }

  private wasPressed(action: Action) {
    return BINDINGS[action].some((code) => this.pressed.has(code))
  }
}
