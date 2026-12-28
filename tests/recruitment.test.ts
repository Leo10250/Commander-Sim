import { test } from 'node:test'
import assert from 'node:assert/strict'
import { field } from './fixture'
import { CAMPS, dist2, reserveSize, waveLimit } from '../src/game/model'
import { FULL_RECRUIT, rate } from '../src/game/economy'
import { TYPES, basic } from '../src/game/content'
import { pack, unpack } from '../src/game/wire'
import { economicPoint } from '../src/game/map'
import { preview } from '../src/view/insight'

for (const n of [40, 100, 250] as const) {
  test(
    n + ' production is exact across fractional steps, capped with no hidden progress and no duplicate service',
    () => {
      const { b, game, blue, left } = field(n)
      game.army.reserves[0] = 0
      const step = (times: number) => {
        for (let i = 0; i < times; i++) b.supply.tick(0)
      }
      const value = () => game.army.reserves[0] + blue.supply.progress / FULL_RECRUIT
      let actual = 0
      for (const site of [-2, -1, 0, 1, 4, 5]) {
        if (site >= -1) {
          if (site >= 0) b.sites[site].owner = 0
          b.land.add(0, site, 'barracks', site < 0 ? CAMPS[0] : b.sites[site], true)
        }
        step(1800)
        assert.equal(blue.supply.active, site === -2 ? 0 : site === -1 ? 1 : site >= 4 ? site : site + 2)
        const desired = ([2, 6, 8, 9, 10, 11][blue.supply.active] * n) / 100
        assert.equal(rate(n, blue.supply.active), desired)
        actual += desired
        assert(Math.abs(value() - actual) < 1e-8)
        assert.equal(left.filter((u) => u.hp).length, n)
      }
      b.land.add(0, 0, 'barracks', b.sites[0], true)
      step(1800 * 40)
      assert.equal(blue.supply.active, 5)
      assert.equal(blue.supply.progress, 0)
      assert.equal(blue.supply.produced, reserveSize(n))
      assert.equal(game.army.reserves[0], reserveSize(n))
      game.army.reserves[0]--
      step(1)
      assert.equal(game.army.reserves[0], reserveSize(n) - 1)
      assert.equal(blue.supply.progress, n * 11)
      game.tick = 36000 // synthetic balance fixture advances the recruitment ledger directly
      assert.deepEqual(unpack(pack(game)).basin!.teams[0].supply, blue.supply)
    },
  )
  test(
    n + ' disabled, destroyed, repaired, captured and recaptured barracks require real service and work',
    () => {
      const { game, b, hero, input, blue, red, tick, right, left } = field(n, {}, 'merchant')
      b.creatures = []
      const site = b.sites[0]
      site.owner = 0
      const p = economicPoint(site, 0, false, 0)
      const a = b.land.add(0, 0, 'barracks', p, true)
      Object.assign(hero, p)
      tick(6)
      assert.equal(blue.supply.active, 1)
      // Damage must pass through the host so both queues see the same safety clock.
      b.land.hit(a, 50, 1)
      tick(6)
      assert.match(preview(unpack(pack(game)), 0, blue.focus!).result, /unchanged/)
      b.land.disable(a, 0.5)
      tick(4)
      assert.equal(blue.supply.active, 0)
      tick(34)
      assert.equal(blue.supply.active, 1)
      b.land.hit(a, 5000, 1)
      tick(2)
      assert.equal(blue.supply.active, 0)
      assert.equal(blue.supply.change?.site, 0)
      assert.equal(blue.supply.change?.from, 1)
      assert.equal(blue.supply.change?.to, 0)
      tick(560)
      assert.equal(blue.focus?.action, 'mend')
      assert.equal(blue.focus?.blocked,'unsafe')
      input({ interact: true })
      tick(162)
      assert.equal(a.worker,-1)
      assert.equal(a.hp,0)
      assert(!blue.focus?.blocked)
      input({ interact: true })
      tick(12)
      assert.equal(blue.supply.active, 0)
      tick(650)
      assert.equal(blue.supply.active, 1)
      const swing = (owner: 0 | 1) => {
        for (const s of [0, 1] as const) {
          const loc = s === owner ? site : CAMPS[s]
          game.heroes[s].x = loc.x
          game.heroes[s].y = loc.y
          for (const u of s ? right : left) {
            u.x = loc.x
            u.y = loc.y
          }
        }
        site.raising = owner
        site.progress = 0.998
        tick(14)
        assert.equal(site.owner, owner)
        assert.equal(a.hp, 0)
        assert.equal(a.owner, owner)
        assert.equal(blue.supply.active + red.supply.active, 0)
      }
      swing(1)
      swing(0)
      assert.equal(game.army.reserves[0], reserveSize(n))
      assert.equal(blue.supply.produced + red.supply.produced, 0)
    },
  )
  test(
    n +
      ' empty storage can recover, but trained majors, wounds, duty and veteran careers never regenerate with it',
    () => {
      const { b, blue, game, left, hero, tick } = field(n, {}, 'merchant')
      b.creatures = []
      game.army.reserves[0] = 0
      b.sites[0].owner = 0
      b.land.add(0, 0, 'barracks', b.sites[0], true)
      b.land.add(0, -1, 'barracks', CAMPS[0], true)
      const u = left[0]
      b.train(u, 'tank')
      blue.native = true
      Object.assign(u, { merit: 25, rescues: 2, leaders: 1, stands: 2, hp: 0, group: 1 })
      game.fallen(u)
      tick(1198)
      assert.equal(u.hp, 0)
      assert.equal(blue.major, -1)
      assert.equal(blue.supply.produced, Math.floor((n * 0.08) / 3))
      tick(2)
      assert.equal(blue.supply.sent, 1)
      assert.equal(u.kind, basic(0))
      assert.equal(u.hp, TYPES[u.kind].hp)
      assert.equal(u.rescues + u.leaders + u.merit + u.stands, 0)
      assert(!u.group && !u.duty && !u.trained)
      assert.equal(game.army.count(hero), n)
      b.land.add(0, -1, 'training', { x: 420, y: 666 }, true)
      tick(12)
      assert.equal(game.army.count(hero), n)
      assert.equal(blue.cap, Math.floor(n * 1.2))
      tick(1200)
      assert(game.army.count(hero) > n && game.army.count(hero) <= n + waveLimit(n))
      assert(!left.some((u) => u.hp && TYPES[u.kind].major))
      assert.equal(game.army.reserves[0] + game.army.count(hero) - n + 1, blue.supply.produced)
    },
  )
  test(n + ' waves cannot materialize beside attackers or use contested rallies', () => {
    const { b, game, rival, blue, left, right, tick } = field(n)
    b.creatures = []
    const camp = CAMPS[0]
    b.sites[0].owner = 0
    blue.rally = 0
    b.sites[0].contested = true
    Object.assign(rival, camp)
    Object.assign(right[0], { x: 88, y: 562 })
    Object.assign(right[1], { x: 88, y: 1290 })
    const u = left[0]
    u.hp = 0
    game.fallen(u)
    u.vacantUntil = 0
    u.rest = 0
    game.army.wave[0] = 0.001
    tick(2)
    assert.equal(blue.supply.origin, 'blocked')
    assert.equal(blue.supply.sent, 0)
    assert.equal(game.army.reserves[0], reserveSize(n))
    assert(!u.hp)
    Object.assign(right[1], CAMPS[1])
    game.army.wave[0] = 0.001
    tick(2)
    assert.equal(blue.supply.sent, 1)
    assert.equal(blue.supply.origin, 'rear')
    assert.equal(blue.supply.destination, -1)
    assert(u.hp && dist2(u, camp) > 240 ** 2 && dist2(u, right[0]) > 180 ** 2)
    assert.equal(game.army.reserves[0], reserveSize(n) - 1)
  })
}
test('invalid economic summaries and over-cap storage are rejected', () => {
  const { game, blue } = field()
  for (const bad of [
    { progress: FULL_RECRUIT },
    { progress: -1 },
    { active: 20 },
    { at: -100 },
    { origin: 'village' },
    { sent: 7 },
    { forward: 1 },
    { change: { site: 11, at: 0, from: 0, to: 1 } },
  ]) {
    const q = { ...blue.supply }
    Object.assign(blue.supply, bad)
    assert.throws(() => unpack(pack(game)), /Bad frame/)
    blue.supply = q
  }
  game.army.reserves[0] = 21
  assert.throws(() => unpack(pack(game)), /Bad frame/)
})

