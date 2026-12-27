import {
  AXE, BRACE, CAMPS, CAMP_RADIUS, FIELD, MID, SIDES, SIEGE_RADIUS, SOLDIER_HP,
  carriesAxe, clamp, dist2, facing, foe, inChop, isWinding, sign,
  type Chop, type Fighter, type Order, type Pair, type Side, type Unit, type Vec,
} from './model'
import { Formation } from './formation'

export interface Infantry extends Unit {
  side: Side
  slot: number
  vx: number
  vy: number
  wait: number
  rest: number
  speed: number
  row: number
  formation: Vec
  stun: number
}

type ArmyWorld = {
  heroes: Pair<Fighter>
  exposed: Pair<boolean>
  campHit: (team: Side, damage: number, from: Vec) => void
  infantryHit: (team: Side, soldier: Infantry) => void
  chop: (team: Side, soldier: Infantry, hit: boolean) => void
  fallen: (u: Infantry) => void
}

const CELL = 60
const COLS = Math.ceil(FIELD.width / CELL)
const ROWS = Math.ceil(FIELD.height / CELL)
const STRIDE = 1 / 30
const IN_REACH = 27
const CATCH = 112

export class Army {
  troops: Pair<Infantry[]> = [[], []]
  chops: Pair<Chop | null> = [null,null]
  private nextChop = [0,0]
  total: number
  private all: Infantry[] = []
  private head = new Int16Array(COLS * ROWS)
  private link: Int16Array
  private formations: Pair<Formation>
  private seed = 27183

  constructor(size: number) {
    this.total = size
    this.formations = [new Formation(size,0),new Formation(size,1)]
    this.link = new Int16Array(size * 2)
    const span = Math.ceil(Math.sqrt(size * 2.4))
    for (const side of SIDES) {
      this.seed = 27183
      for (let i = 0; i < size; i++) {
        const column = Math.floor(i / span)
        const row = i % span - (span - 1) / 2
        const soldier: Infantry = {
          side, slot: i, formation:{x:0,y:0}, row, dir: Math.PI * side,
          x: MID.x - sign(side) * (362 + 27 * column + Math.abs(row) * 3 + this.rand() * 9),
          y: MID.y + sign(side) * (row * 32 + this.rand() * 6 + 14 * (column % 2)),
          hp: SOLDIER_HP, wait: this.rand() * 0.5, speed: 66 + this.rand() * 16,
          rest: 0, swing: 0, hurt: 0, moving: false, vx: 0, vy: 0, stun: 0,
        }
        this.troops[side].push(soldier)
        this.all.push(soldier)
      }
    }
    this.linkGrid()
  }

  private rand() {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0
    return this.seed / 4294967296
  }

  command(hero: Fighter, order: Order, tick: number) {
    const changed = hero.order !== order
    hero.order = order
    hero.orderTick = tick
    hero.post = order === 'hold' ? {x:hero.x,y:hero.y} : null
    if (changed && order !== 'charge') this.formations[hero.side].start(hero,this.troops[hero.side])
  }

  private hitTroop(world: ArmyWorld, victim: Infantry, damage:number) {
    const post = world.heroes[victim.side].post
    const braced = post && dist2(victim,post) <= this.formations[victim.side].radius ** 2
    const hit = braced ? damage * BRACE : damage
    victim.hp = Math.max(0, Math.round((victim.hp - hit) * 10) / 10)
    victim.hurt = 0.12
    if (!victim.hp) world.fallen(victim)
  }

  closest(side: Side, at: Vec, max = Infinity): Infantry | undefined {
    let nearest: Infantry | undefined
    let d2 = max * max
    for (const u of this.troops[side]) {
      if (!u.hp) continue
      const d = dist2(at, u)
      if (d < d2) { nearest = u; d2 = d }
    }
    return nearest
  }

  reinforce(u: Infantry, emergency = false) {
    u.x = CAMPS[u.side].x + sign(u.side) * (90 + this.rand() * 44)
    u.y = MID.y + (this.rand() - 0.5) * 264
    u.dir = Math.PI * u.side
    u.hp = SOLDIER_HP
    u.stun = u.hurt = u.swing = u.rest = u.vx = u.vy = 0
    u.wait = emergency ? 0 : 0.4
  }

  private linkGrid() {
    this.head.fill(-1)
    for (let i = 0; i < this.all.length; i++) {
      const u = this.all[i]
      if (!u.hp) continue
      const id = Math.floor(u.y / CELL) * COLS + Math.floor(u.x / CELL)
      this.link[i] = this.head[id]
      this.head[id] = i
    }
  }

