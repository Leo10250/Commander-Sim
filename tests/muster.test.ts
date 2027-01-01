import test from 'node:test'
import assert from 'node:assert/strict'
import { Battle } from '../src/game/battle'
import { defaultPlan, MILESTONES, TYPES } from '../src/game/content'
import { CAMPS, dist2, neutral, RETURN_TIME, SIDES, WAVE_PERIOD, validArmy } from '../src/game/model'
import { baseLimit, musterDue, paidSlot } from '../src/game/muster'
import { FULL_RECRUIT } from '../src/game/economy'
import { choices } from '../src/game/map'
import { pack, packSeats, unpack } from '../src/game/wire'
import { rearLane } from './fixture'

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
  // Sample every five-second preparation step from the opening at tick 1.
  const beats = (startSeconds: number, endSeconds: number) => {
    for (let s = startSeconds; s <= endSeconds; s += 5) settle(1 + s * 60)
  }
  // A loss ten seconds into the levy puts the first paid wave on the
  // second home batch, thirty seconds after the opening tick.
  const alignWaves = (losses: number) => {
    beats(0, 5)
    game.tick = 601
    for (let i = 0; i < losses; i++) kill(i)
    settle(601)
    assert.equal(army.wave[0], 20)
  }
  const addTraining = () => {
    const post = choices(b, 0).find((p) => p.target === -1 && p.action === 'training')
    assert.ok(post && !post.blocked)
    return b.land.add(0, -1, 'training', post, true)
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
    alignWaves,
    addTraining,
    advance,
  }
}

test('separate preset, allowed only with the 40-slot opening and 16 founders', () => {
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
  assert.equal(m.entered, 16)
  assert.equal(army.wave[0], 0)
  assert.ok(units.slice(0, 16).every((u, i) => u.hp > 0 && u.serial === i + 1))
  assert.ok(units.slice(16).every((u) => !u.hp && u.serial === 0))
  assert.ok(game.growth)
  assert.ok(paidSlot(15, 16, 8) && !paidSlot(16, 16, 8))
  assert.ok(!paidSlot(40, 40, 8) && paidSlot(39, 40, 8) && paidSlot(257, 40, 8) && !paidSlot(258, 40, 8))
  for (const s of SIDES) {
    const data = packSeats(game)[s]
    assert.deepEqual(data, pack(game, s))
    const f = unpack(data)
    assert.equal(f.growth, true)
    assert.deepEqual(f.count, [16, 16])
    assert.equal(f.armies[s].length, 300)
    assert.ok(f.armies[s].slice(16).every((u) => u.hp === 0))
  }
})

test('no preloading or free base replacement. The first three distinct IDs enter after exactly fifteen seconds', () => {
  const { team, m, units, advance, stock, game, count, kill } = field()
  assert.equal(musterDue(m, game.tick), 0)
  advance()
  assert.equal(m.opened, 1)
  assert.equal(musterDue(m, game.tick), 15)
  kill(0)
  advance(299)
  assert.equal(m.staged, 0)
  advance()
  assert.equal(m.staged, 1)
  // Changing era opens more slots without restarting the existing queue.
  team.points = MILESTONES[1]
  advance()
  assert.deepEqual([team.cap, m.opened, m.staged], [80, 1, 1])
  advance(598)
  assert.deepEqual([m.staged, m.entered, count()], [2, 16, 15])
  advance()
  assert.deepEqual([m.staged, m.entered, count(), m.sent, m.at], [0, 19, 18, 3, 901])
  assert.equal(units[0].hp, 0)
  assert.deepEqual(
    units.slice(16, 20).map((u) => u.serial),
    [17, 18, 19, 0],
  )
  assert.equal(stock[0], 20)
  for (const u of units.slice(16, 19)) {
    assert.equal(u.hp, TYPES[u.kind].hp)
    assert.ok(dist2(u, CAMPS[0]) < 170 ** 2)
  }
  assert.equal(unpack(pack(game, 1)).count[0], 18)
})

