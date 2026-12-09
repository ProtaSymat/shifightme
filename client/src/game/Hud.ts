import * as Phaser from 'phaser'
import { WORLD } from '../../../shared/arena'
import type { FightState, PublicPlayer } from '../../../shared/protocol'
import type { Slot } from '../../../shared/rules'
import { ELEMENT_INFO } from '../elements'
import { fighterKey } from './textures'

const PANEL_W = 270
const PANEL_H = 112

interface Panel {
  name: Phaser.GameObjects.Text
  damage: Phaser.GameObjects.Text
  stocks: Phaser.GameObjects.Text
  ults: Phaser.GameObjects.Text
}

export class Hud {
  private readonly panels: Panel[] = []
  private built = false

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly mySlot: Slot,
  ) {
    scene.add
      .text(WORLD.width / 2, WORLD.height - 10, '← → bouger · ↑ sauter · ↓ descendre · J attaque · K ult', {
        fontFamily: '"Patrick Hand", cursive',
        fontSize: '20px',
        color: '#1f3f9a',
      })
      .setOrigin(0.5, 1)
      .setDepth(20)
  }

  update(players: PublicPlayer[], fight: FightState, damage: [number, number]) {
    if (!this.built) this.build(players, fight)
    for (const slot of [0, 1] as const) {
      const panel = this.panels[slot]
      const d = Math.round(damage[slot])
      panel.damage.setText(`${d}%`).setColor(damageColor(d))
      panel.stocks.setText('♥'.repeat(fight.stocks[slot]) || '—')
      panel.ults.setText(`Ult ${'★'.repeat(fight.ultsLeft[slot]) || '—'}`)
    }
  }

  private build(players: PublicPlayer[], fight: FightState) {
    this.built = true
    for (const slot of [0, 1] as const) {
      const right = slot === 1
      const x = right ? WORLD.width - 20 - PANEL_W : 20
      const y = 14
      const container = this.scene.add.container(x, y).setDepth(20)
      container.setRotation(right ? 0.015 : -0.015)

      const g = this.scene.add.graphics()
      g.fillStyle(0x000000, 0.12).fillRoundedRect(4, 5, PANEL_W, PANEL_H, 14)
      g.fillStyle(0xffffff, 1).fillRoundedRect(0, 0, PANEL_W, PANEL_H, 14)
      g.lineStyle(3, 0x1f3f9a, 1).strokeRoundedRect(0, 0, PANEL_W, PANEL_H, 14)
      g.lineStyle(1.5, 0x1f3f9a, 1).strokeRoundedRect(6, 6, PANEL_W - 12, PANEL_H - 12, 10)
      if (slot === fight.bonusSlot) {
        g.fillStyle(0xffca28, 1).fillRoundedRect(PANEL_W - 92, -12, 86, 26, 6)
        g.lineStyle(2.5, 0x2b2b2b, 1).strokeRoundedRect(PANEL_W - 92, -12, 86, 26, 6)
      }

      const element = fight.elements[slot]
      const icon = this.scene.add.image(44, 58, fighterKey(element, 0)).setScale(0.55)
      const player = players.find((p) => p.slot === slot)
      const hand = { fontFamily: '"Patrick Hand", cursive', color: '#2b2b2b' }
      const name = this.scene.add.text(84, 12, `${player?.name ?? '?'}${slot === this.mySlot ? ' (toi)' : ''}`, {
        ...hand,
        fontSize: '22px',
        color: slot === this.mySlot ? '#1f3f9a' : '#2b2b2b',
      })
      const sub = this.scene.add.text(84, 38, ELEMENT_INFO[element].label, { ...hand, fontSize: '16px', color: '#777' })
      const damage = this.scene.add.text(PANEL_W - 18, 34, '0%', {
        fontFamily: 'Chewy, cursive',
        fontSize: '44px',
        color: '#2b2b2b',
        stroke: '#ffffff',
        strokeThickness: 4,
      }).setOrigin(1, 0)
      const stocks = this.scene.add.text(84, 60, '', { fontFamily: 'Chewy, cursive', fontSize: '24px', color: '#e53935' })
      const ults = this.scene.add.text(84, 84, '', { ...hand, fontSize: '18px', color: '#c77c00' })
      const items: Phaser.GameObjects.GameObject[] = [g, icon, name, sub, damage, stocks, ults]
      if (slot === fight.bonusSlot) {
        items.push(
          this.scene.add.text(PANEL_W - 49, 1, 'Bon point', { fontFamily: 'Chewy, cursive', fontSize: '16px', color: '#2b2b2b' }).setOrigin(0.5),
        )
      }
      container.add(items)
      this.panels[slot] = { name, damage, stocks, ults }
    }
  }
}

function damageColor(damage: number) {
  if (damage < 40) return '#2b2b2b'
  if (damage < 80) return '#e08a00'
  if (damage < 120) return '#e65100'
  return '#c62828'
}
