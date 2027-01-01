import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan, kindIndex, MILESTONES } from '../src/game/content'
import { choices, worksOrder } from '../src/game/map'
import { siteLine } from '../src/view/workCards'
import { traditions } from '../src/game/founding'
import { CAMPS, homeSign, REPLACEMENT_DELAY, SIDES, type Frame, type Kingdoms, type Side } from '../src/game/model'
import { FieldIntel, visibility } from '../src/game/vision'
import { deployTrial } from '../src/game/warTrial'
import { pack, packSeats, unpack, unpackExpedition } from '../src/game/wire'
import { language, zh } from '../src/i18n'
import { growthRecap, growthRule, growthStatus, homeArrivals } from '../src/view/growth'
import { effect, lossText } from '../src/view/insight'
import { SupplyCard } from '../src/view/supply'
import { rearLane } from './fixture'

function scene() {
  const game = new Battle(40, 1, { plans: [defaultPlan(), defaultPlan()], seed: 127, growth: true })
  const b = game.basin!
  b.creatures = []
  const intel = SIDES.map(() => new FieldIntel())
  const frames = () => {
    const views = packSeats(game).map(unpack)
    for (const s of SIDES) intel[s].project(views[s], s)
    return views
  }
  const until = (at: number) => {
    while (game.tick < at && game.outcome === null) {
      game.advance()
      game.fx.length = 0
    }
    assert.equal(game.tick, at)
  }
  const lose = (n: number) => {
    for (const u of b.units(0).slice(0, n)) {
      assert.ok(u.hp)
      u.hp = 0
      game.fallen(u)
    }
  }
  // Isolate income and muster from travel and combat. March each batch
  // off the arrival pads, then settle a live tick before reading the HUD.
  const recruitUntil = (tick: number) => {
    const home = CAMPS[0]
    while (game.tick < tick) {
      game.tick++
      if (game.tick % 2 === 0) b.supply.tick(0)
      if (!b.muster!.settle(0)) continue
      for (const u of b.units(0)) if (u.hp) {
        u.x = home.x + homeSign(0) * (500 + (u.slot % 20) * 22)
        u.y = home.y + Math.floor(u.slot / 20) * 22
      }
    }
    game.army.refreshRoster(b)
  }
  return { game, b, frames, until, lose, recruitUntil }
}

// Render the real Z card without a browser. Browser tests cover the focus,
// scroll position, actual controls and both room layouts.
function supply(f: Frame, seat: Side, side: Side = 0) {
  if (side !== seat) assert.equal(visibility(f, seat, CAMPS[side]), 2)
  const el = { innerHTML: '', setAttribute() {}, focus() {} }
  const root = { querySelector: () => el, querySelectorAll: () => SIDES.map(() => ({ setAttribute() {} })) }
  const card = new SupplyCard(root as unknown as HTMLElement, seat)
  card.toggle(side)
  card.update(f)
  return el.innerHTML.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ')
}

for (const me of SIDES)
  test(`leaving a scouted camp closes its live roster without closing our own, seat ${me}`, () => {
    const { game, frames, until } = scene()
    const them = me ? 0 : 1
    const hero = game.heroes[me], base = CAMPS[them]
    const scout = () => Object.assign(hero, { x: base.x + homeSign(them) * 400, y: base.y })
    const el = { hidden: true, innerHTML: '', setAttribute() {}, focus() {} }
    const expanded = [false, false]
    const buttons = SIDES.map(s => ({ setAttribute(name:string, value:string) {
      if (name === 'aria-expanded') expanded[s] = value === 'true'
    } }))
    const root = { querySelector: () => el, querySelectorAll: () => buttons }
    const card = new SupplyCard(root as unknown as HTMLElement, me)
    scout()
    until(12)
    card.toggle(them)
    const seen = frames()[me]
    assert.equal(visibility(seen, me, base), 2)
    card.update(seen)
    assert.ok(!el.hidden && expanded[them])
    assert.match(el.innerHTML, /First arrivals/)
    Object.assign(hero, CAMPS[me])
    until(24)
    const fog = frames()[me]
    assert.equal(visibility(fog, me, base), 1)
    card.update(fog)
    assert.ok(el.hidden && !expanded[them])
    assert.equal(el.innerHTML, '')
    // A stale click and regained sight must not silently reopen the card.
    card.toggle(them)
    card.update(fog)
    scout()
    const again = frames()[me]
    card.update(again)
    assert.ok(el.hidden && !expanded[them])
    card.toggle(them)
    card.update(again)
    assert.ok(!el.hidden && expanded[them])
    assert.match(el.innerHTML, /First arrivals/)
    card.toggle(me)
    card.update(fog)
    assert.ok(!el.hidden && expanded[me] && !expanded[them])
    assert.match(el.innerHTML, /First arrivals/)
  })

