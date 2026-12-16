import * as Phaser from 'phaser'
import type { FightState, PublicPlayer } from '../../../shared/protocol'
import type { Element, Slot } from '../../../shared/rules'
import { drawRigPortrait } from '../art/fighterRig'
import { INK } from './effects'
import { SIDE_COLOR, SIDE_CSS } from './FighterView'
import { VIEW } from './view'
import { IS_TOUCH } from '../device'
import { t as tr } from '../i18n'

const PANEL_W = 340
const PANEL_H = 118
const CHEWY = 'Chewy, cursive'
const HAND = '"Patrick Hand", cursive'

interface Panel {
  root: Phaser.GameObjects.Container
  baseX: number
  number: Phaser.GameObjects.Text
  pct: Phaser.GameObjects.Text
  stocks: Phaser.GameObjects.Text
  stars: Phaser.GameObjects.Text[]
  ultEmpty: Phaser.GameObjects.Text
  damage: number
  stockCount: number
  ults: number
  shakeUntil: number
  gauge?: Phaser.GameObjects.Graphics
  gaugeValue: number
}

export interface Indicator {
  x: number
  y: number
  visible: boolean
}

const PANEL_TOUCH_SCALE = 0.8
const NAME_MAX_W = PANEL_W - 124 - 74

function fitText(text: Phaser.GameObjects.Text, maxWidth: number, minScale: number) {
  if (text.width <= maxWidth) return
  const scale = Math.max(minScale, maxWidth / text.width)
  text.setScale(scale)
  let value = text.text
  while (text.width * scale > maxWidth && value.length > 4) {
    value = value.slice(0, -1)
    text.setText(`${value.trimEnd()}…`)
  }
}

export class HudScene extends Phaser.Scene {
  private panels: Panel[] = []
  private indicators: Phaser.GameObjects.Container[] = []
  private hint!: Phaser.GameObjects.Text
  private built = false

  constructor(private readonly spectator = false) {
    super({ key: 'hud', active: true })
  }

  create() {
    if (IS_TOUCH || this.spectator) {
      ;(this.scene.get('fight') as Phaser.Scene).events.emit('hud-ready', this)
      return
    }
    this.hint = this.add
      .text(
        VIEW.width / 2,
        12,
        tr('fight.hint'),
        { fontFamily: HAND, fontSize: '17px', color: '#1f3f9a', backgroundColor: 'rgba(253,251,244,0.85)', padding: { x: 10, y: 3 } },
      )
      .setOrigin(0.5, 0)
      .setDepth(20)
    this.tweens.add({ targets: this.hint, alpha: 0.4, delay: 9000, duration: 1200 })
    ;(this.scene.get('fight') as Phaser.Scene).events.emit('hud-ready', this)
  }

  build(players: PublicPlayer[], fight: FightState, mySlot: Slot) {
    if (this.built) return
    this.built = true
    const order: Slot[] = [mySlot, mySlot === 0 ? 1 : 0]
    order.forEach((slot, i) => {
      const mine = slot === mySlot
      const k = IS_TOUCH ? PANEL_TOUCH_SCALE : 1
      const x = VIEW.width / 2 + (i === 0 ? -PANEL_W * k - 30 * k : 30 * k)
      const y = VIEW.height - (PANEL_H + 14) * k
      const player = players.find((p) => p.slot === slot)
      this.panels[slot] = this.buildPanel(x, y, fight.elements[slot], player?.name ?? '?', mine, slot === fight.bonusSlot, mine && !this.spectator)
      this.indicators[slot] = this.buildIndicator(fight.elements[slot], mine)
    })
  }

