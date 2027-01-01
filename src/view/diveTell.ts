import type { Zone } from '../game/content'
import { clamp } from '../game/model'
import { canvas, rect, stamp, type Brush } from './art'
import { dangerRim } from './groundRing'

const ink = '#36142a', hot = '#fff3ac'
const wing = [
  'kkk..............',
  'kwwkkk...........',
  '.kgwwwkkk........',
  '.krgggwwwkkk.....',
  '..kkrrggggwwkkk..',
  '....kkkrrggggwwkk',
  '.....kwkkrrggggwk',
  '.....krwwkkrrgggk',
  '......kkkggkkrrrk',
  '.........kkkrkkk.',
  '............kk...',
]
let wings: HTMLCanvasElement | undefined
function feather() {
  if (wings) return wings
  const g = canvas(wing[0].length, wing.length)
  stamp(g, wing, 0, 0, { k: ink, r: '#da2526', g: '#ff8b29', w: hot })
  return wings = g.canvas
}

// The damaging patch left after landing has its own, smaller radius.
// Flames stay on that boundary. There is no countdown on a live fire.
export function burningGround(g: Brush, z: Zone, quiet: boolean, scale = 1) {
  if (z.radius <= 0) return
  g.save()
  g.translate(z.tx, z.ty)
  dangerRim(g, z.radius, scale)
  const t = quiet ? 0 : Math.floor((z.total - z.left) * 10)
  const size = Math.min(1.75 / scale, z.radius / 34)
  g.scale(size, size)
  for (let i = 0; i < 8; i++) {
    const a = (i + .5) * Math.PI / 4, r = z.radius / size - 2
    const x = Math.round(r * Math.cos(a)), y = Math.round(r * Math.sin(a))
    const h = 5 + Math.round(2 * Math.sin(t * .86 + i * 6.8)), dx = Math.round(1.5 * Math.sin(t + i * 5))
    rect(g, ink, x - 3, y - 3, 7, 5)
    rect(g, '#ec3720', x - 2, y - h, 5, h)
    rect(g, '#ff8421', x - 1 + dx, y - h - 2, 2, h)
    rect(g, '#ffb12e', x - 1, y - h * .6, 3, h * .6)
    rect(g, hot, x, y - 2, 1, 2)
    if (h > 6) rect(g, '#ffd451', x + dx * 2, y - h - 5, 1, 2)
  }
  g.restore()
}

// The ground is already tilted. Keep the tips of the wings over the
// landing rim, leaving the centre visible all the way to touchdown.
export function diveTell(g: Brush, z: Zone, scale: number, quiet: boolean) {
  const t = clamp(1 - z.left / z.total, 0, 1), r = z.radius
  g.save()
  g.translate(z.tx, z.ty)
  dangerRim(g, r, scale, t, z.left, true)
  if (!quiet && r * scale > 44) {
    const pixel = 2 / scale
    for (let i = 0; i < 10; i++) {
      const a = (i + .5) * Math.PI / 5, life = (t * 2 + i * .61) % 1, d = r - (2 + life * 3) * pixel
      rect(g, life < .35 ? hot : '#ff7431', Math.cos(a) * d, Math.sin(a) * d - life * 3 * pixel, pixel, 2 * pixel)
    }
  }
  // Eruptions use the same footprint but have no dragon.
  if ((z.source !== -1 || z.owner !== -1) && r * scale > 27) {
    const width = Math.min(r * .4, 35 / scale), height = width * .82
    const rise = quiet ? 0 : (1 - t) * height * .37
    g.imageSmoothingEnabled = false
    for (let i = 0; i < 2; i++) {
      g.scale(-1, 1)
      g.drawImage(feather(), -r - width * .48, -height * .72 - rise, width, height)
    }
  }
  g.restore()
}
