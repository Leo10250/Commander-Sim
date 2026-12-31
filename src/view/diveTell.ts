import type { Zone } from '../game/content'
import { clamp } from '../game/model'
import { canvas, oval, rect, stamp, type Brush } from './art'

const tau = Math.PI * 2, ink = '#36142a', hot = '#fff3ac', scorch = '#cb071f78'
const radius = 48, center = radius + 2, size = 2 * center + 1
const rims = new Map<number, HTMLCanvasElement>()

// The landing leaves a smaller, continuously damaging patch. Keep the
// coals inside that new edge, without any of the countdown's closing teeth.
let ashes: HTMLCanvasElement | undefined
function scorchedEarth() {
  if (ashes) return ashes
  const g = canvas(65, 65)
  oval(g, '#320f29dc', 32, 32, 32, 32)
  oval(g, '#fc502b', 32, 32, 31, 31)
  oval(g, '#5b202d', 32, 32, 30, 30)
  g.globalCompositeOperation = 'destination-out'
  oval(g, ink, 32, 32, 29, 29)
  g.globalCompositeOperation = 'source-over'
  oval(g, '#42142c91', 32, 32, 29, 29)
  for (let i=0; i<75; i++) {
    const a = i*2.4, r = i%3 ? 29 + Math.sin(i*23) : 16 + Math.cos(i)*9
    rect(g, i%4 ? '#ba3027' : '#ffb72e', 31+r*Math.cos(a),32+r*Math.sin(a),3,1)
  }
  return ashes = g.canvas
}

export function burningGround(g: Brush, z: Zone, quiet: boolean) {
  g.save()
  g.translate(z.tx, z.ty)
  g.scale(z.radius/31.5,z.radius/31.5)
  g.imageSmoothingEnabled = false
  g.drawImage(scorchedEarth(), -32.5, -32.5)
  const t = quiet ? 0 : Math.floor((z.total-z.left)*10)
  for (let i=0; i<17; i++) {
    const a = i*2.4, r = i%4 ? 26 : 15, x = Math.round(r*Math.cos(a)), y = Math.round(r*Math.sin(a))
    const h = 5+Math.round(3*Math.sin(t*.86+i*6.8)), dx = Math.round(1.5*Math.sin(t+i*5))
    rect(g, ink, x-3, y-4, 7, 5)
    rect(g, '#ec3720', x-2, y-h, 5, h)
    rect(g, '#ff8421', x-1+dx, y-h-2, 2, h)
    rect(g, '#ffb12e', x-1, y-h*.6, 3, h*.6)
    rect(g, hot, x, y-2, 1, 2)
    if (h>6) rect(g, '#ffd451', x+dx*2, y-h-5, 1, 2)
  }
  g.restore()
}

// Four runs of coals light clockwise together. Keep the actual edge fixed
// halfway through the bright stroke, even when the last teeth turn white.
function coal(x: number, y: number, beat: number) {
  const d = Math.hypot(x, y)
  if (d >= radius + 2) return ''
  if (d < radius - 13) return scorch
  const turn = Math.atan2(y, x) / tau + 1
  const step = (turn * 48) % 12
  if (d > radius + .8) return ink
  const lit = step < beat, tooth = Math.round(turn * 16)
  const height = tooth % 4 === 0 ? 12 : tooth % 2 === 0 ? 8 : 6
  const across = Math.abs(turn - tooth / 16) * tau * radius
  const depth = d - radius + height - across * 1.85
  if (depth >= 0) {
    if (depth < 2.4) return ink
    if (depth < 4) return '#b32027'
    if (lit) return depth < 6 ? '#ff8e20' : hot
    return depth < 6 ? '#f73825' : '#ff8331'
  }
  if (d > radius - 2.2) {
    if (step % 1 < .13) return lit ? '#ef642a' : '#901929'
    if (lit) return d > radius - 1.2 ? hot : '#ffa420'
    return d > radius - .8 ? '#ff3520' : '#af102a'
  }
  if (d > radius - 3.4) return ink
  return d > radius - 6 ? '#c82323b5' : scorch
}

// One tiny nearest-neighbour sprite per timing step, shared across sizes.
function rim(beat: number) {
  const cached = rims.get(beat)
  if (cached) return cached
  const g = canvas(size, size)
  for (let y = -center; y <= center; y++) {
    let start = -center, color = ''
    for (let x = -center; x <= center; x++) {
      const next = coal(x, y, beat)
      if (color === next) continue
      if (color) rect(g, color, start + center, y + center, x - start, 1)
      start = x
      color = next
    }
  }
  // Short, angular fissures. The centre stays clear for the player.
  for (let i = 0; i < 9; i++) {
    const a = i * tau / 9 + .18
    for (let j = 0; j < 12 + i % 5; j++) {
      const r = 43 - j, bend = Math.abs(j - 6) * .65 - 3
      const x = center + Math.cos(a) * r - Math.sin(a) * bend
      const y = center + Math.sin(a) * r + Math.cos(a) * bend
      rect(g, '#691629bb', x, y, 2, 2)
      if (j < beat) rect(g, '#ff772c', x, y, 1, 1)
    }
  }
  rims.set(beat, g.canvas)
  return g.canvas
}

let shadow: HTMLCanvasElement | undefined
function wings() {
  if (shadow) return shadow
  const g = canvas(43, 25)
  const half = [
    '.....................#',
    '....................##',
    '....................##',
    '#...................##',
    '.####..............###',
    '..########.........###',
    '...##########......###',
    '...############....###',
    '....############.#####',
    '....##################',
    '....##################',
    '....##################',
    '....##################',
    '...###...#############',
    '...#......############',
    '..........###...######',
    '..........##.....#####',
    '..........#.....#.####',
    '................######',
    '.................#####',
    '..................####',
    '...................###',
    '...................###',
    '....................##',
  ]
  stamp(g, half.map(row => row + row.slice(0, -1).split('').reverse().join('')), 0, 0, { '#': '#240e29' })
  shadow = g.canvas
  return shadow
}

// The caller has already projected the ground by TILT. Position and radius
// come directly from the hit test, never the dragon's animated body.
export function diveTell(g: Brush, z: Zone, scale: number, quiet: boolean) {
  const t = clamp(1 - z.left / z.total, 0, 1), r = z.radius, span = size * r / radius
  g.save()
  g.translate(z.tx, z.ty)
  g.imageSmoothingEnabled = false
  g.drawImage(rim(Math.min(12, Math.floor(t * 13))), -span / 2, -span / 2, span, span)
  if (!quiet && r * scale > 32) {
    const pixel = Math.max(1.5 / scale, r / 39)
    for (let i = 0; i < 15; i++) {
      const a = i * 2.4, life = (t * 2.5 + i * .61) % 1, d = r * (.79 - life * .22)
      const x = Math.cos(a) * d, y = Math.sin(a) * d - life * r * .12
      rect(g, life < .35 ? hot : '#ff7431', x, y, pixel, pixel * (life < .55 ? 2 : 1))
    }
  }
  // A volcanic eruption also uses the dive footprint but has no dragon.
  if (z.source !== -1 || z.owner !== -1) {
    const glide = quiet ? 1 : t * t
    const w = r * (.98 + .54 * glide)
    g.rotate(Math.atan2(z.ty - z.y, z.tx - z.x) - Math.PI / 2)
    g.globalAlpha *= .55 + .19 * glide
    g.drawImage(wings(), -w / 2, -w * .29 - r * .32 * (1 - glide), w, w * .58)
  }
  g.restore()
}
