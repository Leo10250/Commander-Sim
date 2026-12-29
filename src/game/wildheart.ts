import { inWoods, stream } from './atlas'
import type { Basin } from './basin'
import type { Mob } from './content'
import { CAMPS, FIELD, MID, SIDES, clamp, dist2, facing, type Vec } from './model'
import { wildPlaces } from './wilderness'

type Wing = Vec & { dir: number }
type Flame = Vec & { at: number; radius: number }
export type WildheartView = {
  nest: Vec
  egg: Vec
  stage: 'nest' | 'carried' | 'lost' | 'hatched' | 'grown'
  changed: number
  heat: number
  growth: number
  mother?: number
  hunting: boolean
  strike?: Flame
  ally?: Wing
  breath?: Flame
}

// Search outward from the refugee settlement on its bank of the river.
// Avoid the road to the other legend and leave room to kite Vesper.
function roost(b: Basin, crown: Vec) {
  const roll = stream(b.worldSeed ^ 0x682c3e31), start = b.sites[0]
  const occupied = [...b.sites, ...wildPlaces()]
  const left = start.x < MID.x
  let best = -Infinity, choice = { x: 0, y: 0 }
  for (let i = 0; i < 180; i++) {
    const a = roll() * 2 * Math.PI, d = 1650 + roll() * 1000
    const p = {
      x: Math.round(clamp(start.x + d * Math.cos(a), left ? 360 : MID.x + 450, left ? MID.x - 450 : FIELD.width - 360)),
      y: Math.round(clamp(start.y + d * Math.sin(a), 375, FIELD.height - 375)),
    }
    const clearance = Math.min(1, dist2(p, start) / 1540 ** 2, dist2(p, crown) / 1560 ** 2,
      ...CAMPS.map(q => dist2(p, q) / 1010 ** 2), ...occupied.map(q => dist2(p, q) / 555 ** 2))
    const score = clearance - (inWoods(p) ? .08 : 0)
    if (score > best) { choice = p; best = score }
    if (score >= 1) break
  }
  return choice
}

const position = ({ x, y }: Vec) => ({ x, y })
function fly(p: Wing, to: Vec, speed: number) {
  const step = Math.min(speed, Math.sqrt(dist2(p, to)))
  if (step < 1) return
  p.dir = facing(p, to)
  p.x = clamp(p.x + Math.cos(p.dir) * step, 39, FIELD.width - 39)
  p.y = clamp(p.y + Math.sin(p.dir) * step, 39, FIELD.height - 39)
}

/** Vesper hunts on her own clock. Her fire hits the ground she marked
 * even if the thief dashes out or ducks into the middle of a warband. */
export class Wildheart {
  readonly view: WildheartView
  private dam: Mob
  private nextStrike = 0
  private nextBreath = 0
  private last: Vec

  constructor(private b: Basin, crown: Vec) {
    const nest = roost(b, crown)
    this.dam = b.wild.roamer('drake', { x: nest.x + 93, y: nest.y - 58 }, 1740)
    this.last = position(nest)
    this.view = { nest, egg: position(nest), stage: 'nest', changed: 0, heat: 0, growth: 0,
      mother: this.dam.id, hunting: false }
  }

  private change(stage: WildheartView['stage']) {
    this.view.stage = stage
    this.view.changed = this.b.game.tick
  }

  private scorch(patch: Flame, friendly: boolean) {
    const { b, view: v } = this, young = v.stage === 'hatched'
    const source = friendly ? v.ally! : this.dam
    const inside = (p: Vec) => dist2(p, patch) <= patch.radius ** 2
    for (const s of SIDES) {
      if (friendly && !s) continue
      const h = b.game.heroes[s]
      if (h.hp && inside(h)) b.game.hitHero(h, source, friendly ? young ? 45 : 95 : 137, 18, 'special')
      for (const u of b.units(s)) if (u.hp && inside(u))
        b.fight.hurt(u, friendly ? young ? 24 : 57 : 32, source)
    }
    for (const m of b.creatures) if (m.hp && m !== this.dam && inside(m)) {
      if (friendly) b.wild.damage(m, young ? 75 : 153, 0)
      else b.wild.clash(m, 100)
    }
    if (!friendly && v.stage === 'carried' && inside(v.egg)) v.heat += .4
  }

