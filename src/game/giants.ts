import type { Basin } from './basin'
import type { Infantry } from './army'
import { TYPES, type Mob, type Zone } from './content'
import { MID, SIDES, dist2, facing, homeSign, sign, type Side, type Vec } from './model'
import { contain } from './map'

export const GIANT_OPEN_TICKS = 105
export const giantHealth = (size: number, stage: number) =>
  Math.round((size < 100 ? 2850 : size < 250 ? 5100 : 7900) * (1 + 0.08 * Math.max(0, stage - 1)))
export const isBlockade = (b: Basin) => b.event?.name === 'giants' && b.event.active
export const giantSlam = (b: Basin, z: Zone) =>
  isBlockade(b) && z.owner === -1 && z.kind === 'slam' && z.radius >= 130

// A colossus holds its own half of the crossing. It steps towards the
// densest formation on that side, but will never chase anyone to camp.
export class Gatekeeper {
  private swings = 0
  private exposed = 0
  private next = 0
  private target?: Vec
  private scan = 0
  private struck = [-Infinity, -Infinity]
  private strain = 0
  private last = 0
  constructor(
    private home: Vec,
    private side: Side,
  ) {}

  damage(m: Mob, tick: number, amount: number, hero: boolean, side: Side) {
    if (amount <= 0) return 0
    // Stone sheds concentrated volleys, not well-timed counterattacks.
    // Count recent damage rather than the size selected in the lobby.
    this.strain = Math.max(0, this.strain - (tick - this.last) * 2.5)
    this.last = tick
    this.struck[side] = tick
    const joint = tick - this.struck[1 - side] <= 180
    if (joint) m.jointUntil = Math.min(...this.struck) + 180
    const armor = hero ? 1 : Math.max(0.22, 1 - this.strain / 410)
    const boost = tick < this.exposed ? 1.8 : 0.6
    const dealt = Math.max(1, Math.round(amount * armor * boost * (joint ? 1.85 : 1)))
    if (!hero) this.strain += dealt
    return dealt
  }

  landed(m: Mob, tick: number) {
    m.openUntil = this.exposed = tick + GIANT_OPEN_TICKS
  }

  private choose(b: Basin, m: Mob) {
    // Aggregate one small grid only while looking for a new target.
    const groups = new Map<number, { x: number; y: number; weight: number }>()
    const consider = (p: Vec, w: number) => {
      if (dist2(p, this.home) > 415 ** 2 || dist2(p, m) > 335 ** 2) return
      const key = Math.floor(p.x / 102) + Math.floor(p.y / 102) * 64
      let row = groups.get(key)
      if (!row) groups.set(key, (row = { x: 0, y: 0, weight: 0 }))
      row.x += p.x * w
      row.y += p.y * w
      row.weight += w
    }
    for (const s of SIDES) {
      const h = b.game.heroes[s]
      if (h.hp) consider(h, 5)
      for (const u of b.units(s)) if (u.hp && !TYPES[u.kind].air) consider(u, 1)
    }
    let best = 0,
      mark: Vec | undefined
    for (const a of groups.values()) {
      const p = { x: a.x / a.weight, y: a.y / a.weight }
      const bank = (p.x - MID.x) * sign(this.side) < 0
      const contested = b.zones.some((z) => giantSlam(b, z) && dist2({ x: z.tx, y: z.ty }, p) < 163 ** 2)
      const score =
        (Math.sqrt(a.weight) * (bank ? 2.2 : 1) * (contested ? 0.09 : 1)) / (1 + dist2(m, p) / 45000)
      if (score > best) {
        best = score
        mark = p
      }
    }
    return mark
  }

  act(b: Basin, m: Mob) {
    const tick = b.game.tick
    if (tick < this.exposed || b.event?.remaining === 0) return
    if (tick >= this.scan) {
      this.scan = tick + 12
      this.target = this.choose(b, m)
    }
    const landing = this.swings === 0
    const dest = this.target ?? this.home
    m.dir = facing(m, dest)
    if (tick >= this.next && (this.target || landing)) {
      const heavy = landing || this.swings % 3 === 0
      const aim = landing ? this.home : dest
      const radius = heavy ? 185 : 148
      const wind = landing ? 1.5 + this.side * 0.4 : heavy ? 1.48 : 1.13
      const damage = landing ? 24 : heavy ? 41 : 32
      if (b.fight.warn('slam', -1, m, aim, radius, wind, damage, m)) {
        this.swings++
        this.next = tick + Math.round(wind * 60) + 159 + (this.side ? 9 : 0)
      } else this.next = tick + 6
      return
    }
    if (landing) return
    const d = Math.sqrt(dist2(dest, this.home))
    const t = d ? Math.min(1, 94 / d) : 0
    const goal = { x: this.home.x + (dest.x - this.home.x) * t, y: this.home.y + (dest.y - this.home.y) * t }
    goal.x = MID.x - sign(this.side) * Math.max(62, (MID.x - goal.x) * sign(this.side))
    if (dist2(m, goal) > 6 ** 2) {
      m.dir = facing(m, goal)
      m.x += Math.cos(m.dir) * 2.4
      m.y += Math.sin(m.dir) * 2.4
      contain(m, b, -1)
    }
  }
}

// Throw the two formations toward their own banks. Check walls and water
// at every step. A major can brace, but cannot stand still in a shockwave.
export function scatter(b: Basin, u: Infantry, source: Vec) {
  if (!u.hp || TYPES[u.kind].air) return
  const heavy = TYPES[u.kind].major
  const dir = -homeSign(u.side)
  const dx = dir * Math.max(92, Math.abs(u.x - source.x))
  const dy = (u.y - source.y) * 0.68
  const scale = (heavy ? 39 : 128) / Math.hypot(dx, dy)
  const steps = heavy ? 5 : 16
  b.fight.stop(u)
  u.stun = Math.max(u.stun, heavy ? 0.32 : 0.74)
  for (let i = 0; i < steps; i++) {
    u.x += (dx * scale) / steps
    u.y += (dy * scale) / steps
    b.constrain(u, u.side)
  }
}
