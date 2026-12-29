import type { Culture, FrontierTown } from '../game/frontier'
import { canvas, colors, darks, guardEmblem, lights, oval, random, rect, stamp, type Brush } from './art'

type Lot = [x: number, y: number, rank: number]
type Detail = [kind: 'smoke' | 'mill' | 'wheel' | 'fire' | 'lamp' | 'embers' | 'work', x: number, y: number]
type TownArt = { ground: HTMLCanvasElement; details: Detail[] }

// Two world units to a pixel. Keep the east–west street and square
// clear for fighting, including when the last houses have gone up.
const lots: Lot[] = [
  [-33, -15, 0], [33, -15, 0],
  [-55, 13, 1], [55, 13, 1],
  [-58, -32, 2], [58, -32, 2], [-32, 50, 2], [32, 50, 2],
  [-78, -7, 3], [78, -7, 3], [-69, 40, 3], [69, 40, 3],
  [-51, 62, 4], [51, 62, 4], [-81, 21, 4], [81, 21, 4],
]
const ink = '#2a1f30', wood = '#77412d', oak = '#bc723c', straw = '#ffe089'
const sun = '#fff3c4', gold = '#ffbb38', shadow = '#231d3266'
const both = [-1, 1]
const palette = {
  orchard: ['#958a41', '#76512d', '#d89850', '#f2c976', '#ffe4a5'],
  forge: ['#776363', '#413644', '#806d61', '#ac9382', '#d5bba3'],
  raider: ['#a57140', '#7b3e2e', '#c17842', '#eaaa56', '#ffe392'],
  orc: ['#6b5440', '#402e32', '#935939', '#b6784e', '#e0ad6b'],
}
const cache = new Map<string, TownArt>()

function line(g: Brush, color: string, x: number, y: number, u: number, v: number, n = 1) {
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(u - x), Math.abs(v - y))))
  for (let i = 0; i <= steps; i++) rect(g, color, x + (u - x) * i / steps, y + (v - y) * i / steps, n, n)
}

function ground(g: Brush, culture: Culture, level: number) {
  const [soil, dark, path, paving, stone] = palette[culture]
  const rand = random(827)
  const wide = [53, 72, 83, 96, 100][level], high = [39, 54, 60, 64, 71][level]
  oval(g, soil + '9a', 0, 0, wide - 4, high - 4)
  // The village bleeds into the local biome in small clumps, leaving
  // enough of the ground underneath to read even through winter.
  for (let i = 0; i < 580; i++) {
    const a = i * 2.4, r = Math.sqrt(rand())
    const x = Math.cos(a) * wide * r, y = Math.sin(a) * high * r
    oval(g, soil + (r > .94 ? '56' : '91'), x, y, 3 + rand() * 5, 2 + rand() * 3)
    rect(g, (i % 2 ? dark : stone) + '75', x, y, 1 + rand() * 3, 1)
  }
  function road(x: number, y: number, endX: number, endY: number, size: number) {
    const n = Math.max(Math.abs(endX - x), Math.abs(endY - y))
    for (const [extra, c] of [[2, dark + '40'], [1, path], [0, level >= 2 ? paving : path]] as const) {
      for (let i = 0; i <= n; i += 2) {
        const k = i / n
        oval(g, c, x + (endX - x) * k, y + (endY - y) * k + Math.sin(k * 7), size + extra + 1, size + extra)
      }
    }
    for (let i = 0; i < n; i++) {
      const u = rand(), a = x + (endX - x) * u + rand() * 6 - 3, b = y + (endY - y) * u + (rand() - .5) * size * 2
      rect(g, (i % 4 ? stone : dark) + '88', a, b, i % 3 + 1, 1)
    }
  }
  for (const [x, y, rank] of lots) if (rank <= level)
    road(x, y, x * .48, 0, 3)
  road(0, -high + 7, 0, high - 4, 4 + level)
  road(-wide, 0, wide, 0, 4 + level)
  const r = 21 + level * 2
  oval(g, dark, 0, 1, r + 1, r * .73)
  oval(g, paving, 0, 0, r + 1, r * .73)
  oval(g, path, 0, 0, r - 2, r * .73 - 2)
  for (let i = 0; i < r * 2; i++) {
    const a = i * Math.PI / r
    rect(g, i % 3 ? stone : dark, Math.round(Math.cos(a) * r) - 1, Math.sin(a) * (r * .73 - 1), 2, 1)
  }
  for (let i = 0; i < 90; i++) {
    const t = rand() * Math.PI * 2, d = Math.sqrt(rand()) * (r - 4)
    rect(g, (i % 4 ? paving : dark) + '96', d * Math.cos(t) - 1, d * Math.sin(t) * .65, 3, 1)
  }
}

function tree(g: Brush, x: number, y: number) {
  oval(g, shadow, x, y, 10, 4)
  rect(g, ink, x - 2, y - 9, 5, 10)
  rect(g, oak, x - 1, y - 8, 2, 8)
  for (const [dx, dy, r] of [[-4, -10, 6], [4, -11, 7], [0, -16, 6]]) {
    oval(g, '#305134', x + dx, y + dy, r + 1, r)
    oval(g, '#629638', x + dx, y + dy - 1, r, r - 2)
    oval(g, '#a1c53a', x + dx - 2, y + dy - 3, r - 3, 2)
    for (const d of both) {
      rect(g, '#a53027', x + dx + d * 3 - 1, y + dy, 3, 3)
      rect(g, '#ff6543', x + dx + d * 3 - 1, y + dy, 2, 2)
      rect(g, straw, x + dx + d * 3 - 1, y + dy, 1, 1)
    }
  }
}

