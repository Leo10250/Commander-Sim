import test from 'node:test'
import assert from 'node:assert/strict'
import { field } from './fixture'
import { CAMPS, SIDES, TILT, dist2, foe, homeSign, neutral, type Side } from '../src/game/model'
import { activity } from '../src/game/activity'
import { economicPoint, makeSites, online, SITE_RADIUS } from '../src/game/map'
import { ECONOMY, TYPES, type Site, type Assignment } from '../src/game/content'
import { validBasin } from '../src/game/validate'
import { Memory } from '../src/game/memory'
import { cleanInput, packSeats, unpack } from '../src/game/wire'
import { legalPayload } from '../src/game/delivery'
import { destination, reviewGoal, sendSquad } from '../src/game/squads'

const at = (p: { x: number; y: number }) => ({ x: p.x, y: p.y })
const screen = (p: { x: number; y: number }) => ({ ox: 80 - p.x, oy: 80 - p.y * TILT, z: 1, width: 160, height: 160 })
const wagonSeed = 92 // Both camps have a wagon at 8 + side, on opposite banks.
const marketSeed = 3

test('intro preserves existing wagons and adds one per side to wagonless maps without moving any site', () => {
  const counts = new Set<number>()
  for (let seed = 0; seed < 240; seed++) {
    const a = makeSites(seed)
    const b = makeSites(seed, true)
    const count = a.filter((p) => p.name === 'wagon').length
    counts.add(count)
    assert.deepEqual(b.map(at), a.map(at))
    assert.equal(b.length, 10)
    if (count) assert.deepEqual(a, b)
    else {
      assert.deepEqual(b.slice(0, 6), a.slice(0, 6))
      for (const s of SIDES) {
        const pair = [6 + s, 8 + s]
        assert.equal(pair.filter((i) => b[i].name === 'wagon').length, 1)
        for (const i of pair) {
          if (b[i].name === 'wagon') assert.ok(['mine', 'smithy', 'den'].includes(a[i].name))
          else assert.deepEqual(b[i], a[i])
        }
      }
    }
  }
  assert.deepEqual(counts, new Set([0, 1, 2]))
})

