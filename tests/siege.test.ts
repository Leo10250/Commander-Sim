import { test } from 'node:test'
import assert from 'node:assert/strict'
import { field } from './fixture'
import { SITE_RADIUS, buildingRadius, economicPoint, isWater, structuresAt, choices } from '../src/game/map'
import { adopt } from '../src/game/lineage'
import { WALL_BODY, layout, edgeOf, inside, solid, flatDistance, portal, segmentHP } from '../src/game/rampart'
import { AXE, Button, CAMPS, neutral, SIDES, dist2, facing, inChop, type Side } from '../src/game/model'
import { pack, unpack, cleanInput } from '../src/game/wire'
import { MAX_PACKET } from '../src/game/validate'
import { TYPES, ECONOMY, isProject } from '../src/game/content'

function defended(s: Side = 0, site: number = s) {
  const f = field(40, {}, 'merchant')
  const { b, game, left, right } = f
  b.creatures = []
  game.army.reserves = [0, 0]
  for (const u of [...left, ...right]) u.hp = 0
  const circuit = layout(site, s)!
  const a = circuit.edges[0]
  if (site >= 0) b.sites[site].owner = s
  const gate = b.land.add(s, site, 'gate', a, true)
  b.navigation.refresh()
  return { ...f, circuit, a, gate }
}

function defendedKeep() {
  const f = defended(0, 2)
  const north = f.circuit.edges[6]
  const wall = f.b.buildings.find((p) => edgeOf(p) === north)!
  return { ...f, north, wall }
}

for (const s of SIDES) {
  test('all structures and gates fit the actual perimeter, side ' + s, () => {
    const { b } = field()
    for (const i of [-1, s, 4 + s, 2]) {
      const ring = layout(i, s)!
      const anchor = i < 0 ? CAMPS[s] : b.sites[i]
      const p = economicPoint(anchor, 5, i < 0, s)
      assert(dist2(p, ring.edges[0]) < 1)
      assert(ring.gates.length >= 2)
      assert(inside(ring, anchor))
      for (const e of ring.edges) {
        assert(!isWater(e, false))
        assert(e.len > 52)
      }
      for (const k of i === 2 ? [2] : [0, 1, 2, 3, 4]) {
        const point = economicPoint(anchor, k, i < 0, s)
        assert(inside(ring, point), 'economy ' + i + '-' + k)
        assert(!ring.edges.some((e) => flatDistance(e, point) < 27 ** 2))
      }
    }
  })
  test(
    'every gate and mid-wall blocks a hostile dash, friendly gates stay walkable, rubble opens now, side ' + s,
    () => {
      const f = defended(s),
        { b, circuit, gate, game } = f
      const e = s ? 0 : 1,
        attacker = game.heroes[e],
        friend = game.heroes[s]
      for (const edge of circuit.edges) {
        for (const n of [15.1, 22, 33, 51]) {
          Object.assign(attacker, portal(edge, -1, n), { dash: 0, stamina: 100, act: 'idle' })
          f.input({ dx: edge.nx, dy: edge.ny, press: Button.dash }, e)
          f.tick(14)
          assert(!inside(circuit, attacker), edge.index + ' ' + n)
          f.input({}, e)
        }
      }
      const door = circuit.edges[0]
      Object.assign(attacker, portal(door, -1, 240))
      Object.assign(friend, portal(door, -1, 45))
      f.input({ dx: door.nx, dy: door.ny, press: Button.dash }, s)
      f.tick(15)
      f.input({}, s)
      assert(inside(circuit, friend))
      b.land.hit(gate, 1e5, e)
      Object.assign(friend, CAMPS[s])
      Object.assign(attacker, portal(door, -1, 45), { dash: 0, act: 'idle', stamina: 100 })
      f.input({ dx: door.nx, dy: door.ny, press: Button.dash }, e)
      f.tick(15)
      assert(inside(circuit, attacker))
      assert.equal(b.buildings.filter((p) => p.span !== undefined && solid(p)).length, circuit.edges.length - 1)
    },
  )
}

test('F repairs do not seal a breach before the worker arrives and completes the repair', () => {
  const { game, hero, left, b, a, gate, tick, input } = defended()
  b.land.hit(gate, 9999, 1)
  tick(720)
  Object.assign(hero, a)
  Object.assign(left[0], portal(a, 1, 35), { hp: 45 })
  tick(12)
  assert.equal(b.teams[0].focus?.action, 'mend')
  input({ interact: true })
  tick(80)
  input({})
  assert.equal(gate.worker, 0)
  assert(!solid(gate))
  assert(!b.blocked(portal(a, -1, 45), portal(a, 1, 45), 1))
  tick(720)
  assert(solid(gate))
  assert(b.blocked(portal(a, -1, 45), portal(a, 1, 45), 1))
  assert.equal(
    unpack(pack(game)).basin!.buildings.filter((p) => p.span !== undefined).length,
    layout(0, 0)!.edges.length,
  )
})