test('G shows only actual arrivals at home and the whole wave on both scoreboards and Z cards', () => {
  const { game, b, frames, until, lose } = scene()
  for (const tick of [0, 1]) {
    until(tick)
    const first = frames()[0]
    assert.equal(first.armies[0].filter(u => u.hp && u.guard).length, 4)
    assert.equal(first.armies[0].filter(u => u.hp && !u.guard).length, 12)
    assert.equal(growthStatus(first, 0).message, 'New 15s')
    const card = supply(first, 0)
    assert.match(card, /Start 16 \+0 Unfielded 234 Unlocked 24 · Staged 0/)
    assert.match(card, /Free at home ≤3 \/ 15s Next in 15s/)
    assert.match(card, /No slots to fill/)
  }
  b.teams[0].points = MILESTONES[1]
  b.sites[0].owner = 0
  b.teams[0].rally = 0
  // Start the 20s replacement clock 10s into the two 15s batches.
  until(600)
  lose(5)
  until(601)
  const waiting = frames()[0]
  assert.equal(growthStatus(waiting, 0).message, 'New 5s · Wave 20s')
  assert.match(supply(waiting, 0), /Eligible slots 0 Next slot in 18s/)
  until(900)
  assert.equal(homeArrivals(frames()[0], 0), undefined)
  until(901)
  assert.deepEqual(homeArrivals(frames()[0], 0), { first: 'First arrivals +3', wave: '' })
  until(1679)
  // Scout the enemy camp and yard without obstructing their arrival pads.
  assert.equal(visibility(frames()[1], 1, CAMPS[0]), 0)
  Object.assign(game.heroes[1], { x: CAMPS[0].x + homeSign(0) * 400, y: CAMPS[0].y })
  until(1680)
  assert.match(supply(frames()[1], 1), /Eligible slots 5 .*If safe now ≤5/)
  until(1801)
  const views = frames()
  for (const seat of SIDES) {
    const f = views[seat]
    const team = f.basin!.teams[0]
    assert.equal(team.muster!.at, team.supply.at)
    assert.equal(team.supply.forward, 3)
    assert.deepEqual(homeArrivals(f, 0), { first: 'First arrivals +3', wave: 'Replacements +2' })
    assert.equal(growthStatus(f, 0).message, 'New +3 · Wave +5')
    const z = supply(f, seat)
    assert.match(z, /Alive 22 \/ 80 Lost 5/)
    assert.match(z, /First arrivals Start 16 \+6 .*Last 0:30 Camp \+3/)
    assert.match(z, /Replacements From reserves \+5 Reserves 15 \/ 20/)
    assert.match(z, /Last 0:30 Ashwick \+3 · Camp \+2/)
    const recap = growthRecap(f, seat).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ')
    assert.match(recap, seat ? /You 16 \+6 \+0 −0 22 Enemy 16 \+6 \+5 −5 22/
      : /You 16 \+6 \+5 −5 22 Enemy 16 \+6 \+0 −0 22/)
  }
  until(1951)
  assert.equal(homeArrivals(frames()[0], 0), undefined)
  assert.equal(growthStatus(frames()[0], 0).message, 'New 13s')
})

