import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { hasCamp } from '../src/game/map'
import { CAMP_RADIUS, CAMPS, dist2, neutral } from '../src/game/model'
import { routeKey } from '../src/game/routes'
import { deployTrial } from '../src/game/warTrial'
import { withEscorts } from './fieldParty'

for (const mode of ['shared', 'peace', 'war', 'founded', 'regular'] as const) {
  test('The starting square blocks movement only when it holds a real camp · ' + mode, () => {
    const game = new Battle(40, 1, {
      plans: [defaultPlan(), defaultPlan()], seed: 351, growth: true,
      ...(mode === 'regular' ? {} : { adventure: true, opening: true, expedition: true }),
      kingdoms: mode === 'peace' || mode === 'war' ? mode : undefined,
    }, true)
    const b = game.basin!
    if (mode === 'founded') {
      const key = routeKey(b)
      deployTrial(game, 'aldric')
      assert.notEqual(routeKey(b), key)
    }
    const solid = mode === 'founded' || mode === 'regular'
    if (!solid) withEscorts(game)
    assert.equal(hasCamp(b, 0), solid)
    assert.equal(hasCamp(b, 1), true)
    const hero = game.heroes[0], partner = game.partner, home = CAMPS[0]
    const soldier = b.units(0).find(u => u.hp && !u.guard)!
    assert.ok(soldier)
    if (mode !== 'regular') assert.ok(partner)
    Object.assign(hero, home, { x: home.x - 14 })
    if (partner) Object.assign(partner, home, { x: home.x + 14 })
    Object.assign(soldier, home, { y: home.y + 14 })
    game.input(0, neutral())
    for (let i = 0; i < 4; i++) game.advance()
    for (const unit of [hero, partner, soldier]) {
      if (!unit) continue
      const gap = Math.sqrt(dist2(home, unit))
      if (solid) assert.ok(gap >= CAMP_RADIUS + (unit === soldier ? 4 : 7) - .01)
      else assert.ok(gap < 40, 'An invisible structure pushed a unit away')
    }
  })
}
