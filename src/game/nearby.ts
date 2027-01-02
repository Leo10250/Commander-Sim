import { onFieldResize } from './atlas'
import { FIELD, type Vec } from './model'

// Broad-phase lookup for many repeated short-range queries. Append in
// simulation order so ties resolve the same as an exhaustive scan. A point
// is included in every tile it can affect. Exact range/cover, ownership and
// alive tests stay with the caller and observe changes during the tick.
const CELL = 256
let cols = Math.ceil(FIELD.width / CELL), rows = Math.ceil(FIELD.height / CELL)
onFieldResize(() => {
  cols = Math.ceil(FIELD.width / CELL)
  rows = Math.ceil(FIELD.height / CELL)
})
export class Nearby<T extends Vec> {
  private bins: T[][] = Array.from({ length: cols * rows }, () => [])
  private indexed?: T[]
  private count = 0
  constructor(private radius: number) {}
  invalidate() {
    this.indexed = undefined
  }
  refresh(items: T[]) {
    if (this.indexed === items && this.count === items.length) return
    this.indexed = items
    this.count = items.length
    for (const bin of this.bins) bin.length = 0
    if (items.length < 24) return
    const r = this.radius
    for (const p of items) {
      const x0 = Math.max(0, Math.floor((p.x - r) / CELL)),
        x1 = Math.min(cols - 1, Math.floor((p.x + r) / CELL))
      const y0 = Math.max(0, Math.floor((p.y - r) / CELL)),
        y1 = Math.min(rows - 1, Math.floor((p.y + r) / CELL))
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) this.bins[y * cols + x].push(p)
    }
  }
  at(p: Vec, range: number, items: T[]) {
    if (
      items.length < 24 ||
      items !== this.indexed ||
      items.length !== this.count ||
      range > this.radius ||
      p.x < 0 ||
      p.y < 0 ||
      p.x >= FIELD.width ||
      p.y >= FIELD.height
    )
      return items
    return this.bins[Math.floor(p.y / CELL) * cols + Math.floor(p.x / CELL)]
  }
}
