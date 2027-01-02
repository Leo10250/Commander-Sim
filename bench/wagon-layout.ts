// Comparison only. Change the wagon and both sentries before the first tick.
// Preserve their random cooldowns, leash origin, mirrored offsets and IDs.
import assert from 'node:assert/strict'
import type { Battle } from '../src/game/battle'
import { makeSites } from '../src/game/map'
import { SIDES } from '../src/game/model'

export function wagonLayout(game: Battle, seed: number, crossing: boolean) {
  assert.equal(game.tick, 0)
  const b = game.basin!
  const next = makeSites(seed, false, crossing)
  assert.equal(next.filter(v => v.name === 'wagon').length, 2)
  for (const [i, v] of next.entries()) {
    const a = b.sites[i]
    assert.equal(a.name, v.name)
    if (v.name !== 'wagon') continue
    let n = 0
    for (const m of b.creatures) {
      const guard = b.wild['state'].get(m)
      if (guard?.site !== i) continue
      m.x += v.x - a.x
      m.y += v.y - a.y
      guard.home = { x: m.x, y: m.y }
      n++
    }
    assert.equal(n, 2)
    a.x = v.x
    a.y = v.y
  }
  for (const s of SIDES) b.expeditions.preview(s)
}
