import assert from 'node:assert/strict'
import test from 'node:test'
import { field } from './fixture'
import { EVENTS, TYPES, type EventName } from '../src/game/content'
import { Button, MID, RETURN_TIME, dist2 } from '../src/game/model'
import { unpack, pack, packSeats } from '../src/game/wire'
import { layout } from '../src/game/rampart'
import { FROST, isWater } from '../src/game/map'

function outbreak(n: 40 | 100 = 40) {
  const f = field(n)
  f.b.creatures = []
  f.b.wild.schedule('blood', 0)
  f.tick(2)
  const zombie = f.b.creatures.find((a) => a.kind === 'zombie')!
  return { ...f, zombie }
}

test('a bite can spread on either side, disappears on bash and never rewards repeat conversion', () => {
  const { b, blue, left, right, zombie, tick, game } = outbreak()
  for (const u of [left[1], right[0]]) b.wild.bite(u, zombie)
  assert.equal(b.bites.length, 2)
  b.wild.damage(zombie, 10, 0, true)
  assert.equal(b.bites.length, 0)
  assert.equal(blue.rescues, 2)
  assert.equal(blue.points, 0)
  b.wild.bite(left[1], zombie)
  b.wild.bite(left[1], zombie)
  const before = b.creatures.filter((m) => m.kind === 'zombie').length
  left[1].hp = 0
  game.fallen(left[1])
  // Inspect before the new zombie's first action, when it can bite again.
  assert.equal(b.creatures.filter((m) => m.kind === 'zombie').length, before + 1)
  assert.equal(b.bites.length, 0)
  assert.equal(game.army.count(game.heroes[0]), 39)
  assert.equal(game.army.reserves[0], 20)
  const newZombie = b.creatures.at(-1)!
  b.wild.bite(right[3], newZombie)
  assert.equal(b.bites[0].side, 1)
  tick(2)
  assert(!b.bites.some(q=>q.side===0 && q.slot===1))
})

test('infection of a possessed soldier transfers control without resetting the timer', () => {
  const { b, zombie, left, hero, tick, game } = outbreak()
  Object.assign(left[0], { x: hero.x, y: hero.y })
  b.wild.bite(left[0], zombie)
  hero.hp = 0
  tick(1)
  assert.equal(hero.slot, 0)
  tick(60 * 6 + 6)
  assert.equal(b.bites.length, 0)
  assert(hero.slot > 0)
  assert(hero.back < RETURN_TIME - 6)
  assert.equal(game.army.count(hero), 39)
  assert.equal(left[0].hp, 0)
  assert.equal(zombie.kind, 'zombie')
})

test('infection has a hard cap, and dawn clears pending marks without refunding dead slots', () => {
  const { b, left, game, tick, zombie } = outbreak()
  const opposite = b.creatures.find((m) => m.kind === 'zombie' && m.x > MID.x)!
  for (const u of left.slice(0, 25)) {
    b.wild.bite(u, u.slot < 12 ? zombie : opposite)
    u.hp = 0
    game.fallen(u)
  }
  assert.equal(b.creatures.filter((m) => m.kind === 'zombie').length, 58)
  b.wild.bite(left[30], zombie)
  assert.equal(b.bites.length, 0)
  b.wild.damage(zombie, 1000, 0, true)
  b.wild.bite(left[30], b.creatures.find((m) => m.hp && m.kind === 'zombie')!)
  for (const m of b.creatures) if (m.kind === 'caller') b.wild.damage(m, 9999, 0)
  tick(120)
  assert.equal(b.bites.length, 0)
  assert.equal(b.event, null)
  assert.equal(game.army.count(game.heroes[0]), 15)
})