function truss(g: Brush) {
  rect(g, wood, -13, -4, 27, 6)
  rect(g, oak, -12, -3, 25, 2)
  for (const x of [-11, 0, 11]) {
    rect(g, ink, x - 1, -17, 3, 17)
    rect(g, straw, x - 1, -17, 1, 17)
  }
  for (const side of both) {
    line(g, ink, -13 * side, -16, 0, -25, 3)
    line(g, straw, -13 * side, -16, 0, -25)
    line(g, oak, -10 * side, -15, 9 * side, -3, 2)
  }
  for (const y of [-17, -10]) {
    rect(g, wood, -15, y, 31, 3)
    rect(g, '#ffbf60', -15, y, 31, 1)
  }
  for (const x of [7, 12]) rect(g, ink, x, -12, 2, 15)
  for (let i = -12; i <= 2; i += 3) rect(g, straw, 7, i, 6, 1)
}

function windowPair(g: Brush, y: number, c: string) {
  for (const x of [-9, 5]) {
    rect(g, ink, x, y, 5, 6)
    rect(g, c, x + 1, y + 1, 3, 4)
    rect(g, sun, x + 1, y + 1, 1, 3)
    rect(g, wood, x, y + 3, 5, 1)
    rect(g, straw, x, y + 6, 5, 1)
  }
}

// A half-timbered frame with projecting eaves and a cross gable.
function cottage(g: Brush, high: boolean, yellow: boolean) {
  const y = high ? -20 : -12
  rect(g, ink, -12, y, 25, 2 - y)
  rect(g, '#c17d49', -11, y, 23, -y)
  rect(g, '#ffe4a5', -10, y, 19, -y)
  for (const x of [-11, -4, 3, 10]) rect(g, wood, x, y, 2, -y)
  rect(g, ink, -3, -7, 7, 8)
  rect(g, wood, -2, -6, 5, 6)
  rect(g, gold, 1, -4, 1, 1)
  rect(g, straw, -4, 0, 9, 1)
  windowPair(g, -8, gold)
  if (high) {
    rect(g, wood, -13, -11, 27, 2)
    windowPair(g, -18, '#6fbbbf')
    rect(g, oak, -2, -17, 5, 6)
  }
  rect(g, ink, -10, y - 11, 5, 10)
  rect(g, '#d69a75', -9, y - 10, 3, 10)
  rect(g, wood, -11, y - 12, 7, 3)
  rect(g, straw, -11, y - 12, 7, 1)
  for (let i = 0; i < 11; i++) {
    const w = 9 + Math.ceil(i * .6)
    rect(g, ink, -w, y - 9 + i, w * 2 + 1, 2)
    rect(g, i % 3 ? yellow ? '#f1a332' : '#de5731' : yellow ? '#b66a29' : '#a3392a',
      1 - w, y - 9 + i, w * 2 - 1, 1)
    rect(g, yellow ? '#ffe575' : '#ff9861', 1 - w, y - 9 + i, 3, 1)
  }
  for (let i = 0; i < 10; i++) {
    rect(g, wood, 3 - i, y - 10 + i, i * 2 + 1, 2)
    if (i > 1) rect(g, straw, 5 - i, y - 10 + i, i * 2 - 3, 1)
    rect(g, sun, 3 - i, y - 10 + i, 1, 1)
  }
  rect(g, wood, 1, y - 6, 5, 5)
  rect(g, '#4c98a3', 2, y - 5, 3, 3)
  rect(g, sun, 2, y - 5, 1, 2)
  for (const x of [-9, 5]) {
    rect(g, '#496d30', x, -3, 5, 2)
    rect(g, '#ff5b59', x + 1, -4, 2, 2)
  }
}

function windmill(g: Brush) {
  for (let i = 0; i < 34; i++) {
    const r = 7 + Math.floor(i / 5)
    rect(g, ink, -r - 1, i - 33, r * 2 + 3, 2)
    rect(g, '#c4814b', -r, i - 33, r * 2 + 1, 1)
    rect(g, i % 6 ? '#ffdfa3' : '#dea76d', 1 - r, i - 33, r * 1.3, 1)
  }
  for (let y = -30; y < -4; y += 10) rect(g, wood, -11, y, 23, 2)
  for (let i = 0; i < 13; i++) {
    rect(g, ink, -i - 1, i - 43, i * 2 + 3, 2)
    rect(g, '#c44231', -i, i - 43, i * 2 + 1, 1)
    rect(g, '#ff8852', -i, i - 43, i, 1)
  }
  windowPair(g, -8, '#609499')
  rect(g, wood, -3, -8, 7, 9)
}

function smithy(g: Brush, high: boolean, foundry: boolean, copper = false) {
  const y = high ? -22 : -13
  for (const s of both) {
    if (copper && s < 0) continue
    const x = s * 8, top = y - (foundry ? 20 : 12) - (s < 0 ? 4 : 0)
    rect(g, ink, x - 3, top, 7, y - top)
    rect(g, '#5d5360', x - 2, top, 5, y - top)
    rect(g, '#b7aaa5', x - 2, top, 2, y - top)
    for (let i = top; i < y - 2; i += 6) {
      rect(g, ink, x - 4, i, 9, 4)
      rect(g, '#cc6229', x - 3, i + 1, 7, 2)
      rect(g, gold, x - 3, i + 1, 3, 1)
    }
    rect(g, '#ff741e', x - 2, top, 5, 1)
  }
  rect(g, ink, -13, y, 27, 2 - y)
  for (let i = y; i < 0; i += 3) for (let j = -11; j < 10; j += 6)
    rect(g, i % 2 ? '#916057' : '#af7760', j + (i % 2 ? 1 : 0), i, 5, 2)
  for (const x of [-12, 9]) {
    rect(g, '#425166', x, y, 4, -y)
    rect(g, '#a8bfbe', x, y, 1, -y)
    for (let i = y; i < 0; i += 4) rect(g, straw, x + 2, i, 1, 1)
  }
  for (let i = 0; i < 9; i++) {
    const w = 8 + i
    rect(g, ink, -w - 1, y - 7 + i, w * 2 + 3, 2)
    rect(g, copper ? '#9e4c32' : '#33606d', -w, y - 7 + i, w * 2 + 1, 1)
    rect(g, copper ? '#d97436' : i % 3 ? '#5c96a1' : '#345764', -w, y - 7 + i, w + 3, 1)
    if (copper) for (const x of [-5, 0, 5]) rect(g, '#ffb86e', x, y - 7 + i, 1, 1)
    for (const s of both) rect(g, '#ffc362', s * w - 1, y - 7 + i, 2, 1)
  }
  rect(g, '#bc5926', -16, y + 2, 33, 2)
  rect(g, gold, -16, y + 2, 26, 1)
  if (high) windowPair(g, -17, '#ff752f')
  oval(g, ink, 0, -6, 7, 6)
  rect(g, ink, -7, -6, 15, 7)
  for (let i = 0; i < 3; i++) {
    oval(g, ['#bd3416', '#ff7b23', '#ffdd5c'][i], 0, -4 + i, 5 - i, 4 - i)
  }
  for (const x of [-3, 0, 3]) rect(g, wood, x, -8, 1, 8)
  rect(g, gold, -6, 0, 13, 1)
}

