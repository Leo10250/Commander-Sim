import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { CAMPS, SIDES, type Frame, type Side } from '../src/game/model'
import { packSeats, unpack } from '../src/game/wire'
import { language, zh } from '../src/i18n'
import { growthRecap, growthRule, growthStatus, homeArrivals } from '../src/view/growth'
import { effect, lossText } from '../src/view/insight'
import { SupplyCard } from '../src/view/supply'

function scene() {
  const game = new Battle(40, 1, { plans: [defaultPlan(), defaultPlan()], seed: 127, growth: true })
  const b = game.basin!
  b.creatures = []
  const frames = () => packSeats(game).map(unpack)
  const until = (at: number) => {
    while (game.tick < at && game.outcome === null) {
      game.advance()
      game.fx.length = 0
    }
    assert.equal(game.tick, at)
  }
  const lose = (n: number) => {
    for (const u of b.units(0).slice(0, n)) {
      u.hp = 0
      game.fallen(u)
    }
  }
  return { game, b, frames, until, lose }
}

// Render the real Z card without a browser. Browser tests cover the focus,
// scroll position, actual controls and both room layouts.
function supply(f: Frame, seat: Side, side: Side = 0) {
  const el = { innerHTML: '', setAttribute() {}, focus() {} }
  const root = { querySelector: () => el, querySelectorAll: () => SIDES.map(() => ({ setAttribute() {} })) }
  const card = new SupplyCard(root as unknown as HTMLElement, seat)
  card.toggle(side)
  card.update(f)
  return el.innerHTML.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ')
}

test('G shows only actual arrivals at home and the whole wave on both scoreboards and Z cards', () => {
  const { b, frames, until, lose } = scene()
  const first = frames()[0]
  assert.equal(growthStatus(first, 0).message, 'New at II')
  assert.match(supply(first, 0), /Start 40 \+0 Unfielded 210 Unlocked 0 · Staged 0/)
  assert.match(supply(first, 0), /No slots to fill/)
  b.teams[0].points = 101
  b.sites[0].owner = 0
  b.teams[0].rally = 0
  until(1)
  lose(5)
  until(2)
  const waiting = frames()[0]
  assert.equal(growthStatus(waiting, 0).message, 'New 10s · Wave 20s')
  assert.match(supply(waiting, 0), /Eligible slots 0 Next slot in 18s/)
  until(602)
  assert.deepEqual(homeArrivals(frames()[0], 0), { first: 'First arrivals +5', wave: '' })
  until(1082)
  assert.match(supply(frames()[1], 1), /Eligible slots 5 .*If safe now ≤5/)
  until(1202)
  for (const [seat, f] of frames().entries()) {
    const team = f.basin!.teams[0]
    assert.equal(team.muster!.at, team.supply.at)
    assert.equal(team.supply.forward, 3)
    assert.deepEqual(homeArrivals(f, 0), { first: 'First arrivals +5', wave: 'Replacements +2' })
    assert.equal(growthStatus(f, 0).message, 'New +5 · Wave +5')
    const z = supply(f, seat as Side)
    assert.match(z, /Alive 50 \/ 80 Lost 5/)
    assert.match(z, /First arrivals Start 40 \+10 .*Last 0:20 Camp \+5/)
    assert.match(z, /Replacements From reserves \+5 Reserves 15 \/ 20/)
    assert.match(z, /Last 0:20 Ashwick \+3 · Camp \+2/)
    const recap = growthRecap(f, 0).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ')
    assert.match(recap, /You 40 \+10 \+5 −5 50 Enemy 40 \+0 \+0 −0 40/)
  }
  until(1352)
  assert.equal(homeArrivals(frames()[0], 0), undefined)
  assert.equal(growthStatus(frames()[0], 0).message, 'New 8s')
})

test('G reports the rear road when the camp is unsafe without debiting a reserve', () => {
  const { b, frames, until } = scene()
  b.teams[0].points = 101
  until(601)
  Object.assign(b.units(1)[0], CAMPS[0])
  until(602)
  const f = frames()[1]
  assert.deepEqual(homeArrivals(f, 0), { first: 'First arrivals +5', wave: '' })
  assert.match(supply(f, 1), /Home \+5 · Rear used .*From reserves \+0 Reserves 20 \/ 20/)
})

test('G carries both kinds of blocked receipt without counting a held batch or a refused wave', () => {
  const { b, frames, until, lose } = scene()
  b.teams[0].points = 101
  until(1)
  lose(5)
  until(601)
  const yard = b.buildings.find((p) => p.owner === 0 && p.kind === 'yard')!
  yard.hp = 0
  until(602)
  const first = frames()[0]
  assert.match(supply(first, 0), /Yard down .*Staged 2 .*Camp \+3 · Yard down .*Wave ≤4/)
  assert.match(effect(first, 0, 'yard'), /New ≤3 → 5 · Wave ≤4 → 6/)
  until(1201)
  const home = CAMPS[0]
  const [center, north, south] = b.units(1)
  Object.assign(center, home)
  Object.assign(north, { x: home.x - 99, y: home.y - 370 })
  Object.assign(south, { x: home.x - 99, y: home.y + 370 })
  until(1202)
  const f = frames()[1]
  assert.equal(growthStatus(f, 0).message, 'New held · Wave held')
  assert.equal(homeArrivals(f, 0), undefined)
  assert.match(supply(f, 1), /Staged 5 .*No safe exit .*From reserves \+0 Reserves 20 \/ 20 .*No safe route/)
})

test('G previews the current training bonus, preserves over-cap survivors and ends the first stream', () => {
  const { b, frames, until } = scene()
  b.teams[0].points = 228
  until(6)
  const f = frames()[0]
  assert.equal(effect(f, 0, 'training', true), 'Field cap 250 → 300')
  assert.equal(lossText(f, 0, 'training'), 'Field cap · 300 → 250')
  // A view of surviving high IDs after a training outage. No new soldier
  // should be announced from unused room in an older age.
  const team = f.basin!.teams[0]
  Object.assign(team.muster!, { entered: 250, paid: 50, losses: 4 })
  f.count[0] = 296
  assert.match(supply(f, 0), /Alive 296 \/ 250 Lost 4 .*Above cap .*Start 40 \+210/)
  assert.equal(growthStatus(f, 0).message, 'Over cap')
  team.cap = 300
  assert.match(supply(f, 0), /Base cap 250 Training ground \+50/)
  assert.equal(growthStatus(f, 0).message, 'Growth complete')
  f.wave[0] = 11
  assert.equal(growthStatus(f, 0).message, 'Wave 11s')
  f.reserves[0] = 0
  assert.equal(growthStatus(f, 0).message, 'Recruiting')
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
  for (const cn of [false, true]) {
    language(cn)
    assert.match(growthRule(), cn ? /开局 40 人.*250.*300 人.*20 名预备兵/ : /40 at start.*250 base.*300 with training.*20 reserves/)
    assert.match(supply(g, 1), cn ? /扩军新兵.*预备兵补员/ : /First arrivals.*Replacements/)
    assert.match(supply(old, 1), cn ? /征兵与增援/ : /Recruitment & waves/)
    assert.doesNotMatch(supply(old, 1), /扩军|补员|Growth trial|First arrivals|Replacements/)
    assert.match(growthRecap(g, 1), cn ? /开局.*扩军新兵.*预备兵补员.*阵亡.*现役/s : /Start.*First arrivals.*Replacements.*Lost.*Alive/s)
  }
})
