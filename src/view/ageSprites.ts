import { canvas, oval, rect, stamp, type Brush } from './art'

export type AgeSprite = 'aqueduct' | 'gate' | 'hoist' | 'mammoth' | 'ox' | 'mage' |
  'reed' | 'rune' | 'timber' | 'rope' | 'rock' | 'flag'

// Native grid, measured from the upper left. The last few rows of each
// canvas are reserved for the contact shadow below the foot point.
type Painter = (g: Brush, frame: number, active: boolean) => void
const works: Record<AgeSprite, [width: number, anchor: number, paint: Painter]> = {
  aqueduct: [80, 62, aqueduct], gate: [80, 62, gate], hoist: [80, 62, hoist],
  mammoth: [48, 35, mammoth], ox: [36, 22, ox], mage: [26, 30, mage],
  reed: [32, 19, reed], rune: [28, 22, rune], timber: [32, 19, timber],
  rope: [26, 15, rope], rock: [28, 19, rock], flag: [24, 29, flag],
}

const sheets = new Map<string, HTMLCanvasElement>()
export function drawAgeSprite(ctx: CanvasRenderingContext2D, kind: AgeSprite,
  x: number, y: number, width: number, time: number, active = false) {
  if (width <= 0) return
  const [w, anchor, paint] = works[kind]
  if (kind === 'timber' || kind === 'rope' || kind === 'rock') active = false
  const frame = active ? Math.floor(time * 8) & 7 : 0
  const key = kind + (active ? frame : 'idle')
  let sheet = sheets.get(key)
  if (!sheet) {
    const g = canvas(w, anchor + 5)
    paint(g, frame, active)
    sheet = g.canvas
    sheets.set(key, sheet)
  }
  const smooth = ctx.imageSmoothingEnabled
  ctx.imageSmoothingEnabled = false
  ctx.drawImage(sheet, x - width / 2, y - anchor * width / w, width, sheet.height * width / w)
  ctx.imageSmoothingEnabled = smooth
}

const ink = '#1b1730', shadow = '#15183372', cream = '#fff3c3', gold = '#ffc354'
const dark = '#472735', oak = '#854232', wood = '#c2763c', pine = '#f2b360'
const red = '#d33435', blue = '#1268ad', aqua = '#44e3ee', frost = '#deffff'
const shale = '#5c497f', stone = '#968abd', ivory = '#dbd7ef'
const { abs, max, round, sqrt, sin, cos, PI } = Math

function line(g: Brush, color: string, x: number, y: number, u: number, v: number, n = 1) {
  const steps = max(1, abs(u - x), abs(v - y))
  for (let i = 0; i <= steps; i++) rect(g, color, x + i * (u - x) / steps, y + i * (v - y) / steps, n, n)
}

function slab(g: Brush, x: number, y: number, w: number, h: number, marble = false) {
  rect(g, ink, x, y, w, h)
  rect(g, marble ? shale : dark, x + 1, y + 1, w - 2, h - 2)
  rect(g, marble ? stone : oak, x + 1, y + 1, w - 5, h - 3)
  rect(g, marble ? ivory : wood, x + 1, y + 1, w - 7, h - 4)
  rect(g, marble ? frost : pine, x + 1, y + 1, w - 4, 1)
  for (let i = 6; i < w - 4; i += 10) rect(g, marble ? shale : dark, x + i, y + 2, 1, h - 3)
}

function crystal(g: Brush, x: number, y: number, r: number, glow: boolean) {
  if (glow) oval(g, '#4efcff38', x, y, r * 2, r * 2)
  for (let i = -r; i <= r; i++) {
    const dy = round((r - abs(i)) * 1.5)
    rect(g, ink, x + i, y - dy - 1, 1, dy * 2 + 3)
    rect(g, i < 0 ? aqua : '#1683bd', x + i, y - dy, 1, dy * 2 + 1)
    rect(g, i < 0 ? frost : aqua, x + i, y - dy, 1, round(dy * .7))
  }
  rect(g, frost, x - 1, y - 2, 2, 4)
}