for (const s of SIDES) {
  test(
    'one family, actual living beneficiaries, owner-independent receipt and private preview · ' + s,
    () => {
      const { b, game } = field(40, {}, undefined, wagonSeed)
      const t = b.teams[s],
        e = foe(s),
        i = 8 + s,
        p = b.sites[i]
      assert.equal(p.name, 'wagon')
      const [rider, veteran, far, worker] = b.units(s)
      for (const u of b.units(s)) if (u.hp) b.train(u, 'builder')
      for (const u of [rider, veteran, far, worker]) {
        b.train(u, 'warrior')
        u.wait = 0
        Object.assign(u, at(p))
      }
      b.train(rider, 'cavalry')
      veteran.merit = 9
      veteran.hp = 12
      worker.duty = b.buildings[0]
      Object.assign(far, at(CAMPS[s]))
      t.rescues = 7
      const killed = b.creatures.find((m) => dist2(p, m) < 55 ** 2)!
      b.wild.damage(killed, 1000, s, false, true)
      const renown = t.renown
      const units = game.army.count(game.heroes[s])
      b.expeditions.preview(s)
      const before = packSeats(game).map(unpack)
      assert.deepEqual(before[s].basin!.teams[s].candidates?.[i], {
        ready: 2,
        nearby: 1,
        veteran: veteran.serial,
      })
      assert.equal(before[e].basin!.teams[s].candidates, undefined)
      const m = new Memory()
      m.record(before[e], e, screen(CAMPS[e]))
      assert(!m.known.has('wagon'))
      b.land['occupy'](i, s)
      assert.equal(t.renown, renown + 3)
      assert.equal(t.rescues, 9)
      assert.equal(t.household, 'wagon')
      assert.equal(p.rescue?.nearby, 1)
      assert.equal(p.rescue?.fought, true)
      assert.deepEqual(p.rescue?.riders, [veteran.serial, far.serial])
      assert.equal(veteran.hp, Math.floor((12 * TYPES.cavalry.hp) / TYPES.warrior.hp))
      assert.equal(veteran.merit, 9)
      assert.equal(worker.kind, 'warrior')
      assert.equal(far.kind, 'cavalry')
      assert.equal(game.army.count(game.heroes[s]), units)
      const after = packSeats(game).map(unpack)
      assert.deepEqual(after[0].basin!.sites[i].rescue, after[1].basin!.sites[i].rescue)
      m.record(after[e], e, screen(CAMPS[e]))
      assert(!m.known.has('wagon'))
      m.record(after[e], e, screen(p))
      assert(!m.known.has('wagon'))
      Object.assign(game.heroes[e], at(p))
      m.record(unpack(packSeats(game)[e]), e, screen(p))
      assert(m.known.has('wagon'))
      const own = new Memory()
      own.record(after[s], s, screen(CAMPS[s]))
      assert(own.known.has('wagon'))
      const saved = structuredClone(p.rescue)
      for (const side of [e, s, e]) b.land['occupy'](i, side)
      b.expeditions.convert(i, e)
      assert.equal(p.owner, e)
      assert.deepEqual(p.rescue, saved)
      assert.equal(t.rescues, 9)
      assert.equal(t.renown, renown + 3)
      assert.equal(b.teams[e].renown, 0)
      assert.equal(b.teams[e].household, undefined)
      assert.equal(t.household, 'wagon')
      assert(
        packSeats(game)
          .map(unpack)
          .every((f) => f.basin!.sites[i].rescue?.side === s),
      )
    },
  )

  test('disputed last frame, party capture with no riders, occupation and market fallback · ' + s, () => {
    const { game, b, tick } = field(40, {}, undefined, wagonSeed)
    b.creatures = []
    const t = b.teams[s],
      i = 8 + s,
      p = b.sites[i]
    for (const u of b.units(s)) if (u.hp) b.train(u, 'builder')
    const h = game.heroes[s],
      enemy = game.heroes[foe(s)]
    sendSquad(b, h, { ...at(p), slot: 1, share: 15, op: 'create' }, 0)
    assert(t.squads[0])
    for (const u of b.units(s)) if (u.group === 1) Object.assign(u, at(p))
    Object.assign(enemy, at(p))
    Object.assign(p, { progress: 0.999, raising: s })
    tick(6)
    assert.equal(p.owner, -1)
    assert.equal(!!p.rescue, false)
    Object.assign(enemy, at(CAMPS[foe(s)]))
    tick(30)
    assert.equal(p.owner, s)
    assert.equal(p.rescue?.riders.length, 0)
    assert.equal(t.rescues, 0)
    assert.equal(t.household, 'wagon')
    assert.equal(p.rescue?.fought, false)
    assert.equal(t.renown, 3)
    assert(dist2(h, p) > 500 ** 2)
    const market = field(40, {}, undefined, marketSeed)
    const v = market.b.teams[s]
    market.b.land['occupy'](s + 4, s)
    assert(!v.household)
    market.tick(12)
    market.b.land['occupy'](s, s)
    assert.equal(v.household, 'market')
    assert.equal(v.marketAt, 12)
    market.tick(16)
    market.b.land['occupy'](s, foe(s))
    market.b.land['occupy'](s, s)
    assert.equal(v.marketAt, 12)
    assert.equal(v.renown, 0)
    assert(
      packSeats(market.game)
        .map(unpack)
        .every((f) => f.basin!.teams[s].household === 'market'),
    )
  })
}

