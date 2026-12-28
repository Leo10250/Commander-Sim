import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan, MILESTONES, TYPES } from '../src/game/content'
import { Formation } from '../src/game/formation'
import { BRACE, SIDES, STEP, dist2, guardRadius, neutral, sign, type Side } from '../src/game/model'
import { rotateWounded, rotationGoal } from '../src/game/rotation'
import { sendSquad } from '../src/game/squads'
import type { Brush } from '../src/view/art'
import { Effects } from '../src/view/effects'
import { Feedback } from '../src/view/feedback'
import { listenForOrderPreview, orderCue } from '../src/view/orderCue'
import { field } from './fixture'

// Isolate formation changes from travel. Sample every preparation and release
// beat, then clear the real pads by moving arrivals to a quiet drill field.
function staged(s: Side, target: number, seed = 351) {
  const game = new Battle(40, 1, { plans: [defaultPlan(), defaultPlan()], seed, growth: true })
  const b = game.basin!, h = game.heroes[s], t = b.teams[s], units = b.units(s)
  const m = t.muster!
  b.creatures = []
  function assemble() {
    for (const u of units) if (u.hp) {
      u.x = h.x + sign(s) * (70 + (u.slot % 16) * 26)
      u.y = 520 + Math.floor(u.slot / 16) * 26
    }
    game.army.refreshRoster(b)
  }
  for (game.tick = 6000; ; game.tick += 120) {
    assert(game.tick <= 31200)
    t.points = game.tick / 60
    if (t.points >= MILESTONES[t.era + 1]) t.era++
    if (b.muster!.settle(s)) assemble()
    if (m.entered === target) break
  }
  const lose = (n: number) => {
    const victims = units.filter((u) => u.hp).slice(0, n)
    assert.equal(victims.length, n)
    for (const u of victims) assert(b.fight.hurt(u, 10000, game.heroes[1 - s]))
  }
  return { game, b, h, t, m, units, assemble, lose }
}

test('the growth opening preserves both fixed 40 formations, orders, pace and reserve stock', () => {
  const opening = new Battle(40, 1, { plans: [defaultPlan(), defaultPlan()], seed: 351, growth: true })
  const fixed = field().game
  assert.deepEqual(opening.army.reserves, [20, 20])
  for (const order of ['follow', 'hold', 'charge'] as const) {
    for (const s of SIDES) for (const g of [fixed, opening]) g.input(s, { ...neutral(), order })
    for (let i = 0; i < 40; i++) {
      fixed.advance()
      opening.advance()
    }
    for (const s of SIDES) {
      assert.deepEqual(opening.army.troops[s].slice(0, 40), fixed.army.troops[s].slice(0, 40))
      assert.equal(opening.army.reserves[s], 20)
      assert.equal(opening.army.count(opening.heroes[s]), 40)
    }
  }
})

for (const s of SIDES) test('compaction follows a same-count swap and Charge uses the sparse live rows · ' + s, () => {
  const { game, b, h, units, lose } = staged(s, 45)
  const prior = units.slice(5, 45).map((u) => u.formation)
  for (let i = 0; i < 4; i++) {
    game.tick += 120
    b.muster!.settle(s)
  }
  lose(5)
  game.tick += 120
  assert.equal(b.muster!.settle(s), 5)
  assert.equal(b.cohort(s), 50)
  assert.equal(b.formationSize(s), 45)
  game.army.refreshRoster(b)
  const active = units.filter((u) => u.hp)
  assert.deepEqual(active.slice(0, 40).map((u) => u.formation), prior)
  const squared = (u: typeof units[number]) => u.formation.x ** 2 + u.formation.y ** 2
  assert.equal(new Set(units.map((u) => u.formation)).size, 300)
  assert(Math.max(...active.map(squared)) <= Math.min(...units.filter((u) => !u.hp).map(squared)))
  const line = new Formation(300, s, 40, true)
  const copy = units.map((u) => ({ ...u }))
  line.start(h, copy)
  line.refresh(h, copy, b.formationSize(s))
  line.update(h, copy)
  const r = guardRadius(45)
  assert.equal(line.radius, r)
  assert.equal(line.center.x, h.x - sign(s) * (r - 54) * 0.43)
  for (const follow of [false, true]) {
    const x = h.x + r + (follow ? 10 : 0)
    assert(line.canPursue({ x, y: h.y }, follow))
    assert(!line.canPursue({ x: x + 1, y: h.y }, follow))
  }
  game.army.command(h, 'charge', game.tick)
  lose(9)
  game.advance()
  game.advance()
  assert.deepEqual(units.filter((u) => u.hp).map((u) => u.row),
    Array.from({ length: 36 }, (_, i) => i % 10 - 4.5))
})

