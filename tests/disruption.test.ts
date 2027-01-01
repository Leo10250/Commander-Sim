import assert from 'node:assert/strict'
import test from 'node:test'
import { language, zh } from '../src/i18n'
import type { Basin } from '../src/game/basin'
import { Battle } from '../src/game/battle'
import { defaultPlan, ECONOMY, REWARDS } from '../src/game/content'
import { producerImpact, validDisruption, type RaidReceipt } from '../src/game/disruption'
import { FULL_RECRUIT, income } from '../src/game/economy'
import { economicPoint } from '../src/game/map'
import { CAMPS, reserveSize, SIDES, type Side } from '../src/game/model'
import { pack, packSeats, unpack, unpackExpedition } from '../src/game/wire'
import { effect, lossText, trainingStatus } from '../src/view/insight'
import { siteLine } from '../src/view/workCards'
import { impactText, raidText } from '../src/view/disruption'
import { field, rearLane } from './fixture'

function addTraining(b: Basin, site = -1, owner: Side = 0) {
  const home = site < 0
  const point = economicPoint(home ? CAMPS[owner] : b.sites[site], ECONOMY.indexOf('training'), home, owner)
  return b.land.add(owner, site, 'training', point, true)
}

// Start immediately before a regular, mature, fixed-size wave. The next
// two ticks run the real cap, stock, placement, expenditure and combat.
function ready(n = 15, stock = 50) {
  const f = field(100)
  const { b, game, left } = f
  b.creatures = []
  for (const u of left.slice(0, n)) {
    u.hp = 0
    game.fallen(u)
    u.rest = u.vacantUntil = 0
  }
  game.army.reserves[0] = stock
  if (n) game.army.wave[0] = 1 / 30
  const post = b.buildings.findIndex((p) => p.owner === 0 && p.kind === 'yard')
  const cut = () => b.land.hit(b.buildings[post], 99999, 1)
  const preview = () => {
    b.supply.preview(0)
    b.teams[0].waveSite = b.waveDestination(0) ? b.teams[0].rally : -1
    b.disruption.settle(0)
    return producerImpact(b, game.size, game.army.reserves[0], post)!
  }
  return { ...f, post, cut, preview }
}

for (const [n, stock, before, after] of [
  [0, 50, 0, 0],
  [15, 50, 15, 10],
  [15, 4, 4, 4],
  [4, 50, 4, 4],
  [20, 0, 0, 0],
]) {
  test('yard compares the same actual vacancies and stock ' + n + '/' + stock, () => {
    const { game, preview, cut, tick, blue } = ready(n, stock)
    const x = preview()
    assert.deepEqual(x.paid, !n ? undefined : [before, after])
    assert.equal(x.score > 0, before > after)
    cut()
    tick(2)
    assert.equal(blue.supply.sent, after)
    assert.equal(game.army.reserves[0], stock - after)
    const hit = blue.raids![0]
    assert.equal(hit.paid ?? 0, before - after)
    assert.equal(hit.source, 1)
    assert.equal(hit.squad, undefined)
    for (const f of packSeats(game).map(unpack)) assert.deepEqual(f.basin!.teams[0].raids, blue.raids)
  })
}

test('an odd-tick release shares its damage with this wave, a fresh casualty cannot take an old vacancy', () => {
  const { b, left, preview, cut, tick, blue } = ready(11)
  left[10].rest = 18
  left[10].vacantUntil = 1080
  assert.deepEqual(preview().paid, [10, 10])
  tick(1)
  assert.equal(blue.outlook!.paidAt, 2)
  cut()
  tick(1)
  assert.equal(blue.supply.sent, 10)
  assert.equal(blue.raids![0].paid, undefined)
  assert.equal(b.teams[0].outlook!.paidAt, 1202)
})

