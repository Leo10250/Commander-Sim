import type { Side } from '../game/model'
import type { JourneyView } from '../game/journey'
import type { FrontierTown } from '../game/frontier'
import type { FlagDesign } from '../game/flagDesign'
import { canvas, colors, darks, lights, rect, stamp, type Brush } from './art'
import { kingdomFlag, playerColor, townSeat } from './playerColors'

// The masonry keeps its local materials. Use softer versions of the two
// dyes for roof trim, tapestries and carpets so the high flag reads first.
const blue = { base:'#436cc7', dark:'#263f86', light:'#99c8ef' }
const yellow = { base:'#f6d934', dark:'#92750d', light:'#fff59c' }
export const drapery = (seat: Side) => seat === 1 ? yellow : blue
export type BuildingTrim = typeof blue
const joint = { ...blue, light:playerColor(1).base }
const enemy = { base:colors[1], dark:darks[1], light:lights[1] }
const timber = { base:'#ad7549', dark:'#64453b', light:'#efd099' }

// The physical player side is 0 on both clients, even for a rival kingdom.
export function buildingTrim(owner:number, seat?:Side, shared=false):BuildingTrim {
  if (owner !== 0) return owner === 1 ? enemy : timber
  return shared ? joint : drapery(seat ?? 0)
}
export function townTrim(t:FrontierTown, j?:JourneyView) {
  return buildingTrim(t.owner, townSeat(t,j), !!j?.company && !j.realms)
}

// The original flags still fly before founding and in older campaigns.
export function playerPennant(g: Brush, x: number, y: number, seat: Side, w: number, h: number,
  time = 0, shared = false, design?: FlagDesign, reverse = false) {
  if (design) return customFlag(g, x, y, seat, w, h, time, shared, design, reverse)
  const dye = playerColor(seat)
  const cut = Math.floor(w * .24)
  const band = Math.max(1, Math.round(w * .095))
  const start = Math.round(w * .25)
  const compact = h < 12
  for (let i = 0; i < w; i++) {
    const fold = Math.sin(i * .36 - time * 4)
    const wave = compact ? 0 : Math.round(fold * (.5 + i * .052))
    const tip = Math.max(0, i + cut - w + 1)
    const rise = seat ? 0 : Math.floor(tip * (h - 1) / (2 * cut))
    const height = h - 2 * rise
    const u = x + i, top = y + wave + rise
    const gap = seat ? Math.ceil(tip * h * .29 / cut) : 0
    const face = fold > .85 ? drapery(seat).base : dye.base
    if (gap) {
      const topHalf = Math.floor(h / 2) - gap, bottomHalf = Math.ceil(h / 2) - gap
      rect(g, dye.edge, u, top - 1, 1, topHalf + 2)
      rect(g, dye.edge, u, top + h - bottomHalf - 1, 1, bottomHalf + 2)
      rect(g, face, u, top, 1, topHalf)
      rect(g, face, u, top + h - bottomHalf, 1, bottomHalf)
    } else {
      rect(g, dye.edge, u, top - 1, 1, height + 2)
      rect(g, face, u, top, 1, height)
    }
    if (shared) {
      const split = Math.round(height * (1 - Math.min(1, i / (w - cut))))
      const lower = fold > .85 ? yellow.base : playerColor(1).base
      rect(g, lower, u, top + split, 1, height - split)
    }
    rect(g, dye.light, u, top, 1, 1)
    rect(g, shared ? playerColor(1).dark : dye.dark, u, top + height - 1, 1, 1)
    const offset = i - start
    const outline = compact ? 1 : 2
    if (shared || offset < -outline || offset >= (seat ? band * 3 : band + 1) + outline) continue
    const white = seat ? offset >= 0 && offset < band || offset >= 2 * band && offset < 3 * band
      : offset >= 0 && offset <= band
    rect(g, white ? '#fffdf2' : dye.edge, u, top + 1, 1, h - 2)
  }
}

export const flagKey = (d?: FlagDesign) => d ? '/' + d.shape + d.pattern + d.emblem : ''