test('actual ram damage and ordinary soldier damage differ, and archers cannot shoot through a curtain', () => {
  const damage = (kind: 'warrior' | 'ram' | 'archer') => {
    const { b, a, right, gate, hero, tick } = defended()
    const u = right[0]
    Object.assign(u, portal(a, -1, 29), { hp: 44, wait: 0, dir: Math.PI })
    Object.assign(hero, portal(a, 1, 53))
    if (kind !== 'warrior') b.train(u, kind)
    u.wait = 0
    tick(8)
    assert.equal(hero.hp, 600)
    return gate.max - gate.hp
  }
  const infantry = damage('warrior'),
    ram = damage('ram')
  assert(infantry > 0 && ram >= 10 * infantry)
  assert(damage('archer') > 0)
})
test('soldiers can use shell arcs or flight, but tanks stop at the actual closed gate', () => {
  for (const kind of ['tank', 'dragon', 'catapult'] as const) {
    const { b, a, right, gate, tick } = defended()
    const unit = right[0]
    Object.assign(unit, portal(a, -1, 73), { hp: 44, wait: 1, dir: Math.PI })
    b.train(unit, kind)
    const point = portal(a, 1, 70)
    const target = b.land.add(0, 0, 'barracks', point, true)
    assert(
      b.fight.warn(
        TYPES[kind].attack === 'charge' ? 'charge' : kind === 'dragon' ? 'dive' : 'shell',
        1,
        unit,
        point,
        kind === 'tank' ? 26 : 60,
        0.1,
        38,
        unit,
      ),
    )
    tick(10)
    if (kind === 'tank') {
      assert(unit.x >= gate.x + 14)
      assert(gate.hp < gate.max)
      assert.equal(target.hp, target.max)
    } else {
      if (kind === 'dragon') assert(unit.x < gate.x - 35)
      assert(target.hp < target.max)
    }
  }
})
test('neither a retired project command nor a forged civilization can mint a perimeter', () => {
  const { input, b, tick } = field()
  assert.equal(cleanInput({ ...neutral(), lineage: 'gate' as never }), null)
  assert.equal(cleanInput({ ...neutral(), project: { action: 'foundry', target: -1 } }), null)
  input({ project: { action: 'gate' as never, target: -1 } })
  tick(190)
  assert(!b.buildings.some((b) => b.span !== undefined))
  assert(!choices(b, 0).some((p) => p.action === 'gate' && p.target === 1))
})
test('seven simultaneous circuits fit a packet and unique indices cannot be forged', () => {
  const { game, b } = field(250)
  let count = 0
  for (const s of SIDES) {
    b.teams[s].era = 3
    for (const i of [-1, s, 4 + s, ...(s ? [] : [2])]) {
      if (i >= 0) b.sites[i].owner = s
      const plan = layout(i, s)!
      b.land.add(s, i, 'gate', plan.edges[0], true)
      count += plan.edges.length
      // Automatic defenses take no workshop slot, even with multiple gates.
      assert.equal(structuresAt(b, s, i).length, 0)
      const pad = choices(b, s).find((p) => p.target === i && p.action === 'tower')
      assert(pad && inside(plan, pad))
      const tower = b.land.add(s, i, 'tower', pad, true)
      assert.deepEqual(structuresAt(b, s, i), [tower])
    }
  }
  const frame = pack(game)
  assert(frame.byteLength < MAX_PACKET * 0.6)
  assert.equal(unpack(frame).basin!.buildings.filter((a) => a.span !== undefined).length, count)
  const post = b.buildings.find((p) => edgeOf(p)?.index === 1)!
  assert.equal(post.max, segmentHP(false, 3))
  post.x += 1
  assert.throws(() => unpack(pack(game)), /Bad frame/)
  post.x--
  b.buildings.push({ ...post })
  assert.throws(() => unpack(pack(game)), /Bad frame/)
})

