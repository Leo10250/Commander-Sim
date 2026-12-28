import test from 'node:test'
import assert from 'node:assert/strict'
import { Battle } from '../src/game/battle'
import { defaultPlan, MILESTONES, TYPES } from '../src/game/content'
import { CAMPS, dist2, neutral, RETURN_TIME, SIDES, WAVE_PERIOD, validArmy } from '../src/game/model'
import { baseLimit, musterDue, paidSlot } from '../src/game/muster'
import { FULL_RECRUIT } from '../src/game/economy'
import { pack, packSeats, unpack } from '../src/game/wire'

function field() {
  const game = new Battle(40, 1, { plans: [defaultPlan(), defaultPlan()], seed: 127, growth: true })
  const b = game.basin!,
    office = b.muster!,
    hero = game.heroes[0],
    army = game.army,
    team = b.teams[0],
    m = team.muster!,
    units = b.units(0),
    stock = army.reserves,
    yard = b.buildings.find((a) => a.kind === 'yard' && a.owner === 0)!
  b.creatures = []
  function kill(index: number) {
    const u = units[index]
    assert(u.hp > 0)
    u.hp = 0
    game.fallen(u)
  }
  const count = () => army.count(hero)
  const clear = () => {
    for (const u of units)
      if (u.hp) {
        u.x = 620 + 20 * (u.slot % 15)
        u.y = 660 + 20 * Math.floor(u.slot / 15)
      }
  }
  const settle = (tick: number) => {
    game.tick = tick
    const n = office.settle(0)
    team.ground = b.onGround(0)
    if (n) army.refreshRoster(b)
    assert.equal(count(), m.entered + m.paid - m.losses)
    assert.equal(stock[0], 20 + team.supply.produced - m.paid)
    return n
  }
  const beats = (start: number, end: number) => {
    for (let i = start; i <= end; i += 120) settle(i)
  }
  const advance = (n = 1) => {
    for (let i = 0; i < n; i++) {
      game.advance()
      game.fx.length = 0
    }
  }
  return {
    game,
    b,
    office,
    hero,
    army,
    team,
    m,
    units,
    stock,
    yard,
    kill,
    count,
    clear,
    settle,
    beats,
    advance,
  }
}

test('separate preset, allowed only with the fixed-40 opening', () => {
  for (const n of [0, 40, 100, 250] as const) {
    assert.equal(validArmy(n, undefined), true)
    assert.equal(validArmy(n, true), n === 40)
    for (const bad of [false, 0, 1, 'true', null, {}]) assert.equal(validArmy(n, bad), false)
    const setup = {
      plans: [defaultPlan(), defaultPlan()] as [
        ReturnType<typeof defaultPlan>,
        ReturnType<typeof defaultPlan>,
      ],
      seed: 127,
    }
    if (n !== 40) assert.throws(() => new Battle(n, 1, { ...setup, growth: true }), RangeError)
    const fixed = new Battle(n, 1, setup)
    assert.equal(fixed.growth, false)
    assert.equal(fixed.basin?.teams[0].muster, undefined)
    assert.equal(fixed.army.troops[0].length, n + Math.floor(n / 5))
  }
  const { game, team, m, stock, army, units } = field()
  assert.deepEqual([0, 1, 2, 3].map(baseLimit), [40, 80, 150, 250])
  assert.deepEqual(stock, [20, 20])
  assert.equal(units.length, 300)
  assert.equal(team.cap, 40)
  assert.equal(m.entered, 40)
  assert.equal(army.wave[0], 0)
  assert.equal(units[40].serial, 0)
  assert.equal(units[299].serial, 0)
  assert.ok(game.growth)
  assert.ok(!paidSlot(40, 40, 8) && paidSlot(39, 40, 8) && paidSlot(257, 40, 8) && !paidSlot(258, 40, 8))
  for (const s of SIDES) {
    const data = packSeats(game)[s]
    assert.deepEqual(data, pack(game, s))
    const f = unpack(data)
    assert.equal(f.growth, true)
    assert.deepEqual(f.count, [40, 40])
    assert.equal(f.armies[s].length, 300)
    assert.ok(f.armies[s].slice(40).every((u) => u.hp === 0))
  }
})

