import { useEffect, useRef } from 'react'
import { FIGHTER_STATS } from '../../../../shared/fighters'
import type { Element } from '../../../../shared/rules'
import { drawRig, restPose, type RigPose } from '../../art/fighterRig'
import { cry, sfx } from '../../audio/sfx'
import { t as tr } from '../../i18n'

export const VICTORY = {
  land: 650,
  teeter: 1500,
  fall: 2300,
  fallMs: 1100,
  results: 3300,
} as const

interface Props {
  winner: Element
  loser: Element
  won: boolean
  color: string
}

const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3)
const easeInCubic = (t: number) => t * t * t
const clamp01 = (t: number) => Math.min(1, Math.max(0, t))

export function VictoryStage({ winner, loser, color, won }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const cues: [number, () => void][] = [
      [VICTORY.land - 100, () => (won ? sfx.victory() : sfx.defeat())],
      [VICTORY.land + 250, () => cry(winner, 'win')],
      [VICTORY.teeter, () => cry(loser, 'hurt')],
      [VICTORY.fall, () => cry(loser, 'ko')],
      [VICTORY.fall + VICTORY.fallMs, () => sfx.splash()],
      [VICTORY.results + 400, () => cry(winner, 'win')],
    ]
    const timers = cues.map(([at, fn]) => setTimeout(fn, at))
    return () => timers.forEach(clearTimeout)
  }, [winner, loser, won])

  useEffect(() => {
    const canvas = canvasRef.current!
    const ctx = canvas.getContext('2d')!
    const start = performance.now()
    let frame = 0
    const confetti = Array.from({ length: 70 }, (_, i) => ({
      x: Math.random(),
      delay: VICTORY.land + Math.random() * 1600,
      speed: 0.12 + Math.random() * 0.16,
      sway: Math.random() * Math.PI * 2,
      color: ['#ffd23f', '#ffffff', color, '#ff7aa8', '#7fd4ff'][i % 5],
      size: 5 + Math.random() * 6,
    }))

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5)
      canvas.width = Math.round(canvas.clientWidth * dpr)
      canvas.height = Math.round(canvas.clientHeight * dpr)
    }
    resize()
    const observer = new ResizeObserver(resize)
    observer.observe(canvas)

    const draw = (now: number) => {
      const t = now - start
      const W = canvas.width
      const H = canvas.height
      const portrait = H > W
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      drawBackdrop(ctx, W, H, t, color)

      const floorY = H * (portrait ? (W < 600 ? 0.5 : 0.66) : 0.72)
      drawFloor(ctx, W, H, floorY)
      const wellX = W * (portrait ? 0.73 : 0.5)
      const u = wellX / W
      const horizonAt = floorY - 2 * u * (1 - u) * H * 0.08
      const R = Math.min(W, H)
      const rx = R * 0.15
      const well: Well = { x: wellX, rx, ry: rx * 0.32, top: horizonAt + H * 0.03 - rx * 0.85, base: horizonAt + H * 0.03 }
      drawWellBack(ctx, well)

      const k = Math.min(H * (portrait ? 0.22 : 0.3), portrait ? W * 0.32 : Infinity) / 64
      const lStats = FIGHTER_STATS[loser]
      const lk = k * 0.6
      const fall = clamp01((t - VICTORY.fall) / VICTORY.fallMs)
      const standY = well.top - well.ry * 0.75 - (lStats.height / 2) * lk
      if (fall < 1) {
        const teeter = t > VICTORY.teeter && t < VICTORY.fall
        const pose: RigPose = { ...restPose(loser, teeter || fall > 0 ? 'scared' : 'hurt'), bandages: 5, sweat: true }
        let x = well.x - well.rx * 0.15
        let y = standY
        let rot = 0
        let scale = lk
        if (teeter) {
          const wob = Math.sin((t - VICTORY.teeter) / 70)
          rot = 0.2 + wob * 0.14
          pose.hands = [
            { x: -lStats.width * 0.75, y: -lStats.height * 0.45 + wob * 6 },
            { x: lStats.width * 0.65, y: -lStats.height * 0.5 - wob * 6 },
          ]
        }
        if (fall > 0) {
          const f = easeInCubic(fall)
          const hopUp = Math.sin(Math.min(1, fall * 3) * Math.PI) * well.rx * 0.25
          x = well.x - well.rx * 0.15 + well.rx * 0.15 * f
          y = standY - hopUp + f * (well.rx * 2.6)
          rot = 0.3 + f * 6
          scale = lk * (1 - f * 0.6)
          pose.hands = [
            { x: -lStats.width * 0.6, y: -lStats.height * 0.72 },
            { x: lStats.width * 0.6, y: -lStats.height * 0.72 },
          ]
        }
        ctx.save()
        ctx.beginPath()
        ctx.rect(0, 0, W, well.top)
        ctx.moveTo(well.x + well.rx, well.top)
        ctx.ellipse(well.x, well.top, well.rx, well.ry, 0, 0, Math.PI)
        ctx.closePath()
        ctx.clip()
        ctx.translate(x, y)
        ctx.rotate(rot)
        ctx.scale(-scale, scale)
        drawRig(ctx, loser, pose, now)
        ctx.restore()
        if (fall > 0.05 && fall < 0.95) {
          ctx.save()
          ctx.globalAlpha = Math.min(1, (1 - fall) * 2)
          ctx.font = `${Math.round(H * 0.045)}px Chewy, cursive`
          ctx.fillStyle = '#ffffff'
          ctx.strokeStyle = '#2b2b2b'
          ctx.lineWidth = H * 0.008
          ctx.textAlign = 'center'
          const ay = well.top - well.rx * 2.5 - fall * H * 0.03
          ctx.strokeText(tr('over.scream'), well.x + well.rx * 1.2, ay)
          ctx.fillText(tr('over.scream'), well.x + well.rx * 1.2, ay)
          ctx.restore()
        }
      }
      drawWellFront(ctx, well)
      const splash = t - (VICTORY.fall + VICTORY.fallMs)
      if (splash > 0 && splash < 900) drawSplash(ctx, well, splash / 900, H)

      const wStats = FIGHTER_STATS[winner]
      const wx = W * (portrait ? 0.28 : 0.26)
      const groundY = floorY + H * 0.04
      const land = clamp01(t / VICTORY.land)
      const drop = (1 - easeOutCubic(land)) * H * 0.9
      const since = t - VICTORY.land
      const squash = since > 0 && since < 220 ? Math.sin((since / 220) * Math.PI) : 0
      const hop = since > 900 ? Math.abs(Math.sin((since - 900) / 260)) : 0
      const pose: RigPose = { ...restPose(winner, since > 200 ? 'happy' : 'effort'), bandages: 1 }
      if (since > 900) {
        pose.hands = [
          { x: -wStats.width * 0.6, y: -wStats.height * 0.68 - hop * 6 },
          { x: wStats.width * 0.58, y: -wStats.height * 0.72 - hop * 6 },
        ]
      } else if (since > 200) {
        pose.hands = [
          { x: -wStats.width * 0.66, y: wStats.height * 0.02 },
          { x: wStats.width * 0.5, y: -wStats.height * 0.66 },
        ]
      }
      pose.sx = 1 + squash * 0.25
      pose.sy = 1 - squash * 0.22
      ctx.fillStyle = 'rgba(0,0,0,0.25)'
      ctx.beginPath()
      ctx.ellipse(wx, groundY, wStats.width * k * 0.6 * (1 - hop * 0.2), H * 0.018, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.save()
      ctx.translate(wx, groundY - (wStats.height / 2) * k - drop - hop * H * 0.06)
      ctx.scale(k, k)
      drawRig(ctx, winner, pose, now)
      ctx.restore()

      for (const c of confetti) {
        const ct = (t - c.delay) / 1000
        if (ct < 0) continue
        const y = (ct * c.speed * H) % (H * 1.1) - H * 0.05
        const x = c.x * W + Math.sin(ct * 2 + c.sway) * W * 0.02
        ctx.save()
        ctx.translate(x, y)
        ctx.rotate(ct * 4 + c.sway)
        ctx.fillStyle = c.color
        ctx.fillRect(-c.size, -c.size * 0.4, c.size * 2, c.size * 0.8)
        ctx.restore()
      }

      frame = requestAnimationFrame(draw)
    }
    frame = requestAnimationFrame(draw)
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
    }
  }, [winner, loser, color])

  return <canvas ref={canvasRef} className="victory-canvas" />
}

