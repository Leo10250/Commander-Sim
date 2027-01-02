import assert from 'node:assert/strict'
import test from 'node:test'
import type { Battle } from '../src/game/battle'
import { ARMY_DURATION, ECONOMY, MILESTONES, TYPES } from '../src/game/content'
import { Formation } from '../src/game/formation'
import { HOME_RADIUS } from '../src/game/homeGuard'
import { adopt } from '../src/game/lineage'
import { economicPoint, worksOrder } from '../src/game/map'
import { BRACE, CAMPS, SIDES, STEP, dist2, guardRadius, homeSign, neutral, type Side } from '../src/game/model'
import { FIRST_PERIOD, PREPARE_TICKS } from '../src/game/muster'
import { rotateWounded, rotationGoal } from '../src/game/rotation'
import { sendSquad } from '../src/game/squads'
import type { Brush } from '../src/view/art'
import { Effects } from '../src/view/effects'
import { Feedback } from '../src/view/feedback'
import { listenForOrderPreview, orderCue } from '../src/view/orderCue'
import { field } from './fixture'

const growing = (seed?: number) => field(40, {}, undefined, seed, true)

// Move arrivals off the real pads, keeping the drill on the army's own bank.
function assemble(game: Battle, s: Side) {
  const h = game.heroes[s]
  for (const u of game.basin!.units(s)) if (u.hp) {
    u.x = h.x + homeSign(s) * (70 + (u.slot % 16) * 26)
    u.y = h.y + 180 + Math.floor(u.slot / 16) * 26
  }
  game.army.refreshRoster(game.basin!)
}

function staged(s: Side, target: number, { seed, via }: { seed?: number; via?: number } = {}) {
  const { game, b } = growing(seed)
  const h = game.heroes[s], t = b.teams[s], units = b.units(s)
  const m = t.muster!
  b.creatures = []
  // Start on a cohesion/recovery sample. Earn one point per second until
  // the requested era, optionally filling a lower cap with a partial wave.
  for (game.tick = 12; ; game.tick += PREPARE_TICKS) {
    assert(game.tick < ARMY_DURATION * 60)
    const goal = via && m.entered < via ? via : target
    const era = goal <= 80 ? 1 : goal <= 150 ? 2 : 3
    t.points = Math.min(Math.floor(game.tick / 60), MILESTONES[era])
    if (t.points >= MILESTONES[t.era + 1]) t.era++
    if (b.muster!.settle(s)) assemble(game, s)
    if (m.entered >= target) break
  }
  assert.equal(m.entered, target)
  assert.equal(game.army.count(h), target)
  const lose = (n: number) => {
    const victims = units.filter((u) => u.hp).slice(0, n)
    assert.equal(victims.length, n)
    for (const u of victims) assert(b.fight.hurt(u, 10000, game.heroes[1 - s]))
  }
  return { game, b, h, t, m, units, lose }
}

test('growth opens with 16 and matches both fixed formations, orders, pace and reserve stock at 40', () => {
  const { game: opening, b } = growing()
  const fixed = field().game
  assert.deepEqual(opening.army.reserves, [20, 20])
  assert.deepEqual(opening.summary().count, [16, 16])
  assert.deepEqual(fixed.summary().count, [40, 40])
  for (let elapsed = 0; elapsed <= 8 * FIRST_PERIOD; elapsed += PREPARE_TICKS) {
    opening.tick = elapsed + 1
    for (const s of SIDES) if (b.muster!.settle(s)) assemble(opening, s)
  }
  assert.deepEqual(opening.summary().count, [40, 40])
  // Start both drills from identical positions with no attack cooldown.
  // Let each army staff its own sentries and compute its own formation.
  fixed.tick = opening.tick
  for (const g of [fixed, opening]) for (const s of SIDES) {
    for (const u of g.army.troops[s]) if (u.hp) {
      u.wait = 0
      u.guard = false
    }
    assemble(g, s)
    g.army.command(g.heroes[s], 'charge', g.tick)
  }
  // Arrival resets these optional career counters. A fresh unit may omit them.
  const company = (g: Battle, s: Side) => g.army.troops[s].slice(0, 40)
    .map(u => ({ victories: undefined, escorts: undefined, ...u }))
  for (const order of ['follow', 'hold', 'charge'] as const) {
    for (const s of SIDES) for (const g of [fixed, opening]) g.input(s, { ...neutral(), order })
    for (let i = 0; i < 40; i++) {
      fixed.advance()
      opening.advance()
    }
    for (const s of SIDES) {
      assert.equal(fixed.heroes[s].order, order)
      assert.equal(opening.heroes[s].order, order)
      assert.deepEqual(company(opening, s), company(fixed, s))
      assert.equal(opening.army.reserves[s], 20)
      assert.equal(opening.army.count(opening.heroes[s]), 40)
    }
  }
})