  private buildPanel(x: number, y: number, element: Element, name: string, mine: boolean, bonus: boolean, controlled: boolean): Panel {
    const color = mine ? SIDE_COLOR.me : SIDE_COLOR.them
    const root = this.add.container(x, y).setDepth(20)
    const g = this.add.graphics()
    g.fillStyle(0x000000, 0.18).fillRoundedRect(5, 7, PANEL_W, PANEL_H, 18)
    g.fillStyle(0xfffdf5, 1).fillRoundedRect(0, 0, PANEL_W, PANEL_H, 18)
    g.fillStyle(color, 1).fillRoundedRect(0, 0, 112, PANEL_H, { tl: 18, bl: 18, tr: 0, br: 0 })
    g.lineStyle(4, INK, 1).strokeRoundedRect(0, 0, PANEL_W, PANEL_H, 18)
    g.lineStyle(3, INK, 1).lineBetween(112, 0, 112, PANEL_H)

    const key = `portrait-${element}`
    if (!this.textures.exists(key)) this.textures.addCanvas(key, drawRigPortrait(element, 192))
    const disc = this.add.graphics()
    disc.fillStyle(0xffffff, 0.9).fillCircle(56, 60, 44)
    disc.lineStyle(3, INK, 1).strokeCircle(56, 60, 44)
    const portrait = this.add.image(56, 58, key).setDisplaySize(96, 96)

    const label = this.add
      .text(124, 6, name, {
        fontFamily: HAND,
        fontSize: '22px',
        color: mine ? SIDE_CSS.me : SIDE_CSS.them,
      })
      .setOrigin(0, 0)
    fitText(label, NAME_MAX_W, 0.62)
    const pct = this.add
      .text(PANEL_W - 14, PANEL_H - 2, '%', { fontFamily: CHEWY, fontSize: '40px', color: '#ffffff', stroke: INK_CSS, strokeThickness: 8 })
      .setOrigin(1, 1)
    const number = this.add
      .text(pct.x - pct.width + 2, PANEL_H + 12, '0', {
        fontFamily: CHEWY,
        fontSize: '84px',
        color: '#ffffff',
        stroke: INK_CSS,
        strokeThickness: 10,
      })
      .setOrigin(1, 1)
    const stocks = this.add
      .text(PANEL_W - 14, 8, '', { fontFamily: CHEWY, fontSize: '22px', color: '#e53935', stroke: INK_CSS, strokeThickness: 4 })
      .setOrigin(1, 0)
    const items: Phaser.GameObjects.GameObject[] = [g, disc, portrait, label, stocks, pct, number]

    const badge = this.add.graphics()
    badge.fillStyle(INK, 1).fillRoundedRect(8, -50, 196, 46, 14)
    badge.lineStyle(3, 0xffd23f, 1).strokeRoundedRect(8, -50, 196, 46, 14)
    const ultLabel = this.add
      .text(22, -27, 'ULT', { fontFamily: CHEWY, fontSize: '26px', color: '#ffd23f' })
      .setOrigin(0, 0.5)
    const stars = [0, 1, 2].map((i) =>
      this.add
        .text(94 + i * 38, -27, '★', { fontFamily: CHEWY, fontSize: '38px', color: '#ffd23f', stroke: '#8a5a00', strokeThickness: 3 })
        .setOrigin(0.5),
    )
    const ultEmpty = this.add
      .text(76, -27, tr('fight.spent'), { fontFamily: HAND, fontSize: '20px', color: '#9e9e9e' })
      .setOrigin(0, 0.5)
      .setVisible(false)
    items.push(badge, ultLabel, ...stars, ultEmpty)
    const gauge = controlled ? this.add.graphics() : undefined
    if (gauge) items.splice(items.indexOf(portrait) + 1, 0, gauge)
    if (controlled && !IS_TOUCH) {
      items.push(
        this.add
          .text(196, -27, 'K', { fontFamily: CHEWY, fontSize: '18px', color: INK_CSS, backgroundColor: '#fffdf5', padding: { x: 6, y: 1 } })
          .setOrigin(1, 0.5),
      )
    }
    if (bonus) {
      const ribbon = this.add.graphics()
      ribbon.fillStyle(0xffca28, 1).fillRoundedRect(PANEL_W - 108, -30, 100, 26, 7)
      ribbon.lineStyle(3, INK, 1).strokeRoundedRect(PANEL_W - 108, -30, 100, 26, 7)
      items.push(ribbon, this.add.text(PANEL_W - 58, -17, tr('fight.bonus'), { fontFamily: CHEWY, fontSize: '16px', color: INK_CSS }).setOrigin(0.5))
    }
    root.add(items)
    root.setRotation(mine ? -0.012 : 0.012)
    if (IS_TOUCH) root.setScale(PANEL_TOUCH_SCALE)
    stars.forEach((star, i) =>
      this.tweens.add({ targets: star, scale: 1.14, duration: 520, yoyo: true, repeat: -1, delay: i * 140, ease: 'Sine.easeInOut' }),
    )
    return { root, baseX: x, number, pct, stocks, stars, ultEmpty, damage: 0, stockCount: -1, ults: -1, shakeUntil: 0, gauge, gaugeValue: -1 }
  }

