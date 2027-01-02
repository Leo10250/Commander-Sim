import test from 'node:test'
import assert from 'node:assert/strict'
import { field } from './fixture'
import { SIDES, CAMPS, dist2, foe, homeSign, neutral, type Side } from '../src/game/model'
import {
  buildTime,
  online,
  expectPlot,
  wallOffsets,
  worksOrder,
  structureHealth,
  economicPoint,
  cancelProjectOrder,
  projectOrder,
} from '../src/game/map'
import { ECONOMY, MILESTONES, type Structure, type WorksOrder } from '../src/game/content'
import { cleanInput, packSeats, unpack } from '../src/game/wire'
import { layout, solid } from '../src/game/rampart'
import { recoveryCrew } from '../src/game/discoveries'
import { validBasin } from '../src/game/validate'

function play(s: Side = 0) {
  const f = field(40, {}, 'merchant'),
    { game, b, tick, input } = f
  b.creatures = []
  game.army.reserves = [0, 0]
  for (const side of SIDES) {
    assert(b.teams[side].maintenance.improve)
    b.land.request(side, worksOrder(b, -1, 'upgradeOff'))
  }
  const seat = b.teams[s],
    m = seat.maintenance,
    troops = b.units(s)
  const post = (kind: Structure['kind']) => b.buildings.find((p) => p.owner === s && p.kind === kind)!
  const yard = post('yard'),
    fort = post('bastion')
  const hit = (p: Structure, amount = 1e5) => b.land.hit(p, amount, foe(s))
  const slot = (p: Structure) => b.buildings.indexOf(p)
  const queue = (p: Structure) => m.queue[slot(p)]
  const order = (action: WorksOrder['action'], p?: Structure) =>
    input({ works: worksOrder(b, p?.site ?? -1, action, p ? slot(p) : -1) }, s)
  const def = (i: number, kind: 'barracks' | 'training' | 'tower') => {
    const site = b.sites[i]
    site.owner = s
    return b.land.add(s, i, kind, economicPoint(site, ECONOMY.indexOf(kind), false, s), true)
  }
  const hands = () => troops.filter((u) => u.duty)
  const stepUntil = (ready: () => boolean, sec: number) => {
    const limit = game.tick + 60 * sec
    while (!ready() && game.tick < limit) tick(2)
    assert(ready(), 'timed out at ' + game.tick + ' · ' + ready.toString())
  }
  const advance = (era: 1 | 2 | 3) => {
    seat.era = era
    seat.points = MILESTONES[era]
  }
  return { ...f, seat, m, troops, fort, yard, hit, slot, queue, order, def, hands, stepUntil, advance }
}

