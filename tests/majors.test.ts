import assert from 'node:assert/strict'
import test from 'node:test'
import { field } from './fixture'
import { MAJOR, TYPES } from '../src/game/content'
import { dist2, guardRadius } from '../src/game/model'
import { pack, unpack } from '../src/game/wire'

// Isolate the normal host order loop from outside attackers. All opponents
// can be hit and pursued. "wait" alone prevents incidental incoming attacks.
function front(k: (typeof MAJOR)[number], hp = 1, foes = 1, range = 70) {
  const f = field(40, {}, 'merchant')
  const { b, left, right, game, hero, rival, input } = f
  b.creatures = []
  game.army.reserves = [0, 0]
  Object.assign(hero, { x: 882, y: 470 })
  Object.assign(rival, { x: 1100, y: 470 })
  for (const army of [left, right]) for (const u of army) u.hp = 0
  for (let i = 0; i < 5; i++) {
    const v = left[i]
    Object.assign(v, { x: 887 - 33 * (i % 2), y: 420 + 21 * i, hp: TYPES[v.kind].hp, wait: 100 })
    b.train(v, 'warrior')
  }
  const u = left[0]
  b.train(u, k)
  Object.assign(u, { x: 936, y: 470, hp: TYPES[k].hp * hp, dir: 0, wait: 0 })
  for (let i = 0; i < foes; i++) {
    const v = right[i]
    Object.assign(v, {
      x: u.x + range + (i % 2) * 24,
      y: u.y + Math.ceil(i / 2) * 25 * (i % 2 ? 1 : -1),
      hp: TYPES[v.kind].hp,
      wait: 100,
    })
    b.train(v, 'warrior')
  }
  input({ order: 'hold' })
  input({ order: 'hold' }, 1)
  return { ...f, u }
}

for (const k of MAJOR)
  test(k + ' telegraphs its real attack, impacts and offers a counter window', () => {
    const { game, b, u, blue, tick, right } = front(k, 1, 1, k === 'ufo' || k === 'wizard' ? 152 : 54)
    // Keep the target at the announced landing point. A free target may dodge.
    right[0].stun = 3
    const attack = TYPES[k].attack
    tick(12)
    const z = b.zones.find((z) => z.source === u.slot && z.owner === 0)
    assert(z)
    assert.equal(z.kind, attack)
    assert.equal(z.trail, k)
    assert.equal(blue.majorState.mode, 'windup')
    const frame = unpack(pack(game))
    assert.equal(frame.basin!.teams[0].majorState.mode, 'windup')
    const old = right[0].hp
    tick(60)
    assert.equal(blue.majorState.mode, 'exposed')
    assert(blue.majorState.openUntil > game.tick)
    assert(!b.fight.locked(u))
    assert(blue.majorState.impact > 50)
    if (k === 'wizard') assert(b.fight.ward(0, u))
    if (k === 'troll' || k === 'titan') assert(right[0].hp < old && right[0].x > 1022)
    if (k === 'dragon' || k === 'tank' || k === 'ufo') {
      tick(74)
      assert(['reverse', 'circle', 'strafe', 'fallBack'].includes(blue.majorState.mode), blue.majorState.mode)
    }
  })

test('a wounded tank reverses without surrendering its front armor and can be finished from behind', () => {
  const { u, b, tick, blue } = front('tank', 0.18, 2, 104)
  const start = u.x
  tick(38)
  assert.equal(blue.majorState.mode, 'reverse')
  assert(u.x < start - 12)
  assert(Math.cos(u.dir) > 0.65)
  const frontHit = b.fight.defend(u, 30, { x: u.x + 47, y: u.y })
  const rear = { x: u.x - 47, y: u.y }
  assert(frontHit < b.fight.defend(u, 30, rear))
  assert(b.fight.hurt(u, 50, rear, true))
  assert.equal(blue.major, -1)
  assert.equal(b.loot.filter((p) => p.kind === 'salvage').length, 1)
})
test('an injured dragon circles within Follow and cannot dive again while badly wounded', () => {
  const { game, u, hero, tick, b, input, blue } = front('dragon', 0.33)
  b.land.add(0, -1, 'roost', { x: 285, y: 1070 }, true)
  input({ order: 'follow' })
  let circle = false
  for (let i = 0; i < 190; i++) {
    tick(2)
    if (blue.majorState.mode === 'circle') circle = true
    assert(dist2(u, hero) < (guardRadius(game.size) + 29) ** 2)
    assert(!b.zones.some((z) => z.kind === 'dive'))
  }
  assert(circle)
  assert(!u.recovering)
  input({ order: 'follow', dx: -1 })
  tick(100)
  assert(u.x < 852)
})
test('ranged pressure diverts a UFO, a pinned support respects Pin, and an interrupt cancels the beam', () => {
  const { u, tick, b, blue, right } = front('ufo', 1, 4, 149)
  for (const v of right.slice(0, 4)) b.train(v, 'archer')
  const y = u.y
  tick(42)
  assert.equal(blue.majorState.mode, 'strafe')
  assert(Math.abs(y - u.y) > 10)
  blue.pin = { x: u.x, y: u.y }
  tick(8)
  assert(b.fight.locked(u))
  b.fight.stop(u, true)
  tick(6)
  assert.equal(blue.majorState.mode, 'exposed')
  assert(!b.zones.some((z) => z.kind === 'beam'))
  tick(120)
  assert(dist2(blue.pin, u) < 115 ** 2)
  assert.equal(blue.majorState.impact, -1)
})
test('wizard screens behind its own ranks and Hold bounds a critical major even under pursuit', () => {
  const { tick, hero, b, u, right } = front('wizard', 0.24, 4)
  u.wait = 7
  const x = u.x
  tick(90)
  assert(u.x < x - 36)
  assert(dist2(u, hero) < (guardRadius(40) + 10) ** 2)
  for (const v of right.slice(0, 4)) b.train(v, 'archer')
  b.fight.hurt(u, 500, right[0])
  assert.equal(u.hp, 0)
})