  private buildIndicator(element: Element, mine: boolean) {
    const g = this.add.graphics()
    const color = mine ? SIDE_COLOR.me : SIDE_COLOR.them
    g.fillStyle(color, 1).fillTriangle(-12, -34, 12, -34, 0, -52)
    g.fillStyle(0xffffff, 1).fillCircle(0, 0, 34)
    g.lineStyle(5, color, 1).strokeCircle(0, 0, 34)
    const icon = this.add.image(0, 0, `portrait-${element}`).setDisplaySize(62, 62)
    return this.add.container(0, 0, [g, icon]).setDepth(19).setVisible(false)
  }

  updateHud(fight: FightState, damage: [number, number], now: number) {
    if (!this.built) return
    for (const slot of [0, 1] as const) {
      const p = this.panels[slot]
      const d = Math.round(damage[slot])
      if (d !== p.damage) {
        if (d > p.damage) {
          p.shakeUntil = now + 260
          p.number.setScale(1.35)
          this.tweens.add({ targets: p.number, scale: 1, duration: 260, ease: 'Back.easeOut' })
        }
        p.damage = d
        p.number.setText(String(d)).setColor(damageColor(d))
        p.pct.setColor(damageColor(d))
      }
      const shake = now < p.shakeUntil ? ((p.shakeUntil - now) / 260) * 7 : 0
      p.root.x = p.baseX + (shake ? Phaser.Math.FloatBetween(-shake, shake) : 0)

      if (fight.stocks[slot] !== p.stockCount) {
        p.stockCount = fight.stocks[slot]
        p.stocks.setText('♥'.repeat(p.stockCount))
      }
      if (fight.ultsLeft[slot] !== p.ults) {
        const before = p.ults
        p.ults = fight.ultsLeft[slot]
        p.stars.forEach((star, i) => {
          const keep = i < p.ults
          if (!keep && star.visible && before > i) {
            const ghost = this.add
              .text(star.x, star.y, '★', { fontFamily: CHEWY, fontSize: '38px', color: '#ffd23f' })
              .setOrigin(0.5)
            p.root.add(ghost)
            this.tweens.add({ targets: ghost, scale: 2.6, alpha: 0, y: star.y - 30, duration: 520, ease: 'Cubic.easeOut', onComplete: () => ghost.destroy() })
          }
          if (keep && !star.visible && before >= 0) {
            star.setScale(2.4).setAlpha(0)
            this.tweens.add({ targets: star, scale: 1, alpha: 1, duration: 420, ease: 'Back.easeOut' })
          }
          star.setVisible(keep)
        })
        p.ultEmpty.setVisible(p.ults === 0)
      }
    }
  }

  updateSpecial(slot: Slot, gauge: number, now: number) {
    const p = this.panels[slot]
    const g = p?.gauge
    if (!g) return
    const value = Math.round(gauge * 60) / 60
    const ready = value >= 1
    if (value === p.gaugeValue && !ready) return
    p.gaugeValue = value
    const cx = 56
    const cy = 60
    g.clear()
    g.lineStyle(7, 0x2b2b2b, 0.25).strokeCircle(cx, cy, 49)
    if (value > 0) {
      const color = ready ? 0x43a047 : 0x9ccc65
      g.lineStyle(7, color, 1)
      g.beginPath()
      g.arc(cx, cy, 49, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * value, false)
      g.strokePath()
    }
    const bx = cx + 36
    const by = cy + 36
    const pulse = ready ? 1 + Math.sin(now / 180) * 0.08 : 1
    g.fillStyle(ready ? 0x43a047 : 0x9e9e9e, 1).fillCircle(bx, by, 15 * pulse)
    g.lineStyle(3, INK, 1).strokeCircle(bx, by, 15 * pulse)
    g.fillStyle(ready ? 0xffeb3b : 0xe0e0e0, 1)
    g.beginPath()
    g.moveTo(bx + 2, by - 10)
    g.lineTo(bx - 6, by + 2)
    g.lineTo(bx - 1, by + 2)
    g.lineTo(bx - 3, by + 10)
    g.lineTo(bx + 6, by - 2)
    g.lineTo(bx + 1, by - 2)
    g.closePath()
    g.fillPath()
    g.lineStyle(1.5, INK, 1).strokePath()
  }