test('an era cap prevents preloading even after a death opens a paid slot', () => {
  const { team, m, units, kill, settle, beats, count, stock } = field()
  beats(0, 120)
  assert.deepEqual([m.entered, count(), m.staged], [40, 40, 0])
  kill(0)
  settle(7202)
  beats(125, 130)
  assert.deepEqual([m.staged, count()], [0, 39])
  team.era = 1
  assert.equal(settle(8101), 1)
  assert.deepEqual([m.entered, m.sent, units[0].hp, units[40].serial, stock[0]], [41, 1, 0, 41, 20])
  assert.equal(settle(8401), 0)
  assert.equal(settle(8402), 1)
  assert.ok(units[0].hp > 0 && units[0].serial > 300)
  assert.deepEqual([count(), stock[0]], [41, 19])
})

test('three firsts then six paid in the same tick, no duplicate pads, serial reuse or duplicate stock debit', () => {
  const { team, m, units, hero, settle, beats, count, alignWaves, stock, game } = field()
  team.era = 1
  alignWaves(6)
  beats(15, 25)
  assert.equal(count(), 13)
  assert.equal(settle(1681), 0)
  assert.deepEqual([m.eligible, m.paid, stock[0], m.entered], [6, 0, 20, 19])
  assert.equal(settle(1800), 0)
  assert.equal(settle(1801), 9)
  assert.deepEqual([m.at, m.sent, m.entered, m.paid, stock[0]], [1801, 3, 22, 6, 14])
  assert.deepEqual([team.supply.at, team.supply.sent, team.supply.forward], [1801, 6, 0])
  const pads = [...units.slice(0, 6), ...units.slice(19, 22)]
  for (const a of pads) {
    assert.ok(a.hp > 0 && dist2(a, hero) >= 16 ** 2)
    for (const b of units) if (b.hp && b !== a) assert.ok(dist2(a, b) >= 16 ** 2)
  }
  assert.ok(units.slice(0, 6).every((u) => u.serial > 300))
  assert.equal(new Set(units.filter((u) => u.hp).map((u) => u.serial)).size, 22)
  assert.equal(game.army.wave[0], 0)
  assert.equal(m.eligible, 0)
  for (const data of packSeats(game)) assert.deepEqual(unpack(data).count, [22, 16])
})

test('yard downtime limits both streams, slots age independently and recovery cannot release a backlog', () => {
  const { team, m, units, stock, yard, alignWaves, settle, beats } = field()
  team.era = 1
  yard.hp = 0
  alignWaves(9)
  beats(15, 25)
  assert.deepEqual([m.entered, m.staged, m.blocked], [18, 3, 'yard'])
  assert.equal(settle(1801), 6)
  assert.deepEqual([m.entered, m.staged, m.paid, stock[0], team.supply.sent], [20, 1, 4, 16, 4])
  assert.ok(units.slice(4, 9).every((u) => !u.hp))
  yard.hp = yard.max
  beats(35, 40)
  assert.equal(m.staged, 3)
  assert.equal(settle(2701), 3)
  assert.equal(m.staged, 0)
  assert.equal(m.blocked, undefined)
  assert.equal(stock[0], 16)
  assert.equal(settle(3001), 5)
  assert.equal(m.paid, 9)
  assert.equal(stock[0], 11)
})

for (const rally of ['none', 'safe', 'contested'] as const)
  test('occupied home and rear never take credit or consume first lives, rally ' + rally, () => {
    const { game, b, team, m, stock, alignWaves, units, beats, settle } = field()
    team.era = 1
    alignWaves(6)
    const [north, south] = b.units(1)
    Object.assign(game.heroes[1], CAMPS[0])
    Object.assign(north, rearLane(0, -1))
    Object.assign(south, rearLane(0, 1))
    const village = b.sites[0]
    if (rally !== 'none') {
      village.owner = 0
      village.contested = rally === 'contested'
      team.rally = 0
    }
    beats(15, 30)
    const forward = rally === 'safe' ? 3 : 0
    assert.deepEqual(
      [m.staged, m.entered, m.sent, m.blocked, m.paid, stock[0]],
      [3, 16, 0, 'danger', forward, 20 - forward],
    )
    assert.equal(team.supply.forward, forward)
    assert.equal(team.supply.sent, forward)
    for (let i = 0; i < forward; i++) assert.ok(dist2(village, units[i]) < 130 ** 2)
    Object.assign(south, CAMPS[1])
    assert.equal(settle(1802), 0)
    beats(35, 45)
    assert.deepEqual([m.entered, m.sent, m.origin, stock[0]], [19, 3, 'rear', 20 - forward])
    for (const u of units.slice(16, 19)) assert.ok(u.hp && u.y > CAMPS[0].y + 240)
    assert.equal(settle(3001), 6 - forward)
    assert.equal(m.paid, 6)
    assert.equal(stock[0], 14)
  })