function pavilion(g: Brush, high: boolean, palace: boolean, silk = false, owner = -1) {
  const w = palace ? 26 : 14, h = palace ? 41 : high ? 29 : 22
  for (const s of both) {
    line(g, ink, s * 7, 9 - h, s * (w + 4), 0)
    rect(g, wood, s * (w + 4) - 1, -4, 3, 6)
    rect(g, straw, s * (w + 4) - 1, -4, 3, 1)
  }
  oval(g, ink, 0, -2, w, 5)
  for (let i = 0; i <= h; i++) {
    const top = i / h, r = Math.round(w * (1 - (1 - top) ** 1.35))
    rect(g, ink, -r - 1, i - h, r * 2 + 3, 2)
    const trim = i === h - 3 || i === h - 2 || i === Math.ceil(h * .61)
    rect(g, trim ? gold : owner >= 0 ? darks[owner] : silk ? '#ad5232' : '#a61f36', -r, i - h, 2 * r + 1, 1)
    rect(g, trim ? straw : silk ? '#ffd78b' : owner >= 0 ? colors[owner] : '#eb4237', -r, i - h, r * 1.35, 1)
    for (const s of both) {
      const u = s * r * .6
      rect(g, owner >= 0 ? silk ? colors[owner] : lights[owner] : silk ? '#d33738' : s < 0 ? '#ffb13a' : '#f4772c', u, i - h, Math.max(1, r * .18), 1)
      if (i > h * .6) {
        const mouth = (i - h * .6) * .51
        rect(g, ink, -mouth, i - h, mouth * 2 + 1, 1)
        rect(g, straw, s * mouth, i - h, 1, 1)
      }
    }
  }
  for (let x = -w + 3; x < w; x += 5) {
    rect(g, wood, x, -h * .39, 1, 4)
    rect(g, gold, x - 1, 3 - h * .39, 3, 2)
  }
  rect(g, ink, -1, -h - 7, 3, 9)
  rect(g, gold, 0, -h - 7, 1, 8)
  if (palace) {
    stamp(g, ['..##.......', '.#ww#......', '#ww#.......', '#wg#.......', '#wg#....#..',
      '#wgg#..#w#.', '.#wggggg#..', '..######...'], -4, -h - 11, { '#': ink, w: sun, g: gold })
  } else if (silk) {
    oval(g, ink, 0, -h - 5, 3, 3)
    oval(g, gold, 0, -h - 5, 2, 2)
  } else {
    rect(g, ink, 1, -h - 7, 9, 6)
    rect(g, colors[owner] ?? '#eb3a28', 1, -h - 6, 8, 4)
    rect(g, straw, 1, -h - 6, 4, 1)
  }
}

function lodge(g: Brush, high: boolean, keep: boolean, hide = false, owner = -1) {
  const w = keep ? 23 : 12, h = keep ? 36 : high ? 26 : 19
  for (let x = -w; x < w; x += 4) {
    const top = -h - Math.round(2 * Math.sin(x))
    rect(g, ink, x, top, 5, 2 - top)
    rect(g, '#8d4232', x + 1, top + 1, 3, -top)
    rect(g, '#c36a31', x + 1, top + 1, 1, -top)
    line(g, ink, x + 2, top - 5, x + 2, top - 1, 2)
    rect(g, straw, x + 1, top - 2, 3, 3)
  }
  for (const y of [-4, -h + 3]) {
    rect(g, ink, -w - 1, y, 2 * w + 3, 4)
    rect(g, '#728282', -w, y + 1, 2 * w, 1)
    for (let x = -w + 1; x < w; x += 4) rect(g, gold, x, y + 1, 1, 1)
  }
  oval(g, ink, 0, -h * .59, w, h * .42)
  oval(g, darks[owner] ?? '#4b594c', 0, -h * .63, w - 2, h * .31)
  rect(g, ink, -w * .5, -h * .52, w, h * .55)
  for (const s of both) {
    for (let i = 0; i < h; i++) {
      const x = Math.round(s * w * (.61 + .53 * Math.sin(i / h * 2.25)))
      const r = Math.floor((1 - i / h) * w * .21)
      rect(g, ink, x - r - 1, -h * .25 - i - 1, r * 2 + 3, 2)
      rect(g, '#daa266', x - r, -h * .25 - i, r * 2 + 1, 1)
      rect(g, sun, x - r, -h * .25 - i, r + 1, 1)
    }
    rect(g, '#d9b979', s * (w - 1) - 1, -10, 3, 8)
  }
  g.save()
  g.translate(0, -h + 1)
  if (keep) g.scale(2, 2)
  if (hide) stamp(g, [
    '...#########...', '..#wgggggggh#..', '.#wgggggggghh#.', '.#gggghhhgggh#.',
    '#gg#ggghggg#gh#', '#g###ggggg###h#', '#gg#gg###gg#gh#', '.#ggggg#ggghh#.',
    '..##ggggggh##..', '...#hgggghh#...', '...#hghghgh#...', '....#.#.#.#....',
  ], -7, 0, { '#': ink, w: sun, h: darks[owner] ?? '#a94423', g: colors[owner] ?? '#8bad40' })
  else stamp(g, [
    '...#########...', '..#wwwwwwwwh#..', '.#wwwwwwwwwhh#.', '.#wwwggggwwhh#.',
    '#w####ggg####h#', '#w#gg##g##gg#h#', '#w####ggg####h#', '.#wwwgg#ggwhh#.',
    '..##gg###gh##..', '...#hwwwwhh#...', '...#h#w#w#h#...', '....#.#.#.#....',
  ], -7, 0, { '#': ink, w: sun, h: '#d89957', g: lights[owner] ?? '#a4bb64' })
  g.restore()
  rect(g, lights[owner] ?? '#91ff7b', -w * .42, -1, w * .84, 1)
}

