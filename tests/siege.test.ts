import { test } from 'node:test'
import assert from 'node:assert/strict'
import { field } from './fixture'
import { economicPoint, landmarkPoint, isWater, structuresAt, choices } from '../src/game/map'
import { layout, edgeOf, inside, solid, flatDistance, portal, segmentHP } from '../src/game/rampart'
import { Button, CAMPS, neutral, SIDES, dist2, type Side } from '../src/game/model'
import { pack, unpack, cleanInput } from '../src/game/wire'
import { MAX_PACKET } from '../src/game/validate'
import { TYPES } from '../src/game/content'

function defended(s: Side = 0) {
  const f = field(40, {}, 'merchant')
  const { b, game, left, right, hero, rival } = f
  b.creatures = []
  game.army.reserves = [0, 0]
  for (const u of [...left, ...right]) u.hp = 0
  const circuit = layout(s, s)!
  const a = circuit.edges[0]
  b.sites[s].owner = s
  Object.assign(hero, { x: 212, y: 706 })
  Object.assign(rival, { x: 3100, y: 742 })
  const gate = b.land.add(s, s, 'gate', a, true)
  b.navigation.refresh()
  return { ...f, circuit, a, gate }
}

for (const s of SIDES) {
  test('all structures, gates and project slots fit the actual perimeter, side ' + s, () => {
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
      if (i === 2) continue
      for (let k = 0; k < 3; k++) {
        const p = landmarkPoint(anchor, s, i < 0, k)
        assert(inside(ring, p), 'project ' + i + '-' + k)
        assert(!ring.edges.some((e) => flatDistance(e, p) < 30 ** 2))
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

test('G scaffolds do not seal a breach before the worker arrives and completes the repair', () => {
  const { game, hero, left, b, a, gate, tick, input } = defended()
  b.land.hit(gate, 9999, 1)
  tick(570)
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
test('a failed or disallowed construction cannot mint a perimeter, even through the landmark channel', () => {
  const { input, b, tick } = field()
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
      assert.equal(structuresAt(b, s, i).length, 1)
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
  const { b, hero, rival, left, right, tick, game } = field()
  game.army.reserves = [0, 0]
  b.creatures = []
  for (const u of [...left, ...right]) u.hp = 0
  const ring = layout(2, 0)!
  b.sites[2].owner = 0
  b.land.add(0, 2, 'gate', ring.edges[0], true)
  Object.assign(hero, { x: 250, y: 700 })
  Object.assign(rival, { x: 1602, y: 189 })
  tick(370)
  assert(!inside(ring, rival))
  assert(!b.sites[2].contested)
  assert.equal(b.sites[2].owner, 0)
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
  Object.assign(rival, { order: 'charge', x: 3100, y: 760 })
  tick(100)
  assert(b.blocked(right[3], hero, 1))
  assert.equal(hero.hp, 600)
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
  const { b, hero, left, right, game, input, tick } = field()
  b.creatures = []
  for (const u of [...left, ...right]) u.hp = 0
  game.army.reserves = [0, 0]
  b.sites[2].owner = 0
  b.land.add(0, 2, 'gate', layout(2, 0)!.edges[0], true)
  const wall = b.buildings.find((w) => w.site === 2 && w.span === 6)!
  wall.hp -= 100
  Object.assign(hero, { x: 1660, y: 233 })
  Object.assign(left[0], { x: 905, y: 780, hp: 40 })
  tick(6)
  assert.equal(b.teams[0].focus?.action, 'mend')
  input({ interact: true })
  tick(3200)
  assert.equal(wall.hp, wall.max)
})

test('edits after seven rings use the full building index range and bad gate previews are rejected', () => {
  const { game, blue } = field(250)
  assert(cleanInput({ ...neutral(), edit: 106 }))
  assert(
    cleanInput({ ...neutral(), interact: true, expect: { action: 'removePlot', target: 0, replaces: 106 } }),
  )
  assert.equal(cleanInput({ ...neutral(), edit: 160 }), null)
  blue.focus = { action: 'gate', target: 3, x: 1660, y: 1550 }
  assert.throws(() => unpack(pack(game)), /Bad frame/)
})

for (const kind of ['warrior', 'ram'] as const)
  test(kind + ' uses a broken flank instead of battering the next gate', () => {
    const { b, game, hero, right, input, tick } = field()
    const ring = layout(-1, 0)!
    b.creatures = []
    Object.assign(hero, { x: CAMPS[0].x, y: 1370 })
    for (const v of b.units(0)) {
      v.x = CAMPS[0].x
      v.y += 430
    }
    b.land.add(0, -1, 'gate', ring.edges[0], true)
    const face = b.buildings.find((p) => p.span === 1)!
    b.land.hit(face, 9999, 1)
    b.navigation.refresh()
    const u = right[0]
    Object.assign(u, portal(ring.edges[1], -1, 135), { wait: 0, row: 0 })
    b.train(u, kind)
    assert(!b.navigation.cuts(u, CAMPS[0], 1))
    input({ order: 'charge' }, 1)
    for (let i = 0; i < 350 && !inside(ring, u); i++) tick()
    assert(inside(ring, u))
    assert.equal(game.outcome, null)
  })

test('all four project previews fit within the rampart even after the first two are occupied', () => {
  for (const s of SIDES)
    for (const i of [-1, 0, 1, 4, 5]) {
      const { b } = field()
      const ring = layout(i, s)!
      const t = b.teams[s]
      t.era = 3
      if (i >= 0) b.sites[i].owner = s
      b.land.add(s, i, 'gate', ring.edges[0], true)
      const options = () => choices(b, s).filter((v) => v.target === i)
      const first = options().find((v) => v.action === 'foundry')!
      b.land.add(s, i, 'foundry', first, true)
      t.phase = 1
      t.primary = 'industry'
      const second = options().find((v) => v.action === 'observatory')!
      b.land.add(s, i, 'observatory', second, true)
      t.phase = 2
      t.path = 'alien'
      const pads = [
        first,
        second,
        ...options().filter((v) => v.action === 'ferocity' || v.action === 'enchant'),
      ]
      assert.equal(pads.length, 4)
      for (const p of pads) {
        assert(inside(ring, p))
        assert(!ring.edges.some((e) => flatDistance(e, p) < 27 ** 2))
        assert(!pads.some((q) => p !== q && dist2(p, q) < 66 ** 2))
      }
    }
})
