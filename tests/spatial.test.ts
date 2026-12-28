import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Army } from '../src/game/army'
import { MID, SIDES, type Side } from '../src/game/model'
import { field } from './fixture'

function verify(army: Army, radius: number) {
  function query(side?: Side) {
    const result: [Side, number, number][] = []
    army.nearby(MID, radius, (u, d) => result.push([u.side, u.slot, d]), side)
    return result
  }
  const both = query()
  for (const s of SIDES)
    assert.deepEqual(query(s), both.filter(([side]) => side === s))
  return both
}

test('one-side lookups preserve the exact visit order in shared and empty cells', () => {
  const duel = new Army(0)
  assert.deepEqual(verify(duel, 180), [])
  for (const growth of [true, undefined] as const) {
    const { game, b, left, right } = field(40, {}, undefined, 377, growth)
    const army = game.army
    const slots = left.length
    for (const u of [...left, ...right]) {
      u.x = MID.x + (u.slot % 5) * 60
      u.y = MID.y - (u.slot % 3) * 72
      // Leave gaps in both lists, including slot zero.
      u.hp = u.slot === slots - 1 || (u.slot > 0 && u.slot % 7) ? 1 : 0
    }
    army.refreshRoster(b)
    assert(verify(army, 0).length > 0)
    assert(verify(army, 300).some(([, i]) => i === slots - 1))
    for (const u of left) u.hp = 0
    // Death after the grid linked and before another soldier looks.
    assert(verify(army, 180).every(([side]) => side === 1))
    army.refreshRoster(b)
    assert(verify(army, 300).every(([side]) => side === 1))
    for (const u of right) u.hp = 0
    left[0].hp = 1
    army.refreshRoster(b)
    assert.deepEqual(verify(army, 300), [[0, 0, 0]])
  }
})