function aqueduct(g: Brush, frame: number, active: boolean) {
  oval(g, shadow, 40, 59, 37, 6)
  // Vault with individually cut voussoirs. Leave the central lane clear.
  for (let i = -24; i <= 24; i++) {
    const h = 30 - round(sqrt(max(0, 21 ** 2 - i * i)))
    rect(g, ink, 40 + i, 23, 1, h + 1)
    rect(g, shale, 40 + i, 23, 1, h)
    rect(g, stone, 40 + i, 23, 1, h - 3)
    rect(g, ivory, 40 + i, 23, 1, h - 6)
    rect(g, frost, 40 + i, 23 + h - 6, 1, 1)
    rect(g, active ? aqua : gold, 40 + i, 23 + h - 2, 1, 1)
  }
  for (let i = -4; i <= 4; i++) {
    const a = i * .31
    line(g, shale, 40 + 29 * sin(a), 53 - 29 * cos(a), 40 + 22 * sin(a), 53 - 22 * cos(a))
  }
  for (const x of [14, 66]) {
    slab(g, x - 11, 55, 23, 7, true)
    slab(g, x - 9, 51, 19, 6, true)
    slab(g, x - 7, 24, 15, 28, true)
    rect(g, shale, x - 4, 28, 8, 22)
    rect(g, ink, x - 3, 28, 6, 21)
    rect(g, '#286eb6', x - 2, 29, 4, 18)
    slab(g, x - 10, 22, 21, 7, true)
    rect(g, gold, x - 7, 27, 15, 1)
    for (let i = -7; i <= 7; i++) {
      const h = 12 - abs(i)
      rect(g, ink, x + i, 19 - h, 1, h + 2)
      rect(g, i < 0 ? '#8c63dd' : '#493b91', x + i, 21 - h, 1, h)
      rect(g, gold, x + i, 20 - h, 1, 1)
    }
    crystal(g, x, 8, 3, active)
  }
  slab(g, 3, 17, 75, 9, true)
  rect(g, ink, 4, 18, 73, 4)
  rect(g, '#116ca1', 5, 18, 71, 3)
  rect(g, active ? aqua : '#4c97c2', 5, 18, 71, 2)
  for (let i = 0; i < 7; i++) rect(g, frost, 6 + (10 * i + frame) % 66, 18 + i % 2, 4, 1)
  for (const x of [14, 66]) {
    if (active) {
      oval(g, '#0b759a', x, 58, 10, 3)
      oval(g, aqua, x, 58, 8, 2)
      for (let i = -3; i <= 3; i++) {
        rect(g, i < 0 ? '#1faec6' : aqua, x + i, 25, 1, 33)
        for (let j = 0; j < 3; j++) rect(g, frost, x + i, 26 + (frame * 4 + (i + 3) * 7 + 11 * j) % 30, 1, 3)
      }
      oval(g, frost, x + frame % 3 - 1, 57, 5, 1)
      rect(g, frost, x - 7, 55 - frame % 3, 2, 2)
    }
    crystal(g, x, 24, 4, active)
  }
  for (let i = 0; i < 25; i++) {
    const a = i * PI / 12
    rect(g, i % 3 ? gold : cream, 39 + cos(a) * 11, 13 + sin(a) * 11, 2, 2)
  }
  crystal(g, 40, 13 + (active ? round(sin(frame * PI / 4) * 2) : 0), 6, active)
  crystal(g, 40, 28, 3, active)
}