function drawBackdrop(ctx: CanvasRenderingContext2D, W: number, H: number, t: number, color: string) {
  const g = ctx.createRadialGradient(W * 0.38, H * 0.55, 0, W * 0.38, H * 0.55, Math.max(W, H) * 0.8)
  g.addColorStop(0, '#fff6d8')
  g.addColorStop(0.35, color)
  g.addColorStop(1, '#1b1530')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, W, H)
  ctx.save()
  ctx.translate(W * 0.38, H * 0.55)
  ctx.rotate(t / 9000)
  ctx.fillStyle = 'rgba(255,255,255,0.09)'
  const R = Math.max(W, H)
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.lineTo(Math.cos(a) * R, Math.sin(a) * R)
    ctx.lineTo(Math.cos(a + 0.18) * R, Math.sin(a + 0.18) * R)
    ctx.closePath()
    ctx.fill()
  }
  ctx.restore()
}

function drawFloor(ctx: CanvasRenderingContext2D, W: number, H: number, y: number) {
  ctx.fillStyle = '#fdfbf4'
  ctx.beginPath()
  ctx.moveTo(0, y)
  ctx.quadraticCurveTo(W / 2, y - H * 0.08, W, y)
  ctx.lineTo(W, H)
  ctx.lineTo(0, H)
  ctx.closePath()
  ctx.fill()
  ctx.save()
  ctx.clip()
  ctx.strokeStyle = 'rgba(110,140,210,0.4)'
  ctx.lineWidth = 1.5
  for (let ly = y - H * 0.08; ly < H; ly += H * 0.03) {
    ctx.beginPath()
    ctx.moveTo(0, ly)
    ctx.lineTo(W, ly)
    ctx.stroke()
  }
  ctx.restore()
  ctx.strokeStyle = '#2b2b2b'
  ctx.lineWidth = Math.max(3, H * 0.006)
  ctx.beginPath()
  ctx.moveTo(0, y)
  ctx.quadraticCurveTo(W / 2, y - H * 0.08, W, y)
  ctx.stroke()
}