// The last city tier raises a pair of tall landmarks on the ridge.
// The silhouette stays local even after a foreign banner goes up.
function tower(g: Brush, culture: Culture) {
  const forge = culture === 'forge', orc = culture === 'orc', silk = culture === 'raider'
  const wall = forge ? '#567483' : orc ? '#8f4b2d' : silk ? '#d95735' : '#ffda93'
  const trim = forge ? '#e38d3b' : orc ? '#c0cf89' : silk ? '#fff2aa' : '#9f4a2a'
  rect(g, ink, -10, -37, 21, 39)
  rect(g, wall, -9, -36, 19, 36)
  rect(g, ink + '70', 4, -35, 6, 35)
  for (const x of [-9, 7]) rect(g, trim, x, -36, 2, 36)
  for (const y of [-36, -17, -4]) {
    rect(g, ink, -12, y, 25, 4)
    rect(g, trim, -11, y + 1, 23, 2)
    rect(g, straw, -11, y + 1, 16, 1)
  }
  for (const x of [-5, 2]) {
    rect(g, ink, x, -11, 4, 8)
    rect(g, gold, x + 1, -10, 2, 6)
    rect(g, sun, x + 1, -10, 1, 4)
  }
  if (forge) {
    for (let i = 0; i < 3; i++) {
      const y = -46 - i * 4, w = 7 + i * 2
      rect(g, ink, -w, y, w * 2 + 1, 12)
      rect(g, '#d4692a', 1 - w, y + 1, w * 2 - 1, 9)
      rect(g, gold, 3 - w, y + 1, 3, 9)
    }
    oval(g, ink, 0, -54, 12, 4)
    oval(g, '#ff6222', 0, -54, 10, 2)
    oval(g, straw, 0, -54, 7, 1)
    for (let x = -6; x <= 6; x += 4) {
      rect(g, ink, x - 1, -31, 4, 13)
      rect(g, '#ff602b', x, -30, 2, 11)
      rect(g, gold, x, -24, 2, 5)
    }
  } else if (orc) {
    for (const s of both) {
      for (let i = 0; i < 21; i++) {
        const x = s * (7 + Math.sin(i * .127) * 7)
        const w = Math.floor(4 - i / 6)
        rect(g, ink, x - w - 1, -35 - i, 2 * w + 3, 1)
        rect(g, sun, x - w, -35 - i, 2 * w + 1, 1)
      }
    }
    for (let i = -10; i <= 10; i++) {
      const w = Math.round((10 - Math.abs(i)) * .52)
      rect(g, ink, -w - 1, i - 42, 2 * w + 3, 1)
      rect(g, '#54e46d', -w, i - 42, 2 * w + 1, 1)
      rect(g, '#e8ff91', -w, i - 42, w + 1, 1)
    }
    for (const s of both) line(g, straw, 4 * s, -29, -5 * s, -21, 2)
  } else {
    for (let i = 0; i <= 21; i++) {
      const w = Math.round((silk ? .74 : .61) * i)
      rect(g, ink, -w - 1, i - 57, 2 * w + 3, 2)
      rect(g, i % 4 ? '#c94128' : '#952a29', -w, i - 57, w * 2 + 1, 1)
      rect(g, silk ? gold : '#ff8f4a', -w, i - 57, w, 1)
      rect(g, straw, -w, i - 57, 2, 1)
      if (silk) rect(g, '#ff6743', -w * .6, i - 57, w * .5, 1)
    }
    oval(g, ink, 0, -58, 3, 3)
    oval(g, gold, 0, -58, 2, 2)
    if (silk) {
      rect(g, ink, -8, -31, 17, 11)
      for (const x of [-6, 5]) rect(g, gold, x, -31, 2, 11)
      for (const x of [-11, 11]) {
        rect(g, ink, x - 2, -32, 5, 23)
        rect(g, '#f53544', x - 1, -31, 3, 21)
        rect(g, gold, x - 1, -14, 3, 2)
      }
    } else {
      oval(g, ink, 0, -25, 8, 8)
      oval(g, gold, 0, -25, 7, 7)
      oval(g, sun, 0, -25, 6, 6)
      line(g, ink, 0, -25, 0, -30)
      line(g, ink, 0, -25, -3, -22)
    }
  }
}

function market(g: Brush, x: number, y: number, culture: Culture) {
  const cloth = { orchard: '#d34045', raider: '#9d1661', forge: '#23858d', orc: '#747c38' }[culture]
  oval(g, shadow, x, y, 13, 4)
  rect(g, ink, x - 10, y - 9, 21, 10)
  rect(g, oak, x - 9, y - 4, 19, 4)
  rect(g, ink, x - 12, y - 14, 25, 7)
  for (let i = 0; i < 7; i++) {
    const u = x - 10 + 3 * i
    rect(g, i % 2 ? cloth : sun, u, y - 13, 3, 6 + i % 2)
    rect(g, i % 2 ? gold : '#ff6633', u, y - 5 - i % 2, 2, 2)
    rect(g, straw, u, y - 5 - i % 2, 1, 1)
  }
}