for (const s of SIDES) test('compaction follows a same-count swap and Charge uses the sparse live rows · ' + s, () => {
  const { game, b, h, units, lose } = staged(s, 46)
  const prior = units.slice(3, 46).map((u) => ({ ...u.formation }))
  for (let elapsed = PREPARE_TICKS; elapsed < FIRST_PERIOD; elapsed += PREPARE_TICKS) {
    game.tick += PREPARE_TICKS
    assert.equal(b.muster!.settle(s), 0)
  }
  lose(3)
  game.tick += PREPARE_TICKS
  assert.equal(b.muster!.settle(s), 3)
  assert.equal(b.cohort(s), 49)
  assert.equal(b.formationSize(s), 46)
  game.army.refreshRoster(b)
  const active = units.filter((u) => u.hp)
  assert.deepEqual(active.slice(0, 43).map((u) => u.formation), prior)
  const squared = (u: typeof units[number]) => u.formation.x ** 2 + u.formation.y ** 2
  assert.equal(new Set(units.map((u) => u.formation)).size, 300)
  assert(Math.max(...active.map(squared)) <= Math.min(...units.filter((u) => !u.hp).map(squared)))
  const line = new Formation(300, s, 40, true)
  const copy = units.map((u) => ({ ...u }))
  line.start(h, copy)
  line.refresh(h, copy, b.formationSize(s))
  line.update(h, copy)
  const r = guardRadius(46)
  assert.equal(line.radius, r)
  assert.equal(line.center.x, h.x - homeSign(s) * (r - 54) * 0.43)
  for (const follow of [false, true]) {
    const x = h.x + r + (follow ? 10 : 0)
    assert(line.canPursue({ x, y: h.y }, follow))
    assert(!line.canPursue({ x: x + 1, y: h.y }, follow))
  }
  game.army.command(h, 'charge', game.tick)
  lose(10)
  game.advance()
  game.advance()
  assert.deepEqual(units.filter((u) => u.hp).map((u) => u.row),
    Array.from({ length: 36 }, (_, i) => i % 10 - 4.5))
})

test('300 troops, training outage, control of slot 299 and handback keep the right width', () => {
  const { b, game, units, h, t, m, lose } = staged(0, 85)
  const pad = economicPoint(CAMPS[0], ECONOMY.indexOf('training'), true, 0)
  const training = b.land.add(0, -1, 'training', pad, true)
  // Start producing while first arrivals are still en route. The last
  // free wave arrives just 30 seconds before a competitive battle ends.
  t.era = 3
  t.points = MILESTONES[3]
  while (m.entered < 250 || m.paid < 50) {
    game.tick += 2
    assert(game.tick < ARMY_DURATION * 60)
    b.supply.tick(0)
    if ((game.tick - m.opened) % PREPARE_TICKS === 0 && b.muster!.settle(0)) assemble(game, 0)
  }
  assert.equal(m.at - m.opened, 1170 * 60)
  assert.equal(m.sent, 3)
  assert.equal(t.supply.active, 1)
  assert.equal(m.paid, 50)
  assert.equal(b.cohort(0), 250)
  assert.equal(b.formationSize(0), 300)
  assert.equal(game.army.reserves[0], 20 + t.supply.produced - 50)
  assert.deepEqual(units.map((u) => u.row), units.map((_, i) => i % 27 - 13))
  b.land.disable(training, 40)
  game.tick += 2
  b.supply.refresh(0)
  b.muster!.settle(0)
  assert.equal(t.supply.active, 0)
  assert.equal(t.cap, 250)
  assert.equal(game.army.count(h), 300)
  lose(241)
  const last = units[299]
  Object.assign(h, { x: last.x, y: last.y, hp: 0 })
  game.advance()
  assert.equal(h.slot, 299)
  assert.equal(last.hp, 0)
  assert.equal(b.formationSize(0), 59)
  assert.equal(game.army.count(h), 59)
  const rows = units.slice(241).map((u) => u.row)
  assert.deepEqual(rows, Array.from({ length: 59 }, (_, i) => i % 12 - 5.5))
  h.back = STEP
  game.advance()
  assert.equal(h.slot, -1)
  assert(last.hp > 0)
  assert.equal(game.army.count(h), 59)
  assert.deepEqual(units.slice(241).map((u) => u.row), rows)
  lose(58)
  game.army.refreshRoster(b)
  assert.equal(last.row, 0)
  lose(1)
  game.army.refreshRoster(b)
  assert.equal(b.formationSize(0), 0)
  assert(units.every((u) => Number.isFinite(u.row)))
})

