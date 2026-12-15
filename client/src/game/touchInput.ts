export type TouchButton = 'attack' | 'jump' | 'ult' | 'grab' | 'special'

export const touchInput = {
  x: 0,
  y: 0,
  shield: false,
  special: false,
  pressed: new Set<TouchButton>(),
}

export function resetTouchInput() {
  touchInput.x = 0
  touchInput.y = 0
  touchInput.shield = false
  touchInput.special = false
  touchInput.pressed.clear()
}
