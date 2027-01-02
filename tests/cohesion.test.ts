import test from 'node:test'
import assert from 'node:assert/strict'
import { BANK, CROSSINGS, choices, economicPoint, expectPlot, isWater } from '../src/game/map'
import { fieldClash, fieldClashSeed } from './practiceStart'
import { cleanInput } from '../src/game/wire'
import { field } from './fixture'
import { pack, unpack } from '../src/game/wire'
import { guardRadius, dist2, CAMPS, MARCH_SPEED, MID } from '../src/game/model'
import { ECONOMY, TYPES } from '../src/game/content'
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
    // Home guards defend the camp under their own orders, even when the field army holds.
    const main = left.filter((u) => u.hp && !u.group && !u.guard && u.kind === 'warrior')
    assert(main.length > 23)
    for (const u of main.slice(0, 21)) b.fight.hurt(u, 999, hero)
    tick(2)
    b.fight.hurt(marked, TYPES[marked.kind].hp * 0.86, { x: marked.x + 25, y: marked.y })
    assert(marked.rotation && dist2(marked.rotation, v) <= 92 ** 2)
    tick(110)
    assert.equal(blue.regrouping, false)
    assert.deepEqual(blue.pin, pin)
    assert(blue.pinned > 0)
    assert(blue.squads[0]?.mission === 'guard')
    assert.equal(hero.order, order)
    assert(party.every((u) => u.group === 1 && dist2(u, v) < 100 ** 2))
    if (order === 'hold') {
      input({ dx: -1 })
      tick(170)
      assert.deepEqual(hero.post, flag)
      const defended = main.slice(21)
      assert(defended.every((u) => u.hp && !u.guard && dist2(u, hero.post!) < (guardRadius(game.size) + 32) ** 2))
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
  for (const kind of ['barracks', 'training'] as const) {
    const { game, b, right, blue, red, tick } = field(100)
    b.creatures = []
    b.sites[0].owner = 0
    const pad = economicPoint(b.sites[0], ECONOMY.indexOf(kind), false, 0)
    const enemy = b.land.add(0, 0, kind, pad, true)
    const own = b.land.add(1, -1, 'barracks', economicPoint(CAMPS[1], 0, true, 1), true)
    // A training camp is worth raiding while the enemy is replenishing its reserves.
    game.army.reserves[0] = 35
    tick(60)
    if (kind === 'training') assert.equal(blue.supply.active, 1)
    // Scout the camp, then observe the producer from outside bow range.
    const scout = right.find((u) => u.hp && !u.guard)!
    b.train(scout, 'scout')
    Object.assign(scout, CAMPS[0])
    b.survey[1].refresh(b, 1)
    Object.assign(scout, { x: enemy.x + 450, y: enemy.y })
    b.survey[1].refresh(b, 1)
    assert(b.survey[1].known(CAMPS[0]) && !b.survey[1].live(CAMPS[0]))
    assert(b.survey[1].live(enemy))
    game.tick = 73 * 60
    tick(61, true)
    const group = red.squads.find((q) => q?.mission === 'raid')
    assert(group && b.buildings[group.post] === enemy)
    assert.equal(group.postSerial, enemy.serial)
    // The 15% order draws from the 75 mobile soldiers, excluding the 25 at home.
    assert.equal(right.filter((u) => u.guard).length, 25)
    assert.equal(right.filter((u) => u.group === 1 && !u.guard).length, 11)
    b.land.hit(own, 12, 0)
    tick(60, true)
    assert.equal(b.practice.state, 'defend')
    assert.equal(enemy.hp, enemy.max)
    assert.equal(blue.signals.risk, -1)
    assert.equal(red.signals.risk, b.buildings.indexOf(own))
  }
})