  updateIndicators(points: [Indicator, Indicator]) {
    if (!this.built) return
    points.forEach((pt, slot) => {
      const c = this.indicators[slot]
      const off = pt.x < 0 || pt.x > VIEW.width || pt.y < 0 || pt.y > VIEW.height
      if (!pt.visible || !off) return void c.setVisible(false)
      const m = 52
      const x = Phaser.Math.Clamp(pt.x, m, VIEW.width - m)
      const y = Phaser.Math.Clamp(pt.y, m + 20, VIEW.height - m)
      c.setVisible(true).setPosition(x, y)
      const g = c.list[0] as Phaser.GameObjects.Graphics
      g.setRotation(Math.atan2(pt.y - y, pt.x - x) + Math.PI / 2)
    })
  }

  cutIn(element: Element, title: string, mine: boolean) {
    const color = mine ? SIDE_COLOR.me : SIDE_COLOR.them
    const dir = mine ? 1 : -1
    const W = VIEW.width
    const H = VIEW.height
    const cy = H * 0.19
    const flash = this.add.rectangle(0, 0, W, H, 0xffffff, 0.4).setOrigin(0).setDepth(13)
    this.tweens.add({ targets: flash, alpha: 0, duration: 320, onComplete: () => flash.destroy() })

    const root = this.add.container(W / 2, cy).setDepth(14).setRotation(-0.06 * dir)
    const band = this.add.graphics()
    band.fillStyle(INK, 0.92).fillRect(-W, -58, W * 2, 116)
    band.fillStyle(color, 0.94).fillRect(-W, -48, W * 2, 96)
    band.fillStyle(0xffd23f, 1).fillRect(-W, -58, W * 2, 7).fillRect(-W, 51, W * 2, 7)
    for (let i = 0; i < 16; i++) {
      band.fillStyle(0xffffff, 0.16)
      const x = -W + i * 170
      band.fillTriangle(x, -48, x + 60, -48, x - 40, 48)
    }
    const key = `portrait-${element}`
    if (!this.textures.exists(key)) this.textures.addCanvas(key, drawRigPortrait(element, 192))
    const disc = this.add.graphics()
    disc.fillStyle(0xffffff, 1).fillCircle(0, 0, 64)
    disc.lineStyle(5, INK, 1).strokeCircle(0, 0, 64)
    const px = -dir * Math.min(260, W * 0.22)
    const portrait = this.add.container(px, -6, [disc, this.add.image(0, 0, key).setDisplaySize(134, 134)])
    const name = this.add
      .text(dir * 60, 2, `${title} !`, {
        fontFamily: CHEWY,
        fontSize: '58px',
        color: '#ffd23f',
        stroke: INK_CSS,
        strokeThickness: 10,
      })
      .setOrigin(0.5)
    root.add([band, portrait, name])
    root.setScale(1, 0)
    portrait.x = px - dir * 400
    name.x = dir * 60 + dir * 500
    this.tweens.add({ targets: root, scaleY: 1, duration: 140, ease: 'Cubic.easeOut' })
    this.tweens.add({ targets: portrait, x: px, duration: 260, ease: 'Back.easeOut' })
    this.tweens.add({ targets: name, x: dir * 60, duration: 260, delay: 60, ease: 'Back.easeOut' })
    this.tweens.add({ targets: name, scale: 1.08, yoyo: true, duration: 120, delay: 330 })
    this.tweens.add({
      targets: root,
      scaleY: 0,
      alpha: 0,
      delay: 700,
      duration: 220,
      ease: 'Cubic.easeIn',
      onComplete: () => root.destroy(),
    })
  }

