import type { Zone } from '../game/content'
import { clamp } from '../game/model'
import { breathFan } from '../game/skirmish'
import { STARFALL_RADIUS } from '../game/wilderness'
import { canvas, oval, rect, stamp, type Brush } from './art'

const tau = Math.PI * 2, radius = 40, center = radius + 2, size = center * 2 + 1
const ink = '#34152b', red = '#ff3422', gold = '#ffb335', white = '#fff6c6'
const palette = { k: ink, r: red, g: gold, w: white, d: '#6b2b36', b: '#be5630', s: '#9a8ca4', p: '#c664ff' }
const sprites = new Map<string, HTMLCanvasElement>()

// The countdown and the interior art advance independently. Share the same
// small nearest-neighbour cels across attackers, zoom levels and blast sizes.
function sprite(key: string, paint: (g: Brush) => void) {
  let art = sprites.get(key)
  if (!art) {
    const tile = canvas(size, size)
    tile.translate(center, center)
    paint(tile)
    sprites.set(key, art = tile.canvas)
  }
  return art
}

// As on the dive, four clockwise runs light up together. The gold edge
// stays on the actual hit radius. The last 300 ms turn lit blocks white.
function perimeter(beat: number, hot: boolean) {
  return sprite('rim' + beat + hot, g => {
    oval(g, hot ? '#ce0c267d' : '#c4092263', 0, 0, radius - 3, radius - 3)
    for (let y = -center; y <= center; y++) for (let x = -center; x <= center; x++) {
      const d = Math.hypot(x, y)
      if (d < radius - 4 || d > radius + 1.8) continue
      const sector = ((Math.atan2(y, x) / tau + 1) * 48) % 12
      const lit = sector < beat
      let color = ink
      if (d > radius - 2.9 && d < radius + .6) {
        if (sector % 1 < .18) color = lit ? '#cc4d2c' : '#8f1b2e'
        else if (d > radius - 1) color = lit ? (hot ? '#fffff0' : white) : hot ? '#ff8e44' : red
        else color = lit ? (hot ? white : gold) : '#bd1426'
      }
      rect(g, color, x, y, 1, 1)
    }
  })
}

function pattern(z: Zone) {
  switch (z.kind) {
    case 'slam': return z.trail === 'titan' || z.trail === 'troll' ? z.trail : 'slam'
    case 'spell': return z.source === -1 && z.radius === STARFALL_RADIUS ? 'meteor' : 'spell'
    case 'shell': return z.trail === 'fireDrake' || z.trail === 'sunwing' ? z.trail : 'shell'
    case 'towerShot': return 'tower'
    case 'volley': return 'volley'
  }
}
type Pattern = NonNullable<ReturnType<typeof pattern>>

function stroke(g: Brush, c: string, x: number, y: number, dx: number, dy: number, width = 1) {
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy))))
  for (let i = 0; i <= n; i++)
    rect(g, c, x + i * dx / n - (width - 1) / 2, y + i * dy / n - (width - 1) / 2, width, width)
}

const arrow = [
  'kgk.kgk','.kgrgk.','.kgrgk.','..kgk..','..kgk..','..kwk..','..kwk..','..kwk..',
  '..kwk..','..kwk..','..kwk..','.kwswk.','kwwswwk','kkwswkk','..kwk..','...k...',
]
const club = [
  '...k....k....','..kwk..ksk...','..kskkkksk...','.kkgggbbdkkk.','kwsssssssdkwk',
  '.kwwskskskkk.','.kgbbbdbdk...','kkgbdbdbdkkk.','kwsswssssdkwk','.kssskssskkk.',
  '..kgbdbdk....','..kkbbdkk....','...kkgkk.....','....kgk......','....kbk......',
  '....kgk......','....kbk......','....kgk......','....kbk......','....kkk......',
]
const flame = [
  '......k....','.....krk...','....kgrk...','....kgrk.k.','.k.krgrkkrk',
  'krkkrwgrkrk','krgrgwggrrk','krggwwwggrk','.krgwwwgrk.','..krrgrrk..','...kkkkk...',
]
const gem = [
  '....k....','...kwk...','..kwppk..','.kwppprk.','kppwwpprk',
  'kpwwwwppk','krppwwppk','.krpppwk.','..kppwk..','...kwk...','....k....',
]

const star = [
  '......k......','.....kpk.....','.....kwk.....','....kpwpk....','...kpwwwpk...',
  '.kkpwwwwwpkk.','kpwwwwwwwwwpk','.kkpwwwwwpkk.','...kpwwwpk...','....kpwpk....',
  '.....kwk.....','.....kpk.....','......k......',
]

