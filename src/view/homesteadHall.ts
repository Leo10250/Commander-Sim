// The family badge becomes part of the roof on completion of a branch.
// Keep the nave, stairs and team-colour eaves visible underneath each design.
import type { Family, Path } from '../game/content'
import { oval, rect, stamp, type Brush } from './art'

const ink = '#292438',
  iron = '#4d5365',
  ironLight = '#97a2a9',
  brass = '#dd8b3d',
  gold = '#ffcd62',
  sun = '#fff2bb'
const turquoise = '#4befdf',
  wood = '#7c4333',
  bone = '#f1d7a0'
const R = rect

function wheel(g: Brush, x: number, y: number, r: number) {
  for (let j = 0; j < 12; j++) {
    const t = (Math.PI * j) / 6,
      dx = x + r * Math.cos(t),
      dy = y + r * Math.sin(t)
    R(g, ink, dx - 3, dy - 3, 6, 6)
    R(g, brass, dx - 2, dy - 2, 4, 4)
    R(g, gold, dx - 2, dy - 2, 4, 2)
  }
  oval(g, ink, x, y, r, r)
  oval(g, brass, x, y, r - 1, r - 1)
  oval(g, gold, x, y - 1, r - 1, r - 2)
  oval(g, wood, x, y, r - 3, r - 3)
  oval(g, iron, x, y + 1, r - 4, r - 4)
  for (let j = 0; j < 6; j++) {
    const t = (Math.PI * j) / 3
    for (let i = 1; i < r - 2; i++) R(g, gold, x - 1 + i * Math.cos(t), y - 1 + i * Math.sin(t), 2, 2)
  }
  oval(g, ink, x, y, 3, 3)
  oval(g, brass, x, y, 2, 2)
  R(g, sun, x - 1, y - 1, 2, 2)
}
function stack(g: Brush, x: number, h: number) {
  R(g, ink, x - 5, -h, 10, h - 24)
  R(g, iron, x - 4, -h + 1, 8, h - 27)
  R(g, ironLight, x - 3, -h + 1, 3, h - 28)
  for (let y = -h + 6; y < -28; y += 8) {
    R(g, ink, x - 5, y, 10, 3)
    R(g, brass, x - 4, y, 8, 2)
    R(g, gold, x - 3, y, 3, 1)
  }
  R(g, ink, x - 6, -h - 3, 12, 6)
  R(g, brass, x - 5, -h - 1, 10, 3)
  R(g, gold, x - 4, -h - 1, 7, 1)
}
function lens(g: Brush) {
  R(g, ink, -8, -65, 16, 20)
  R(g, iron, -6, -64, 12, 17)
  R(g, turquoise, -5, -64, 10, 16)
  R(g, '#e6ffff', -3, -63, 5, 14)
  for (const y of [-66, -49]) {
    R(g, ink, -10, y, 20, 5)
    R(g, brass, -9, y + 1, 18, 3)
    R(g, gold, -6, y + 1, 9, 1)
  }
  oval(g, '#73fff469', 0, -56, 14, 11)
  R(g, turquoise, -5, -69, 10, 3)
  R(g, '#c2ffff', -3, -71, 6, 5)
}

function engines(g: Brush, modern: boolean, fourth: boolean) {
  if (modern) {
    stack(g, -33, 51)
    stack(g, 33, 44)
  }
  stack(g, -23, modern ? 62 : 52)
  stack(g, 23, modern ? 56 : 48)
  if (fourth) lens(g)
  // Copper pipes return into the sides of the gear housing.
  for (const sign of [-1, 1]) {
    g.save()
    g.scale(sign, 1)
    R(g, ink, 11, -43, 8, 22)
    R(g, brass, 12, -42, 6, 19)
    R(g, gold, 12, -42, 2, 17)
    R(g, ink, 16, -30, 15, 7)
    R(g, brass, 16, -29, 14, 5)
    R(g, gold, 16, -29, 13, 2)
    for (const x of [19, 27]) {
      R(g, ink, x, -30, 3, 7)
      R(g, ironLight, x + 1, -29, 2, 5)
    }
    R(g, ink, 28, -37, 11, 17)
    R(g, iron, 29, -36, 9, 14)
    for (let j = 0; j < 3; j++) R(g, ironLight, 30, -34 + 4 * j, 7, 2)
    for (let j = 0; j < 3; j++) R(g, j % 2 ? gold : brass, 14 + 6 * j, -15, 3, 3)
    g.restore()
  }
  wheel(g, 0, -34, modern ? 12 : 10)
}