function skyline(culture: Culture, level: number, building: boolean, owner: number) {
  const g = canvas(432, 416), details: Detail[] = []
  g.translate(216, 208)
  g.scale(2, 2)
  ground(g, culture, level)
  const orchard = culture === 'orchard', forge = culture === 'forge', orc = culture === 'orc'
  const mature = level >= 3
  const district = (x: number, y: number, paint: () => void) => {
    g.save()
    g.translate(x, y)
    oval(g, shadow, 0, 1, 16, 5)
    paint()
    g.restore()
  }
  const houses: Lot[] = lots.filter(([, , rank]) => rank <= level)
  if (orc || culture === 'raider') {
    if (orc) {
      const r = 46 + level * 10
      for (let j = -r; j <= r; j += 5) {
        const y = -41 - 4 * level + Math.round(16 * (j / r) ** 2)
        const h = 8 + level * 3 + 3 * Number(j % 3 === 0)
        rect(g, ink, j, y - h, 6, h)
        rect(g, wood, j + 1, y - h + 1, 4, h - 2)
        rect(g, oak, j + 1, y - h + 3, 1, h - 3)
        rect(g, straw, j + 1, y - h, 3, 3)
        rect(g, sun, j + 2, y - h - 2, 1, 3)
      }
    } else if (level > 0) {
      for (let i = -60; i <= 60; i++) {
        const y = -64 - 3 * level + 9 * Math.sin(Math.abs(i) / 19)
        rect(g, ink, i, y, 1, 1)
        if (!(i % 7)) for (let j = 0; j < 4; j++)
          rect(g, i % 2 ? colors[owner] ?? '#de274c' : gold, i + j * .5, y + 1 + j, 4 - j, 1)
      }
      for (const x of [-60, 60]) rect(g, wood, x, -64 - 3 * level, 2, 50)
    }
    district(0, -42, () => {
      if (!mature) g.scale(.8, .8)
      if (orc) lodge(g, true, true, false, owner)
      else pavilion(g, true, true, false, owner)
    })
    if (mature) houses.push([-33, -50, 3], [33, -50, 3])
  } else {
    const y = level < 2 ? -33 : -50
    if (orchard) {
      if (level > 0) {
        district(-30, y, () => windmill(g))
        details.push(['mill', -30, y - 27])
      } else tree(g, -15, -33)
    } else {
      district(-30, y, () => smithy(g, true, true))
      details.push(['smoke', -38, y - 46], ['wheel', -30, y - 14])
    }
    if (level > 0) houses.push([30, y, 1])
    else if (orchard) tree(g, 13, -29)
  }
  if (orchard) for (const side of both) {
    tree(g, side * (45 + 10 * level), -24 - level * 4)
    if (level > 1) tree(g, side * 56, 28)
  }
  for (const [x, y, rank] of houses.sort((a, b) => a[1] - b[1])) {
    const high = (mature || (rank === 1 && y < 0)) && y < 24 && Math.abs(x) < 75
    const local = (x < 0) !== ((rank + Math.abs(x)) % 2 === 0)
    const landmark = level === 4 && Math.abs(x) === 58
    district(x, y, () => {
      if (building && (rank === level || landmark)) {
        truss(g)
        details.push(['work', x, y])
      } else if (landmark) {
        tower(g, culture)
        if (forge) details.push(['smoke', x, y - 55], ['embers', x, y - 54])
        if (orc) details.push(['fire', x, y - 53])
      } else if (orchard) {
        cottage(g, high, local)
        if (x === 33 || x === -58) details.push(['smoke', x - 8, y - (high ? 32 : 24)])
      } else if (forge) {
        smithy(g, high, false, local)
        if (x === 33 || x === 55 || x === 78) details.push(['smoke', x + 8, y - (high ? 34 : 25)])
        if (x === 33 || x === -55) details.push(['embers', x, y - 2])
      } else if (orc) lodge(g, high, false, local, owner)
      else pavilion(g, high, false, local, owner)
    })
  }
  for (const s of both) {
    if (level === 0 && orchard) tree(g, s * 39, 24)
    else if (level >= 1) market(g, s * 21, 27, culture)
    if (level >= 2 && orchard) {
      const u = s * 16
      rect(g, wood, u - 6, 36, 13, 23)
      for (let y = 37; y < 58; y += 4) for (let x = u - 5; x <= u + 5; x += 3) {
        rect(g, gold, x, y, 2, 3)
        rect(g, straw, x, y - 1, 1, 2)
      }
    }
    const x = s * (level ? 36 : 23), y = level ? 23 : 18
    rect(g, ink, x - 1, y - 10, 3, 11)
    rect(g, oak, x, y - 10, 1, 10)
    rect(g, ink, x - 4, y - 12, 9, 5)
    rect(g, gold, x - 4, y - 9, 9, 1)
    details.push([orchard ? 'lamp' : 'fire', x, y - 11])
  }
  return { ground: g.canvas, details }
}

function townArt(t: FrontierTown, tick: number, reduced: boolean, owner = t.owner) {
  const building = !!t.built && tick - t.built < 126 && !reduced
  if (t.culture !== 'orc' && t.culture !== 'raider') owner = -1
  const key = t.culture + t.rank + (building ? 'frame' : '') + '/' + owner
  let art = cache.get(key)
  if (!art) {
    art = skyline(t.culture, t.rank, building, owner)
    cache.set(key, art)
  }
  return art
}

const takingColors = (t: FrontierTown, tick: number, reduced: boolean) =>
  !reduced && (t.culture === 'orc' || t.culture === 'raider') && t.owner >= 0 && t.changed && tick - t.changed < 42
export function frontierArt(t: FrontierTown, tick: number, reduced: boolean) {
  return townArt(t, tick, reduced, takingColors(t, tick, reduced) ? -1 : t.owner).ground
}