for (const forward of [false, true])
  test('only a legal landing can be delayed, forward ' + forward, () => {
    const { game, b, blue, rival, right, preview, cut, tick } = ready()
    Object.assign(rival, CAMPS[0])
    Object.assign(right[0], rearLane(0, -1))
    Object.assign(right[1], rearLane(0, 1))
    if (forward) {
      b.sites[0].owner = 0
      blue.rally = 0
    }
    assert.deepEqual(preview().paid, forward ? [8, 5] : [0, 0])
    assert.equal(blue.supply.rear, 'blocked')
    cut()
    tick(2)
    assert.equal(blue.raids![0].paid ?? 0, forward ? 3 : 0)
    assert.equal(blue.supply.forward, forward ? 5 : 0)
    assert.equal(blue.supply.sent, blue.supply.forward)
    assert.equal(game.army.reserves[0], 50 - blue.supply.sent)
  })

test('training predicts only fundable bonus vacancies, a second live ground takes over', () => {
  const { b, game, blue, tick } = field(40, {}, 'merchant')
  b.creatures = []
  const p = addTraining(b)
  tick(2)
  const preview = () => producerImpact(b, 40, game.army.reserves[0], b.buildings.indexOf(p))!
  assert.deepEqual(preview().cap, [48, 40])
  const forecast = () => impactText(unpack(pack(game)), b.buildings.indexOf(p))
  assert.match(forecast(), /Recruitment 2\.4→0\.8\/min · Army cap 48 → 40/)
  assert.deepEqual(preview().paid, [6, 0])
  game.army.reserves[0] = 0
  // Neither 2.4/min with one ground nor 0.8/min without it funds the first wave.
  assert.deepEqual(preview().paid, [0, 0])
  b.sites[0].owner = 0
  addTraining(b, 0)
  tick(2)
  // Different sites share the cap bonus but both contribute to production.
  const impact = preview()
  assert.equal(impact.backup, undefined)
  assert.equal(impact.cap, undefined)
  assert.deepEqual(impact.rate, [3.2, 2.4])
  assert.match(forecast(), /Recruitment 3\.2→2\.4\/min/)
  assert.doesNotMatch(forecast(), /Army cap/)
  assert.deepEqual(impact.paid, [1, 0])
  assert(impact.score > 0)
  b.land.hit(p, 99999, 1)
  tick(2)
  assert.equal(blue.cap, 48)
  assert.equal(blue.supply.active, 1)
  assert.equal(blue.raids![0].kind, 'training')
  assert.equal(blue.raids![0].missed, 80)
  assert.equal(blue.raids![0].paid, undefined)
})

test('a second training ground at the same site is a backup without extra income', () => {
  const { b, game, blue, tick } = field(40, {}, 'merchant')
  const p = addTraining(b)
  addTraining(b)
  game.army.reserves[0] = 0
  tick(2)
  const impact = producerImpact(b, 40, 0, b.buildings.indexOf(p))!
  assert(impact.backup)
  assert.equal(impact.score, 0)
  assert.equal(blue.supply.active, 1)
  b.land.hit(p, p.hp, 1)
  tick(2)
  assert.equal(blue.cap, 48)
  assert.equal(blue.supply.active, 1)
  assert.equal(blue.supply.progress, 2 * 240)
  assert.equal(blue.raids![0].missed, undefined)
})