function post(g: Brush, x: number, y: number, h: number, w = 8) {
  rect(g, ink, x, y, w, h)
  rect(g, oak, x + 1, y + 1, w - 2, h - 2)
  rect(g, wood, x + 1, y + 1, w - 4, h - 2)
  rect(g, pine, x + 1, y + 1, 1, h - 3)
  for (let i = 4; i < h - 4; i += 11) rect(g, dark, x + w - 3, y + i, 1, 5)
  for (const iy of [y + 2, y + h - 6]) {
    rect(g, ink, x - 1, iy, w + 2, 4)
    rect(g, '#706477', x, iy + 1, w, 2)
    rect(g, cream, x + 1, iy + 1, 2, 1)
  }
}

function wheel(g: Brush, x: number, y: number, frame: number) {
  oval(g, ink, x, y, 10, 10)
  oval(g, pine, x, y, 9, 9)
  oval(g, oak, x, y + 1, 9, 8)
  oval(g, dark, x, y, 7, 7)
  for (let i = 0; i < 6; i++) {
    const a = PI * (i / 3 + frame / 12)
    line(g, wood, x, y, x + 7 * cos(a), y + 7 * sin(a), 2)
  }
  oval(g, ink, x, y, 4, 4)
  oval(g, gold, x, y, 3, 3)
  rect(g, cream, x - 2, y - 2, 3, 1)
  rect(g, dark, x, y, 2, 2)
}

function pennant(g: Brush, x: number, y: number, frame: number) {
  rect(g, ink, x - 1, y - 1, 3, 20)
  rect(g, pine, x, y, 1, 19)
  for (let i = 1; i < 16; i++) {
    const dy = round(1.4 * sin((i - frame * 2) * PI / 8)), h = 10 - (i > 10 ? i - 10 : 0)
    rect(g, ink, x + i, y + dy, 1, h)
    rect(g, i < 8 ? red : '#9e2031', x + i, y + dy + 1, 1, h - 2)
    rect(g, '#ff7852', x + i, y + dy + 1, 1, 1)
    if (i > 2 && i < 10) rect(g, gold, x + i, y + dy + 6 - abs(i - 6), 1, 2)
  }
  oval(g, ink, x, y - 1, 2, 2)
  rect(g, gold, x - 1, y - 2, 2, 2)
}

function gate(g: Brush, frame: number, active: boolean) {
  oval(g, shadow, 40, 58, 39, 6)
  for (const x of [7, 72]) {
    post(g, x - 4, 23, 34)
    for (let i = 0; i < 8; i++) {
      const w = i >> 1
      rect(g, ink, x - w - 1, i + 16, 2 * w + 3, 1)
      if (i > 1) rect(g, cream, x - w, i + 16, w + 1, 1)
    }
  }
  for (const x of [11, 55]) pennant(g, x, 5, frame)
  // Lift the spiked leaves far enough for a laden beast to pass.
  const bottom = active ? 30 : 60
  for (let x = 22; x < 60; x += 5) {
    rect(g, ink, x - 1, 18, 6, bottom - 21)
    rect(g, oak, x, 18, 4, bottom - 20)
    rect(g, wood, x, 18, 2, bottom - 22)
    rect(g, pine, x, 19, 1, bottom - 25)
    stamp(g, ['######','#wwss#','.#ws#.','.#ws#.','..##..'], x - 1, bottom - 5,
      { '#': ink, w: ivory, s: shale })
  }
  slab(g, 19, bottom - 10, 43, 6)
  for (let i = 0; i < 3; i++) {
    const x = 28 + 10 * i
    rect(g, dark, x, bottom - 8, 3, 2)
    rect(g, cream, x, bottom - 8, 1, 1)
  }
  for (const x of [16, 64]) {
    post(g, x - 6, 14, 47, 13)
    slab(g, x - 8, 55, 17, 8, true)
    rect(g, ink, x - 5, 24, 11, 18)
    rect(g, '#872033', x - 4, 25, 9, 16)
    rect(g, red, x - 4, 25, 7, 14)
    for (let i = -3; i <= 3; i++) rect(g, cream, x + i, 30 + abs(i), 1, 2)
    rect(g, gold, x - 1, 34, 3, 3)
    wheel(g, x, 47, frame)
  }
  slab(g, 7, 12, 67, 12)
  for (let i = 0; i < 3; i++) {
    rect(g, dark, 13, 14 + 3 * i, 55, 2)
    rect(g, gold, 14, 14 + 3 * i, 42, 1)
  }
  for (const x of [13, 23, 55, 65]) {
    rect(g, ink, x, 11, 4, 14)
    rect(g, '#81778c', x + 1, 12, 2, 11)
    rect(g, cream, x + 1, 14, 1, 2)
    rect(g, cream, x + 1, 20, 1, 2)
  }
  // Paired horns identify the ox yoke even in the distant view.
  oval(g, ink, 40, 16, 11, 11)
  oval(g, '#ac262c', 40, 16, 10, 10)
  stamp(g, [
    '##.....................##',
    '#w#...................#w#',
    '#ww#.................#ww#',
    '.#ww##...#######...##ww#.',
    '.#wwww###wwwwwww###wwww#.',
    '..#bbbb#wwwwwwwww#bbbb#..',
    '...####wwwwgggwwww####...',
    '......#wwwwwgwwwww#......',
    '......#b##wwgww##b#......',
    '.......#b##www##b#.......',
    '........#bwwwwwb#........',
    '.........#wwwww#.........',
    '.........#w#b#w#.........',
    '.........#bbbbb#.........',
    '..........#####..........',
  ], 28, 7, { '#': ink, w: cream, b: pine, g: red })
}

