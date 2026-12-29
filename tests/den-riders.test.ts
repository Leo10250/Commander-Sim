import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { fieldRoster, sendFieldOrder } from '../src/game/fieldCommand'
import { dist2 } from '../src/game/model'
import { wildPlaces } from '../src/game/wilderness'
import { pack, unpackSolo } from '../src/game/wire'

function opening() {
  const g = new Battle(40, 1, {
    seed: 351, growth: true, adventure: true, plans: [defaultPlan(), defaultPlan()],
  }, true)
  const b = g.basin!, h = g.heroes[0], j = b.journey!
  const index = wildPlaces().findIndex(p => p.kind === 'lair')
  const den = wildPlaces()[index], state = b.wilderness[index]
  const step = (n: number) => { for (let i = 0; i < n; i++) g.advance() }
  const capture = () => {
    Object.assign(h, { x: den.x, y: den.y })
    for (const m of b.wild.muster(index)) b.wild.damage(m, 3000, 0, true, true)
    for (let i = 0; i < 150 && state.owner < 0; i++) g.advance()
    assert.equal(state.owner, 0)
    assert.equal(state.trained, 0)
  }
  return { g, b, h, j, den, state, step, capture }
}

test('A den sends four new riders out in succession, leaving a veteran and their orders intact', () => {
  const { g, b, h, j, den, state, step, capture } = opening()
  j.join(den, 'shield')
  const veteran = b.units(0)[0]
  veteran.merit = 9
  sendFieldOrder(b, 0, [0], { ...den, mission:'guard', site:-1, post:-1 })
  capture()
  h.x += 430
  for (let i = 1; i <= 4; i++) {
    step(i === 1 ? 6 : 24)
    assert.equal(state.trained, i)
    assert.equal(j.followers, 1 + i)
    const rider = b.units(0)[i]
    assert.equal(rider.kind, 'wolfRider')
    assert.ok(dist2(rider, den) < 80 ** 2)
    assert.equal(rider.group, 0)
    assert.ok(fieldRoster(unpackSolo(pack(g)), 0).includes(i))
  }
  step(48)
  assert.equal(j.followers, 5)
  assert.equal(veteran.kind, 'shield')
  assert.equal(veteran.merit, 9)
  assert.equal(veteran.group, 1)
  assert.ok(j.schools.includes('wolfRider'))
})

test('The den keeps its remaining riders through a full army and coronation', () => {
  const { g, b, j, den, state, step, capture } = opening()
  const cap = b.fieldLimit(0)
  const road = b.frontier!.view
  for (const m of b.creatures) if (road.escape!.foes.includes(m.id)) b.wild.damage(m, 500, 0, false, true)
  step(6)
  const [friend] = road.fellowship!
  for (let i = j.followers; i < cap; i++) j.join(den, 'shield')
  capture()
  step(60)
  assert.equal(state.trained, 0)
  assert.equal(j.followers, cap)
  const units = b.units(0), stock = g.army.reserves[0]
  const wounded = units[friend.index], role = wounded.kind
  b.fight.hurt(wounded, 3000, den)
  step(6)
  assert.equal(state.trained, 0)
  assert.ok(friend.down && !wounded.hp)
  b.fight.hurt(units[2], 3000, den)
  step(6)
  assert.equal(state.trained, 1)
  assert.equal(units[2].kind, 'wolfRider')
  assert.equal(j.followers, cap - 1)
  j.founded = true
  b.raiseCamp(0)
  for (const u of units.slice(3, 6)) b.fight.hurt(u, 3000, den)
  step(72)
  assert.equal(state.trained, 4)
  assert.equal(wounded.kind, role)
  b.frontier!.roadsfolk!.cache(den)
  step(6)
  assert.ok(wounded.hp)
  assert.equal(j.followers, cap)
  assert.equal(g.army.reserves[0], stock)
  assert.equal(unpackSolo(pack(g)).armies[0].filter(u => u.hp && u.kind === 'wolfRider').length, 4)
})
