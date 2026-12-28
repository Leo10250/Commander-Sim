import assert from 'node:assert/strict'
import test from 'node:test'
import { EVENTS, type EventReport } from '../src/game/content'
import { town } from '../src/game/map'
import { pack, packSeats, unpack } from '../src/game/wire'
import { language, zh } from '../src/i18n'
import { affectedSites, aftermathText } from '../src/view/aftermath'
import { field } from './fixture'

test('the end report counts actual conversions and bite clears on the victim bank regardless of rescue credit', (ctx) => {
  const previous = zh
  Object.defineProperty(globalThis, 'document', { value: { documentElement: {} }, configurable: true })
  ctx.after(() => {
    language(previous)
    Reflect.deleteProperty(globalThis, 'document')
  })
  const { game, b, left, right, blue, red, tick } = field()
  b.creatures = []
  b.wild.schedule('blood', 0)
  tick(2)
  const z = b.creatures.find((m) => m.kind === 'zombie')!
  for (const u of [left[1], right[1], right[2]]) b.wild.bite(u, z)
  b.wild.damage(z, 10, 0, true)
  assert.equal(blue.rescues, 3)
  assert.equal(red.rescues, 0)
  b.wild.bite(left[1], z)
  left[1].hp = 0
  game.fallen(left[1])
  b.wild.bite(left[2], z)
  assert.equal(b.bites.length, 1)
  for (const f of packSeats(game).map(unpack)) assert.equal(f.basin!.teams[0].aftermath, undefined)
  for (const m of b.creatures) if (m.kind === 'caller') b.wild.damage(m, 9999, 1)
  tick(120)
  assert.deepEqual(blue.aftermath, {
    name: 'blood',
    at: game.tick,
    shelters: 1,
    outages: 0,
    saved: 2,
    turned: 1,
  })
  assert.deepEqual(red.aftermath, { ...blue.aftermath, shelters: 0, saved: 2, turned: 0 })
  assert.equal(b.bites.length, 0)
  for (const f of packSeats(game).map(unpack)) {
    language(false)
    assert.match(aftermathText(f, 0), /During .*Bites cleared 2.*Turned 1/)
    language(true)
    assert.match(aftermathText(f, 1), /期间.*救回伤兵 2/)
    assert.doesNotMatch(aftermathText(f, 1), /丧尸/)
  }
})

test('reports include only newly sheltered places and newly interrupted services, with no player outage credited to the world', () => {
  const { game, b, blue, red, tick } = field(100)
  b.creatures = []
  b.sites[0].owner = 0
  const villages = b.sites.map((p, i) => ({ p, i })).filter(({ p, i }) => i > 0 && town(p))
  const { p, i } = villages.at(-1)!
  p.owner = 1
  b.wild.schedule('storm', 1)
  tick(10)
  const yard = (s: number) => b.buildings.find((x) => x.kind === 'yard' && x.owner === s)!
  b.land.disable(yard(0), 12)
  tick(50)
  assert(b.event?.active)
  assert(blue.evacuation)
  assert.equal(blue.aftermath, undefined)
  const post = b.land.add(0, 0, 'barracks', { x: 887, y: 840 }, true)
  b.land.hit(post, 99999, 1)
  const struck = b.land.add(1, i, 'barracks', { x: p.x + 50, y: p.y + 20 }, true)
  b.land.disable(struck, 3)
  b.land.disable(struck, 4)
  b.land.disable(yard(1), 10)
  tick(4)
  assert.equal(red.aftermath, undefined)
  for (const side of [0,1] as const) Object.assign(game.heroes[side], b.event!.points[side])
  tick(358)
  assert.deepEqual(blue.aftermath, {
    name: 'storm',
    at: game.tick,
    shelters: 2,
    outages: 0,
    saved: 0,
    turned: 0,
  })
  assert.equal(red.aftermath!.outages, 2)
  assert.deepEqual(affectedSites(red.aftermath!), [-1, i])
  tick(30)
  for (const f of packSeats(game).map(unpack)) {
    assert.deepEqual(f.basin!.teams[0].aftermath, blue.aftermath)
    assert.deepEqual(f.basin!.teams[1].aftermath, red.aftermath)
    assert.match(aftermathText(f, 1, true), /Sheltered at 2.*World interruptions 2/)
    assert.match(aftermathText(f, 0), /Ashwick/)
  }
})

test('a ward saves a bitten troop without granting a second personal rescue', () => {
  const { b, blue, hero, left, tick } = field()
  b.creatures = []
  b.wild.schedule('blood', 0)
  tick(2)
  const source = b.creatures.find((m) => m.kind === 'zombie')!
  const u = left[1]
  Object.assign(u, { x: hero.x, y: hero.y })
  b.wild.bite(u, source)
  assert.equal(b.bites.length, 1)
  blue.ward = 2
  tick(2)
  assert.equal(b.bites.length, 0)
  assert(u.hp > 0)
  assert.equal(blue.rescues, 0)
  for (const m of b.creatures) if (m.kind === 'caller') b.wild.damage(m, 9999, 0)
  tick(120)
  assert.equal(blue.aftermath!.saved, 1)
  assert.equal(blue.aftermath!.turned, 0)
})

test('one latest event per seat is replaced on completion and clears in a new battle', () => {
  for (const name of EVENTS) {
    const { game, b, blue, tick } = field()
    b.creatures = []
    b.wild.schedule(name, 0)
    tick(2)
    Object.assign(b.event!, { remaining: 0, left: 1 / 60 })
    tick(2)
    const first = blue.aftermath!
    assert.equal(first.name, name)
    assert(aftermathText(unpack(pack(game)), 0).length)
    b.wild.schedule('freeze', 0)
    tick(2)
    assert.equal(blue.aftermath, first)
    Object.assign(b.event!, { remaining: 0, left: 1 / 60 })
    tick(2)
    assert.equal(blue.aftermath!.name, 'freeze')
    assert(first.at < blue.aftermath!.at)
    assert.match(aftermathText(unpack(pack(game)), 0), /thawed/)
  }
  assert.equal(aftermathText(unpack(pack(field().game)), 1), '')
})

test('rejects invalid event times, shelter locations and impossible infection reports on resume', () => {
  const { blue, game, tick, b } = field()
  tick(4)
  const row: EventReport = { name: 'orcs', at: 4, shelters: 3, outages: 1, saved: 0, turned: 0 }
  blue.aftermath = row
  assert.deepEqual(unpack(pack(game)).basin!.teams[0].aftermath, row)
  for (const bad of [
    { name: 'invalid' },
    { at: 5 },
    { at: -1 },
    { outages: -1 },
    { outages: 1.01 },
    { saved: 1 },
    { turned: 1 },
    { name: 'blood', turned: 41 },
    { shelters: 2048 },
    { shelters: 2 << b.sites.findIndex((p) => !town(p)) },
  ]) {
    blue.aftermath = { ...row, ...bad } as EventReport
    assert.throws(() => unpack(pack(game)), /Bad frame/, JSON.stringify(bad))
  }
})