function hoist(g: Brush, frame: number, active: boolean) {
  oval(g, shadow, 40, 60, 39, 5)
  // A blue hauling line makes the path from windlass to load visible.
  for (const y of [57, 52]) slab(g, 4, y, 72, 6, true)
  for (let i = 0; i < 4; i++) {
    const x = 58 + i * 4
    line(g, ink, x, 51, 23 + 3 * i, 11, 5)
    line(g, oak, x + 1, 51, 24 + 3 * i, 11, 3)
    line(g, pine, x + 1, 51, 24 + 3 * i, 11)
  }
  for (const x of [44, 61]) post(g, x, 17, 37)
  for (let i = 0; i < 6; i++) rect(g, pine, 51, 21 + i * 5, 10, 2)
  const y = active ? 23 + round(4 * cos(frame * PI / 4)) : 43
  for (const x of [14, 20]) {
    rect(g, ink, x - 1, 11, 3, y - 9)
    rect(g, aqua, x, 11, 1, y - 10)
  }
  line(g, ink, 17, 9, 65, 41, 3)
  line(g, aqua, 18, 10, 66, 42)
  line(g, ink, 8, 5, 71, 15, 7)
  line(g, wood, 9, 6, 72, 16, 5)
  line(g, pine, 10, 6, 72, 16, 2)
  for (const x of [17, 48, 65]) {
    const top = round(x / 6) + 8
    oval(g, ink, x, top, 6, 6)
    oval(g, gold, x, top, 5, 5)
    oval(g, dark, x, top, 3, 3)
    rect(g, aqua, x - 1, top - 1, 2, 2)
  }
  rect(g, ink, 13, y - 2, 9, 5)
  rect(g, blue, 14, y - 1, 7, 3)
  rect(g, gold, 16, y, 3, 2)
  if (active) {
    for (const x of [7, 25]) {
      line(g, ink, 16, y, x - 1, y + 7, 3)
      line(g, aqua, 17, y + 1, x, y + 8)
    }
    g.translate(1, y + 2)
    logs(g)
    g.translate(-1, -y - 2)
  } else {
    stamp(g, ['..###..','..#g#..','###g#..','#g#g#..','#ggg#..','.###...'], 14, y + 2, { '#': ink, g: gold })
  }
  slab(g, 38, 41, 38, 7)
  wheel(g, 63, 43, -frame)
  rect(g, ink, 41, 21, 14, 21)
  rect(g, blue, 42, 22, 12, 19)
  rect(g, aqua, 42, 22, 2, 18)
  rect(g, gold, 53, 22, 1, 18)
  stamp(g, ['.#######.', '.#..#..#.', '#.#.#.#.#', '#.#.#.#.#', '..#.#.#..', '.##.#.##.', '#...#...#', '....##...'], 44, 26, { '#': cream })
}