test('bash the volley caller to cancel the locked circle, or move to avoid the hit', () => {
  for (const outcome of ['bash', 'move', 'hit']) {
    const { b, hero, right, rival, game, input, tick } = field()
    b.creatures = []
    const caller = right[1]
    Object.assign(caller, { x: hero.x + 45, y: hero.y })
    b.train(caller, 'archer')
    caller.wait = 1.4 // The live volley sets the same delay on the archer's next normal shot.
    assert(b.fight.warn('volley', 1, caller, hero, 65, 1, 22, caller))
    const initial = hero.hp
    if (outcome === 'bash') input({ aim: 0, press: Button.bash })
    if (outcome === 'move') input({ dy: 1 })
    rival.x = 3000
    // Separate the rest of the army to isolate the one telegraph.
    for (const u of b.units(0)) u.stun = 4
    tick(60)
    assert(!b.zones.some((z) => z.kind === 'volley'))
    if (outcome === 'hit') assert.equal(hero.hp, initial - 53)
    else assert.equal(hero.hp, initial)
    assert.equal(game.outcome, null)
  }
})

test('only ground soldiers expose a camp and occupied armor takes a full soldier slot', () => {
  const { b, game, hero, left, tick } = field()
  for (const u of left) u.hp = 0
  left[0].hp = 48
  b.train(left[0], 'dragon')
  hero.hp = 0
  tick(2)
  assert.equal(hero.act, 'dead')
  assert.equal(b.onGround(0), 0)
  assert.equal(game.exposed[0], true)
  assert.equal(game.army.count(hero), 1)
  assert.equal(game.outcome, null)
})

test('a fully disabled yard delays reinforcements, raiders cannot remove the last stronghold', () => {
  const { b } = field()
  const yard = b.buildings[0],
    post = b.buildings[1]
  b.land.disable(yard, 21)
  assert.equal(b.waveLimit(0), 4)
  b.land.hit(yard, 3000, -1)
  b.land.hit(post, 5000, -1)
  assert.equal(post.hp, 1)
  assert.equal(b.exposed(0), false)
})

test('river crossing opens and closes, returning troops to the bank on the thaw', () => {
  const { b, hero, left, tick } = field()
  b.wild.schedule('freeze', 0)
  tick(4)
  const position = { x: MID.x, y: FROST }
  Object.assign(hero, position)
  Object.assign(left[0], position)
  tick(2)
  assert.equal(b.freeze, true)
  assert(dist2(position, hero) < 4)
  for (const m of b.creatures) if (m.kind === 'raider') b.wild.damage(m, 9999, 0)
  tick(546)
  assert.equal(b.freeze, false)
  assert.equal(isWater(hero, false), false)
  assert.equal(isWater(left[0], false), false)
})

test('independent armies share warnings and every major event is reachable on the world clock', () => {
  const seen = new Set<EventName>()
  for (let i = 0; i < 145; i++) {
    const seed = (i * 2654435761) >>> 0
    const { b, game, blue, red, tick } = field(40, {}, undefined, seed)
    blue.points = 240
    tick(6)
    for (let second = 20; second < 90 && !b.event; second++) {
      game.tick = second * 60 - 2
      tick(2)
    }
    const first = b.event!
    assert(first)
    assert(!first.active)
    assert(first.left >= 6.9)
    seen.add(first.name)
    assert.notEqual(blue.era, red.era)
    const view = unpack(pack(game)).basin!
    assert.equal(view.event!.name, first.name)
    assert(view.teams[0].era > view.teams[1].era)
    let previous = first
    for (let second = game.tick / 60; second < 1160; second += 5) {
      if (b.event) {
        if (b.event !== previous) {
          seen.add(b.event.name)
          assert.notEqual(previous.name, b.event.name)
          previous = b.event
        }
        b.event.active = true
        b.event.left = 0.01
      }
      game.tick = second * 60 - 2
      tick(2)
    }
  }
  assert.deepEqual([...seen].sort(), [...EVENTS].sort())
})

