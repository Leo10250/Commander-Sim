import test from 'node:test'
import assert from 'node:assert/strict'
import { field } from './fixture'
import { CAMPS, dist2, foe, neutral, SIDES, type Side } from '../src/game/model'
import { MILESTONES, TYPES, type Structure, type WorksOrder } from '../src/game/content'
import {
  choices,
  cancelProjectOrder,
  economicPoint,
  expectPlot,
  online,
  padId,
  projectOrder,
  serviceDelay,
  worksOrder,
} from '../src/game/map'
import { SETTLEMENTS } from '../src/game/kingdom'
import { layout, solid } from '../src/game/rampart'
import { cleanInput, packSeats, unpack } from '../src/game/wire'
import { validBasin } from '../src/game/validate'

// The default world has a den and a smithy. Seed 1 has both one-use rewards.
const rewardSeed = 1

function prepared(s: Side = 0, seed?: number) {
  const env = field(40, {}, 'merchant', seed)
  const { b, input, game } = env
  const m = b.creatures[0]
  b.creatures = []
  game.army.reserves = [0, 0]
  const seat = b.teams[s],
    units = b.units(s)
  const order = (action: WorksOrder['action'], p?: Structure) =>
    input({ works: worksOrder(b, p?.site ?? -1, action, p ? b.buildings.indexOf(p) : -1) }, s)
  for (const side of SIDES) {
    b.land.request(side, worksOrder(b, -1, 'repairOff'))
    b.land.request(side, worksOrder(b, -1, 'upgradeOff'))
  }
  assert(!seat.maintenance.auto && !seat.maintenance.improve)
  const yard = b.buildings.find((p) => p.owner === s && p.kind === 'yard')!
  const fort = b.buildings.find((p) => p.owner === s && p.kind === 'bastion')!
  const injure = (p: Structure, hp = 1e5) => b.land.hit(p, hp, foe(s))
  const pass = () => order('sweep')
  const place = (id: number) => {
    const site = b.sites[id]
    site.owner = s
    return b.land.add(s, id, 'barracks', economicPoint(site, 0, false, s), true)
  }
  return { ...env, m, s, seat, units, order, yard, fort, injure, pass, place }
}

for (const s of SIDES) {
  test('one pass while off repairs three sites, never duplicates a laborer or a reward · ' + s, () => {
    const { b, game, seat, units, yard, fort, pass, injure, tick, place } = prepared(s)
    const village = place(s),
      outpost = place(4 + s)
    const posts = [yard, fort, village, outpost]
    // Set up a quiet route with troops marching between the two sites. The
    // outpost otherwise awakens raiders while a lone worker is rebuilding.
    for (const camp of b.wilderness) camp.guards = 0
    Object.assign(game.heroes[s], { x: (village.x + outpost.x) / 2, y: (village.y + outpost.y) / 2 })
    posts.forEach((p, k) => injure(p, k === 1 ? 250 : 1e5))
    const count = b.buildings.length,
      marks = units.map((u) => u.merit)
    pass()
    pass()
    tick(2)
    assert.equal(Object.keys(seat.maintenance.queue).length, 4)
    const [left, right] = packSeats(game).map(unpack)
    assert.deepEqual([left, right][s].basin!.teams[s].maintenance.queue, seat.maintenance.queue)
    assert.deepEqual([left, right][foe(s)].basin!.teams[s].maintenance.queue, {})
    assert.deepEqual(left.basin!.buildings, right.basin!.buildings)
    const assigned = new Set<number>(),
      completed = new Set<number>()
    let moved = false
    for (let j = 0; j < 1200; j++) {
      tick(6)
      const current = b.buildings.filter((p) => p.owner === s && p.worker >= 0)
      assert(current.length <= 1)
      assert.equal(units.filter((u) => u.duty).length, current.length)
      for (const [i, p] of posts.entries()) {
        if (p.worker >= 0) {
          assert(game.tick >= 60 * (i === 1 ? 12 : 20))
          assert.equal(p.hp, i === 1 ? p.max - 250 : 0)
          assert.equal(units[p.worker].duty, p)
          assigned.add(i)
          if (!p.work && dist2(units[p.worker], p) > 110 ** 2) moved = true
        }
        if (p.hp === p.max) {
          assert(assigned.has(i))
          completed.add(i)
        }
      }
      if (completed.size === 4) break
    }
    assert.equal(completed.size, 4)
    assert(moved)
    assert.equal(b.buildings.length, count)
    assert.deepEqual(seat.maintenance.queue, {})
    assert(!seat.maintenance.auto)
    assert(posts.every((p) => p.scar && online(p)))
    assert.deepEqual(
      units.map((u) => u.merit),
      marks,
    )
    assert(![...b.awards[s]].some((k) => k.startsWith('build')))
    injure(yard, 25)
    tick(60 * 14)
    assert.equal(yard.worker, -1)
    assert.equal(yard.hp, yard.max - 25)
  })

  test(
    'remote and local authority reject stale plots without tying a choice to a site · ' + s,
    () => {
      const { b, game, tick, input, seat, units, place, injure } = prepared(s)
      const p = place(s),
        i = b.buildings.indexOf(p),
        site = b.sites[s]
      const before = worksOrder(b, s, 'tower', i)
      const old = expectPlot(b, choices(b, s, false, i).find((q) => q.action === 'removePlot')!)
      Object.assign(game.heroes[s], { x: p.x, y: p.y })
      input({ works: before }, s)
      tick(2)
      const next = b.buildings[i]
      assert.equal(next.kind, 'tower')
      assert.notEqual(next.serial, old.serial)
      input({ edit: i }, s)
      tick(2)
      input({ interact: true, expect: old }, s)
      tick(2)
      assert.equal(seat.note, 'changedSite')
      assert.equal(next.vacant, undefined)
      input({ edit: -1 }, s)
      tick(2)
      seat.era = 1
      seat.points = 108
      const project = projectOrder(b, s, 'foundry')
      assert.equal(cleanInput({ ...neutral(), project }), null)
      const n = b.buildings.length
      input({ lineage: 'industry' }, s)
      tick(2)
      assert.equal(seat.primary, 'industry')
      assert(!seat.pending && !seat.commitAt)
      for (const snapshot of packSeats(game).map(unpack)) {
        const shown = snapshot.basin!.teams[s]
        assert.equal(shown.primary, seat.primary)
        assert.equal(shown.phase, 1)
        assert(!shown.pending)
      }
      assert.equal(cleanInput({ ...neutral(), works: cancelProjectOrder(b, s) }), null)
      site.raisedAt = game.tick
      tick(100)
      assert.equal(seat.primary, 'industry')
      assert.equal(b.buildings.length, n)
      assert(!b.buildings.some((p) => p.kind === 'foundry'))
      input({ works: { ...before, action: 'removePlot' } }, s)
      tick(2)
      assert(!next.vacant)
      injure(next)
      assert.equal(next.worker, -1)
      assert(!units.some((u) => u.duty === next))
    },
  )
}

