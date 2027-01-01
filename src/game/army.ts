import { onFieldResize } from './atlas'
import {
  AXE,
  BRACE,
  CAMPS,
  CAMP_RADIUS,
  FIELD,
  MID,
  SIDES,
  SIEGE_RADIUS,
  SOLDIER_HP,
  TROOP_SIEGE_DAMAGE,
  WAVE_PERIOD,
  carriesAxe,
  clamp,
  dist2,
  facing,
  foe,
  guardRadius,
  homeSign,
  inChop,
  isWinding,
  reserveSize,
  sign,
  waveLimit,
  type Chop,
  type Fighter,
  type Order,
  type Pair,
  type Side,
  type Unit,
  type Vec,
} from './model'
import type { Rotation } from './rotation'
import { Formation } from './formation'
import { basePace, movementLimit, trainedPace } from './troopMovement'
import { hasCamp } from './map'
import { FOUNDERS, GROWTH_SLOTS } from './muster'
import { HOME_RADIUS, staffHomeGuard } from './homeGuard'
import type { Basin } from './basin'
import { basic, extraSlots, TYPES, type Kind } from './content'

export interface Infantry extends Unit {
  side: Side
  /** Expedition seat. Both companies belong to the same nation (side 0). */
  captain?: Side
  slot: number
  kind: Kind
  base: number
  // HP displayed at the last fitting and its original wound fraction.
  fit?: { hp:number; ratio:number }
  serial: number
  merit: number
  defeatedBy?: Side
  struckAt?:number
  actionAt?:number
  /** Earliest group volley allowed after returning this live slot from player control. */
  returnedUntil?:number
  tendedAt?:number
  coveredUntil?:number
  slowedUntil?:number
  inspiredUntil?:number
  leaders: number
  rescues: number
  stands: number
  victories?: number
  escorts?: number
  group:number
  trained: boolean
  duty?: Vec
  captive?: boolean
  away?: true
  rotation?: Rotation
  retiring: number
  vx: number
  vy: number
  wait: number
  rest: number
  vacantUntil?: number
  speed: number
  row: number
  formation: Vec
  stun: number
}

type ArmyWorld = {
  basin?: Basin
  heroes: Pair<Fighter>
  exposed: Pair<boolean>
  campHit: (team: Side, damage: number, from: Vec) => void
  infantryHit: (team: Side, soldier: Infantry) => void
  chop: (team: Side, soldier: Infantry, hit: boolean) => void
  fallen: (u: Infantry) => void
}

const CELL = 60
// Battle sets the dimensions before allocating the roster. Classic saves
// must retain the original number of buckets and their original stride.
let COLS = Math.ceil(FIELD.width / CELL), ROWS = Math.ceil(FIELD.height / CELL)
onFieldResize(() => {
  COLS = Math.ceil(FIELD.width / CELL)
  ROWS = Math.ceil(FIELD.height / CELL)
})
const STRIDE = 1 / 30
const IN_REACH = 27
const CATCH = 112
const INTERCEPT = 85

// A soldier returning to formation must fight through a defended lane. A
// threat off to the side or behind should not drag a retreat back into battle.
function blocksRoute(dx: number, dy: number, x: number, y: number, q: number) {
  if (q > INTERCEPT ** 2) return false
  const along = dx * x + dy * y
  return along > 0 && along * along >= 0.64 * q * (dx * dx + dy * dy)
}

export class Army {
  troops: Pair<Infantry[]> = [[], []]
  reserves: Pair<number>
  wave: Pair<number> = [0, 0]
  chops: Pair<Chop | null> = [null, null]
  private nextChop = [0, 0]
  total: number
  private all: Infantry[] = []
  private head = new Int16Array(COLS * ROWS)
  // Soldiers are linked by ascending index, blue first. Each cell therefore
  // visits red, then blue, with exactly one boundary. Remember the blue
  // head so single-army queries skip the other army without changing ties.
  private blueHead = new Int16Array(COLS * ROWS)
  private link: Int16Array
  private pushes?: Float32Array
  private formations: Pair<Formation>
  private guestFormation?: Formation
  private companies: Pair<Infantry[]> = [[], []]
  private seed = 27183