  // Calculate velocities with the old positions. Apply them only after all
  // decisions so an army cannot march through the grid during the search.
  update(world: ArmyWorld) {
    if (!this.total) return
    this.linkGrid()
    for (const side of SIDES) {
      const hero = world.heroes[side], enemy = world.heroes[foe(side)]
      const forward = sign(side), camp = CAMPS[foe(side)]
      const push = hero.order === 'charge', follow = hero.order === 'follow'
      const group = this.formations[side]
      if (!push) group.update(hero,this.troops[side])
      const attackCamp = push || (follow && dist2(hero,camp) <= SIEGE_RADIUS ** 2)
      // Even if their old slots are far away, a few nearby soldiers respond
      // immediately to a threat at the flag or next to the commander.
      const protect = follow ? 105 : group.radius
      const danger = push ? undefined :
        enemy.hp && dist2(enemy,group.anchor) <= protect ** 2 && group.canPursue(enemy,follow) ?
          enemy : this.closest(foe(side),group.anchor,protect)
      const guards = danger && group.canPursue(danger,follow) ?
        this.troops[side].filter(u=>u.hp && u.stun <= 0)
          .sort((a,b)=>dist2(a,danger)-dist2(b,danger)).slice(0,6) : undefined
      const surge = hero.buff > 0
      this.advanceAxe(side, hero, enemy, world)
      for (const u of this.troops[side]) {
        if (!u.hp) {
          if (hero.slot !== u.slot && (u.rest -= STRIDE) <= 0) this.reinforce(u)
          continue
        }
        u.swing = Math.max(0, u.swing - STRIDE)
        u.hurt = Math.max(0, u.hurt - STRIDE)
        u.wait -= STRIDE
        u.stun -= STRIDE
        if (this.chops[side]?.slot === u.slot) {
          u.moving = false
          u.vx = u.vy = 0
          continue
        }
        if (u.stun > 0) { u.vx = u.vy = 0; continue }
        const drift = push ? clamp((Math.abs(camp.x - u.x) - 130) / 570, 0, 1) : 0
        const tx = attackCamp ? camp.x : group.center.x + u.formation.x
        const ty = attackCamp ? camp.y + forward * u.row * 31 * drift : group.center.y + u.formation.y
        let dx = tx - u.x, dy = ty - u.y
        if (!attackCamp) {
          // Reserve a small opening around the player's feet. A moving
          // formation may otherwise put a stationary slot on top of them.
          const q = (tx-hero.x)**2 + (ty-hero.y)**2
          if (q < 35**2) {
            const angle = Math.atan2(ty-hero.y,tx-hero.x)
            dx = hero.x + Math.cos(angle)*35 - u.x
            dy = hero.y + Math.sin(angle)*35 - u.y
          }
        }
        const responding = !!guards?.includes(u)
        const recall = !push && !responding && dist2(u,group.anchor) > (group.radius + 22) ** 2
        let best = (recall ? IN_REACH : CATCH) ** 2
        let target: Infantry | undefined
        let px = 0, py = 0, blocked = 0
        const col = Math.floor(u.x / CELL), row = Math.floor(u.y / CELL)
        const lo = Math.max(0, col - 2), hi = Math.min(COLS - 1, col + 2)
        for (let r = Math.max(0, row - 2); r <= Math.min(ROWS - 1, row + 2); r++) {
          for (let k = r * COLS + lo; k <= r * COLS + hi; k++) {
            for (let i = this.head[k]; i !== -1; i = this.link[i]) {
              const other = this.all[i]
              if (other === u || !other.hp) continue
              const ax = u.x - other.x, ay = u.y - other.y, q = ax * ax + ay * ay
              if (q < best && other.side !== side &&
                  (push || q < IN_REACH**2 || group.canPursue(other,follow))) {
                best = q; target = other
              }
              if (q < 35 ** 2 && other.side === side && -ax * forward > 4 && Math.abs(ay) < 15) blocked++
              if (q < 25 * 25 && q > 0) {
                const pressure = (25 / Math.sqrt(q) - 1) * 8
                px += ax * pressure
                py += ay * pressure
              }
            }
          }
        }
        const de = dist2(u, enemy), dh = dist2(u, hero), dc = dist2(u, camp)
        const attackHero = enemy.hp > 0 && de < best && de < 106 ** 2 &&
          (push || de < IN_REACH**2 || group.canPursue(enemy,follow))
        let mark: Infantry | Fighter | undefined = attackHero ? enemy : target
        if (responding && danger?.hp && (!mark || dist2(u,mark) >= IN_REACH ** 2)) mark = danger
        const pursuing = !!mark && (push || (!recall && group.canPursue(mark,follow)))
        const close = mark ? dist2(u,mark) < IN_REACH ** 2 : attackCamp && dc < (CAMP_RADIUS + 17) ** 2
        if (mark && pursuing) { dx = mark.x - u.x; dy = mark.y - u.y }
        if (close) {
          u.dir = facing(u,mark ?? camp)
          if (!mark || pursuing) dx = dy = 0
          if (u.wait <= 0) {
            u.swing = 0.24
            u.wait = (0.76 + this.rand() * 0.32) * (surge ? 0.65 : 1)
            if (!mark) world.campHit(foe(side), 7, u)
            else if ('formation' in mark) this.hitTroop(world,mark,17)
            else world.infantryHit(foe(side), u)
          }
        }
        if (dh < 25 * 25 && dh > 0 && hero.hp) {
          const p = (25 / Math.sqrt(dh) - 1) * 12
          px += (u.x - hero.x) * p; py += (u.y - hero.y) * p
        }
        if (de < 17 * 17 && de > 0 && enemy.hp) {
          const p = (17 / Math.sqrt(de) - 1) * 6
          px += (u.x - enemy.x) * p; py += (u.y - enemy.y) * p
        }
        // A packed rear rank slows behind the front. Outer soldiers flow
        // towards the flanks instead of all converging on a single target.
        if (blocked && push && !close && Math.abs(u.x - camp.x) > 170) {
          py += Math.sign(u.y - MID.y) * 17
        }
        const distance = Math.hypot(dx,dy)
        const speed = push ? u.speed * (surge ? 1.46 : 1) * (blocked ? 0.48 : 1) :
          group.speed(u,follow,pursuing || attackCamp,surge,distance)
        const s = distance < 2 ? 0 : speed / Math.max(30,distance)
        const limit = push ? 148 : Math.max(150,speed)
        u.vx = clamp(dx * s + px, -limit, limit)
        u.vy = clamp(dy * s + py, -limit, limit)
        u.moving = u.vx * u.vx + u.vy * u.vy > 190
        if (!close && u.moving) u.dir = Math.atan2(dy, dx)
      }
    }
    for (const u of this.all) {
      if (!u.hp) continue
      u.x = clamp(u.x + u.vx * STRIDE, 34, FIELD.width - 34)
      u.y = clamp(u.y + u.vy * STRIDE, 34, FIELD.height - 34)
    }
    this.separate()
    for (const u of this.all) {
      if (!u.hp) continue
      u.x = clamp(u.x, 34, FIELD.width - 34)
      u.y = clamp(u.y, 34, FIELD.height - 34)
      for (const camp of CAMPS) {
        const d = dist2(camp, u)
        if (d < (CAMP_RADIUS + 4) ** 2) {
          const angle = facing(camp, u)
          u.x = camp.x + Math.cos(angle) * (CAMP_RADIUS + 4)
          u.y = camp.y + Math.sin(angle) * (CAMP_RADIUS + 4)
        }
      }
    }
    for (const side of SIDES) {
      world.exposed[side] = this.troops[foe(side)].some(u => u.hp && dist2(u, CAMPS[side]) < SIEGE_RADIUS ** 2)
    }
  }