test('physical travel, non-stacking priorities, pause, resume, cancel and explicit work', () => {
  const { b, seat, tick, order, pass, place, injure, yard, units } = prepared()
  // Prioritize the nearer village. The distant outpost needs a longer
  // march than the interval in which the paused queue is observed.
  const a = place(4),
    c = place(0)
  injure(yard)
  injure(a)
  tick(60)
  injure(c)
  pass()
  order('prioritize', c)
  pass()
  order('pauseWork')
  tick(60 * 22)
  assert.equal(c.worker, -1)
  assert.equal(Object.keys(seat.maintenance.queue).length, 3)
  assert.equal(seat.maintenance.queue[b.buildings.indexOf(c)], 'first')
  order('resumeWork')
  tick(6)
  assert(c.worker >= 0)
  const u = units[c.worker]
  const distance = dist2(u, c)
  assert(distance > 160 ** 2)
  assert.equal(c.work, 0)
  assert.equal(c.hp, 0)
  order('pauseWork')
  tick(60)
  assert.equal(u.duty, c)
  assert(dist2(u, c) < distance)
  assert.equal(c.work, 0)
  tick(60 * 22)
  assert.equal(c.hp, c.max)
  assert.equal(yard.hp + a.hp, 0)
  order('cancelWork')
  order('resumeWork')
  tick(60)
  assert.equal(yard.worker + a.worker, -2)
  assert.equal(seat.maintenance.queue[b.buildings.indexOf(yard)], 'skip')
  pass()
  tick(6)
  assert(yard.worker >= 0)
  order('mend', a)
  tick(2)
  assert(a.worker >= 0 && a.worker !== yard.worker)
  assert(!seat.maintenance.queue[b.buildings.indexOf(a)])
  assert.equal(a.hp + yard.hp, 0)
})

test('a helper is a real soldier and a pass cannot borrow the final defender or a reserved hand', () => {
  const { b, game, tick, pass, injure, yard, seat, units } = prepared()
  injure(yard)
  pass()
  tick(60 * 19)
  for (const u of units.slice(1)) u.hp = 0
  tick(90)
  assert.equal(yard.worker, -1)
  const helper = units[0],
    spare = units[1]
  spare.hp = 35
  spare.stun = 10
  for (const lock of [
    'operator',
    'pinned',
    'stun',
    'group',
    'duty',
    'recovery',
    'air',
    'major',
    'hero',
    'chassis',
  ]) {
    const reset = { ...helper }
    if (lock === 'operator') seat.crew = helper.slot
    if (lock === 'pinned') {
      helper.kind = 'archer'
      seat.pin = { ...CAMPS[0] }
    }
    if (lock === 'stun') helper.stun = 1
    if (lock === 'group') helper.group = 1
    if (lock === 'duty') helper.duty = { x: 3, y: 4 }
    if (lock === 'recovery') helper.recovering = true
    if (lock === 'air')
      helper.kind = Object.keys(TYPES).find((k) => TYPES[k as keyof typeof TYPES].air)! as typeof helper.kind
    if (lock === 'major') helper.kind = 'tank'
    if (lock === 'hero') game.heroes[0].slot = helper.slot
    if (lock === 'chassis') seat.assetSlot = helper.slot
    assert(!b.land.available(helper, undefined, true), lock)
    Object.assign(helper, reset)
    helper.recovering = false
    helper.duty = undefined
    seat.pin = null
    seat.crew = seat.assetSlot = game.heroes[0].slot = -1
  }
  spare.stun = 0
  tick(8)
  assert(yard.worker >= 0)
  const lost = units[yard.worker ? 0 : 1]
  lost.hp = 0
  tick(2)
  assert.equal(yard.worker, -1)
  assert.equal(yard.hp, 0)
  assert(!units.some((u) => u.duty))
  assert(!online(yard))
  assert.equal(serviceDelay(yard, true), 0)
})

