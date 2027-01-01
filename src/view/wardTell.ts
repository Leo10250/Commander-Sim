import type { Zone } from '../game/content'
import { TILT } from '../game/model'
import { canvas, oval, rect, stamp, type Brush } from './art'

const mint = {
  k: '#132439', d: '#075360', s: '#0d9589', m: '#2ee4ae',
  h: '#99ffdb', w: '#fffdd7', ground: '#007f891b', light: '#4afdd814',
}
const rival = {
  k: '#2c203b', d: '#4c3656', s: '#776285', m: '#b28da5',
  h: '#e6c3b8', w: '#ff9478', ground: '#3927461b', light: '#80678314',
}
const originalMint = { ...mint, ground: '#007f895c', light: '#4afdd82e' }
const originalRival = { ...rival, ground: '#39274652', light: '#80678328' }
const shield = [
  '...kkk...',
  '.kkwwwkk.',
  'kwwmmmhwk',
  'kwmswsdhk',
  'khmhwhdhk',
  'khmswsdhk',
  '.khmsdhk.',
  '.kkhmhkk.',
  '..kkhkk..',
  '...kkk...',
]
const crest = [
  '......kkk......',
  '...kkkwwwkkk...',
  'kkkwwwhhhwwwkkk',
  'kwwhmmsssdddhwk',
  'kwmmsshhhsddshk',
  'khmsshhwhhsdshk',
  'khmshhwwwhhdshk',
  'khmsdshwhsddshk',
  '.khmsdhwhddshk.',
  '.khmsddhdddshk.',
  '..khmsddddshk..',
  '...khmsddshk...',
  '....khmsdhk....',
  '.....khhhk.....',
  '......kkk......',
]
const barred = [
  'kkk.......kwwkk',
  'khhkkkkkkkwwdhk',
  'khmhhhhhhwwdmhk',
  'khsmsdddwwdsmhk',
  'khsmdddwwddsmhk',
  'khsmddwwdddsmhk',
  'khsmdwwddddsmhk',
  '.khswwddddsmhk.',
  '.khwwdddddsmhk.',
  '..kwwddddsmhk..',
  '.kwwdddddshk...',
  'kwwkkmddshk....',
  'kk...khmhk.....',
  '......khk......',
  '.......k.......',
]

// Bake each fixed spell radius once. The foot of the wall stays on the
// gameplay boundary. Only the stone and motes rise above the ground.
const walls = new Map<number, HTMLCanvasElement>()
function battlements(r: number, b: number, own: boolean, original: boolean) {
  // Changing views mid-spell must also switch the cached ground fill.
  const key = (own ? 1 : -1) * (r * 2 + Number(original))
  const saved = walls.get(key)
  if (saved) return saved
  const p = original ? (own ? originalMint : originalRival) : (own ? mint : rival)
  const g = canvas(2 * r + 9, 2 * b + 21)
  g.translate(r + 4, b + 10)
  oval(g, p.ground, 0, 0, r, b)
  oval(g, p.light, 0, 0, r - 3, b - 3)
  for (const side of [-1, 1]) {
    // Walk the projected edge in screen columns. Join the steep sections
    // at the two ends so no daylight shows through the wall.
    for (const outline of [true, false]) {
      let prev = side * b
      for (let x = 0; x <= r; x++) {
        const y = side * Math.round(b * Math.sqrt(1 - (x / r) ** 2))
        const top = Math.min(prev, y), bottom = Math.max(prev, y)
        const raised = (x + 2) % 10 < 5
        const h = own ? (raised ? 6 : 3) : 3
        for (const u of [-x, x]) {
          if (outline) {
            rect(g, p.k, u - 1, top - h - 1, 3, bottom - top + h + 3)
          } else {
            rect(g, p.s, u, top - h, 1, bottom - top + h + 1)
            rect(g, p.m, u, top - h + 1, 1, 1)
            rect(g, raised && own ? p.w : p.h, u, top - h, 1, 1)
            rect(g, p.d, u, bottom - 1, 1, 1)
            rect(g, p.m, u, bottom, 1, 1)
          }
        }
        prev = y
      }
    }
  }
  if (own) {
    const x = Math.round(r * .67), y = Math.round(b * Math.sqrt(1 - (x / r) ** 2))
    for (const side of [-1, 1]) stamp(g, shield, side * x - 4, y - 8, p)
  }
  // Leave the caster's feet and aim marks clear in the middle.
  stamp(g, own ? crest : barred, -7, Math.round(b * .41) - 7, p)
  walls.set(key, g.canvas)
  return g.canvas
}

export function wardTell(g: Brush, z: Pick<Zone,'tx'|'ty'|'radius'>, scale: number, own: boolean, quiet: boolean, tick: number, original=false) {
  const r = Math.max(16, Math.round(z.radius / 2)), b = Math.round(r * TILT)
  const sprite = battlements(r, b, own, original)
  g.save()
  g.translate(z.tx, z.ty)
  g.scale(z.radius / r, z.radius / b)
  g.imageSmoothingEnabled = false
  g.drawImage(sprite, -r - 4.5, -b - 10.5)
  if (own && !quiet && scale * z.radius > 42) {
    const alpha = g.globalAlpha
    for (let i = 0; i < 16; i++) {
      const a = i * 2.4, d = .6 + .29 * Math.sin(i * 7) ** 2
      const t = (tick / 96 + i * .618) % 1
      const x = r * d * Math.cos(a), y = b * d * Math.sin(a) - t * 9
      g.globalAlpha = alpha * Math.sin(t * Math.PI)
      rect(g, mint.m, x, y, 1, 4)
      rect(g, mint.w, x, y, 1, 2)
      if (i % 3 === 0 && t > .3 && t < .62) rect(g, mint.h, x - 1, y + 1, 3, 1)
    }
  }
  g.restore()
}

export function wardBadge(g: Brush, x: number, y: number, tick: number, quiet: boolean) {
  g.save()
  g.translate(x, y)
  g.scale(2, 2)
  stamp(g, shield, -4, -5, mint)
  if (!quiet && tick % 90 < 14) {
    rect(g, mint.w, -4, -5, 1, 3)
    rect(g, mint.w, -5, -4, 3, 1)
  }
  g.restore()
}