test('a closed keep cannot be contested or taken by a lone commander outside the north wall', () => {
  const { b, rival, circuit, tick, north, wall } = defendedKeep()
  Object.assign(rival, portal(north, -1, WALL_BODY + 2))
  tick(370)
  assert(!inside(circuit, rival))
  assert(!isWater(rival, false) && dist2(rival, b.sites[2]) < SITE_RADIUS ** 2)
  assert(!b.sites[2].contested)
  assert.equal(b.sites[2].owner, 0)
  // The same position really can take the flag once the wall falls.
  b.land.hit(wall, 9999, 1)
  tick(12)
  assert(b.sites[2].contested)
  tick(360)
  assert.equal(b.sites[2].owner, 1)
})
test('a vehicle cannot push its own commander through the opposing gate', () => {
  const { b, rival, right, gate, circuit, input, tick } = defended()
  Object.assign(rival, { x: gate.x + 17, y: gate.y })
  Object.assign(right[0], { x: gate.x + 30, y: gate.y, hp: 44 })
  b.train(right[0], 'tank')
  input({ dx: -1 }, 1)
  tick(2)
  assert(!inside(circuit, rival))
  assert(rival.x >= gate.x + 14)
})
test('an oblique commander shot strikes the intersected section and axe cleaves respect walls', () => {
  const { b, hero, right, circuit, gate, rival, tick } = defended()
  const side = circuit.edges[1]
  Object.assign(rival, portal(circuit.edges[0], -1, 120), { weapon: 'bow', dir: Math.PI + 0.38 })
  b.fight.strike(rival, 'light', 100)
  assert(gate.hp < gate.max)
  Object.assign(hero, portal(side, 1, 25))
  Object.assign(right[3], portal(side, -1, 25), { hp: 48, wait: 0 })
  Object.assign(rival, CAMPS[1], { order: 'charge' })
  tick(100)
  assert(b.blocked(right[3], hero, 1))
  assert.equal(hero.hp, 600)
})
test('a committed axe cleave checks the wall again at impact', () => {
  for (const broken of [false, true]) {
    const { game, b, hero, left, right, circuit, tick } = defended()
    const side = circuit.edges[1]
    const wall = b.buildings.find((p) => edgeOf(p) === side)!
    const axe = right[3],
      soldier = left[0]
    Object.assign(hero, portal(side, 1, 25))
    b.enlist(axe, portal(side, -1, 25))
    b.enlist(soldier, portal(side, 1, 50))
    assert.equal(axe.kind, 'axe')
    axe.dir = facing(axe, hero)
    assert(inChop(axe, axe.dir, hero) && inChop(axe, axe.dir, soldier))
    // A closed wall prevents targeting, so start with a swing already in flight.
    game.army.chops[1] = { slot: axe.slot, dir: axe.dir, time: AXE.wind - 0.01 }
    if (broken) b.land.hit(wall, 9999, 1)
    assert.equal(b.blocked(axe, hero, 1), !broken)
    assert.equal(b.blocked(axe, soldier, 1), !broken)
    const hp = hero.hp,
      troopHp = soldier.hp
    tick(2)
    assert.equal(game.army.chops[1], null)
    assert.equal(axe.actionAt, game.tick)
    if (broken) {
      assert.equal(hero.hp, hp - AXE.damage)
      assert(soldier.hp < troopHp)
    } else {
      assert.equal(hero.hp, hp)
      assert.equal(soldier.hp, troopHp)
    }
  }
})
test('a newly repaired gate stops a pending tank hit as well as the vehicle', () => {
  const { b, a, right, hero, tick, gate } = defended()
  const u = right[0]
  Object.assign(u, portal(a, -1, 102), { hp: 45 })
  b.train(u, 'tank')
  Object.assign(hero, portal(a, 1, 70))
  gate.progress = 0.99
  assert(b.fight.warn('charge', 1, u, hero, 26, 0.32, 38, u))
  gate.progress = 1
  tick(21)
  assert.equal(hero.hp, 600)
  assert(gate.hp < gate.max)
  assert(u.x > gate.x)
})
test('worker repairs the center of the north wall of the keep from the far bank', () => {
  const { b, hero, left, circuit, input, tick, north, wall } = defendedKeep()
  // Wilderness guards can otherwise ambush the lone worker on the way from Ashwick.
  for (const place of b.wilderness) place.guards = 0
  wall.hp -= 100
  Object.assign(hero, portal(north, 1))
  const worker = left[0]
  b.enlist(worker, b.sites[0])
  tick(6)
  assert.equal(b.teams[0].focus?.action, 'mend')
  assert.equal(b.teams[0].focus?.target, b.buildings.indexOf(wall))
  input({ interact: true })
  tick(6)
  input({})
  assert.equal(wall.worker, worker.slot)
  assert(!inside(circuit, worker))
  for (let i = 6; i < 3200 && wall.hp < wall.max; i++) tick()
  assert.equal(wall.hp, wall.max)
  assert(inside(circuit, worker))
  assert(dist2(worker, wall) <= (buildingRadius(wall.kind) + 30) ** 2)
})