test('no preloading or free base replacement. The first five distinct IDs enter after exactly ten seconds', () => {
  const { team, m, units, advance, stock, game, count, kill } = field()
  advance(57)
  assert.equal(musterDue(m, game.tick), 0)
  team.points = 100
  advance()
  assert.equal(m.opened, 58)
  assert.equal(musterDue(m, game.tick), 10)
  assert.equal(team.cap, 80)
  kill(0)
  advance(119)
  assert.equal(m.staged, 0)
  advance()
  assert.equal(m.staged, 1)
  advance(479)
  assert.deepEqual([m.staged, m.entered, count()], [4, 40, 39])
  advance()
  assert.deepEqual([m.staged, m.entered, count(), m.sent, m.at], [0, 45, 44, 5, 658])
  assert.equal(units[0].hp, 0)
  assert.deepEqual(
    units.slice(40, 46).map((u) => u.serial),
    [41, 42, 43, 44, 45, 0],
  )
  assert.equal(stock[0], 20)
  assert.equal(units[40].hp, TYPES[units[40].kind].hp)
  assert.ok(dist2(units[40], CAMPS[0]) < 170 ** 2)
  assert.equal(unpack(pack(game, 1)).count[0], 44)
})

test('five firsts then six paid in the same tick, no duplicate pads, serial reuse or duplicate stock debit', () => {
  const { team, m, units, hero, settle, beats, count, kill, stock, game } = field()
  team.era = 1
  game.tick = 20
  for (let i = 0; i < 6; i++) kill(i)
  beats(20, 1100)
  assert.equal(count(), 39)
  assert.deepEqual([m.eligible, m.paid, stock[0], m.entered], [6, 0, 20, 45])
  assert.equal(settle(1219), 0)
  assert.equal(settle(1220), 11)
  assert.deepEqual([m.at, m.sent, m.entered, m.paid, stock[0]], [1220, 5, 50, 6, 14])
  assert.deepEqual([team.supply.at, team.supply.sent, team.supply.forward], [1220, 6, 0])
  const pads = [...units.slice(0, 6), ...units.slice(45, 50)]
  for (const a of pads) {
    assert.ok(a.hp > 0 && dist2(a, hero) >= 16 ** 2)
    for (const b of units) if (b.hp && b !== a) assert.ok(dist2(a, b) >= 16 ** 2)
  }
  assert.ok(units.slice(0, 6).every((u) => u.serial > 300))
  assert.equal(new Set(units.filter((u) => u.hp).map((u) => u.serial)).size, 50)
  assert.equal(game.army.wave[0], 0)
  assert.equal(m.eligible, 0)
  for (const data of packSeats(game)) assert.deepEqual(unpack(data).count, [50, 40])
})

test('yard downtime limits both streams, slots age independently and recovery cannot release a backlog', () => {
  const { game, team, m, units, stock, yard, kill, settle, beats } = field()
  team.era = 1
  yard.hp = 0
  game.tick = 8
  for (let i = 0; i < 9; i++) kill(i)
  beats(8, 1088)
  assert.deepEqual([m.entered, m.staged, m.blocked], [43, 5, 'yard'])
  assert.equal(settle(1208), 7)
  assert.deepEqual([m.entered, m.staged, m.paid, stock[0], team.supply.sent], [46, 2, 4, 16, 4])
  assert.ok(units.slice(4, 9).every((u) => !u.hp))
  yard.hp = yard.max
  beats(1328, 1688)
  assert.equal(m.staged, 5)
  assert.equal(settle(1808), 5)
  assert.equal(m.staged, 0)
  assert.equal(m.blocked, undefined)
  assert.equal(stock[0], 16)
  beats(1928, 2408)
  assert.equal(m.paid, 9)
  assert.equal(stock[0], 11)
})

