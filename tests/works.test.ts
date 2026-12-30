import test from 'node:test'
import assert from 'node:assert/strict'
import { field } from './fixture'
import { cleanInput, pack, unpack } from '../src/game/wire'
import { MID, dist2, foe, neutral } from '../src/game/model'
import { online, worksOrder, PIERS, structuresAt, producer } from '../src/game/map'
import { boardingRange, crossingPlan } from '../src/game/ferry'
import { reserved } from '../src/game/squads'
import { FERRY_TIME } from '../src/game/content'

test('B dispatches workers from the front, honors capacity and permits explicit substitution at full plots', () => {
  const { b, hero, tick, input, game } = field(40)
  b.creatures = []
  b.sites[0].owner = 0
  Object.assign(hero, { x: 1500, y: MID.y })
  const action = worksOrder(b, 0, 'barracks')
  const req = cleanInput({ ...neutral(), works: action })
  assert(req)
  input(req)
  tick(4)
  const [post] = structuresAt(b, 0, 0)
  assert.equal(post.kind, 'barracks')
  assert(post.worker >= 0)
  assert.equal(post.progress, 0)
  assert(dist2(hero, post) > 300 ** 2)
  const slot = b.buildings.indexOf(post)
  assert.equal(unpack(pack(game)).basin!.buildings[slot].serial, post.serial)
  input({ works: worksOrder(b, 0, 'range') })
  tick(4)
  assert.equal(structuresAt(b, 0, 0).length, 1)
  tick(60 * 24)
  assert(online(post))
  const swap = worksOrder(b, 0, 'tower', slot)
  input({ works: swap })
  tick(4)
  assert.equal(b.buildings[slot].kind, 'tower')
  assert.notEqual(b.buildings[slot].serial, swap.serial)
  input({ works: { ...swap, action: 'removePlot' } })
  tick(3)
  assert.equal(structuresAt(b, 0, 0).length, 1)
  input({ works: worksOrder(b, 0, 'removePlot', slot) })
  tick(3)
  assert.equal(structuresAt(b, 0, 0).length, 0)
})
test('remote builds reject loot, defenses, civilization choices, unavailable workshops and stale owners', () => {
  const { b, blue, left, hero, tick, input } = field(40)
  b.creatures = []
  const v = b.sites[0]
  v.owner = 0
  const stale = worksOrder(b, 0, 'barracks')
  v.raisedAt = 90
  for (const invalid of [
    { action: 'egg' },
    { action: 'foundry' },
    { action: 'salvage' },
    { action: 'yard' },
    { site: 10 },
    { raised: -1 },
    { serial: NaN },
    { slot: 160 },
  ])
    assert.equal(cleanInput({ ...neutral(), works: { ...stale, ...invalid } as typeof stale }), null)
  for (const conflict of [
    { order: 'charge' as const },
    { interact: true },
    { lineage: 'industry' as const },
    { project: { target: -1, action: 'foundry' as const } },
    { edit: -1 },
    { pin: true },
    { dispatch: true as const },
  ])
    assert.equal(cleanInput({ ...neutral(), works: stale, ...conflict }), null)
  input({ works: stale })
  tick(1)
  input({ works: worksOrder(b, 1, 'barracks') })
  tick(1)
  input({ works: worksOrder(b, 0, 'range') })
  tick(1)
  assert.equal(structuresAt(b, 0, 0).length, 0)
  assert.equal(structuresAt(b, 0, 1).length, 0)
  v.contested = true
  b.land.request(0, worksOrder(b, 0, 'tower'))
  assert.equal(structuresAt(b, 0, 0).length, 0)
  v.contested = false
  for (const u of left) u.hp = 0
  b.land.request(0, worksOrder(b, 0, 'training'))
  assert.equal(blue.note, 'noCrew')
  const mark = b.buildings.find(p => p.owner === 0 && p.kind === 'bastion')!
  b.land.request(0, worksOrder(b, mark.site, 'removePlot', b.buildings.indexOf(mark)))
  assert(mark.hp && !mark.vacant)
  left[0].hp = 22
  hero.hp = 0
  b.land.request(0, worksOrder(b, 0, 'training'))
  assert.equal(structuresAt(b, 0, 0).length, 0)
})
test('B shows real fort and castle dependencies and sends a repair crew after destruction', () => {
  const { b, blue, tick, input } = field(40)
  b.creatures = []
  const i = b.buildings.findIndex((p) => p.owner === 0 && p.kind === 'bastion'),
    post = b.buildings[i]
  const upgrade = () => input({ works: worksOrder(b, -1, 'fort', i) })
  upgrade()
  tick(4)
  assert.equal(post.upgrade, null)
  blue.era = 1
  blue.points = 103
  upgrade()
  tick(6)
  assert.equal(post.upgrade, 'fort')
  assert(post.worker >= 0)
  tick(60 * 14)
  assert.equal(post.kind, 'fort')
  input({ works: worksOrder(b, -1, 'castle', i) })
  tick(4)
  assert.equal(post.upgrade, null)
  blue.era = 2
  blue.points = 162
  input({ works: worksOrder(b, -1, 'castle', i) })
  tick(60 * 28)
  assert.equal(post.kind, 'castle')
  b.land.hit(post, 9999, 1, post)
  assert.equal(post.hp, 0)
  const repair = () => input({ works: worksOrder(b, -1, 'mend', i) })
  repair()
  tick(4)
  assert(!post.hp)
  tick(60 * 10)
  repair()
  tick()
  assert.equal(post.worker, -1)
  assert.equal(post.hp, 0)
  tick(60 * 2)
  repair()
  // Check the completed repair before a later wolf attack can damage the castle.
  for (let n = 0; n < 60 * 27 && !online(post); n++) tick()
  assert.equal(post.hp, 2740)
  assert(online(post))
})
for (const s of [0, 1] as const)
  test('a dock raid from the map gets troops to the other bank sooner than marching · ' + s, () => {
    const trials = ([false, true] as const).map((sail) => {
      const { b, tick, input, game } = field(100)
      const t = b.teams[s],
        units = b.units(s)
      b.sites[3].owner = s
      b.creatures = []
      // Isolate the crossing from a sleeping camp within reach of the west pier.
      for (const place of b.wilderness) place.guards = 0
      for (const [i, u] of units.entries())
        Object.assign(u, { x: PIERS[s].x + ((i % 10) - 5) * 15, y: PIERS[s].y + (Math.floor(i / 10) - 5) * 14 })
      const yard = b.buildings.find((p) => p.owner === foe(s) && p.kind === 'yard')!
      Object.assign(game.heroes[s], { x: yard.x, y: yard.y - 300 })
      assert(dist2(game.heroes[s], PIERS[s]) > 500 ** 2)
      const plan = crossingPlan(b, s, units, s, (u) => reserved(b, u))
      assert.equal(plan.party.length, 11)
      assert.equal(plan.reason, null)
      if (sail) input({ works: worksOrder(b, 3, 'sail') }, s)
      else input({ dispatch: { ...PIERS[foe(s)], share: 15 } }, s)
      let ticks = 0
      while (ticks < 60 * 28 && units.filter((u) => u.group && dist2(u, PIERS[foe(s)]) < 125 ** 2).length < 8) {
        tick(3)
        ticks += 3
      }
      assert(ticks < 60 * 28)
      if (sail) {
        const group = t.squads[0]!
        assert.equal(group.mission, 'raid')
        assert(producer(b.buildings[group.post].kind))
        assert.equal(t.sailing, 0)
        assert.equal(game.army.count(game.heroes[s]), 100)
        assert.equal(game.army.reserves[s], 50)
      }
      return ticks / 60
    })
    console.log('pier marching vs crossing seconds', trials)
    assert(trials[1] >= FERRY_TIME - 0.06 && trials[1] + 2 < trials[0])
  })
