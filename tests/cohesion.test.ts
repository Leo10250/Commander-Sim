import test from 'node:test'
import assert from 'node:assert/strict'
import { BANK, choices, economicPoint } from '../src/game/map'
import { fieldClash, fieldClashSeed } from './practiceStart'
import { cleanInput } from '../src/game/wire'
import { field } from './fixture'
import { pack, unpack } from '../src/game/wire'
import { guardRadius, dist2, CAMPS, MID } from '../src/game/model'
import { TYPES } from '../src/game/content'
import { rotationGoal } from '../src/game/rotation'

for (const n of [40, 100, 250] as const)
  test('15 s rolling deaths, proportional warnings and rate limit ' + n, () => {
    const { game, b, blue, input, tick, left } = field(n)
    b.creatures = []
    input({ order: 'follow' })
    tick(4)
    const threshold = Math.ceil(n * 0.2)
    const lose = (i: number) => b.fight.hurt(left[i], 5000, game.heroes[1])
    for (let i = 0; i < threshold - 1; i++) lose(i)
    game.tick += 480
    tick(2)
    assert.equal(blue.signals.warned, -1)
    lose(threshold - 1)
    tick(2)
    const at = game.tick
    assert.equal(blue.signals.warned, at)
    assert.equal(blue.signals.losses, threshold)
    // Current live strength is deliberately changed without another loss.
    left[0].hp = 32
    game.tick += 200
    tick(2)
    assert.equal(blue.signals.recent, threshold)
    assert.equal(blue.regrouping, false)
    assert.equal(unpack(pack(game)).basin!.teams[0].signals.losses, threshold)
    game.tick += 222
    tick(2)
    assert.equal(blue.signals.recent, 1)
    for (let i = threshold; i < 2 * threshold; i++) lose(i)
    tick(2)
    assert.equal(blue.signals.warned, at)
    game.tick += 60 * 16
    tick(2)
    assert.equal(blue.signals.recent, 0)
  })