function paid(s: Side, withRecovery = true) {
  const f = field(40, {}, undefined, 127)
  const { b, game } = f
  b.creatures = []
  const t = b.teams[s],
    site = b.sites[s],
    post = economicPoint(site, ECONOMY.indexOf('training'), false, s)
  site.owner = s
  t.rally = s
  const training = b.land.add(s, s, 'training', post, true)
  if (!withRecovery) {
    // Historical staging policy, same buildings, contact, wave and fighters.
    b.waveDestination = (side, v = b.rallyPoint(side)) =>
      v && !v.contested && b.supply.clear(side, v) ? v : undefined
  }
  const spend = (n: number) => {
    const lost = b
      .units(s)
      .filter((u) => !!u.hp && !u.duty)
      .slice(0, n)
    for (const u of lost) {
      u.hp = 0
      game.fallen(u)
      u.vacantUntil = 0
      u.rest = 0
    }
    game.army.wave[s] = 0.001
    const before = game.army.reserves[s]
    f.tick(2)
    return {
      cost: before - game.army.reserves[s],
      admitted: lost.filter((u) => u.hp).length,
      positions: lost.filter((u) => u.hp).map(at),
    }
  }
  return { ...f, site, t, training, spend }
}

for (const s of SIDES) {
  test('safe village, sustained danger, rerouted wave, return, fresh alarm · ' + s, () => {
    for (const change of [false, true]) {
      const { game, b, t, site, training, spend, tick } = paid(s, change)
      tick(6)
      assert.equal(activity(site.evacuation, game.tick), 'productive')
      const e = game.heroes[foe(s)]
      Object.assign(e, at(site))
      tick(2)
      assert.equal(activity(site.evacuation, game.tick), 'evacuating')
      assert.equal(b.waveDestination(s), undefined)
      tick(132)
      assert.equal(activity(site.evacuation, game.tick), 'disrupted')
      assert(online(training))
      assert.equal(t.supply.active, 1)
      Object.assign(e, at(CAMPS[foe(s)]))
      tick(24)
      const now = site.evacuation!.clear!
      assert(now > 0)
      const first = spend(4)
      assert.equal(first.cost, 4)
      assert.equal(first.admitted, 4)
      assert.equal(t.supply.forward, change ? 0 : 3)
      assert.equal(t.supply.detour?.count, change ? 3 : undefined)
      if (change) {
        assert(t.supply.detour!.recovery)
        assert(t.supply.detour!.seconds >= 6)
        assert(first.positions.every((v) => dist2(v, CAMPS[s]) < 210 ** 2))
        const pair = packSeats(game).map(unpack)
        for (const seat of pair) assert.deepEqual(seat.basin!.teams[s].supply.detour, t.supply.detour)
      } else assert.equal(first.positions.filter((v) => dist2(v, training) < 100 ** 2).length, 3)
      tick(now + 720 - game.tick)
      assert.equal(activity(site.evacuation, game.tick), 'returning')
      tick(178)
      if (change) assert.equal(b.waveDestination(s), undefined)
      tick(2)
      assert.equal(activity(site.evacuation, game.tick), 'productive')
      assert.equal(b.waveDestination(s), site)
      assert.equal(spend(2).cost, 2)
      assert.equal(t.supply.forward, 2)
      b.land.hit(training, 1, foe(s))
      assert.equal(activity(site.evacuation, game.tick), 'evacuating')
      assert(online(training))
      b.land['occupy'](s, foe(s))
      assert.equal(t.rally, -1)
      assert.equal(site.evacuation, undefined)
      assert.equal(b.waveDestination(s), undefined)
    }
  })

  test('renewed raid cancels return, outpost and commander return stay independent · ' + s, () => {
    const { game, b, site, t, tick } = paid(s)
    const enemy = game.heroes[foe(s)]
    Object.assign(enemy, at(site))
    tick(2)
    Object.assign(enemy, at(CAMPS[foe(s)]))
    tick(810)
    assert.equal(activity(site.evacuation, game.tick), 'returning')
    assert.equal(b.returnPoint(s), site)
    Object.assign(enemy, at(site))
    tick(2)
    assert.equal(site.evacuation!.start, game.tick)
    assert.equal(site.evacuation!.clear, undefined)
    const out = b.sites[s + 4]
    out.owner = s
    t.rally = s + 4
    Object.assign(enemy, at(out))
    tick(12)
    assert(!b.waveDestination(s))
    Object.assign(enemy, at(CAMPS[foe(s)]))
    tick(24)
    assert(out.evacuation)
    assert.equal(b.waveDestination(s), out)
  })

  test('the target description is checked before a delayed guard or reinforcement · ' + s, () => {
    const { b, game, t, site, tick } = paid(s)
    const h = game.heroes[s]
    const goal = destination(b, s, h, b.units(foe(s)), site)
    const order: Assignment = { ...at(site), op: 'create', slot: 1, review: reviewGoal(b, goal) }
    const ok = (order: Assignment) => {
      const raw = { ...neutral(), dispatch: order }
      return legalPayload(raw, cleanInput(raw), 1)
    }
    assert(ok(order))
    assert(!ok({ ...order, review: undefined }))
    assert(!ok({ ...order, review: { ...order.review!, serial: -1 } }))
    assert(!ok({ ...order, review: { ...order.review!, mission: 'invented' as never } }))
    assert(!ok({ ...order, review: { ...order.review!, roster: [1, 2, 3] } as never }))
    tick(6)
    b.land['occupy'](s, foe(s))
    sendSquad(b, h, order, 0)
    assert.equal(t.squads.filter(Boolean).length, 0)
    assert.equal(t.note, 'changedSite')
    tick(4)
    b.land['occupy'](s, s)
    sendSquad(b, h, order, 0)
    assert.equal(t.squads.filter(Boolean).length, 0)
    order.review = reviewGoal(b, goal)
    sendSquad(b, h, order, 0)
    const q = t.squads[0]!
    assert.equal(q.mission, 'guard')
    const before = q.left
    const extra: Assignment = { ...order, stamp: q.ordered, op: 'reinforce' }
    site.raisedAt!++
    sendSquad(b, h, extra, 0)
    assert.equal(q.left, before)
  })
}

