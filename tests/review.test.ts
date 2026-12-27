import assert from 'node:assert/strict'
import test from 'node:test'
import { field } from './fixture'
import { Button, CAMPS, MID, dist2, neutral, type Summary } from '../src/game/model'
import { TYPES, type BasinView } from '../src/game/content'
import { choices } from '../src/game/map'
import { validBasin } from '../src/game/validate'
import { cleanInput, pack, unpack } from '../src/game/wire'

test('T modifiers only change the detached squad and one ordinary Follow cancels all assignments', () => {
  const { game, hero, blue, b, left, input, tick } = field(100)
  input({ order: 'hold', dispatch: b.sites[3] })
  tick(5)
  const members = left.filter((u) => u.detached)
  const flag = { ...hero.post }
  assert.equal(members.length, 20)
  for (const order of ['follow', 'hold', 'charge'] as const) {
    input({ squadOrder: order })
    input({}) // A heartbeat received before the next simulation tick.
    tick(6)
    assert.equal(blue.squad?.order, order)
    assert.equal(blue.squad?.left, 20)
    assert.equal(hero.order, 'hold')
    assert.deepEqual(hero.post, flag)
    assert.deepEqual(
      left.filter((u) => u.detached),
      members,
    )
    const q = unpack(pack(game)).basin!.teams[0].squad!
    if (order === 'follow') assert(dist2(q, hero) < 10)
    if (order === 'charge') assert(dist2(q, CAMPS[1]) < 10)
  }
  input({ order: 'follow' })
  tick(3)
  assert.equal(blue.squad, null)
  assert(!left.some((u) => u.detached))
  const cmd = cleanInput({ ...neutral(), squadOrder: 'attack' as never })
  assert(!cmd?.squadOrder)
})

test('the same starting world has the same event rolls even after many extra combat rolls', () => {
  const a = field(40),
    c = field(40)
  for (let i = 0; i < 1300; i++) c.b.random()
  c.blue.points = 205
  for (const f of [a, c]) {
    for (let second = 20; second < 76 && !f.b.event; second++) {
      f.game.tick = second * 60 - 2
      f.tick(2)
    }
    assert(f.b.event)
    f.b.event.left = 0.01
    f.tick(2)
    assert(f.b.event.active)
  }
  assert.deepEqual(a.b.event, c.b.event)
  assert.notEqual(a.blue.era, c.blue.era)
})

test('a field order cannot spend the last soldier twice on the exact commander-return tick', () => {
  const { b, game, hero, left, blue, tick } = field(40)
  b.creatures = []
  for (const u of left) u.hp = 0
  left[0].hp = 48
  b.train(left[0], 'tank')
  blue.asset = 'salvage'
  blue.assetSlot = 0
  hero.hp = 0
  tick(2)
  assert.equal(hero.slot, 0)
  hero.back = 1 / 60
  hero.hp = 0
  tick()
  assert.equal(blue.assetSlot, -1)
  assert.equal(blue.major, -1)
  assert.equal(blue.asset, null)
  assert.equal(b.loot.length, 0)
  assert.equal(game.army.count(hero), 0)
  assert.equal(hero.back, 0)
  assert.equal(hero.slot, -1)
  assert.equal(game.outcome, null)
})

test('a charge cannot cross a gate or a braced spear and cannot be canceled with bash', () => {
  for (const blocker of ['gate', 'pike'] as const) {
    const { b, left, right, tick } = field(40)
    b.creatures = []
    const tank = left[0]
    Object.assign(tank, { x: 1220, y: MID.y })
    b.train(tank, 'tank')
    const stop = { x: 1310, y: MID.y }
    if (blocker === 'gate') b.land.add(1, -1, 'gate', stop, true)
    else {
      Object.assign(right[0], stop, { dir: Math.PI, wait: 0 })
      b.train(right[0], 'pike')
    }
    tick(2) // Index both combatants in the live position grid.
    right[0].dir = Math.PI // Face the oncoming charge after deployment.
    const end = { x: 1390, y: MID.y }
    assert(b.fight.warn('charge', 0, tank, end, 26, 0.2, 40, tank))
    assert(b.zones[0].tx <= stop.x, blocker)
    b.fight.stop(tank, true)
    assert(b.fight.locked(tank))
    tick(12)
    assert(tank.x <= stop.x)
    assert(tank.retiring > 0)
    if (blocker === 'pike') assert(right[0].hp > TYPES.pike.hp * 0.5)
  }
})

test('a volley kill awards commander progress only once and names the surviving caller', () => {
  const { b, left, blue, rival, tick, game } = field()
  b.creatures = []
  rival.hp = 11
  b.train(left[0], 'archer')
  b.fight.warn('volley', 0, left[0], rival, 43, 0.1, 35, left[0])
  tick(9)
  assert.equal(rival.downs, 1)
  assert.equal(blue.gain, 'commanderDown')
  assert.equal(blue.points, 10)
  b.captain(0)
  assert.equal(blue.captain, 0)
  assert.equal(blue.captainKills, 1)
  b.award(0, 'commanderDown')
  assert.equal(blue.points, 10)
  assert.equal(unpack(pack(game)).basin!.teams[0].captainKills, 1)
})