  private hunt() {
    const { b, dam: m, view: v } = this, h = b.game.heroes[0], now = b.game.tick
    const theft = v.stage === 'carried'
    const home = v.stage === 'lost' ? v.egg : v.nest
    // For part of each day she leaves a clear route to the nest.
    v.hunting = !theft && now % 1140 < 516
    if (!m.hp) {
      delete v.mother
      delete v.strike
      v.hunting = false
      return
    }
    if (v.strike) {
      const age = now - v.strike.at
      if (!age) this.scorch(v.strike, false)
      if (age < 36) return
      delete v.strike
    }
    if (!b.wild.free(m)) return
    if (v.hunting) {
      const a = now / 180, flight = { x: home.x + 525 * Math.cos(a), y: home.y + 476 * Math.sin(a) }
      fly(m, flight, 29)
      const prey = b.creatures.find(q => q.hp && q !== m && q.max < 500 && dist2(q, m) < 208 ** 2)
      if (prey && now >= this.nextStrike) {
        v.strike = { ...position(prey), at: now + 42, radius: 107 }
        m.dir = facing(m, prey)
        this.nextStrike = now + 150
      }
      return
    }
    if (!h.hp || (!theft && dist2(h, home) > 310 ** 2)) {
      // Hover behind the nest while guarding it. Leave the approach open.
      fly(m, { x: home.x + 174 * Math.cos(now / 189), y: home.y - 128 + 45 * Math.sin(now / 189) }, 29)
      return
    }
    const distance = dist2(m, h)
    if (distance > 232 ** 2) fly(m, h, theft ? 42 : 27)
    else if (now >= this.nextStrike) {
      m.dir = facing(m, h)
      v.strike = { ...position(h), at: now + 48, radius: 128 }
      this.nextStrike = now + 158
    } else if (distance < 103 ** 2) {
      // Let a swordsman intercept her once before she wheels away.
      const a = facing(h, m)
      fly(m, { x: m.x + 22 * Math.cos(a), y: m.y + 22 * Math.sin(a) }, 16)
    } else m.dir = facing(m, h)
  }

  private follow(stride: number) {
    const { b, view: v } = this, h = b.game.heroes[0], now = b.game.tick
    const wing = v.ally!, young = v.stage === 'hatched'
    if (v.breath) {
      if (now - v.breath.at < 30) return
      delete v.breath
    }
    if (young) {
      v.growth = Math.min(1, v.growth + stride / 6800)
      if (v.growth >= 1) {
        this.change('grown')
        b.game.signal(wing, 'grown')
      }
    }
    let target: Vec | undefined, best = (young ? 235 : 330) ** 2
    function consider(p: Vec & { hp: number }) {
      if (!p.hp) return
      const d = dist2(p, h)
      if (d < best) { target = p; best = d }
    }
    if (h.hp) {
      for (const m of b.creatures) if (m !== this.dam) consider(m)
      consider(b.game.heroes[1])
      for (const u of b.units(1)) consider(u)
    }
    if (target && now >= this.nextBreath && dist2(target, wing) < 395 ** 2) {
      wing.dir = facing(wing, target)
      v.breath = { ...position(target), radius: young ? 77 : 120, at: now }
      this.scorch(v.breath, true)
      v.growth = Math.min(1, v.growth + .2)
      this.nextBreath = now + (h.buff > 0 ? 53 : young ? 139 : 100)
    } else {
      const angle = now / 132
      fly(wing, { x: h.x + Math.cos(angle) * 113, y: h.y - 67 + Math.sin(angle) * 52 }, 39)
      if (target) wing.dir = facing(wing, target)
    }
  }

  advance() {
    const { b, view: v } = this, h = b.game.heroes[0]
    const stride = h.hp ? Math.min(99, Math.sqrt(dist2(this.last, h))) : 0
    this.last = position(h)
    if ((v.stage === 'nest' || v.stage === 'lost') && h.hp && dist2(h, v.egg) < 68 ** 2) {
      this.change('carried')
      b.game.signal(h, 'egg')
    }
    if (v.stage === 'carried') {
      if (!h.hp) this.change('lost')
      else {
        v.egg = position(h)
        v.heat += stride / 3700
      }
    }
    this.hunt()
    if (v.stage === 'carried' && h.hp && v.heat >= 1) {
      v.heat = 1
      this.change('hatched')
      // Emerge clear of the rider and the center of the last fireball.
      v.ally = { x: h.x + (h.x < MID.x ? 68 : -68), y: Math.max(34, h.y - 70), dir: h.dir }
      b.game.signal(h, 'hatched')
    }
    if (v.ally) this.follow(stride)
  }
}