test('all events start, update and round-trip with finite state', () => {
  for (const kind of EVENTS) {
    const { b, game, tick } = field(40)
    b.wild.schedule(kind, 0)
    tick(60 * 4)
    assert.equal(b.event?.name, kind)
    assert(b.event.active)
    const packet = pack(game)
    assert(packet.byteLength < 16384)
    const v = unpack(packet).basin!
    assert.equal(v.event!.name, kind)
    if (kind === 'merchant') assert(v.loot.some((l) => l.kind === 'relic'))
    if (kind === 'blood') assert(v.creatures.some((m) => m.kind === 'caller'))
    if (kind === 'orcs') assert(v.creatures.some((m) => m.kind === 'chief'))
    for (const m of v.creatures) assert(m.hp <= m.max && Number.isFinite(m.x + m.y))
    for (const u of b.units(0)) assert(u.hp <= TYPES[u.kind].hp)
  }
})
test('the two mirrored late callers retain a separate infection budget even at size 40', (t) => {
  for (const seed of [1, 2, 99, 321]) {
    const { game, b, tick } = field(40, {}, undefined, seed)
    game.tick = 480 * 60
    b.creatures = []
    // A pass ambush can kill both stationary targets before the first
    // spell lands. Isolate the callers from freshly awakened patrols too.
    t.mock.method(b.wild.frontier, 'advance', () => {})
    b.wild.schedule('blood', 0)
    for (const side of [0, 1] as const) {
      for (const [i, u] of b.units(side).entries()) {
        u.stun = 6
        if (i > 1) u.hp = 0
        else {
          const front = b.event!.points[2+side]
          u.x = front.x + (side ? 1 : -1) * (218 + 16 * i)
          u.y = front.y
        }
      }
    }
    // Isolate the first spell. The new fast melee line otherwise reaches
    // the same targets before the telegraph resolves.
    tick(2)
    for (const m of b.creatures) if (m.kind==='zombie') b.wild['state'].get(m)!.stun=4
    tick(158)
    const sides = [0, 1].map((side) => b.bites.filter((q) => q.side === side).length)
    assert(sides[0] > 0)
    assert.equal(sides[0], sides[1])
    assert(b.bites.length + b.creatures.filter((m) => m.kind === 'zombie').length <= 58)
  }
})

test('the raised dead inherit the road of their attacker, and retreat even if a wall prevents escape', () => {
  const { b, right, tick, game } = field(100)
  b.creatures = []
  b.wild.schedule('blood', 0)
  tick(2)
  const source = b.creatures.find((m) => m.kind === 'zombie' && m.x < MID.x)!
  const caller = b.creatures.find((m) => m.kind === 'caller' && m.x < MID.x)!
  const v = right[5]
  Object.assign(v, { x: 900, y: 600 })
  b.wild.bite(v, source)
  assert.equal(b.bites.length, 1)
  v.hp = 0
  game.fallen(v)
  const convert = b.creatures.at(-1)!
  assert.equal(convert.kind, 'zombie')
  b.sites[0].owner = 0
  b.land.add(0, 0, 'gate', layout(0, 0)!.edges[0], true)
  b.wild.damage(caller, 9999, 1)
  tick(233)
  assert(!b.creatures.includes(convert))
})

test('a late grave caller at spell range cannot turn a defender through the north wall', () => {
  const { b, tick, game, left } = field(100)
  game.tick = 480 * 60
  b.creatures = []
  b.wild.schedule('blood', 0)
  tick(2)
  const source = b.creatures.find((m) => m.kind === 'caller' && m.x < MID.x)!
  const center = b.sites[0]
  Object.assign(source, { x: center.x - 5, y: center.y - 364 })
  b.wild['state'].get(source)!.home = { x: source.x, y: source.y }
  b.creatures = [source]
  for (const s of [0, 1] as const) for (const u of b.units(s)) u.hp = 0
  b.sites[0].owner = 0
  b.land.add(0, 0, 'gate', layout(0, 0)!.edges[0], true)
  const u = left[0]
  Object.assign(u, { x: center.x - 5, y: center.y - 210, hp: 48, stun: 6 })
  tick(115)
  assert.equal(u.hp, 48)
  assert.equal(b.bites.length, 0)
  assert(!b.creatures.some((m) => m.kind === 'zombie'))
  assert(b.buildings.some((p) => p.span !== undefined && p.hp < p.max))
})

