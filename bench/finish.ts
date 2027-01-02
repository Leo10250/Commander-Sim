// Optional instrumentation and matched policies for W. No state grants.
// PACE_FINISH=1 PACE_LOG=... node --import tsx bench/pace.ts 100 127 forts equal
import assert from 'node:assert/strict'
import type { Battle } from '../src/game/battle'
import { TYPES, type Structure, type WorksOrder } from '../src/game/content'
import { aroundAllies, choices, opposite, waypoint, worksOrder } from '../src/game/map'
import {
  Button,
  CAMPS,
  SIDES,
  SIEGE_RADIUS,
  dist2,
  facing,
  foe,
  type Input,
  type Side,
  type Vec,
} from '../src/game/model'
import { contact, solid } from '../src/game/rampart'

export type FinishPlan = 'turtle' | 'open' | 'siege' | 'occupation' | 'patrol'
const time = (n: number) => +(n / 60).toFixed(2)

export function observeFinish(g: Battle) {
  const b = g.basin!
  const scored = SIDES.map(() => ({
    wallUp: 0,
    opened: 0,
    breach: 0,
    breaches: 0,
    inside: 0,
    firstExposure: 0,
    firstCamp: 0,
    firstAttack: 0,
    lastAttack: 0,
    lastCamp: 0,
    wallDamage: 0,
    siegeDamage: 0,
    behind: false,
    comeback: false,
    camp: new Set<number>(),
    assaults: new Set<number>(),
    close: new Set<number>(),
    action: new Set<number>(),
    exposed: new Set<number>(),
  }))
  const now = () => Math.max(0, Math.floor((g.tick - 1) / 60))
  const besieged = (s: Side) => {
    const r = scored[s]
    r.firstAttack ||= g.tick
    r.lastAttack = g.tick
    r.assaults.add(now())
    return r
  }
  const hit = b.land.hit.bind(b.land)
  b.land.hit = (p, power, attacker, from) => {
    const hp = p.hp
    const standing = solid(p)
    hit(p, power, attacker, from)
    if (p.site >= 0 || hp <= p.hp) return
    const r = scored[p.owner]
    if (standing && !p.hp && p.span !== undefined) {
      r.breach ||= g.tick
      r.breaches++
    }
    if (attacker !== foe(p.owner)) return
    besieged(p.owner)
    if (p.span !== undefined) r.wallDamage += hp - p.hp
    if (
      from &&
      'kind' in from &&
      (from.kind === 'ram' || from.kind === 'demolisher' || from.kind === 'behemoth')
    )
      r.siegeDamage += hp - p.hp
  }
  const camp = g.campHit.bind(g)
  g.campHit = (s, power, from) => {
    const hp = g.camps[s]
    camp(s, power, from)
    if (g.camps[s] >= hp) return
    const r = besieged(s)
    r.firstCamp ||= g.tick
    r.lastCamp = g.tick
    r.camp.add(now())
  }
  function update() {
    if (g.tick % 30 && g.outcome === null) return
    for (const s of SIDES) {
      const r = scored[s],
        h = g.heroes[s],
        e = foe(s),
        enemy = g.heroes[e],
        home = CAMPS[s]
      const near = enemy.hp && dist2(enemy, home) < 432 ** 2
      const inside =
        (enemy.slot >= 0 && enemy.hp && dist2(enemy, home) < SIEGE_RADIUS ** 2) ||
        b.units(e).some((u) => u.hp && !TYPES[u.kind].air && dist2(u, home) < SIEGE_RADIUS ** 2)
      if (inside) r.inside ||= g.tick
      if (inside || near || g.army.closest(e, home, 432, true)) r.close.add(now())
      if (g.exposed[s]) {
        r.firstExposure ||= g.tick
        r.exposed.add(now())
      }
      if (h.hp) r.action.add(now())
      if (g.camps[s] < g.camps[e]) r.behind = true
      else if (r.behind && g.camps[s] > g.camps[e]) r.comeback = true
      if (!r.wallUp && b.buildings.some((p) => p.owner === s && p.site < 0 && p.span === 0 && solid(p)))
        r.wallUp = g.tick
      if (
        r.wallUp &&
        !r.opened &&
        b.buildings.some((p) => p.owner === s && p.site < 0 && p.span !== undefined && !p.hp)
      )
        r.opened = g.tick
    }
  }
  return {
    update,
    result(s: Side) {
      const r = scored[s],
        e = foe(s)
      const final = (set: Set<number>, sec = 120) => [...set].filter((n) => n > now() - sec).length
      const walls = b.buildings.filter(
        (p) => p.owner === s && p.site < 0 && p.span !== undefined && !p.vacant,
      )
      const sealed = walls.length > 1 && walls.every(solid)
      const standing = b.sites.filter((p) => p.owner === s).length
      const gone = !g.camps[s]
      if (gone) assert.equal(g.outcome, e)
      if (g.outcome === s && g.tick < 72000) assert.equal(g.camps[e], 0)
      return {
        flags: standing,
        hp: g.camps[s],
        exposed: r.exposed.size,
        raised: time(r.wallUp),
        broken: time(r.breach || r.opened),
        breaches: r.breaches,
        sealed,
        unbroken: sealed && !r.breach && !r.opened && !r.firstCamp && !r.inside,
        firstEnemyInside: time(r.inside),
        firstExposure: time(r.firstExposure),
        firstAttack: time(r.firstAttack),
        lastAttack: time(r.lastAttack),
        firstCamp: time(r.firstCamp),
        lastCamp: time(r.lastCamp),
        siege: Math.round(r.siegeDamage),
        wall: Math.round(r.wallDamage),
        pressure: final(r.assaults),
        last30: final(r.assaults, 30),
        camp: final(r.camp),
        close: final(r.close),
        vulnerable: final(r.exposed),
        canAct: final(r.action),
        behind: r.behind,
        comeback: r.comeback,
        ground: b.teams[s].ground,
        winningWithNoFlags: g.outcome === s && standing === 0,
      }
    },
  }
}

