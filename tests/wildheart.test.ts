import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'

test('Vesper’s flame can hatch the stolen egg, then Ember fights beside the thief', () => {
  const g = new Battle(40, 1, {
    seed: 351, growth: true, adventure: true, plans: [defaultPlan(), defaultPlan()],
  }, true)
  const b = g.basin!, h = g.heroes[0], dragon = b.journey!.dragon
  Object.assign(h, dragon.nest)
  for (let i = 0; i < 6; i++) g.advance()
  assert.equal(dragon.stage, 'carried')
  for (let i = 0; i < 720 && !dragon.ally; i++) g.advance()
  assert.ok(h.hp > 0)
  assert.ok(dragon.ally)
  assert.equal(dragon.heat, 1)
  const foe = b.wild.roamer('invader', { x: h.x + 110, y: h.y }, 120)
  for (let i = 0; i < 18; i++) g.advance()
  assert.ok(dragon.breath)
  assert.ok(foe.hp < foe.max)
})