function mammoth(g: Brush, frame: number, active: boolean) {
  oval(g, shadow, 21, 34, 18, 4)
  const stride = active ? round(sin(frame * PI / 4) * 2) : 0
  line(g, ink, 6, 15, 2, 25 + stride, 2)
  rect(g, dark, 1, 23 + stride, 3, 4)
  for (const [x, dir] of [[10, 1], [25, -1], [6, -1], [20, 1]]) {
    const dx = stride * dir
    line(g, ink, x, 20, x + dx, 27, 8)
    line(g, x === 6 || x === 20 ? oak : dark, x + 1, 21, x + 1 + dx, 28, 6)
    rect(g, ink, x + dx, 34, 8, 2)
    rect(g, gold, x + dx + 1, 30, 6, 1)
    rect(g, pine, x + dx + 2, 33, 2, 1)
    rect(g, pine, x + dx + 5, 33, 2, 1)
  }
  const bob = active ? abs(stride) - 1 : 0
  g.translate(0, bob)
  oval(g, ink, 19, 16, 16, 12)
  oval(g, dark, 19, 16, 15, 11)
  oval(g, oak, 18, 14, 14, 9)
  for (let i = 4; i < 26; i += 3) {
    const y = 23 + i % 4
    line(g, dark, i + 2, y - 3, i, y, 2)
    line(g, ink, i, y + 1, i + 2, y - 1)
    line(g, wood, i + 2, 12 + i % 5, i, 15 + i % 5)
  }
  stamp(g, [
    '.....#########.....',
    '....#pppppppop#....',
    '....#wggggggoo#....',
    '..################.',
    '.#ggggggggggggggg#.',
    '.#baaaaaaaaaaaabb#.',
    '.#babbbaaaabbbabb#.',
    '.#babbbawwaabbabb#.',
    '.#babbawwwwaababb#.',
    '.#babbbawwaabbabb#.',
    '.#babbbaaaabbbabb#.',
    '.#baaaaaaaaaaaabb#.',
    '.#ggggggggggggggg#.',
    '..#r#r#r#r#r#r#r#..',
    '..#g#g#g#g#g#g#g#..',
  ], 6, 1, { '#': ink, w: cream, p: pine, o: oak, g: gold, a: aqua, b: blue, r: red })
  stamp(g, [
    '.......########......',
    '.....##ppppppow#.....',
    '....#wppooooooog#....',
    '..##wwoooowoooobg#...',
    '.#wwwoowoooowwobg#...',
    '#wwooooowwoowwobgg#..',
    '#woobboowwoowwobga#..',
    '#wobbbbooowooowobg#..',
    '#wobbbboowboooooob#..',
    '#wobbbbowbbow#wooob#.',
    '.#obbbowobbbo##boob#.',
    '.#obbowobbbboooooob#.',
    '..#oobobbbbboooooob#.',
    '..#bobbbbbbpooooboob#',
    '...#bbbboopppoob#oob#',
    '....####bopppob##oob#',
    '........######..#oob#',
    '................#oob#',
    '................#oob#',
    '................#oob#',
    '................#boob',
    '.................#boo',
    '..................###',
  ], 22, 6, { '#': ink, w: wood, p: pine, o: oak, b: dark, g: gold, a: aqua })
  stamp(g, [
    '............##',
    '...........#w#',
    '##.........#w#',
    '#ww##.....#ws#',
    '#wwww#####ww#.',
    '.#wwwwwwwwws#.',
    '..#sswwwwws#..',
    '...##sssss#...',
    '.....#####....',
  ], 33, 18, { '#': ink, w: cream, s: pine })
  line(g, ink, 40, 26, 42, 30, 3)
  line(g, ink, 42, 30, 45, 28 + bob, 3)
  line(g, oak, 41, 27, 43, 31)
  line(g, oak, 43, 31, 46, 29 + bob)
}