function rotor(g: Brush, mill: boolean, time: number) {
  g.save()
  if (!mill) {
    oval(g, ink, 0, 0, 12, 12)
    oval(g, '#ca7439', 0, 0, 10, 10)
    oval(g, '#3f434e', 0, 0, 8, 8)
  }
  g.rotate(time + .57)
  const n = mill ? 4 : 8
  for (let i = 0; i < n; i++) {
    g.rotate(Math.PI * 2 / n)
    if (mill) {
      rect(g, ink, -1, -20, 3, 20)
      rect(g, ink, -2, -20, 8, 13)
      rect(g, straw, -1, -19, 6, 11)
      rect(g, sun, 0, -19, 4, 11)
      for (let j = 0; j < 3; j++) rect(g, oak, -1, -18 + 4 * j, 6, 1)
    } else {
      rect(g, '#e09a4e', -1, -11, 3, 11)
      rect(g, gold, -2, -13, 5, 3)
      rect(g, straw, -2, -13, 5, 1)
    }
  }
  oval(g, ink, 0, 0, 4, 4)
  oval(g, gold, 0, 0, 2, 2)
  g.restore()
}

const sigils = {
  orchard: ['...#...', '..##.#.', '.##.#..', '...#...', '.#####.', '#######', '#######', '.#####.', '..#.#..'],
  forge: ['.......', '##...##', '#######', '.#####.', '..###..', '..###..', '.#####.', '#######'],
  raider: ['..##...', '.##....', '##.....', '##.....', '##.....', '###...#', '.#####.', '..###..'],
  orc: ['.#####.', '#######', '#######', '#..#..#', '#######', '.##.##.', '..###..', '..#.#..'],
}
function standard(g: Brush, t: FrontierTown, time: number, raised: number) {
  const s = t.owner
  const light = t.orcs ? '#b3ff47' : s === -1 ? '#f9dd98' : lights[s]
  const cloth = t.orcs ? '#3d2257' : s === -1 ? '#986036' : colors[s]
  const shade = t.orcs ? '#20172f' : s === -1 ? '#6f4432' : darks[s]
  const h = 32 + t.rank * 2, y = -h + Math.round(13 * (1 - raised))
  oval(g, shadow, 0, 2, 10, 4)
  rect(g, ink, -5, -4, 11, 7)
  rect(g, oak, -4, -3, 9, 4)
  rect(g, straw, -4, -3, 9, 1)
  rect(g, ink, -2, -h - 6, 4, h + 6)
  rect(g, gold, -1, -h - 5, 2, h + 4)
  for (let i = 0; i < 7; i++) {
    const r = i < 4 ? i : 6 - i
    rect(g, ink, -r - 1, -h - 9 + i, r * 2 + 3, 1)
    rect(g, i < 3 ? sun : gold, -r, -h - 9 + i, 2 * r + 1, 1)
  }
  const length = Math.ceil((23 + t.rank) * (.39 + .61 * raised))
  const crest = sigils[t.orcs ? 'orc' : t.culture]
  for (let i = 0; i < length; i++) {
    const wave = Math.sin(i * .28 - time * 4)
    const top = y + Math.round(wave * (1.1 + i * .06))
    const x = i + 2
    const cut = Math.max(0, i + 6 - length)
    const face = wave > .73 ? shade : cloth
    if (cut) {
      rect(g, ink, x, top - 1, 1, 10 - cut)
      rect(g, ink, x, top + 7 + cut, 1, 10 - cut)
      rect(g, face, x, top, 1, 8 - cut)
      rect(g, face, x, top + 8 + cut, 1, 8 - cut)
    } else {
      rect(g, ink, x, top - 1, 1, 18)
      rect(g, face, x, top, 1, 16)
      for (let j = 0; j < crest.length; j++) if (crest[j][i - 5] === '#')
        rect(g, t.orcs ? light : sun, x, top + 4 + j, 1, 1)
    }
    rect(g, light, x, top, 1, 2)
    rect(g, t.orcs ? '#7c4994' : gold, x, top + 14, 1, 2)
  }
}

// The guard's shield travels with the cloth. Only two sets of hangings
// are needed, regardless of which culture built the town underneath.
const hangings = new Map<number, HTMLCanvasElement>()
function hanging(s: number) {
  const g = canvas(23, 36)
  const cloth = colors[s], shade = darks[s]
  rect(g, ink, 0, 2, 23, 4)
  rect(g, gold, 1, 3, 21, 2)
  rect(g, sun, 1, 3, 21, 1)
  for (let i = 0; i < 19; i++) {
    const x = i + 2, h = 35 - Math.round(Math.abs(9 - i) * .83)
    rect(g, ink, x, 5, 1, h - 4)
    if (i === 0 || i === 18) continue
    rect(g, i < 4 || i > 14 ? shade : cloth, x, 5, 1, h - 5)
    if (i === 2 || i === 16) rect(g, gold, x, 5, 1, h - 5)
    rect(g, shade, x, h - 5, 1, 3)
    rect(g, gold, x, h - 2, 1, 2)
  }
  for (const x of [4, 10, 16]) {
    rect(g, ink, x, 0, 3, 7)
    rect(g, lights[s], x + 1, 1, 1, 5)
  }
  g.translate(5, 10)
  guardEmblem(g, cloth, shade)
  hangings.set(s, g.canvas)
  return g.canvas
}

function pole(g: Brush, x: number, top: number, base: number) {
  oval(g, shadow, x, base, 5, 2)
  rect(g, ink, x - 2, top, 5, base - top + 1)
  rect(g, oak, x - 1, top, 2, base - top)
  rect(g, gold, x - 2, base - 3, 5, 2)
  stamp(g, ['...k...', '..kwk..', '.kwwgk.', 'kwwgggk', '.kwggk.', '..kgk..'], x - 3, top - 5,
    { k: ink, w: sun, g: gold })
}