test('forged or inconsistent receipts and deadlines fail frame validation', () => {
  const { b, game } = field(40, {}, undefined, wagonSeed)
  b.land['occupy'](8, 0)
  const frame = packSeats(game).map(unpack)[0]
  const view = frame.basin!
  assert(validBasin(view, 40))
  function invalid(edit: (site: Site) => void) {
    const v = structuredClone(view)
    edit(v.sites[8])
    assert(!validBasin(v, 40, frame.tick))
  }
  invalid((p) => {
    p.owner = -1
  })
  invalid((p) => {
    delete p.raisedAt
  })
  const late = structuredClone(view)
  late.sites[8].rescue!.at++
  assert(!validBasin(late, 40, frame.tick + 3))
  const zero = structuredClone(view)
  zero.teams[0].rescues = 0
  assert(!validBasin(zero, 40, frame.tick))
  const supply = structuredClone(view)
  const r = supply.teams[0].supply
  r.sent = 3
  r.detour = { site: 8, at: 0, count: 3, seconds: 10, recovery: true }
  assert(!validBasin(supply, 40, frame.tick))
  r.detour.site = 4
  assert(!validBasin(supply, 40, frame.tick))
  r.detour.recovery = false
  assert(validBasin(supply, 40, frame.tick))
  invalid((p) => {
    delete p.rescue
  })
  invalid((p) => {
    p.rescue!.riders = [55, 55]
  })
  invalid((p) => {
    p.rescue!.at++
  })
  invalid((p) => {
    p.rescue!.veteran = 900
  })
  invalid((p) => {
    p.spent = false
  })
  invalid((p) => {
    p.rescue!.side = 1
  })
  invalid((p) => {
    p.evacuation = { start: 1, clear: 0 }
  })
  invalid((p) => {
    p.rescue!.riders = [1, 2, 3]
  })
})

