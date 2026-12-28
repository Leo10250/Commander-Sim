import type { Building, Family, Legend, Path } from '../game/content'
import { materials } from './legendArt'
import { oval, rect, type Brush } from './art'
import { hallCrest } from './homesteadHall'

type Style = Family | Path | null
type Civil = Family | 'alien' | 'stone' | 'wood'
export const districtKind = (era: number, style: Style): Civil =>
  !era
    ? 'wood'
    : style === 'alien'
      ? 'alien'
      : style === 'industry' || style === 'modern'
        ? 'industry'
        : style === 'arcane' || style === 'mythic' || style === 'magic'
          ? 'arcane'
          : style
            ? 'savage'
            : 'stone'

// Shared palette for roofs, foundations and streets. Flags and shields keep
// their team colours even when two neighbours follow the same branch.
export const masonry = {
  wood: { edge: '#572e26', middle: '#9a512c', front: '#cb8541', shine: '#ffe098', light: '#ffbf47' },
  stone: { edge: '#3e4360', middle: '#787f93', front: '#bec8cd', shine: '#fff2d7', light: '#ffc553' },
  industry: { edge: '#292339', middle: '#504955', front: '#73656a', shine: '#d5ae8d', light: '#ff942b' },
  alien: { edge: '#21243e', middle: '#36435e', front: '#597797', shine: '#acdbfb', light: '#50ffcf' },
  arcane: { edge: '#30255e', middle: '#66579b', front: '#b6bbec', shine: '#f0ffe9', light: '#51fcfc' },
  savage: { edge: '#4b2827', middle: '#7c3f33', front: '#bb6433', shine: '#ffda9e', light: '#ff683e' },
}
const ink = '#1c1b30',
  cream = '#fff5c6',
  gold = '#ffc64b'