function signalHouse(g: Brush, fourth: boolean) {
  for (const sign of [-1, 1]) {
    g.save()
    g.scale(sign, 1)
    for (const edge of [true, false])
      for (let i = 0; i < 22; i++) {
        const x = 15 + Math.round(Math.sin(i / 11) * 15),
          y = -24 - i
        if (edge) R(g, ink, x - 3, y - 2, 8, 5)
        else {
          R(g, ironLight, x - 2, y - 1, 6, 3)
          R(g, '#319691', x + 1, y - 1, 2, 3)
        }
      }
    R(g, ink, 28, -60, 2, 18)
    for (const y of [-52, -48, -44]) {
      R(g, ink, 24, y, 10, 4)
      R(g, ironLight, 25, y, 8, 2)
    }
    oval(g, '#286d7a', 29, -60, 4, 4)
    oval(g, turquoise, 29, -61, 3, 3)
    R(g, '#e6ffff', 27, -62, 2, 2)
    g.restore()
  }
  oval(g, ink, 0, -28, 17, 8)
  oval(g, iron, 0, -29, 15, 6)
  for (const x of [-10, -3, 4]) R(g, turquoise, x, -31, 5, 3)
  R(g, ink, -6, -52, 12, 19)
  R(g, turquoise, -4, -52, 8, 19)
  R(g, '#dcffff', -2, -52, 4, 19)
  oval(g, '#363359', 0, -48, 22, 10)
  oval(g, '#62f3e8', 0, -49, 20, 8)
  oval(g, '#565f8c', 0, -51, 19, 7)
  for (let x = -15; x <= 15; x += 6) R(g, turquoise, x - 1, -50, 3, 2)
  oval(g, ink, 0, -55, 11, 8)
  oval(g, '#38718c', 0, -56, 9, 6)
  oval(g, turquoise, 0, -57, 6, 5)
  if (fourth) {
    oval(g, '#83fff847', 0, -60, 14, 14)
    R(g, turquoise, -3, -71, 6, 14)
    R(g, '#e6ffff', -1, -72, 2, 15)
    R(g, '#c4fdff', -7, -67, 14, 1)
  }
}

function crystal(g: Brush, x: number, y: number, w: number, h: number, active: boolean) {
  const a = active ? '#5e388f' : '#4e346b',
    b = active ? '#9668e0' : '#965fb6'
  for (let i = 0; i <= h; i++) {
    const half = Math.min(w, Math.round(i * 0.7), Math.round((h - i) * 1.6))
    R(g, ink, x - half - 1, y + i, 2 * half + 3, 2)
    R(g, a, x - half, y + i, 2 * half + 1, 1)
    R(g, b, x - Math.floor(half * 0.66), y + i, half + 2, 1)
    R(g, active ? '#9ff7ff' : '#fbdcff', x + Math.floor(half * 0.3), y + i, Math.max(1, half * 0.36), 1)
    if (i < half + 4) R(g, '#fce2ff', x - half, y + i, half, 1)
  }
}
function spires(g: Brush, magic: boolean, fourth: boolean) {
  for (const sign of [-1, 1]) {
    g.save()
    g.scale(sign, 1)
    if (magic) crystal(g, 30, -45, 5, 20, false)
    crystal(g, 20, magic ? -58 : -45, 7, magic ? 33 : 20, false)
    for (let i = 0; i < 10; i++) {
      R(g, ink, 9 + i * 3, -22 - i, 5, 4)
      R(g, gold, 10 + i * 3, -22 - i, 3, 2)
    }
    g.restore()
  }
  crystal(g, 0, fourth ? -70 : -60, 11, fourth ? 48 : 38, fourth)
  // Two curved gold bands hold the central stone to the lintel.
  for (let i = -14; i <= 14; i++) {
    const height = Math.floor((i * i) / 26)
    R(g, ink, i, -26 - height, 1, 4)
    R(g, gold, i, -25 - height, 1, 2)
  }
  if (fourth) {
    oval(g, '#cc9dff5c', 0, -53, 15, 19)
    R(g, '#fff0fb', -6, -57, 13, 2)
    R(g, '#fff', 0, -61, 2, 10)
  }
}