// The hero's feet and weapon sit in the middle. Keep the most distinctive
// parts out on the flanks so they survive both occlusion and the dodge hint.
function motif(kind: Pattern, frame: number) {
  return sprite(kind + frame, g => {
    const t = frame / 8
    if (kind === 'slam' || kind === 'titan') {
      const titan = kind === 'titan', count = titan ? 10 : 6
      for (let i = 0; i < count; i++) {
        const a = (i + .5) * tau / count, dx = Math.cos(a), dy = Math.sin(a)
        for (const border of [1, 0]) for (let j = 0; j < 12 + t * 12; j++) {
          const r = 36 - j, bend = (Math.abs(j % 10 - 5) - 2) * (i % 2 ? 1 : -1)
          const x = r * dx + bend * dy, y = r * dy - bend * dx
          const half = border + Number(titan)
          rect(g, border ? ink : j < t * 24 ? gold : red, x - half, y - half, 2 * half + 1, 2 * half + 1)
        }
        if (titan) {
          const x = dx * 28, y = dy * 28
          oval(g, '#57172c9a', x, y + 1, 6, 3)
          stamp(g, ['..kkkkk..','.kwwgggk.','kwgbbbbdk','kgbbbdddk','kbbdddddk','.kdddddk.','..kkkkk..'],
            x - 4, y - 4 - t * (4 + i % 3), palette)
        }
      }
      return
    }
    if (kind === 'spell') {
      for (let i = 0; i < 6; i++) {
        const a = i * tau / 6 + t * .48, end = a + tau / 3
        const x = 30 * Math.cos(a), y = 30 * Math.sin(a)
        const dx = Math.cos(end) * 30 - x, dy = Math.sin(end) * 30 - y
        stroke(g, '#50104cbd', x, y, dx, dy, 3)
        stroke(g, '#eb89ff', x, y, dx, dy)
      }
      for (let i = 0; i < 6; i++) {
        const a = i * tau / 6 + t * .48
        stamp(g, gem, 30 * Math.cos(a) - 4, 30 * Math.sin(a) - 5, palette)
      }
      return
    }
    if (kind === 'meteor') {
      // Parallel to the falling star still visible above the field.
      for (const side of [-1, 1]) for (const row of [-1, 1]) {
        const x = side * 20 + (1 - t) * 3, y = row * 13 + 8 * t
        stroke(g, '#602385', x, y, 4, -10, 4)
        stroke(g, '#ffb4ff', x, y, 4, -10, 2)
        stamp(g, star, x - 6, y - 6, palette)
      }
      return
    }
    if (kind === 'sunwing') {
      const core = 21 - 4 * t
      for (let i = 0; i < 12; i++) {
        const a = i * tau / 12 + t * .26, end = i % 2 ? 29 : 34
        for (const edge of [1, 0]) for (let r = core; r <= end; r++) {
          const w = edge + Math.round(4 * (end - r) / (end - core))
          const c = edge ? '#771429' : r - core < 3 ? white : i % 2 ? '#ff6721' : gold
          rect(g, c, Math.cos(a) * r - w, Math.sin(a) * r - w, 2 * w + 1, 2 * w + 1)
        }
      }
      return
    }
    for (const side of [-1, 1]) {
      g.save()
      g.scale(side, 1)
      switch (kind) {
        case 'troll':
          for (let i = 0; i < 3; i++) stroke(g, '#ffe594', 16 + i * 6, -23 + i * 4, -2, 6 + t * 5, 2)
          stamp(g, club, 20 - t * 5, -15 + t * 14, palette)
          break
        case 'volley':
          for (let i = 0; i < 3; i++) stamp(g, arrow, 11 + i * 7, [-28, 0, -15][i] + t * 12, palette)
          break
        case 'tower':
          for (const y of [-1, 1]) {
            const d = Math.round(23 - t * 9)
            for (const w of [5, 2]) {
              stroke(g, w === 5 ? ink : white, d, d * y, -10, 0, w)
              stroke(g, w === 5 ? ink : white, d, d * y, 0, -10 * y, w)
            }
          }
          stamp(g, ['kkk.kkk.kkk','kwkkkwkkkwk','kwwwwwwwssk','.ksssssssk.','.kwsskssdk.','.ksskkkddk.','.ksdkkkddk.','.kkkkkkkkk.'], 24, -4, palette)
          break
        case 'fireDrake':
          for (let i = 0; i < 3; i++) stamp(g, flame, 16 + i % 2 * 6, -23 + 17 * i + 3 * Math.cos(i + t * 6), palette)
          break
        case 'shell':
          for (const y of [-1, 1]) {
            stroke(g, ink, 23, y * 23, -9, -9 * y, 5)
            stroke(g, gold, 23, y * 23, -9, -9 * y, 2)
          }
          stamp(g, ['........g....','......ggwgg..','...kkkbkg....','..kssssk.....','.kwwsssdk....','kwssssdddk...','kwsssddddk...','ksssdddddk...','.kddddddk....','..kkkkkk.....'],
            24 - 8 * t, -6, palette)
          break
      }
      g.restore()
    }
  })
}

function draw(g: Brush, sheet: HTMLCanvasElement, x: number, y: number, r: number) {
  const width = r * size / radius
  g.imageSmoothingEnabled = false
  g.drawImage(sheet, x - width / 2, y - width / 2, width, width)
}

// Deity strikes carry their own interior omens on the same countdown.
export function blastEdge(g: Brush, x: number, y: number, r: number, t: number, left: number) {
  g.save()
  draw(g, perimeter(Math.min(12, Math.floor(clamp(t, 0, 1) * 13)), left <= .3), x, y, r)
  g.restore()
}

export function blastTell(g: Brush, z: Zone, scale: number, quiet: boolean) {
  const kind = pattern(z)
  if (!kind || z.radius <= 0) return
  const t = clamp(1 - z.left / z.total, 0, 1)
  const art = motif(kind, quiet || z.radius * scale < 30 ? 4 : Math.round(t * 8))
  g.save()
  if (kind === 'fireDrake') {
    const alpha = g.globalAlpha
    g.globalAlpha *= .7
    for (const p of breathFan(z).slice(1)) blastEdge(g, p.x, p.y, p.radius, t, z.left)
    g.globalAlpha = alpha
  }
  blastEdge(g, z.tx, z.ty, z.radius, t, z.left)
  g.globalAlpha *= .82
  draw(g, art, z.tx, z.ty, z.radius)
  g.restore()
}