test('no volcanic fire after the all-clear and no malformed event warnings on rejoin', () => {
  const { b, tick, game } = field(40, {}, undefined, 5)
  game.tick = 480 * 60
  b.creatures = []
  b.wild.schedule('eruption', 0)
  tick(2)
  const ev = b.event!
  const markers = ev.points
  ev.points = [{ x: 12345, y: 89 }]
  assert.throws(() => unpack(pack(game)), /Bad frame/)
  ev.points = markers
  for (const side of [0,1] as const) Object.assign(game.heroes[side], markers[side])
  tick(361)
  assert.equal(b.event, null)
  assert(!b.zones.some((z) => z.owner === -1))
})

test('outbreak warnings lock onto the busiest graveyard then track living callers', () => {
  const { b, left, game, tick } = field(40)
  b.creatures = []
  for (const u of left.slice(0, 8)) {
    Object.assign(u, { x: MID.x-440, y: MID.y+6, hp: 0 })
    game.fallen(u)
  }
  b.wild.schedule('blood', 1)
  const points = b.event!.points
  assert.deepEqual(points[0], { x: MID.x-440, y: MID.y-184 })
  assert.equal(points.length, 4)
  tick(60)
  assert(b.event!.active)
  assert(b.creatures.some((m) => m.kind === 'zombie' && dist2(m, points[0]) < 10 ** 2))
  const targets = unpack(pack(game)).basin!.event!.points
  assert.equal(targets.length, 4)
  for (const p of targets) assert(b.creatures.some(m => m.kind === 'caller' && dist2(m,p) < 8**2))
})
test('a retreat during an eruption takes soldiers out of danger for the rest of the warning', () => {
  const { game, b, tick, hero } = field(40)
  b.creatures = []
  b.wild.schedule('eruption', 1)
  const original = b.event!.points[0]
  assert.notEqual(original.x, hero.x)
  hero.y += 350
  tick(110)
  assert(b.event?.active)
  const lava = b.zones.filter((z) => z.kind === 'dive' && z.owner === -1)
  assert.equal(lava.length, 2)
  const at = { x: lava[0].tx, y: lava[0].ty }
  assert(dist2(at, hero) > 190 ** 2)
  assert(dist2(at, original) < 80 ** 2)
  assert(unpack(pack(game)).basin!.event?.active)
})
test('an outbreak cannot replace an endless chain of killed conversions', () => {
  const { b, left, game, zombie } = outbreak(100)
  for (const u of left.slice(0, 20)) {
    b.wild.bite(u, zombie)
    if (!b.bites.length) break
    u.hp = 0
    game.fallen(u)
    b.wild.damage(b.creatures.at(-1)!, 9999, 1)
  }
  assert.equal(game.army.count(game.heroes[0]), 88)
  b.wild.bite(left[21], zombie)
  assert.equal(b.bites.length, 0)
  b.wild.bite(left[22], b.creatures.find((m) => m.kind === 'zombie' && m.hp && m.x > MID.x)!)
  assert.equal(b.bites.length, 1)
})

