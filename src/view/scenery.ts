import type { Building, SiteName, Structure } from '../game/content'
import { BUILDINGS, TECHNIQUES } from '../game/content'
import { colors, darks, lights, canvas, oval, rect, type Brush } from './art'
import { flag } from './terrain'
import { Texture } from 'pixi.js'

const ink = '#2a262d',
  light = '#f2d38c',
  stone = '#827c84'
type House = Building | SiteName | 'rubble' | 'scaffold'

function house(g: Brush, k: House, c: string, d: string, hi: string) {
  const R = (v: string, x: number, y: number, w: number, h: number) => rect(g, v, x, y, w, h)
  function cone(x: number, y: number, r: number, n: number) {
    for (let i = 0; i < n; i++) {
      const w = Math.max(1, Math.round((r * (i + 1)) / n))
      R(ink, x - w - 1, y - n + i, w * 2 + 2, 1)
      R(d, x - w, y - n + i, w * 2, 1)
      R(c, x - Math.floor(w / 2), y - n + i, w + Math.floor(w / 2), 1)
      if (i % 4 === 0) R(hi, x + Math.floor(w * 0.5), y - n + i, Math.ceil(w / 2), 1)
    }
    R(ink, x - r - 1, y, r * 2 + 2, 2)
  }
  const window = (x: number, y: number) => {
    R(ink, x - 2, y, 5, 8)
    R('#ffba58', x - 1, y + 1, 3, 6)
    R('#fff1a5', x, y + 1, 2, 3)
    R('#66392c', x - 2, y + 4, 5, 1)
  }
  function tower(x: number, y: number, w: number, h: number, roof = false) {
    R(ink, x - w - 1, y - h - 1, w * 2 + 2, h + 3)
    R(stone, x - w, y - h, 2 * w, h + 1)
    R('#b2afb1', x - w + 6, y - h, 2 * w - 6, h)
    for (let i = 1; i < h; i += 5) {
      R('#69626d', x - w, y - i, w * 2, 1)
      for (let j = (i % 2) * 4; j < 2 * w; j += 9) R('#756e75', x - w + j, y - i, 1, 5)
    }
    R(ink, x - w - 3, y - h, w * 2 + 6, 6)
    R('#bbb6b1', x - w - 2, y - h, w * 2 + 4, 4)
    for (let j = -w - 2; j < w + 1; j += 6) {
      R(ink, x + j - 1, y - h - 5, 6, 7)
      R('#ccc7b9', x + j, y - h - 4, 4, 6)
      R('#e5e3cd', x + j, y - h - 4, 4, 1)
    }
    R(d, x - 4, y - h + 5, 8, 14)
    R(c, x - 3, y - h + 5, 6, 12)
    R(light, x - 1, y - h + 9, 2, 4)
    if (roof) cone(x, y - h, w + 5, 19)
  }
  function cottage(x: number, y: number, w: number, h: number) {
    R(ink, x - w - 1, y - h, w * 2 + 2, h + 2)
    R('#cb8551', x - w, y - h, w * 2, h)
    R('#ecd49b', x - w + 5, y - h, w * 2 - 6, h)
    for (let i = -w; i < w; i += 8) R('#725042', x + i, y - h, 2, h)
    cone(x, y - h + 2, w + 5, h)
    R(ink, x - 4, y - 10, 8, 11)
    R('#654337', x - 3, y - 9, 6, 10)
    R(light, x + 1, y - 5, 1, 2)
    if (w > 12) {
      window(x - 10, y - 12)
      window(x + 9, y - 12)
    }
  }
  oval(g, '#264d3e55', -3, 1, 30, 11)
  oval(g, '#a57847', 0, -2, 27, 11)
  oval(g, '#d8b565', 1, -3, 26, 10)
  if (k === 'rubble') {
    for (let i = 0; i < 11; i++) {
      const x = i * 4 - 20,
        y = -3 + Math.sin(i * 34) * 6
      R(ink, x, y - 3, 8, 6)
      R(i % 2 ? stone : '#958673', x + 1, y - 2, 6, 4)
    }
    return
  }
  if (k === 'scaffold') {
    for (const y of [-1, -14, -29]) {
      R(ink, -21, y, 42, 5)
      R('#bd7d43', -20, y + 1, 40, 3)
    }
    for (const x of [-19, 16]) {
      R(ink, x, -34, 5, 41)
      R('#f0c67a', x + 1, -33, 2, 40)
    }
    for (let i = 0; i < 34; i++) R('#784a32', i - 16, -i, 3, 5)
    return
  }
  if (k === 'keep' || k === 'castle' || k === 'bastion' || k === 'fort') {
    const tall = k === 'castle' || k === 'keep'
    tower(0, -4, 16, tall ? 42 : 29, tall)
    for (const dir of [-1, 1]) tower(dir * (tall ? 21 : 15), 0, 8, tall ? 27 : 20, k === 'castle')
    R(ink, -6, -14, 13, 16)
    R('#684632', -5, -13, 11, 15)
    for (let i = 0; i < 4; i++) R(ink, -5 + i * 3, -13, 1, 15)
  } else if (k === 'wall' || k === 'gate') {
    for (let i = -4; i <= 4; i++) {
      const y = i * 3
      R(ink, -5, y - 19, 11, 22)
      R('#81533f', -4, y - 18, 9, 19)
      R('#c88b56', -3, y - 17, 6, 2)
    }
    if (k === 'gate') {
      R(ink, -7, -23, 15, 33)
      R('#f4b865', -7, -22, 14, 4)
      R(c, -6, -17, 12, 5)
    }
  } else if (k === 'tower' || k === 'outpost') {
    tower(0, -2, 10, k === 'tower' ? 34 : 25, true)
  } else if (k === 'ferry') {
    for (let i = -5; i <= 5; i++) {
      R(ink, -23, i * 2 - 1, 46, 4)
      R('#b77a42', -22, i * 2, 44, 2)
    }
    R(ink, -2, -35, 3, 34)
    for (let i = 1; i <= 22; i++) R(i % 7 ? hi : c, 1, -34 + i, i, 1)
    R(ink, -13, -11, 31, 8)
    R('#dd9953', -11, -10, 27, 4)
  } else if (k === 'ashwick' || k === 'bramble') {
    cottage(-16, -4, 10, 13)
    cottage(4, -7, 14, 18)
    cottage(16, 1, 9, 11)
    for (const x of [-14, -10, -6]) R('#e9c178', x, 0, 3, 7)
  } else if (k === 'yard' || k === 'barracks' || k === 'training' || k === 'range') {
    cottage(-5, -3, 18, k === 'yard' ? 17 : 21)
    if (k === 'range' || k === 'training') {
      for (const i of [1, -1]) R(ink, 16 + 4 * i, -10, 3, 15)
      for (const [r, color] of [
        [10, ink],
        [9, '#fff4ca'],
        [6, c],
        [4, '#fff4ca'],
        [2, '#b73736'],
      ] as const)
        oval(g, color, 17, -12, r, r)
    } else {
      for (let i = -1; i < 2; i++) {
        R(ink, 17 + i * 4, -21, 2, 23)
        R('#c2d3d5', 17 + i * 4, -22, 1, 4)
      }
      R(ink, 12, -9, 16, 9)
      R('#aa743e', 13, -8, 14, 7)
      R(light, 13, -6, 14, 2)
    }
  } else if (k === 'mine' || k === 'den' || k === 'lair' || k === 'roost') {
    for (const [x, y, r] of [
      [-12, -9, 13],
      [3, -14, 17],
      [14, -6, 10],
    ]) {
      oval(g, ink, x, y, r, r)
      oval(g, stone, x, y - 1, r - 2, r - 2)
      oval(g, '#bca78c', x + 3, y - 6, r / 2, r / 2)
    }
    oval(g, ink, 1, -4, 9, 11)
    if (k === 'mine') for (const x of [2, 7, 13]) rect(g, '#ffde50', x, 0, 6, 4)
    if (k === 'roost' || k === 'lair') for (const x of [-6, 4]) oval(g, '#ffeeac', x, 0, 5, 7)
  } else if (k === 'wagon') {
    R(ink, -17, -18, 34, 17)
    R('#c08245', -16, -17, 32, 15)
    for (let i = -13; i <= 13; i += 5) R('#4c4554', i, -24, 3, 19)
    R('#583c33', -16, -25, 33, 4)
    for (const x of [-10, 10]) {
      oval(g, ink, x, 0, 6, 6)
      oval(g, '#d89858', x, 0, 4, 4)
    }
  } else if (['sanctuary', 'shrine', 'mageTower', 'observatory', 'ruins'].includes(k)) {
    tower(0, -2, 12, k === 'mageTower' ? 32 : 19, true)
    const high = k === 'mageTower' ? -52 : -40
    for (let i = -7; i <= 7; i++)
      R(Math.abs(i) > 4 ? '#6d3ac4' : '#bdc8ff', -7 + Math.abs(i), high + i, 15 - 2 * Math.abs(i), 1)
    R('#fff', 0, high - 4, 3, 7)
  } else {
    cottage(0, -2, 21, 19)
    if (k === 'warCamp' || k === 'lodge' || TECHNIQUES.some((v) => v === k)) {
      for (const x of [-18, 18]) {
        R(ink, x - 2, -32, 5, 32)
        R(light, x - 1, -33, 3, 7)
      }
      R(c, -10, -20, 20, 6)
    } else {
      R(ink, -18, -44, 11, 28)
      R('#9c5947', -17, -43, 9, 24)
      R(stone, -19, -44, 13, 4)
      R(ink, 10, -14, 13, 15)
      R('#fc9535', 12, -10, 9, 7)
      R('#fff67e', 14, -8, 5, 5)
    }
  }
}

export function artFor(k: House, s: number) {
  const g = canvas(88, 98)
  g.translate(44, 77)
  const neutral = s < 0
  house(g, k, neutral ? '#bd6541' : colors[s], neutral ? '#763c34' : darks[s], neutral ? '#ffc573' : lights[s])
  if (!neutral && k !== 'wall' && k !== 'rubble' && k !== 'scaffold' && BUILDINGS.some((v) => v === k))
    flag(g, 18, -14, s === 0 ? 0 : 1, 1, 24)
  const tex = Texture.from(g.canvas)
  tex.source.scaleMode = 'nearest'
  return tex
}
export function buildingArt(p: Structure): House {
  return !p.hp ? 'rubble' : p.progress < 1 ? 'scaffold' : p.kind
}
