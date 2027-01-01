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

// Common ranks share a layer. Wounds take precedence, while healthy
// ranks need only enough red points to show where the enemy line is.
export class EnemyRanks {
  private wounded: Mark[] = []
  private healthy: Mark[] = []
  private cells = new Map<number, Mark[]>()
  constructor(private z: number, private view: Camera, private tilt=TILT, private original=false) {}

  add(at: Vec, height: number, fraction: number) {
    const { ox, oy, w, h } = this.view
    const x = Math.round(at.x * this.z), y = Math.round((at.y * this.tilt - height) * this.z) - 10
    if (x + ox < -10 || x + ox > w + 10 || y + oy < -10 || y + oy > h) return
    // Anchor cells to the world. Panning past a battle mustn't shrink
    // a lone guard's health strip on the other side of the road.
    const cell = Math.floor(x / 64) + Math.floor(y / 48) * 2048
    const mark = { x, y, fraction, cell }
    const bucket = this.cells.get(cell)
    if (bucket) bucket.push(mark)
    else this.cells.set(cell, [mark])
    const group = fraction < 1 ? this.wounded : this.healthy
    group.push(mark)
  }

  private crowded({ x, y, cell }: Mark) {
    if (this.z < .52) return true
    // The original Titan view used only the mark's own grid cell.
    if (this.original) return this.cells.get(cell)!.length > 4
    // Count neighbours across cell edges so marching in step doesn't
    // switch an entire rank between bars and dots at grid boundaries.
    let count = 0
    for (let row=-1; row<=1; row++) for (let col=-1; col<=1; col++) {
      const bucket = this.cells.get(cell + row*2048 + col)
      if (!bucket) continue
      for (const p of bucket) {
        if (Math.abs(p.x-x)<64 && Math.abs(p.y-y)<48 && ++count>=5) return true
      }
    }
    return false
  }

  draw(g: Brush, hero?: Vec) {
    const width = clamp(Math.round(21 * this.z), 15, 30)
    const bars: Mark[] = []
    const points: Mark[] = []
    g.save()
    g.scale(1 / this.z, 1 / this.z)
    for (const group of [this.wounded, this.healthy]) {
      for (const mark of group) {
        const { x, y, fraction } = mark
        if (!this.original && hero && Math.abs(x - hero.x*this.z) < 14*this.z + width/2 &&
            Math.abs(y + 4 - (hero.y*this.tilt - 16)*this.z) < 22*this.z + 5) continue
        const dense = this.crowded(mark)
        const gap = dense ? 21 : 13
        if ((!dense || fraction < 1) && !bars.some(p => Math.abs(x - p.x) < width + 6 && Math.abs(y - p.y) < gap)) {
          bars.push(mark)
        } else {
          if (!this.original && dense && fraction >= 1 && (bars.some(p => Math.abs(x-p.x)<width && Math.abs(y-p.y)<16) ||
              points.some(p => Math.abs(x-p.x)<25 && Math.abs(y-p.y)<18))) continue
          points.push(mark)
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