test('a builder is faster after arrival and the ruined posts give no camp cover until completion', () => {
  const trial = (specialist: boolean) => {
    const { b, game, units, tick, injure, order, yard, fort } = prepared()
    injure(yard)
    injure(fort)
    tick(60 * 12)
    assert(b.exposed(0))
    const u = units[0]
    if (specialist) b.train(u, 'builder')
    for (const other of units.slice(1)) other.hp = 0
    Object.assign(u, { x: yard.x - 49, y: yard.y })
    order('mend', yard)
    tick(4)
    assert.equal(yard.worker, 0)
    assert.equal(yard.progress, 1)
    assert.equal(yard.hp, 0)
    assert(b.exposed(0))
    const start = game.tick
    while (game.tick < start + 600 && yard.hp === 0) tick(2)
    assert.equal(yard.hp, yard.max)
    assert(!b.exposed(0))
    return game.tick - start
  }
  const ordinary = trial(false),
    builder = trial(true)
  assert(ordinary > builder + 60)
  assert(ordinary >= 350 && ordinary <= 364)
  assert(builder >= 260 && builder <= 271)
})

test('authority requires the whole 12 s after danger and 20 s before any automatic producer work', () => {
  const { b, game, yard, injure, pass, tick, order, units } = prepared()
  injure(yard)
  pass()
  tick(60 * 12)
  assert.equal(serviceDelay(yard), 0)
  assert.equal(serviceDelay(yard, true), 8)
  tick(60 * 8 - 2)
  assert.equal(yard.worker, -1)
  tick(2)
  assert(yard.worker >= 0)
  const borrowed = units[yard.worker]
  const e = game.heroes[1],
    home = { x: e.x, y: e.y }
  Object.assign(e, { x: yard.x + 179, y: yard.y })
  tick(2)
  assert.equal(yard.worker, -1)
  assert(!borrowed.duty)
  assert.equal(yard.clear, 12)
  assert.equal(yard.hp, 0)
  order('mend', yard)
  tick(2)
  assert.equal(b.teams[0].note, 'unsafe')
  Object.assign(e, home)
  tick(10 * 60)
  // Uncommitted target, no contact damage. A siege mark resets the clock.
  b.zones.push({
    kind: 'shell',
    owner: 1,
    x: 1900,
    y: 1000,
    tx: yard.x,
    ty: yard.y,
    source: -1,
    radius: 57,
    left: 1,
    total: 1,
  })
  assert(!b.land.safety.safe(yard))
  b.zones.length = 0
  tick(60 * 12 - 2)
  assert.equal(yard.worker, -1)
  assert.equal(yard.hp, 0)
  tick(6)
  assert(yard.worker >= 0)
})

for (const s of SIDES)
  test('demolishing an offline producer cannot reset the siege timer · ' + s, () => {
    const { b, game, order, injure, tick, input, units } = prepared(s)
    const at = economicPoint(CAMPS[s], 0, true, s)
    const p = b.land.add(s, -1, 'barracks', at, true)
    const attacker = game.heroes[foe(s)]
    const home = { x: attacker.x, y: attacker.y }
    // Keep a single helper at home and the hostile commander alive. A full
    // home guard can displace the attacker or force a transfer far away.
    for (const u of units.slice(1)) u.hp = 0
    Object.assign(attacker, { x: p.x + (s ? 155 : -155), y: p.y, invuln: 30 })
    input({ order: 'hold' }, s)
    injure(p)
    tick(604)
    order('removePlot', p)
    tick(2)
    assert(p.vacant)
    const option = () => choices(b, s).find((q) => q.action === 'barracks' && q.target === -1)
    assert.equal(option()?.blocked, 'unsafe')
    order('barracks')
    tick(60 * 8)
    assert(attacker.hp && dist2(attacker, p) < 180 ** 2)
    assert(p.vacant && !b.has(s, 'barracks'))
    assert.equal(option()?.blocked, 'unsafe')
    Object.assign(attacker, home)
    tick(60 * 12 - 2)
    assert.equal(option()?.blocked, 'unsafe')
    tick(10)
    assert.equal(option()?.blocked, undefined)
    for (const u of units) Object.assign(u, at)
    order('barracks')
    tick(60 * 10)
    assert(b.has(s, 'barracks'))
  })

test('a safe first enclosure and tier improvement preserve the original circuit and damage', () => {
  const { b, seat, tick, order, injure } = prepared()
  b.land.add(0, -1, 'training', economicPoint(CAMPS[0], 3, true, 0), true)
  seat.points = MILESTONES[1]
  tick(60)
  const walls = () => b.buildings.filter((p) => p.owner === 0 && p.span !== undefined && !p.vacant)
  const gate = walls().find((p) => p.span === 0)!
  assert.equal(walls().length, layout(-1, 0)!.edges.length)
  assert.equal(gate.tier, 1)
  const first = gate.serial
  injure(gate, gate.max / 2)
  seat.points = MILESTONES[2]
  order('upgradeOn')
  tick(60 * 11)
  assert.equal(gate.tier, 1)
  tick(60 * 5)
  assert.equal(gate.tier, 2)
  assert.equal(gate.hp, Math.ceil(gate.max / 2))
  assert.equal(walls().find((p) => p.span === 0)?.serial, first)
  assert.equal(walls().length, layout(-1, 0)!.edges.length)
})

