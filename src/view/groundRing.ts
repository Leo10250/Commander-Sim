import { clamp } from '../game/model'
import type { Brush } from './art'

const turn = Math.PI * 2, quarter = Math.PI / 2
const ink = '#411329', red = '#ff302a', light = '#fff7d1'

// All coordinates are in the caller's tilted ground plane. Most of the
// light falls just inside the fixed rim. Overlapping casts leave the field
// and units at the centre untouched. Keep the keyline legible when zoomed out.
export function groundRim(g: Brush, r: number, pixel: number, dark: string, edge: string, glow: string) {
  const depth = Math.min(r * .15, pixel * 12)
  const alpha = g.globalAlpha
  g.strokeStyle = glow
  for (let band = 3; band > 0; band--) {
    const width = depth * band / 3
    g.globalAlpha = alpha * .44
    g.beginPath()
    g.arc(0, 0, r - width / 2, 0, turn)
    g.lineWidth = width
    g.stroke()
  }
  g.globalAlpha = alpha
  g.beginPath()
  g.arc(0, 0, r, 0, turn)
  g.lineWidth = 5.6 * pixel
  g.strokeStyle = dark
  g.stroke()
  g.lineWidth = 3.6 * pixel
  g.strokeStyle = edge
  g.stroke()
}

// Four fuses travel clockwise on the same circumference. Even at impact
// the red stays visible under the white line. A live hazard has no fuse.
export function dangerRim(g: Brush, r: number, scale: number, progress = 0, left = Infinity, dive = false) {
  if (r <= 0) return
  const pixel = Math.min(r / 11, 1 / scale)
  const hot = left <= .3
  groundRim(g, r, pixel, ink, red, hot ? '#ff332084' : '#fa262254')
  const sweep = quarter * clamp(progress, 0, 1)
  if (sweep > 0) {
    const track = r - .8 * pixel
    g.beginPath()
    for (let i = 0; i < 4; i++) {
      const a = i * quarter
      g.moveTo(track * Math.cos(a), track * Math.sin(a))
      g.arc(0, 0, track, a, a + sweep)
    }
    g.lineWidth = (hot ? 1.9 : 1.5) * pixel
    g.strokeStyle = hot ? light : '#ffce5a'
    g.stroke()
  }
  // Solid inward points distinguish danger from friendly dashes and
  // healing crosses even in monochrome. Longer fangs identify a dive.
  if (r * scale < 14) return
  const size = Math.min(r * .13, (dive ? 12 : 7) * pixel)
  g.save()
  g.rotate(Math.PI / 4)
  for (let i = 0; i < 4; i++) {
    g.beginPath()
    g.moveTo(r + pixel, -size * .75)
    g.lineTo(r - size, 0)
    g.lineTo(r + pixel, size * .75)
    g.closePath()
    g.lineJoin = 'round'
    g.lineWidth = 2.4 * pixel
    g.strokeStyle = ink
    g.stroke()
    g.fillStyle = hot ? light : dive ? '#ff8433' : '#ff5239'
    g.fill()
    g.rotate(quarter)
  }
  g.restore()
}
