import { MAPS, type MapId } from '../../../shared/rules'
import { PAPER, drawArenaBackdrop, drawSeyesPage } from './doodles'
import { between, createRng, type Rng } from './rng'
import { INK, ellipsePoints, makeCanvas, rectPoints, sketchLine, sketchShape, tracePath, wobble, type Point } from './sketch'
import { labelMap } from '../i18n'

const HAND = "'Patrick Hand', 'Comic Sans MS', cursive"
const TITLE = "'Chewy', 'Comic Sans MS', cursive"
const RED_PEN = '#d32f2f'
const BLUE_INK = '#1f3f9a'

export const MAP_LABEL: Record<MapId, string> = labelMap(MAPS, (m) => `map.${m}`)

export function drawMapBackdrop(map: MapId, width: number, height: number, horizon: number): HTMLCanvasElement {
  if (map === 'controle') return drawFailedTest(width, height, horizon)
  if (map === 'dessin') return drawKidDrawing(width, height, horizon)
  if (map === 'mer') return drawSea(width, height, horizon)
  return drawArenaBackdrop(width, height, horizon)
}

function layer(width: number, height: number) {
  const canvas = makeCanvas(width, height)
  const ctx = canvas.getContext('2d')!
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  return { canvas, ctx }
}

function stamp(target: HTMLCanvasElement, source: HTMLCanvasElement, alpha: number) {
  const ctx = target.getContext('2d')!
  ctx.save()
  ctx.globalAlpha = alpha
  ctx.drawImage(source, 0, 0)
  ctx.restore()
}

function write(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  size: number,
  color: string,
  opts: { font?: string; rot?: number; align?: CanvasTextAlign } = {},
) {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(opts.rot ?? 0)
  ctx.font = `${size}px ${opts.font ?? HAND}`
  ctx.textAlign = opts.align ?? 'left'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = color
  ctx.fillText(text, 0, 0)
  ctx.restore()
}

function drawFailedTest(width: number, height: number, horizon: number) {
  const page = drawSeyesPage(width, height, { margin: 150 })
  const { canvas, ctx } = layer(width, height)
  const rng = createRng(2020)

  const gx = 1430
  const gy = 620
  write(ctx, '0/20', gx, gy, 180, RED_PEN, { font: TITLE, align: 'center', rot: -0.12 })
  sketchShape(ctx, ellipsePoints(gx, gy + 6, 220, 128, 26), rng, { stroke: RED_PEN, width: 7, amp: 5 })
  sketchShape(ctx, ellipsePoints(gx + 4, gy + 2, 232, 138, 26), rng, { stroke: RED_PEN, width: 3, amp: 6 })

  const scribble: Point[] = []
  for (let i = 0; i < 9; i++) scribble.push([620 + i * 26 + between(rng, -6, 6), i % 2 ? 470 : 540])
  sketchLine(ctx, scribble, rng, BLUE_INK, 5, 2)
  sketchLine(
    ctx,
    [
      [600, 520],
      [880, 490],
    ],
    rng,
    RED_PEN,
    5,
    2,
  )

  const coffee = (x: number, y: number, r: number) => {
    sketchShape(ctx, ellipsePoints(x, y, r, r * 0.9, 22), rng, {
      fill: 'rgba(150, 100, 50, 0.16)',
      stroke: 'rgba(130, 85, 40, 0.38)',
      width: 4,
      amp: 4,
    })
    sketchShape(ctx, ellipsePoints(x + 4, y - 2, r * 0.82, r * 0.74, 22), rng, { stroke: 'rgba(130, 85, 40, 0.2)', width: 3, amp: 3 })
  }
  coffee(760, horizon + 150, 84)
  sketchShape(ctx, ellipsePoints(880, horizon + 210, 14, 11, 10), rng, { fill: 'rgba(150, 100, 50, 0.22)', stroke: 'rgba(130, 85, 40, 0.3)', width: 2 })

  stamp(page, canvas, 0.6)
  return page
}

