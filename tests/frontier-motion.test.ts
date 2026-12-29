import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { pack, unpackSolo } from '../src/game/wire'
import { FrontierMotion, soldierPosition } from '../src/view/frontierMotion'

function adventure() {
  const g = new Battle(40, 1, {
    seed: 351, growth: true, adventure: true, plans: [defaultPlan(), defaultPlan()],
  }, true)
  const f = unpackSolo(pack(g))
  f.basin!.journey!.dragon.ally = { x: 100, y: 100, dir: 0 }
  return f
}

test('Frontier movement spans repeated snapshots, leaving combat geometry and simulation positions intact', () => {
  const motion = new FrontierMotion(), first = adventure()
  motion.accept(first, undefined, 0)
  const next = structuredClone(first), v = next.basin!, world = v.frontier!
  next.tick = 6
  v.journey!.dragon.ally!.x += 36
  v.journey!.dragon.strike = { x: 135, y: 150, radius: 100, at: 42 }
  const guard = world.folk![0], beast = v.creatures.find(m => m.id === world.horde!.mountain)!
  guard.y += 12
  beast.x += 24
  motion.accept(next, first, 100)
  assert.equal(motion.draw(next, 125, .75).basin!.journey!.dragon.ally!.x, 109)
  const repeated = structuredClone(next)
  repeated.tick = 8
  repeated.basin!.frontier!.folk!.reverse()
  motion.accept(repeated, next, 133)
  const halfway = motion.draw(repeated, 150, .5).basin!
  assert.equal(halfway.journey!.dragon.ally!.x, 118)
  assert.equal(halfway.frontier!.folk!.find(u => u.id === guard.id)!.y, guard.y - 6)
  assert.equal(halfway.creatures.find(m => m.id === beast.id)!.x, beast.x - 12)
  assert.deepEqual(halfway.journey!.dragon.strike, v.journey!.dragon.strike)
  assert.equal(repeated.basin!.journey!.dragon.ally!.x, 136)
  assert.equal(motion.draw(repeated, 220, 1).basin!.journey!.dragon.ally!.x, 136)
})

test('Companion badges follow army interpolation, and new bodies and teleports appear immediately', () => {
  const motion = new FrontierMotion(), f = adventure()
  f.armies[0][0].hp = 50
  f.basin!.frontier!.fellowship = [{ index: 0, gift: 'oath', name: 'Aldric', rank: 1, down: 0, trained: 0 }]
  motion.accept(f, undefined, 0)
  const next = structuredClone(f)
  next.tick = 2
  next.armies[0][0].x += 8
  next.basin!.journey!.dragon.ally!.x = 500
  motion.accept(next, f, 33)
  const pose = motion.draw(next, 41, .25)
  assert.equal(pose.armies[0][0].x, soldierPosition(next.armies[0][0], f.armies[0][0], .25).x)
  assert.equal(pose.basin!.journey!.dragon.ally!.x, 500)
  assert.equal(soldierPosition(next.armies[0][0], undefined, 0), next.armies[0][0])
})