for (const rally of ['none', 'safe', 'contested'] as const)
  test('occupied home and rear never take credit or consume first lives, rally ' + rally, () => {
    const { game, b, team, m, stock, kill, units, beats, settle } = field()
    team.era = 1
    game.tick = 2
    for (let i = 0; i < 6; i++) kill(i)
    const [x, y] = b.units(1)
    Object.assign(game.heroes[1], CAMPS[0])
    Object.assign(x, { x: 88, y: 562 })
    Object.assign(y, { x: 88, y: 1290 })
    const village = b.sites[0]
    if (rally !== 'none') {
      village.owner = 0
      village.contested = rally === 'contested'
      team.rally = 0
    }
    beats(2, 1202)
    const forward = rally === 'safe' ? 3 : 0
    assert.deepEqual(
      [m.staged, m.entered, m.sent, m.blocked, m.paid, stock[0]],
      [5, 40, 0, 'danger', forward, 20 - forward],
    )
    assert.equal(team.supply.forward, forward)
    assert.equal(team.supply.sent, forward)
    for (let i = 0; i < forward; i++) assert.ok(dist2(village, units[i]) < 130 ** 2)
    Object.assign(y, CAMPS[1])
    assert.equal(settle(1203), 0)
    beats(1322, 1802)
    assert.deepEqual([m.entered, m.sent, m.origin, stock[0]], [45, 5, 'rear', 20 - forward])
    for (const u of units.slice(40, 45)) assert.ok(u.hp && dist2(u, CAMPS[0]) > 240 ** 2)
    beats(1922, 2402)
    assert.equal(m.paid, 6)
    assert.equal(stock[0], 14)
  })

test('first batch never goes forward even if paid reinforcement is split on the same tick', () => {
  const { game, b, team, m, kill, units, beats } = field()
  team.era = 1
  game.tick = 2
  for (let i = 0; i < 6; i++) kill(i)
  const village = b.sites[0]
  village.owner = 0
  team.rally = 0
  beats(2, 1202)
  assert.deepEqual([m.entered, m.paid, team.supply.sent, team.supply.forward], [50, 6, 6, 3])
  for (const u of units.slice(40, 50)) assert.ok(dist2(u, CAMPS[0]) < 240 ** 2)
  assert.equal(units.slice(0, 6).filter((u) => dist2(u, village) < 130 ** 2).length, 3)
})

test('last-moment death cannot borrow an old vacancy, including exactly before 18 s', () => {
  const { game, m, stock, kill, units, settle } = field()
  game.tick = 1
  kill(0)
  settle(1)
  game.tick = 122
  kill(1)
  settle(122)
  assert.deepEqual([m.eligible, m.recoverAt], [0, 1081])
  settle(1080)
  assert.equal(m.eligible, 0)
  settle(1081)
  assert.deepEqual([m.eligible, m.recoverAt], [1, 1202])
  assert.equal(settle(1201), 1)
  assert.equal(units[1].hp, 0)
  assert.equal(stock[0], 19)
  assert.equal(settle(1202), 0)
  assert.deepEqual([m.eligible, m.recoverAt], [1, 0])
  assert.equal(settle(2401), 1)
  assert.equal(stock[0], 18)
  assert.equal(m.paid, 2)
})

test('new soldier handed to an empty seat on the defeat tick keeps one possession life and the entire clock', () => {
  const { game, m, team, hero, advance, kill, army, count, units } = field()
  team.points = 100
  advance(601)
  assert.equal(m.staged, 4)
  for (let i = 0; i < 40; i++) kill(i)
  const previous = hero.life
  hero.hp = 0
  advance()
  assert.equal(hero.back, RETURN_TIME)
  assert.equal(hero.life, previous + 1)
  assert.ok(hero.slot >= 40 && hero.slot < 45)
  assert.equal(units[hero.slot].hp, 0)
  assert.equal(m.losses, 40)
  assert.equal(count(), 5)
  assert.equal(team.ground, 5)
  assert.equal(army.wave[0], WAVE_PERIOD)
  assert.equal(game.exposed[0], false)
  assert.ok(army.closest(0, hero, 100, true))
  assert.equal(unpack(pack(game)).count[0], 5)
  const held = units[hero.slot]
  hero.hp = 0
  advance()
  assert.equal(m.losses, 41)
  assert.equal(held.vacantUntil, game.tick + 1080)
  assert.equal(hero.life, previous + 2)
  assert.ok(hero.back > 29 && hero.back < 30)
  assert.equal(count(), 4)
})