for (const order of ['hold', 'follow'] as const) test('a shrinking ' + order + ' interrupts major care and retracts the wounded route', () => {
  const { b, game, h, units, lose } = staged(0, 100)
  Object.assign(h, { x: 660, y: 333 })
  game.army.command(h, order, game.tick)
  const tank = units[99], hurt = units[98]
  b.train(tank, 'tank')
  Object.assign(tank, { x: h.x + 170, y: h.y, hp: TYPES.tank.hp / 2 })
  Object.assign(hurt, { x: h.x + 110, y: h.y, hp: 9 })
  const clinic = b.land.add(0, -1, 'training', { x: tank.x + 65, y: h.y }, true)
  game.army.refreshRoster(b)
  rotateWounded(b, hurt, h)
  assert(Math.abs(Math.sqrt(dist2(h, hurt.rotation!)) - (guardRadius(100) - 12)) < 1e-8)
  b.recovery.update()
  assert(tank.recovering && clinic.beds?.major)
  game.tick += 12
  b.recovery.update()
  assert(tank.hp > TYPES.tank.hp / 2)
  const hp = tank.hp
  lose(60)
  assert.equal(b.formationSize(0), 40)
  assert.equal(rotationGoal(b, hurt, false, false), undefined)
  assert(!b.recovery.waiting(tank))
  assert(!clinic.beds?.major)
  game.tick += 12
  b.recovery.update()
  assert.equal(tank.hp, hp)
})

test('a separate squad keeps its own guard ring when the main Hold expands', () => {
  const { game, b, h, units, t } = staged(0, 100)
  game.army.command(h, 'hold', game.tick)
  sendSquad(b, h, { x: h.x, y: h.y - 330, slot: 1, share: 15, op: 'create' }, 0)
  const guard = t.squads[0]!
  assert.equal(guard.mission, 'guard')
  const detached = units.find((u) => u.group === 1)!
  const main = units.find((u) => u.hp && !u.group && !u.guard)!
  const sentry = units.find((u) => u.hp && u.guard)!
  for (const [u, center, radius] of [
    [detached, guard, 95], [main, h, guardRadius(100)], [sentry, CAMPS[0], HOME_RADIUS],
  ] as const) {
    Object.assign(u, { x: center.x + radius, y: center.y })
    const start = u.hp
    game.army.hitTroop(game, u, 10)
    assert.equal(u.hp, start - BRACE * 10)
    u.x++
    game.army.hitTroop(game, u, 10)
    assert.equal(u.hp, start - BRACE * 10 - 10)
  }
})

test('the outer Hold line intercepts a target within the expanded ring and stops pursuing on contraction', () => {
  const { game, h, units, lose } = staged(0, 100)
  Object.assign(h, { x: 640, y: 330 })
  Object.assign(game.heroes[1], { x: h.x + 170, y: h.y })
  const guard = units[99]
  Object.assign(guard, { x: h.x + 110, y: h.y, wait: 4 })
  game.army.command(h, 'hold', game.tick)
  game.advance()
  game.advance()
  assert(guard.vx > 0)
  lose(60)
  game.advance()
  game.advance()
  assert(guard.vx < 0)
})

test('retraining each half second follows cumulative entries through losses, separately by side', () => {
  // Filling 80 or 150 first lets real three-person waves reach the
  // neighboring training thresholds without editing the roster counter.
  for (const [entered, budget, via] of [
    [40, 1], [80, 1], [82, 2], [85, 2], [160, 2], [161, 3, 80],
    [165, 3, 150], [240, 3, 150], [241, 4], [245, 4, 80], [250, 4],
  ]) {
    const { game, b, units, lose } = staged(1, entered, { via })
    lose(entered - 40)
    assert.equal(b.cohort(1), entered)
    assert.equal(b.cohort(0), 16)
    assert.equal(b.formationSize(1), 40)
    const trained = () => units.filter((u) => u.trained).length
    b.before()
    assert.equal(trained(), budget)
    game.tick += 28
    b.before()
    assert.equal(trained(), budget)
    game.tick += 2
    b.before()
    assert.equal(trained(), 2 * budget)
    assert(units.every((u) => !u.trained || u.hp))
    assert.equal(game.army.count(game.heroes[1]), 40)
    assert.equal(game.army.reserves[1], 20)
  }
})