for (const side of SIDES) {
  test('zero-input restoration, waiting producers then opt-in improvements · ' + side, () => {
    const { b, seat, m, game, tick, hit, yard, fort, troops, queue, def, hands, stepUntil, order, advance } =
      play(side)
    assert(m.auto && !m.improve)
    advance(2)
    const barracks = def(side, 'barracks'),
      training = def(side, 'training'),
      tower = def(4 + side, 'tower')
    const damaged = [yard, barracks, training, tower]
    const initial = (game.camps[side] = 2200)
    hit(yard)
    tick(2)
    assert(b.arms.sheltered(side, barracks))
    assert.equal(seat.supply.active, 1)
    hit(barracks)
    hit(training)
    hit(tower, 120)
    tick(6)
    assert(!b.arms.sheltered(side, barracks))
    assert.equal(seat.supply.active, 0)
    assert.deepEqual(damaged.map(queue), ['auto', 'auto', 'auto', 'auto'])
    assert(!queue(fort))
    const frames = packSeats(game).map(unpack)
    for (const [i, f] of frames.entries()) {
      assert(validBasin(f.basin!, 40))
      const other = f.basin!.teams[side].maintenance
      assert.equal(other.auto, i === side)
      assert.equal(Object.keys(other.queue).length, i === side ? damaged.length : 0)
    }
    const seen: Structure[] = []
    for (let i = 0; i < 1200; i++) {
      tick(6)
      assert(hands().length <= 1)
      const p = damaged.find((q) => q.worker >= 0)
      if (p && !seen.includes(p)) {
        seen.push(p)
        assert(game.tick >= 60 * (p === tower ? 12 : 20))
        assert.equal(p.hp, p === tower ? p.max - 120 : 0)
        assert.equal(troops[p.worker].duty, p)
        if (p === training) {
          assert(b.arms.sheltered(side, barracks))
          assert.equal(seat.supply.active, 0)
        }
      }
      if (damaged.every((q) => q.hp === q.max)) break
    }
    assert.deepEqual(
      seen.map((q) => q.kind),
      ['tower', 'yard', 'barracks', 'training'],
    )
    assert(damaged.every((p) => online(p) && p.hp === p.max))
    assert(!b.exposed(side))
    assert(b.arms.sheltered(side, barracks))
    assert.equal(seat.supply.active, 1)
    assert.equal(game.camps[side], initial)
    assert.equal(fort.kind, 'bastion')
    assert(!m.improve)
    assert.deepEqual(m.queue, {})
    assert(![...b.awards[side]].some((k) => k.startsWith('build')))
    assert.equal(seat.primary, null)
    order('upgradeOn')
    stepUntil(() => fort.kind === 'castle', 42)
    assert.equal(fort.hp, structureHealth('castle'))
    // Towns can raise their own perimeter while the home fort is upgrading.
    const wings = b.buildings.filter((p) => p.owner === side && p.site === fort.site && p.kind === 'wall')
    assert.equal(wings.length, 2)
    assert(wings.every((p) => online(p) && p.x === fort.x && p.span === undefined))
    assert.deepEqual(wings.map((p) => p.y - fort.y), wallOffsets)
    assert.equal(seat.primary, null)
    assert(!seat.pending)
    assert.equal(game.camps[side], initial)
  })
}

test('turning off keeps the current crew but cancels future automatic repairs', () => {
  const { b, tick, order, m, yard, fort, def, hit, queue, stepUntil, hands } = play()
  const tower = def(0, 'tower')
  hit(fort, 50)
  hit(yard)
  hit(tower)
  stepUntil(() => tower.worker >= 0, 18)
  const crew = tower.worker
  assert.equal(hands().length, 1)
  order('repairOff')
  tick(12)
  assert(!m.auto)
  assert.equal(queue(yard), undefined)
  assert.equal(queue(fort), undefined)
  assert.equal(queue(tower), 'auto')
  // The assigned crew must finish the march and the repair with auto off.
  stepUntil(() => !!tower.work, 18)
  assert.equal(tower.worker, crew)
  assert.equal(tower.hp, 0)
  stepUntil(() => online(tower), buildTime('tower'))
  tick(60 * 4)
  assert.equal(hands().length, 0)
  assert.equal(yard.hp, 0)
  assert.equal(fort.hp, fort.max - 50)
  order('repairOn')
  stepUntil(() => yard.worker >= 0, 2)
  order('repairOff')
  tick(4)
  b.land.disable(yard, 8)
  tick(60 * 24)
  assert.equal(yard.hp, 0)
  assert.equal(hands().length, 0)
  assert.deepEqual(m.queue, {})
  order('sweep')
  stepUntil(() => online(yard) && fort.hp === fort.max, 32)
})