  constructor(size: number, basin = false, growth = false, adventure = false) {
    const capacity = growth ? GROWTH_SLOTS : basin ? size + extraSlots(size) : size
    const opening = growth ? FOUNDERS : size
    this.total = size
    this.reserves = [adventure ? 0 : reserveSize(size), reserveSize(size)]
    this.formations = [new Formation(capacity, 0, opening, basin), new Formation(capacity, 1, opening, basin)]
    this.link = new Int16Array(capacity * 2)
    if (basin) this.pushes = new Float32Array(capacity * 4)
    const span = Math.ceil(Math.sqrt(opening * 2.4))
    for (const side of SIDES) {
      const issued = adventure && side === 0 ? 0 : opening
      this.seed = 27183
      for (let i = 0; i < capacity; i++) {
        const column = Math.floor(i / span)
        const row = (i % span) - (span - 1) / 2
        const soldier: Infantry = {
          side,
          slot: i,
          base: 0,
          kind: basic(i),
          serial: growth && i >= issued ? 0 : i + 1,
          merit: 0,
          leaders: 0,
          rescues: 0,
          stands: 0,
          group:0,
          guard:false,
          trained: false,
          // Stable structure for every hot-path slot, including reserves.
          // Wounds, training and job changes must not add properties mid-fight.
          fit: undefined,
          duty: undefined,
          rotation: undefined,
          recovering: undefined,
          vacantUntil: undefined,
          defeatedBy: undefined,
          struckAt: undefined,
          actionAt: undefined,
          returnedUntil: undefined,
          tendedAt: undefined,
          coveredUntil: undefined,
          slowedUntil: undefined,
          inspiredUntil: undefined,
          retiring: 0,
          formation: { x: 0, y: 0 },
          row,
          dir: Math.PI * side,
          x: MID.x - sign(side) * (362 + 27 * column + Math.abs(row) * 3 + this.rand() * 9),
          y: MID.y + sign(side) * (row * 32 + this.rand() * 6 + 14 * (column % 2)),
          hp: SOLDIER_HP,
          wait: this.rand() * 0.5,
          speed: basePace(this.rand()),
          rest: 0,
          swing: 0,
          hurt: 0,
          moving: false,
          vx: 0,
          vy: 0,
          stun: 0,
        }
        soldier.base = soldier.speed
        if (basin) {
          soldier.dir = homeSign(side) > 0 ? 0 : Math.PI
          soldier.x = CAMPS[side].x + homeSign(side) * (136 - column * 24 - this.rand() * 6)
          soldier.y = CAMPS[side].y + row * 26 + 12 * (column % 2)
          soldier.hp = i < issued ? TYPES[soldier.kind].hp : 0
          soldier.speed = trainedPace(soldier.base, soldier.kind)
          if (i >= issued) soldier.rest = 18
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

  command(hero: Fighter, order: Order, tick: number, captain?: Side) {
    const changed = hero.order !== order
    hero.order = order
    hero.orderTick = tick
    hero.post = order === 'hold' ? { x: hero.x, y: hero.y } : null
    if (changed && order !== 'charge') {
      if (captain === undefined) this.formations[hero.side].start(hero, this.troops[hero.side])
      else this.companyFormation(captain).start(hero, this.companies[captain])
    }
  }

  private companyFormation(id: Side) {
    if (!id) return this.formations[0]
    return this.guestFormation ??= new Formation(GROWTH_SLOTS, 0, 0, true)
  }

  marchDirection(id: Side) {
    return this.companyFormation(id).direction
  }

  // Each captain needs a separate center, facing and set of formation offsets.
  // Rebuild the cached slot ranking only when a soldier changes company.
  private company(b: Basin, move: boolean) {
    const id = b.game.seatId, h = b.game.heroes[0]
    const group = this.companyFormation(id)
    const troops = this.companies[id]
    let n = 0, changed = false, living = 0
    for (const u of this.troops[0]) if (u.captain === id && !u.away) {
      if (troops[n] !== u) changed = true
      troops[n++] = u
      if (u.hp && !u.group && !b.journey?.banners?.target(u)) living++
    }
    if (changed || n !== troops.length) {
      troops.length = n
      group.assign(troops)
    }
    group.refresh(h, troops, Math.max(1,living))
    if (!move) return
    if (h.order !== 'charge') group.update(h, troops)
    this.advanceAxe(0, h, b.game.heroes[1], b.game)
    b.maneuver(0, group)
  }

  hitTroop(world: ArmyWorld, victim: Infantry, damage: number) {
    if (victim.away) return
    const post = (world.basin?.game.armyLeader(victim.side,victim) ?? world.heroes[victim.side]).post
    const party = victim.group ? world.basin?.squadsFor(victim)[victim.group-1] : null
    const marshal=victim.side===1&&victim.group===3?world.basin?.journey?.conquest?.rival?.marshal:undefined
    // Pikes planted on Vaska's line get the same brace as Hold. Luring
    // them out of formation or chasing off the marshal removes the brace.
    const pikes=marshal?.plan==='brace'&&marshal.line&&victim.kind==='pike'&&
      dist2(victim,marshal.line.anchor)<135**2
    const braced = victim.guard
      ? dist2(victim, CAMPS[victim.side]) <= HOME_RADIUS ** 2
      : party
        ? party.mission === 'guard' && dist2(victim, party) <= 95 ** 2
        : world.basin?.journey?.banners?.braced(victim) || post && dist2(victim, post) <= (world.basin?.game.growth
            ? guardRadius(world.basin.formationSize(victim.side))
            : this.formations[victim.side].radius) ** 2
    const hit = braced || pikes ? damage * BRACE : damage
    const remaining = Math.max(0, Math.round((victim.hp - hit) * 10) / 10)
    if (!remaining && world.basin?.journey?.relics.rebirth(victim)) return
    victim.hp = remaining
    victim.hurt = 0.12
    if (!victim.hp) world.fallen(victim)
  }

  nearby(at: Vec, radius: number, visit: (u: Infantry, d: number) => void, side?: Side) {
    const first = side === 1 ? this.troops[0].length : 0
    const cells = side === 0 ? this.blueHead : this.head
    const lo = Math.max(0, Math.floor((at.x - radius) / CELL)),
      hi = Math.min(COLS - 1, Math.floor((at.x + radius) / CELL))
    const top = Math.max(0, Math.floor((at.y - radius) / CELL)),
      bottom = Math.min(ROWS - 1, Math.floor((at.y + radius) / CELL))
    for (let row = top; row <= bottom; row++)
      for (let k = row * COLS + lo; k <= row * COLS + hi; k++) {
        for (let i = cells[k]; i >= first; i = this.link[i]) {
          const u = this.all[i]
          if (!u.hp || u.away) continue
          const dx = u.x - at.x, dy = u.y - at.y
          const d = dx * dx + dy * dy
          if (d <= radius * radius) visit(u, d)
        }
      }
  }

  closest(side: Side, at: Vec, max = Infinity, groundOnly = false): Infantry | undefined {
    let nearest: Infantry | undefined
    let d2 = max * max
    for (const u of this.troops[side]) {
      if (!u.hp || u.captive || (groundOnly && TYPES[u.kind].air)) continue
      const d = dist2(at, u)
      if (d < d2) {
        nearest = u
        d2 = d
      }
    }
    return nearest
  }

  count(hero: Fighter) {
    return this.troops[hero.side].reduce((n, u) => n + Number(u.hp > 0), Number(hero.slot >= 0 && hero.hp > 0))
  }

  private reinforce(u: Infantry, direction: number) {
    if (u.hp || !this.reserves[u.side]) return
    this.reserves[u.side]--
    if (!this.reserves[u.side]) this.wave[u.side] = 0
    u.x = CAMPS[u.side].x + direction * (this.rand() * 100 - 32)
    u.y = CAMPS[u.side].y + (this.reserves[u.side] % 2 ? 1 : -1) * (95 + this.rand() * 105)
    u.dir = direction > 0 ? 0 : Math.PI
    u.hp = SOLDIER_HP
    u.stun = u.hurt = u.swing = u.rest = u.vx = u.vy = 0
    delete u.captive
    u.wait = 0.4
  }

  private advanceWave(hero: Fighter, basin?: Basin) {
    const s = hero.side
    if (!basin && !this.reserves[s]) return
    // A building may have fallen or been replaced on the same step as this wave.
    const cap = basin?.fieldLimit(s) ?? this.total
    const available = cap - this.count(hero)
    if (available <= 0) {
      this.wave[s] = 0
      return
    }
    let lost = 0
    for (const u of this.troops[s]) {
      if (u.hp || u.slot === hero.slot || u.slot >= cap) continue
      lost++
      u.rest -= STRIDE
    }
    if (!lost) {
      this.wave[s] = 0
      return
    }
    if (!this.wave[s]) this.wave[s] = WAVE_PERIOD
    this.wave[s] -= STRIDE
    if (this.wave[s] > 1e-6) return
    const waiting = this.troops[s]
      .filter((u) => !u.hp && u.slot !== hero.slot && u.slot < cap && u.rest <= 1e-6)
      .sort((a, b) => a.rest - b.rest)
    // A training ground loss can leave high-numbered soldiers still on
    // the field. Spare low slots cannot bypass a fresh casualty's timer.
    // A fatal player-controlled hit can precede this wave by a fraction of
    // the same tick. Takeover or return records the vacancy after combat.
    const recent = basin ? this.troops[s].reduce((n, u) => n + Number(
      !u.hp && ((u.vacantUntil ?? 0) > basin.game.tick || (u.slot === hero.slot && !hero.hp))
    ), 0) : 0
    const ready = Math.min(
      Math.max(0,available-recent),
      this.reserves[s],
      waiting.length,
    )
    const limit = Math.min(ready, basin?.waveLimit(s) ?? waveLimit(this.total))
    const plan=basin?.supply.plan(s,limit,ready)
    const sent=plan?.length??limit
    for (let i=0;i<sent;i++) {
      this.reinforce(waiting[i], basin ? homeSign(s) : sign(s))
      if (plan && basin) basin.arrive(waiting[i],i,plan[i])
    }
    this.wave[s]=(basin || this.reserves[s]) && Math.min(lost,available)>sent?WAVE_PERIOD:0
  }

  /** Growth admissions happen after movement, outside the old wave pass. */
  refreshRoster(basin: Basin) {
    this.linkGrid()
    for (const s of SIDES) {
      staffHomeGuard(basin, s)
      if (!s && basin.game.partner) {
        this.company(basin, false)
        basin.game.withPartner(() => this.company(basin, false))
        continue
      }
      this.formations[s].refresh(basin.game.armyLeader(s), this.troops[s], basin.formationSize(s))
    }
  }

  private linkGrid() {
    this.head.fill(-1)
    const split = this.troops[0].length
    if (!split) this.blueHead.fill(-1)
    for (let i = 0; i < this.all.length; i++) {
      if (i === split) this.blueHead.set(this.head)
      const u = this.all[i]
      if (!u.hp || u.captive) continue
      const id = Math.floor(u.y / CELL) * COLS + Math.floor(u.x / CELL)
      this.link[i] = this.head[id]
      this.head[id] = i
    }
  }

  // Calculate velocities with the old positions. Apply them only after all
  // decisions so an army cannot march through the grid during the search.
  update(world: ArmyWorld) {
    if (!this.total) return
    // A new recruit who finishes at the wave boundary can leave immediately.
    for (const hero of world.heroes) {
      if (!world.basin?.kingsford && !world.basin?.wandering(hero.side)) world.basin?.supply.tick(hero.side)
      if (!world.basin?.game.growth) this.advanceWave(hero, world.basin)
    }
    this.linkGrid()
    if (world.basin) {
      const basin = world.basin
      for (const s of SIDES) staffHomeGuard(basin, s)
      basin.before()
      // Alternate first contact rather than resolving every simultaneous
      // exchange in favor of the host.
      const first: Side = basin.game.tick % 4 ? basin.first : foe(basin.first)
      for (const side of [first, foe(first)]) {
        if (!side && basin.game.partner) {
          this.company(basin, true)
          basin.game.withPartner(() => this.company(basin, true))
          continue
        }
        const h = basin.game.armyLeader(side)
        const group = this.formations[side]
        if (basin.game.growth) group.refresh(h, this.troops[side], basin.formationSize(side))
        if (h.order !== 'charge') group.update(h, this.troops[side])
        this.advanceAxe(side, h, world.heroes[foe(side)], world)
        basin.maneuver(side, group)
      }
      this.move(world)
      basin.after()
      this.updateCamps(world)
      return
    }
    for (const side of SIDES) {
      const hero = world.heroes[side],
        enemy = world.heroes[foe(side)]
      const forward = sign(side),
        camp = CAMPS[foe(side)]
      const push = hero.order === 'charge',
        follow = hero.order === 'follow'
      const group = this.formations[side]
      if (!push) group.update(hero, this.troops[side])
      const attackCamp = push || (follow && dist2(hero, camp) <= SIEGE_RADIUS ** 2)
      // Even if their old slots are far away, a few nearby soldiers respond
      // immediately to a threat at the flag or next to the commander.
      const protect = follow ? 105 : group.radius
      const danger = push
        ? undefined
        : enemy.hp && dist2(enemy, group.anchor) <= protect ** 2 && group.canPursue(enemy, follow)
          ? enemy
          : this.closest(foe(side), group.anchor, protect)
      const guards =
        danger && group.canPursue(danger, follow)
          ? this.troops[side]
              .filter((u) => u.hp && u.stun <= 0)
              .sort((a, b) => dist2(a, danger) - dist2(b, danger))
              .slice(0, 6)
          : undefined
      const surge = hero.buff > 0
      this.advanceAxe(side, hero, enemy, world)
      for (const u of this.troops[side]) {
        if (!u.hp) continue
        u.swing = Math.max(0, u.swing - STRIDE)
        u.hurt = Math.max(0, u.hurt - STRIDE)
        u.wait -= STRIDE
        u.stun -= STRIDE
        if (this.chops[side]?.slot === u.slot) {
          u.moving = false
          u.vx = u.vy = 0
          continue
        }
        if (u.stun > 0) {
          u.vx = u.vy = 0
          continue
        }
        const drift = push ? clamp((Math.abs(camp.x - u.x) - 130) / 570, 0, 1) : 0
        const tx = attackCamp ? camp.x : group.center.x + u.formation.x
        const ty = attackCamp ? camp.y + forward * u.row * 31 * drift : group.center.y + u.formation.y
        let dx = tx - u.x,
          dy = ty - u.y
        if (!attackCamp) {
          // Reserve a small opening around the player's feet. A moving
          // formation may otherwise put a stationary slot on top of them.
          const q = (tx - hero.x) ** 2 + (ty - hero.y) ** 2
          if (q < 35 ** 2) {
            const angle = Math.atan2(ty - hero.y, tx - hero.x)
            dx = hero.x + Math.cos(angle) * 35 - u.x
            dy = hero.y + Math.sin(angle) * 35 - u.y
          }
        }
        const responding = !!guards?.includes(u)
        const recall = !push && !responding && dist2(u, group.anchor) > (group.radius + 22) ** 2
        let best = (recall ? INTERCEPT : CATCH) ** 2
        let target: Infantry | undefined
        let px = 0,
          py = 0,
          blocked = 0
        const col = Math.floor(u.x / CELL),
          row = Math.floor(u.y / CELL)
        const lo = Math.max(0, col - 2),
          hi = Math.min(COLS - 1, col + 2)
        for (let r = Math.max(0, row - 2); r <= Math.min(ROWS - 1, row + 2); r++) {
          for (let k = r * COLS + lo; k <= r * COLS + hi; k++) {
            for (let i = this.head[k]; i !== -1; i = this.link[i]) {
              const other = this.all[i]
              if (other === u || !other.hp) continue
              const ax = u.x - other.x,
                ay = u.y - other.y,
                q = ax * ax + ay * ay
              if (
                q < best &&
                other.side !== side &&
                (push ||
                  q < IN_REACH ** 2 ||
                  (!recall && group.canPursue(other, follow)) ||
                  blocksRoute(dx, dy, -ax, -ay, q))
              ) {
                best = q
                target = other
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
        const de = dist2(u, enemy),
          dh = dist2(u, hero),
          dc = dist2(u, camp)
        const attackHero =
          enemy.hp > 0 &&
          de < best &&
          de < 106 ** 2 &&
          (push ||
            de < IN_REACH ** 2 ||
            (!recall && group.canPursue(enemy, follow)) ||
            blocksRoute(dx, dy, enemy.x - u.x, enemy.y - u.y, de))
        let mark: Infantry | Fighter | undefined = attackHero ? enemy : target
        if (responding && danger?.hp && (!mark || dist2(u, mark) >= IN_REACH ** 2)) mark = danger
        const close = mark ? dist2(u, mark) < IN_REACH ** 2 : attackCamp && dc < (CAMP_RADIUS + 17) ** 2
        const pursuing =
          !!mark &&
          (push ||
            (!recall && group.canPursue(mark, follow)) ||
            blocksRoute(dx, dy, mark.x - u.x, mark.y - u.y, dist2(u, mark)))
        if (mark && pursuing) {
          dx = mark.x - u.x
          dy = mark.y - u.y
        }
        if (close) {
          u.dir = facing(u, mark ?? camp)
          if (!mark || pursuing) dx = dy = 0
          if (u.wait <= 0) {
            u.swing = 0.24
            u.wait = (0.76 + this.rand() * 0.32) * (surge ? 0.65 : 1)
            if (!mark) world.campHit(foe(side), TROOP_SIEGE_DAMAGE, u)
            else if ('formation' in mark) this.hitTroop(world, mark, 17)
            else world.infantryHit(foe(side), u)
          }
        }
        if (dh < 25 * 25 && dh > 0 && hero.hp) {
          const p = (25 / Math.sqrt(dh) - 1) * 12
          px += (u.x - hero.x) * p
          py += (u.y - hero.y) * p
        }
        if (de < 17 * 17 && de > 0 && enemy.hp) {
          const p = (17 / Math.sqrt(de) - 1) * 6
          px += (u.x - enemy.x) * p
          py += (u.y - enemy.y) * p
        }
        // A packed rear rank slows behind the front. Outer soldiers flow
        // towards the flanks instead of all converging on a single target.
        if (blocked && push && !close && Math.abs(u.x - camp.x) > 170) {
          py += Math.sign(u.y - MID.y) * 17
        }
        const distance = Math.hypot(dx, dy)
        // All orders share one infantry pace. A horn speeds up attacks only.
        const speed = u.speed * (push && blocked ? 0.48 : 1)
        const s = distance < 2 ? 0 : speed / Math.max(30, distance)
        const vx = dx * s + px,
          vy = dy * s + py
        const scale = movementLimit(vx, vy, u.speed)
        u.vx = vx * scale
        u.vy = vy * scale
        u.moving = u.vx * u.vx + u.vy * u.vy > 190
        if (!close && u.moving) u.dir = Math.atan2(dy, dx)
      }
    }
    this.move(world)
    this.updateCamps(world)
  }

  private move(world: ArmyWorld) {
    for (const u of this.all) {
      if (!u.hp || u.captive) continue
      u.x = clamp(u.x + u.vx * STRIDE, 34, FIELD.width - 34)
      u.y = clamp(u.y + u.vy * STRIDE, 34, FIELD.height - 34)
    }
    this.separate()
    for (const u of this.all) {
      if (!u.hp || u.captive) continue
      u.x = clamp(u.x, 34, FIELD.width - 34)
      u.y = clamp(u.y, 34, FIELD.height - 34)
      for (const side of SIDES) {
        if (!hasCamp(world.basin, side)) continue
        const camp = CAMPS[side]
        const d = dist2(camp, u)
        if (d < (CAMP_RADIUS + 4) ** 2) {
          const angle = facing(camp, u)
          u.x = camp.x + Math.cos(angle) * (CAMP_RADIUS + 4)
          u.y = camp.y + Math.sin(angle) * (CAMP_RADIUS + 4)
        }
      }
      if (world.basin && !TYPES[u.kind].air) world.basin.constrain(u, u.side)
    }
  }

  updateCamps(world: ArmyWorld) {
    for (const side of SIDES) {
      if (world.basin) {
        world.exposed[side] = world.basin.exposed(side)
        continue
      }
      const attacker = world.heroes[foe(side)]
      const camp = CAMPS[side]
      // An undefended camp can be finished even after both armies run dry.
      world.exposed[side] =
        !this.count(world.heroes[side]) ||
        (attacker.slot >= 0 && attacker.hp > 0 && dist2(attacker, camp) < SIEGE_RADIUS ** 2) ||
        this.troops[foe(side)].some((u) => u.hp && dist2(u, camp) < SIEGE_RADIUS ** 2)
    }
  }

  // One committed axe swing per side keeps the warning readable even with
  // 500 fighters. Its facing locks at the tell, so sidestepping is reliable.
  private advanceAxe(side: Side, hero: Fighter, enemy: Fighter, world: ArmyWorld) {
    const chop = this.chops[side]
    const units = this.troops[side]
    const captain = !side && world.basin?.game.partner ? world.basin.game.seatId : undefined
    if (chop) {
      const u = units[chop.slot]
      if (captain !== undefined && u.captain !== captain) return
      if (!u.hp || u.away || u.stun > 0) {
        this.chops[side] = null
        return
      }
      chop.time += STRIDE
      if (chop.time + 1e-8 >= AXE.wind) {
        this.chops[side] = null
        u.swing = 0.24
        if (world.basin) u.actionAt=world.basin.game.tick
        u.wait = 0.95
        world.chop(foe(side), u, inChop(u, chop.dir, enemy) && !world.basin?.fight.blocked(u,enemy,side))
        for (const defender of this.troops[foe(side)]) {
          if (!defender.hp || defender.away || !inChop(u, chop.dir, defender) || world.basin?.fight.blocked(u,defender,side)) continue
          if (world.basin) {
            if (TYPES[defender.kind].air && defender.retiring<=0)continue
            if (world.basin.fight.hurt(defender,28,u))u.merit++
          } else this.hitTroop(world, defender, 28)
        }
      }
      return
    }
    if (!captain) this.nextChop[side] -= STRIDE
    if (this.nextChop[side] > 0 || enemy.back || !enemy.hp) return
    if (world.basin?.fight.busy(foe(side))) return
    const formation = captain === undefined ? this.formations[side] : this.companyFormation(captain)
    const field = hero.order === 'charge' || formation.canPursue(enemy, hero.order === 'follow')
    const home = !!world.basin && dist2(enemy, CAMPS[side]) <= HOME_RADIUS ** 2
    if (!field && !home) return
    if ((isWinding(hero) || hero.act === 'windup') && dist2(hero, enemy) < 180 ** 2) return
    let closest = (AXE.reach - 5) ** 2
    let chosen: Infantry | undefined
    for (const u of units) {
      if (
        (captain !== undefined && u.captain !== captain) ||
        !u.hp || u.away ||
        !(u.guard ? home : field) ||
        (world.basin ? u.kind !== 'axe' || u.recovering || u.duty || world.basin.fight.locked(u) : !carriesAxe(u.slot)) ||
        u.stun > 0 ||
        u.wait > 0
      )
        continue
      const d = dist2(u, enemy)
      if (d < closest && !world.basin?.fight.blocked(u,enemy,side)) {
        closest = d
        chosen = u
      }
    }
    if (chosen) {
      chosen.dir = facing(chosen, enemy)
      this.chops[side] = { slot: chosen.slot, dir: chosen.dir, time: 0 }
      this.nextChop[side] = 2.3
    }
  }

  private separate() {
    this.linkGrid()
    // Every contact in the basin must see the same positions. In-place
    // correction gave the army stored first a different path through crowds.
    const push = this.pushes
    push?.fill(0)
    for (let i = 0; i < this.all.length; i++) {
      const u = this.all[i]
      if (!u.hp || u.captive) continue
      // The basin pass applies displacements only after all pairs. Its
      // contact query can omit cells fully outside the 22-unit radius.
      const pad = push ? 22 : CELL
      const x0 = Math.max(0, Math.floor((u.x - pad) / CELL))
      const x1 = Math.min(COLS - 1, Math.floor((u.x + pad) / CELL))
      const y0 = Math.max(0, Math.floor((u.y - pad) / CELL))
      const y1 = Math.min(ROWS - 1, Math.floor((u.y + pad) / CELL))
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          for (let j = this.head[x + y * COLS]; j > i; j = this.link[j]) {
            const v = this.all[j]
            const dx = u.x - v.x,
              dy = u.y - v.y
            const d = dx * dx + dy * dy
            if (d >= 22 ** 2 || !d || TYPES[u.kind].air !== TYPES[v.kind].air) continue
            const f = 0.5 * (22 / Math.sqrt(d) - 1)
            if (push) {
              // Assigned builders have right of way through their own ranks.
              // Keep the same total clearance and never displace enemies faster.
              const yieldTo = u.side!==v.side||!!u.duty===!!v.duty ? 1 : u.duty?.3:1.7
              push[2 * i] += dx * f * yieldTo
              push[2 * i + 1] += dy * f * yieldTo
              push[2 * j] -= dx * f * (2-yieldTo)
              push[2 * j + 1] -= dy * f * (2-yieldTo)
            } else {
              u.x += dx * f
              u.y += dy * f
              v.x -= dx * f
              v.y -= dy * f
            }
          }
        }
      }
    }
    if (push) {
      for (let i = 0; i < this.all.length; i++) {
        const x = push[2 * i],
          y = push[2 * i + 1]
        if (!x && !y) continue
        const d = x * x + y * y
        const limit = d > 100 ? 10 / Math.sqrt(d) : 1
        this.all[i].x += x * limit
        this.all[i].y += y * limit
      }
    }
  }
}