function ox(g: Brush, frame: number, active: boolean) {
  oval(g, shadow, 16, 21, 14, 3)
  const step = active ? round(sin(frame * PI / 4) * 2) : 0
  line(g, ink, 6, 9, 1, 15 + step)
  rect(g, dark, 0, 14 + step, 2, 4)
  for (const [x, dx] of [[5, step], [10, -step], [18, -step], [22, step]]) {
    line(g, ink, x, 13, x + dx, 19, 4)
    line(g, oak, x + 1, 13, x + dx + 1, 18, 2)
    rect(g, cream, x + dx + 1, 19, 2, 1)
  }
  oval(g, ink, 14, 11, 11, 7)
  oval(g, dark, 14, 11, 10, 6)
  oval(g, wood, 13, 9, 9, 4)
  oval(g, oak, 16, 11, 8, 4)
  rect(g, ink, 10, 4, 10, 10)
  rect(g, red, 11, 5, 8, 8)
  rect(g, gold, 11, 5, 8, 1)
  rect(g, gold, 11, 11, 8, 1)
  rect(g, cream, 14, 7, 2, 3)
  stamp(g, [
    '##...........##..',
    '#w#.........#w#..',
    '#ww##.#####.ww#..',
    '.#sww#ppppp#s#...',
    '..##wooowooo#....',
    '.###owwwooow##...',
    '#ob#oowwwowob#...',
    '.##booowwwobo#...',
    '.#booo#wwo#bo#...',
    '.#bbooowwwbbo#...',
    '#gbbbbooooobb#...',
    '#g#bb#sssssbb#...',
    '#g#b#s#ss#ssb#...',
    '#gg##sssssss#....',
    '.#g#########.....',
    '..#gg#...........',
    '...##............',
  ], 18, 1 + (abs(step) === 2 ? 1 : 0), { '#': ink, w: cream, o: oak, p: pine, s: '#d08d72', g: gold, b: dark })
}

function mage(g: Brush, frame: number, active: boolean) {
  oval(g, shadow, 13, 29, 11, 3)
  rect(g, ink, 20, 9, 3, 20)
  rect(g, gold, 21, 9, 1, 19)
  stamp(g, [
    '...#######..........',
    '....#hhhhh##........',
    '.....##mhhhm#.......',
    '......#mmhhmm#......',
    '......#mmhhhmm#.....',
    '.....#dmhhmhmm#.....',
    '....#dmhhmmhmmd#....',
    '....#dggggggggg#....',
    '..##mmmmmmmmaamm##..',
    '.#hhhmmaaaaawaaamm#.',
    '#mggggggggggggggggm#',
    '.#####ddddddddd####.',
    '....#d##d#####d#....',
    '....#d##a###a#d#....',
    '.....#d######d#.....',
    '....#dhhhaaahhm#....',
    '....#dmmhaaghmm#....',
    '...#mmmdmawhmmmh###.',
    '...#hmmmdagmhmmhgg##',
    '..#hmggmdaam#dhgg#w#',
    '..#mhww#mahm######..',
    '..#mm##mdahmd#......',
    '.#dhmmmdmahmmd#.....',
    '.#mmhmmdaahmmmd#....',
    '#hgggggggggggggh#...',
    '.####ddd#ddd####....',
    '...#####.####.......',
  ], 0, 3, { '#': ink, h: '#af93ff', m: '#7754c1', d: '#402f77', a: aqua, w: cream, g: gold })
  crystal(g, 21, frame > 3 ? 5 : 6, 3, active)
}