test('pause and skip persist across policy changes, explicit orders can override', () => {
  const { tick, order, fort, hit, yard, m, hands, queue, stepUntil } = play()
  order('pauseWork')
  hit(yard)
  hit(fort, 95)
  tick(60 * 21)
  assert(m.paused)
  assert.equal(hands().length, 0)
  assert.equal(Object.keys(m.queue).length, 2)
  order('skipWork', yard)
  tick(12)
  assert.equal(queue(yard), 'skip')
  order('resumeWork')
  stepUntil(() => fort.hp === fort.max, 20)
  order('repairOff')
  tick(2)
  order('repairOn')
  tick(60 * 10)
  assert.equal(queue(yard), 'skip')
  assert.equal(yard.hp, 0)
  assert.equal(hands().length, 0)
  order('prioritize', yard)
  stepUntil(() => yard.worker >= 0, 1)
  assert.equal(queue(yard), 'first')
  stepUntil(() => online(yard), 15)
  assert.equal(queue(yard), undefined)
  hit(yard)
  tick(8)
  order('cancelWork')
  tick(60 * 31)
  assert(m.auto)
  assert.equal(queue(yard), 'skip')
  assert.equal(yard.hp, 0)
  order('mend', yard)
  stepUntil(() => online(yard), 16)
  assert.deepEqual(m.queue, {})
})

for (const interrupted of [true, false])
  test(
    'upgrade work can never pay for repair after ' + (interrupted ? 'withdrawal' : 'an active hit'),
    () => {
      const { b, game, tick, hit, order, fort, troops, m, advance, queue, stepUntil } = play()
      advance(2)
      for (const u of troops) Object.assign(u, { x: fort.x, y: fort.y })
      order('upgradeOn')
      stepUntil(() => !!fort.work && fort.work > 0.4, 9)
      assert.equal(fort.upgrade, 'fort')
      assert.equal(fort.hp, fort.max)
      const enemy = game.heroes[1],
        old = { x: enemy.x, y: enemy.y }
      if (interrupted) {
        Object.assign(enemy, { x: fort.x + 139, y: fort.y, invuln: 50 })
        tick(2)
        assert.equal(fort.upgrade, null)
        assert.equal(fort.worker, -1)
        assert((fort.work ?? 0) > 0.4)
        order('upgradeOff')
        tick(4)
        assert.equal(queue(fort), undefined)
        Object.assign(enemy, old)
      }
      hit(fort, 145)
      const before = fort.hp
      assert.equal(fort.work, undefined)
      assert.equal(fort.upgrade, null)
      tick(710)
      assert.equal(fort.hp, before)
      assert.equal(fort.worker, -1)
      for (const u of troops) Object.assign(u, { x: fort.x, y: fort.y })
      stepUntil(() => fort.worker >= 0, 1)
      assert.equal(fort.work, 0)
      assert.equal(fort.upgrade, 'bastion')
      assert.equal(b.buildings.filter((p) => p.kind === 'wall').length, 0)
      stepUntil(() => fort.hp === fort.max, 9)
      assert.equal(fort.kind, 'bastion')
      if (interrupted) {
        tick(60 * 10)
        assert(!m.improve)
        assert.equal(fort.kind, 'bastion')
        assert.equal(fort.worker, -1)
        order('upgradeOn')
      }
      stepUntil(() => fort.upgrade === 'fort', 1)
      order('upgradeOff')
      tick(60 * 28)
      assert.equal(fort.kind, 'fort')
      assert.equal(fort.upgrade, null)
      assert.equal(b.buildings.filter((p) => p.kind === 'wall').length, 2)
      assert.deepEqual(m.queue, {})
    },
  )

test('new danger releases the worker, retains only valid progress and rechecks eligibility', () => {
  const { game, fort, order, tick, b, stepUntil, m, advance, troops } = play()
  advance(1)
  order('upgradeOn')
  stepUntil(() => (fort.work ?? 0) > 0.42, 17)
  const worker = troops[fort.worker],
    progress = fort.work!
  const danger = game.heroes[1],
    away = { x: danger.x, y: danger.y }
  Object.assign(danger, { x: fort.x + 164, y: fort.y, invuln: 30 })
  tick(8)
  assert.equal(fort.worker, -1)
  assert(!worker.duty)
  assert.equal(fort.work, progress)
  assert.equal(fort.kind, 'bastion')
  assert(m.improve)
  assert.equal(b.buildings.filter((q) => q.kind === 'wall').length, 0)
  Object.assign(danger, away)
  tick(710)
  assert.equal(fort.work, progress)
  assert.equal(fort.worker, -1)
  worker.stun = 30
  stepUntil(() => fort.worker >= 0, 1)
  assert.notEqual(fort.worker, worker.slot)
  assert.equal(fort.work, progress)
  stepUntil(() => fort.kind === 'fort', 18)
  assert.equal(b.buildings.filter((q) => q.kind === 'wall').length, 2)
})