export function facade(g: Brush, era: number, style: Style, c: string, d: string, hi: string, legend?: Legend) {
  const type = districtKind(era, style)
  const tint = legend && materials[legend]
  const p = tint ? { edge:tint.d, middle:tint.m, front:tint.h, shine:'#fffee8', light:tint.a } : masonry[type]
  const high = era === 3,
    stronghold = era >= 2
  const dragon = style === 'mythic',
    beast = style === 'monster'
  const magic = type === 'arcane',
    forge = type === 'industry',
    alien = type === 'alien',
    savage = type === 'savage',
    wood = type === 'wood'
  const R = (color: string, x: number, y: number, w: number, h: number) => rect(g, color, x, y, w, h)
  function box(x: number, y: number, w: number, h: number, color: string, edge = ink) {
    R(edge, x, y, w, h)
    R(color, x + 1, y + 1, w - 2, h - 2)
  }
  function line(x: number, y: number, l: number, v: number, color: string, t = 1) {
    const n = Math.max(1, Math.abs(l - x), Math.abs(v - y))
    for (let i = 0; i <= n; i++) R(color, x + ((l - x) * i) / n, y + ((v - y) * i) / n, t, t)
  }
  function diamond(x: number, y: number, w: number, h: number, color: string) {
    for (let j = -h; j <= h; j++) {
      const r = Math.round(w * (1 - Math.abs(j) / h))
      R(color, x - r, y + j, 2 * r + 1, 1)
    }
  }
  function glow(x: number, y: number, r: number, col = p.light) {
    for (let i = 2; i <= 5; i++) oval(g, col + '24', x, y, (r * i) / 5, (r * i) / 5)
  }
  function gem(x: number, y: number, w: number, h = w * 2) {
    glow(x, y, w * 2.4)
    diamond(x, y, w + 1, h + 1, ink)
    diamond(x, y, w, h, p.light)
    for (let i = 0; i < w; i++) R('#3a8fdb', x + i, y - h + (i * h) / w, 1, ((h - 1) * (w - i) * 2) / w)
    line(x - 1, y - h + 2, x - 1, y + h - 2, cream)
    line(x - w + 1, y, x, y + 2, cream)
  }
  function slab(x: number, y: number, w: number, h: number) {
    box(x, y, w, h, p.middle)
    R(p.front, x + 2, y + 1, w - 6, h - 3)
    R(p.shine, x + 2, y + 1, w - 6, 1)
    for (let j = 0; j < h - 6; j += 6) {
      const b = y + 6 + j
      R(p.middle, x + 1, b, w - 5, 1)
      for (let i = j % 4 ? 4 : 9; i < w - 6; i += 10) {
        R(p.middle, x + i, b - 4, 1, 4)
        R(p.shine, x + i - 3, b - 4, 3, 1)
      }
    }
    R(p.edge, x + 1, y + h - 3, w - 2, 2)
    if (forge || alien) {
      for (let j = 4; j < h - 3; j += 7) for (let i of [x + 2, x + w - 4]) R(p.shine, i, y + j, 1, 1)
    }
  }
  function stack(x: number, bottom: number, h: number) {
    box(x - 4, bottom - h, 9, h, p.middle)
    R(p.shine, x - 3, bottom - h + 1, 2, h - 2)
    for (let i = 1; i < h; i += 8) {
      box(x - 5, bottom - h + i, 11, 4, forge ? '#bf6333' : p.front)
      R(gold, x - 4, bottom - h + i + 1, 4, 1)
    }
    box(x - 6, bottom - h - 2, 13, 5, p.front)
    R(p.light, x - 4, bottom - h, 9, 1)
  }
  function crest(x: number, y: number, w: number, h: number) {
    box(x - w, y, w * 2 + 1, h, d)
    R(c, x - w + 1, y + 1, 2 * w - 3, h - 3)
    R(hi, x - w + 1, y + 1, w, 2)
    diamond(x, y + (h >> 1), Math.max(1, w - 2), Math.max(1, (h >> 1) - 3), cream)
  }
  function arch(x: number, y: number, w: number, h: number, lit = false) {
    for (let i = 0; i < 3; i++) {
      const r = w - i * 2,
        top = y - h + i * 2,
        col = [ink, p.shine, lit ? '#e14e1b' : '#241d30'][i]
      oval(g, col, x, top + 5, r, 5)
      R(col, x - r, top + 5, 2 * r + 1, y - top - 4)
    }
    R(lit ? gold : '#392840', x - w + 5, y - 6, 2 * w - 9, 7)
    if (lit) {
      R(cream, x - w + 5, y - 2, 2 * w - 9, 3)
      glow(x, y - 5, 13)
    } else
      for (let i = 0; i < 3; i++)
        R(i === 0 ? p.front : p.middle, x - w - i, y + i * 2 + 1, 2 * w + i * 2 + 1, 2)
  }
  function roof(x: number, y: number, w: number, h: number) {
    if (forge || alien) {
      if (forge) {
        box(x - w, y - 5, w * 2 + 1, 7, p.edge)
        for (let i = -w + 3; i < w - 4; i += 6) line(x + i, y, x + i + 3, y - 4, '#ee9033', 2)
      } else {
        oval(g, ink, x, y - 5, w, 8)
        oval(g, p.light, x, y - 6, w - 1, 6)
        oval(g, p.edge, x, y - 7, w - 3, 6)
        oval(g, p.front, x, y - 8, w - 5, 5)
        box(x - 2, y - 20, 5, 10, p.light)
        oval(g, p.light, x, y - 19, 3, 3)
      }
      return
    }
    const dark = dragon
      ? '#154450'
      : beast
        ? '#3e224f'
        : magic
          ? '#3a2872'
          : savage
            ? '#5a2825'
            : wood
              ? '#873e22'
              : d
    const mid = dragon
      ? '#218375'
      : beast
        ? '#8b3989'
        : magic
          ? '#7653cb'
          : savage
            ? '#bd4e24'
            : wood
              ? '#d98736'
              : c
    const sun = dragon
      ? '#8de7b8'
      : beast
        ? '#e184ce'
        : magic
          ? '#b298ff'
          : savage
            ? '#ff9a49'
            : wood
              ? '#ffd472'
              : hi
    for (let i = 0; i <= h; i++) {
      const v = i / h,
        half = Math.max(1, Math.round(w * (magic ? v * v : wood ? Math.sqrt(v) : v)))
      R(ink, x - half - 1, y - h + i, half * 2 + 3, 2)
      R(i % 5 === 4 ? dark : mid, x - half, y - h + i, 2 * half + 1, 1)
      R(dark, x + Math.round(half * 0.3), y - h + i, half * 0.7 + 1, 1)
      R(sun, x - half, y - h + i, 2 + (i % 5 === 1 ? Math.floor(half * 0.5) : 0), 1)
    }
    box(x - w - 2, y, w * 2 + 5, 4, p.edge)
    R(magic ? p.light : p.shine, x - w - 1, y + 1, w * 2 + 3, 1)
    if (dragon) {
      diamond(x, y - h, 3, 6, gold)
      for (const s of [-1, 1]) {
        line(x + s * (w - 7) - 1, y, x + s * (w + 2) - 1, y - 6, ink, 3)
        line(x + s * (w - 7), y, x + s * (w + 2), y - 6, gold, 2)
      }
    } else if (magic) gem(x, y - h, 3, 6)
    if (savage)
      for (let s of [-1, 1]) {
        line(x + s * 4 - 1, y - 3, x + w * s - 1, y - h + 2, ink, 5)
        line(x + s * 4, y - 3, x + w * s, y - h + 2, cream, 3)
        line(x + w * s + 1, y - h + 2, x + (w + 2) * s + 1, y - h - 5, cream, 1)
      }
  }
  function litWindow(x: number, y: number) {
    box(x - 3, y - 10, 7, 11, ink)
    R(p.light, x - 2, y - 9, 4, 8)
    R(cream, x - 2, y - 9, 2, 5)
    R(p.edge, x - 2, y - 5, 5, 1)
    R(p.shine, x - 4, y, 9, 1)
  }
  function roundel(x: number, y: number, r: number) {
    oval(g, ink, x, y, r + 2, r + 2)
    oval(g, gold, x, y, r + 1, r + 1)
    oval(g, d, x, y, r - 1, r - 1)
    diamond(x, y, r - 5, r - 2, cream)
    diamond(x, y, r - 2, r - 5, cream)
    diamond(x, y, 2, 2, gold)
  }
  // The third age builds a second tier. In the fourth, its towers break
  // away from the roofline into a skyline specific to the chosen path.
  function turret(x: number, bottom: number, h: number, w: number) {
    const y = bottom - h
    slab(x - w, y, 2 * w + 1, h)
    box(x - w - 2, y - 3, 2 * w + 5, 6, high ? gold : p.shine)
    if (forge) {
      stack(x, y, high ? 17 : 10)
      for (let i = -3; i <= 3; i += 3) R(p.light, x + i - 1, y + 5, 2, h - 9)
    } else if (alien) {
      oval(g, ink, x, y - 6, w + 2, 5)
      oval(g, p.light, x, y - 7, w, 3)
      box(x - 2, y + 2, 5, h - 4, p.light)
      gem(x, y - 15, 3, 6)
    } else {
      roof(x, y - 2, w + 1, high ? 15 : 10)
      litWindow(x, y + 14)
      if (h > 27) crest(x, y + 15, 4, h - 17)
    }
  }
  function horn(s: number, x: number, y: number, w: number, h: number) {
    for (const edge of [true, false])
      for (let i = 0; i <= h; i++) {
        const t = i / h,
          dx = s * (x + Math.round(w * (1 - (1 - t) ** 3)))
        const radius = Math.round(6 * (1 - t)) + Number(edge)
        R(edge ? ink : '#b17354', dx - radius, y - i, 2 * radius + 1, 3)
        if (!edge) R(cream, dx - radius, y - i, radius + 1, 2)
      }
  }
  function pinnacle() {
    if (forge) {
      // The reactor sits inside a copper pressure vessel.
      box(-14, -81, 29, 42, p.edge)
      for (const x of [-11, -3, 5]) box(x, -77, 7, 30, '#ff7021')
      for (const y of [-84, -66, -48]) box(-17, y, 35, 6, gold)
      stack(0, -77, 13)
    } else if (alien) {
      for (const s of [-1, 1]) {
        line(s * 30, -50, s * 18, -81, ink, 6)
        line(s * 30, -49, s * 18, -80, p.light, 3)
        gem(s * 19, -81, 4, 9)
      }
      oval(g, ink, 0, -79, 16, 6)
      oval(g, p.light, 0, -79, 14, 4)
      oval(g, p.edge, 0, -79, 10, 3)
      gem(0, -79, 6, 14)
    } else if (magic) {
      // Pointed mandorla behind the jewel, or the golden dragon sun.
      const light = dragon ? gold : p.light
      for (let j = 0; j < 16; j++) {
        const a = (j * Math.PI) / 8
        diamond(Math.round(23 * Math.cos(a)), -68 + Math.round(23 * Math.sin(a)), 2, 4, light)
      }
      for (const [r, col] of [
        [21, ink],
        [19, light],
        [17, p.edge],
        [14, dragon ? '#ae4126' : '#6340ba'],
      ] as const)
        oval(g, col, 0, -68, r, r)
      if (dragon) {
        oval(g, gold, 0, -68, 12, 12)
        oval(g, cream, -3, -72, 6, 6)
      } else gem(0, -73, 8, 17)
    } else if (savage) {
      for (const s of [-1, 1]) horn(s, 16, -49, 18, 41)
      if (beast) {
        diamond(0, -68, 16, 24, ink)
        diamond(0, -68, 14, 22, '#cf61e4')
        diamond(0, -69, 12, 12, '#edfe8e')
        diamond(0, -69, 3, 12, ink)
      } else {
        for (let i = -2; i <= 2; i++) {
          const x = i * 8,
            y = -83 + Math.abs(i) * 6
          box(x - 2, y, 5, -40 - y, p.middle)
          diamond(x, y, 5, 11, ink)
          diamond(x, y, 4, 9, gold)
          diamond(x - 1, y, 1, 7, cream)
        }
      }
    } else {
      turret(0, -38, 36, 9)
    }
  }
  function palace() {
    oval(g, '#12132677', 0, 3, stronghold ? 43 : 36, 11)
    if (stronghold) {
      for (const s of [-1, 1]) {
        if (high) turret(s * 44, 0, 46, 7)
        else turret(s * 14, -29, 29, 7)
      }
      if (high) pinnacle()
      else if (forge || savage) {
        box(-10, -57, 21, 29, p.edge)
        for (const x of [-6, 0, 6]) box(x - 2, -54, 5, 14, p.light)
      }
    }
    for (let s of [-1, 1]) {
      const x = s * (stronghold ? 30 : 24)
      const top = era === 1 ? -23 : high ? -45 : -37
      if (forge || alien) {
        slab(x - 11, -29, 23, 32)
        litWindow(x, -5)
      } else {
        slab(x - 10, top, 20, 4 - top)
        roof(x, top, 11, era === 1 ? 15 : 18)
        litWindow(x, top + 15)
        box(x - 11, top + 17, 22, 4, p.front)
        if (stronghold) crest(x, top + 20, 4, 10)
      }
    }
    slab(-24, -39, 49, 43)
    if (!style) {
      roof(0, -38, 26, high ? 30 : era === 2 ? 25 : 20)
      roundel(0, -32, 10)
      if (high) {
        for (let i = -1; i <= 1; i++) diamond(i * 6, -64 - Math.abs(i) * 3, 2, 6, gold)
        R(cream, -8, -61, 17, 2)
      }
    } else if (era === 1) {
      if (forge) {
        stack(-16, -27, 24)
        stack(16, -27, 24)
      }
      roof(0, -32, 24, 20)
      hallCrest(g, style, 1, c, d)
    } else hallCrest(g, style, era, c, d)
    for (let s of [-1, 1]) {
      if (era === 1 || !style) crest(s * 17, -30, 5, 16)
      litWindow(s * 16, 0)
    }
    arch(0, 3, 11, 22, forge || magic || alien)
    if (forge || alien) {
      // The open furnace has a second, much larger incandescent core.
      if (forge) {
        const y = era === 1 ? -34 : -33
        for (const [r, col] of [
          [8, ink],
          [7, '#ff5724'],
          [5, gold],
          [3, cream],
        ] as const)
          oval(g, col, 0, y, r, r)
        glow(0, y, 17)
      }
    }
    if (magic && !dragon && era > 1) {
      gem(0, -48, 9, high ? 19 : 14)
      for (const a of [-1, 1]) gem(a * 30, -46, 4, 9)
    }
    if (savage)
      for (const a of [-1, 1])
        for (let i = 0; i < 10; i++) {
          const w = 5 - Math.floor(i * 0.5)
          R(ink, a * (11 + i) - w, -3 - i * 2, w * 2, 4)
          R(cream, a * (11 + i) - w + 1, -3 - i * 2, w * 2 - 2, 2)
        }
  }
  function blockhouse(k: 'tower' | 'fort' | 'castle' | 'bastion') {
    const h = k === 'tower' ? 35 : k === 'fort' ? 33 : k === 'castle' ? 46 : era ? 29 : 20
    const w = k === 'castle' ? 17 : k === 'fort' ? 14 : k === 'tower' ? 11 : 10
    // Keep the central deck clear for the animated weapon. Widen the base
    // with flying buttresses in III and separate outriggers in IV.
    if (stronghold)
      for (const s of [-1, 1]) {
        const x = (w + (high ? 10 : 7)) * s
        const y = -h + (high ? 4 : 12)
        line(x - 2, -3, s * (w - 3) - 2, 5 - h, ink, 7)
        line(x - 1, -3, s * (w - 3) - 1, 6 - h, high ? gold : p.front, 4)
        if (high) {
          slab(x - 5, y + 6, 11, 1 - y)
          if (magic || alien) gem(x, y, 5, 10)
          else if (forge) {
            box(x - 6, y - 3, 13, 9, p.edge)
            box(x - 4, y, 9, 5, p.light)
          } else if (savage) horn(s, Math.abs(x), y + 14, 7, 24)
          else roof(x, y + 6, 6, 11)
          crest(x, y + 9, 4, 12)
        } else {
          const ledge = Math.min(-12, y + 3)
          slab(x - 4, ledge, 9, 4 - ledge)
          box(x - 5, ledge - 2, 11, 5, p.shine)
          R(p.light, x - 2, ledge + 4, 4, 6)
        }
      }
    if (!high && (k === 'fort' || k === 'castle'))
      for (const s of [-1, 1]) {
        const x = (w + 5) * s
        slab(x - 7, 16 - h, 14, h - 13)
        litWindow(x, 29 - h)
        for (let j = -5; j <= 6; j += 5) box(x + j - 2, 11 - h, 5, 8, p.front)
      }
    if (wood) {
      for (const s of [-1, 1]) {
        box(s * (w - 2) - 2, -h, 6, h + 2, p.front)
        R(p.shine, s * (w - 2) - 1, 5 - h, 1, h - 6)
      }
      for (const thickness of [4, 2])
        for (const s of [-1, 1])
          line(-w * s - 1, -3, w * s - 1, 7 - h, thickness === 4 ? ink : p.front, thickness)
    } else {
      slab(-w, -h, w * 2 + 1, h + 3)
      box(-w - 2, -4, w * 2 + 5, 8, p.middle)
      if (forge) {
        for (let i = -4; i <= 4; i += 4) box(i - 1, -h + 10, 4, h - 14, p.light)
      }
      if (magic || alien) {
        diamond(0, 2 - (h >> 1), 7, 12, p.edge)
        gem(0, 2 - (h >> 1), 4, 8)
      }
      if (!forge && !magic && !alien) crest(0, -h + 8, 5, h - 13)
    }
    if (stronghold) {
      box(-w - 6, 5 - h, 2 * w + 13, 6, p.edge)
      for (let x = -w - 3; x < w + 3; x += 5) R(high ? gold : p.light, x, 7 - h, 3, 2)
    }
    box(-w - 4, -h, w * 2 + 9, 8, p.edge)
    R(p.front, -w - 3, -h + 1, w * 2 + 7, 4)
    R(p.shine, -w - 3, -h + 1, w * 2 + 7, 1)
    if (savage || magic) for (const i of [-1, 1]) diamond(i * (w + 2), -h - 2, 2, 7, p.shine)
    R(d, -5, -h + 2, 11, 5)
    R(c, -4, -h + 2, 9, 3)
    R(hi, -2, -h + 2, 4, 2)
  }
  function post(k: Building | 'ashwick' | 'bramble' | 'outpost') {
    const barracks = k === 'barracks',
      training = k === 'training' || k === 'range',
      village = k === 'ashwick' || k === 'bramble'
    const w = village ? 17 : barracks ? 23 : k === 'outpost' ? 12 : 18
    const h = wood ? 16 : (barracks ? 28 : 22) + (high ? 5 : 0)
    if (stronghold) {
      const x = w + (village ? 7 : 3)
      if (high || village) {
        for (const s of [-1, 1]) turret(x * s, 0, high ? h + 4 : h - 3, 7)
      }
      // Stepped clerestory, then an elevated nave. Leave the openings
      // of the real chimneys at their original smoke coordinates.
      if (forge) {
        box(-w + 3, -h - 12, 2 * w - 5, 16, p.edge)
        for (let i = 7 - w; i < w - 4; i += 5) R(p.light, i, -h - 9, 3, 5)
        if (high) {
          box(-6, -h - 28, 13, 21, p.middle)
          box(-8, -h - 30, 17, 6, gold)
          diamond(0, -h - 18, 4, 5, p.light)
        }
      } else if (alien) {
        oval(g, ink, 0, -h - 12, high ? 25 : 16, 8)
        oval(g, p.light, 0, -h - 13, high ? 24 : 15, 5)
        oval(g, p.edge, 0, -h - 14, high ? 21 : 13, 4)
        if (high) gem(0, -h - 27, 6, 10)
      } else {
        slab(-11, -h - 15, 23, 22)
        roof(0, -h - 14, 13, high ? 19 : 12)
        if (savage && high) for (const s of [-1, 1]) horn(s, 9, -h - 10, 15, 24)
        if (!savage) for (const s of [-1, 1]) litWindow(s * 7, -h - 2)
      }
    } else if (village)
      for (let s of [-1, 1]) {
        slab(s * 20 - 9, -17, 19, 19)
        roof(s * 20, -16, 10, 13)
        litWindow(s * 22, -2)
      }
    if (forge || k === 'smith' || k === 'foundry' || k === 'factory') {
      stack(-12, -h + 8, 28)
      if (barracks || k === 'factory' || k === 'foundry') stack(10, -h + 5, 19)
    }
    slab(-w, -h, w * 2 + 1, h + 3)
    roof(0, -h, w + 2, wood ? 14 : stronghold ? 12 : 17)
    if (stronghold) R(high ? gold : p.shine, -w - 2, -h + 2, 2 * w + 5, 2)
    const active = k === 'foundry' || k === 'factory' || k === 'smith'
    arch(0, 2, barracks || k === 'factory' ? 10 : 8, h - 6, active)
    for (let s of [-1, 1]) {
      if (w > 14) litWindow(s * (w - 5), -2)
    }
    if (barracks || k === 'yard') {
      box(-8, -h - 6, 17, 14, d)
      R(c, -6, -h - 5, 13, 11)
      if (barracks) {
        for (let s of [-1, 1]) {
          line(-5 * s, -h - 4, 4 * s, 5 - h, cream, 2)
          line(s * 2, 6 - h, s * 6, 2 - h, gold, 2)
        }
      } else
        for (let i = -1; i <= 1; i++) {
          line(-4, i * 3 + 2 - h, 0, i * 3 - h, cream)
          line(0, i * 3 - h, 4, i * 3 + 2 - h, cream)
        }
    }
    if (training) {
      for (let i of [-4, 4]) box(16 + i, -19, 4, 25, '#bd7f40')
      if (k === 'range') {
        for (const [r, col] of [
          [11, ink],
          [10, cream],
          [8, c],
          [5, cream],
          [3, '#c02e35'],
        ] as const)
          oval(g, col, 18, -11, r, r)
      } else {
        box(6, -17, 26, 4, '#deaa68')
        box(13, -21, 11, 10, cream)
        crest(18, -12, 4, 11)
      }
    } else if (active) {
      box(-7, -h - 7, 15, 13, ink)
      R(gold, -5, -h - 5, 11, 3)
      R(gold, -3, -h - 2, 5, 5)
      R(cream, -4, -h + 2, 8, 2)
      if (k === 'factory') for (let j = -1; j <= 1; j++) box(j * 5 - 2, -18, 5, 7, c)
    }
  }
  // A matched pair of sentries frames the landmark's existing signature
  // object. The middle remains clear for eggs, the observatory, or a mask.
  function wings() {
    if (!stronghold) return
    for (const s of [-1, 1]) turret(29 * s, 1, high ? 41 : 24, 7)
    if (high) {
      if (savage) for (const s of [-1, 1]) horn(s, 7, -27, 12, 38)
      else if (dragon) {
        roof(0, -31, 22, 21)
        roof(0, -43, 14, 20)
      } else if (magic) gem(0, -57, 7, 12)
      else if (alien) gem(0, -61, 5, 10)
    }
  }
  return { palace, blockhouse, post, wings }
}