export function kingdomBanner(j: JourneyView | undefined, seat: Side | undefined) {
  if (seat === undefined) return
  const design = kingdomFlag(j, seat)
  if (!design && !j?.company && !j?.realms) return
  return { dye: playerColor(seat), shared: !!j?.company && !j.realms, design }
}

// Each device has a separate seven-pixel cut for gateposts, map flags and
// wagons. The full-size devices use the same grid on the selector and in town.
const devices = [
  [
    '......w......', '.....www.....', 'ww...wgw...ww', 'wwg..wgw..gww',
    '.wwggwwwggww.', '.gwwwwwwwwwg.', '.ggwwwwwwwgg.', '..ggggggggg..',
    '..wgwgggwgw..', '..ggggggggg..', '..#########..', '..wwwwwwwww..', '..ggggggggg..',
  ], [
    '......w......', '.....www.....', '.....wws.....', '.....wws.....',
    '.....wws.....', '.....wws.....', '..g..wws..g..', '..ggggwgggg..',
    '...gggwggg...', '......w......', '......g......', '.....gwg.....', '......g......',
  ], [
    '......w......', '......w......', '.....www.....', '.....wws.....',
    '....wwwss....', 'wwwwwwwsssssg', '.gwwwwggsssg.', '...gwwgggg...',
    '...gwwgggg...', '...wwg.ggg...', '..wwg...ggg..', '..wg.....gg..', '.g.........g.',
  ], [
    '...........ww', '........wwwww', '.....wwwwwws.', '...wwwwss....',
    '..wwss..wwww.', '.wws..wwwws..', '.ws.wwss.....', 'ww.ww..wwws..',
    'ww.wwwwss....', 'wwwws..wws...', '.gggwwss.....', '..gggg.......', '...gg........',
  ], [
    '.....www.....', '..wwwwgwwww..', 'wwwgggggggwww', 'wwg###g###ggs',
    'wwg###g###ggs', 'wwg###g###ggs', '.wg###g###gs.', '.wwg##g##ggs.',
    '..wwg#g#ggs..', '..gwwgggggg..', '....wwggg....', '.....wgg.....', '......g......',
  ], [
    '......w......', '......ww.....', '.....wwwg....', '....wwwgg....',
    '...wwwggg..w.', '..wwwggg..wg.', '..wwgggggwgg.', '.wwgggwggggg.',
    '.wwggwwwgggg.', '.wgggwwwwggg.', '..ggwwwwwgg..', '...ggwwwgg...', '.....ggg.....',
  ],
]
const smallDevices = [
  ['...w...','w..w..w','wwwwwww','.wwwww.','.wgwgw.','.#####.','.ggggg.'],
  ['...w...','..ww...','..ww...','..ww...','.ggggg.','...w...','..ggg..'],
  ['...w...','..www..','wwwwwww','.wwwww.','..wgw..','.wg.gw.','g.....g'],
  ['.....ww','..wwwww','.www...','ww.wwww','wwww...','.wwww..','..gg...'],
  ['..www..','wwwgggg','ww###gg','ww###gg','.ww#gg.','..wwg..','...g...'],
  ['...w...','..ww...','..ww..g','.wwgggg','.wgwggg','.gwwwg.','..ggg..'],
]
const navy = '#101931', ivory = '#fffbe7', brass = '#ffc454'
const gems = { '#':navy, w:ivory, s:'#b7e5f4', g:brass }
const outline = { '#':navy, w:navy, s:navy, g:navy }

export function flagEmblem(g: Brush, emblem: number, x: number, y: number, small = false, reverse = false) {
  const rows = (small ? smallDevices : devices)[emblem]
  const r = (rows.length - 1) / 2
  g.save()
  g.translate(x + Number(reverse), y)
  if (reverse) g.scale(-1, 1)
  for (const d of [-1, 1]) {
    stamp(g, rows, d - r, -r, outline)
    stamp(g, rows, -r, d - r, outline)
  }
  stamp(g, rows, -r, -r, gems)
  g.restore()
}