for (const kingdoms of [undefined, 'peace', 'war'] as const)
  test('expedition training forecasts match human and AI limits, ' + (kingdoms ?? 'shared'), (ctx) => {
    const previous = zh
    Object.defineProperty(globalThis, 'document', { value: { documentElement: {} }, configurable: true })
    ctx.after(() => {
      language(previous)
      Reflect.deleteProperty(globalThis, 'document')
    })
    const game = new Battle(40, 1, {
      seed: 351, growth: true, adventure: true, opening: true, expedition: true, kingdoms,
      plans: [defaultPlan(), defaultPlan()],
    }, true)
    const b = game.basin!
    for (const seat of SIDES) game.asCaptain(seat, () => {
      b.journey!.founded = true
      b.teams[0].era = 3
    })
    b.teams[1].era = 3
    const camp = addTraining(b)
    const redCamp = addTraining(b, -1, 1)
    const post = b.buildings.indexOf(camp)
    const limit = kingdoms === 'war' ? 125 : 135
    game.advance()
    game.advance()
    if (kingdoms) {
      // The AI still uses the host's raid priorities. Only the forecast changes.
      assert.deepEqual(producerImpact(b, 40, 0, post), { owner: 0, kind: 'training', score: 3 })
    }
    for (const seat of SIDES) game.asCaptain(seat, () => {
      const f = unpackExpedition(pack(game)), v = f.basin!
      const own = producerImpact(v, 40, f.reserves[0], post)!
      assert.deepEqual(v.teams.map((t) => t.cap), [kingdoms ? limit : 300, 300])
      if (kingdoms) {
        assert.equal(own.rate, undefined)
        assert.equal(own.cap, undefined)
        assert.equal(own.paid, undefined)
        assert.equal(own.paidAt, undefined)
      } else {
        assert.deepEqual(own.cap, [300, 270])
        assert.deepEqual(own.rate, [2.4, 0.8])
      }
      for (const cn of [false, true]) {
        language(cn)
        const message = lossText(f, 0, 'training', v.buildings[post])
        const status = trainingStatus(f, 0)
        const home = siteLine(f, 0, -1, '', false)
        if (kingdoms) {
          assert.equal(impactText(f, post), '')
          assert.equal(message, (cn ? '兵力上限不变 · ' : 'Army cap unchanged · ') + limit)
          assert.equal(status, (cn ? '兵力上限 ' : 'Army cap ') + limit)
          assert.doesNotMatch(home, /Reserves|预备兵/)
          assert.equal(effect(f, 0, 'training'), seat
            ? (cn ? '时代 II 起增训远程兵' : 'More ranged troops from Era II')
            : (cn ? '效果已生效' : 'Already active'))
          assert.equal(effect(f, 0, 'yard'), cn ? '在城镇招募' : 'Recruit in towns')
        } else {
          assert.equal(message, cn ? '征兵速度 2.4 → 0.8 人/分钟 · 兵力上限 300 → 270'
            : 'Recruitment 2.4 → 0.8 per min · Army cap 300 → 270')
          assert.match(impactText(f, post), cn ? /兵力上限 300 → 270/ : /Army cap 300 → 270/)
          assert.match(status, cn ? /征兵速度 2\.4 人\/分钟/ : /Recruitment 2\.4 per min/)
        }
        assert.match(impactText(f, b.buildings.indexOf(redCamp)), cn ? /兵力上限 300 → 250/ : /Army cap 300 → 250/)
      }
      const ai = producerImpact(v, 40, f.reserves[1], b.buildings.indexOf(redCamp))!
      assert.deepEqual(ai.cap, [300, 250])
      assert.deepEqual(ai.rate, [2.4, 0.8])
    })
    b.land.disable(camp, 1)
    b.land.disable(redCamp, 1)
    game.advance()
    game.advance()
    for (const seat of SIDES) game.asCaptain(seat, () => {
      const f = unpackExpedition(pack(game)), v = f.basin!
      assert.deepEqual(v.teams.map((t) => t.cap), [kingdoms ? limit : 270, 250])
      for (const cn of [false, true]) {
        language(cn)
        const receipt = raidText(f, 0)
        // The host owns this post. Only a shared kingdom shares its raid receipt.
        if (kingdoms && seat) assert.equal(receipt, '')
        else assert.match(receipt, cn ? /停用.*恢复倒计时/ : /Offline.*Restarts in/)
        if (kingdoms) {
          assert.doesNotMatch(receipt, /income|shortfall|Next wave|征募|下波/)
          assert.equal(effect(f, 0, 'training'), cn ? '时代 II 起增训远程兵' : 'More ranged troops from Era II')
        } else {
          assert.match(receipt, cn ? /少征募.*下波/ : /Recruitment shortfall.*Next wave/)
          assert.equal(lossText(f, 0, 'training'), cn ? '征兵速度 0.8 人/分钟 · 兵力上限 270' : 'Recruitment 0.8 per min · Army cap 270')
          assert.equal(effect(f, 0, 'training'), cn ? '征兵速度 0.8 → 2.4 人/分钟 · 兵力上限 270 → 300'
            : 'Recruitment 0.8 → 2.4 per min · Army cap 270 → 300')
        }
      }
    })
  })

