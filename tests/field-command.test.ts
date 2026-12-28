import test from 'node:test'
import assert from 'node:assert/strict'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { fieldGoal, fieldRoster, sendFieldOrder } from '../src/game/fieldCommand'
import { dist2, neutral } from '../src/game/model'
import { FieldIntel } from '../src/game/vision'
import { thunderstep } from '../src/game/thunderstep'
import { pack, unpackSolo } from '../src/game/wire'

function opening() {
  const game = new Battle(40, 1, { seed: 351, growth: true, plans: [defaultPlan(), defaultPlan()] }, true)
  const intel = new FieldIntel()
  const frame = () => {
    const f = unpackSolo(pack(game))
    intel.project(f, 0)
    return f
  }
  return { game, b: game.basin!, frame }
}

test('Paused orders can split a company, reinforce the flag, and recall exact soldiers on one tick', () => {
  const { game, b, frame } = opening()
  const f = frame(), slots = fieldRoster(f, 0).slice(0, 8)
  const village = fieldGoal(f, 0, b.sites[0])
  assert.equal(village.site, 0)
  assert.equal(fieldGoal(f, 0, b.sites[1]).site, -1)
  assert.equal(sendFieldOrder(b, 0, slots, village), 1)
  assert.equal(sendFieldOrder(b, 0, slots.slice(0, 3), fieldGoal(frame(), 0, { x: 400, y: 400 })), 2)
  assert.equal(sendFieldOrder(b, 0, [slots[0]], village), 1)
  assert.deepEqual(frame().basin!.teams[0].squads.map(q => q?.left), [6, 2, undefined])
  assert.equal(sendFieldOrder(b, 0, slots.slice(1, 3), fieldGoal(frame(), 0, game.heroes[0])), 0)
  assert.equal(frame().basin!.teams[0].squads[1], null)
  assert.equal(game.tick, 0)
})

test('A lone sentry takes Ashwick with chain lightning and stays there while the commander leaves', () => {
  const { game, b, frame } = opening()
  const f = frame(), village = b.sites[0]
  const sentry = fieldRoster(f, 0).find(i => f.armies[0][i].guard)!
  assert.equal(sendFieldOrder(b, 0, [sentry], fieldGoal(f, 0, village)), 1)
  game.input(0, { ...neutral(), dx: Math.sign(game.heroes[0].x - village.x) })
  for (let i = 0; i < 60 * 21; i++) game.advance()
  const result = frame(), q = result.basin!.teams[0].squads[0]!
  assert.equal(village.owner, 0)
  assert.equal(q.mission, 'guard')
  assert.equal(q.banner?.strike?.chain.length, 2)
  assert.equal(result.armies[0][sentry].group, 1)
  assert.ok(dist2(game.heroes[0], village) > 900 ** 2)
  assert.ok(dist2(result.armies[0][sentry], village) < 112 ** 2)
  assert.ok(thunderstep(b, 1))
  assert.ok(dist2(game.heroes[0], village) < 112 ** 2)
  assert.equal(b.units(0)[sentry].group, 1)
  assert.equal(thunderstep(b, 1), false)
})