for (const i of SIDES)
  for (const retake of [false, true])
    test('a dismantled perimeter stays exposed through occupation · ' + i + ', retake=' + retake, () => {
      // Only surrender dismantles an entire circuit. Exercise both villages
      // and both directions of ownership change using the red army's surrender.
      const { b, game, tick, order, input, injure } = prepared(1)
      const site = b.sites[i],
        defender = retake ? 1 : 0,
        challenger = foe(defender)
      site.owner = 1
      const ring = layout(i, 1)!,
        gate = b.land.add(1, i, 'gate', ring.edges[0], true)
      const edge = ring.edges.filter((p) => !p.gate).sort((a, b) => dist2(gate, b) - dist2(gate, a))[0]
      for (const side of SIDES) {
        for (const u of b.units(side).slice(side === defender ? 1 : 0)) u.hp = 0
        input({ order: 'hold' }, side)
      }
      const worker = b.units(defender)[0]
      b.train(worker, 'builder')
      const h = game.heroes[challenger],
        home = { x: h.x, y: h.y }
      // Outside the town growth check, inside the far wall's danger zone.
      const offset = 150 / Math.sqrt(dist2(edge, site))
      Object.assign(h, {
        x: edge.x + (edge.x - site.x) * offset,
        y: edge.y + (edge.y - site.y) * offset,
        invuln: 90,
      })
      assert(dist2(h, site) > 345 ** 2 && dist2(h, gate) > 180 ** 2 && dist2(h, edge) < 180 ** 2)
      injure(gate)
      tick(600)
      order('removePlot', gate)
      tick(2)
      assert.equal(b.teams[1].note, 'changedSite')
      assert(!gate.vacant)
      b.land.surrender()
      assert(gate.vacant)
      b.land.occupy(i, 0)
      tick(450)
      if (retake) {
        b.land.occupy(i, 1)
        tick(450)
      }
      const blocked = () => b.teams[defender].maintenance.blocked?.[padId(i, 'gate')]
      const walls = () => b.buildings.filter((p) => p.site === i && p.span !== undefined && !p.vacant)
      assert.equal(site.owner, defender)
      assert.equal(blocked(), 12)
      assert.equal(Object.keys(b.teams[challenger].maintenance.blocked ?? {}).length, 0)
      // A real workshop can finish safely on the other side of the village.
      // Reaching wall rank must not bypass the demolished gate's safety clock.
      Object.assign(worker, economicPoint(site, 0, false, defender))
      input({ works: worksOrder(b, i, 'barracks') }, defender)
      tick(2)
      const post = b.buildings.find((p) => p.site === i && p.kind === 'barracks')!
      assert.equal(worker.duty, post)
      assert.equal(post.worker, worker.slot)
      tick(60 * 6)
      assert(online(post))
      assert(!worker.duty)
      site.prosperity = SETTLEMENTS[2] - 1
      tick(900)
      assert(site.prosperity >= SETTLEMENTS[2])
      assert.equal(walls().length, 0)
      assert.equal(blocked(), 12)
      Object.assign(h, home)
      tick(60 * 12 - 2)
      assert.equal(walls().length, 0)
      assert(blocked())
      tick(62)
      assert.equal(blocked(), undefined)
      assert.equal(walls().length, ring.edges.length)
      assert(walls().every((p) => p.owner === defender && online(p)))
      assert(walls().some((p) => p.kind === 'gate' && p.span === 0 && p.serial !== gate.serial))
    })

test('a borrowed soldier cannot retrain on a passive rescue and releases the job on transfer', () => {
  const { b, game, tick, fort, injure, pass, units } = prepared(0, rewardSeed)
  const wagon = b.sites.findIndex((p) => p.name === 'wagon')
  assert(wagon >= 0)
  for (const u of units.slice(7)) u.hp = 0
  // Keep the worker out of the home guard so only the live repair excludes
  // this warrior from the rescue. A free warrior must still become a rider.
  b.land.request(0, worksOrder(b, -1, 'expedition'))
  for (const v of units.slice(2, 7)) b.train(v, 'builder')
  const [worker, volunteer] = units
  b.train(volunteer, 'warrior')
  b.train(worker, 'warrior')
  injure(fort, 260)
  pass()
  tick(710)
  const { x, y } = b.sites[wagon]
  for (const v of units.slice(1, 7)) Object.assign(v, { x, y })
  Object.assign(worker, { x: fort.x, y: fort.y })
  tick(12)
  assert.equal(fort.worker, 0)
  assert.equal(worker.duty, fort)
  assert(!worker.guard)
  b.land.occupy(wagon, 0)
  assert.deepEqual(b.sites[wagon].rescue?.riders, [volunteer.serial])
  assert.equal(volunteer.kind, 'cavalry')
  assert.equal(worker.kind, 'warrior')
  const previous = fort.work
  const h = game.heroes[0]
  Object.assign(h, { x: worker.x, y: worker.y, hp: 0 })
  tick()
  assert.equal(h.slot, 0)
  assert(!worker.duty)
  assert.equal(fort.worker, -1)
  assert.equal(fort.work, previous)
  const f = packSeats(game).map(unpack)[0]
  assert.equal(f.basin!.buildings[b.buildings.indexOf(fort)].worker, -1)
})

