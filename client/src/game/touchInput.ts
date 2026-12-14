export type TouchButton = 'attack' | 'jump' | 'ult' | 'grab'

export const touchInput = {
  x: 0,
  y: 0,
  shield: false,
  pressed: new Set<TouchButton>(),
}

export function resetTouchInput() {
  touchInput.x = 0
  touchInput.y = 0
  touchInput.shield = false
  touchInput.pressed.clear()
}