interface Well {
  x: number
  rx: number
  ry: number
  top: number
  base: number
}

const STONE = '#b9b2a5'
const STONE_DARK = '#8c8478'
const WOOD = '#8b5a2b'
const WOOD_DARK = '#5e3a17'
const INK = '#2b2b2b'

function line(ctx: CanvasRenderingContext2D, w: number) {
  ctx.strokeStyle = INK
  ctx.lineWidth = w
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
}

function drawWellBack(ctx: CanvasRenderingContext2D, w: Well) {
  const lw = Math.max(2, w.rx * 0.035)
  const postW = w.rx * 0.14
  const roofY = w.top - w.rx * 2.15
  const ro = w.rx * 1.12

  ctx.fillStyle = 'rgba(0,0,0,0.22)'
  ctx.beginPath()
  ctx.ellipse(w.x, w.base + w.ry * 0.4, ro * 1.15, w.ry * 1.2, 0, 0, Math.PI * 2)
  ctx.fill()

  for (const side of [-1, 1]) {
    const px = w.x + side * w.rx * 1.0 - postW / 2
    const g = ctx.createLinearGradient(px, 0, px + postW, 0)
    g.addColorStop(0, WOOD)
    g.addColorStop(1, WOOD_DARK)
    ctx.fillStyle = g
    ctx.fillRect(px, roofY, postW, w.top - roofY + w.ry * 0.3)
    line(ctx, lw)
    ctx.strokeRect(px, roofY, postW, w.top - roofY + w.ry * 0.3)
    ctx.lineWidth = lw * 0.5
    ctx.beginPath()
    ctx.moveTo(px + postW * 0.4, roofY + w.rx * 0.3)
    ctx.lineTo(px + postW * 0.45, roofY + w.rx * 0.9)
    ctx.stroke()
  }

  const axleY = roofY + w.rx * 0.28
  ctx.fillStyle = WOOD_DARK
  ctx.fillRect(w.x - w.rx * 1.05, axleY - postW * 0.35, w.rx * 2.1, postW * 0.7)
  line(ctx, lw)
  ctx.strokeRect(w.x - w.rx * 1.05, axleY - postW * 0.35, w.rx * 2.1, postW * 0.7)
  ctx.beginPath()
  ctx.moveTo(w.x + w.rx * 1.08, axleY)
  ctx.lineTo(w.x + w.rx * 1.3, axleY)
  ctx.lineTo(w.x + w.rx * 1.3, axleY + w.rx * 0.28)
  ctx.lineTo(w.x + w.rx * 1.42, axleY + w.rx * 0.28)
  ctx.stroke()
  ctx.strokeStyle = '#d8b878'
  ctx.lineWidth = lw * 1.2
  for (let i = -3; i <= 3; i++) {
    ctx.beginPath()
    ctx.moveTo(w.x - w.rx * 0.45 + i * w.rx * 0.05, axleY - postW * 0.32)
    ctx.lineTo(w.x - w.rx * 0.42 + i * w.rx * 0.05, axleY + postW * 0.32)
    ctx.stroke()
  }

  const peakY = roofY - w.rx * 0.75
  const eave = w.rx * 1.45
  ctx.beginPath()
  ctx.moveTo(w.x - eave, roofY + w.rx * 0.12)
  ctx.lineTo(w.x, peakY)
  ctx.lineTo(w.x + eave, roofY + w.rx * 0.12)
  ctx.closePath()
  const rg = ctx.createLinearGradient(0, peakY, 0, roofY)
  rg.addColorStop(0, '#c0503a')
  rg.addColorStop(1, '#8e3324')
  ctx.fillStyle = rg
  ctx.fill()
  line(ctx, lw * 1.3)
  ctx.stroke()
  ctx.save()
  ctx.clip()
  ctx.strokeStyle = 'rgba(43,43,43,0.45)'
  ctx.lineWidth = lw * 0.7
  for (let i = 1; i < 4; i++) {
    const y = peakY + ((roofY + w.rx * 0.12 - peakY) * i) / 4
    ctx.beginPath()
    ctx.moveTo(w.x - eave, y)
    ctx.lineTo(w.x + eave, y)
    ctx.stroke()
    for (let j = -6; j <= 6; j++) {
      const x = w.x + j * w.rx * 0.24 + (i % 2) * w.rx * 0.12
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(x, y - (roofY - peakY) / 4)
      ctx.stroke()
    }
  }
  ctx.restore()

  ctx.fillStyle = STONE
  ctx.beginPath()
  ctx.ellipse(w.x, w.top, ro, w.ry * 1.18, 0, 0, Math.PI * 2)
  ctx.fill()
  line(ctx, lw)
  ctx.stroke()
  const hole = ctx.createLinearGradient(0, w.top - w.ry, 0, w.top + w.ry)
  hole.addColorStop(0, '#4a443c')
  hole.addColorStop(0.45, '#14110e')
  hole.addColorStop(1, '#000000')
  ctx.fillStyle = hole
  ctx.beginPath()
  ctx.ellipse(w.x, w.top, w.rx, w.ry, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = 'rgba(120,170,220,0.35)'
  ctx.beginPath()
  ctx.ellipse(w.x + w.rx * 0.1, w.top + w.ry * 0.45, w.rx * 0.3, w.ry * 0.16, 0, 0, Math.PI * 2)
  ctx.fill()
  stoneJoints(ctx, w, Math.PI, Math.PI * 2, lw)
}

function stoneJoints(ctx: CanvasRenderingContext2D, w: Well, from: number, to: number, lw: number) {
  const ro = w.rx * 1.12
  ctx.strokeStyle = 'rgba(43,43,43,0.55)'
  ctx.lineWidth = lw * 0.7
  for (let a = from; a <= to + 1e-6; a += Math.PI / 7) {
    ctx.beginPath()
    ctx.moveTo(w.x + Math.cos(a) * w.rx, w.top + Math.sin(a) * w.ry)
    ctx.lineTo(w.x + Math.cos(a) * ro, w.top + Math.sin(a) * w.ry * 1.18)
    ctx.stroke()
  }
}

function drawWellFront(ctx: CanvasRenderingContext2D, w: Well) {
  const lw = Math.max(2, w.rx * 0.035)
  const ro = w.rx * 1.12
  const ryo = w.ry * 1.18

  const wall = new Path2D()
  wall.moveTo(w.x + ro, w.top)
  wall.lineTo(w.x + ro, w.base)
  wall.ellipse(w.x, w.base, ro, ryo, 0, 0, Math.PI)
  wall.lineTo(w.x - ro, w.top)
  wall.ellipse(w.x, w.top, ro, ryo, 0, Math.PI, 0, true)
  wall.closePath()
  const g = ctx.createLinearGradient(w.x - ro, 0, w.x + ro, 0)
  g.addColorStop(0, STONE_DARK)
  g.addColorStop(0.35, STONE)
  g.addColorStop(0.7, STONE)
  g.addColorStop(1, '#6f685d')
  ctx.fillStyle = g
  ctx.fill(wall)
  ctx.save()
  ctx.clip(wall)
  const rows = 4
  const h = w.base - w.top
  ctx.strokeStyle = 'rgba(43,43,43,0.5)'
  ctx.lineWidth = lw * 0.8
  for (let r = 1; r <= rows; r++) {
    const y = w.top + (h * r) / rows
    ctx.beginPath()
    ctx.ellipse(w.x, y, ro, ryo, 0, 0, Math.PI)
    ctx.stroke()
  }
  for (let r = 0; r < rows + 1; r++) {
    const y0 = w.top + (h * r) / rows
    for (let i = 0; i < 6; i++) {
      const a = ((i + (r % 2) * 0.5 + 0.5) / 6) * Math.PI
      const x = w.x + Math.cos(a) * ro
      const y = y0 + Math.sin(a) * ryo
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(x, y + h / rows)
      ctx.stroke()
    }
  }
  ctx.fillStyle = 'rgba(88,150,70,0.75)'
  for (const [a, dy, s] of [
    [0.3, 0.92, 1],
    [0.75, 0.96, 0.8],
    [2.6, 0.9, 1.2],
  ]) {
    ctx.beginPath()
    ctx.ellipse(w.x + Math.cos(a) * ro * 0.9, w.top + h * dy + Math.sin(a) * ryo, w.rx * 0.16 * s, w.rx * 0.07 * s, 0, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
  line(ctx, lw)
  ctx.stroke(wall)

  ctx.beginPath()
  ctx.ellipse(w.x, w.top, ro, ryo, 0, 0, Math.PI)
  ctx.ellipse(w.x, w.top, w.rx, w.ry, 0, Math.PI, 0, true)
  ctx.closePath()
  ctx.fillStyle = '#cfc8bb'
  ctx.fill()
  line(ctx, lw)
  ctx.stroke()
  stoneJoints(ctx, w, 0, Math.PI, lw)

  const bx = w.x - w.rx * 0.82
  const by = w.top + w.ry * 0.55
  const bw = w.rx * 0.34
  const bh = w.rx * 0.3
  const axleY = w.top - w.rx * 2.15 + w.rx * 0.28
  ctx.strokeStyle = '#d8b878'
  ctx.lineWidth = lw * 1.1
  ctx.beginPath()
  ctx.moveTo(w.x - w.rx * 0.45, axleY)
  ctx.quadraticCurveTo(bx + bw * 0.2, (axleY + by) / 2, bx, by - bh * 1.15)
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(bx - bw / 2, by - bh)
  ctx.lineTo(bx + bw / 2, by - bh)
  ctx.lineTo(bx + bw * 0.4, by)
  ctx.lineTo(bx - bw * 0.4, by)
  ctx.closePath()
  ctx.fillStyle = WOOD
  ctx.fill()
  line(ctx, lw)
  ctx.stroke()
  ctx.strokeStyle = '#555'
  ctx.lineWidth = lw
  for (const k of [0.3, 0.75]) {
    ctx.beginPath()
    ctx.moveTo(bx - bw * (0.5 - k * 0.1), by - bh * (1 - k))
    ctx.lineTo(bx + bw * (0.5 - k * 0.1), by - bh * (1 - k))
    ctx.stroke()
  }
  line(ctx, lw * 0.8)
  ctx.beginPath()
  ctx.arc(bx, by - bh, bw * 0.45, Math.PI, 0)
  ctx.stroke()
}

function drawSplash(ctx: CanvasRenderingContext2D, w: Well, p: number, H: number) {
  ctx.save()
  ctx.globalAlpha = 1 - p
  for (let i = 0; i < 9; i++) {
    const a = -Math.PI / 2 + (i - 4) * 0.22
    const v = w.rx * (1.6 + (i % 3) * 0.4)
    const x = w.x + Math.cos(a) * v * p
    const y = w.top + Math.sin(a) * v * p + p * p * H * 0.25
    ctx.fillStyle = '#8fd3ff'
    ctx.strokeStyle = INK
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.ellipse(x, y, w.rx * 0.05, w.rx * 0.07, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
  }
  ctx.font = `${Math.round(H * 0.05)}px Chewy, cursive`
  ctx.textAlign = 'center'
  ctx.fillStyle = '#8fd3ff'
  ctx.strokeStyle = INK
  ctx.lineWidth = H * 0.008
  ctx.strokeText('PLOUF !', w.x, w.top - w.rx * 2.6 - p * H * 0.04)
  ctx.fillText('PLOUF !', w.x, w.top - w.rx * 2.6 - p * H * 0.04)
  ctx.restore()
}