for (const size of [100, 250] as const)
  test('a recruit ready at exactly 20 s catches the due wave at ' + size, () => {
    const { b, blue, game, left, tick } = field(size, {}, 'merchant')
    b.creatures = []
    game.army.reserves[0] = 0
    b.land.add(0, -1, 'barracks', CAMPS[0], true)
    for (const u of left.slice(0, 10)) {
      u.hp = 0
      game.fallen(u)
    }
    tick(1200)
    assert.equal(blue.supply.sent, size / 50)
    assert.equal(game.army.reserves[0], 0)
  })
test('one safe rear lane disperses an entire 250-player wave and a blocked home can still send a forward half', () => {
  const { b, blue, rival, right } = field(250)
  b.creatures = []
  Object.assign(rival, CAMPS[0])
  Object.assign(right[0], { x: 88, y: 562 })
  const full = b.supply.plan(0, 38)
  assert.equal(full.length, 38)
  for (const p of full) assert(!full.some((q) => q !== p && dist2(p, q) < 16 ** 2))
  Object.assign(right[1], { x: 88, y: 1290 })
  b.sites[0].owner = 0
  blue.rally = 0
  assert.equal(b.supply.plan(0, 38).length, 19)
  assert.equal(blue.supply.forward, 19)
  assert.equal(blue.supply.back, 0)
})