for (const s of SIDES) {
  for (const skip of ['skipWork', 'cancelWork'] as const)
    test('declining a pending upgrade leaves later repairs available · ' + s + ' ' + skip, () => {
      const { b, m, seat, tick, order, hit, fort, queue, slot, advance, stepUntil } = play(s)
      advance(1)
      order('pauseWork')
      tick(4)
      order('upgradeOn')
      tick(8)
      assert.equal(queue(fort), 'auto')
      const stale = worksOrder(b, -1, 'skipWork', slot(fort))
      assert.equal(stale.purpose, 'fort')
      assert.deepEqual(cleanInput({ ...neutral(), works: stale })?.works, stale)
      assert.equal(cleanInput({ ...neutral(), works: { ...stale, purpose: undefined } }), null)
      assert.equal(cleanInput({ ...neutral(), works: { ...stale, purpose: 'bastion' as never } }), null)
      assert.equal(cleanInput({ ...neutral(), works: { ...stale, action: 'mend' } }), null)
      order(skip, skip === 'skipWork' ? fort : undefined)
      tick(4)
      assert.equal(queue(fort), 'skip')
      order('upgradeOff')
      tick(4)
      order('resumeWork')
      tick(4)
      hit(fort)
      b.land.request(s, stale)
      assert.equal(seat.note, 'changedSite')
      tick(8)
      assert(!m.improve && m.auto)
      assert.equal(queue(fort), 'auto')
      stepUntil(() => fort.hp === fort.max, 31)
      assert.equal(fort.kind, 'bastion')
      assert.equal(fort.upgrade, null)
      assert(!queue(fort))
    })
  test('a healer is available for work but cannot stand in for the last defender · ' + s, () => {
    for (const kind of ['healer', 'medic', 'priest', 'shaman'] as const) {
      const { b, tick, hit, fort, troops, stepUntil } = play(s)
      const [guard, healer] = troops
      for (const p of troops.slice(2)) p.hp = 0
      b.train(guard, 'warrior')
      b.train(healer, kind)
      hit(fort, 180)
      tick(718)
      Object.assign(guard, { x: fort.x, y: fort.y })
      stepUntil(() => fort.worker >= 0, 2)
      assert.equal(fort.worker, healer.slot)
      assert(!guard.duty)
      guard.hp = 0
      tick(4)
      assert.equal(fort.worker, -1)
      assert(!healer.duty)
    }
  })
  test('stale project commands cannot take or cancel a civilization decision · ' + s, () => {
    const { b, seat, tick, advance, input, hands } = play(s)
    advance(1)
    const old = cancelProjectOrder(b, s)
    const project = projectOrder(b, -1, 'foundry')
    assert.equal(cleanInput({ ...neutral(), project }), null)
    assert.equal(cleanInput({ ...neutral(), works: old }), null)
    const plots = b.buildings.length
    input({ lineage: 'industry' }, s)
    tick(2)
    assert.equal(seat.primary, 'industry')
    assert.equal(seat.phase, 1)
    input({ works: old }, s)
    tick(2)
    input({ lineage: 'arcane' }, s)
    tick(100)
    assert.equal(seat.primary, 'industry')
    assert.equal(seat.phase, 1)
    assert(!seat.pending && !seat.commitAt)
    assert.equal(b.buildings.length, plots)
    assert.deepEqual(hands(), [])
  })
}