function sharedBeat() {
  const f = field(40, {}, 'merchant', 127, true)
  const { b, game, left, blue, tick } = f
  b.creatures = []
  blue.points = 100
  // Growth starts at tick 1. Start the 20-second paid clock at tick 601
  // to coincide with the second 15-second batch at tick 1801.
  tick(600)
  for (const u of left.slice(0, 8)) {
    u.hp = 0
    game.fallen(u)
  }
  tick(1)
  const post = b.buildings.findIndex((p) => !p.owner && p.kind === 'yard')
  return { ...f, post }
}

test('G compares new and paid streams separately on a shared beat, retaining every vacancy and debit', () => {
  const { b, game, blue, tick, post } = sharedBeat()
  const x = producerImpact(b, 40, game.army.reserves[0], post)!
  assert.deepEqual([x.firstAt, x.first, x.paidAt, x.paid], [901, [3, 2], 1801, [6, 4]])
  b.land.hit(b.buildings[post], 99999, 1)
  tick(300)
  const m = blue.muster!
  assert.deepEqual([m.at, m.entered, m.sent, m.staged, m.paid], [901, 18, 2, 1, 0])
  assert.deepEqual([blue.outlook!.firstAt, blue.outlook!.paidAt], [1801, 1801])
  assert.equal(game.army.reserves[0], 20)
  tick(900)
  const [r] = blue.raids!
  assert.deepEqual([r.first, r.paid], [2, 2])
  assert.deepEqual([m.at, m.entered, m.sent, m.staged], [1801, 20, 2, 1])
  assert.deepEqual([blue.supply.at, m.paid, m.eligible], [1801, 4, 4])
  assert.equal(game.army.reserves[0], 16)
  for (const f of packSeats(game).map(unpack)) {
    assert.deepEqual(f.basin!.teams[0].raids![0], r)
    assert.match(raidText(f, 0), /New delayed 2.*Paid delayed 2/)
  }
})

test('one crowded G pad cannot count against both the first and paid streams', () => {
  for (const damaged of [false, true]) {
    const { b, game, blue, tick, post } = sharedBeat()
    tick(1199)
    // Seven safe pads admit 3 new and 4 paid, or 2 new and 4 paid.
    // Counting the third new recruit's pad again would suggest a fifth paid one.
    const pads = b.supply.firstBatch(0, 7).points
    const clear = b.supply.clear.bind(b.supply)
    b.supply.clear = (s, p) =>
      clear(s, p) && (s === 1 || p === CAMPS[0] || pads.some((q) => q.x === p.x && q.y === p.y))
    assert.equal(b.supply.firstBatch(0, 8).points.length, 7)
    if (damaged) b.land.hit(b.buildings[post], 99999, 1)
    tick(1)
    assert.deepEqual([blue.muster!.at, blue.supply.at], [1801, 1801])
    assert.deepEqual([blue.muster!.sent, blue.supply.sent], [damaged ? 2 : 3, 4])
    assert.equal(game.army.reserves[0], 16)
    if (damaged) {
      assert.equal(blue.raids![0].first, 1)
      assert.equal(blue.raids![0].paid, undefined)
    }
  }
})

test('newly unlocked training positions cannot masquerade as recent deaths after losing the ground', () => {
  const { b, game, left, blue, tick } = field(40, {}, 'merchant', 127, true)
  b.creatures = []
  // Fill the original cap from 16 founders before opening six real vacancies.
  // Otherwise the unused base positions would hide a spurious penalty.
  tick(1 + 8 * 900)
  assert.deepEqual([blue.muster!.entered, game.army.count(game.heroes[0]), blue.cap], [40, 40, 40])
  for (const u of left.slice(0, 6)) {
    u.hp = 0
    game.fallen(u)
  }
  tick(1100)
  const p = addTraining(b)
  tick(1)
  assert.equal(blue.cap, 48)
  const x = producerImpact(b, 40, game.army.reserves[0], b.buildings.indexOf(p))!
  assert(blue.muster!.recoverAt > x.paidAt!)
  assert.deepEqual(x.paid, [6, 6])
  b.land.hit(p, 99999, 1)
  tick(100)
  assert.equal(blue.supply.sent, 6)
  assert.equal(blue.cap, 40)
  assert(left.slice(0, 6).every((u) => u.hp > 0))
})