test('no bodies while blocked. Later arrival transfers once, no timer reset, no free extra life on handback', () => {
  const { game, m, team, hero, advance, kill, count, units, b } = field()
  team.points = 100
  advance(2)
  for (let i = 0; i < 40; i++) kill(i)
  hero.hp = 0
  const clear = b.supply.clear.bind(b.supply)
  b.supply.clear = () => false
  advance(600)
  assert.equal(hero.slot, -1)
  assert.equal(count(), 0)
  assert.equal(m.entered, 40)
  const before = hero.back,
    id = hero.life
  assert.ok(before > 19.9 && before < 20.1)
  b.supply.clear = clear
  advance(600)
  assert.equal(hero.life, id + 1)
  assert.ok(hero.back > 9.9 && hero.back < 10.1)
  assert.equal(count(), 5)
  const held = units[hero.slot]
  const serial = held.serial
  assert.equal(unpack(pack(game)).count[0], 5)
  advance(601)
  assert.equal(hero.back, 0)
  assert.equal(hero.slot, -1)
  assert.equal(held.serial, serial)
  assert.ok(held.hp > 0)
  assert.equal(m.losses, 40)
  assert.equal(count(), m.entered + m.paid - 40)
})

test('capture, branch completion, IV, possession and both arrivals share one tick and a single major slot', () => {
  const { game, b, team, m, units, hero, kill, advance, stock, count } = field()
  team.points = MILESTONES[1]
  advance()
  kill(0)
  advance(1187)
  team.points = MILESTONES[2]
  b.land.add(0, -1, 'foundry', { x: 602, y: 1250 }, true)
  team.primary = 'industry'
  team.phase = 1
  const project = b.land.add(0, -1, 'factory', { x: 800, y: 1250 })
  team.path = 'modern'
  const enemy = b.land.add(1, -1, 'factory', hero, true)
  b.land.hit(enemy, 4000, 0)
  game.input(0, { ...neutral(), interact: true })
  advance(1201 - game.tick)
  const loot = b.loot.find((p) => p.kind === 'salvage')!
  assert.notEqual(loot.worker, project.worker)
  const crew = units[loot.worker],
    builder = units[project.worker],
    serial = crew.serial
  // Put each working soldier one production step from completion.
  project.progress = loot.progress = 0.999
  builder.x = project.x
  builder.y = project.y + 60
  hero.x = crew.x = loot.x
  hero.y = crew.y = loot.y
  hero.hp = 0
  team.points = MILESTONES[3]
  assert.deepEqual([team.era, team.phase, m.losses, m.paid, m.entered], [2, 1, 1, 0, 45])
  advance()
  assert.deepEqual(
    [team.era, team.phase, team.major, team.assetSlot, team.native],
    [3, 2, crew.slot, crew.slot, false],
  )
  assert.deepEqual([m.entered, m.sent, m.paid, m.losses, count(), stock[0]], [50, 5, 1, 1, 50, 19])
  assert.deepEqual(
    [hero.slot, hero.kind, hero.back, crew.serial, crew.hp],
    [crew.slot, 'tank', RETURN_TIME, serial, 0],
  )
  for (const data of packSeats(game)) assert.equal(unpack(data).count[0], 50)
  advance(RETURN_TIME * 60 - 1)
  assert.equal(team.native, false)
  assert.equal(hero.slot, crew.slot)
  // Fatal handback on the next first-arrival beat. Expansion cannot
  // replace the lost identity or bypass the native lock while held.
  hero.hp = 0
  advance()
  assert.deepEqual(
    [hero.slot, hero.back, team.major, team.assetSlot, m.entered, count()],
    [-1, 0, -1, -1, 65, 64],
  )
  assert.deepEqual([m.paid, m.losses, m.recoverAt, crew.serial], [1, 2, game.tick + 1080, serial])
  assert(!b.loot.some((l) => l.kind === 'salvage'))
  advance(2)
  assert(team.native && team.major >= 0 && team.major !== crew.slot)
  assert.equal(units.filter((u) => u.hp && TYPES[u.kind].major).length, 1)
  advance(1198)
  assert(crew.hp && crew.serial !== serial && !TYPES[crew.kind].major)
  assert.deepEqual([m.entered, m.paid, m.losses, stock[0], count()], [75, 2, 2, 18, 75])
  assert.equal(unpack(pack(game, 1)).count[0], 75)
})