function crayonFill(ctx: CanvasRenderingContext2D, rng: Rng, shape: Point[], color: string, density = 7, angle = -0.6) {
  ctx.save()
  tracePath(ctx, wobble(shape, rng, 2), true)
  ctx.clip()
  const xs = shape.map((p) => p[0])
  const ys = shape.map((p) => p[1])
  const minX = Math.min(...xs) - 40
  const maxX = Math.max(...xs) + 40
  const minY = Math.min(...ys) - 40
  const maxY = Math.max(...ys) + 40
  const span = maxX - minX + maxY - minY
  ctx.strokeStyle = color
  ctx.lineCap = 'round'
  const dx = Math.cos(angle)
  const dy = Math.sin(angle)
  for (let d = -span; d < span; d += density) {
    ctx.globalAlpha = between(rng, 0.45, 0.85)
    ctx.lineWidth = between(rng, 3, 7)
    const ox = minX + (maxX - minX) / 2 + d * -dy
    const oy = minY + (maxY - minY) / 2 + d * dx
    ctx.beginPath()
    ctx.moveTo(ox - dx * span + between(rng, -6, 6), oy - dy * span)
    ctx.lineTo(ox + dx * span, oy + dy * span + between(rng, -6, 6))
    ctx.stroke()
  }
  ctx.restore()
}

function crayonLine(ctx: CanvasRenderingContext2D, rng: Rng, pts: Point[], color: string, width = 7, closed = false) {
  ctx.save()
  ctx.strokeStyle = color
  for (let pass = 0; pass < 3; pass++) {
    ctx.globalAlpha = pass === 0 ? 0.9 : 0.45
    ctx.lineWidth = width * (pass === 0 ? 1 : 0.6)
    tracePath(ctx, wobble(pts, rng, 3, closed, 18), closed)
    ctx.stroke()
  }
  ctx.restore()
}