test('survivors over a reduced cap cannot convert a fresh death into a mature vacant slot', () => {
  const { b, blue, game, hero, left, tick } = field(40, {}, 'merchant')
  b.creatures = []
  const yard = b.land.add(0, -1, 'training', { x: 360, y: 1356 }, true)
  tick(2400)
  assert.equal(game.army.count(hero), 48)
  b.land.disable(yard, 28)
  for (const u of left.slice(0, 9)) {
    u.hp = 0
    game.fallen(u)
  }
  tick(1194)
  left[9].hp = 0
  game.fallen(left[9])
  tick(6)
  assert.equal(blue.supply.sent, 1)
  assert.equal(game.army.count(hero), 39)
})

test('a paid vacancy cannot replace a body on its fatal tick, including possession expiry and final tick', () => {
  for (const mode of ['possessed', 'ordinary', 'return', 'terminal']) {
    const { game, hero, rival, left, b, blue, tick } = field()
    b.creatures = []
    const post = b.land.add(0, -1, 'training', { x: 380, y: 1340 }, true)
    Object.assign(hero, { x: 945, y: 550 })
    Object.assign(left[40], { x: hero.x, y: hero.y, hp: 40, rest: 0 })
    left[0].hp = 0
    game.fallen(left[0])
    left[0].rest = left[0].vacantUntil = 0
    game.tick = 1998
    if (mode !== 'ordinary') hero.hp = 0
    tick()
    if (mode === 'ordinary') Object.assign(hero, { x: 675, y: 950 })
    else assert.equal(hero.slot, 40)
    if (mode === 'return') hero.back = 1 / 60
    if (mode === 'terminal') game.camps[1] = 0
    game.army.wave[0] = 0.001
    assert.equal(game.army.count(hero), 40)
    b.land.disable(post, 30)
    hero.invuln = 0
    Object.assign(rival, { x: 987, y: 550, act: 'heavy', time: 0.46, dir: Math.PI })
    tick()
    assert.equal(game.army.reserves[0], 20, mode)
    assert.equal(game.army.count(hero), 39, mode)
    assert.equal(blue.supply.sent, 0, mode)
    assert.equal(b.record[0].losses, 2, mode)
    assert.equal(left[40].vacantUntil, game.tick + 1080, mode)
    assert.equal(blue.cap, 40)
    assert.equal(blue.ground, 39, mode)
    const final = unpack(pack(game))
    assert.equal(final.basin!.teams[0].ground, final.count[0])
    if (mode === 'terminal') assert.equal(final.outcome, 0)
    else if (mode === 'return') assert.equal(hero.slot, -1)
  }
})