function incomeTrial(stock = 0) {
  const f = field(100)
  const { b, game } = f
  b.creatures = []
  const p = addTraining(b)
  const post = b.buildings.indexOf(p)
  game.army.reserves[0] = stock
  b.teams[0].cap = b.fieldLimit(0)
  b.supply.refresh(0)
  const pay = (steps: number) => {
    for (let i = 0; i < steps; i++) {
      game.tick += 2
      b.supply.tick(0)
      b.disruption.settle(0)
    }
  }
  return { ...f, post, p, pay }
}

test('a barracks raid leaves the training camp and reserve production intact', () => {
  const { b, blue, tick } = incomeTrial()
  const point = economicPoint(CAMPS[0], ECONOMY.indexOf('barracks'), true, 0)
  const barracks = b.land.add(0, -1, 'barracks', point, true)
  tick(2)
  assert.equal(producerImpact(b, 100, 0, b.buildings.indexOf(barracks))!.rate, undefined)
  assert.equal(blue.supply.progress, 600)
  b.land.hit(barracks, barracks.hp, 1)
  tick(2)
  assert.equal(blue.raids![0].kind, 'barracks')
  assert.equal(blue.raids![0].missed, undefined)
  assert.equal(blue.supply.progress, 1200)
  assert.equal(blue.cap, 120)
})

test('training camp shadow ceiling follows real withdrawals, accrues fractions, and stops on recovery', () => {
  const { b, game, post, blue, p, pay } = incomeTrial(reserveSize(100))
  const impact = producerImpact(b, 100, game.army.reserves[0], post)!
  assert.deepEqual(impact.rate, [6, 2])
  assert.equal(impact.score, 0)
  b.land.hit(p, 99999, 1)
  const r = blue.raids![0]
  pay(300)
  assert.equal(r.missed ?? 0, 0)
  game.army.reserves[0] -= 3
  pay(1)
  assert.equal(r.missed, 400)
  pay(449)
  assert.equal(r.missed, FULL_RECRUIT)
  assert.equal(blue.supply.progress, FULL_RECRUIT / 2)
  assert.equal(game.army.reserves[0], 47)
  // Restore this same producer. A new outage must be a new receipt.
  p.hp = p.max
  p.down = 0
  b.disruption.settle(0)
  assert.equal(r.ended, game.tick)
  pay(300)
  assert.equal(r.missed, FULL_RECRUIT)
  assert.equal(game.army.reserves[0], 48)
  b.land.disable(p, 8)
  b.land.disable(p, 12)
  pay(1)
  assert.equal(blue.raids!.length, 2)
  assert.equal(blue.raids![0].source, -1)
  assert.equal(blue.raids![0].missed, 400)
  assert.equal(blue.raids![1], r)
})

test('partial last recruit is limited by the capped shadow, with no continued shortfall once the store catches up', () => {
  const { b, pay, p, blue, game } = incomeTrial(49)
  b.land.hit(p, 99999, 1)
  blue.supply.progress = FULL_RECRUIT - 350
  pay(1)
  assert.equal(blue.raids![0].missed, 150)
  pay(1)
  assert.equal(blue.raids![0].missed, 0)
  assert.equal(game.army.reserves[0], 50)
  assert.equal(blue.supply.produced, 1)
})