// Make one flat piece of cloth per size. Animation moves strips of this
// small sheet together, keeping the device, pattern and seams aligned.
const flags = new Map<string, HTMLCanvasElement>()
function cloth(seat: Side, w: number, h: number, shared: boolean, design: FlagDesign, reverse: boolean) {
  const key = [shared ? 'both' : seat,w,h,reverse].join('/') + flagKey(design)
  const cached = flags.get(key)
  if (cached) return cached
  const g = canvas(w + 2, h + 2)
  g.translate(1, 1)
  const small = h < 17 || w < 27
  const cut = Math.round(w * .23)
  const inside = (x: number, y: number) => {
    if (x < 0 || x >= w || y < 0 || y >= h) return false
    const dy = Math.abs(2 * y + 1 - h)
    if (design.shape === 1) return x < w - Math.round(cut * dy / h)
    if (design.shape === 2) return x < w - Math.round(cut * (1 - dy / h))
    return true
  }
  const field = shared ? 0 : seat
  const hoist = small ? 1 : 3
  const stripes = seat ? (small ? '.|.|.' : '.||.||.') : (small ? '.|.' : '.|||.')
  const border = small ? 1 : 2
  for (let x = -1; x <= w; x++) for (let y = -1; y <= h; y++) {
    if (!inside(x, y)) {
      if (inside(x - 1,y) || inside(x + 1,y) || inside(x,y - 1) || inside(x,y + 1))
        rect(g, navy, x, y, 1, 1)
      continue
    }
    const lower = shared && (x + .5) / w + (y + .5) / h > .96
    const owner = lower ? 1 : field
    const dye = playerColor(owner)
    const edge = !inside(x - border,y) || !inside(x + border,y) ||
      !inside(x,y - border) || !inside(x,y + border)
    const band = design.pattern === 1 ? Math.abs(y - (x / w * 1.5 - .25) * h) < h * .18 :
      design.pattern === 2 ? Math.abs(y + .5 - h / 2) < h * .15 : design.pattern === 3 && edge
    const crease = Math.sin(x * 12 / w + .7) < -.74
    let color = band ? dye.dark : crease ? drapery(owner).base : dye.base
    if (y === 0 && !band) color = dye.light
    if (y === h - 1 && !band) color = dye.dark
    const mark = stripes[x - hoist]
    if (!shared && mark) color = mark === '|' && y > 0 && y < h - 1 ? ivory : navy
    rect(g, color, x, y, 1, 1)
  }
  const center = Math.round(w * (design.shape === 0 ? .58 : .52))
  flagEmblem(g, design.emblem, center, Math.floor((h - 1) / 2), small, reverse)
  flags.set(key, g.canvas)
  return g.canvas
}

function customFlag(g: Brush, x: number, y: number, seat: Side, w: number, h: number, time: number,
  shared: boolean, design: FlagDesign, reverse: boolean) {
  const sheet = cloth(seat, w, h, shared, design, reverse)
  const wave = (i: number) => h < 12 ? 0 : Math.round(Math.sin(i * 7 / w - time * 4) * (i / w) ** 2 * h * .11)
  const smooth = g.imageSmoothingEnabled
  g.imageSmoothingEnabled = false
  let start = 0, dy = wave(0)
  for (let i = 1; i <= sheet.width; i++) {
    const next = wave(i)
    if (next === dy && i < sheet.width) continue
    const width = i - start
    g.drawImage(sheet, start, 0, width, sheet.height, x + start - 1, y + dy - 1, width, sheet.height)
    start = i
    dy = next
  }
  g.imageSmoothingEnabled = smooth
}

const previews = new Map<string,string>()
export function flagPreview(design: FlagDesign, seat: Side, shared: boolean): string {
  const key = (shared ? 'both' : seat) + flagKey(design)
  const saved = previews.get(key)
  if (saved) return saved
  const g = canvas(276, 204)
  g.scale(6, 6)
  rect(g, navy, 3, 4, 3, 29)
  rect(g, brass, 4, 4, 1, 28)
  stamp(g, ['..#..', '.#w#.', '#wgg#', '.#g#.', '..#..'], 2, 0, gems)
  playerPennant(g, 6, 6, seat, 38, 22, 0, shared, design)
  const url = g.canvas.toDataURL('image/png')
  previews.set(key, url)
  return url
}