test('first batch never goes forward even if paid reinforcement is split on the same tick', () => {
  const { b, team, m, alignWaves, units, beats } = field()
  team.era = 1
  alignWaves(6)
  const village = b.sites[0]
  village.owner = 0
  team.rally = 0
  beats(15, 30)
  assert.deepEqual([m.at, team.supply.at], [1801, 1801])
  assert.deepEqual([m.entered, m.paid, team.supply.sent, team.supply.forward], [22, 6, 6, 3])
  for (const u of units.slice(16, 22)) assert.ok(u.hp && dist2(u, CAMPS[0]) < 240 ** 2)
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
  advance(900)
  assert.equal(m.staged, 2)
  for (let i = 0; i < 16; i++) kill(i)
  const previous = hero.life
  hero.hp = 0
  advance()
  assert.equal(hero.back, RETURN_TIME)
  assert.equal(hero.life, previous + 1)
  assert.ok(hero.slot >= 16 && hero.slot < 19)
  assert.equal(units[hero.slot].hp, 0)
  assert.equal(m.losses, 16)
  assert.equal(count(), 3)
  assert.equal(team.ground, 3)
  assert.equal(army.wave[0], WAVE_PERIOD)
  assert.equal(game.exposed[0], false)
  assert.ok(army.closest(0, hero, 100, true))
  assert.equal(unpack(pack(game)).count[0], 3)
  const held = units[hero.slot]
  hero.hp = 0
  advance()
  assert.equal(m.losses, 17)
  assert.equal(held.vacantUntil, game.tick + 1080)
  assert.equal(hero.life, previous + 2)
  assert.ok(hero.back > 29 && hero.back < 30)
  assert.equal(count(), 2)
})

test('no bodies while blocked. Later arrival transfers once, no timer reset, no free extra life on handback', () => {
  const { game, m, team, hero, advance, kill, count, units, b } = field()
  team.points = 100
  advance(300)
  for (let i = 0; i < 16; i++) kill(i)
  hero.hp = 0
  const clear = b.supply.clear.bind(b.supply)
  b.supply.clear = () => false
  // Block the first home batch and the entire first replacement wave.
  advance(1201)
  assert.equal(hero.slot, -1)
  assert.equal(count(), 0)
  assert.deepEqual([m.entered, m.blocked, m.paid, team.supply.at], [16, 'danger', 0, 1501])
  const id = hero.life
  assert.ok(Math.abs(hero.back - 10) < 1e-8)
  b.supply.clear = clear
  advance(300)
  assert.equal(hero.life, id + 1)
  assert.ok(Math.abs(hero.back - 5) < 1e-8)
  assert.equal(count(), 3)
  const held = units[hero.slot]
  const serial = held.serial
  assert.equal(unpack(pack(game)).count[0], 3)
  advance(300)
  assert.equal(hero.back, 0)
  assert.equal(hero.slot, -1)
  assert.equal(held.serial, serial)
  assert.ok(held.hp > 0)
  assert.deepEqual([m.entered, m.paid, m.losses, count()], [19, 0, 16, 3])
})