test('overlapping sites split the rate difference once. Capture or slot replacement ends the old meter', () => {
  const { b, p, blue, post, pay } = incomeTrial()
  b.sites[0].owner = 0
  const q = addTraining(b, 0)
  b.supply.refresh(0)
  assert.equal(blue.supply.active, 2)
  b.land.hit(p, 99999, 1)
  b.land.hit(q, 99999, 1)
  pay(70)
  const [village, home] = blue.raids!
  assert.equal(home.missed! + village.missed!, (income(100, 2) - income(100, 0)) * 70)
  assert.equal(home.missed, (income(100, 1) - income(100, 0)) * 70)
  const fromVillage = village.missed!
  b.sites[0].owner = q.owner = 1
  q.serial!++
  pay(1)
  assert(village.displaced)
  assert.equal(village.missed, fromVillage)
  assert.equal(home.missed, 71 * 400)
  const old = home.missed
  b.land.add(0, -1, 'range', p, true, post)
  pay(5)
  assert(home.displaced)
  assert.equal(home.missed, old)
  assert.equal(blue.raids!.length, 2)
})

test('a completed recruit can catch the next wave. Destroying its sole paid source changes that forecast', () => {
  for (const damaged of [false, true]) {
    const { b, game, left, blue, p, post, tick } = incomeTrial()
    left[0].hp = 0
    game.fallen(left[0])
    left[0].rest = left[0].vacantUntil = 0
    blue.supply.progress = FULL_RECRUIT - income(100, 1)
    game.army.wave[0] = 1 / 30
    b.disruption.settle(0)
    const x = producerImpact(b, 100, 0, post)!
    assert.deepEqual(x.cap, [120, 100])
    assert.deepEqual(x.paid, [1, 0])
    if (damaged) b.land.hit(p, p.hp, 1)
    tick(2)
    assert.equal(blue.supply.produced, damaged ? 0 : 1)
    assert.equal(blue.supply.sent, damaged ? 0 : 1)
    assert.equal(left[0].hp > 0, !damaged)
    assert.equal(game.army.reserves[0], 0)
    if (damaged) {
      assert.equal(blue.raids![0].missed, 400)
      assert.equal(blue.raids![0].paid, undefined)
    }
  }
})

test('a temporary world outage closes on the actual return. A fresh raid cannot inherit its cause', () => {
  const { b, blue, red, p, tick, game } = incomeTrial()
  const invader = { x: p.x, y: p.y, kind: 'invader', id: 281 }
  b.land.disable(p, 1, invader)
  tick(60)
  const event = blue.raids![0]
  assert.equal(event.source, -1)
  assert.equal(event.creature, 'invader')
  assert.equal(event.ended, 60)
  assert.equal(event.missed, 30 * 400)
  const points = red.points
  b.land.hit(p, 99999, 1)
  assert.equal(red.points, points + REWARDS.production)
  tick(2)
  assert.equal(blue.raids![0].source, 1)
  assert.equal(blue.raids![0].creature, undefined)
  assert.equal(blue.raids![0].at, 60)
  assert.equal(blue.raids![0].missed, 400)
  assert.equal(event.missed, 30 * 400)
  assert.equal(game.army.reserves[0], 0)
})

test('a life-specific producer hit records its squad only when the target and serial match', () => {
  const { b, blue, red, right, input, tick, game, p } = incomeTrial()
  input({ dispatch: { x: p.x, y: p.y, slot: 2 } }, 1)
  tick(2)
  assert.equal(red.squads[1]?.mission, 'raid')
  const raider = right.find((u) => u.group === 2)!
  assert(raider)
  b.land.hit(p, 99999, 1, raider)
  assert.equal(blue.raids![0].squad, 2)
  tick(2)
  assert.equal(red.squads[1]?.mission, 'return')
  const row = unpack(pack(game)).basin!.teams[0].raids![0]
  assert.equal(row.squad, 2)
  assert.equal(row.serial, p.serial)
  const replacement = b.land.add(0, -1, 'smith', p, true, row.post)
  b.land.hit(replacement, 99999, 1, raider)
  assert.equal(blue.raids![0].squad, undefined)
  assert(blue.raids![1].displaced)
})