function drawKidDrawing(width: number, height: number, horizon: number) {
  const page = makeCanvas(width, height)
  const base = page.getContext('2d')!
  base.fillStyle = PAPER
  base.fillRect(0, 0, width, height)
  const grain = createRng(9)
  for (let i = 0; i < 2600; i++) {
    base.fillStyle = `rgba(120, 100, 70, ${between(grain, 0.02, 0.06)})`
    base.fillRect(between(grain, 0, width), between(grain, 0, height), 2, 2)
  }

  const { canvas, ctx } = layer(width, height)
  const rng = createRng(611)
  const ground = horizon + 90

  crayonFill(ctx, rng, rectPoints(-20, -20, width + 40, 360), '#4aa3f0', 9, -0.3)
  crayonFill(ctx, rng, rectPoints(-20, ground, width + 40, height - ground + 20), '#58b84a', 8, -1.1)
  crayonLine(
    ctx,
    rng,
    [
      [0, ground],
      [width * 0.3, ground - 8],
      [width * 0.6, ground + 6],
      [width, ground - 4],
    ],
    '#2e7d32',
    6,
  )

  const sun: Point = [560, 470]
  crayonFill(ctx, rng, ellipsePoints(sun[0], sun[1], 80, 80, 20), '#ffd23f', 6, 0.4)
  crayonLine(ctx, rng, ellipsePoints(sun[0], sun[1], 80, 80, 20), '#f39c12', 6, true)
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2
    crayonLine(
      ctx,
      rng,
      [
        [sun[0] + Math.cos(a) * 102, sun[1] + Math.sin(a) * 102],
        [sun[0] + Math.cos(a) * 150, sun[1] + Math.sin(a) * 150],
      ],
      '#f39c12',
      7,
    )
  }
  ctx.fillStyle = INK
  for (const dx of [-26, 26]) {
    ctx.beginPath()
    ctx.arc(sun[0] + dx, sun[1] - 16, 8, 0, Math.PI * 2)
    ctx.fill()
  }
  crayonLine(
    ctx,
    rng,
    [
      [sun[0] - 38, sun[1] + 16],
      [sun[0], sun[1] + 44],
      [sun[0] + 38, sun[1] + 16],
    ],
    INK,
    5,
  )

  for (const [cx, cy, s] of [
    [930, 420, 0.8],
    [1700, 430, 0.75],
    [240, 300, 0.8],
    [2000, 280, 0.8],
  ] as const) {
    const puffs: Point[] = [
      [-70, 0],
      [-20, -30],
      [40, -20],
      [80, 6],
      [10, 18],
    ]
    for (const [dx, dy] of puffs) crayonLine(ctx, rng, ellipsePoints(cx + dx * s, cy + dy * s, 52 * s, 40 * s, 14), '#90caf9', 5, true)
  }

  const hx = 1290
  const hw = 300
  const hh = 230
  const top = ground - hh
  crayonFill(ctx, rng, rectPoints(hx, top, hw, hh), '#ff9f43', 8, -0.9)
  crayonLine(ctx, rng, rectPoints(hx, top, hw, hh), '#c0392b', 7, true)
  const roof: Point[] = [
    [hx - 40, top + 6],
    [hx + hw / 2, top - 160],
    [hx + hw + 40, top + 6],
  ]
  crayonFill(ctx, rng, roof, '#e53935', 7, 0.5)
  crayonLine(ctx, rng, roof, '#8e1b1b', 7, true)
  crayonFill(ctx, rng, rectPoints(hx + 220, top - 132, 40, 80), '#8d6e63', 6, 0)
  crayonLine(ctx, rng, rectPoints(hx + 220, top - 132, 40, 80), '#4e342e', 6, true)
  for (let i = 0; i < 3; i++) crayonLine(ctx, rng, ellipsePoints(hx + 256 + i * 24, top - 170 - i * 40, 18 + i * 6, 14 + i * 4, 10), '#9e9e9e', 5, true)
  crayonFill(ctx, rng, rectPoints(hx + 118, ground - 130, 64, 130), '#795548', 6, 1.1)
  crayonLine(ctx, rng, rectPoints(hx + 118, ground - 130, 64, 130), '#3e2723', 6, true)
  ctx.fillStyle = '#ffd23f'
  ctx.beginPath()
  ctx.arc(hx + 168, ground - 64, 7, 0, Math.PI * 2)
  ctx.fill()
  for (const wx of [hx + 30, hx + 210]) {
    crayonFill(ctx, rng, rectPoints(wx, top + 44, 60, 60), '#81d4fa', 6, 0.8)
    crayonLine(ctx, rng, rectPoints(wx, top + 44, 60, 60), '#1565c0', 6, true)
    crayonLine(
      ctx,
      rng,
      [
        [wx + 30, top + 44],
        [wx + 30, top + 104],
      ],
      '#1565c0',
      5,
    )
    crayonLine(
      ctx,
      rng,
      [
        [wx, top + 74],
        [wx + 60, top + 74],
      ],
      '#1565c0',
      5,
    )
  }

  const person = (x: number, color: string, hair: string, dress: boolean) => {
    const headY = ground - 250
    crayonFill(ctx, rng, ellipsePoints(x, headY, 36, 40, 14), '#ffe0b2', 6, 0.2)
    crayonLine(ctx, rng, ellipsePoints(x, headY, 38, 42, 14), INK, 6, true)
    for (let i = -3; i <= 3; i++)
      crayonLine(
        ctx,
        rng,
        [
          [x + i * 10, headY - 38],
          [x + i * 13, headY - 62 + Math.abs(i) * 4],
        ],
        hair,
        6,
      )
    ctx.fillStyle = INK
    for (const dx of [-13, 13]) {
      ctx.beginPath()
      ctx.arc(x + dx, headY - 6, 5, 0, Math.PI * 2)
      ctx.fill()
    }
    crayonLine(
      ctx,
      rng,
      [
        [x - 17, headY + 13],
        [x, headY + 24],
        [x + 17, headY + 13],
      ],
      '#c62828',
      5,
    )
    const body: Point[] = dress
      ? [
          [x, headY + 42],
          [x + 56, ground - 60],
          [x - 56, ground - 60],
        ]
      : [
          [x - 28, headY + 42],
          [x + 28, headY + 42],
          [x + 28, ground - 66],
          [x - 28, ground - 66],
        ]
    crayonFill(ctx, rng, body, color, 7, -0.5)
    crayonLine(ctx, rng, body, shadeHex(color), 6, true)
    crayonLine(
      ctx,
      rng,
      [
        [x - 16, ground - 62],
        [x - 22, ground + 4],
      ],
      INK,
      6,
    )
    crayonLine(
      ctx,
      rng,
      [
        [x + 16, ground - 62],
        [x + 22, ground + 4],
      ],
      INK,
      6,
    )
    return headY + 76
  }
  const leftX = 860
  const rightX = 1040
  const armY = person(leftX, '#ab47bc', '#6d4c41', true)
  person(rightX, '#42a5f5', '#fbc02d', false)
  crayonLine(
    ctx,
    rng,
    [
      [leftX - 28, armY],
      [leftX - 76, armY + 56],
    ],
    INK,
    6,
  )
  crayonLine(
    ctx,
    rng,
    [
      [leftX + 28, armY],
      [(leftX + rightX) / 2, armY + 36],
      [rightX - 28, armY],
    ],
    INK,
    6,
  )
  crayonLine(
    ctx,
    rng,
    [
      [rightX + 28, armY],
      [rightX + 76, armY + 56],
    ],
    INK,
    6,
  )
  const heart: Point[] = Array.from({ length: 20 }, (_, i): Point => {
    const t = (i / 20) * Math.PI * 2
    return [(leftX + rightX) / 2 + 24 * Math.sin(t) ** 3, ground - 380 - (19 * Math.cos(t) - 7 * Math.cos(2 * t) - 3 * Math.cos(3 * t) - Math.cos(4 * t))]
  })
  crayonFill(ctx, rng, heart, '#e91e63', 5, 0.3)

  const flowers: [number, string][] = [
    [620, '#ff7aa8'],
    [700, '#ffd23f'],
    [1180, '#ff7aa8'],
    [1680, '#ffd23f'],
    [1760, '#ff7aa8'],
    [380, '#ffd23f'],
    [1960, '#ff7aa8'],
  ]
  for (const [fx, color] of flowers) {
    const fy = ground + 110 + between(rng, -10, 20)
    crayonLine(
      ctx,
      rng,
      [
        [fx, fy],
        [fx, fy - 64],
      ],
      '#2e7d32',
      5,
    )
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2
      crayonFill(ctx, rng, ellipsePoints(fx + Math.cos(a) * 16, fy - 80 + Math.sin(a) * 16, 13, 13, 10), color, 5, 0.7)
    }
    crayonFill(ctx, rng, ellipsePoints(fx, fy - 80, 9, 9, 8), '#ff9800', 4, 0)
  }

  write(ctx, 'POUR MAMAN', width / 2 + 120, 390, 64, '#e91e63', { font: TITLE, align: 'center', rot: -0.04 })
  write(ctx, 'Léa, 6 ans', 1480, ground + 150, 48, '#7e57c2', { font: TITLE, align: 'center', rot: 0.05 })

  stamp(page, canvas, 0.6)
  return page
}