test('a localized shock affects only nearby Charge and a renewed order overrides it', () => {
  const { game, b, blue, input, tick, left } = field()
  b.creatures = []
  input({ order: 'charge' })
  tick(128)
  const rear = left.at(-2)!
  Object.assign(left[25], { x: 350, y: 585 })
  for (const u of left.slice(0, 10)) Object.assign(u, { x: 1254, y: 533 })
  for (const u of left.slice(0, 6)) b.fight.hurt(u, 900, game.heroes[1])
  tick(18)
  assert(blue.regrouping)
  assert(b.cohesion.shock(left[6]))
  assert(!b.cohesion.shock(left[25]))
  const v = left.slice(6, 10).find((u) => u.rotation?.task === 'regroup')
  assert(v && v.rotation && dist2(v, v.rotation) < 95 ** 2)
  input({ order: 'charge' })
  tick(2)
  assert(!blue.regrouping)
  assert(!v.rotation)
  tick(180)
  assert(!blue.regrouping)
  assert(!rear.hp || !rear.rotation)
})
test('casualties cannot dislodge a hold, an escort, pinned support or a guard squad', () => {
  for (const order of ['hold', 'follow'] as const) {
    const { b, hero, blue, game, input, tick, left } = field(100)
    b.creatures = []
    const v = b.sites[0]
    v.owner = 0
    for (const u of left.slice(0, 12)) b.train(u, 'archer')
    input({ order })
    input({ pin: true })
    input({ dispatch: v })
    tick(125)
    const pin = { ...blue.pin! },
      flag = { ...hero.post }
    const party = left.filter((u) => u.group)
    const marked = party[0]
    for (const u of party) Object.assign(u, { x: v.x, y: v.y })
    const main = left.filter((u) => u.hp && !u.group && u.kind === 'warrior')
    assert(main.length >= 23)
    for (const u of main.slice(0, 21)) b.fight.hurt(u, 999, hero)
    tick(2)
    b.fight.hurt(marked, TYPES[marked.kind].hp * 0.86, { x: marked.x + 25, y: marked.y })
    assert(marked.rotation && dist2(marked.rotation, v) <= 92 ** 2)
    tick(110)
    assert.equal(blue.regrouping, false)
    assert.deepEqual(blue.pin, pin)
    assert(blue.squads[0]?.mission === 'guard')
    assert.equal(hero.order, order)
    assert(party.every((u) => u.group === 1 && dist2(u, v) < 100 ** 2))
    if (order === 'hold') {
      input({ dx: -1 })
      tick(170)
      assert.deepEqual(hero.post, flag)
      const defended = main.filter((u) => u.hp && dist2(u, v) > 0)
      assert(defended.every((u) => dist2(u, hero.post!) < (guardRadius(game.size) + 32) ** 2))
    } else {
      const u = main[23]
      Object.assign(u, { x: hero.x + 62, y: hero.y })
      b.fight.hurt(u, 36, { x: u.x + 25, y: u.y })
      assert(u.rotation)
      hero.x += 260
      assert.equal(rotationGoal(b, u, false, true), undefined)
      assert(!u.rotation)
    }
  }
})
test('production warnings favor endangered sites and clear on loss or recovery', () => {
  const { game, b, blue, tick } = field()
  const post = b.land.add(0, -1, 'barracks', { x: 234, y: 1190 }, true)
  b.land.hit(post, 10, 1)
  tick(2)
  assert.equal(b.buildings[blue.signals.risk], post)
  assert(unpack(pack(game)))
  tick(362)
  assert.equal(blue.signals.risk, -1)
  b.land.hit(post, 20, 1)
  b.land.hit(post, 9000, 1)
  tick(2)
  assert.equal(blue.signals.risk, -1)
})
test('AI only issues legal commands and leads a new attack after returning with its army', () => {
  const { game, b, rival, tick, red } = field(40, {}, undefined, fieldClashSeed)
  fieldClash(game)
  const send = game.input.bind(game)
  game.input = (side, cmd) => {
    assert(cleanInput(cmd))
    send(side, cmd)
  }
  tick(2 * 60, true)
  assert.equal(b.practice.state, 'withdraw')
  assert.equal(rival.order, 'follow')
  const withdrew = rival.hp
  tick(10 * 60, true)
  assert.equal(String(b.practice.state), 'recover')
  assert(rival.hp > withdrew)
  assert(rival.x > 1770 && rival.post)
  tick(17 * 60, true)
  assert.equal(String(b.practice.state), 'counter')
  assert.equal(String(rival.order), 'charge')
  assert(rival.hp > 375 && !rival.back)
  const near = rival.x
  tick(10 * 60, true)
  assert(rival.x < near - 315)
  assert(game.army.closest(0, rival, 175))
  assert(red.points >= 231)
  assert(rival.hp < 600)
})

test('a practice opponent can target a production building through the same T order and coordinate local defense', () => {
  const { game, b, right, blue, red, tick } = field(100)
  b.creatures = []
  b.sites[0].owner = 0
  const enemy = b.land.add(0, 0, 'barracks', { x: 887, y: 840 }, true)
  const own = b.land.add(1, -1, 'barracks', { x: 2885, y: 1028 }, true)
  // At full stock there is nothing to interrupt. Give the barracks
  // work and allow the production survey to report it before AI dispatch.
  game.army.reserves[0] = 35
  tick(60)
  game.tick = 73 * 60
  tick(61, true)
  const group = red.squads.find((q) => q?.mission === 'raid')
  assert(group && b.buildings[group.post] === enemy)
  assert.equal(right.filter((u) => u.group === 1).length, 15)
  b.land.hit(own, 12, 0)
  tick(60, true)
  assert.equal(b.practice.state, 'defend')
  assert.equal(blue.signals.risk, -1)
  assert.equal(red.signals.risk, b.buildings.indexOf(own))
})