test('support ranks settle within the actual protection ring even with half the army on bows', () => {
  for (const n of [40, 100, 250] as const) {
    const { b, left, input, hero, tick } = field(n)
    b.creatures = []
    const archers = left.filter((u) => u.hp && !u.guard).slice(0, n / 2)
    assert.equal(archers.length, n / 2)
    for (const u of archers) b.train(u, 'archer')
    input({ order: 'hold' })
    tick()
    input({ dx: 1 })
    tick(320)
    assert(archers.every((u) => u.hp && !u.guard && u.kind === 'archer'))
    const outside = archers.filter((u) => dist2(u, hero.post!) > guardRadius(n) ** 2)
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
  input({ edit: i, editSerial: post.serial })
  tick(2)
  assert.equal(blue.editing, i)
  const next = choices(b, 0).find((p) => p.action === 'tower' && p.target === 0)
  assert(next && next.replaces === i)
  Object.assign(hero, { x: next.x, y: next.y })
  input({ interact: true, expect: expectPlot(b, next) })
  tick(4)
  assert.equal(b.buildings[i].kind, 'tower')
  assert.notEqual(b.buildings[i].serial, post.serial)
  assert.equal(blue.signals.risk, -1)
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

// Seed 351 leaves the first crossing south of center unguarded. Read it after field() builds the map.
const southCrossing = () => CROSSINGS.find((y) => y > MID.y)!

for (const side of [0, 1] as const)
  test('on a bank Hold, Pin and Follow never issue a cross-river detour on side ' + side, () => {
    const { game, b, tick, input } = field(100)
    const h = game.heroes[side],
      army = b.units(side).filter((u) => u.hp && !u.guard),
      toward = side ? -1 : 1
    b.creatures = []
    // Stand between crossings. The northern bank on this map has a wolf den.
    const y = (MID.y + southCrossing()) / 2
    assert(isWater({ x: MID.x, y }, b.freeze))
    assert.equal(army.length, 75)
    Object.assign(h, { x: MID.x - toward * (BANK + 18), y })
    for (const u of army)
      Object.assign(u, {
        x: h.x - toward * (20 + (u.slot % 13) * 17),
        y: h.y - 95 + Math.floor(u.slot / 13) * 16,
      })
    for (const u of army.slice(0, 20)) b.train(u, 'archer')
    const stayOnBank = (frames: number) => {
      for (let i = 0; i < frames; i++) {
        tick()
        assert(army.every((u) => u.hp && (MID.x - u.x) * toward >= BANK))
      }
    }
    for (const order of ['hold', 'follow'] as const) {
      input({ order }, side)
      stayOnBank(375)
      assert.equal(h.order, order)
      assert(army.every((u) => dist2(u, h) < (guardRadius(100) + (order === 'hold' ? 0 : 24)) ** 2))
      input({ pin: true }, side)
      stayOnBank(155)
      assert.equal(b.teams[side].pinned, 20)
    }
  })
test('a detached healer advances with its own party while the main army holds', () => {
  const { b, left, hero, blue, input, tick } = field(40)
  b.creatures = []
  // Start the column one 15-second march west of the river.
  const post = { x: MID.x - 15 * MARCH_SPEED, y: southCrossing() }
  const column = left.filter((u) => u.hp && !u.guard)
  for (const u of column) {
    u.x += post.x - hero.x
    u.y += post.y - hero.y
  }
  // Give the captain a remembered attack target before returning to the column.
  Object.assign(hero, CAMPS[1])
  b.survey[0].refresh(b, 0)
  Object.assign(hero, post)
  const s = b.sites[0]
  s.owner = 0
  const healer = left[2]
  b.train(healer, 'healer')
  input({ order: 'hold' })
  input({ dispatch: { ...s, slot: 1, share: 15 } })
  tick(8)
  assert.equal(healer.group, 1)
  assert(healer.x < MID.x - BANK)
  const party = column.filter((u) => u.group === 1)
  const main = column.filter((u) => !u.group)
  assert.equal(party.length, 5)
  assert.equal(main.length, 25)
  assert.equal(blue.squads[0]?.mission, 'guard')
  input({ dispatch: { ...CAMPS[1], slot: 1, op: 'retarget' } })
  tick(870)
  assert.equal(blue.squads[0]?.mission, 'attack')
  assert(healer.x > MID.x - 2 * BANK)
  tick(390)
  assert.equal(hero.order, 'hold')
  assert.deepEqual(hero.post, post)
  assert(party.every((u) => u.hp && u.group === 1 && u.x > MID.x + BANK))
  assert(main.every((u) => u.hp && !u.group && dist2(u, post) < guardRadius(40) ** 2))
  const ally = party.find((u) => u !== healer && dist2(u, healer) < TYPES.healer.reach ** 2)
  assert(ally)
  b.fight.hurt(ally, 18, { x: ally.x + 25, y: ally.y })
  const wounded = ally.hp
  tick(18)
  assert.equal(ally.hp, wounded + TYPES.healer.damage)
  assert.equal(ally.tendedAt, healer.actionAt)
})