test('G reports the rear road when the camp is unsafe without debiting a reserve', () => {
  const { b, frames, until } = scene()
  until(900)
  Object.assign(b.units(1)[0], CAMPS[0])
  until(901)
  const f = frames()[1]
  assert.deepEqual(homeArrivals(f, 0), { first: 'First arrivals +3', wave: '' })
  assert.match(supply(f, 1), /Home \+3 · Rear used .*From reserves \+0 Reserves 20 \/ 20/)
})

test('G carries both kinds of blocked receipt without counting a held batch or a refused wave', () => {
  const { b, frames, until, lose } = scene()
  b.teams[0].points = MILESTONES[1]
  until(600)
  lose(5)
  until(900)
  const yard = b.buildings.find((p) => p.owner === 0 && p.kind === 'yard')!
  b.land.disable(yard, 20)
  until(901)
  const first = frames()[0]
  assert.match(supply(first, 0), /Yard down .*Staged 1 .*Camp \+2 · Yard down .*Wave ≤4/)
  assert.equal(effect(first, 0, 'yard'), 'New ≤2 → 3 · Wave ≤4 → 6')
  until(1800)
  const [center, north, south] = b.units(1)
  Object.assign(center, CAMPS[0])
  Object.assign(north, rearLane(0, -1))
  Object.assign(south, rearLane(0, 1))
  until(1801)
  const f = frames()[1]
  assert.equal(growthStatus(f, 0).message, 'New held · Wave held')
  assert.equal(homeArrivals(f, 0), undefined)
  assert.match(supply(f, 1), /Alive 13 \/ 80 Lost 5 .*Staged 3 .*No safe exit .*From reserves \+0 Reserves 20 \/ 20 .*No safe route/)
})

test('G waits for era II only after all 40 opening slots have arrived', () => {
  const { recruitUntil, until, frames } = scene()
  recruitUntil(120 * 60 + 1)
  until(123 * 60)
  const f = frames()[0]
  assert.equal(growthStatus(f, 0).message, 'New at II')
  assert.match(supply(f, 0), /Alive 40 \/ 40 .*Start 16 \+24 Unfielded 210 Unlocked 0 · Staged 0 .*Next era/)
})

test('G previews the current training bonus, preserves over-cap survivors and ends the first stream', () => {
  const { game, b, frames, until, lose, recruitUntil } = scene()
  b.teams[0].points = MILESTONES[3]
  until(6)
  assert.equal(effect(frames()[0], 0, 'training', true), '0.8 → 2.4/min · Army cap 250 → 300')
  // Open training at 6:30. The 20 reserves plus 30 recruits at 2.4/min
  // fill the 50 bonus slots just as the last free batch arrives at 19:30.
  recruitUntil(390 * 60)
  const home = CAMPS[0]
  const training = b.land.add(0, -1, 'training', { x: home.x - homeSign(0) * 220, y: home.y }, true)
  recruitUntil(1176 * 60)
  until(game.tick + 2)
  const full = frames()[0]
  const post = full.basin!.buildings[b.buildings.indexOf(training)]
  assert.equal(lossText(full, 0, 'training', post), 'Recruitment 2.4 → 0.8 per min · Army cap 300 → 250')
  assert.match(supply(full, 0), /Alive 300 \/ 300 .*Base cap 250 Training Camp \+50 .*From reserves \+50 Reserves 0 \/ 20/)
  assert.equal(growthStatus(full, 0).message, 'Growth complete')
  lose(4)
  const restart = game.tick + 2 * 60
  b.land.disable(training, 2)
  until(game.tick + 2)
  const offline = frames()[0]
  assert.match(supply(offline, 0), /Alive 296 \/ 250 Lost 4 .*Above cap .*Start 16 \+234/)
  assert.ok(offline.armies[0].slice(250).every(u => u.hp))
  assert.equal(growthStatus(offline, 0).message, 'Over cap')
  until(restart)
  assert.equal(training.down, 0)
  const restored = frames()[0]
  assert.match(supply(restored, 0), /Alive 296 \/ 300 .*Base cap 250 Training Camp \+50/)
  assert.equal(growthStatus(restored, 0).message, 'Recruiting')
  recruitUntil(game.tick + 9 * 60)
  until(game.tick + 2)
  assert.equal(growthStatus(frames()[0], 0).message, 'Wave 11s')
})