  go() {
    const text = this.bigText(tr('fight.go'), '#ffd23f', 170)
    text.setScale(0.2)
    this.tweens.add({ targets: text, scale: 1, duration: 320, ease: 'Back.easeOut' })
    this.tweens.add({ targets: text, alpha: 0, scale: 1.6, delay: 650, duration: 380, ease: 'Cubic.easeIn', onComplete: () => text.destroy() })
  }

  ko(screenX: number, screenY: number, color: number, name: string) {
    const ox = Phaser.Math.Clamp(screenX, 0, VIEW.width)
    const oy = Phaser.Math.Clamp(screenY, 0, VIEW.height)
    const base = Math.atan2(VIEW.height / 2 - oy, VIEW.width / 2 - ox)
    const beams = this.add.graphics({ x: ox, y: oy }).setDepth(15).setRotation(base)
    const len = 1700
    const palette = [color, 0xffffff, 0xffd23f, color, 0xffffff]
    beams.fillStyle(color, 0.35)
    beams.fillTriangle(0, 0, len, -360, len, 360)
    for (let i = 0; i < 11; i++) {
      const a = (i - 5) * 0.085 + Phaser.Math.FloatBetween(-0.03, 0.03)
      const spread = Phaser.Math.Between(18, 70)
      const ex = Math.cos(a) * len
      const ey = Math.sin(a) * len
      const nx = -Math.sin(a) * spread
      const ny = Math.cos(a) * spread
      beams.fillStyle(palette[i % palette.length], i % 2 ? 0.95 : 0.8)
      beams.fillTriangle(0, 0, ex + nx, ey + ny, ex - nx, ey - ny)
    }
    beams.fillStyle(0xffffff, 1).fillCircle(0, 0, 60)
    beams.setScale(0.05, 0.4)
    this.tweens.add({ targets: beams, scaleX: 1, scaleY: 1, duration: 170, ease: 'Cubic.easeOut' })
    this.tweens.add({ targets: beams, alpha: 0, scaleY: 1.7, delay: 380, duration: 900, ease: 'Quad.easeIn', onComplete: () => beams.destroy() })

    const flash = this.add.rectangle(0, 0, VIEW.width, VIEW.height, 0xffffff, 0.75).setOrigin(0).setDepth(14)
    this.tweens.add({ targets: flash, alpha: 0, duration: 260, onComplete: () => flash.destroy() })

    const text = this.bigText(tr('fight.ko'), '#ffd23f', 210).setRotation(-0.08).setScale(3).setAlpha(0)
    this.tweens.add({ targets: text, scale: 1, alpha: 1, delay: 120, duration: 260, ease: 'Back.easeOut' })
    this.tweens.add({ targets: text, x: text.x + 6, yoyo: true, repeat: 5, delay: 380, duration: 30 })
    this.tweens.add({ targets: text, alpha: 0, scale: 1.25, delay: 1250, duration: 320, ease: 'Cubic.easeIn', onComplete: () => text.destroy() })
    const sub = this.add
      .text(VIEW.width / 2, VIEW.height / 2 + 100, tr('fight.loseLife', { name }), {
        fontFamily: CHEWY,
        fontSize: '34px',
        color: '#ffffff',
        stroke: INK_CSS,
        strokeThickness: 7,
      })
      .setOrigin(0.5)
      .setDepth(17)
      .setAlpha(0)
    this.tweens.add({ targets: sub, alpha: 1, y: sub.y - 8, delay: 330, duration: 220 })
    this.tweens.add({ targets: sub, alpha: 0, delay: 1250, duration: 300, onComplete: () => sub.destroy() })
    this.cameras.main.shake(260, 0.008)
  }

