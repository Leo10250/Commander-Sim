import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan, TYPES } from '../src/game/content'
import { HERO_HP } from '../src/game/model'
import { wildPlaces } from '../src/game/wilderness'
import { pack, unpackSolo } from '../src/game/wire'

test('Chest receipts show only actual gains and survive same-tick companion news', () => {
  const g = new Battle(40, 1, {
    seed: 351, adventure: true, growth: true, plans: [defaultPlan(), defaultPlan()],
  }, true)
  const b = g.basin!, h = g.heroes[0], team = b.teams[0], road = b.frontier!.view
  for (const m of b.creatures) if (road.escape!.foes.includes(m.id)) b.wild.damage(m, 500, 0, false, true)
  for (let i = 0; i < 11; i++) g.advance()
  const [aldric, mara] = road.fellowship!
  const guard = b.units(0)[aldric.index], archer = b.units(0)[mara.index]
  const [chest, next] = wildPlaces().filter(p => p.kind === 'cache')
  const { x, y } = chest
  Object.assign(h, { x, y, hp: HERO_HP - 17 })
  Object.assign(archer, { x, y, hp: TYPES[archer.kind].hp - 10 })
  b.fight.hurt(guard, 3000, h)
  team.horn = 94
  g.advance()
  const snapshot = () => unpackSolo(pack(g)).basin!
  assert.deepEqual(snapshot().journey!.supplies, {
    at: g.tick, x, y, hp: 17, horn: 6, points: 10, healed: [mara.name], revived: [aldric.name],
  })
  assert.equal(road.news?.type, 'return')
  assert.ok(guard.hp)
  assert.equal(archer.hp, TYPES[archer.kind].hp)
  Object.assign(h, { x: next.x, y: next.y })
  for (let i = 0; i < 6; i++) g.advance()
  assert.deepEqual(snapshot().journey!.supplies, {
    at: g.tick, x: next.x, y: next.y, hp: 0, horn: 0, points: 10, healed: [], revived: [],
  })
})

test('The rescued guards cast their own gifts, share a victory and teach their soldiers', () => {
  const g = new Battle(40, 1, {
    seed: 351, adventure: true, growth: true, plans: [defaultPlan(), defaultPlan()],
  }, true)
  const b = g.basin!, h = g.heroes[0], world = b.frontier!, road = world.view
  const tick = (n: number) => { for (let i = 0; i < n; i++) g.advance() }
  for (const m of b.creatures) if (road.escape!.foes.includes(m.id)) b.wild.damage(m, 500, 0, false, true)
  h.hp = 300
  const chief = b.wild.roamer('chief', { x: h.x + 135, y: h.y }, 800)
  tick(6)
  const [aldric, mara] = road.fellowship!
  assert.ok(aldric.gift === 'oath' && aldric.cast && h.hp > 300)
  assert.ok(mara.gift === 'volley' && mara.cast && chief.hp < chief.max)
  const guard = b.units(0)[aldric.index], serial = guard.serial
  b.fight.hurt(guard, 1000, chief)
  tick(6)
  assert.ok(aldric.down > g.tick)
  b.wild.damage(chief, 900, 0, false, true)
  tick(6)
  assert.ok(guard.hp && guard.serial === serial && !aldric.down)
  assert.equal(b.teams[0].muster!.losses, 0)
  assert.equal(aldric.rank, 1)
  assert.equal(mara.rank, 1)
  world.roadsfolk!.cache(h)
  assert.equal(b.journey!.followers, 2)

  // Give them two actual pupils and a seat. Captain training never creates
  // extra troops or spends a reinforcement to bring a wounded ally back.
  const town = world.towns[1]
  b.land.occupy(town.site, 0)
  b.journey!.seat = town.id
  for (let i = 0; i < 2; i++) b.journey!.join(h, 'shield')
  tick(110)
  assert.equal(mara.rank, 2)
  assert.equal(aldric.rank, 2)
  assert.deepEqual(b.units(0).slice(2, 4).map(u => u.kind), ['knight', 'horseBow'])
  assert.equal(b.teams[0].muster!.paid, 0)

  // Winning the field picks wounded captains up just like new recruits.
  const next = b.wild.roamer('chief', { x: h.x + 120, y: h.y }, 800)
  b.fight.hurt(guard, 1000, next)
  b.fight.hurt(b.units(0)[mara.index], 1000, next)
  tick(6)
  assert.ok(aldric.down && mara.down)
  b.wild.damage(next, 900, 0, false, true)
  tick(6)
  assert.ok(guard.hp && guard.serial === serial && !aldric.down && !mara.down)
  assert.equal(aldric.returned, mara.returned)
  assert.equal(road.news?.name, 'Aldric + Mara')
  assert.equal(aldric.trained, 1)
  assert.equal(b.teams[0].muster!.losses, 0)
  assert.equal(b.teams[0].muster!.paid, 0)
})