function shadeHex(hex: string) {
  const n = parseInt(hex.slice(1), 16)
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(v * 0.6))
  return `rgb(${c[0]}, ${c[1]}, ${c[2]})`
}

function drawSea(width: number, height: number, horizon: number) {
  const page = drawSeyesPage(width, height, { margin: 150 })
  const { canvas, ctx } = layer(width, height)
  const rng = createRng(4242)
  const sea = horizon - 170

  const ox = 1460
  const oy = sea - 80
  const purple = '#c58ae0'
  sketchShape(ctx, ellipsePoints(ox, oy + 10, 135, 150, 22), rng, { fill: purple, stroke: INK, width: 5, amp: 2 })
  for (const dx of [-48, 48]) {
    sketchShape(ctx, ellipsePoints(ox + dx, oy - 20, 26, 30, 14), rng, { fill: '#ffffff', stroke: INK, width: 4 })
    ctx.fillStyle = INK
    ctx.beginPath()
    ctx.arc(ox + dx * 0.86, oy - 14, 11, 0, Math.PI * 2)
    ctx.fill()
  }
  sketchLine(
    ctx,
    [
      [ox - 28, oy + 36],
      [ox, oy + 50],
      [ox + 28, oy + 36],
    ],
    rng,
    INK,
    4,
  )

  const surface: Point[] = [
    [-20, height + 20],
    [-20, sea],
  ]
  for (let x = 0; x <= width + 80; x += 80) surface.push([x, sea + Math.sin(x / 80) * 8])
  surface.push([width + 20, height + 20])
  sketchShape(ctx, surface, rng, { fill: '#cfe8fa', stroke: '#4f8fcf', width: 5, amp: 2 })

  for (const side of [-1, 1]) {
    const arm: Point[] = [
      [ox + side * 150, sea + 6],
      [ox + side * 200, sea - 70],
      [ox + side * 260, sea - 110],
      [ox + side * 300, sea - 80],
    ]
    sketchLine(ctx, arm, rng, INK, 28, 1.5)
    sketchLine(ctx, arm, rng, purple, 20, 1.5)
  }

  for (const [x, y] of [
    [620, sea + 120],
    [1000, sea + 260],
    [1700, sea + 140],
    [820, sea + 330],
    [1380, sea + 300],
  ]) {
    sketchLine(
      ctx,
      [
        [x, y],
        [x + 24, y - 14],
        [x + 50, y - 14],
        [x + 74, y],
      ],
      rng,
      '#7fb3e0',
      4,
      1.2,
    )
  }

  const bx = 700
  sketchLine(
    ctx,
    [
      [bx, sea - 40],
      [bx, sea - 290],
    ],
    rng,
    '#6d4c41',
    6,
  )
  sketchShape(
    ctx,
    [
      [bx + 8, sea - 280],
      [bx + 160, sea - 70],
      [bx + 8, sea - 70],
    ],
    rng,
    { fill: '#ffffff', stroke: INK, width: 4 },
  )
  sketchShape(
    ctx,
    [
      [bx - 150, sea - 44],
      [bx + 160, sea - 44],
      [bx + 112, sea + 16],
      [bx - 112, sea + 16],
    ],
    rng,
    { fill: '#e07a6a', stroke: INK, width: 5 },
  )

  const fish = (x: number, y: number, s: number, color: string, dir: 1 | -1) => {
    sketchShape(
      ctx,
      [
        [x - dir * 40 * s, y],
        [x - dir * 78 * s, y - 26 * s],
        [x - dir * 78 * s, y + 26 * s],
      ],
      rng,
      { fill: color, stroke: INK, width: 3 },
    )
    sketchShape(ctx, ellipsePoints(x, y, 50 * s, 28 * s, 16), rng, { fill: color, stroke: INK, width: 3 })
    ctx.fillStyle = INK
    ctx.beginPath()
    ctx.arc(x + dir * 24 * s, y - 6 * s, 4.5 * s, 0, Math.PI * 2)
    ctx.fill()
  }
  fish(760, sea + 230, 0.9, '#ffc78a', 1)
  fish(1180, sea + 380, 0.9, '#ffe38a', -1)
  fish(1640, sea + 300, 0.8, '#ffb3c8', -1)

  stamp(page, canvas, 0.5)
  return page
}
