import test from 'node:test'
import assert from 'node:assert/strict'
import { field } from './fixture'
import { EVENTS } from '../src/game/content'
import { packSeats, unpack } from '../src/game/wire'

for (const name of EVENTS) {
  test(`${name} remains beyond its original duration and only clears on its world objective`, () => {
    const { game, b, tick, hero, rival } = field(40, {}, undefined, 351, true)
    b.creatures = []
    b.wild.schedule(name, 0)
    tick(2)
    const event = b.event!
    assert(event.active)
    assert(event.remaining! > 0)
    assert(event.points.length > 0)
    // Simulate a reconnect several world stages later. A stale duration
    // or an exhausted legacy timer cannot despawn or replace this event.
    game.tick = 545 * 60
    event.left = 0.0001
    tick(4)
    assert.equal(b.event, event)
    assert.equal(b.stage, 3)
    assert.equal(event.stage, 0)
    for (const f of packSeats(game).map(unpack)) {
      const snapshot = f.basin!.event!
      assert.equal(snapshot.serial, event.serial)
      assert.equal(snapshot.remaining, event.remaining)
      assert.equal(snapshot.points.length, event.points.length)
    }
    b.wild.schedule(name === 'blood' ? 'giants' : 'blood', 0)
    assert.equal(b.event, event)
    if (event.hold) {
      Object.assign(rival, event.points[1])
      tick(60)
      assert(event.hold[1] > 0)
      assert.equal(event.hold[0], 0)
      tick(name === 'merchant' ? 60 : 180)
      if (name === 'merchant') {
        assert.equal(event.remaining, 0)
        assert.equal(b.loot.filter(l => l.kind === 'relic' && l.expires > 100).length, 2)
      } else {
        assert.equal(event.remaining, 1)
        assert.equal(event.points.length, 1)
        Object.assign(hero, event.points[0])
        tick(240)
      }
    } else {
      const targets = b.creatures.filter(m => {
        if (name === 'blood') return m.kind === 'caller'
        if (name === 'orcs') return m.kind === 'chief'
        if (name === 'nest') return m.kind === 'colossus'
        return true
      })
      assert.equal(targets.length, event.remaining)
      const last = targets.pop()!
      for (const m of targets) b.wild.damage(m, 1e6, 1, false, true)
      tick(2)
      assert.equal(event.remaining, 1)
      assert.equal(event.points.length, 1)
      assert.equal(b.freeze, name === 'freeze')
      b.wild.damage(last, 1e6, 0, false, true)
      tick(2)
    }
    assert.equal(event.remaining, 0)
    assert.equal(b.freeze, name === 'freeze')
    tick(name === 'freeze' ? 540 : 120)
    assert.equal(b.event, null)
    assert(!b.freeze)
    assert.equal(b.teams[0].aftermath?.name, name)
    assert.equal(b.teams[1].aftermath?.name, name)
    tick(120)
    assert.equal(b.event, null)
  })
}

test('a long-lived nest caps its packs even if nobody hunts them', () => {
  const { b, game, tick } = field(40)
  b.creatures = []
  b.wild.schedule('nest', 0)
  tick(2)
  for (let beat = 1; beat < 40; beat++) {
    game.tick = beat * 300
    tick(2)
  }
  assert.equal(b.event?.remaining, 2)
  assert.equal(b.creatures.filter(m => m.kind === 'wolf').length, 16)
})