for (const s of SIDES) {
  test('a single 60 Hz incursion resets work on either bank · ' + s, () => {
    const { b, game, tick, input, hit, stepUntil, yard } = play(s)
    const e = foe(s),
      d = s ? -1 : 1,
      visitor = game.heroes[e]
    for (const side of SIDES) for (const u of b.units(side).slice(side === s ? 3 : 0)) u.hp = 0
    hit(yard)
    stepUntil(() => (yard.work ?? 0) > 0.91, 40)
    const progress = yard.work
    assert.equal(game.tick % 2, 0)
    Object.assign(visitor, { x: yard.x + 181 * d, y: yard.y, invuln: 12 })
    input({ dx: -d }, e)
    tick()
    assert(dist2(visitor, yard) < 180 ** 2)
    input({ dx: d }, e)
    tick()
    assert(dist2(visitor, yard) > 180 ** 2)
    assert.equal(yard.worker, -1)
    assert.equal(yard.clear, 12)
    tick(704)
    assert.equal(yard.work, progress)
    assert.equal(yard.hp, 0)
    stepUntil(() => online(yard), 12)
  })
  test('a trapped hand cannot block the whole queue and a breach permits relief · ' + s, () => {
    const { b, game, input, tick, fort, yard, hit, troops, stepUntil } = play(s)
    const site = b.sites[s],
      e = foe(s),
      ring = layout(s, e)!
    site.owner = e
    for (const side of SIDES) for (const u of b.units(side).slice(side === s ? 3 : 0)) u.hp = 0
    Object.assign(game.heroes[e], { x: site.x, y: site.y })
    Object.assign(game.heroes[s], CAMPS[s])
    const gate = b.land.add(e, s, 'gate', ring.edges[0], true)
    b.train(troops[0], 'healer')
    b.train(troops[1], 'knight')
    b.train(troops[2], 'knight')
    hit(fort, 450)
    input({ order: 'hold' }, s)
    input({ order: 'hold' }, e)
    tick(718)
    const close = ring.edges.filter((p) => !p.gate).sort((a, b) => dist2(fort, a) - dist2(fort, b))[0]
    const [trapped, hand, last] = troops
    Object.assign(trapped, { x: 0.75 * close.x + 0.25 * site.x, y: 0.75 * close.y + 0.25 * site.y })
    // Keep both relief troops behind their own fort, farther away than the trapped healer.
    const behind = fort.x - homeSign(s) * (Math.sqrt(dist2(trapped, fort)) + 70)
    Object.assign(hand, { x: behind, y: fort.y })
    Object.assign(last, { x: behind - homeSign(s) * 70, y: fort.y })
    assert(b.navigation.separated(trapped, fort, s))
    assert(!b.land.available(trapped, undefined, true))
    assert(!b.navigation.separated(hand, fort, s))
    assert(dist2(trapped, fort) < dist2(hand, fort))
    tick(8)
    assert.equal(fort.worker, hand.slot)
    hit(yard, 480)
    stepUntil(() => yard.hp === yard.max && fort.hp === fort.max, 40)
    assert.equal(b.buildings.filter((p) => p.span !== undefined && solid(p)).length, ring.edges.length)
    b.land.hit(gate, 10000, s)
    tick(2)
    assert(!b.navigation.separated(trapped, fort, s))
  })
  test('support pinned elsewhere does not count as a second free defender · ' + s, () => {
    const { b, seat, input, troops, tick, fort, hit, hands } = play(s)
    for (const u of troops.slice(2)) u.hp = 0
    b.train(troops[0], 'warrior')
    b.train(troops[1], 'archer')
    input({ pin: true }, s)
    hit(fort, 300)
    tick(748)
    assert(seat.pin)
    assert.equal(hands().length, 0)
    assert(!seat.maintenance.available)
    input({ pin: true }, s)
    tick(18)
    assert.equal(hands().length, 1)
  })
}