for (const s of SIDES)
  for (const mode of ['hold', 'evade', 'interrupt', 'kill', 'changed body', 'replacement', 'parry', 'locked']) {
    test('wagon guard warns one body, then ' + mode + ' · ' + s, () => {
      const { game, b, tick } = field(40, {}, undefined, wagonSeed)
      const i = 8 + s,
        site = b.sites[i],
        h = game.heroes[s],
        u = b.units(s)[0]
      const guard = b.creatures.find((m) => dist2(m, site) < 55 ** 2)!
      const mem = b.wild['state'].get(guard)!
      mem.cool = 0
      b.creatures = [guard]
      const victim = mode === 'replacement' ? u : h
      Object.assign(victim, { x: guard.x + 12, y: guard.y })
      h.invuln = 0
      const hp = victim.hp
      tick(2)
      const z = b.zones.find((z) => z.kind === 'slam')!
      assert(z?.left > 0.52)
      assert.equal(guard.hp, guard.max)
      assert.equal(victim.hp, hp)
      assert(
        packSeats(game)
          .map(unpack)
          .every((f) => f.basin!.zones.some((z) => z.kind === 'slam')),
      )
      const other = game.heroes[foe(s)]
      Object.assign(other, { x: guard.x + 12, y: guard.y })
      const untouched = other.hp
      if (mode === 'interrupt') b.wild.damage(guard, 1, s, true, true)
      if (mode === 'kill') b.wild.damage(guard, 1000, s, false, true)
      if (mode === 'evade') victim.x += 80
      if (mode === 'changed body') h.life++
      if (mode === 'replacement') u.serial++
      const guarding = mode === 'parry' || mode === 'locked'
      if (guarding) Object.assign(h, {
        act: 'block', dir: Math.PI, time: 0.05, parry: mode === 'locked' ? 0.3 : 0,
      })
      if (mode === 'interrupt' || mode === 'kill') assert(!b.zones.includes(z))
      // Resolve just the primed attack to exclude other combat and movement.
      for (let k = 0; k < 24; k++) {
        game.tick += 2
        b.fight.update()
      }
      if (guarding) assert.equal(mem.stun > 0, mode === 'parry')
      assert.equal(other.hp, untouched)
      if (mode === 'hold') assert(victim.hp < hp)
      else assert.equal(victim.hp, hp)
      assert(!b.zones.includes(z))
    })
  }

