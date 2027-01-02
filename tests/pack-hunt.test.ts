import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { wildPlaces } from '../src/game/wilderness'
import type { WarCue, WarTarget } from '../src/game/war'

test('A conquered den sends riders that still howl, pounce and drag an isolated enemy', () => {
  const g = new Battle(40, 1, {
    seed: 351, growth: true, adventure: true, plans: [defaultPlan(), defaultPlan()],
  }, true)
  const b = g.basin!, h = g.heroes[0]
  const index = wildPlaces().findIndex(p => p.kind === 'lair')
  const den = wildPlaces()[index]
  const hunt = (prey: WarTarget, ally: boolean) => {
    const hp = prey.hp
    const seen = new Set<WarCue['kind']>()
    for (let i = 0; i < 180; i++) {
      g.advance()
      for (const c of b.journey!.war.cues) {
        if (c.ally !== ally || c.at !== g.tick) continue
        seen.add(c.kind)
        if (c.kind !== 'wolfDrag') continue
        assert.ok(seen.has('wolfHowl') && seen.has('wolfCrouch') && seen.has('wolfLeap'))
        assert.ok(prey.hp < hp)
        for (let j = 0; j < 6; j++) g.advance()
        const travel = (prey.x - c.x) * (c.tx - c.x) + (prey.y - c.y) * (c.ty - c.y)
        assert.ok(travel > 0, 'the prey moved along the pull')
        return
      }
    }
    assert.fail('the hunt never reached the drag')
  }

  Object.assign(h, { x: den.x - 181, y: den.y + 120, invuln: 0 })
  hunt(h, false)
  for (const m of b.wild.muster(index)) b.wild.damage(m, 3000, 0, true, true)
  Object.assign(h, { x: den.x, y: den.y })
  for (let i = 0; i < 240 && b.wilderness[index].trained < 4; i++) g.advance()
  assert.equal(b.wilderness[index].owner, 0)
  assert.equal(b.units(0).filter(u => u.hp && u.kind === 'wolfRider').length, 4)
  hunt(b.wild.roamer('raider', { x: den.x + 145, y: den.y }, 320), true)
})
