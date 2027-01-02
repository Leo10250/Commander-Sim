import assert from 'node:assert/strict'
import test from 'node:test'
import { BITE_SECONDS, curseCap, outbreakLimit } from '../src/game/raids'
import { packSeats, unpack } from '../src/game/wire'
import { field } from './fixture'

function outbreak() {
  const setup = field(40)
  const { b, game, tick } = setup
  b.wild.schedule('blood', 0)
  tick(2)
  const source = b.creatures.find((m) => m.kind === 'zombie')!
  const caller = b.creatures.find((m) => m.kind === 'caller')!
  b.creatures = [source, caller]
  b.wild['state'].get(caller)!.stun = 60
  const advance = (seconds: number) => {
    for (let i = 0; i < seconds * 30; i++) {
      game.tick += 2
      b.wild.advance()
    }
  }
  return { ...setup, source, caller, advance }
}

test('an ordinary kill leaves infection behind and a full-health convert can bite the other army', () => {
  const { game, b, source, advance, left, right } = outbreak()
  const first = left[0],
    next = right[0]
  Object.assign(first, { x: 1100, y: 800 })
  Object.assign(next, { x: 1115, y: 800 })
  const initial = first.hp
  b.wild.bite(first, source)
  b.wild.damage(source, 9999, 0, false, false, left[1])
  advance(BITE_SECONDS - 1)
  assert.equal(first.hp, initial)
  assert(!b.creatures.some(m => m.kind === 'zombie'))
  for (const f of packSeats(game).map(unpack)) assert.equal(f.basin!.bites[0].slot, first.slot)
  advance(1)
  assert.equal(first.hp, 0)
  const raised = b.creatures.find(m => m.kind === 'zombie')!
  assert.equal(raised.kind, 'zombie')
  assert.equal(b.bites.length, 1)
  assert.equal(b.bites[0].by, raised.id)
  assert.equal(b.bites[0].side, 1)
  assert.equal(b.bites[0].slot, next.slot)
  next.hp = 0
  game.fallen(next)
  assert.equal(b.creatures.filter(m => m.kind === 'zombie').length, 2)
  assert.equal(b.bites.length, 0)
  left[9].hp = 0
  game.fallen(left[9])
  assert.equal(b.creatures.filter(m => m.kind === 'zombie').length, 2)
})

test('a ward or the matching caller breaks a dead biter’s infection', () => {
  for (const remedy of ['ward', 'caller']) {
    const { b, source, caller, left, hero, advance } = outbreak()
    const u = left[0]
    Object.assign(u, { x: hero.x, y: hero.y })
    b.wild.bite(u, source)
    b.wild.damage(source, 9999, 0)
    advance(1)
    assert.equal(b.bites.length, 1)
    if (remedy === 'ward') b.teams[0].ward = 1
    else b.wild.damage(caller, 9999, 0)
    advance(BITE_SECONDS)
    assert.ok(u.hp)
    assert.equal(b.bites.length, 0)
    assert.equal(b.teams[0].rescues, Number(remedy === 'caller'))
  }
})

test('renewed infection waves remain bounded and the final report survives both wire views', () => {
  const { b, game, source, left, advance } = outbreak()
  b.wild['state'].get(source)!.stun = 45
  let losses = 0
  for (let wave = 1; wave <= 5; wave++) {
    for (const u of left) {
      if (!u.hp) continue
      b.wild.bite(u, source)
      if (!b.bites.length) break
      u.hp = 0
      game.fallen(u)
      losses++
      b.wild.damage(b.creatures.at(-1)!, 9999, 0)
    }
    assert.equal(losses, Math.min(wave * curseCap(40), outbreakLimit(40)))
    advance(6)
  }
  for (const m of b.creatures) if (m.kind === 'caller') b.wild.damage(m, 9999, 0)
  advance(2)
  for (const f of packSeats(game).map(unpack))
    assert.equal(f.basin!.teams[0].aftermath?.turned, outbreakLimit(40))
})

test('both opening armies can shelter at home while a Blood Moon remains active', () => {
  const { b, game, tick } = field(40)
  b.wild.schedule('blood', 0)
  tick(60 * 18)
  assert.equal(b.event?.active, true)
  assert.equal(b.bites.length, 0)
  assert.deepEqual(unpack(packSeats(game)[0]).count, [40, 40])
})