function regalia(g: Brush, t: FrontierTown, age: number) {
  const s = t.owner
  if (s === -1) return
  const cloth = colors[s], shade = darks[s], image = hangings.get(s) ?? hanging(s)
  const unfurl = (delay: number) => 1 - (1 - Math.min(1, Math.max(0, (age - delay) / 29))) ** 2
  const runner = Math.round([30, 44, 51, 55, 62][t.rank] * unfurl(4))
  // The carpet unrolls from the new standard down the south road.
  if (runner) {
    rect(g, ink, -9, 2, 19, runner + 2)
    rect(g, shade, -8, 2, 17, runner + 1)
    rect(g, cloth, -5, 2, 11, runner)
    for (const side of both) rect(g, gold, 7 * side, 2, 1, runner)
    for (let y = 8; y < runner - 8; y += 18)
      stamp(g, ['....g....', '...ggg...', '..gg.gg..', '.gg.w.gg.', 'gg.www.gg',
        '.gg.w.gg.', '..gg.gg..', '...ggg...', '....g....'], -4, y, { g: straw, w: sun })
    rect(g, gold, -8, 1 + runner, 17, 2)
    for (let x = -8; x <= 8; x += 2) rect(g, straw, x, 2 + runner, 1, 2)
  }
  const x = [46, 54, 67, 68, 58][t.rank], y = [-52, -58, -66, -68, -69][t.rank]
  for (const side of both) {
    const u = x * side, h = Math.round(36 * unfurl(12))
    if (h) {
      if (t.rank < 4) pole(g, u, y, t.rank >= 2 ? -22 : -10)
      g.drawImage(image, 0, 0, 23, h, u - 11, y, 23, h)
    }
    if (t.rank > 0 && age >= 24) {
      for (let j = -1; j <= 1; j++) {
        const stripe = side * 21 + j * 6 - 1
        rect(g, cloth, stripe, 14, 3, 7)
        rect(g, shade, stripe, 18, 3, 3)
        rect(g, gold, stripe, 20, 3, 1)
      }
    }
    if (t.rank >= 2) {
      const v = Math.round(24 * unfurl(26))
      if (v) {
        pole(g, 43 * side, 24, 54)
        g.drawImage(image, 0, 0, 23, v * 1.5, side * 43 - 7, 24, 15, v)
      }
    }
  }
  if (t.culture === 'orc' && age >= 24) {
    // Crown the old skull above the longhouse door.
    stamp(g, [
      '........k........', '.k.....kwk.....k.', 'kwk...kwgwk...kwk',
      '.kgk.kwgsgwk.kgk.', '.kgwkwgggggwkwgk.', '.kgggggggggggggk.',
      '..kgsssssssssgk..', '..kwwggwwwggwwk..', '..kkkkkkkkkkkkk..',
    ], -8, t.rank >= 3 ? -82 : -76, { k: ink, w: sun, g: gold, s: cloth })
  }
  // A pair of salutes over the roofs as the cloth drops, then a shower
  // of bits of gold over the market. No looping particles once settled.
  if (age >= 132) return
  g.save()
  const confetti = [sun, cloth, gold, lights[s]]
  for (const side of both) for (let i = 0; i < 52; i++) {
    const plaza = i >= 20
    const p = (age - (plaza ? 29 : 8) - i % 7 * 2) / (plaza ? 90 : 72)
    if (p < 0 || p >= 1) continue
    const a = 17 * i + side
    const u = side * ((plaza ? 26 : x) + Math.sin(a) * (plaza ? 65 : 44) * Math.sqrt(p) + 4 * Math.sin(i + p * 8))
    const v = (plaza ? 12 : y + 17) + 45 * p - (plaza ? 101 : 54) * 4 * p * (1 - p) * (.68 + .32 * Math.cos(a))
    g.globalAlpha = Math.min(1, (1 - p) * 4)
    if (i % 6 === 0) {
      rect(g, gold, u - 1, v - 3, 3, 8)
      rect(g, sun, u, v - 5, 1, 12)
      rect(g, sun, u - 4, v, 9, 1)
    } else {
      rect(g, confetti[i % 4], u, v, i % 3 + 1, 3)
      rect(g, sun, u, v, 2, 1)
    }
  }
  g.restore()
}

// Occupation leaves the old town recognisable underneath a line of stakes.
function stakes(g: Brush) {
  for (const s of both) {
    g.save()
    g.scale(s, 1)
    for (let i = 0; i < 6; i++) {
      const x = 13 + i * 6, y = 9 + i, h = i % 2 ? 13 : 17
      oval(g, shadow, x, y, 5, 2)
      line(g, ink, x - 2, y - 4, x + 1, y - h, 5)
      line(g, '#773f46', x - 1, y - 4, x + 2, y - h, 3)
      line(g, oak, x - 1, y - 4, x + 2, y - h, 1)
      stamp(g, ['....k..', '...kwk.', '..kwwk.', '.kwwyk.', 'kwwyyyk', 'kkkkkkk'], x + 1, y - h - 4,
        { k: ink, w: sun, y: straw })
    }
    line(g, ink, 10, 2, 42, 7, 4)
    line(g, '#957182', 11, 3, 42, 8, 1)
    for (let i = 0; i < 6; i++) rect(g, straw, 14 + i * 6, 4 + i, 1, 1)
    g.restore()
  }
}