test('blur disarms local modifications and retired X stamps cannot arm a replacement', () => {
  const { b, seat, game, input, tick, place } = prepared()
  const p = place(0),
    slot = b.buildings.indexOf(p)
  Object.assign(game.heroes[0], { x: p.x, y: p.y })
  input({ edit: slot, editSerial: p.serial! + 1 })
  tick(2)
  assert.equal(seat.editing, -1)
  input({ edit: slot, editSerial: p.serial })
  tick(2)
  assert.equal(seat.editing, slot)
  game.clearHeld(0)
  assert.equal(seat.editing, -1)
  input({ edit: slot, editSerial: p.serial })
  game.clearHeld(0)
  tick(2)
  assert.equal(seat.editing, -1)
  assert(!p.vacant)
})

test('demolition loops do not mint repeated worker credit or construction rewards', () => {
  const { b, seat, units, tick, order } = prepared()
  const pad = economicPoint(CAMPS[0], 0, true, 0)
  for (const u of units.slice(1)) u.hp = 0
  Object.assign(units[0], pad)
  for (let i = 0; i < 3; i++) {
    order('barracks')
    tick(60 * 8)
    const p = b.buildings.find((p) => p.kind === 'barracks' && !p.vacant)!
    assert(online(p))
    assert.equal(units[0].merit, 1)
    assert.equal(seat.exploits, 1)
    order('removePlot', p)
    tick(4)
    assert(p.vacant)
  }
  assert.equal([...b.awards[0]].filter((k) => k.startsWith('build')).length, 1)
})

test('a damaged bastion offers repair and upgrade independently and tier is never a free heal', () => {
  const { b, fort, seat, tick, order, injure } = prepared()
  seat.era = 1
  seat.points = 105
  injure(fort, 60)
  const rows = () =>
    choices(b, 0).filter((p) => p.target === b.buildings.indexOf(fort) && ['fort', 'mend'].includes(p.action))
  assert.deepEqual(
    rows().map((r) => r.action),
    ['mend', 'fort'],
  )
  order('fort', fort)
  tick(2)
  assert.equal(seat.note, 'repairFirst')
  assert.equal(fort.hp, fort.max - 60)
  assert.equal(fort.upgrade, null)
  tick(60 * 12)
  order('mend', fort)
  tick(60 * 12)
  assert.equal(fort.hp, fort.max)
  assert.equal(fort.kind, 'bastion')
  assert.equal(b.buildings.filter((p) => p.kind === 'wall').length, 0)
  order('fort', fort)
  tick(2)
  assert(fort.worker >= 0)
  injure(fort, 2)
  assert.equal(fort.worker, -1)
  assert.equal(fort.upgrade, null)
  assert.equal(fort.hp, fort.max - 2)
  tick(60 * 22)
  assert.equal(fort.kind, 'bastion')
  assert.equal(fort.hp, fort.max - 2)
})

test('an attacked far wall and a creature at the far edge interrupt repairs across the whole curtain', () => {
  const { b, seat, units, tick, order, injure, game, m } = prepared()
  const circuit = layout(-1, 0)!,
    p = b.land.add(0, -1, 'gate', circuit.edges[0], true)
  const count = b.buildings.length
  const far = b.buildings.filter((q) => q.span !== undefined).sort((a, c) => dist2(c, p) - dist2(a, p))[0]
  const edge = circuit.edges[far.span!]
  const end = { x: edge.a.x + edge.nx * 173, y: edge.a.y + edge.ny * 173 }
  assert(dist2(end, CAMPS[0]) > 180 ** 2 && dist2(end, p) > 180 ** 2)
  const max = p.max,
    level = p.tier
  injure(p)
  seat.points = MILESTONES[2]
  tick(60 * 12)
  assert(seat.era >= 2)
  order('mend', p)
  tick(8)
  assert(p.worker >= 0)
  const worker = units[p.worker]
  injure(far, 10)
  tick(2)
  assert(!worker.duty)
  assert.equal(p.worker, -1)
  assert.equal(p.hp, 0)
  assert(!solid(p))
  assert((p.clear ?? 0) > 11)
  tick(60 * 11)
  b.creatures.push({ ...m, ...end, hp: 20 })
  assert(!b.land.safety.safe(p))
  assert.equal(p.clear, 12)
  b.creatures.length = 0
  tick(60 * 11)
  assert(!solid(p))
  assert.equal(p.worker, -1)
  tick(60 * 30)
  assert.equal(p.hp, max)
  assert.equal(p.tier, level)
  assert.equal(far.hp, far.max - 10)
  assert.equal(b.buildings.length, count)
  assert.equal(b.buildings.filter((q) => q.span !== undefined).length, circuit.edges.length)
  assert.deepEqual(
    packSeats(game)
      .map(unpack)
      .map((f) => f.basin!.buildings.map((a) => a.hp)),
    [0, 1].map(() => b.buildings.map((a) => a.hp)),
  )
})

test('host rejects same-step lethal interference after the work clock but before collision returns', () => {
  const { b, units, order, fort, injure, tick, game } = prepared()
  injure(fort)
  tick(720)
  Object.assign(units[0], { x: fort.x - 45, y: fort.y })
  order('mend', fort)
  tick(4)
  assert.equal(fort.worker, 0)
  fort.work = 0.999
  game.tick += 2
  b.land.update()
  assert.equal(fort.work, 1)
  const old = { x: game.heroes[1].x, y: game.heroes[1].y }
  Object.assign(game.heroes[1], { x: fort.x + 179, y: fort.y })
  b.land.after()
  assert(!fort.hp && !solid(fort))
  assert.equal(fort.worker, -1)
  assert.equal(fort.clear, 12)
  Object.assign(game.heroes[1], old)
  tick(710)
  assert(!solid(fort))
  tick(1000)
  assert(solid(fort))
})

