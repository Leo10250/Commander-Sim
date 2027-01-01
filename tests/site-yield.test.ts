import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { CampaignSave } from '../src/game/campaignSave'
import { defaultPlan, type Scenario, type SiteName } from '../src/game/content'
import { dist2, type Side } from '../src/game/model'
import { advanceSiteYields, siteOutput } from '../src/game/siteYield'
import { validBasin, validSiteYields } from '../src/game/validate'
import { FieldIntel, visibility } from '../src/game/vision'
import { stock, STORE_LIMIT } from '../src/game/wealth'
import { pack, packSeats, unpack, unpackExpedition, unpackSolo } from '../src/game/wire'
import { say, t } from '../src/i18n'
import { rewardChanges } from '../src/view/rewardChanges'
import { goodName } from '../src/view/wealthNames'
import { field } from './fixture'

function world(mode?: 'shared' | 'war') {
  const scenario: Scenario = { seed: 351, growth: true, adventure: true, opening: true,
    plans: [defaultPlan(), defaultPlan()], expedition: mode ? true : undefined,
    kingdoms: mode === 'war' ? 'war' : undefined }
  const g = new Battle(40, 1, scenario, true), b = g.basin!, j = b.journey!
  const towns = b.frontier!.towns, stores = j.wealth.stores
  const take = (i: number, name: SiteName, seat: Side = 0) => g.asCaptain(seat, () => {
    b.sites[i].name = name
    b.land.occupy(i, 0)
    b.realms?.occupiedSite(i, seat)
    return b.teams[0].siteYields![i]!
  })
  const hold = (id: number, seat: Side = 0) => g.asCaptain(seat, () => {
    const town = towns[id]
    if (town.site >= 0) {
      b.land.occupy(town.site, 0)
      b.realms?.occupiedSite(town.site, seat)
    } else {
      Object.assign(b.wilderness[town.wild], { owner: 0, claim: -1, progress: 1, guards: 0 })
      b.realms?.occupiedWild(town.wild, seat)
    }
    Object.assign(town, { owner: 0, danger: false, orcs: false })
    j.seat = town.id
    j.founded = true
    return town
  })
  // Sample the same civic clock without running unrelated caravan traffic.
  const step = (ticks: number) => { g.tick += ticks; advanceSiteYields(b) }
  const frame = (seat: Side = 0) => g.asCaptain(seat, () => mode ? unpackExpedition(pack(g)) : unpackSolo(pack(g)))
  return { scenario, g, b, j, stores, towns, take, hold, step, frame }
}

test('Smithies use the actual refits, once, without gaining soldiers or exposing the other seat', () => {
  const { game, b, left } = field(40, {}, undefined, 92)
  b.sites[8].name = 'smithy'
  for (const u of left) b.train(u, 'warrior')
  b.expeditions.preview(0)
  const before = packSeats(game).map(unpack)
  assert.equal(before[0].basin!.teams[0].candidates?.[8]?.ready, 2)
  for (const u of left.slice(1)) b.train(u, 'builder')
  b.land.occupy(8, 0)
  const [own, opponent] = packSeats(game).map(unpack)
  const refit = own.basin!.teams[0].siteYields![8]!.refit!
  assert.equal(refit.count, 1)
  assert.equal(own.count[0], before[0].count[0])
  assert.equal(left.filter(u => u.kind === 'shield').length, 1)
  assert.equal(opponent.basin!.teams[0].siteYields, undefined)
  const refits = rewardChanges(before[0], own, 0).filter(e => e.source === t('smithy'))
  assert.deepEqual(refits.map(e => e.amount), [1])
  assert.deepEqual(rewardChanges(before[1], opponent, 1), [])
  assert.deepEqual(rewardChanges(own, unpack(pack(game)), 0), [])
  b.land.occupy(8, 1)
  b.land.occupy(8, 0)
  b.expeditions.convert(8, 0)
  assert.deepEqual(b.teams[0].siteYields?.[8]?.refit?.count, 1)
  assert.equal(b.teams[1].siteYields, undefined)
  refit.count = 7
  assert.equal(validBasin(own.basin!, 40, game.tick), false)
})

