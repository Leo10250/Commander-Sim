import { contact, edgeOf, flatDistance, intersects, solid } from './rampart'
import type { Basin } from './basin'
import type { Infantry } from './army'
import { FIELD, MID, SIDES, dist2, facing, sign, type Fighter, type Side, type Vec } from './model'
import { TYPES, machine, type Creature, type EventName, type Mob, type Structure, type Zone } from './content'
import { buildingRadius, contain, eventPoints, fortification, online, producer, waypoint } from './map'
import { segment } from './weapons'

const STEP = 1 / 30
const HEALTH: Record<Creature, number> = {
  guard: 71,
  wolf: 49,
  raider: 68,
  zombie: 78,
  caller: 231,
  chief: 282,
  invader: 99,
  drake: 340,
  saucer: 272,
  colossus: 351,
  overlord: 600,
}
const POOLS: EventName[][] = [
  ['wolves', 'bandits', 'merchant'],
  ['blood', 'orcs', 'nest', 'freeze'],
  ['migration', 'storm', 'giants', 'freeze'],
  ['invasion', 'eruption', 'boss'],
]
type Memory = {
  home: Vec
  approach: Side
  site: number
  cool: number
  stun: number
  returning: boolean
  engaged: [number, number]
  last?: Target
}
type Target = Infantry | Fighter | Structure
const isTroop = (v: Target): v is Infantry => 'formation' in v