test('capture, branch choice, IV, possession and both arrivals share one tick and a single major slot', () => {
  const { game, b, team, m, units, hero, kill, advance, stock, count } = field()
  // Open on an even tick so both arrivals coincide with the 30 Hz capture
  // and era checks. Start the replacement clock ten seconds later.
  game.tick = 1
  team.points = MILESTONES[1]
  advance(600)
  kill(0)
  advance(1187)
  team.points = MILESTONES[2]
  game.input(0, { ...neutral(), lineage: 'industry' })
  b.land.drop('salvage', hero)
  game.input(0, { ...neutral(), interact: true })
  advance(1801 - game.tick)
  const loot = b.loot.find((p) => p.kind === 'salvage')!
  assert(loot.worker >= 0)
  const crew = units[loot.worker],
    serial = crew.serial
  loot.progress = 0.999
  hero.x = crew.x = loot.x
  hero.y = crew.y = loot.y
  hero.hp = 0
  game.input(0, { ...neutral(), lineage: 'modern' })
  team.points = MILESTONES[3]
  assert.deepEqual([team.era, team.phase, m.losses, m.paid, m.entered], [2, 1, 1, 0, 19])
  advance()
  assert.deepEqual(
    [team.era, team.phase, team.major, team.assetSlot, team.native],
    [3, 2, crew.slot, crew.slot, false],
  )
  assert.deepEqual([m.at, team.supply.at, game.tick], [1802, 1802, 1802])
  assert.deepEqual([m.entered, m.sent, m.paid, m.losses, count(), stock[0]], [22, 3, 1, 1, 22, 19])
  assert.deepEqual(
    [hero.slot, hero.kind, hero.back, crew.serial, crew.hp],
    [crew.slot, 'tank', RETURN_TIME, serial, 0],
  )
  for (const data of packSeats(game)) assert.equal(unpack(data).count[0], 22)
  advance(RETURN_TIME * 60 - 1)
  assert.equal(team.native, false)
  assert.equal(hero.slot, crew.slot)
  // Fatal handback on a first-arrival beat. Expansion cannot
  // replace the lost identity or bypass the native lock while held.
  hero.hp = 0
  advance()
  assert.deepEqual(
    [hero.slot, hero.back, team.major, team.assetSlot, m.entered, count()],
    [-1, 0, -1, -1, 28, 27],
  )
  assert.deepEqual([m.paid, m.losses, m.recoverAt, crew.serial], [1, 2, game.tick + 1080, serial])
  assert(!b.loot.some((l) => l.kind === 'salvage'))
  advance(2)
  assert(team.native && team.major >= 0 && team.major !== crew.slot)
  assert.equal(units.filter((u) => u.hp && TYPES[u.kind].major).length, 1)
  advance(1198)
  assert(crew.hp && crew.serial !== serial && !TYPES[crew.kind].major)
  assert.deepEqual([m.entered, m.paid, m.losses, stock[0], count()], [31, 2, 2, 18, 31])
  assert.equal(unpack(pack(game, 1)).count[0], 31)
})

test('a terminal step cannot spend either queue even when the timers and era agree', () => {
  const { game, team, m, stock, advance, kill, count } = field()
  team.points = 100
  advance(600)
  kill(0)
  advance(1200)
  const before = { ...m }
  assert.deepEqual([before.entered, before.staged, before.eligible], [19, 2, 1])
  assert.equal(game.army.wave[0], 1 / 60)
  assert.equal(musterDue(m, game.tick), 1 / 60)
  game.camps[1] = 0
  advance()
  assert.equal(game.outcome, 0)
  assert.equal(m.entered, before.entered)
  assert.equal(m.paid, 0)
  assert.equal(stock[0], 20)
  assert.equal(m.staged, 2)
  assert.equal(count(), 18)
  assert.equal(unpack(pack(game)).basin!.record![0].losses, 1)
})

