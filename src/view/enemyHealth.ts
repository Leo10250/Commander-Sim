import { TILT, clamp, type Vec } from '../game/model'
import type { Brush } from './art'

const ink = '#251427', scarlet = '#ff4549'

// A red point belongs only to something the player can hit. Draw in
// screen pixels so a strip still has an outline at minimum camera zoom.
export function enemyHealth(g: Brush, x: number, y: number, width: number, fraction: number) {
  x = Math.round(x)
  y = Math.round(y)
  const left = x - Math.floor(width / 2), filled = clamp(Math.round(width * fraction), 1, width)
  g.fillStyle = ink
  g.fillRect(left - 2, y - 2, width + 4, 8)
  g.fillRect(x - 4, y + 6, 8, 2)
  g.fillRect(x - 2, y + 8, 4, 2)
  g.fillStyle = scarlet
  g.fillRect(x - 2, y + 6, 4, 2)
  g.fillRect(left, y, filled, 4)
  g.fillStyle = '#ffaf91'
  g.fillRect(left, y, filled, 1)
}

type Mark = Vec & { fraction: number; cell: number }
type Camera = { w: number; h: number; ox: number; oy: number }

// Common ranks share a layer. A wounded soldier gets first claim on
// space, then a full-health neighbour. In a mass of troops the point
// alone marks the healthy ones without covering an entire rank in bars.
export class EnemyRanks {
  private wounded: Mark[] = []
  private healthy: Mark[] = []
  private density = new Map<number, number>()
  constructor(private z: number, private view: Camera) {}

  add(at: Vec, height: number, fraction: number) {
    const { ox, oy, w, h } = this.view
    const x = Math.round(at.x * this.z), y = Math.round((at.y * TILT - height) * this.z) - 10
    if (x + ox < -10 || x + ox > w + 10 || y + oy < -10 || y + oy > h) return
    // Anchor cells to the world. Panning past a battle mustn't shrink
    // a lone guard's health strip on the other side of the road.
    const cell = Math.floor(x / 64) + Math.floor(y / 48) * 2048
    this.density.set(cell, (this.density.get(cell) ?? 0) + 1)
    const group = fraction < 1 ? this.wounded : this.healthy
    group.push({ x, y, fraction, cell })
  }

  draw(g: Brush) {
    const width = clamp(Math.round(21 * this.z), 15, 30)
    const bars: Mark[] = []
    g.save()
    g.scale(1 / this.z, 1 / this.z)
    for (const group of [this.wounded, this.healthy]) {
      for (const mark of group) {
        const { x, y, fraction, cell } = mark
        const dense = this.density.get(cell)! > 4 || this.z < .52
        const gap = dense ? 21 : 13
        if ((!dense || fraction < 1) && !bars.some(p => Math.abs(x - p.x) < width + 6 && Math.abs(y - p.y) < gap)) {
          bars.push(mark)
        } else {
          g.fillStyle = ink
          g.fillRect(x - 3, y + 3, 6, 4)
          g.fillRect(x - 2, y + 7, 4, 2)
          g.fillStyle = scarlet
          g.fillRect(x - 2, y + 4, 4, 2)
          g.fillRect(x - 1, y + 6, 2, 2)
        }
      }
    }
    for (const { x, y, fraction } of bars) enemyHealth(g, x, y, width, fraction)
    g.restore()
  }
}