test('edits after seven rings use the full building index range and bad gate previews are rejected', () => {
  const { game, blue, b } = field(250)
  assert(cleanInput({ ...neutral(), edit: 106 }))
  assert(
    cleanInput({ ...neutral(), interact: true, expect: { action: 'removePlot', target: 0, replaces: 106 } }),
  )
  assert.equal(cleanInput({ ...neutral(), edit: 160 }), null)
  blue.focus = { action: 'gate', target: 3, x: b.sites[3].x, y: b.sites[3].y }
  assert.throws(() => unpack(pack(game)), /Bad frame/)
})

function attackFlank(kind: 'warrior' | 'ram', scout: boolean) {
  const f = defended(0, -1)
  const { b, hero, rival, right, circuit, input, tick } = f
  Object.assign(hero, portal(circuit.gates[1], 1, 65))
  // Before discovery Charge searches along the captain's latitude.
  // Scouting from the closed gate makes the actual camp the objective.
  assert.equal(b.teams[1].sightedAt, undefined)
  if (scout) Object.assign(rival, portal(circuit.edges[0], -1))
  tick(12)
  assert.equal(b.survey[1].live(CAMPS[0]), scout)
  assert.equal(b.teams[1].sightedAt !== undefined, scout)

  const flank = circuit.edges[1]
  const face = b.buildings.find((p) => edgeOf(p) === flank)!
  const start = portal(flank, -1, 135)
  const u = right[0]
  b.enlist(u, start)
  u.row = 0
  b.train(u, kind)
  assert.equal(u.kind, kind)
  assert(b.navigation.cuts(u, CAMPS[0], 1))
  b.land.hit(face, 9999, 1)
  b.navigation.refresh()
  assert(!b.navigation.cuts(u, CAMPS[0], 1))
  input({ order: 'charge' }, 1)
  return { ...f, u, flank, face, start }
}

test('a visible breach does not steer Charge toward an undiscovered camp', () => {
  const { b, u, face, start, rival, tick } = attackFlank('warrior', false)
  // The captain is south of this approach, but the hidden camp is north.
  assert(CAMPS[0].y < start.y && start.y < rival.y)
  tick(30)
  assert.equal(rival.order, 'charge')
  assert(b.survey[1].live(face))
  assert.equal(b.teams[1].sightedAt, undefined)
  assert(u.x < start.x && u.y > start.y)
})

for (const kind of ['warrior', 'ram'] as const)
  test(kind + ' uses a broken flank instead of battering the next gate', () => {
    const { game, rival, circuit, gate, tick, u, flank } = attackFlank(kind, true)
    for (let i = 0; i < 350 && !inside(circuit, u); i++) tick()
    assert.equal(rival.order, 'charge')
    assert(u.hp > 0 && inside(circuit, u))
    assert(flatDistance(flank, u) < WALL_BODY ** 2)
    assert.equal(gate.hp, gate.max)
    assert.equal(game.outcome, null)
  })

test('all economic previews stay within the rampart through three global choices', () => {
  for (const s of SIDES)
    for (const i of [-1, 0, 1, 2, 4, 5]) {
      const { b } = field()
      const ring = layout(i, s)!
      const t = b.teams[s]
      t.era = 3
      if (i >= 0) b.sites[i].owner = s
      b.land.add(s, i, 'gate', ring.edges[0], true)
      const options = () => choices(b, s).filter(v => v.target === i && ECONOMY.some(k => k === v.action))
      const pads = options()
      assert.deepEqual(
        pads.map((p) => p.action).sort(),
        i === 2 ? ['tower'] : ['barracks', 'smith', 'tower', 'training'],
      )
      for (const pick of ['industry', 'alien', 'enchant'] as const) {
        assert(adopt(t, pick, 1))
        assert.deepEqual(options(), pads)
        assert(!choices(b, s).some(p => isProject(p.action)))
      }
      for (const p of pads) {
        assert(!isWater(p, false))
        assert(inside(ring, p))
        assert(!ring.edges.some((e) => flatDistance(e, p) < 27 ** 2))
        assert(!pads.some((q) => p !== q && dist2(p, q) < 66 ** 2))
      }
    }
})