test('support ranks settle within the actual protection ring even with half the army on bows', () => {
  for (const n of [40, 100, 250] as const) {
    const { b, left, input, hero, tick } = field(n)
    b.creatures = []
    for (const u of left.slice(0, n / 2)) b.train(u, 'archer')
    input({ order: 'hold' })
    tick()
    input({ dx: 1 })
    tick(320)
    const outside = left.filter(
      (u) => u.hp && u.kind === 'archer' && dist2(u, hero.post!) > guardRadius(n) ** 2,
    )
    assert.equal(outside.length, 0, 'size ' + n)
  }
})
test('a threat is cleared when a new building occupies a damaged production site', () => {
  const { game, b, blue, hero, tick, input } = field(100)
  b.creatures = []
  b.sites[0].owner = 0
  const post = b.land.add(0, 0, 'barracks', economicPoint(b.sites[0], 0, false, 0), true)
  const i = b.buildings.indexOf(post)
  Object.assign(hero, { x: post.x, y: post.y })
  b.land.hit(post, 13, 1)
  tick(2)
  assert.equal(blue.signals.risk, i)
  input({ edit: i })
  tick(2)
  const next = choices(b, 0).find((p) => p.action === 'gate' && p.target === 0)!
  Object.assign(hero, { x: next.x, y: next.y })
  input({ interact: true, expect: { action: 'gate', target: 0, replaces: i } })
  tick(4)
  assert.equal(b.buildings[i].kind, 'gate')
  assert.equal(unpack(pack(game)).basin!.teams[0].signals.risk, -1)
})

test('axe impact respects altitude, frontal armor, rotation and the critical warning', () => {
  for (const kind of ['tank', 'dragon', 'ufo', 'warrior'] as const) {
    const { game, b, hero, left, right, blue, tick } = field(40)
    b.creatures = []
    const u = left[0],
      attack = right[3]
    b.train(u, kind)
    Object.assign(u, {
      x: 1135,
      y: 945,
      hp: kind === 'warrior' ? 48 : Math.ceil(TYPES[kind].hp * 0.2) + 5,
      wait: 5,
      dir: 0,
    })
    Object.assign(attack, { x: 1195, y: 945, wait: 5, dir: Math.PI })
    hero.x = 1135
    hero.y = 930
    game.army.chops[1] = { slot: attack.slot, dir: Math.PI, time: 0.79 }
    const old = u.hp
    tick(6)
    if (kind === 'tank') {
      assert.equal(u.hp, old - 19)
      assert(blue.signals.critical > 0)
    } else if (kind === 'warrior') {
      assert.equal(u.hp, 20)
      assert.equal(u.rotation?.task, 'withdraw')
    } else assert.equal(u.hp, old)
  }
})
for (const side of [0, 1] as const)
  test('on a bank Hold, Pin and Follow never issue a cross-river detour on side ' + side, () => {
    const { game, b, tick, input } = field(100)
    const h = game.heroes[side],
      army = b.units(side),
      toward = side ? -1 : 1
    b.creatures = []
    Object.assign(h, { x: MID.x - toward * (BANK + 18), y: 581 })
    for (const u of army)
      if (u.hp)
        Object.assign(u, {
          x: h.x - toward * (20 + (u.slot % 13) * 17),
          y: h.y - 95 + Math.floor(u.slot / 13) * 16,
        })
    for (const u of army.slice(0, 20)) b.train(u, 'archer')
    for (const order of ['hold', 'follow'] as const) {
      input({ order }, side)
      tick(375)
      assert(army.every((u) => !u.hp || dist2(u, h) < (guardRadius(100) + (order === 'hold' ? 0 : 24)) ** 2))
      input({ pin: true }, side)
      tick(155)
      assert(army.every((u) => !u.hp || (MID.x - u.x) * toward >= BANK))
    }
  })
test('a detached healer advances with its own party while the main army holds', () => {
  const { b, left, hero, input, tick } = field(40)
  b.creatures = []
  const s = b.sites[0]
  s.owner = 0
  b.train(left[2], 'healer')
  input({ order: 'hold' })
  input({ dispatch: { ...s, slot: 1, share: 15 } })
  tick(8)
  assert.equal(left[2].group, 1)
  input({ dispatch: { ...CAMPS[1], slot: 1, op: 'retarget' } })
  tick(870)
  assert(left[2].x > 1420)
  tick(390)
  assert.equal(hero.order, 'hold')
  assert(left[2].x > MID.x + BANK)
})
