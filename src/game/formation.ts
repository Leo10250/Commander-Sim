import { FIELD, clamp, dist2, guardRadius, sign, homeSign, type Fighter, type Side, type Vec } from './model'
import type { Infantry } from './army'

// A compact staggered formation leaves room for friendly units to pass the
// player. The offsets stay in world space when the player changes direction,
// so entire wings don't trade places every time the commander turns.
function ranks(n: number) {
  const points: Vec[] = []
  const span = Math.ceil(Math.sqrt(n)) + 1
  for (let i = -span; i <= span; i++)
    for (let j = -span; j <= span; j++) {
      const x = (j + (i & 1) * 0.5) * 25.5,
        y = i * 22.5
      if (x * x + y * y > 31 ** 2) points.push({ x, y })
    }
  return points.sort((a, b) => a.x * a.x + a.y * a.y - b.x * b.x - b.y * b.y).slice(0, n)
}

export class Formation {
  radius: number
  readonly anchor: Vec = { x: 0, y: 0 }
  readonly center: Vec = { x: 0, y: 0 }
  readonly direction: Vec
  moving = false
  private previous: Vec | undefined
  private slots: Vec[]
  private count = 0
  private across: number
  private forward: number
  private untilReview = 0
  private ranked?: Infantry[]

  constructor(n: number, side: Side, initial = n, river = false) {
    this.across = river ? 1 : sign(side)
    this.forward = river ? homeSign(side) : sign(side)
    this.direction = { x: this.forward, y: 0 }
    this.slots = ranks(n)
    this.radius = guardRadius(initial)
  }

  assign(units: Infantry[]) {
    // Fill the inner ranks first as casualties thin out the escort. Swap
    // crossed paths on an order change, never re-roll slots on every step.
    const live = units.filter((u) => u.hp > 0)
    this.ranked = undefined
    this.count = live.length
    this.untilReview = 24
    const ordered = [...live, ...units.filter((u) => !u.hp)]
    const forward = this.forward
    for (let i = 0; i < ordered.length; i++) {
      ordered[i].formation = { x: this.slots[i].x * forward, y: this.slots[i].y * this.across }
    }
    // Match large armies by row instead of comparing every pair of soldiers.
    if (live.length > 300) {
      const pts = live.map((u) => u.formation).sort((a, b) => a.y - b.y)
      live.sort((a, b) => a.y - b.y)
      const width = Math.ceil(Math.sqrt(live.length))
      for (let i = 0; i < live.length; i += width) {
        const rows = pts.slice(i, i + width).sort((a, b) => a.x - b.x)
        live
          .slice(i, i + width)
          .sort((a, b) => a.x - b.x)
          .forEach((u, k) => (u.formation = rows[k]))
      }
      return
    }
    for (let pass = 0; pass < 2; pass++)
      for (let i = 0; i < live.length; i++) {
        const a = live[i]
        for (let j = i + 1; j < live.length; j++) {
          const b = live[j]
          if ((a.x - b.x) * (a.formation.x - b.formation.x) + (a.y - b.y) * (a.formation.y - b.formation.y) < 0) {
            const tmp = b.formation
            b.formation = a.formation
            a.formation = tmp
          }
        }
      }
  }

  start(hero: Fighter, units: Infantry[]) {
    this.direction.x = this.forward
    this.direction.y = 0
    this.previous = { x: hero.x, y: hero.y }
    this.assign(units)
  }

  // Growth only. Lay out the column by living order, including the controlled
  // life once so neither transfer nor handback changes the width.
  refresh(hero: Fighter, units: Infantry[], living: number) {
    if (!this.untilReview) this.assign(units)
    this.radius = guardRadius(living)
    this.count = living
    const held = hero.hp ? hero.slot : -1
    const width = Math.max(1, Math.min(living, Math.ceil(Math.sqrt(living * 2.4))))
    let n = 0
    for (const u of units) {
      if (u.hp || u.slot === held) u.row = (n++ % width) - (width - 1) / 2
    }

    // Rank the assigned positions once per order. Fill any inner gaps from
    // the outside, even if a death and an arrival kept the headcount equal.
    // This leaves the other posts intact and avoids re-matching all pairs.
    if (!this.ranked) {
      const distance = (u: Infantry) => u.formation.x ** 2 + u.formation.y ** 2
      this.ranked = [...units].sort((a, b) => distance(a) - distance(b))
    }
    const ranks = this.ranked
    let outer = ranks.length
    for (let i = 0; i < n; i++) {
      const gap = ranks[i]
      if (gap.hp || gap.slot === held) continue
      let next: Infantry
      do next = ranks[--outer]
      while (!next.hp && next.slot !== held)
      const spot = gap.formation
      gap.formation = next.formation
      next.formation = spot
      ranks[outer] = gap
      ranks[i] = next
    }
  }

  update(hero: Fighter, units: Infantry[]) {
    if (!this.ranked && --this.untilReview <= 0) {
      const count = units.reduce((n, u) => n + Number(u.hp > 0), 0)
      if (Math.abs(this.count - count) >= Math.max(3, this.count * 0.24)) this.assign(units)
      this.untilReview = 24
    }
    const follow = hero.order === 'follow'
    const goal = hero.post ?? hero
    this.anchor.x = goal.x
    this.anchor.y = goal.y
    const last = this.previous ?? goal
    const dx = goal.x - last.x,
      dy = goal.y - last.y
    const d = Math.hypot(dx, dy)
    this.moving = follow && hero.moving && d > 1
    if (this.moving) {
      this.direction.x += (dx / d - this.direction.x) * 0.24
      this.direction.y += (dy / d - this.direction.y) * 0.24
    }
    this.previous = { x: goal.x, y: goal.y }
    const radius = guardRadius(this.count) - 54
    const trail = follow ? radius * 0.43 : 0
    const padding = 34 + radius * 0.7
    this.center.x = clamp(goal.x - this.direction.x * trail, padding, FIELD.width - padding)
    this.center.y = clamp(goal.y - this.direction.y * trail, padding, FIELD.height - padding)
  }

  // Pursuit is bounded by the live commander or the fixed flag. A unit that
  // loses contact has permission to swing while retreating, never to chase.
  canPursue(target: Vec, follow: boolean) {
    const d = dist2(target, this.anchor)
    if (!follow) return d <= this.radius ** 2
    if (d > (this.radius + 10) ** 2) return false
    if (!this.moving || d < 72 ** 2) return true
    const behind = (target.x - this.anchor.x) * this.direction.x + (target.y - this.anchor.y) * this.direction.y
    return behind >= -54
  }
}