  gameOver(winnerName: string, won: boolean, afterKo = false) {
    const label = won ? tr('fight.youWin') : tr('fight.winnerIs', { name: winnerName })
    if (afterKo) {
      // After a K.O. you win, the K.O. says it all: no extra line under it.
      if (won) return
      const sub = this.add
        .text(VIEW.width / 2, VIEW.height / 2 + 150, label, {
          fontFamily: CHEWY,
          fontSize: '46px',
          color: '#ffffff',
          stroke: INK_CSS,
          strokeThickness: 9,
        })
        .setOrigin(0.5)
        .setDepth(23)
        .setAlpha(0)
      this.tweens.add({ targets: sub, alpha: 1, y: sub.y - 12, delay: 1500, duration: 300, ease: 'Back.easeOut' })
      return
    }
    const band = this.add.rectangle(VIEW.width / 2, VIEW.height / 2, VIEW.width, 220, INK, 0.75).setDepth(16).setScale(1, 0)
    this.tweens.add({ targets: band, scaleY: 1, delay: 1100, duration: 260, ease: 'Cubic.easeOut' })
    const text = this.bigText(tr('fight.game'), '#ff5a4f', 200).setAlpha(0).setScale(2.2)
    text.setDepth(17)
    this.tweens.add({ targets: text, alpha: 1, scale: 1, delay: 1150, duration: 300, ease: 'Back.easeOut' })
    const sub = this.add
      .text(VIEW.width / 2, VIEW.height / 2 + 88, label, {
        fontFamily: CHEWY,
        fontSize: '36px',
        color: '#ffd23f',
      })
      .setOrigin(0.5)
      .setDepth(17)
      .setAlpha(0)
    this.tweens.add({ targets: sub, alpha: 1, delay: 1450, duration: 260 })
  }

  slowmo(ms: number) {
    const barH = 70
    const top = this.add.rectangle(0, -barH, VIEW.width, barH, 0x111111).setOrigin(0).setDepth(13)
    const bottom = this.add.rectangle(0, VIEW.height, VIEW.width, barH, 0x111111).setOrigin(0).setDepth(13)
    const tint = this.add.rectangle(0, 0, VIEW.width, VIEW.height, 0x1a1030, 0).setOrigin(0).setDepth(12)
    const flash = this.add.rectangle(0, 0, VIEW.width, VIEW.height, 0xffffff, 0.8).setOrigin(0).setDepth(14)
    this.tweens.add({ targets: flash, alpha: 0, duration: 220, onComplete: () => flash.destroy() })
    this.tweens.add({ targets: top, y: 0, duration: 160, ease: 'Cubic.easeOut' })
    this.tweens.add({ targets: bottom, y: VIEW.height - barH, duration: 160, ease: 'Cubic.easeOut' })
    this.tweens.add({ targets: tint, fillAlpha: 0.28, duration: 160 })
    this.tweens.add({ targets: [top, bottom, tint], alpha: 0, delay: ms, duration: 260, onComplete: () => [top, bottom, tint].forEach((o) => o.destroy()) })
  }

  suddenDeath() {
    const band = this.add.rectangle(VIEW.width / 2, VIEW.height / 2 - 20, VIEW.width, 230, 0x7a0d12, 0.85).setDepth(16).setScale(1, 0)
    this.tweens.add({ targets: band, scaleY: 1, duration: 220, ease: 'Cubic.easeOut' })
    const text = this.bigText(tr('fight.sudden'), '#ffffff', 150).setScale(2.4).setAlpha(0)
    this.tweens.add({ targets: text, scale: 1, alpha: 1, delay: 120, duration: 320, ease: 'Back.easeOut' })
    this.tweens.add({ targets: text, x: text.x + 5, yoyo: true, repeat: 7, delay: 450, duration: 35 })
    const sub = this.add
      .text(VIEW.width / 2, VIEW.height / 2 + 70, tr('fight.suddenHelp'), {
        fontFamily: CHEWY,
        fontSize: '36px',
        color: '#ffd23f',
        stroke: INK_CSS,
        strokeThickness: 7,
      })
      .setOrigin(0.5)
      .setDepth(17)
      .setAlpha(0)
    this.tweens.add({ targets: sub, alpha: 1, delay: 500, duration: 260 })
    this.tweens.add({
      targets: [band, text, sub],
      alpha: 0,
      delay: 2300,
      duration: 380,
      onComplete: () => [band, text, sub].forEach((o) => o.destroy()),
    })
    this.cameras.main.shake(300, 0.01)
  }