function expedition(kingdoms?: Kingdoms) {
  const game = new Battle(40, 1, {
    plans: [defaultPlan(), defaultPlan()], seed: 351, growth: true,
    adventure: true, opening: true, expedition: true, kingdoms,
  }, true)
  const b = game.basin!, journey = b.journey!
  const step = () => { for (let i = 0; i < 6; i++) game.advance() }
  // Both captains receive their local company as side zero.
  const frame = (seat: Side) => game.asCaptain(seat, () => {
    const f = unpackExpedition(pack(game))
    new FieldIntel().project(f, 0)
    return f
  })
  step()
  return { game, b, journey, step, frame }
}

for (const mode of [undefined, 'peace', 'war'] as const)
  test(`camp rally orders require an active camp in ${mode ?? 'shared'} expeditions`, () => {
    const { game, b, journey, frame } = expedition(mode)
    for (const seat of SIDES) game.asCaptain(seat, () => {
      journey.founded = true
      const team = b.teams[0], site = seat
      b.land.occupy(site, 0)
      b.realms?.occupiedSite(site, seat)
      assert.equal(team.rally, mode ? -1 : site)
      team.rally = -1
      const local = choices(b, 0).filter(p => p.target === site)
      const remote = frame(seat)
      const visible = choices(remote.basin!, 0).filter(p => p.target === site)
      for (const list of [local, visible]) {
        assert(list.some(p => p.action === 'tower'), 'The owned village still allows construction')
        assert.equal(list.some(p => p.action === 'rally'), !mode)
      }
      assert.equal(siteLine(remote, 0, site, '', false).includes('data-office="rally"'), !mode)
      b.land.request(0, worksOrder(b, site, 'rally'))
      assert.equal(team.rally, mode ? -1 : site)
    })
  })

const inactiveCamp = /Yard down|Free at home|Next recruit in|Wave ≤|Camp stages a recruit/

test('shared captains see the joint roster and a one-minute camp clock only after coronation', () => {
  const { game, journey, frame, step } = expedition()
  for (const seat of SIDES) {
    const f = frame(seat)
    assert.equal(growthStatus(f, 0).message, 'Camp recruitment starts after coronation')
    assert.match(supply(f, 0), /Alive 0 \/ 40 .*First arrivals \+0 .*after coronation .*Recruit soldiers to see their training progress/)
    assert.doesNotMatch(supply(f, 0), /Training target met/)
    assert.doesNotMatch(supply(f, 0), inactiveCamp)
  }
  deployTrial(game, 'council')
  assert.ok(journey.found(kindIndex[traditions(journey.founding!)[0]]))
  step()
  for (const seat of SIDES) {
    const f = frame(seat)
    assert.equal(growthStatus(f, 0).message, 'New 60s')
    assert.match(supply(f, 0), /Free at home ≤2 \/ 60s Next in 60s .*Reserves 20 \/ 20/)
  }
})

