import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { Button, neutral } from '../src/game/model'
import { inFan } from '../src/game/regalia'

const adventure = () => new Battle(40, 1, {
  seed: 351, growth: true, adventure: true, plans: [defaultPlan(), defaultPlan()],
}, true)

test('Face the incoming fan and raise guard on the final beat to reflect it', () => {
  const game = adventure(), h = game.heroes[0], b = game.basin!, crown = b.journey!.regalia
  const king = b.creatures.find(m => m.id === crown.mob)!
  Object.assign(h, { x: crown.x + 150, y: crown.y, invuln: 0 })
  for (let i = 0; i < 6; i++) game.advance()
  const q = crown.volley!
  assert.ok(inFan(h,q))
  assert.ok(!inFan({ x: h.x, y: h.y + 250 },q))
  const hp = h.hp
  while (game.tick < q.at) {
    const held = q.at-game.tick <= 6 ? Button.block : 0
    game.input(0, { ...neutral(), aim: Math.PI, held })
    game.advance()
  }
  assert.equal(crown.reflected?.at, q.at)
  assert.equal(king.hp, king.max - 540)
  assert.equal(h.hp,hp)
})

test('The same Crown can pass from Veyr to the adventurer, to Nyx and back', () => {
  const game = adventure()
  const b = game.basin!, h = game.heroes[0], crown = b.journey!.regalia
  const bearer = () => b.creatures.find(m => m.id === crown.mob)!
  const wait = (ticks: number) => { for (let i = 0; i < ticks; i++) game.advance() }

  // Both contenders are within reach when the king falls.
  Object.assign(h, { x: crown.x + 36, y: crown.y })
  Object.assign(crown.rivalPosition!, { x: crown.x - 32, y: crown.y })
  b.wild.damage(bearer(), bearer().hp, 0, false, true)
  wait(12)
  assert.equal(crown.holder, 'you')
  assert.equal(b.teams[0].crown?.blades, 3)

  h.hp = 0
  wait(6)
  assert.equal(crown.holder, 'ground')
  assert.equal(crown.x, h.x)
  assert.equal(b.teams[0].crown, undefined)
  wait(90)
  assert.equal(crown.holder, 'rival')
  assert.equal(crown.name, 'Nyx')
  assert.ok(bearer().hp)

  wait(70)
  assert.ok(h.hp)
  Object.assign(h, { x: crown.x + 42, y: crown.y })
  b.wild.damage(bearer(), bearer().hp, 0, false, true)
  wait(12)
  assert.equal(crown.holder, 'you')
  assert.equal(crown.rivalPosition, undefined)
  assert.ok(b.teams[0].crown)
})