  // One committed axe swing per side keeps the warning readable even with
  // 500 fighters. Its facing locks at the tell, so sidestepping is reliable.
  private advanceAxe(side: Side, hero: Fighter, enemy: Fighter, world: ArmyWorld) {
    const chop = this.chops[side]
    const units = this.troops[side]
    if (chop) {
      const u = units[chop.slot]
      if (!u.hp || u.stun > 0) {
        this.chops[side] = null
        return
      }
      chop.time += STRIDE
      if (chop.time + 1e-8 >= AXE.wind) {
        this.chops[side] = null
        u.swing = 0.24
        u.wait = 0.95
        world.chop(foe(side), u, inChop(u,chop.dir,enemy))
        for (const defender of this.troops[foe(side)]) {
          if (!defender.hp || !inChop(u,chop.dir,defender)) continue
          this.hitTroop(world,defender,28)
        }
      }
      return
    }
    this.nextChop[side] -= STRIDE
    if (this.nextChop[side] > 0 || enemy.back || !enemy.hp) return
    if (hero.order !== 'charge' && !this.formations[side].canPursue(enemy,hero.order === 'follow')) return
    if ((isWinding(hero) || hero.act === 'windup') && dist2(hero,enemy) < 180 ** 2) return
    let closest = (AXE.reach - 5) ** 2
    let chosen: Infantry | undefined
    for (const u of units) {
      if (!u.hp || !carriesAxe(u.slot) || u.stun > 0 || u.wait > 0) continue
      const d = dist2(u,enemy)
      if (d < closest) { closest = d; chosen = u }
    }
    if (chosen) {
      chosen.dir = facing(chosen,enemy)
      this.chops[side] = {slot:chosen.slot,dir:chosen.dir,time:0}
      this.nextChop[side] = 2.3
    }
  }

  private separate() {
    this.linkGrid()
    for (let i = 0; i < this.all.length; i++) {
      const u = this.all[i]
      if (!u.hp) continue
      const col = Math.floor(u.x / CELL), row = Math.floor(u.y / CELL)
      for (let y = Math.max(0, row - 1); y <= Math.min(ROWS - 1, row + 1); y++) {
        for (let x = Math.max(0, col - 1); x <= Math.min(COLS - 1, col + 1); x++) {
          for (let j = this.head[x + y * COLS]; j > i; j = this.link[j]) {
            const v = this.all[j]
            const dx = u.x - v.x, dy = u.y - v.y
            const d = dx * dx + dy * dy
            if (d >= 22 ** 2 || !d) continue
            const f = 0.5 * (22 / Math.sqrt(d) - 1)
            u.x += dx * f; u.y += dy * f
            v.x -= dx * f; v.y -= dy * f
          }
        }
      }
    }
  }
}