for (const mode of ['peace', 'war'] as const)
  test(`separate rulers see only their own recruits and no camp timers in ${mode}`, () => {
    const { game, b, journey, step, frame } = expedition(mode)
    const towns = b.frontier!.towns
    for (const m of b.wild.militia(towns[0].wild)) b.wild.damage(m, 3000, 0, true, true)
    step()
    for (const seat of SIDES) game.asCaptain(seat, () => {
      const hero = game.heroes[0]
      const pair = towns.filter(t =>
        (t.culture === 'forge') === !!seat && t.owner === -1 && b.realms!.canClaim(t)
      ).slice(0, 2)
      assert.equal(pair.length, 2)
      for (const { x, y } of pair) {
        Object.assign(hero, { x, y })
        assert.ok(journey.found(-1))
      }
      Object.assign(hero, { x: pair[0].x, y: pair[0].y })
      assert.ok(journey.found(kindIndex[traditions(journey.founding!)[0]]))
      if (seat) assert.ok(journey.join(hero, 'knight'))
    })
    step()
    // Bring the two companies into mutual sight. Fog must not be what
    // keeps the other captain's troops out of the local training count.
    for (const u of b.units(0)) if (u.hp) {
      u.x = towns[0].x + 20 * u.slot
      u.y = towns[0].y
      if (u.kind === 'knight') u.stun = 1
    }
    for (const seat of SIDES) {
      const f = frame(seat), z = supply(f, 0)
      // Each oath attracts three soldiers and the guest also hires a knight.
      assert.equal(f.armies[0].filter(u => u.hp).length, 7)
      assert.equal(f.basin!.teams[0].muster!.opened, 0)
      assert.equal(growthStatus(f, 0).message, 'Recruit in towns')
      assert.doesNotMatch(z, inactiveCamp)
      assert.match(z, seat
        ? /2P .*Alive 4 \/ 40 .*First arrivals \+4 .*Recruit in towns .*Training target met 1 \/ 4 Knight 1 On assignment 1/
        : /1P .*Alive 3 \/ 40 .*First arrivals \+3 .*Recruit in towns .*Training target met 1 \/ 3 Healer 1 On assignment 0/)
      assert.doesNotMatch(z, seat ? /Healer/ : /Knight/)
    }
    for (let n = 3; n < 40; n++) assert.ok(journey.join(game.heroes[0], 'shield'))
    assert.match(supply(frame(0), 0), /Alive 40 \/ 40 .*At cap/)
    assert.match(supply(frame(1), 0), /Alive 4 \/ 40 .*Recruit in towns/)
    const fallen = b.units(0)[0]
    fallen.hp = 0
    game.fallen(fallen)
    assert.match(supply(frame(0), 0), /Alive 39 \/ 40 Lost 1 .*No eligible slots/)
    game.tick += REPLACEMENT_DELAY * 60
    assert.match(supply(frame(0), 0), /Recruit in towns/)
    assert.ok(journey.join(game.heroes[0], 'shield'))
    assert.match(supply(frame(0), 0), /Alive 40 \/ 40 Lost 1 .*Replacements \+1/)
  })

test('G and fixed 40 keep distinct bilingual explanations', (ctx) => {
  const prev = zh
  Object.defineProperty(globalThis, 'document', { value: { documentElement: {} }, configurable: true })
  ctx.after(() => {
    language(prev)
    Reflect.deleteProperty(globalThis, 'document')
  })
  const g = scene().frames()[1]
  const fixed = new Battle(40, 1, { plans: [defaultPlan(), defaultPlan()], seed: 127 })
  const old = unpack(packSeats(fixed)[1])
  const shared = expedition().frame(0), separate = expedition('peace').frame(1)
  for (const cn of [false, true]) {
    language(cn)
    assert.match(growthRule(), cn
      ? /开局 16 人.*250.*300 人.*12 人出征 · 4 人留守 · 20 名预备兵/
      : /16 at start.*250 base.*300 with training.*12 march out · 4 guard home · 20 in reserve/)
    assert.match(supply(g, 1, 1), cn ? /扩军新兵.*预备兵补员/ : /First arrivals.*Replacements/)
    assert.match(supply(old, 1, 1), cn ? /征兵与增援.*40 \/ 40/ : /Recruitment & waves.*40 \/ 40/)
    assert.doesNotMatch(supply(old, 1, 1), /扩军|补员|Expanding army|First arrivals|Replacements/)
    assert.match(growthRecap(g, 1), cn ? /开局.*扩军新兵.*预备兵补员.*阵亡.*现役/s : /Start.*First arrivals.*Replacements.*Lost.*Alive/s)
    assert.match(supply(shared, 0), cn ? /加冕后主营开始征兵/ : /Camp recruitment starts after coronation/)
    assert.match(supply(separate, 0), cn ? /2P .*现役 0 \/ 40 .*在城镇招募.*招募士兵后/ : /2P .*Alive 0 \/ 40 .*Recruit in towns.*Recruit soldiers/)
  }
})