  finalKo(screenX: number, screenY: number, color: number) {
    const cx = VIEW.width / 2
    const cy = VIEW.height / 2 - 20
    const hud = [...this.panels.map((p) => p.root), ...this.indicators, this.hint].filter(Boolean)
    this.tweens.killTweensOf(hud)
    this.tweens.add({ targets: hud, alpha: 0, duration: 120 })
    const cam = this.cameras.main

    const strobe = this.add.rectangle(0, 0, VIEW.width, VIEW.height, 0x000000, 1).setOrigin(0).setDepth(30)
    const lines = this.add.graphics({ x: Phaser.Math.Clamp(screenX, 80, VIEW.width - 80), y: Phaser.Math.Clamp(screenY, 80, VIEW.height - 80) }).setDepth(31)
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2 + Math.random() * 0.1
      const w = 0.015 + Math.random() * 0.03
      lines.fillStyle(0xffffff, 1)
      lines.fillTriangle(0, 0, Math.cos(a - w) * 2200, Math.sin(a - w) * 2200, Math.cos(a + w) * 2200, Math.sin(a + w) * 2200)
    }
    const frames = [0x000000, 0xffffff, 0x000000, 0xffffff]
    frames.forEach((c, i) =>
      this.time.delayedCall(i * 55, () => {
        strobe.setFillStyle(c, 1)
        lines.setVisible(c === 0x000000)
      }),
    )
    this.time.delayedCall(frames.length * 55, () => {
      lines.destroy()
      this.tweens.add({ targets: strobe, alpha: 0, duration: 260, onComplete: () => strobe.destroy() })
    })

