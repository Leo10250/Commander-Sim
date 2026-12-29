import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { dist2 } from '../src/game/model'
import { wildPlaces } from '../src/game/wilderness'

function opening() {
  const g = new Battle(40, 1, {
    seed: 351, growth: true, adventure: true, plans: [defaultPlan(), defaultPlan()],
  }, true)
  const b = g.basin!, h = g.heroes[0], j = b.journey!, world = b.frontier!
  const step = (n: number) => { for (let i = 0; i < n; i++) g.advance() }
  const clear = (i: number) => {
    const p = wildPlaces()[i]
    Object.assign(h, { x: p.x, y: p.y })
    for (const m of b.wild.muster(i)) b.wild.damage(m, 5000, 0, true, true)
    assert.equal(b.wilderness[i].guards, 0)
  }
  return { g, b, h, j, world, step, clear }
}

test('Pledging a stockade on its guard shift stops the horde and sends four new giants', () => {
  const { g, b, j, world, step, clear } = opening()
  const town = world.towns.find(t => t.orcs && t.rank >= 2)!
  const state = b.wilderness[town.wild]
  g.tick = (15 + town.id) * 60 - 6
  clear(town.wild)
  assert.ok(j.found())
  // The horde can muster before the town has synchronized with the flag.
  for (const t of world.towns) if (t !== town) t.orcs = false
  world.horde!.muster(b)
  for (let i = 1; i <= 4; i++) {
    step(i === 1 ? 6 : 24)
    assert.equal(town.owner, 0)
    assert.ok(!town.orcs)
    assert.equal(state.trained, i)
    assert.equal(town.recruits, i)
    assert.equal(j.followers, i)
    const giant = b.units(0)[i - 1]
    assert.equal(giant.kind, 'giant')
    assert.ok(dist2(giant, town) < 80 ** 2)
    assert.ok(!b.creatures.some(m => m.hp && dist2(m, town) < 230 ** 2))
  }
  assert.ok(!world.horde!.packs.some(a => a.from === town.id))
  assert.ok(j.schools.includes('orcHunter'))
})

test('An unclaimed orc town can replace its foot guards but not its slain chief', () => {
  const { g, b, world, clear } = opening()
  const town = world.towns.find(t => t.orcs && t.rank >= 2)!
  clear(town.wild)
  g.tick = (15 + town.id) * 60
  world.horde!.advance(b)
  const guards = b.creatures.filter(m => m.hp && dist2(m, town) < 130 ** 2)
  assert.deepEqual(guards.map(m => m.kind), ['invader'])
})

test('At capacity, a camp keeps its recruits through a change of hands without refitting the company', () => {
  const { b, j, world, step, clear } = opening()
  const town = world.towns[0], state = b.wilderness[town.wild]
  clear(town.wild)
  const cap = b.fieldLimit(0)
  for (let i = 0; i < cap - 1; i++) j.join(town, 'shield')
  const troops = b.units(0)
  troops[0].merit = 8
  assert.ok(j.found())
  step(90)
  assert.equal(j.followers, cap)
  assert.equal(state.trained, 1)
  state.owner = 1
  for (const u of troops.slice(1, 6)) b.fight.hurt(u, 3000, town)
  step(48)
  assert.equal(state.trained, 1)
  state.owner = 0
  step(90)
  assert.equal(state.trained, 4)
  assert.equal(town.recruits, 3)
  assert.equal(troops.filter(u => u.hp && u.kind === 'outrider').length, 4)
  state.owner = 1
  step(6)
  state.owner = 0
  step(180)
  assert.equal(town.recruits, 0)
  assert.equal(j.followers, cap - 2)
  assert.equal(troops[0].kind, 'shield')
  assert.equal(troops[0].merit, 8)
})

for (const kind of ['roost', 'caldera'] as const) {
  test(kind + ' releases fire drakes without taking a ground soldier away', () => {
    const { b, j, step, clear } = opening()
    const i = wildPlaces().findIndex(p => p.kind === kind)
    const p = wildPlaces()[i], state = b.wilderness[i], count = kind === 'roost' ? 2 : 4
    j.join(p, 'shield')
    clear(i)
    step(120)
    assert.equal(state.owner, 0)
    assert.ok(b.teams[0].relic)
    for (let n = 1; n <= count; n++) {
      step(n === 1 ? 6 : 24)
      assert.equal(state.trained, n)
      const drake = b.units(0)[n]
      assert.equal(drake.kind, 'fireDrake')
      assert.ok(dist2(drake, p) < 80 ** 2)
    }
    step(60)
    assert.equal(j.followers, count + 1)
    assert.equal(b.units(0)[0].kind, 'shield')
  })
}