test('local Charge shock and the rolling casualty warning scale with entries after a cap change', () => {
  const { game, b, t, h, units, lose } = staged(0, 100)
  game.army.command(h, 'charge', game.tick - 120)
  for (const u of units.slice(0, 21)) Object.assign(u, { x: 980, y: 665 })
  assert.equal(t.cap, 150)
  lose(11)
  b.cohesion.update(0)
  assert(!b.cohesion.shock(units[20]))
  lose(1)
  b.cohesion.update(0)
  assert(b.cohesion.shock(units[20]))
  lose(7)
  b.cohesion.update(0)
  assert.equal(t.signals.warned, -1)
  lose(1)
  b.cohesion.update(0)
  assert.equal(t.signals.warned, game.tick)
  assert.equal(t.signals.losses, 20)
  assert.equal(b.formationSize(0), 80)
  assert.equal(b.cohort(0), 100)
})

for (const s of SIDES) test('wagon and workshop previews and actual refits stay capped at six · ' + s, () => {
  // At 121 first arrivals, five percent rounded up would be seven.
  const { game, b, t, h, units, lose } = staged(s, 121, { seed: 12 }) // One wagon and one smithy on this map.
  lose(98)
  h.hp = 0
  game.advance()
  assert(h.slot >= 0)
  const held = units[h.slot]
  const before = held.kind
  const wagon = b.sites.find(v => v.name === 'wagon')
  const smithy = b.sites.find(v => v.name === 'smithy')
  assert(wagon && smithy)
  for (const [index, site] of [wagon, smithy].entries()) {
    const i = b.sites.indexOf(site)
    const kind = index ? 'shield' : 'cavalry'
    for (const side of SIDES) b.expeditions.preview(side)
    assert.equal(t.candidates![i]?.ready, 6)
    assert.equal(b.teams[1 - s].candidates![i]?.ready, 1)
    Object.assign(site, { spent: true, owner: s, raisedAt: game.tick })
    const serials = units.map((u) => u.serial)
    b.expeditions.convert(i, s)
    const changed = units.filter((u) => u.hp && u.kind === kind)
    assert.equal(changed.length, 6)
    if (!index) assert.deepEqual(new Set(site.rescue!.riders), new Set(changed.map((u) => u.serial)))
    else assert.equal(t.siteYields?.[i]?.refit?.count, 6)
    assert.deepEqual(units.map((u) => u.serial), serials)
    assert.equal(held.kind, before)
    assert.equal(game.army.count(h), 23)
    assert.equal(game.army.reserves[s], 20)
  }
})

function opponent(living: number) {
  const f = staged(1, 80, { seed: 120 })
  f.lose(80 - living)
  f.t.available = false
  assert(adopt(f.t, 'industry', f.game.tick))
  f.game.army.refreshRoster(f.b)
  const decide = () => {
    const cmd = neutral()
    f.b.botOrder(cmd)
    return cmd
  }
  return { ...f, decide }
}

test('practice pays attention to the 49% send and 17% recall thresholds after growth', () => {
  // The separate recon order takes priority over the field detachment.
  function afterRecon(living: number) {
    const f = opponent(living)
    const keep = f.b.sites.find(v => v.name === 'keep')!
    Object.assign(f.h, { x: keep.x, y: keep.y })
    f.b.survey[1].refresh(f.b, 1)
    const scout = f.decide().dispatch
    assert(scout && scout !== true && scout.scout && scout.slot === 2)
    sendSquad(f.b, f.h, scout, 0)
    assert.equal(f.t.squads[1]?.left, 3)
    f.game.tick += 24
    return f
  }
  assert.equal(afterRecon(39).decide().dispatch, undefined)
  const { b, h, t, game, lose, decide } = afterRecon(40)
  const dispatch = decide().dispatch
  assert(dispatch && dispatch !== true && dispatch.slot === 1 && dispatch.share === 15)
  sendSquad(b, h, dispatch, 0)
  // Ten sentries and three scouts leave 27 eligible, so 15% sends four.
  assert.equal(t.squads[0]?.left, 4)
  assert.equal(b.units(1).filter(u => u.guard).length, 10)
  lose(26)
  game.tick += 24
  assert.equal(decide().recallAll, undefined)
  lose(1)
  game.tick += 24
  assert(b.units(1).some(u => u.hp && u.group === 1))
  const recall = decide()
  assert.equal(recall.order, 'follow')
  assert(recall.recallAll)
  assert.equal(game.army.reserves[1], 20)
})