test('a mine is for the next original, never consumed by a restoration', () => {
  const { b, game, tick, order, injure, yard, units } = prepared(0, rewardSeed)
  const mine = b.sites.findIndex((p) => p.name === 'mine')
  assert(mine >= 0)
  b.land.occupy(mine, 0)
  assert.equal(b.land['bonus'][0], 1)
  injure(yard)
  tick(720)
  order('mend', yard)
  tick(60 * 14)
  assert.equal(yard.hp, yard.max)
  assert.equal(b.land['bonus'][0], 1)
  const point = economicPoint(CAMPS[0], 0, true, 0)
  Object.assign(units[0], point)
  order('barracks')
  tick(8)
  const recruit = b.buildings.find((p) => p.kind === 'barracks')!
  assert(recruit.progress > 0.5 && recruit.progress < 0.6)
  assert.equal(b.land['bonus'][0], 0)
  assert.equal(game.camps[0], 3000)
})

test('two destroyed works need independent restarts and cannot interrupt the civilization', () => {
  const { b, game, tick, seat, input, order, pass, injure } = prepared()
  order('barracks')
  tick(6)
  const p = b.buildings.find((p) => p.kind === 'barracks')!
  assert(p.worker >= 0)
  injure(p)
  seat.points = 106
  seat.era = 1
  order('training')
  tick(6)
  const q = b.buildings.find((p) => p.kind === 'training')!
  const assigned = q.worker
  input({ lineage: 'industry' })
  tick(2)
  assert.equal(seat.primary, 'industry')
  assert.equal(seat.phase, 1)
  assert.equal(q.worker, assigned)
  assert(q.worker >= 0)
  injure(q)
  pass()
  tick(1700)
  assert.equal(Object.keys(seat.maintenance.queue).length, 0)
  assert.equal(p.hp + q.hp, 0)
  const rows = choices(b, 0)
  assert.equal(rows.filter((p) => p.action === 'restart' && !p.blocked).length, 2)
  assert(rows.some((c) => c.action === 'restart' && c.target === b.buildings.indexOf(q)))
  order('mend', q)
  tick(2)
  assert.equal(q.worker, -1)
  for (const post of [p, q]) {
    order('restart', post)
    tick(8)
    assert(post.worker >= 0)
    assert.equal(post.hp, 0)
    assert(!online(post))
    assert(!solid(post))
  }
  assert.notEqual(p.worker, q.worker)
  assert.equal(b.units(0)[p.worker].duty, p)
  assert.equal(b.units(0)[q.worker].duty, q)
  tick(60 * 22)
  assert(online(p) && online(q))
  assert.equal(seat.phase, 1)
  assert.equal([...b.awards[0]].filter((k) => k.startsWith('build')).length, 2)
  const before = b.buildings.length
  injure(q)
  pass()
  tick(60 * 43)
  assert(online(q))
  assert.equal(seat.phase, 1)
  assert.equal(b.buildings.length, before)
  assert.equal([...b.awards[0]].filter((k) => k.startsWith('build')).length, 2)
  assert.equal(game.heroes[0].hp, 600)
})

test('occupation on the last tick, then recapture, void the original job and its receipts', () => {
  const { b, game, tick, place, pass, injure, seat, units } = prepared()
  const p = place(0),
    slot = b.buildings.indexOf(p)
  const request = worksOrder(b, 0, 'mend', slot)
  injure(p)
  pass()
  tick(1202)
  assert(p.worker >= 0)
  const worker = units[p.worker]
  Object.assign(worker, { x: p.x - 46, y: p.y })
  p.work = 0.9999
  game.tick += 2
  b.land.update()
  assert.equal(p.work, 1)
  b.land['occupy'](0, 1)
  b.land.after()
  assert.equal(p.owner, 1)
  assert.equal(p.hp, 0)
  assert(!worker.duty)
  assert.equal(seat.maintenance.queue[slot], undefined)
  game.tick += 6
  b.land['occupy'](0, 0)
  assert.notEqual(p.serial, request.serial)
  tick(60 * 24)
  b.land.request(0, request)
  assert.equal(seat.note, 'changedSite')
  b.land.request(0, { ...request, raised: b.sites[0].raisedAt! })
  assert.equal(seat.note, 'changedSite')
  assert.equal(p.worker, -1)
  assert.equal(p.hp, 0)
  pass()
  tick(60 * 25)
  assert(online(p))
})

