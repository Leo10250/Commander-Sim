import test from 'node:test'
import assert from 'node:assert/strict'
import { field } from './fixture'
import { atlas, configureWorld, CROSSINGS } from '../src/game/atlas'
import { isWater } from '../src/game/map'
import { CAMPS, MID, SIDES, dist2, type Vec } from '../src/game/model'
import { visibility } from '../src/game/vision'
import { matriarch, starfallCount, STARFALL_RADIUS, wildPlaces, type WildPlace, WILD_AGGRO, wildTier } from '../src/game/wilderness'
import { packSeats, unpack } from '../src/game/wire'

function move(v: Vec, p: Vec) {
  v.x = p.x
  v.y = p.y
}

function find(kind: WildPlace['kind']) {
  const i = wildPlaces().findIndex(p => p.kind === kind)
  assert(i >= 0)
  return { i, p: wildPlaces()[i] }
}

test('Every seed offers a safe start, guarded routes and a viable alternate ford', () => {
  const worlds = new Set<string>()
  for (let seed = 0; seed < 36; seed++) {
    const { game, b } = field(40, {}, undefined, seed)
    const places = wildPlaces()
    worlds.add(JSON.stringify(places))
    assert.equal(places.length, 42)
    assert.equal(places.length, b.wilderness.length)
    const guarded = places.filter((_, i) => b.wilderness[i].guards)
    assert.deepEqual([0,1,2,3,4].map(level => places.filter(p => wildTier[p.kind] === level).length), [20,12,5,3,2])
    assert(places.every(p => !isWater(p, false)))
    for (const s of SIDES) {
      const f = unpack(packSeats(game)[s])
      assert.equal(visibility(f, s, places[s]), 2)
      assert.equal(places[s].kind, 'cache')
      assert(guarded.every(p => dist2(p, CAMPS[s]) > 1299 ** 2 && dist2(p, atlas.sites[s]) > 804 ** 2))
      assert(guarded.every(p => dist2(p, CAMPS[s]) >= [0,1299,1860,2420,3100][wildTier[p.kind]] ** 2))
      assert(guarded.every(p => !visibility(f, s, p)))
    }
    const ambushed = CROSSINGS.filter(y => guarded.some(p =>
      Math.abs(p.x - MID.x) < 1060 && Math.abs(p.y - y) < 500))
    assert(ambushed.length >= 2 && ambushed.length < CROSSINGS.length)
    configureWorld(seed + 100)
    wildPlaces()
    configureWorld(seed)
    assert.deepEqual(wildPlaces(), places)
  }
  assert.equal(worlds.size, 36)
})

test('Contested finds reset the hold and only pay out once, including after reconnect', () => {
  const { game, b, hero, rival, blue, red, tick } = field()
  const { i, p } = find('cache'), state = b.wilderness[i]
  move(hero, p)
  tick(30)
  assert.equal(state.claim, 0)
  assert(state.progress > 0 && state.progress < 1)
  move(rival, { x: p.x + 82, y: p.y })
  tick(6)
  assert.equal(state.claim, -1)
  assert.equal(state.progress, 0)
  move(hero, CAMPS[0])
  tick(60)
  assert.equal(state.owner, 1)
  assert.equal(blue.points, 0)
  assert.equal(red.points, 10)
  assert.equal(red.horn, 50)
  assert.equal(state.trained, 0)
  for (const frame of packSeats(game).map(unpack)) assert.deepEqual(frame.basin!.wilderness![i], state)
  move(rival, CAMPS[1])
  move(hero, p)
  tick(90)
  assert.equal(state.owner, 1)
  assert.equal(blue.horn, 0)
  assert.equal(red.horn, 50)
})

test('A spring repeatedly restores only its owner inside the healing area', () => {
  const { b, hero, rival, tick } = field()
  const { i, p } = find('spring')
  move(hero, p)
  tick(120)
  assert.equal(b.wilderness[i].owner, 0)
  move(rival, { x: p.x + 158, y: p.y })
  hero.hp = rival.hp = 230
  tick(60)
  assert.equal(hero.hp, 286)
  assert.equal(rival.hp, 230)
  move(hero, CAMPS[0])
  tick(30)
  assert.equal(hero.hp, 286)
})

for (const [kind, role, count] of [
  ['camp', 'outrider', 4], ['lair', 'wolfRider', 4], ['stockade', 'giant', 4],
  ['roost', 'fireDrake', 2], ['caldera', 'fireDrake', 4],
] as const) {
  test(kind + ' defenders keep their wounds after retreat and require a separate claim for rewards', () => {
    const { b, game, hero, left, blue, tick } = field()
    const { i, p } = find(kind), state = b.wilderness[i]
    move(hero, p)
    tick(12)
    const pack = b.creatures.filter(m => dist2(m, p) < WILD_AGGRO ** 2)
    assert.equal(pack.length, state.guards)
    const final = pack.pop()!
    for (const m of pack) b.wild.damage(m, 10000, 0)
    b.wild.damage(final, 51, 0)
    move(hero, CAMPS[0])
    tick(282)
    assert(b.creatures.includes(final))
    assert.equal(final.hp, final.max - 51)
    assert.equal(state.guards, 1)
    move(hero, p)
    tick(90)
    assert.equal(state.progress, 0)
    b.wild.damage(final, 10000, 0)
    assert.equal(state.guards, 0)
    assert(!blue.relic)
    assert.equal(state.owner, -1)
    tick(120)
    assert.equal(state.owner, 0)
    assert.equal(state.trained, count)
    assert.equal(left.filter(u => u.kind === role).length, count)
    assert.equal(!!blue.relic, kind === 'roost' || kind === 'caldera')
    for (const frame of packSeats(game).map(unpack)) assert.deepEqual(frame.basin!.wilderness![i], state)
  })
}

