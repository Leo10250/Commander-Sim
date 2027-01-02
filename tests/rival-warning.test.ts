import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { foe, SIDES, type Frame } from '../src/game/model'
import { pack, unpackExpedition } from '../src/game/wire'
import type { Brush } from '../src/view/art'
import { escapeCue } from '../src/view/attackCue'
import { hostileWarnings } from '../src/view/basinFX'
import { protectedHere } from '../src/view/supportArt'

// A small footprint exercises the actual rim without baking a weapon sprite.
function dangerRings(f: Frame) {
  let red = 0
  const g = new Proxy({globalAlpha: 1} as Brush, {
    get(target, key) {
      if (key === 'stroke') return () => { if (target.strokeStyle === '#ff302a') red++ }
      return Reflect.get(target, key) ?? (() => {})
    },
  })
  hostileWarnings(g, f, 0, .6, true)
  return red
}

for (const kingdoms of [undefined, 'peace', 'war'] as const) for (const id of SIDES) {
  test(`${kingdoms ?? 'shared'} · captain ${id}’s slam and ward match both captains’ health and warnings`, () => {
    const game = new Battle(40, 1, {
      seed: 351, growth: true, adventure: true, opening: true, expedition: true, kingdoms,
      plans: [defaultPlan(), defaultPlan()],
    }, true)
    const b = game.basin!, source = game.captain(id), other = game.captain(foe(id))
    source.invuln = 0
    Object.assign(other, {x:source.x + 20, y:source.y, invuln:0})
    const ownHP = source.hp, otherHP = other.hp
    assert.ok(b.fight.warn('ward', 0, source, source, 100, 4, 0))
    assert.ok(b.fight.warn('slam', 0, source, source, 40, .03, 20))
    for (const seat of [id, foe(id)]) {
      const frame = game.asCaptain(seat, () => unpackExpedition(pack(game)))
      const slam = frame.basin!.zones.find(z => z.kind === 'slam')
      assert.ok(slam)
      assert.equal(slam.captain, id)
      const exposed = kingdoms === 'war' && seat !== id
      assert.equal(escapeCue(frame, 0)?.zone, exposed ? slam : undefined)
      assert.equal(dangerRings(frame), exposed ? 1 : 0)
      assert.equal(protectedHere(frame, 0), !exposed)
      assert.equal(game.asCaptain(seat, () => b.fight.ward(0, game.heroes[0])), !exposed)
    }
    game.asCaptain(foe(id), () => b.fight.update())
    assert.equal(source.hp, ownHP)
    assert.equal(other.hp < otherHP, kingdoms === 'war')
  })
}
