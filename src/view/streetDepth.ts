import type { Vec } from '../game/model'
import type { Brush } from './art'

// Sort at the front edge of a footprint. At equal depth boots are in
// front, even when camera rounding maps both anchors to the same pixel.
export const streetDepth = (footY: number, solid = false) => footY - (solid ? .25 : 0)

// Ground layers (paths, crops, bridge deck) never take part in cutaways.
// Feed only the feet of characters actually drawn in this frame.
export function behindCover(feet: readonly Vec[], x: number, y: number, halfWidth: number, height: number) {
  return feet.filter(p => p.y < y && p.y > y - height && Math.abs(p.x - x) < halfWidth + 8)
}

// Work in native street pixels. Each silhouette clears just its patch of
// roof, even when a whole column passes behind one building.
export function revealBehind(g: Brush, feet: readonly Vec[], left: number, top: number, scale = 1) {
  g.save()
  g.globalCompositeOperation = 'destination-out'
  for (const p of feet) {
    const x = (p.x - left) * scale, y = (p.y - top - 12) * scale
    const r = 23 * scale
    const mask = g.createRadialGradient(x, y, 10 * scale, x, y, r)
    mask.addColorStop(0, '#000c')
    mask.addColorStop(1, '#0000')
    g.fillStyle = mask
    g.fillRect(x - r, y - r, 2 * r, 2 * r)
  }
  g.restore()
}