test('a raid finishing a world-disabled producer shares one outage and one income calculation', () => {
  const { b, game, blue, red, p, tick } = incomeTrial()
  const source = { id: 314, kind: 'invader', x: p.x, y: p.y }
  const points = red.points
  b.land.disable(p, 1, source)
  tick(20)
  b.land.hit(p, p.hp, 1)
  assert.equal(red.points, points)
  tick(60)
  assert.equal(blue.raids!.length, 1)
  const [r] = blue.raids!
  assert.deepEqual([r.source, r.creature, r.razedAt, r.ended], [-1, 'invader', 20, undefined])
  assert.equal(r.missed, 40 * 400)
  assert.equal(red.points, points)
  for (const f of packSeats(game).map(unpack))
    assert.match(raidText(f, 0), /→ Red raid.*Recruitment shortfall/)
})

test('receipts are bounded and reject fabricated ownership, time, index, type, delay and production claims', () => {
  const { b, game, blue, cut, tick } = ready()
  cut()
  tick(2)
  const row = blue.raids![0]
  assert(validDisruption(b, 0, game.size, game.tick))
  for (const bad of [
    { source: 0 },
    { source: -1, squad: 1 },
    { at: 3 },
    { ended: -1 },
    { slot: 2, post: -1 },
    { serial: row.serial + 1 },
    { kind: 'gate' },
    { paid: -2 },
    { paid: 2.5 },
    { first: 1 },
    { creature: 'zombie' },
    { source: -1, creature: 'bird' },
    { razedAt: 1 },
    { source: -1, razedAt: 3 },
    { displaced: true },
    { missed: FULL_RECRUIT },
    { source: 1, squad: 4 },
  ]) {
    blue.raids = [{ ...row, ...bad } as RaidReceipt]
    assert(!validDisruption(b, 0, game.size, game.tick), JSON.stringify(bad))
    assert.throws(() => unpack(pack(game)), /Bad frame/)
  }
  blue.raids = Array(5).fill(row)
  assert.throws(() => unpack(pack(game)), /Bad frame/)
  blue.raids = [row, { ...row }]
  assert.throws(() => unpack(pack(game)), /Bad frame/)
  blue.raids = [row]
  const future = blue.outlook!
  assert(future)
  for (const bad of [
    { paidAt: 1203 },
    { paidAt: 2 },
    { paidAt: -1 },
    { ready: 301 },
    { noTraining: 500 },
    { noYard: -1 },
    { firstAt: 202, first: 1 },
    { slower: 50 },
  ]) {
    blue.outlook = { ...future, ...bad }
    assert(!validDisruption(b, 0, game.size, game.tick))
    assert.throws(() => unpack(pack(game)), /Bad frame/)
  }
  blue.outlook = future
  for (let i = 0; i < 6; i++) {
    const p = b.land.add(0, -1, 'smith', { x: 270, y: 1200 }, true)
    b.land.hit(p, 99999, 1)
  }
  assert.equal(blue.raids.length, 4)
  assert(validDisruption(b, 0, game.size, game.tick))
})

test('both languages separate the hypothetical ceiling from actual delay, outage age and safety', (ctx) => {
  const previous = zh
  Object.defineProperty(globalThis, 'document', { value: { documentElement: {} }, configurable: true })
  ctx.after(() => {
    language(previous)
    Reflect.deleteProperty(globalThis, 'document')
  })
  const { game, cut, preview, post, tick } = ready(4)
  preview()
  const before = unpack(pack(game))
  cut()
  tick(2)
  const after = unpack(pack(game))
  for (const cn of [false, true]) {
    language(cn)
    assert.match(impactText(before, post), cn ? /15→10.*下波 不变 4/ : /15→10.*Next wave unchanged 4/)
    assert.match(raidText(after, 0), cn ? /红方突袭.*未延误出兵.*自动/ : /Red raid.*No wave delay.*Auto ≥/)
    for (const f of packSeats(game).map(unpack)) assert.equal(raidText(f, 0), raidText(after, 0))
    assert.equal(impactText(after, post), '')
    assert.equal(raidText(after, 1), '')
  }
})
