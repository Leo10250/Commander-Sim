import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan, type Weapon } from '../src/game/content'
import { Button, CHARGE_PREVIEW, neutral } from '../src/game/model'
import { pack, unpackSolo } from '../src/game/wire'

function encounter(weapon: Weapon = 'sword') {
  const g = new Battle(40, 1, {
    seed: 351, growth: true, adventure: true, plans: [{ ...defaultPlan(), weapon }, defaultPlan()],
  }, true)
  const h = g.heroes[0]
  const step = (press: boolean, held: boolean) => {
    g.input(0, { ...neutral(), aim: 0, held: held ? Button.attack : 0, press: press ? Button.attack : 0 })
    g.advance()
  }
  return { g, h, step }
}

test('A second press within one simulation step ends the tap even when the button is still down', () => {
  const { h, step } = encounter()
  step(true, true)
  for (let i = 0; i < 4; i++) step(false, true)
  assert.equal(h.act, 'windup')
  assert.ok(h.time < CHARGE_PREVIEW)
  step(true, true)
  assert.equal(h.act, 'light')
  for (let i = 0; i < 55; i++) {
    step(i % 5 === 0, true)
    assert.notEqual(h.act, 'heavy')
    if (String(h.act) === 'windup') assert.ok(h.time < CHARGE_PREVIEW)
  }
})

test('Only a confirmed hit reports contact, once, with the original target and killing blow', () => {
  const { g, h, step } = encounter()
  step(true, false)
  for (let i = 0; i < 28; i++) step(false, false)
  assert.equal(unpackSolo(pack(g)).contacts, undefined)
  const victim = g.basin!.wild.roamer('chief', { x: h.x + 53, y: h.y }, 20)
  for (let i = 0; i < 52; i++) step(i === 0, true)
  const hits = unpackSolo(pack(g)).contacts
  assert.equal(hits?.length, 1)
  assert.equal(hits?.[0].id, victim.id)
  assert.equal(hits?.[0].force, 'heavy')
  assert.equal(hits?.[0].killed, true)
  assert.equal(unpackSolo(pack(g)).contacts, undefined)
})

test('Both bow releases use projectiles, with no melee sweep', () => {
  for (const hold of [false, true]) {
    const { g, h, step } = encounter('bow')
    g.basin!.wild.roamer('invader', { x: h.x + 175, y: h.y }, 250)
    for (let i = 0; i < (hold ? 52 : 9); i++) step(i === 0, hold)
    const f = unpackSolo(pack(g))
    assert.equal(f.contacts?.[0].force, 'arrow')
    assert.equal(f.releases.find(e => !e.side)?.variant, hold ? 'pierce' : 'arrow')
    assert.ok(!f.fx.some(e => !e.side && (e.kind === 'light' || e.kind === 'heavy')))
  }
})