test('crossing waits for a real party, is interruptible and never carries a commander', () => {
  const { b, hero, tick, input, blue, left } = field(40)
  b.creatures = []
  b.sites[3].owner = 0
  const start = { x: hero.x, y: hero.y }
  const plan = worksOrder(b, 3, 'sail')
  input({ works: plan })
  tick(6 * 60)
  assert.equal(blue.sailing, 1)
  assert.equal(blue.ferry, 0)
  assert.equal(blue.squads.filter(Boolean).length, 1)
  input({ works: plan })
  tick(6)
  assert.equal(blue.squads.filter(Boolean).length, 1)
  for (const u of left) if (u.group) Object.assign(u, PIERS[0])
  tick(30)
  assert(blue.ferry > 0)
  b.sites[3].owner = 1
  tick(6)
  assert.equal(blue.sailing, 0)
  assert.equal(blue.squads[0]?.mission, 'return')
  assert(left.every((u) => u.x < MID.x))
  assert(dist2(hero, start) < 100 ** 2)
})

for (const s of [0, 1] as const)
  test('F at the captured flag uses our bank and a destroyed target leaves landing guards · ' + s, () => {
    const { b, game, tick, input } = field(100)
    b.creatures = []
    const ferry = b.sites[3],
      t = b.teams[s],
      troops = b.units(s)
    ferry.owner = s
    Object.assign(game.heroes[s], { x: ferry.x, y: ferry.y })
    for (const u of troops) Object.assign(u, PIERS[s])
    const yard = b.buildings.find((p) => p.owner === foe(s) && p.kind === 'yard')!
    Object.assign(troops.find((u) => u.guard)!, { x: yard.x, y: yard.y })
    input({ interact: true }, s)
    tick(8)
    assert.equal(t.sailing, 1)
    assert(t.ferry > 0)
    const order = t.squads[0]!
    assert.equal(order.x, PIERS[s].x)
    assert.equal(order.start, 11)
    const target = b.buildings[order.landingTarget!]
    assert(producer(target.kind))
    target.hp = 0
    tick(60 * FERRY_TIME + 5)
    assert.equal(t.sailing, 0)
    assert.equal(order.mission, 'guard')
    assert.equal(order.x, PIERS[foe(s)].x)
    assert.equal(order.post, -1)
    assert(dist2(game.heroes[s], ferry) < 30 ** 2)
    assert.equal(troops.filter((u) => u.group && u.x < MID.x === !!s).length, order.start)
  })