test('300 troops, training outage, control of slot 299 and handback keep the right width', () => {
  const { b, game, units, h, t, m, assemble, lose } = staged(0, 250)
  const training = b.land.add(0, -1, 'training', { x: 332, y: 523 }, true)
  b.sites[0].owner = 0
  b.land.add(0, -1, 'barracks', { x: 414, y: 510 }, true)
  b.land.add(0, 0, 'barracks', b.sites[0], true)
  // Real 40-base production and paid waves fund all fifty training positions.
  for (let step = 0; m.paid < 50; step++, game.tick += 2) {
    assert(game.tick < 72000)
    if (step) b.supply.tick(0)
    if (step % 60 === 0 && b.muster!.settle(0)) assemble()
  }
  assert.equal(b.cohort(0), 250)
  assert.equal(b.formationSize(0), 300)
  assert.equal(game.army.reserves[0], 20 + t.supply.produced - 50)
  assert.deepEqual(units.map((u) => u.row), units.map((_, i) => i % 27 - 13))
  b.land.disable(training, 40)
  b.muster!.settle(0)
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
  const main = units.find((u) => u.hp && !u.group)!
  for (const [u, center, radius] of [[detached, guard, 95], [main, h, guardRadius(100)]] as const) {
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
  for (const [entered, budget] of [[40, 1], [80, 1], [85, 2], [160, 2], [165, 3], [240, 3], [245, 4], [250, 4]]) {
    const { game, b, units, lose } = staged(1, entered)
    lose(entered - 40)
    assert.equal(b.cohort(1), entered)
    assert.equal(b.cohort(0), 40)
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
  const { game, b, t, h, units, lose } = staged(s, 120)
  lose(97)
  h.hp = 0
  game.advance()
  assert(h.slot >= 0)
  const held = units[h.slot]
  const before = held.kind
  const wagons = b.sites.filter((v) => v.name === 'wagon')
  assert.equal(wagons.length, 2)
  wagons[1].name = 'smithy'
  for (const [index, site] of wagons.entries()) {
    const i = b.sites.indexOf(site)
    const kind = index ? 'shield' : 'cavalry'
    b.expeditions.preview(s)
    assert.equal(t.candidates![i]?.ready, 6)
    assert.equal(b.teams[1 - s].candidates![i]?.ready, 2)
    Object.assign(site, { spent: true, owner: s, raisedAt: game.tick })
    const serials = units.map((u) => u.serial)
    b.expeditions.convert(i, s)
    const changed = units.filter((u) => u.hp && u.kind === kind)
    assert.equal(changed.length, 6)
    if (!index) assert.deepEqual(new Set(site.rescue!.riders), new Set(changed.map((u) => u.serial)))
    assert.deepEqual(units.map((u) => u.serial), serials)
    assert.equal(held.kind, before)
    assert.equal(game.army.count(h), 23)
    assert.equal(game.army.reserves[s], 20)
  }
})

function opponent(living: number) {
  const f = staged(1, 80, 120)
  f.lose(80 - living)
  f.t.available = false
  f.game.army.command(f.h, 'charge', f.game.tick)
  const decide = () => {
    const cmd = neutral()
    f.b.botOrder(cmd)
    return cmd
  }
  return { ...f, decide }
}

test('practice pays attention to the 49% send and 17% recall thresholds after growth', () => {
  assert.equal(opponent(39).decide().dispatch, undefined)
  const { b, h, t, game, lose, decide } = opponent(40)
  const dispatch = decide().dispatch
  assert(dispatch)
  sendSquad(b, h, dispatch, 0)
  assert.equal(t.squads[0]?.left, 6)
  lose(26)
  game.tick += 24
  assert.equal(decide().recallAll, undefined)
  lose(1)
  game.tick += 24
  const recall = decide()
  assert.equal(recall.order, 'follow')
  assert(recall.recallAll)
  assert.equal(game.army.reserves[1], 20)
})

test('practice waits for over 60% of the cohort to be present before opting into upgrades', () => {
  for (const n of [48, 49]) {
    const { b, t, decide } = opponent(n)
    b.land.add(1, -1, 'barracks', { x: 2784, y: 1170 }, true)
    b.supply.refresh(1)
    t.maintenance.available = true
    assert.equal(decide().works?.action, n === 49 ? 'upgradeOn' : undefined)
    assert(!t.maintenance.improve)
  }
})

test('practice retreats under recent losses relative to the entire cohort in the current encounter', () => {
  const { game, h, b, lose, decide } = opponent(80)
  Object.assign(h, { x: 1900, y: 500 })
  Object.assign(game.heroes[0], { x: 1790, y: 500 })
  decide()
  game.tick += 204
  lose(11)
  b.cohesion.update(1)
  decide()
  assert(!b.practice.withdrawing)
  game.tick += 24
  lose(1)
  b.cohesion.update(1)
  assert.equal(decide().order, 'follow')
  assert(b.practice.withdrawing)
})

test('orders and field rings use the correct seat when one army has grown and the other has shrunk', () => {
  const { game, b } = staged(1, 100)
  for (const u of b.units(0).slice(0, 31)) b.fight.hurt(u, 1000, game.heroes[1])
  for (const h of game.heroes) game.army.command(h, 'hold', game.tick)
  const f = { ...game.summary(), armies: game.army.troops }
  assert.deepEqual(f.count, [9, 100])
  const rings: number[] = []
  const g = new Proxy({} as Brush, {
    get: (_, method) => (...args: number[]) => {
      if (method === 'ellipse') rings.push(args[2])
      if (method === 'measureText') return { width: 60 }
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