test('new wire validates generation, status, policy and queue, and deduplicates a retried pass', () => {
  const { b, game, tick, yard, injure } = prepared()
  injure(yard)
  const cmd = { ...neutral(), works: worksOrder(b, -1, 'sweep') }
  const packet = { round: 1, tick: game.tick, life: game.heroes[0].life, id: 1, sample: 1, cmd }
  assert(game.receive(0, packet, cleanInput(cmd)))
  tick(2)
  game.receive(0, { ...packet, retry: true }, cleanInput(cmd))
  tick(2)
  assert.deepEqual(game.seats[0].ack.recent, [[1, packet.tick + 1, 'sweepQueued']])
  for (const bad of [NaN, -1, 0.1, 72001]) {
    assert.equal(cleanInput({ ...neutral(), project: { target: 0, action: 'foundry', raised: bad } }), null)
    assert.equal(
      cleanInput({
        ...neutral(),
        interact: true,
        expect: { action: 'mend', target: 0, serial: 1, raised: bad },
      }),
      null,
    )
  }
  const v = packSeats(game).map(unpack)[0].basin!
  assert(validBasin(v, 40))
  const invalid = (fn: (x: typeof v) => void) => {
    const x = structuredClone(v)
    fn(x)
    assert(!validBasin(x, 40))
  }
  invalid((x) => (x.teams[0].maintenance.queue[999] = 'first'))
  invalid((x) => (x.teams[0].maintenance.queue[0] = 'fake' as never))
  invalid((x) => (x.teams[0].maintenance.queue[2] = 'first'))
  invalid((x) => (x.teams[0].maintenance.auto = 1 as never))
  invalid((x) => (x.buildings[0].outage = 21))
  invalid((x) => (x.buildings[0].clear = 13))
  invalid((x) => (x.buildings[0].scar = 'yes' as never))
  const before = yard.hp
  for (const works of [
    { ...cmd.works, site: 0 },
    { ...cmd.works, slot: 0 },
    { ...cmd.works, serial: 1 },
    { ...cmd.works, raised: 1 },
  ]) {
    b.land.request(0, works)
    assert.equal(b.teams[0].note, 'changedSite')
  }
  assert.equal(yard.hp, before)
})

for (const s of SIDES)
  for (const sweep of [false, true]) {
    test(
      'a downgraded bastion regains its two wings only after the next deliberate Fort upgrade · ' +
        s +
        ' · ' +
        sweep,
      () => {
        const { b, game, units, order, seat, tick, input, pass } = prepared(s)
        const i = 4 + s,
          site = b.sites[i],
          e = foe(s)
        site.owner = e
        const post = b.land.add(e, i, 'bastion', { x: site.x + (s ? -148 : 148), y: site.y - 12 }, true)
        const foes = b.units(e)
        b.teams[e].era = 1
        b.teams[e].points = 110
        Object.assign(foes[0], { x: post.x + 40, y: post.y })
        input({ works: worksOrder(b, i, 'fort', b.buildings.indexOf(post)) }, e)
        tick(60 * 13)
        const wings = () =>
          b.buildings.filter((p) => p.site === i && p.kind === 'wall' && p.span === undefined && !p.vacant)
        const capacity = b.buildings.length
        assert.equal(wings().length, 2)
        for (const u of foes) Object.assign(u, CAMPS[e])
        for (const u of units) Object.assign(u, { x: site.x, y: site.y })
        Object.assign(game.heroes[s], { x: site.x, y: site.y })
        site.raising = s
        site.progress = 0.996
        tick(8)
        assert.equal(site.owner, s)
        assert.equal(post.kind, 'bastion')
        assert.equal(wings().length, 0)
        if (sweep) pass()
        tick(60 * 12 + 6)
        if (!sweep) order('mend', post)
        tick(60 * 17)
        assert(online(post))
        assert.equal(seat.era, 0)
        assert.equal(wings().length, 0)
        seat.era = 1
        seat.points = 110
        order('fort', post)
        tick(60 * 13)
        assert.equal(post.kind, 'fort')
        assert.equal(wings().length, 2)
        assert(wings().every((p) => p.owner === s && solid(p)))
        assert.equal(b.buildings.length, capacity)
      },
    )
  }

for (const s of SIDES)
  for (const built of [false, true]) {
    test(
      'a planned gate cannot close a far breach over an attacker after ' +
        (built ? 'demolition' : 'restart') +
        ' · ' +
        s,
      () => {
        const { b, game, seat, units, tick, order, injure, input } = prepared(s)
        const plan = layout(-1, s)!
        const root = b.land.add(s, -1, 'gate', plan.edges[0], built)
        const far = plan.edges.filter((e) => !e.gate).sort((a, c) => dist2(c, root) - dist2(a, root))[0]
        const breach = b.buildings.find((p) => p.owner === s && p.span === far.index)
        const workshop = built && b.land.add(s, -1, 'training', economicPoint(CAMPS[s], 3, true, s), true)
        const hostile = game.heroes[foe(s)],
          before = { x: hostile.x, y: hostile.y }
        Object.assign(hostile, { x: far.x, y: far.y, invuln: 45 })
        for (const u of units) Object.assign(u, { x: root.x + (s ? 25 : -25), y: root.y })
        injure(root)
        if (built) {
          assert(breach)
          injure(breach)
        }
        input({ order: 'hold' }, s)
        input({ order: 'hold' }, foe(s))
        tick(60 * 13)
        assert(dist2(hostile, root) > 400 ** 2)
        assert.equal(root.clear, 12)
        if (workshop) {
          // The circuit itself is no longer an editable plot. Demolish
          // the workshop beside the breach and request an actual repair.
          order('removePlot', root)
          tick(2)
          assert(!root.vacant)
          assert.equal(seat.note, 'changedSite')
          assert(dist2(hostile, workshop) < 180 ** 2)
          order('removePlot', workshop)
          tick(2)
          assert(workshop.vacant)
          order('mend', root)
        } else order('restart', root)
        tick(2)
        assert.equal(seat.note, 'unsafe')
        tick(60 * 19)
        assert.equal(root.worker, -1)
        assert.equal(root.clear, 12)
        assert(!solid(root))
        const standing = () => b.buildings.filter((p) => p.owner === s && p.span !== undefined && solid(p))
        if (built) {
          assert.equal(choices(b, s).find((p) => p.action === 'training' && p.target === -1)?.blocked, 'unsafe')
          assert(breach && !solid(breach))
          assert.equal(standing().length, plan.edges.length - 2)
        } else assert.equal(standing().length, 0)
        Object.assign(hostile, before)
        for (const u of b.units(foe(s))) Object.assign(u, before)
        input({ order: 'hold' }, foe(s))
        tick(60 * 12 + 4)
        if (built) {
          assert(breach)
          order('mend', root)
          tick(2)
          assert(root.worker >= 0)
          order('mend', breach)
          tick(2)
          assert(breach.worker >= 0 && breach.worker !== root.worker)
          assert.equal(units[breach.worker].duty, breach)
          assert.equal(units[root.worker].duty, root)
        } else order('restart', root)
        tick(60 * 23)
        assert(solid(root))
        assert.equal(standing().length, plan.edges.length)
      },
    )
  }