const dragon = [
  '.......hh.........h..',
  '.......bhh.......hh..',
  '...h....bhh......hb..',
  '...hh...bbhh....hhb..',
  '....hh...bhhh..hhb...',
  '.....hh.kkbbhhbhbk...',
  '.....khaamkbkbbkmk...',
  '....kmhaaaammmmaakk..',
  '...kmmkmhhaaaakaaak..',
  '...kmmkmmmaaaaaykkk..',
  '..kaamkkmmmaaakhaakk.',
  '..kaamk.hhkmmammaaakk',
  '..kmamk...hhkmmmmmmmk',
  '..kmmmkk....hkkhkkhkk',
  '.kmmmamk.....h.h..h..',
  '.kmmaamk.............',
  '.kmmmmkk.............',
  'kmmmmmk..............',
]
function roost(g: Brush, fourth: boolean) {
  // Carved dragons face out over the green tiles and flank an amber cupola.
  for (const sign of [-1, 1]) {
    g.save()
    g.scale(sign, 1)
    for (const edge of [true, false])
      for (let j = 0; j < 4; j++) {
        const x = 12 + 5 * j
        for (let i = 0; i < 12; i++) {
          const y = -28 - i - j * 2
          if (edge) R(g, ink, x + i - 2, y, 7, 5)
          else {
            R(g, '#256452', x + i - 1, y + 1, 5, 3)
            R(g, '#69c491', x + i, y + 1, 3, 2)
            R(g, '#b6e5a3', x + i + 1, y + 2, 2, 1)
          }
        }
        R(g, '#ffcb6e', x, -34, 2, 9)
      }
    stamp(g, dragon, 17, -57, { k: ink, b: '#a36735', h: gold, m: '#20585d', a: '#5bbc91', y: sun })
    R(g, '#85563a', 25, -27, 2, 6)
    R(g, gold, 24, -24, 4, 5)
    g.restore()
  }
  if (fourth) {
    oval(g, '#ffcc5e42', 0, -49, 16, 20)
    oval(g, ink, 0, -48, 10, 15)
    oval(g, '#c3673d', 0, -48, 9, 14)
    oval(g, gold, 1, -49, 8, 12)
    oval(g, '#fff1a3', 2, -53, 5, 8)
    R(g, '#ffa447', -3, -46, 4, 3)
    R(g, '#ffc96c', 1, -55, 4, 5)
  }
  for (let i = 0; i < 10; i++) {
    R(g, ink, -11 - i, -26 - i, 22 + i * 2, 2)
    R(g, i % 3 === 0 ? '#6dba89' : '#39806c', -10 - i, -26 - i, 20 + i * 2, 1)
  }
  for (let i = -17; i < 18; i += 6) R(g, gold, i, -32, 2, 4)
  R(g, gold, -19, -36, 38, 2)
}
const skull = [
  '.....kkkkkkk.....',
  '...kkbhhhhhbkk...',
  '..kbhhwwwwwhhbk..',
  '.kbhhhwwwgwwhhbk.',
  '.kbhhwwhggghwhhk.',
  '.kbhwhhhggghhhwk.',
  'khhwkkkhhghkkkwhk',
  'kbhkkkkkhkkkkkhbk',
  'kbhhkkkhhhkkkhhbk',
  '.kbbhbhhkkhhbhbk.',
  '..kkhhhkbbkhhhk..',
  '....kbhhhhhhhk...',
  '....khhkhhkhhk...',
  '.....kkhkhkhk....',
  '.......kkkkk.....',
]
function longhouse(g: Brush, monster: boolean, horde: boolean, fourth: boolean, c: string, d: string) {
  for (const sign of [-1, 1]) {
    g.save()
    g.scale(sign, 1)
    if (horde) {
      R(g, ink, 30, -57, 4, 58)
      R(g, wood, 31, -56, 2, 55)
      for (let i = 0; i < 10; i++) {
        const w = Math.floor(i / 3)
        R(g, ink, 32 - w - 1, -65 + i, w * 2 + 2, 2)
        R(g, bone, 32 - w, -64 + i, w * 2, 1)
      }
      R(g, ink, 22, -52, 20, 4)
      R(g, gold, 24, -51, 16, 1)
      for (let x = -7; x <= 7; x++) {
        const h = 19 - Math.abs(x)
        R(g, ink, 32 + x, -49, 1, h + 1)
        R(g, x < -3 ? d : c, 32 + x, -49, 1, h)
        R(g, sun, 32 + x, -46 + Math.abs(x), 1, 2)
        R(g, gold, 32 + x, -50 + h, 1, 1)
      }
    }
    // Curved tusks, hide cords and roof braces.
    for (const edge of [true, false])
      for (let i = 0; i < 19; i++) {
        const angle = i * 0.085
        const x = Math.round(7 + Math.sin(angle) * (monster ? 29 : 16))
        const y = -34 - Math.round((1 - Math.cos(angle)) * (monster ? 29 : 20))
        const w = Math.round((19 - i) * 0.23)
        if (edge) R(g, ink, x - w - 1, y - w - 1, 2 * w + 3, 2 * w + 3)
        else {
          R(g, monster ? '#ab82c8' : '#bd8053', x - w, y - w, 2 * w + 1, 2 * w + 1)
          R(g, i > 5 ? sun : bone, x - w, y - w, w + 1, w + 1)
        }
      }
    if (monster) {
      for (let i = 0; i < 17; i++) {
        const x = 13 + Math.round(Math.sin(i * 0.13) * 7)
        const w = Math.max(1, 7 - Math.floor(i * 0.4))
        R(g, ink, x - 1, -25 + i * 2, w + 2, 3)
        R(g, bone, x, -25 + i * 2, w, 2)
        R(g, sun, x, -25 + i * 2, 1, 2)
      }
    }
    g.restore()
  }
  if (fourth) {
    if (monster) crystal(g, 0, -64, 8, 24, false)
    else
      for (let i = -3; i <= 3; i++) {
        const h = 21 - Math.abs(i) * 4
        R(g, wood, i * 3 - 2, -43 - h, 5, h + 5)
        R(g, gold, i * 3 - 1, -42 - h, 3, h + 4)
        R(g, '#ff7538', i * 3, -37 - h, 2, h)
      }
  }
  g.save()
  g.scale(2, 2)
  stamp(g, skull, -8, -24, { k: ink, b: '#bd8c64', h: bone, w: sun, g: monster ? '#c16ce4' : '#cc5a3a' })
  g.restore()
}

export function hallCrest(g: Brush, style: Family | Path, era: number, c: string, d: string) {
  if (era === 1) {
    if (style === 'industry') wheel(g, 0, -33, 7)
    else if (style === 'arcane') crystal(g, 0, -45, 6, 20, false)
    else stamp(g, skull, -8, -39, { k: ink, b: wood, h: bone, w: sun, g: '#cc5a3a' })
    return
  }
  if (style === 'modern' || style === 'industry') engines(g, style === 'modern', era === 3)
  else if (style === 'alien') signalHouse(g, era === 3)
  else if (style === 'magic' || style === 'arcane') spires(g, style === 'magic', era === 3)
  else if (style === 'mythic') roost(g, era === 3)
  else longhouse(g, style === 'monster', style === 'horde', era === 3, c, d)
  for (const x of [-27, 26]) {
    R(g, ink, x - 5, -17, 11, 14)
    R(g, d, x - 4, -16, 9, 12)
    R(g, c, x - 3, -16, 7, 11)
    R(g, gold, x - 4, -16, 9, 1)
    for (let j = -2; j <= 2; j++) R(g, sun, x + j, -13 + Math.abs(j), 1, 6 - 2 * Math.abs(j))
  }
}