// One-second stock model with real placement and 30 production samples per
// second. From second 1 it takes 78 batches of three to go from 16 to 250.
// One training camp opens 20% bonus slots and earns one reserve per 25 s
// below full stock. A minute without a yard costs four first arrivals and a
// minute without safe routes costs twelve more, delaying the cap by six beats.
const censusSeconds = [90, 180, 300, 345, 480, 600, 630, 1199]
for (const [name, early, battles, outage, expected, end, training = true] of [
  ['quiet without training', false, false, false, [31, 49, 73, 82, 109, 133, 139, 250], 1171, false],
  ['quiet', false, false, false, [39, 65, 103, 112, 147, 175, 182, 300], 1171],
  ['three battles', false, true, false, [39, 44, 23, 34, 66, 95, 23, 156], 1171],
  ['yard and travel outages', false, true, true, [39, 41, 19, 19, 50, 79, 7, 143], 1261],
  ['earlier eras', true, true, false, [45, 45, 23, 34, 67, 95, 22, 156], 1171],
] as const)
  test('documented isolated model / ' + name, () => {
    const { game, b, team, m, stock, yard, kill, units, settle, clear, count, addTraining } = field()
    if (training) addTraining()
    // Script era unlocks as if earning one point each second. Actual passive
    // income is one point every 3 s in era I and every 5 s thereafter, with
    // the last 15 points toward era IV requiring active play.
    const starts = early ? [0, 65, 115, 175] : MILESTONES
    const casualties = new Map([
      [130, 30],
      [250, 50],
      // Even with both outages there must be 80 real troops left to lose.
      [630, 80],
    ])
    const safe = b.supply.clear.bind(b.supply)
    let exhausted = 0
    const alive: number[] = []
    // Check the last live second on the wire. Only the isolated office
    // continues beyond match time to measure exhaustion after the outages.
    for (let second = 1; second <= Math.max(1200, end + 15); second++) {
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
      if (!training) {
        const batches = Math.floor((second - 1) / 15)
        assert.equal(count(), Math.min(250, 16 + batches * 3))
        assert.deepEqual([m.paid, m.losses, stock[0], team.supply.produced], [0, 0, 20, 0])
      }
      if (censusSeconds.includes(second)) alive.push(count())
      if (second === 600 && battles && !outage) {
        assert.deepEqual(
          [m.entered, m.paid, m.losses, count(), stock[0], team.supply.produced],
          [133, 42, 80, 95, 1, 23],
        )
        assert.equal(unpack(pack(game)).count[0], 95)
      }
      if (second === 1199) {
        assert.deepEqual(
          [m.entered, m.paid, m.losses, stock[0], team.supply.produced],
          training
            ? [outage ? 237 : 250, battles ? 66 : 50, battles ? 160 : 0, battles ? 1 : 17, 47]
            : [250, 0, 0, 20, 0],
        )
        assert.equal(unpack(pack(game)).count[0], expected.at(-1))
      }
      game.fx.length = 0
    }
    assert.deepEqual(alive, expected)
    assert.equal(exhausted, end)
    assert.equal(musterDue(m, game.tick), 0)
    if (!training) {
      // Another full beat has passed. No new queue, receipt or bonus identity.
      assert.deepEqual([team.cap, m.entered, m.staged, m.at, game.army.wave[0]], [250, 250, 0, 1171 * 60, 0])
      assert.ok(units.slice(250).every((u) => !u.hp && u.serial === 0))
    }
  })

test('empty store, last fraction before a 20 s beat, and a real production loss do not create free bodies', () => {
  const { game, b, stock, team, m, kill, settle, beats, count, addTraining, clear } = field()
  // Reach the era I cap before draining stock so free arrivals cannot mask
  // a missing or extra paid replacement.
  beats(0, 120)
  assert.equal(count(), 40)
  clear()
  for (let i = 0; i < 20; i++) kill(i)
  const interval = 20 * 60
  settle(game.tick + 1)
  for (const arrivals of [6, 6, 6, 2]) assert.equal(settle(game.tick + interval), arrivals)
  assert.equal(stock[0], 0)
  assert.equal(m.paid, 20)
  game.tick += 2
  kill(29)
  kill(30)
  settle(game.tick)
  const due = game.tick + interval
  game.tick = due - 2
  const training = addTraining()
  team.supply.progress = FULL_RECRUIT - 241
  b.supply.tick(0)
  assert.equal(team.supply.progress, FULL_RECRUIT - 1)
  assert.equal(team.supply.active, 1)
  assert.equal(settle(due - 2), 0)
  assert.equal(stock[0], 0)
  game.tick = due
  b.land.hit(training, training.hp, 1)
  assert.equal(training.hp, 0)
  b.supply.tick(0)
  assert.equal(team.supply.progress, 79)
  assert.equal(team.supply.active, 0)
  assert.equal(settle(due), 1)
  assert.equal(count(), 39)
  assert.equal(stock[0], 0)
  assert.equal(settle(due + interval), 0)
  assert.equal(m.paid, 21)
  assert.equal(m.eligible, 1)
  assert.equal(stock[0], 0)
})