function trapped(s: Side) {
  const env = play(s),
    { b, game, advance, troops, fort } = env
  const site = b.sites[s],
    e = foe(s),
    ring = layout(s, e)!
  advance(1)
  for (const side of SIDES) for (const u of b.units(side).slice(side === s ? 1 : 0)) u.hp = 0
  Object.assign(game.heroes[s], CAMPS[s])
  const worker = troops[0]
  b.train(worker, 'healer')
  site.owner = e
  const close = ring.edges.filter((e) => !e.gate).sort((a, b) => dist2(fort, a) - dist2(fort, b))[0]
  const within = { x: close.x * 0.65 + site.x * 0.35, y: close.y * 0.65 + site.y * 0.35 }
  Object.assign(worker, within)
  const closeGate = () => b.land.add(e, s, 'gate', ring.edges[0], true)
  return { ...env, worker, within, closeGate }
}
for (const s of SIDES) {
  test('a sealed hand blocks replacement and repair, but never a civilization · ' + s, () => {
    const { b, hit, order, input, tick, seat, fort, closeGate, slot } = trapped(s)
    closeGate()
    const old = b.land.add(s, -1, 'barracks', economicPoint(CAMPS[s], 0, true, s), true)
    const id = slot(old)
    hit(fort, 120)
    tick(60 * 16)
    assert(!seat.available)
    order('tower', old)
    tick(4)
    assert.equal(b.buildings[id], old)
    assert(online(old))
    assert.equal(seat.note, 'noCrew')
    order('mend', fort)
    tick(4)
    assert.equal(fort.upgrade, null)
    assert.equal(seat.note, 'noCrew')
    input({ lineage: 'industry' }, s)
    tick(2)
    assert.equal(seat.primary, 'industry')
    assert.equal(seat.phase, 1)
    assert(!seat.pending)
    assert(!b.buildings.some((p) => p.kind === 'foundry'))
  })
  for (const reopen of [false, true])
    test('the route gates new construction independently of a civilization · ' + s + ' breached=' + reopen, () => {
      const { b, tick, input, seat, worker, closeGate, order, stepUntil } = trapped(s)
      input({ lineage: 'industry' }, s)
      tick(2)
      assert.equal(seat.phase, 1)
      closeGate()
      tick(20)
      assert(b.navigation.separated(worker, CAMPS[s], s))
      if (reopen) {
        const wall = b.buildings
          .filter((p) => p.span !== undefined && p.site === s)
          .sort((a, b) => dist2(worker, a) - dist2(worker, b))[0]
        b.land.hit(wall, 1e5, s)
      }
      tick(2)
      order('barracks')
      tick(100)
      assert.equal(seat.primary, 'industry')
      const p = b.buildings.find((p) => p.kind === 'barracks')
      if (reopen) {
        assert(p)
        assert.equal(p.worker, worker.slot)
        assert.equal(p.progress, 0)
        stepUntil(() => p.progress > 0, 20)
        assert.equal(p.worker, worker.slot)
        assert.equal(worker.duty, p)
        stepUntil(() => online(p), buildTime('barracks'))
        assert.equal(p.worker, -1)
        assert.equal(seat.phase, 1)
      } else assert(!p)
    })
  for (const same of [true, false])
    test(
      'a separated helper can recover only on the same side of the wall · ' + s + ' together=' + same,
      () => {
        const { b, game, input, tick, seat, closeGate, within, worker } = trapped(s)
        closeGate()
        const at = same ? within : { x: CAMPS[s].x + (s ? -125 : 125), y: CAMPS[s].y + 140 }
        Object.assign(game.heroes[s], at)
        b.land.drop('survivors', at)
        const item = b.loot.at(-1)!
        tick(4)
        assert.equal(seat.focus?.action, 'survivors')
        const pair = packSeats(game).map(unpack)
        assert.equal(recoveryCrew(pair[s].basin!.teams[s], item), same)
        assert.equal(pair[foe(s)].basin!.teams[s].maintenance.recovery, undefined)
        assert(!seat.available)
        input({ interact: true, expect: expectPlot(b, seat.focus!) }, s)
        tick(2)
        assert.equal(item.owner, same ? s : -1)
        assert.equal(item.worker, same ? worker.slot : -1)
        tick(60 * 7)
        assert.equal(seat.asset, same ? 'survivors' : null)
        if (!same) assert.equal(item.progress, 0)
      },
    )
}