test('An empty smithy refit reports why, without a phantom gain', () => {
  const { game, b, left } = field(40, {}, undefined, 92)
  for (const [i, role] of [[8, 'shield'], [9, 'builder']] as const) {
    b.sites[i].name = 'smithy'
    for (const u of left) b.train(u, role)
    const before = unpack(pack(game))
    b.land.occupy(i, 0)
    const next = unpack(pack(game)), row = rewardChanges(before, next, 0).find(e => e.source === t('smithy'))!
    assert.equal(row.amount, 0)
    assert.match(row.label, i === 8 ? /already|已是/ : /No free|无空闲/)
    assert.deepEqual(rewardChanges(next, unpack(pack(game)), 0), [])
  }
})

test('Each site sends only its own product on the civic clock. Inventory is reported once.', () => {
  const { b, j, stores, hold, take, step, frame, g } = world()
  const town = hold(0), q = stores[town.id]
  q.stock = {}
  take(6, 'smithy'); take(7, 'mine'); take(8, 'shrine'); take(9, 'wagon')
  const coins = j.wealth.crown.coins
  step(2694)
  assert.deepEqual(q.stock, {})
  const before = frame()
  g.tick += 6
  b.frontier!.advanceTowns(b, false)
  const after = frame()
  assert.deepEqual(q.stock, { steel: 1, glass: 1, storm: 1 })
  assert.equal(j.wealth.crown.coins, coins + 1)
  const rows = rewardChanges(before, after, 0)
  for (const label of [goodName('steel'), goodName('glass'), goodName('storm'), say('Coins', '金币')]) {
    assert.deepEqual(rows.filter(r => r.label === label).map(r => r.amount), [1])
  }
  const deliveries = rows.filter(r => r.source.includes(say('Field sites', '野外据点')))
  assert.equal(deliveries.length, 3)
  assert.ok(deliveries.every(r => r.ambient && r.source === deliveries[0].source))
  assert.deepEqual(rewardChanges(after, frame(), 0), [])
  for (const name of ['ashwick', 'outpost', 'bramble', 'ferry', 'keep'] as const) assert.equal(siteOutput(name), undefined)
})

test('Rare sites take 90 seconds, pause during attacks and restart on recapture', () => {
  const { b, stores, hold, take, step } = world()
  const q = stores[hold(1).id]
  q.stock = {}
  take(6, 'den'); take(7, 'ruins')
  const loot = b.loot.length
  step(2700)
  b.sites[6].contested = true
  b.sites[7].progress = .2
  step(5400)
  assert.deepEqual(q.stock, {})
  b.sites[6].contested = false
  b.sites[7].progress = 0
  b.land.occupy(6, 1)
  assert.equal(b.teams[0].siteYields?.[6]?.work, undefined)
  step(2700)
  assert.deepEqual(q.stock, { scrap: 1 })
  b.land.occupy(6, 0)
  assert.equal(b.loot.length, loot)
  step(5394)
  assert.equal(stock(q, 'scale'), 0)
  step(6)
  assert.deepEqual(q.stock, { scrap: 2, scale: 1 })
})