    const shade = this.add.rectangle(0, 0, VIEW.width, VIEW.height, 0x12060a, 0.6).setOrigin(0).setDepth(18)
    const burst = this.add.graphics({ x: cx, y: cy }).setDepth(19)
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2
      const spread = 0.06 + (i % 3) * 0.025
      burst.fillStyle(i % 2 ? 0xffd23f : color, 0.5)
      burst.fillTriangle(0, 0, Math.cos(a - spread) * 1800, Math.sin(a - spread) * 1800, Math.cos(a + spread) * 1800, Math.sin(a + spread) * 1800)
    }
    burst.setScale(0.2).setAlpha(0)
    this.tweens.add({ targets: burst, alpha: 1, scale: 1, delay: 220, duration: 240, ease: 'Cubic.easeOut' })
    this.tweens.add({ targets: burst, rotation: 0.9, delay: 220, duration: 3200 })
    this.tweens.add({ targets: [burst, shade], alpha: 0, delay: 2400, duration: 600 })

    const style = {
      fontFamily: CHEWY,
      fontSize: '340px',
      color: '#ffd23f',
      stroke: '#140404',
      strokeThickness: 28,
      shadow: { offsetX: 10, offsetY: 18, color: 'rgba(0,0,0,0.6)', blur: 0, fill: true, stroke: true },
      padding: { x: 34, y: 34 },
    }
    const paint = (t: Phaser.GameObjects.Text) => {
      const g = t.context.createLinearGradient(0, 34, 0, t.height - 34)
      g.addColorStop(0, '#fffbd0')
      g.addColorStop(0.4, '#ffc21a')
      g.addColorStop(0.52, '#ff5a00')
      g.addColorStop(1, '#b0001a')
      t.setFill(g)
      return t
    }
    const crack = (x: number) => {
      const g = this.add.graphics({ x, y: cy }).setDepth(20)
      g.lineStyle(6, 0x000000, 0.85)
      for (let i = 0; i < 7; i++) {
        let a = (i / 7) * Math.PI * 2 + Math.random() * 0.4
        let px = 0
        let py = 0
        g.beginPath()
        g.moveTo(0, 0)
        for (let k = 0; k < 5; k++) {
          a += Phaser.Math.FloatBetween(-0.5, 0.5)
          const d = Phaser.Math.Between(40, 90)
          px += Math.cos(a) * d
          py += Math.sin(a) * d
          g.lineTo(px, py)
        }
        g.strokePath()
      }
      g.setScale(0.3)
      this.tweens.add({ targets: g, scale: 1, duration: 120, ease: 'Cubic.easeOut' })
      this.tweens.add({ targets: g, alpha: 0, delay: 1700, duration: 500, onComplete: () => g.destroy() })
    }
    const slam = (label: string, x: number, delay: number) => {
      const ghosts = [0, 1].map((i) =>
        paint(this.add.text(x, cy, label, style)).setOrigin(0.5).setDepth(20).setAlpha(0).setScale(7 + i * 2),
      )
      const t = paint(this.add.text(x, cy, label, style)).setOrigin(0.5).setDepth(21).setScale(7).setAlpha(0)
      ghosts.forEach((g, i) => {
        this.tweens.add({ targets: g, alpha: [0.25, 0.14][i], delay, duration: 20 })
        this.tweens.add({ targets: g, scale: 1.25 + i * 0.25, alpha: 0, delay, duration: 220, ease: 'Expo.easeIn', onComplete: () => g.destroy() })
      })
      this.tweens.add({ targets: t, alpha: 1, delay, duration: 30 })
      this.tweens.add({ targets: t, scale: 1, delay, duration: 170, ease: 'Expo.easeIn' })
      this.time.delayedCall(delay + 170, () => {
        cam.shake(260, 0.03)
        cam.setZoom(1.12)
        this.tweens.add({ targets: cam, zoom: 1, duration: 260, ease: 'Back.easeOut' })
        const flash = this.add.rectangle(0, 0, VIEW.width, VIEW.height, 0xffffff, 0.55).setOrigin(0).setDepth(22)
        this.tweens.add({ targets: flash, alpha: 0, duration: 140, onComplete: () => flash.destroy() })
        crack(x)
        const ring = this.add.circle(x, cy, 50).setStrokeStyle(18, 0xffffff, 1).setDepth(20)
        this.tweens.add({ targets: ring, radius: 380, alpha: 0, duration: 460, ease: 'Cubic.easeOut', onComplete: () => ring.destroy() })
        for (let i = 0; i < 14; i++) {
          const a = Math.random() * Math.PI * 2
          const chip = this.add
            .rectangle(x, cy, Phaser.Math.Between(12, 26), Phaser.Math.Between(6, 12), [0xffd23f, 0xff5a4f, 0xffffff][i % 3])
            .setDepth(22)
            .setRotation(a)
          this.tweens.add({
            targets: chip,
            x: x + Math.cos(a) * Phaser.Math.Between(180, 360),
            y: cy + Math.sin(a) * Phaser.Math.Between(140, 280),
            angle: Phaser.Math.Between(-540, 540),
            alpha: 0,
            duration: 700,
            ease: 'Cubic.easeOut',
            onComplete: () => chip.destroy(),
          })
        }
      })
      this.tweens.add({ targets: t, x: x + 7, yoyo: true, repeat: 5, delay: delay + 190, duration: 28 })
      this.tweens.add({ targets: t, scale: 1.08, yoyo: true, repeat: 2, delay: delay + 800, duration: 150, ease: 'Sine.easeInOut' })
      this.tweens.add({ targets: t, y: cy - 70, scale: 0.7, delay: delay + 1600, duration: 360, ease: 'Back.easeIn' })
    }
    slam('K.', cx - 160, 260)
    slam('O.', cx + 170, 560)
  }


  private bigText(label: string, color: string, size: number) {
    return this.add
      .text(VIEW.width / 2, VIEW.height / 2 - 20, label, {
        fontFamily: CHEWY,
        fontSize: `${size}px`,
        color,
        stroke: INK_CSS,
        strokeThickness: Math.round(size / 11),
        shadow: { offsetX: 0, offsetY: 10, color: 'rgba(0,0,0,0.35)', blur: 0, fill: true, stroke: true },
      })
      .setOrigin(0.5)
      .setDepth(16)
  }
}

const INK_CSS = '#2b2b2b'

function damageColor(damage: number) {
  if (damage < 30) return '#ffffff'
  if (damage < 60) return '#ffe9a0'
  if (damage < 90) return '#ffb74d'
  if (damage < 130) return '#ff7043'
  return '#e53935'
}