for (const s of SIDES)
  test('capture transfers a working plot, keeps civilizations independent and permits raids · ' + s, () => {
    const { b, game, tick, units, seat, input } = prepared(s)
    const e = foe(s),
      v = b.sites[s],
      foes = b.units(e)
    v.owner = s
    b.land.add(s, -1, 'gate', layout(-1, s)!.edges[0], true)
    Object.assign(seat, { primary: 'industry', phase: 1, era: 1, points: 110 })
    const p = b.land.add(s, s, 'barracks', economicPoint(v, 0, false, s), true)
    tick(6)
    assert(b.buildings.length >= 24)
    const serial = p.serial
    for (const u of foes) Object.assign(u, { x: v.x, y: v.y })
    v.raising = e
    v.progress = 0.996
    tick(8)
    assert.equal(p.site, s)
    assert.equal(p.owner, e)
    assert.notEqual(p.serial, serial)
    assert.equal(p.hp, 0)
    assert.equal(seat.primary, 'industry')
    assert.equal(b.teams[e].primary, null)
    assert(b.plots.at(p, 180, b.buildings).includes(p))
    Object.assign(game.heroes[s], { x: 1100, y: 1500 })
    Object.assign(game.heroes[e], { x: v.x, y: v.y })
    for (const u of units) Object.assign(u, { x: 1100, y: 1500 })
    input({ order: 'hold' }, s)
    input({ order: 'hold' }, e)
    tick(60 * 24)
    input({ works: worksOrder(b, s, 'mend', b.buildings.indexOf(p)) }, e)
    tick(2)
    assert(p.worker >= 0, b.teams[e].note ?? 'Expected a repair crew')
    tick(60 * 35)
    assert(online(p))
    const hostile = units[0]
    Object.assign(hostile, { x: p.x + 18, y: p.y, wait: 0, hp: 45, stun: 0, kind: 'warrior' })
    for (const u of foes) Object.assign(u, { x: 1100, y: 1500 })
    Object.assign(game.heroes[s], { x: p.x + 45, y: p.y - 100 })
    input({ order: 'hold' }, s)
    tick(30)
    assert(p.hp < p.max)
  })

for (const sweep of [true, false])
  test('long disable survives destruction until the last tick, pass=' + sweep, () => {
    const { b, tick, yard, injure, pass, order } = prepared()
    b.land.disable(yard, 21)
    injure(yard)
    assert.equal(yard.down, 21)
    if (sweep) pass()
    tick(60 * 20)
    if (!sweep) order('mend', yard)
    tick(58)
    assert(yard.down > 0)
    assert.equal(yard.worker, -1)
    assert.equal(yard.hp, 0)
    tick(2)
    assert.equal(yard.down, 0)
    if (!sweep) order('mend', yard)
    tick(6)
    assert(yard.worker >= 0)
  })

for (const s of SIDES)
  for (const k of ['training', 'barracks'] as const)
    test('a restored ' + k + ' publishes output on the exact completion tick · ' + s, () => {
      const { b, game, tick, seat, units, order, injure } = prepared(s)
      const p = b.land.add(s, -1, k, economicPoint(CAMPS[s], k === 'training' ? 3 : 0, true, s), true)
      tick(2)
      const output = () => (k === 'training' ? seat.cap - game.size : 1 - b.arms.armor(s, p))
      const full = output()
      assert(full > 0)
      const supply = k === 'training' ? 1 : 0
      assert.equal(seat.supply.active, supply)
      injure(p)
      tick(720)
      for (const u of units) Object.assign(u, { x: p.x, y: p.y })
      order('mend', p)
      for (let j = 0; j < 600 && !online(p); j++) {
        assert.equal(output(), 0)
        assert.equal(seat.supply.active, 0)
        tick(2)
      }
      assert(online(p))
      assert.equal(seat.completion?.at, game.tick)
      assert.equal(output(), full)
      assert.equal(seat.supply.active, supply)
      assert.equal(b.arms.sheltered(s, p), k === 'barracks')
      const frame = unpack(packSeats(game)[foe(s)])
      const copy = frame.basin!.teams[s]
      assert.equal(copy.supply.active, supply)
      if (k === 'training') assert.equal(copy.cap - game.size, full)
      const restored = frame.basin!.buildings[b.buildings.indexOf(p)]
      assert.equal(restored.kind, k)
      assert.equal(restored.owner, s)
      assert.equal(restored.hp, p.max)
      assert(online(restored))
    })