test('a retreating Follow order wins over a new tank lunge or dragon dive', () => {
  for (const k of ['tank', 'dragon'] as const) {
    const { u, hero, game, tick, input, b, right } = front(k, 1, 1, 120)
    Object.assign(hero, { x: 860, y: 500 })
    Object.assign(u, { x: 950, y: 500 })
    Object.assign(right[0], { x: 1070, y: 500, stun: 3 })
    input({ order: 'follow', dx: -1 })
    tick(72)
    assert(!b.zones.some((z) => z.trail === k))
    assert.equal(b.teams[0].majorState.impact, -1)
    assert(u.x < 920)
    assert(dist2(hero, u) < (guardRadius(game.size) + 180) ** 2)
  }
})
test('a defender escaping the locked slam circle takes no impact', () => {
  const { b, tick, right, blue } = front('troll', 1, 1, 54)
  tick(12)
  const z = b.zones.find((z) => z.kind === 'slam')!
  assert(z)
  const u = right[0],
    initial = u.hp
  u.x = z.tx + z.radius + 22
  u.stun = 3
  tick(60)
  assert(blue.majorState.impact > 0)
  assert.equal(u.hp, initial)
})
test('a warlord can rally regulars but cannot substitute for a major repair facility', () => {
  const { b, hero, u, left, blue } = front('wizard', 0.3)
  blue.horn = 100
  blue.plan.specialty = 'warlord'
  const old = u.hp
  left[2].hp = 19
  assert(b.horn(hero))
  assert.equal(u.hp, old)
  assert(left[2].hp > 19)
})

test('possession changes major control in the same frame and does not duplicate the returning body', () => {
  const { b, game, u, tick, hero, left, blue } = front('tank')
  for (const v of left) if (v !== u) v.hp = 0
  Object.assign(hero, { x: u.x, y: u.y, hp: 0 })
  // The inherited timer is now part of the validated snapshot. Use the
  // native full tank reload and assert it survives the transition.
  u.wait = TYPES.tank.period
  b.creatures = []
  tick()
  assert.equal(hero.slot, u.slot)
  assert.equal(unpack(pack(game)).heroes[hero.side].reload, TYPES.tank.period)
  assert.equal(unpack(pack(game)).basin!.teams[0].majorState.mode, 'control')
  hero.back = 0.001
  tick()
  assert.equal(hero.slot, -1)
  assert(u.hp)
  assert.equal(blue.major, u.slot)
  assert.equal(unpack(pack(game)).basin!.teams[0].majorState.mode, 'advance')
  assert.equal(left.filter((v) => v.hp && TYPES[v.kind].major).length, 1)
})

for (const [x, at, target] of [
  [3060, 3150, 3270],
  [860, 930, 1000],
]) {
  test('Follow prioritizes moving away from the first tick at x=' + x, () => {
    for (const k of ['tank', 'dragon'] as const) {
      const { b, u, right, hero, input, tick, rival } = front(k)
      Object.assign(hero, { x, y: 830 })
      Object.assign(u, { x: at, y: 830 })
      Object.assign(right[0], { x: target, y: 830, stun: 3 })
      Object.assign(rival, { x: target, y: 830 })
      input({ order: 'follow', dx: -1 })
      tick(72)
      assert(!b.zones.some((z) => z.trail === k))
      assert.equal(b.teams[0].majorState.impact, -1)
      assert(u.x < at)
    }
  })
}
test('Hold approaches a stationary target before committing to a short ram', () => {
  const { u, b, hero, tick, rival } = front('tank', 1, 0)
  Object.assign(hero, { x: 950, y: 500 })
  Object.assign(u, { x: 900, y: 500 })
  Object.assign(rival, { x: 1040, y: 500 })
  const hp = rival.hp
  tick(2)
  assert(!b.fight.locked(u))
  tick(200)
  assert(rival.hp < hp)
})

test('crowded dive aborts deep penetration but a lone target is still reachable', () => {
  for (const n of [1, 9]) {
    const { b, tick, u, right } = front('dragon', 1, n, 176)
    for (const v of right.slice(0, n)) v.stun = 4
    // Rebuild the same spatial grid the normal attack uses after placement.
    u.wait = 1
    tick(2)
    const start = u.x
    assert(b.fight.warn('dive', 0, u, right[0], 64, 1.1, 25, u))
    assert.equal(!!b.zones.at(-1)?.brake, n > 1)
    tick(72)
    assert(u.x > start + 45)
    assert.equal(u.x < start + 90, n > 1)
  }
})
