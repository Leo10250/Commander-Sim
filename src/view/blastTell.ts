import type { Zone } from '../game/content'
import { clamp } from '../game/model'
import { breathFan } from '../game/skirmish'
import { STARFALL_RADIUS } from '../game/wilderness'
import { canvas, stamp, type Brush } from './art'
import { dangerRim } from './groundRing'

const ink = '#34152b', red = '#ff3422', gold = '#ffb335', white = '#fff6c6'
const palette = { k: ink, r: red, g: gold, w: white, d: '#6b2b36', b: '#be5630', s: '#9a8ca4', p: '#c664ff' }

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


const boulder = ['...kkkkk...','..kwwgggk..','.kwggggbrk.','kkgggbbbrkk','kggbbbrrrbk','kkkbbbrkkk.','...kkk.....']
const marks: Record<Pattern, string[]> = {
  volley: arrow, spell: gem, meteor: star, troll: club, fireDrake: flame,
  slam: boulder, titan: boulder,
  tower: ['kkk.kkk.kkk','kwkkkwkkkwk','kwwwwwwwwwk','kwwsssssswk','.ksssssssk.','.ksskkkssk.','.ksdkkkddk.','.kkkkkkkkk.'],
  shell: ['........g....','......ggwgg..','...kkkbkg....','..kssssk.....','.kwwsssdk....','kwssssdddk...','kwsssddddk...','ksssdddddk...','.kddddddk....','..kkkkkk.....'],
  sunwing: ['.....k.....','....kgk....','.k.kgwgk.k.','..kgwwwwk..','.kgwwwwwgk.','kgwwwwwwwgk','.kgwwwwwgk.','..kgwwwgk..','.k.kgwgk.k.','....kgk....','.....k.....'],
}
const symbols = new Map<Pattern, HTMLCanvasElement>()
function symbol(kind: Pattern) {
  const cached = symbols.get(kind)
  if (cached) return cached
  const rows = marks[kind], g = canvas(rows[0].length, rows.length)
  stamp(g, rows, 0, 0, palette)
  symbols.set(kind, g.canvas)
  return g.canvas
}

// A small pair of emblems rides the rim. Never stretch the weapon artwork
// across the field when a boss has a particularly large blast radius.
export function blastTell(g: Brush, z: Zone, scale: number, quiet: boolean) {
  const kind = pattern(z)
  if (!kind || z.radius <= 0) return
  const t = clamp(1 - z.left / z.total, 0, 1)
  g.save()
  if (kind === 'fireDrake') {
    const fan = breathFan(z)
    for (let i = 1; i < fan.length; i++) {
      g.save()
      g.translate(fan[i].x, fan[i].y)
      dangerRim(g, fan[i].radius, scale, t, z.left)
      g.restore()
    }
  }
  g.translate(z.tx, z.ty)
  dangerRim(g, z.radius, scale, t, z.left)
  if (z.radius * scale >= 28) {
    const art = symbol(kind)
    const size = Math.min(z.radius * .38, 20 / scale) / Math.max(art.width, art.height)
    const w = art.width * size, h = art.height * size
    const y = quiet || kind !== 'volley' ? 0 : (t - .5) * h
    g.imageSmoothingEnabled = false
    for (let side = -1; side <= 1; side += 2)
      g.drawImage(art, side * z.radius - w / 2, y - h / 2, w, h)
  }
  g.restore()
}