function ashes(g: Brush, time: number) {
  for (const side of both) {
    g.save()
    g.translate(33 * side, -19)
    oval(g, '#26173080', 0, -5, 16, 10)
    line(g, ink, -10, -14, 5, 0, 3)
    line(g, ink, 9, -10, 1, 0, 3)
    for (let i = 0; i < 17; i++) {
      const phase = (time * .32 + i / 17 + side * .13 + 1) % 1
      const x = phase * 24 + Math.sin(i * 8 + time) * (3 + 10 * phase)
      const r = 4 + phase * (i % 2 ? 8 : 12) + (i % 4)
      g.globalAlpha = .92 * (1 - phase)
      oval(g, i % 3 ? '#362839' : '#675663', x, -9 - phase * 57, r, r - 2)
    }
    for (let i = 0; i < 16; i++) {
      const phase = (time * .97 + i * .38) % 1
      const x = Math.sin(i * 13) * 8 + phase * 7
      g.globalAlpha = 1 - phase
      rect(g, i % 3 ? '#ff5b26' : gold, x, -3 - phase * (11 + i), 2, 4)
      rect(g, sun, x, -3 - phase * (11 + i), 1, 1)
    }
    g.restore()
  }
}

// Families rebuild a piece of home by the south-west road. Four small
// sprites serve every combination of host settlement, rank and owner.
const quarters = new Map<Culture, HTMLCanvasElement>()
function quarter(g: Brush, t: FrontierTown, tick: number, time: number, reduced: boolean) {
  const culture = t.quarter
  if (!culture) return
  let image = quarters.get(culture)
  if (!image) {
    const q = canvas(64, 64)
    q.translate(32, 52)
    oval(q, shadow, 0, 2, 23, 8)
    oval(q, palette[culture][2], 0, 1, 22, 7)
    if (culture === 'orchard') {
      windmill(q)
      tree(q, -14, 4)
    } else if (culture === 'forge') smithy(q, true, true)
    else if (culture === 'raider') pavilion(q, true, true)
    else lodge(q, true, true)
    image = q.canvas
    quarters.set(culture, image)
  }
  const age = reduced || !t.founded ? 1 : Math.max(0, Math.min(1, (tick - t.founded) / 74))
  g.save()
  g.translate(-[42, 57, 61, 81, 81][t.rank], [43, 49, 54, 64, 64][t.rank])
  g.scale(.81, .81 * (1 - .86 * (1 - age) ** 3))
  g.imageSmoothingEnabled = false
  g.drawImage(image, -32, -52)
  if (culture === 'orchard' || culture === 'forge') {
    g.save()
    g.translate(0, culture === 'orchard' ? -27 : -14)
    rotor(g, culture === 'orchard', time)
    g.restore()
  }
  if (age < 1) for (let i = 0; i < 18; i++) {
    const phase = (age + i * .13) % 1
    g.globalAlpha = 1 - age
    rect(g, i % 2 ? gold : sun, Math.sin(i * 2.4) * 23, -phase * 49, 2, 3)
  }
  g.restore()
}

// Animated parts are separate from the expensive town sheets. A still
// frame works for fog memory and for players using reduced motion.
export function frontierFlags(g: Brush, t: FrontierTown, tick: number, reduced: boolean) {
  const time = reduced ? 0 : tick / 60 + t.id * 1.37
  const art = townArt(t, tick, reduced)
  g.save()
  // A wave of light travels out of the square. The canvas and carved
  // shields behind it take the new colours, even after the army leaves.
  if (takingColors(t, tick, reduced)) {
    const radius = Math.max(0, tick - t.changed) * 6.8
    g.save()
    g.beginPath()
    g.arc(0, 0, radius, 0, Math.PI * 2)
    g.clip()
    g.drawImage(art.ground, -art.ground.width / 2, -art.ground.height / 2)
    g.restore()
    for (let i = 0; i < 80; i++) {
      const r = radius - i * 7 % 28
      if (r < 0 || r > 200) continue
      const x = r * Math.cos(i * 2.4), y = r * Math.sin(i * 2.4)
      rect(g, i % 2 ? gold : sun, x - 2, y - 3, 4, 6)
      if (i % 7 === 0) rect(g, sun, x - 7, y - 1, 14, 2)
    }
  }
  g.scale(2, 2)
  for (const [kind, x, y] of art.details) {
    g.save()
    g.translate(x, y)
    if (kind === 'mill' || kind === 'wheel') rotor(g, kind === 'mill', time * (kind === 'mill' ? .66 : -1.2))
    if (kind === 'smoke' && !t.scorched) {
      for (let i = 0; i < 6; i++) {
        const phase = (time * .61 + i / 6 + Math.abs(x) * .73) % 1
        const r = 2 + phase * 4
        g.globalAlpha = .63 * (1 - phase)
        oval(g, t.culture === 'forge' ? '#514558' : '#fff0dc',
          Math.sin(time * 2 + phase * 7) * 2 + phase * 10, -phase * 22, r, r - 1)
      }
    }
    if (kind === 'lamp' || kind === 'fire' || kind === 'embers') {
      const color = t.culture === 'orc' ? t.owner === -1 ? '#8dff50' : lights[t.owner] : '#ff8324'
      oval(g, color + '38', 0, -2, 9, 8)
      if (kind === 'lamp') {
        rect(g, ink, -3, -6, 7, 7)
        rect(g, gold, -2, -5, 5, 5)
        rect(g, sun, -1, -4, 3, 3)
      } else {
        for (let i = -2; i <= 2; i++) {
          const h = 7 - Math.abs(i * 2) + Math.round(Math.sin(time * 12 + i * 5) * 2)
          rect(g, color, i, -h, 2, h + 1)
          rect(g, sun, i, -h / 2, 1, h / 2 + 1)
        }
      }
    }
    if (kind === 'work') {
      for (let i = 0; i < 12; i++) {
        const phase = (i / 12 + time * 1.45) % 1
        g.globalAlpha = 1 - phase
        rect(g, i % 3 ? straw : sun, 12 * Math.sin(i * 12) + phase * 5, -3 - phase * 29, 2, 2)
      }
    }
    g.restore()
  }
  const age = t.changed && !reduced ? Math.max(0, tick - t.changed) : Infinity
  regalia(g, t, age)
  quarter(g, t, tick, time, reduced)
  if (t.scorched) ashes(g, time)
  if (t.orcs) stakes(g)
  standard(g, t, time, Math.min(1, age / 34))
  g.restore()
}