test('ferry stays idle when no eligible troop remains or the landing is contested', () => {
  const { b, blue, input, tick, left } = field(40)
  b.creatures = []
  b.sites[3].owner = 0
  b.sites[3].contested = true
  assert.equal(crossingPlan(b, 0, left).reason, 'contested')
  b.sites[3].contested = false
  for (const u of left) b.train(u, 'dragon')
  assert.equal(crossingPlan(b, 0, left).reason, 'empty')
  input({ works: worksOrder(b, 3, 'sail') })
  tick(4)
  assert.equal(blue.sailing, 0)
  assert(!blue.squads.some(Boolean))
})
for (const s of [0, 1] as const)
  test('a possessed pier guard counts once but never boards or invalidates a room frame · ' + s, () => {
    const { game, b, tick, input } = field(40)
    const u = b.units(s),
      team = b.teams[s],
      h = game.heroes[s]
    b.creatures = []
    b.sites[3].owner = s
    input({ dispatch: { ...PIERS[s], share: 15, slot: 1 } }, s)
    // Place the party before its first movement step can plan a detour around camp.
    tick(1)
    const guard = u.filter((p) => p.group === 1)
    assert.equal(u.filter((p) => p.hp && p.guard).length, 10)
    assert.equal(guard.length, 5)
    assert(guard.every((p) => !p.guard))
    guard.forEach((p, i) => Object.assign(p, { x: PIERS[s].x + 15 * i, y: PIERS[s].y }))
    Object.assign(h, PIERS[s], { hp: 0 })
    tick(2)
    const controlled = h.slot
    assert.equal(u[controlled].group, 1)
    assert.equal(u[controlled].hp, 0)
    const boarders = guard.filter((p) => p.slot !== controlled)
    assert.equal(boarders.length, 4)
    assert(boarders.every((p) => p.hp && !reserved(b, p)))
    input({ works: worksOrder(b, 3, 'sail') }, s)
    tick(2)
    const crossing = team.squads[0]!
    assert.equal(crossing.start, guard.length)
    assert.equal(crossing.left, guard.length)
    assert(team.ferry > 0)
    for (let n = 0; n < 600; n++) {
      const f = unpack(pack(game, s))
      assert.equal(f.heroes[s].slot, controlled)
      assert(f.heroes[s].x < MID.x === (s === 0))
      if (n === FERRY_TIME * 30) {
        assert.equal(team.sailing, 0)
        assert(boarders.every((p) => p.hp && dist2(p, PIERS[foe(s)]) < boardingRange ** 2))
      }
      tick(2)
    }
    assert(!team.sailing)
    assert(h.back)
  })