test('Only one load waits per site through coronation, full stores and sieges', () => {
  const { b, stores, hold, take, step, frame } = world()
  const work = take(6, 'smithy').work!
  step(27000)
  assert.equal(work.worked, 2700)
  assert.equal(work.last?.at, undefined)
  const towns = [hold(1), hold(0)].sort((a, c) => dist2(a, b.sites[6]) - dist2(c, b.sites[6]))
  const [near, far] = towns, [a, z] = towns.map(town => stores[town.id])
  a.stock.steel = z.stock.steel = STORE_LIMIT
  step(27000)
  assert.equal(work.full, true)
  a.stock.steel = z.stock.steel = 0
  const before = frame()
  step(6)
  assert.ok(rewardChanges(before, frame(), 0).some(r => r.source.includes(t('smithy')) && r.amount === 1))
  assert.equal(work.last?.town, near.id)
  assert.equal(a.stock.steel, 1)
  assert.equal(z.stock.steel, 0)
  step(0)
  assert.equal(work.worked, 0)
  near.danger = true
  step(2700)
  assert.equal(work.last?.town, far.id)
  assert.equal(z.stock.steel, 1)
  far.danger = true
  step(2700)
  assert.equal(work.worked, 2700)
  assert.equal(work.full, undefined)
  assert.equal(work.town, undefined)
  near.danger = false
  step(6)
  assert.equal(a.stock.steel, 2)
})

test('Shared captains cannot double production, even when both advance a tick', () => {
  const { g, b, stores, hold, take, step } = world('shared')
  const q = stores[hold(0).id]
  q.stock = {}
  take(6, 'mine')
  step(2700)
  g.withPartner(() => advanceSiteYields(b))
  assert.equal(q.stock.glass, 1)
})

test('A second ruler owns the clock, the flag vision, the receiving warehouse and the coins', () => {
  const { g, b, stores, j, hold, take, step, frame } = world('war')
  const host = hold(1), guest = hold(0, 1)
  const a = stores[host.id], z = stores[guest.id]
  a.stock = {}; z.stock = {}
  const i = b.sites.findIndex((p, index) => index >= 6 && dist2(p, host) > 700 ** 2 &&
    dist2(p, g.heroes[0]) > 900 ** 2)
  assert.ok(i >= 6)
  take(i, 'smithy', 1)
  take(i === 6 ? 7 : 6, 'wagon', 1)
  const treasury = j.wealth.crown.coins, other = g.withPartner(() => j.wealth.crown.coins)
  step(2700)
  assert.equal(z.stock.steel, 1)
  assert.equal(a.stock.steel, undefined)
  assert.equal(j.wealth.crown.coins, treasury)
  assert.equal(g.withPartner(() => j.wealth.crown.coins), other + 1)
  const one = frame(), two = frame(1)
  assert.equal(one.basin!.teams[0].siteYields?.[i], undefined)
  assert.equal(two.basin!.teams[0].siteYields?.[i]?.work?.town, guest.id)
  assert.equal(visibility(two, 0, b.sites[i]), 2)
  new FieldIntel().project(one, 0)
  assert.notEqual(visibility(one, 0, b.sites[i]), 2)
  assert.equal(one.basin!.sites[i].owner, -1)
  two.basin!.teams[0].siteYields![i]!.work!.worked = 2701
  assert.equal(validSiteYields(two.basin!, two.basin!.teams[0], 40, g.tick), false)
})

test('A saved clock resumes without replaying first capture. A legacy flag starts fresh.', async () => {
  const { g, b, scenario, hold, take, step } = world()
  const save = new CampaignSave(g, scenario)
  const id = hold(1).id
  take(6, 'mine')
  step(2694)
  const restore = async () => (await CampaignSave.read(await save.write({ intel: {}, feed: {} }))).save.battle
  const restored = await restore()
  const q = restored.basin!.journey!.wealth.stores[id]
  const before = stock(q, 'glass')
  restored.tick += 6
  advanceSiteYields(restored.basin!)
  assert.equal(stock(q, 'glass'), before + 1)
  delete b.teams[0].siteYields
  const legacy = await restore()
  legacy.tick += 6
  advanceSiteYields(legacy.basin!)
  assert.equal(legacy.basin!.teams[0].siteYields?.[6]?.work?.worked, 0)
  assert.equal(legacy.basin!.teams[0].siteYields?.[6]?.refit, undefined)
})