export class Encounters {
  private b: Basin
  private serial = 0
  private state = new Map<Mob, Memory>()
  private used = new Set<EventName>()
  intro=false
  private next = 42
  private quietUntil = 0
  private count = 0
  private active = new Set<Side>()
  private hazardAt = 0
  private cadence = 0
  private turnLimit: number
  constructor(b: Basin) {
    this.b = b
    this.next = 20 + Math.floor(b.calendarRoll() * 53)
    this.turnLimit = Math.floor((2 * b.game.size) / 5)
  }
  private create(kind: Creature, p: Vec, approach: Side, site = -1) {
    const hp = HEALTH[kind]
    const m: Mob = {
      x: p.x,
      y: p.y,
      id: ++this.serial,
      kind,
      hp,
      max: hp,
      dir: approach ? 0 : Math.PI,
      hit: 0,
      mark: -1,
    }
    this.b.creatures.push(m)
    this.state.set(m, {
      home: { x: p.x, y: p.y },
      approach,
      site,
      cool: this.b.random() * 0.8,
      stun: 0,
      returning: false,
      engaged: [0, 0],
    })
    return m
  }
  start() {
    for (const [i, v] of this.b.sites.entries()) {
      const n = v.name === 'keep' ? 4 : v.name === 'outpost' ? 1 : 2
      for (let j = 0; j < n; j++) {
        this.create(
          v.name === 'den' ? 'wolf' : 'guard',
          { x: v.x + (v.x > MID.x ? -1 : 1) * (j % 2 ? 33 : -33), y: v.y + (j >= 2 ? 34 : -4) },
          v.x < MID.x ? 0 : 1,
          i,
        )
      }
    }
  }
  guarded(site: number) {
    return this.b.creatures.some((m) => m.hp && this.state.get(m)?.site === site)
  }
  schedule(name: EventName, delay = 15, route = 0) {
    if (this.b.event || this.used.has(name)) return
    this.b.event = { name, left: delay, active: false, route }
    this.used.add(name)
    this.count++
  }
  private begin(name: EventName, route: number) {
    const b = this.b
    this.active.clear()
    this.hazardAt = b.game.tick + 32
    const n = Math.max(3, Math.min(12, Math.ceil(b.game.size * 0.06)))
    const points = eventPoints(name, route)
    if (name === 'freeze') {
      b.freeze = true
      return
    }
    if (!points.length) return
    if (name === 'boss') {
      this.create('overlord', points[0], 0)
      return
    }
    for (const s of SIDES) {
      const pos = points[s]
      const army = (kind: Creature, count: number) => {
        for (let i = 0; i < count; i++)
          this.create(
            kind,
            { x: pos.x + sign(s) * (i % 4) * 29, y: pos.y + Math.floor(i / 4) * (route ? -29 : 29) },
            s,
          )
      }
      if (name === 'wolves') army('wolf', n)
      if (name === 'bandits') army('raider', n)
      if (name === 'merchant') b.land.drop('relic', pos)
      if (name === 'blood') {
        army('zombie', n)
        this.create('caller', { x: pos.x - sign(s) * 55, y: pos.y }, s)
      }
      if (name === 'orcs') {
        army('invader', n)
        this.create('chief', { x: pos.x - sign(s) * 55, y: pos.y }, s)
      }
      if (name === 'nest') {
        army('wolf', n)
        army('colossus', 1)
      }
      if (name === 'migration') army('drake', 1)
      if (name === 'giants') army('colossus', 2)
      if (name === 'invasion') army('saucer', 2)
    }
  }
  private finish() {
    const b = this.b
    if (b.event?.name === 'blood') {
      for (const s of this.active) {
        b.award(s, 'survived', this.count)
        b.teams[s].ward = 15
        b.teams[s].escort = b.has(s, 'barracks')
      }
    }
    b.bites = []
    b.freeze = false
    for (const m of b.creatures)
      if (this.state.get(m)?.site === -1) {
        this.state.get(m)!.returning = true
        b.fight.stop(m)
      }
    b.event = null
    this.quietUntil = b.game.tick / 60 + 90
    // Random intervals are shared by both players and never depend on the
    // leader's era. Separate the two major encounters with a quiet window.
    this.next = Math.max(this.quietUntil, 207 + Math.floor(b.calendarRoll() * 176))
  }
  private calendar() {
    const b = this.b,
      sec = b.game.tick / 60
    b.stage = sec < 41 ? 0 : sec < 200 ? 1 : sec < 305 ? 2 : 3
    if (!b.event && this.count < 2 && sec >= this.next && sec < 1110) {
      const options = POOLS[b.stage].filter((k) => !this.used.has(k))
      const which = this.intro && !this.count ? 'wolves' : options[Math.floor(b.calendarRoll() * options.length)]
      if (which) this.schedule(which, 15, Number(b.calendarRoll() > 0.5))
    }
    const event = b.event
    if (!event) return
    event.left -= STEP
    if (event.left <= 0) {
      if (!event.active) {
        event.active = true
        event.left = 45 + Math.floor(b.calendarRoll() * 31)
        this.begin(event.name, event.route)
      } else this.finish()
      return
    }
    if (!event.active || this.hazardAt > b.game.tick) return
    this.hazardAt = b.game.tick + 296
    this.cadence++
    if (event.name === 'storm' || event.name === 'eruption') {
      for (const s of SIDES) {
        const v = b.game.heroes[s]
        if (!v.hp) continue
        b.fight.warn(event.name === 'storm' ? 'spell' : 'dive', -1, v, v, 79, 1.47, 24)
      }
    }
    if (event.name === 'nest' && this.cadence % 2 === 0)
      for (const s of SIDES) {
        const nest = b.creatures.find((m) => m.hp && m.kind === 'colossus' && this.state.get(m)?.approach === s)
        if (nest) this.create('wolf', nest, s)
      }
  }
  private rescue(id: number, s: Side, soldier?: Infantry) {
    const b = this.b
    const saved = b.bites.filter((k) => k.by === id)
    if (!saved.length) return
    b.bites = b.bites.filter((k) => k.by !== id)
    b.teams[s].rescues += saved.length
    b.earn(b.game.heroes[s], saved.length * 2)
    b.say(s, 'saved')
    if (soldier) {
      soldier.merit += saved.length * 3
      soldier.rescues += saved.length
    }
  }
  damage(m: Mob, amount: number, s: Side, interrupt = false, hero = false, soldier?: Infantry) {
    if (!m.hp) return false
    const b = this.b,
      state = this.state.get(m)
    if (!state) return false
    state.engaged[s] += Math.min(amount, m.hp)
    if (state.site < 0) this.active.add(s)
    m.hp = Math.max(0, m.hp - Math.round(amount))
    m.hit = 0.16
    if (interrupt || !m.hp) {
      state.stun = 0.75
      b.fight.stop(m, true)
      this.rescue(m.id, s, soldier)
    }
    if (m.hp) return false
    const kind = m.kind
    if (
      kind === 'overlord' ||
      kind === 'chief' ||
      kind === 'colossus' ||
      kind === 'drake' ||
      kind === 'caller' ||
      kind === 'saucer'
    ) {
      for (const side of SIDES)
        if (state.engaged[side] >= m.max * 0.12) {
          b.award(side, 'bossSlain', m.id)
          b.earn(b.game.heroes[side], 5)
        }
      b.land.drop(
        kind === 'overlord'
          ? 'device'
          : kind === 'chief'
            ? 'survivors'
            : kind === 'drake'
              ? 'egg'
              : kind === 'saucer'
                ? 'emitter'
                : 'relic',
        m,
      )
      if (kind === 'chief' || kind === 'caller')
        for (const [other, mem] of this.state) {
          if (
            mem.site < 0 &&
            mem.approach === state.approach &&
            (other.kind === 'invader' || other.kind === 'zombie')
          )
            mem.returning = true
        }
    }
    if (hero && kind !== 'zombie') b.earn(b.game.heroes[s], 1)
    return true
  }
  private zCount() {
    return this.b.creatures.filter((m) => m.hp && m.kind === 'zombie').length
  }
  bite(u: Infantry, source: Mob) {
    const b = this.b
    if (
      !u.hp ||
      b.event?.name !== 'blood' ||
      !b.event.active ||
      TYPES[u.kind].air ||
      TYPES[u.kind].major ||
      u.kind === 'ram' ||
      u.kind === 'artillery' ||
      u.kind === 'catapult' ||
      this.zCount() + b.bites.length >= this.turnLimit ||
      b.bites.some((q) => q.side === u.side && q.slot === u.slot) ||
      b.fight.ward(u.side, u)
    )
      return
    b.bites.push({ side: u.side, slot: u.slot, by: source.id, left: 6 })
    b.say(u.side, 'wounded')
  }
  loss(u: Infantry) {
    const b = this.b
    const mark = b.bites.find((q) => q.side === u.side && q.slot === u.slot)
    if (!mark) return
    b.bites = b.bites.filter((q) => q !== mark)
    if (this.zCount() < this.turnLimit && b.event?.name === 'blood' && b.event.active)
      this.create('zombie', u, u.side)
  }
  private infections() {
    const b = this.b
    for (const q of [...b.bites]) {
      const u = b.units(q.side)[q.slot]
      const h = b.game.heroes[q.side]
      const victim = h.slot === q.slot ? h : u
      q.left -= STEP
      if (b.fight.ward(q.side, victim) || this.zCount() >= this.turnLimit) {
        b.bites = b.bites.filter((other) => other !== q)
        continue
      }
      if (q.left > 1e-6) continue
      victim.hp = 0
      if (victim === u) b.game.fallen(u)
      // A controlled victim follows the normal takeover path on this tick.
      // It consumes the mark and the original commander timer stays intact.
    }
  }
  private choose(m: Mob, mem: Memory): Target | undefined {
    const b = this.b,
      chief = m.kind === 'chief' || m.kind === 'invader',
      wolf = m.kind === 'wolf'
    let best = Infinity,
      target: Target | undefined
    for (const s of SIDES) {
      const h = b.game.heroes[s]
      const consider = (obj: Target, weight = 1) => {
        if (!obj.hp || (m.kind === 'saucer' && mem.last === obj)) return
        if (mem.site >= 0 && dist2(mem.home, obj) > 149 ** 2) return
        // A raiding party follows its own road. Both armies remain valid
        // targets on that bank, even if the flag changes hands.
        if (chief && (obj.x - MID.x) * sign(mem.approach) > 120 && dist2(m, obj) > 195 ** 2) return
        const d = dist2(m, obj) * weight
        if (d < best) {
          best = d
          target = obj
        }
      }
      if (mem.site >= 0) {
        consider(h)
        b.game.army.nearby(mem.home, 149, (u) => {
          if (u.side === s && !TYPES[u.kind].air) consider(u)
        })
        continue
      }
      if (chief || m.kind === 'saucer') {
        for (const post of b.buildings)
          if (post.owner === s && online(post)) {
            if (m.kind === 'saucer' && ['tower', 'bastion', 'fort', 'castle'].includes(post.kind))
              consider(post, 0.007)
            if (chief && producer(post.kind)) consider(post, 0.09)
          }
      }
      consider(h, 1.35)
      for (const u of b.units(s)) {
        if (!u.hp || TYPES[u.kind].air) continue
        if (
          !chief &&
          m.kind !== 'saucer' &&
          dist2(m, u) > best * (m.kind === 'drake' ? 48 : m.kind === 'zombie' ? 2.4 : 1)
        )
          continue
        let w = 1
        if (chief && (u.duty || u.kind === 'builder')) w = 0.025
        if (m.kind === 'saucer' && machine(u.kind)) {
          if (u.stun > 0.85) continue
          w = 0.006
        }
        if (m.kind === 'zombie' && u.hp < TYPES[u.kind].hp * 0.75) w = 0.42
        if (wolf && u.kind === 'shield') w = 3
        if (m.kind === 'drake' || wolf) {
          let density = 0
          b.game.army.nearby(u, 67, (v) => {
            if (v.side === s) density++
          })
          w *= wolf ? Math.min(7, density) : 1 / Math.max(1, density)
        }
        consider(u, w)
      }
    }
    return target
  }
  private targets = new Map<Mob, Target>()
  private move(m: Mob, v: Vec, speed: number) {
    const airborne = m.kind === 'drake' || m.kind === 'saucer'
    const p = airborne ? v : waypoint(m, v, this.b.freeze)
    const d = Math.sqrt(dist2(m, p))
    if (d > 2) {
      m.dir = facing(m, p)
      m.x += Math.cos(m.dir) * Math.min(d, speed * STEP)
      m.y += Math.sin(m.dir) * Math.min(d, speed * STEP)
    }
    if (!airborne) contain(m, this.b, -1)
  }
  impact(m: Mob, z: Zone) {
    const mem = this.state.get(m)
    if (!mem || !m.hp) return
    if (z.kind === 'dive') {
      m.x = z.tx
      m.y = z.ty
      mem.stun = 1.6
    }
    if (z.kind === 'beam') {
      mem.stun = 1.3
      mem.last = this.targets.get(m)
      this.targets.delete(m)
      m.mark = -1
    }
    if (m.kind === 'invader' || m.kind === 'chief') {
      const p = this.targets.get(m)
      if (p && 'site' in p && p.hp && producer(p.kind) && dist2(p, { x: z.tx, y: z.ty }) < 55 ** 2)
        this.b.land.disable(p, 21)
    }
  }
  private act(m: Mob) {
    const b = this.b,
      mem = this.state.get(m)!
    m.hit = Math.max(0, m.hit - STEP)
    mem.cool -= STEP
    mem.stun -= STEP
    if (!m.hp || mem.stun > 0 || b.fight.locked(m)) return
    if (mem.returning) {
      m.mark = -1
      this.move(m, { x: m.x, y: m.y > MID.y ? FIELD.height : 0 }, 98)
      if (m.y < 50 || m.y > FIELD.height - 50) m.hp = 0
      return
    }
    let mark = this.targets.get(m)
    if (!mark?.hp || (b.game.tick / 2 + m.id) % 12 === 0) {
      mark = this.choose(m, mem)
      if (mark) this.targets.set(m, mark)
      else this.targets.delete(m)
    }
    if (!mark) {
      m.mark = -1
      this.move(m, mem.home, 49)
      return
    }
    if (m.kind!=='drake'&&m.kind!=='saucer') {
      // Strike a blocking wall before the crew it protects. The impact
      // cannot disable a workshop through masonry.
      for (const wall of b.buildings) {
        if (!solid(wall) || wall === mark || !fortification(wall.kind)) continue
        const r = buildingRadius(wall.kind)
        const e=edgeOf(wall)
        if(e?flatDistance(e,m)<92**2&&intersects(e,m,mark,4):dist2(m, wall) < (r + 42) ** 2 && segment(wall, m, mark, r + 4)) {
          mark = wall
          this.targets.set(m, wall)
          break
        }
      }
    }
    m.mark = 'site' in mark ? b.buildings.indexOf(mark) : -1
    const side = 'site' in mark ? mark.owner : mark.side
    if (mem.site < 0 && dist2(m, mark) < 235 ** 2) this.active.add(side)
    const k = m.kind,
      orc = k === 'chief' || k === 'invader'
    const reach =
      k === 'drake'
        ? 226
        : k === 'saucer'
          ? 256
          : orc
            ? 62 + ('site' in mark ? buildingRadius(mark.kind) : 0)
            : k === 'overlord' || k === 'colossus'
              ? 79
              : k === 'caller'
                ? 51
                : 32
    const point='site' in mark?contact(mark,m):mark
    if (dist2(m,point) > reach ** 2) {
      this.move(m,point, k === 'wolf' ? 107 : k === 'caller' ? 48 : k === 'zombie' ? 67 : 76)
      return
    }
    if (mem.cool > 0) return
    m.dir = facing(m,point)
    if (k === 'drake' || k === 'saucer' || k === 'colossus' || k === 'overlord' || orc) {
      const which = k === 'drake' ? 'dive' : k === 'saucer' ? 'beam' : 'slam'
      const end = k === 'saucer' ? { x: m.x + Math.cos(m.dir) * 282, y: m.y + Math.sin(m.dir) * 282 } : point
      const radius = k === 'saucer' ? 29 : orc ? 38 : 74
      if (b.fight.warn(which, -1, m, end, radius, orc ? 0.88 : 1.3, orc ? 24 : 34, m)) mem.cool = orc ? 2.8 : 5
      else mem.cool = 0.6
      return
    }
    mem.cool = k === 'zombie' ? 2.6 : 1.39
    m.hit = 0.22
    if ('site' in mark) {b.land.hit(mark,8,-1,m);return}
    if (isTroop(mark)) {
      if (k === 'zombie') this.bite(mark, m)
      b.fight.hurt(mark, k === 'zombie' ? 5 : k === 'guard' ? 9 : 14, m)
    } else {
      const parry = mark.act === 'block' && mark.time < 0.17
      b.game.hitHero(mark, m, k === 'wolf' ? 25 : 20, 3)
      if (parry) {
        mem.stun = 0.68
        this.rescue(m.id, side)
      }
    }
  }
  advance() {
    const b = this.b
    this.calendar()
    this.infections()
    for (const m of b.creatures) if (m.hp) this.act(m)
    for (const m of b.creatures)
      if (!m.hp) {
        this.targets.delete(m)
        this.state.delete(m)
        b.fight.stop(m)
      }
    b.creatures = b.creatures.filter((m) => m.hp > 0)
  }
}