test('a terminal step cannot spend either queue even when the timers and era agree', () => {
  const { game, team, m, stock, advance, kill, count } = field()
  team.points = 100
  advance()
  kill(0)
  advance(1200)
  const before = { ...m }
  game.camps[1] = 0
  advance()
  assert.equal(game.outcome, 0)
  assert.equal(m.entered, before.entered)
  assert.equal(m.paid, 0)
  assert.equal(stock[0], 20)
  assert.equal(m.staged, 4)
  assert.equal(count(), 44)
  assert.equal(unpack(pack(game)).basin!.record![0].losses, 1)
})

// One-second stock model in the design, using real placement, vacancy
// selection and 30 production samples per second. Remove travel and live
// attacks only. Unlock before the beat, then settle listed losses and arrivals.
for (const [name, early, battles, outage, expected, end] of [
  ['quiet', false, false, false, [100, 160, 250, 250], 480],
  ['three battles', false, true, false, [82, 105, 122, 127], 480],
  ['yard and travel outages', false, true, true, [70, 88, 80, 127], 570],
  ['earlier eras', true, true, false, [77, 100, 117, 127], 485],
] as const)
  test('documented isolated model / ' + name, () => {
    const { game, b, team, m, stock, yard, kill, units, settle, clear, count } = field()
    b.land.add(0, -1, 'barracks', { x: 360, y: 1356 }, true)
    const starts = early ? [0, 65, 115, 175] : MILESTONES
    const casualties = new Map([
      [130, 30],
      [250, 50],
      [430, 80],
    ])
    const safe = b.supply.clear.bind(b.supply)
    let exhausted = 0
    const alive: number[] = []
    for (let second = 1; second <= 640; second++) {
      game.tick = second * 60
      if (second === starts[team.era + 1]) team.era++
      yard.hp = outage && second >= 150 && second < 210 ? 0 : yard.max
      b.supply.clear = outage && second >= 300 && second < 360 ? () => false : safe
      for (let i = 0; i < 30; i++) b.supply.tick(0)
      const n = battles ? (casualties.get(second) ?? 0) : 0
      const victims = units.filter((u) => u.hp).slice(0, n)
      assert.equal(victims.length, n)
      for (const u of victims) kill(u.slot)
      if (settle(game.tick)) clear()
      if (m.entered === 250) exhausted ||= second
      if ([180, 300, 480, 600].includes(second)) alive.push(count())
      if (second === 600 && battles && !outage) {
        assert.deepEqual(
          [m.entered, m.paid, m.losses, count(), stock[0], team.supply.produced],
          [250, 37, 160, 127, 1, 18],
        )
        assert.equal(unpack(pack(game)).count[0], 127)
      }
      game.fx.length = 0
    }
    assert.deepEqual(alive, expected)
    assert.equal(exhausted, end)
  })

test('empty store, last fraction before a 20 s beat, and a real production loss do not create free bodies', () => {
  const { game, b, stock, team, m, kill, settle, count } = field()
  for (let i = 0; i < 20; i++) kill(i)
  settle(1)
  for (let i = 1; i <= 4; i++) settle(1 + 1200 * i)
  assert.equal(stock[0], 0)
  assert.equal(m.paid, 20)
  game.tick = 4802
  kill(29)
  kill(30)
  settle(4802)
  const barracks = b.land.add(0, -1, 'barracks', { x: 360, y: 1356 }, true)
  team.supply.progress = FULL_RECRUIT - 241
  b.supply.tick(0)
  assert.equal(team.supply.progress, FULL_RECRUIT - 1)
  assert.equal(stock[0], 0)
  game.tick = 6002
  barracks.hp = 0
  b.supply.tick(0)
  assert.equal(team.supply.progress, 79)
  assert.equal(team.supply.active, 0)
  assert.equal(settle(6002), 1)
  assert.equal(count(), 39)
  assert.equal(stock[0], 0)
  assert.equal(settle(7202), 0)
  assert.equal(m.paid, 21)
  assert.equal(m.eligible, 1)
  assert.equal(stock[0], 0)
})