test('four outbreaks land at their warned points with independent callers and bounded loot', () => {
  for (const n of [40, 100, 250] as const) {
    const { b, tick, left, blue, game } = field(n)
    b.creatures = []
    b.wild.schedule('blood', 1, 1)
    const points = b.event!.points
    assert.equal(points.length, 4)
    for (const s of [0, 1]) assert((points[s].y - MID.y) * (points[s + 2].y - MID.y) < 0)
    tick(60)
    const mobs = b.creatures.filter((m) => m.kind === 'zombie')
    assert.equal(mobs.length, n === 40 ? 48 : n === 100 ? 100 : 200)
    const callers = b.creatures.filter((m) => m.kind === 'caller')
    assert.equal(callers.length, 4)
    assert(new Set(mobs.map((m) => [Math.round(m.x), Math.round(m.y)].join(','))).size === mobs.length)
    const local = points.map((p) => mobs.find((m) => dist2(m, p) < 12 ** 2)!)
    assert(local.every(Boolean))
    for (const i of [0, 2]) b.wild.bite(left[i], local[i])
    assert.equal(b.bites.length, 2)
    b.wild.damage(callers.find((m) => dist2(m, points[0]) < 90 ** 2)!, 10000, 0)
    assert.deepEqual(
      b.bites.map((q) => q.slot),
      [2],
    )
    const loot = b.loot.length
    tick(245)
    assert(!b.creatures.includes(local[0]))
    assert(b.creatures.includes(local[2]))
    const reward = blue.points
    b.wild.damage(callers.find((m) => m.x < MID.x && m.hp)!, 10000, 0)
    assert.equal(b.loot.length, loot)
    assert.equal(blue.points, reward)
    assert(unpack(pack(game)).basin!.event?.active)
  }
})

test('only a resolved parry breaks a bite when a zombie strikes a guarding commander', () => {
  for (const mode of ['front', 'rear', 'locked', 'invulnerable']) {
    const { b, zombie, hero, left, input, tick, blue } = outbreak()
    b.creatures = [zombie]
    b.wild.bite(left[1], zombie)
    Object.assign(hero, {
      x: 1200, y: 930, parry: mode === 'locked' ? 0.35 : 0, invuln: mode === 'invulnerable' ? 0.18 : 0,
    })
    Object.assign(zombie, { x: 1225, y: 930 })
    const mem = b.wild['state'].get(zombie)!
    mem.cool = 0.02
    b.wild['targets'].set(zombie, hero)
    input({ press: Button.block, held: Button.block, aim: mode === 'rear' ? Math.PI : 0 })
    tick(2)
    const parry = mode === 'front'
    assert.equal(blue.parries, Number(parry), mode)
    assert.equal(mem.stun > 0, parry, mode)
    assert.equal(blue.rescues, Number(parry), mode)
    assert.equal(b.bites.length, Number(!parry), mode)
    assert.equal(blue.renown, parry ? 5 : 0, mode)
    assert.equal(blue.horn, parry ? 35 : 0, mode)
    assert.equal(hero.hp, mode === 'rear' ? 582 : 600)
  }
})

test('a delayed caller kill credits direct and dispersed rescues to the catapult, even after return', () => {
  for (const returns of [true, false]) for (const dispersed of [false, true]) {
    const { game, b, hero, rival, left, input, tick, blue, zombie } = outbreak()
    const caller = b.creatures.find((m) => m.kind === 'caller')!
    b.creatures = [caller, zombie]
    const unit = left[0], start = { x: 1200, y: 930 }, target = { x: 1340, y: 930 }
    b.train(unit, 'catapult')
    Object.assign(unit, start, { wait: 0 })
    Object.assign(hero, start)
    Object.assign(caller, target, { hp: 1 })
    b.wild['state'].get(caller)!.home = target
    Object.assign(zombie, { x: 1240, y: 1420 })
    b.wild.bite(left[1], dispersed ? zombie : caller)
    b.earn(hero, 4)
    game.hitHero(hero, rival, 9000, 0, 'heavy')
    tick()
    input({ press: Button.attack, aim: 0, ground: target })
    tick(17)
    assert.equal(game.releases[0].variant, 'shell')
    if (returns) hero.back = 0.001
    tick(80)
    assert.equal(hero.slot, returns ? -1 : 0)
    assert.equal(b.bites.length, 1)
    tick(5)
    assert.equal(game.releases.at(-1)?.variant, 'impact')
    assert.equal(caller.hp, 0)
    assert.equal(b.bites.length, 0)
    assert.deepEqual([blue.rescues, unit.rescues, unit.merit], [1, 1, 5])
    assert.deepEqual([blue.renown, blue.horn, blue.mastery], [4, 28, 0])
    for (const frame of packSeats(game).map(unpack))
      assert.equal(frame.basin!.teams[0].promotions?.[0], undefined)
  }
})