test('A home barracks no longer multiplies expedition damage', () => {
  const { b, hero, left, tick } = field()
  const { p } = find('camp')
  move(hero, p)
  tick(12)
  const m = b.creatures.find(m => m.kind === 'raider')!
  const sentry = b.creatures.find(m => m.kind === 'guard')!
  b.wild.damage(m, 20, 0, false, true)
  assert.equal(m.hp, m.max - 20)
  const barracks = b.land.add(0, -1, 'barracks', CAMPS[0], true)
  b.wild.damage(m, 20, 0, false, true)
  b.wild.damage(m, 20, 0, false, false, left[0])
  assert.equal(m.hp, m.max - 60)
  b.wild.damage(sentry, 20, 0, false, true)
  assert.equal(sentry.hp, sentry.max - 20)
  barracks.down = 1
  b.wild.damage(m, 20, 0, false, true)
  assert.equal(m.hp, m.max - 80)
})

test('Starfall warns before the initial dive and a second time for the meteor ring', () => {
  const { b, hero, game, tick } = field(40, {}, undefined, 351, true)
  const { p } = find('caldera')
  move(hero, { x: p.x - 105, y: p.y })
  tick(18)
  const queen = b.creatures.find(m => matriarch(m.id))!
  assert(queen.max > 2000 && queen.kind === 'drake')
  const tell = b.zones.find(z => z.kind === 'dive' && z.source === -queen.id-2)!
  assert(tell.left > 0 && tell.radius > 150)
  assert(!b.zones.some(z => z.kind === 'spell'))
  tick(72)
  const strikes = unpack(packSeats(game)[0]).basin!.zones.filter(z => z.kind === 'spell')
  assert.equal(strikes.length, 5)
  for (const z of strikes) {
    assert.equal(z.radius, STARFALL_RADIUS)
    assert(z.left > 1 && z.owner === -1)
    assert(Math.abs(Math.hypot(z.tx - tell.tx, z.ty - tell.ty) - 196) < 1)
  }
})

test('Owned craters empower every horn against separate nearby groups without friendly fire', () => {
  for (const [owned, expected] of [[0, 0], [1, 3], [2, 5]]) {
    const { b, game, hero, left, right, blue } = field()
    let craters = 0
    wildPlaces().forEach((p, i) => {
      if (p.kind === 'caldera') b.wilderness[i].owner = craters++ < owned ? 0 : 1
    })
    move(hero, MID)
    const targets = right.slice(0, 5)
    targets.forEach((u, i) => {
      const a = i * 2 * Math.PI / 5
      move(u, { x: hero.x + Math.cos(a) * 212, y: hero.y + Math.sin(a) * 212 })
    })
    move(right[5], targets[0])
    move(right[6], { x: hero.x - 341, y: hero.y })
    move(left[0], targets[0])
    const before = right.map(u => u.hp), friendly = left[0].hp
    blue.horn = 100
    assert(b.horn(hero))
    const snapshot = unpack(packSeats(game)[0]).basin!
    assert.equal(starfallCount(snapshot.wilderness, 0), expected)
    const strikes = snapshot.zones.filter(z => z.kind === 'spell')
    assert.equal(strikes.length, expected)
    assert(strikes.every(z => z.owner === 0 && z.radius === STARFALL_RADIUS && z.left > 0))
    assert.equal(new Set(strikes.map(z => [z.tx, z.ty].join())).size, expected)
    assert.deepEqual(right.map(u => u.hp), before)
    // Let the warning resolve without moving the stationary formation.
    for (let n = 0; n < 24; n++) b.fight.update()
    assert.equal(targets.filter((u, i) => u.hp < before[i]).length, expected)
    assert.equal(right[6].hp, before[6])
    assert.equal(left[0].hp, friendly)
    blue.horn = 100
    assert(b.horn(hero))
    assert.equal(b.zones.filter(z => z.kind === 'spell').length, expected)
  }
})

test('An orc stockade has a chief whose slam forks into two delayed aftershocks', () => {
  const { b, hero, tick } = field(40, {}, undefined, 351, true)
  const { p } = find('stockade')
  move(hero, { x: p.x - 105, y: p.y })
  tick(18)
  const chief = b.creatures.find(m => m.kind === 'chief')!
  assert(b.zones.some(z => z.kind === 'slam' && z.source === -chief.id-2))
  tick(60)
  assert.equal(b.zones.filter(z => z.kind === 'slam' && z.source === -1 && z.left > 0).length, 2)
})

test('Blood Moon cannot erase a pack or count a pack member as one of its callers', () => {
  const { game, b, hero, tick } = field(250)
  b.wild.schedule('blood', 0)
  tick(2)
  const event = b.event!
  const callers = b.creatures.filter(m => m.kind === 'caller')
  for (const [i, p] of wildPlaces().entries()) {
    if (b.wilderness[i].guards) {
      move(hero, p)
      tick(6)
    }
  }
  move(hero, CAMPS[0])
  assert.equal(event.remaining, callers.length)
  assert(b.creatures.length > 300)
  for (const frame of packSeats(game).map(unpack)) assert.equal(frame.basin!.creatures.length, b.creatures.length)
  for (const caller of callers) b.wild.damage(caller, 10000, 1)
  tick(134)
  assert.equal(b.event, null)
  const pack = b.creatures.filter(m => m.kind === 'raider')
  assert.equal(pack.length, 24)
  assert(pack.every(m => m.hp > 500))
})