for (const side of SIDES) {
  test('only viable former village placements count as recovery detours · ' + side, () => {
    for (const [dx, expected] of [
      [218, 0],
      [255, 2],
      [310, 3],
    ]) {
      const old = paid(side, false),
        now = paid(side)
      for (const f of [old, now]) {
        const hostile = f.game.heroes[foe(side)]
        f.tick(6)
        Object.assign(hostile, at(f.site))
        f.tick(180)
        Object.assign(hostile, { x: f.site.x - homeSign(side) * dx, y: f.site.y - 56 })
        f.tick(12)
        const { cost, admitted } = f.spend(4)
        assert.equal(cost, 4)
        assert.equal(admitted, 4)
      }
      assert.equal(old.t.supply.forward, expected)
      assert.equal(now.t.supply.forward, 0)
      assert.equal(now.t.supply.detour?.count ?? 0, expected)
      if (expected) assert(now.t.supply.detour?.recovery)
    }
  })
  test('an incursion on the precise wave tick can suspend forward staging · ' + side, () => {
    const { game, tick, b } = field(40, {}, 'merchant', 127)
    const mob = b.creatures.find((m) => b.wild['state'].get(m)?.site === 6)!
    const p = b.sites[side],
      t = b.teams[side]
    p.owner = side
    t.rally = side
    b.creatures = []
    tick(12)
    Object.assign(mob, { x: p.x + homeSign(side) * 158, y: p.y })
    b.creatures = [mob]
    assert(b.supply.clear(side, p))
    for (const u of b.units(side).slice(0, 4)) {
      u.hp = 0
      game.fallen(u)
      u.rest = u.vacantUntil = 0
    }
    game.army.wave[side] = 0.001
    tick(2)
    assert.equal(p.evacuation?.start, t.supply.at)
    assert.equal(t.supply.forward, 0)
    assert.equal(t.supply.sent, 4)
    assert.equal(t.supply.detour?.count, 3)
    assert.equal(t.supply.detour?.recovery, false)
  })
}
for (const seed of [81, 202]) {
  test('practice can send a detachment against sentries but respects an opposing force · ' + seed, () => {
    for (const rival of ['empty', 'hero', 'soldiers']) {
      const { b, hero, rival: commander, tick, game, left, right, red } = field(40, {}, undefined, seed)
      const i = b.sites.findIndex((p) => p.name === 'wagon')
      const cart = b.sites[i]
      assert(cart && !b.survey[1].live(cart))
      game.tick = 23 * 60
      tick(12)
      // Let the commander issue its opening works and recon orders. Only
      // the scout sees the wagon, outside the guards' capture ring.
      for (let n = 0; n < 5 && !red.squads[1]?.scout; n++) {
        const prep = neutral()
        b.practice.order(prep)
        assert.notEqual(prep.dispatch && prep.dispatch !== true && prep.dispatch.review?.site, i)
        b.command(commander, prep, 0)
        if (!red.squads[1]?.scout) tick(24)
      }
      assert(red.squads[1]?.scout)
      const scout = right.find((u) => u.group === 2)!
      Object.assign(scout, { x: cart.x, y: cart.y + 245 })
      if (rival === 'hero') Object.assign(hero, at(cart))
      if (rival === 'soldiers') for (const u of left.slice(0, 6)) Object.assign(u, at(cart))
      tick(24)
      assert(b.survey[1].live(cart))
      assert(cart.guarded && cart.contested)
      assert.equal(dist2(hero, cart) < SITE_RADIUS ** 2, rival === 'hero')
      assert.deepEqual(cart.inside, [rival === 'soldiers' ? 6 : 0, 0])
      const cmd = neutral()
      b.practice.order(cmd)
      if (rival !== 'empty') {
        assert.notEqual(cmd.dispatch && cmd.dispatch !== true && cmd.dispatch.review?.site, i)
        continue
      }
      assert(cmd.dispatch && cmd.dispatch !== true)
      assert.equal(cmd.dispatch.review?.site, i)
      assert.equal(cmd.dispatch.review?.mission, 'capture')
      assert.equal(cmd.dispatch.share, 15)
      assert(legalPayload(cmd, cleanInput(cmd), 1))
      b.command(commander, cmd, 0)
      assert.equal(red.squads[0]?.left, 4)
      for (let seconds = 0; seconds < 40 && !cart.rescue; seconds++) tick(60)
      assert.equal(cart.rescue?.side, 1)
      assert.equal(cart.rescue?.riders.length, 2)
      assert.equal(cart.rescue?.fought, false)
    }
  })
}

test('practice breaks off expansion for an alarm at an owned village without reading private orders', () => {
  const { b, game, tick, hero, rival, red } = field(40, {}, undefined, 1)
  const site = b.sites[1]
  site.owner = 1
  red.rally = 1
  Object.assign(hero, at(site))
  Object.assign(rival, at(CAMPS[1]))
  tick(12)
  assert.equal(red.signals.risk, -1)
  assert(site.evacuation && !site.evacuation.clear)
  const target = b.practice.order(neutral())
  assert.equal(b.practice.state, 'defend')
  assert.equal(target, site)
  assert.equal(game.tick, 12)
})