test('a disabled workshop cannot pay a working-production reward or duplicate loot', () => {
  const { b, blue } = field()
  const p = b.land.add(1, -1, 'factory', { x: 2357, y: 998 }, true)
  b.land.disable(p, 20)
  b.land.hit(p, 1e5, 0)
  assert.equal(blue.points, 0)
  assert.equal(b.loot.length, 0)
  Object.assign(p, { hp: p.max, down: 0 })
  b.land.hit(p, 1e5, 0)
  assert.equal(blue.points, 15)
  assert.equal(b.loot.length, 1)
  Object.assign(p, { hp: p.max, down: 0 })
  b.land.hit(p, 1e5, 0)
  assert.equal(blue.points, 15)
  assert.equal(b.loot.length, 1)
})

test('an additional claim is blocked while the first is unfinished, with no free crew on redirection', () => {
  const { b, hero, blue, input, tick } = field()
  b.land.drop('device', hero)
  b.land.drop('egg', { x: hero.x + 120, y: hero.y })
  input({ interact: true })
  tick(6)
  assert.equal(b.loot[0].owner, 0)
  assert.equal(choices(b, 0).find((p) => p.action === 'egg')?.blocked, 'full')
  const crew = b.loot[0].worker
  assert(crew >= 0)
  const p = choices(b, 1).find((p) => p.action === 'cancelClaim')!
  b.land.act(1, p)
  assert.equal(blue.asset, null)
  assert.equal(b.units(0)[crew].duty, undefined)
  assert.equal(choices(b, 0).find((p) => p.action === 'egg')?.blocked, undefined)
})

test('after a Blood Moon, an escort moves an existing wave to an outpost and spends its one use', () => {
  const { game, b, left, blue, tick, hero } = field()
  b.creatures = []
  const site = b.sites[4]
  site.owner = 0
  b.land.add(0, 0, 'barracks', { x: 845, y: 880 }, true)
  b.wild.schedule('blood', 0)
  tick(2)
  b.wild.damage(b.creatures.find((m) => m.kind === 'zombie')!, 5, 0)
  b.event!.left = 0.01
  tick(2)
  assert(blue.escort)
  assert(blue.ward > 0)
  assert.equal(game.army.reserves[0], 20)
  left[0].hp = 0
  game.fallen(left[0])
  left[0].rest = 0
  game.army.wave[0] = 0.01
  tick(2)
  assert.equal(game.army.count(hero), 40)
  assert.equal(game.army.reserves[0], 19)
  assert(!blue.escort)
  assert(dist2(left[0], site) < 140 ** 2)
})

test('an archer possession can aim and fire but grants no commander experience or free soldiers', () => {
  const { b, game, left, right, blue, hero, input, tick } = field()
  b.creatures = []
  for (const u of left) u.hp = 0
  left[0].hp = TYPES.archer.hp
  left[0].kind = 'archer'
  hero.hp = 0
  tick(2)
  assert.equal(hero.kind, 'archer')
  Object.assign(right[0], { x: hero.x + 180, y: hero.y, hp: 8, stun: 3 })
  input({ aim: 0, press: Button.attack })
  tick(18)
  assert.equal(right[0].hp, 0)
  assert.equal(blue.renown, 0)
  assert.equal(game.army.count(hero), 1)
})

test('unsupported actions, non-numeric flags and invalid UI references are rejected before rendering', () => {
  const { game } = field()
  const source = pack(game)
  const length = new DataView(source).getUint16(0)
  const summary: Summary = JSON.parse(new TextDecoder().decode(new Uint8Array(source, 2, length)))
  const corrupt = (change: (s: Summary) => void) => {
    const candidate = structuredClone(summary)
    change(candidate)
    const meta = new TextEncoder().encode(JSON.stringify(candidate))
    const data = new ArrayBuffer(source.byteLength - length + meta.byteLength)
    new DataView(data).setUint16(0, meta.byteLength)
    new Uint8Array(data, 2, meta.length).set(meta)
    new Uint8Array(data, 2 + meta.length).set(new Uint8Array(source, 2 + length))
    assert.throws(() => unpack(data), /Bad frame/)
  }
  corrupt((s) => (s.heroes[0].act = 'unlisted' as never))
  corrupt((s) => (s.heroes[1].moving = 1 as never))
  corrupt((s) => (s.exposed[0] = 4 as never))
  corrupt((s) => (s.basin!.teams[0].captain = 600))
  corrupt((s) => (s.basin!.teams[1].gain = 'invalid' as never))
  corrupt((s) => (s.basin!.teams[0].squad = { x: 3, y: 4, order: 'INVALID' as never, site: -1, left: 2 }))
  const state = summary.basin as BasinView
  assert(validBasin(state, 40))
  corrupt((s) => (s.basin!.teams[0].exploits = 'invalid' as never))
  corrupt((s) => (s.basin!.creatures[0].mark = 441))
  const unitType = length + 2 + 8
  new Uint8Array(source)[unitType] = 63
  assert.throws(() => unpack(source), /Bad soldier type/)
})