// These commanders use normal input and the public outpost and works
// lists. They neither place a starting wall nor replenish siege equipment.
export function finishPlan(g: Battle) {
  const b = g.basin!
  return (s: Side, plan: FinishPlan, cmd: Input) => {
    const h = g.heroes[s],
      e = foe(s),
      team = b.teams[s],
      t = g.tick / 60
    if (!h.hp) return
    const guard = plan === 'turtle' || plan === 'open'
    if (!cmd.project && g.tick % 120 === 0) {
      const available = choices(b, s, false)
      const jobs: [WorksOrder['action'], number][] = guard
        ? [
            ['gate', -1],
            ['barracks', -1],
            ['tower', -1],
            ['barracks', s],
            ['range', s],
          ]
        : [
            ['barracks', -1],
            ['range', -1],
            ['training', -1],
            ['barracks', s],
            ['smith', s],
          ]
      for (const [action, site] of jobs) {
        // Skip only the initial gate request. No compensating third job,
        // no earlier barracks, identical stance and counterattack trigger.
        if (plan === 'open' && (action === 'gate' || t === 0)) continue
        if (!available.some((p) => p.action === action && p.target === site && !p.blocked)) continue
        cmd.works = worksOrder(b, site, action)
        break
      }
      if (!cmd.works && !team.maintenance.improve && t > 0) cmd.works = worksOrder(b, -1, 'upgradeOn')
    }
    const home = CAMPS[s],
      camp = CAMPS[e],
      village = b.sites[s]
    const underAttack = g.army.closest(e, home, 480, true)
    const approach = g.army.closest(e, h, 220)
    // Visit the village, then either wait behind the completed circuit or
    // attack in formation. Even the turtle counterattacks after six minutes.
    const patient = plan === 'occupation' || plan === 'patrol'
    const ready = guard ? t >= 360 : patient ? t >= 315 : t >= 135
    const offensive = ready && (!underAttack || dist2(h, home) > 890 ** 2)
    const hold = guard && !offensive && (t > 47 || underAttack)
    let target: Vec = offensive ? camp : hold ? { x: opposite(448, s), y: home.y } : village
    if (hold && underAttack && dist2(underAttack, home) < 280 ** 2) target = underAttack
    if (!guard && !offensive && t > 49 && t < 97) target = b.sites[s + 4]
    // An alternative to a direct siege. Take the unguarded enemy village
    // and hold it before marching to the camp. No siege bonus at the Keep.
    const station = plan === 'occupation' ? b.sites[e] : b.sites[s + 4]
    if (patient && t >= 97 && !ready) target = station
    let wall: Structure | undefined
    if (offensive) {
      let nearest = 178 ** 2
      for (const p of b.buildings) {
        if (p.owner !== e || !solid(p) || p.vacant) continue
        const at = contact(p, h),
          d = dist2(at, h)
        if (d > nearest) continue
        nearest = d
        wall = p
        target = at
      }
    }
    const goal = aroundAllies(h, waypoint(h, target, b.freeze), b, s)
    const range = target === camp ? 54 : wall ? 34 : 26
    if (dist2(h, target) > range ** 2) {
      const angle = facing(h, goal),
        speed = hold ? 0.68 : 0.4
      cmd.dx = Math.cos(angle) * speed
      cmd.dy = Math.sin(angle) * speed
    }
    const raid = offensive && (team.era === 3 || !!wall || !!approach || dist2(h, camp) < 550 ** 2)
    const occupy = patient && !ready && t >= 97 && dist2(h, station) < 48 ** 2
    const order = raid ? 'charge' : occupy || (hold && dist2(h, home) < 290 ** 2) ? 'hold' : 'follow'
    if (h.order !== order) cmd.order = order
    cmd.auto = true
    cmd.aim = facing(h, target)
    if (wall && dist2(h, target) < 88 ** 2 && !h.back) cmd.held = Button.attack
    else if (target === camp && g.exposed[e] && dist2(h, camp) < 110 ** 2) cmd.held = Button.attack
    else if (approach) {
      cmd.aim = facing(h, approach)
      if (!h.horn && team.horn === 100) cmd.press = Button.horn
      else if (!h.bash && dist2(h, approach) < 70 ** 2) cmd.press = Button.bash
    }
  }
}