function reed(g: Brush, frame: number, active: boolean) {
  oval(g, shadow, 16, 18, 15, 4)
  oval(g, dark, 16, 15, 15, 6)
  oval(g, active ? blue : oak, 16, 15, 14, 5)
  for (let i = 0; i < 6; i++) {
    const x = 5 + i % 3 * 9 + (i < 3 ? 1 : 0), y = 13 + (i > 2 ? 4 : 0)
    for (let j = -1; j <= 1; j++) {
      const tip = y - (j ? 5 : 8) - i % 3
      line(g, '#204038', x, y, x + 4 * j, tip, 2)
      line(g, active ? '#9ed955' : '#ae9140', x, y, x + 4 * j, tip)
      if (j || !active) continue
      oval(g, '#dc5686', x, tip, 2, 2)
      rect(g, cream, x - 1, tip - 1, 2, 2)
    }
    if (active) rect(g, aqua, x - 2 + (frame + i) % 3, y + 1, 3, 1)
  }
}

function rune(g: Brush, frame: number, active: boolean) {
  oval(g, shadow, 14, 21, 13, 3)
  slab(g, 2, 17, 24, 6, true)
  slab(g, 5, 14, 18, 5, true)
  const y = 8 + (active ? round(sin(frame * PI / 4)) : 0)
  oval(g, ink, 14, y, 8, 7)
  oval(g, shale, 14, y, 7, 6)
  crystal(g, 14, y, 3, active)
  if (active) for (let i = 0; i < 6; i++) {
    const a = PI * (i / 3 + frame / 12)
    rect(g, i % 2 ? frost : aqua, 13 + cos(a) * 11, 8 + sin(a) * 7, 2, 2)
  }
}

function logs(g: Brush) {
  for (const [x, y] of [[5, 8], [2, 12], [6, 5]]) {
    rect(g, ink, x, y, 22, 8)
    rect(g, oak, x + 1, y + 1, 21, 6)
    rect(g, wood, x + 1, y + 1, 21, 3)
    rect(g, pine, x + 2, y + 1, 16, 1)
    oval(g, ink, x + 21, y + 4, 4, 4)
    oval(g, pine, x + 21, y + 4, 3, 3)
    rect(g, oak, x + 20, y + 3, 2, 2)
    for (const dx of [3, 13]) {
      rect(g, blue, x + dx, y, 3, 8)
      rect(g, aqua, x + dx, y + 1, 1, 6)
    }
  }
}

function timber(g: Brush) {
  oval(g, shadow, 16, 18, 15, 4)
  logs(g)
}

function rope(g: Brush) {
  oval(g, shadow, 13, 15, 12, 3)
  for (const y of [10, 7]) {
    oval(g, ink, 12, y, 11, 6)
    oval(g, wood, 12, y, 10, 5)
    oval(g, pine, 12, y - 1, 10, 4)
    oval(g, dark, 12, y - 1, 7, 3)
    oval(g, gold, 12, y, 6, 2)
    oval(g, ink, 12, y, 4, 1)
    for (let i = 0; i < 4; i++) line(g, oak, 4 + i * 4, y + 2, 6 + i * 4, y + 4)
  }
  line(g, ink, 18, 9, 22, 14, 4)
  line(g, pine, 19, 10, 23, 15, 2)
}

function rock(g: Brush) {
  oval(g, shadow, 14, 18, 13, 4)
  for (const [x, y, r] of [[11, 11, 10], [20, 14, 7], [6, 16, 5]]) {
    oval(g, ink, x, y, r, r - 1)
    oval(g, shale, x, y, r - 1, r - 2)
    oval(g, stone, x - 1, y - 1, r - 2, r - 3)
    oval(g, ivory, x - 2, y - r + 4, r - 4, 1)
    line(g, shale, x, y - 2, x + 2, y + 1)
  }
}

function flag(g: Brush, frame: number) {
  oval(g, shadow, 10, 29, 8, 2)
  post(g, 3, 10, 20, 6)
  pennant(g, 6, 5, frame)
}
