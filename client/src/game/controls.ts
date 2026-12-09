import * as Phaser from 'phaser'

export interface FrameInput {
  left: boolean
  right: boolean
  down: boolean
  jumpPressed: boolean
  downPressed: boolean
  attackPressed: boolean
  ultPressed: boolean
}

const K = Phaser.Input.Keyboard.KeyCodes

const BINDINGS = {
  left: [K.LEFT, K.Q, K.A],
  right: [K.RIGHT, K.D],
  up: [K.UP, K.Z, K.W, K.SPACE],
  down: [K.DOWN, K.S],
  attack: [K.J],
  ult: [K.K],
}

type Action = keyof typeof BINDINGS

export class Controls {
  private readonly keys: Record<Action, Phaser.Input.Keyboard.Key[]>
  private readonly pressed = new Set<number>()

  constructor(scene: Phaser.Scene) {
    const kb = scene.input.keyboard!
    const addKeys = (codes: number[]) => codes.map((c) => kb.addKey(c))
    this.keys = {
      left: addKeys(BINDINGS.left),
      right: addKeys(BINDINGS.right),
      up: addKeys(BINDINGS.up),
      down: addKeys(BINDINGS.down),
      attack: addKeys(BINDINGS.attack),
      ult: addKeys(BINDINGS.ult),
    }
    kb.on('keydown', (event: KeyboardEvent) => {
      if (!event.repeat) this.pressed.add(event.keyCode)
    })
  }

  poll(): FrameInput {
    const input: FrameInput = {
      left: this.held('left'),
      right: this.held('right'),
      down: this.held('down'),
      jumpPressed: this.wasPressed('up'),
      downPressed: this.wasPressed('down'),
      attackPressed: this.wasPressed('attack'),
      ultPressed: this.wasPressed('ult'),
    }
    this.pressed.clear()
    return input
  }

  private held(action: Action) {
    return this.keys[action].some((k) => k.isDown)
  }

  private wasPressed(action: Action) {
    return BINDINGS[action].some((code) => this.pressed.has(code))
  }
}