test('practice keeps automatic upgrades and honors opt-out at and above 60% strength', () => {
  for (const n of [48, 49]) {
    const { b, t, decide, game } = opponent(n)
    const fort = b.buildings.find(p => p.owner === 1 && p.kind === 'bastion')!
    b.land.add(1, -1, 'training', economicPoint(CAMPS[1], ECONOMY.indexOf('training'), true, 1), true)
    b.supply.refresh(1)
    assert.equal(t.supply.active, 1)
    b.land.workforce(1)
    assert(t.maintenance.available && t.maintenance.improve)
    b.land.update()
    assert.equal(fort.upgrade, 'fort')
    assert.equal(b.units(1)[fort.worker].duty, fort)
    b.land.request(1, worksOrder(b, -1, 'upgradeOff'))
    assert(!t.maintenance.improve)
    // The Iron Court spends its next order on a tower.
    const work = decide().works
    assert(work && work.action === 'tower')
    b.land.request(1, work)
    assert(b.buildings.some(p => p.owner === 1 && p.kind === 'tower' && p.worker >= 0))
    assert(!t.maintenance.improve)
    assert.equal(game.army.count(game.heroes[1]), n)
  }
})

test('practice retreats under recent losses relative to the entire cohort in the current encounter', () => {
  const { game, h, b, lose, decide } = opponent(80)
  // A sighted enemy capital puts the late-game AI on the offensive.
  Object.assign(h, CAMPS[0])
  b.survey[1].refresh(b, 1)
  Object.assign(h, { x: 1900, y: 500 })
  Object.assign(game.heroes[0], { x: 1790, y: 500 })
  b.survey[1].refresh(b, 1)
  game.army.command(h, 'charge', game.tick)
  assert.equal(decide().order, undefined)
  assert.equal(b.practice.state, 'siege')
  game.tick += 204
  lose(11)
  b.cohesion.update(1)
  assert.equal(decide().order, undefined)
  assert(!b.practice.withdrawing)
  game.tick += 24
  lose(1)
  b.cohesion.update(1)
  assert.equal(decide().order, 'follow')
  assert(b.practice.withdrawing)
})

test('orders and field rings use the correct seat when one army has grown and the other has shrunk', () => {
  const { game, b } = staged(1, 100)
  for (const u of b.units(0).slice(0, 7)) b.fight.hurt(u, 1000, game.heroes[1])
  for (const h of game.heroes) game.army.command(h, 'hold', game.tick)
  const f = { ...game.summary(), armies: game.army.troops }
  assert.deepEqual(f.count, [9, 100])
  const rings: number[] = []
  const g = new Proxy({} as Brush, {
    get: (_, method) => (...args: number[]) => {
      if (method === 'ellipse') rings.push(args[2])
      if (method === 'measureText') return { width: 60 }
      if (method === 'createRadialGradient') return { addColorStop() {} }
    },
  })
  for (const s of SIDES) {
    rings.length = 0
    const fx = new Effects(g, new Feedback())
    fx.draw(1, f, s, f.heroes, 1, 0, 0, 1, 1280, 800, true, String, [undefined, undefined], false)
    for (const n of f.count) assert(rings.includes(guardRadius(n)))
    assert(!rings.includes(guardRadius(40)))
    for (const order of ['hold', 'follow']) {
      rings.length = 0
      const key = { dataset: { order }, addEventListener: (name: string, enter: () => void) => {
        if (name === 'focus') enter()
      } }
      listenForOrderPreview({ querySelectorAll: () => [key] } as unknown as HTMLElement)
      orderCue(g, f, s, f.heroes[s], 1, true)
      assert.deepEqual(rings, [guardRadius(f.count[s])])
    }
    listenForOrderPreview({ querySelectorAll: () => [] } as unknown as HTMLElement)
  }
})
