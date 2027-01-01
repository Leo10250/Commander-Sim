import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { dist2 } from '../src/game/model'
import type { ProjectKind } from '../src/game/opening'
import { stock } from '../src/game/wealth'
import { trainingTarget } from '../src/game/workshop'
import { healAmount, maxHealth } from '../src/game/vitals'
import { pack, unpackSolo } from '../src/game/wire'

function town() {
  const g = new Battle(40, 1, {
    seed: 351, growth: true, adventure: true, opening: true, plans: [defaultPlan(), defaultPlan()],
  }, true)
  const b = g.basin!, h = g.heroes[0], j = b.journey!, o = j.opening!, w = b.frontier!, t = w.towns[0]
  const advance = (ticks: number) => { for (let i = 0; i < ticks; i++) g.advance() }
  advance(6)
  assert.equal(o.build('tower', t.id), false)
  assert.deepEqual(o.offers, [])
  Object.assign(h, { x:t.x, y:t.y })
  for (const m of b.wild.militia(t.wild)) b.wild.damage(m, 3000, 0, true, true)
  j.win(t)
  assert.ok(j.found())
  advance(18)
  for (const a of w.towns) a.orcs = false
  const offer = (kind: ProjectKind, id = t.id) => o.offers.find(q => q.town === id && q.kind === kind)!
  const market = j.nations, store = market.view.stores[t.id]
  return { g, b, h, j, o, w, t, advance, offer, market, store }
}

test('Remote town orders use the advertised plot and clock. Only the first defense is town funded.', () => {
  const { g, h, j, o, t, advance, offer, store } = town()
  Object.assign(h, j.home)
  assert.equal(o.ready, false)
  const proposal = unpackSolo(pack(g)).basin!.journey!.opening!.offers.find(q => q.kind === 'tower')!
  assert.equal(proposal.cost, undefined)
  const before = { ...store.stock }
  assert.ok(o.build('tower', t.id))
  assert.equal(dist2(o.project!, proposal.site), 0)
  assert.deepEqual(store.stock, before)
  assert.equal(offer('barracks').reason, 'busy')
  assert.ok(!o.build('barracks', t.id))
  advance(proposal.seconds*60)
  assert.equal(o.result, 'saved')
  store.stock.steel = 1
  const barracks = offer('barracks')
  assert.equal(barracks.reason, undefined)
  assert.equal(barracks.cost, 'steel')
  assert.ok(o.build('barracks', t.id))
  assert.ok(!o.build('barracks', t.id))
  assert.equal(stock(store, 'steel'), 0)
  const hall = offer('barracks').project!
  assert.ok(dist2(hall, o.project!) > 150**2)
  assert.equal(dist2(hall, barracks.site), 0)
  const count = () => g.basin!.frontier!.view.folk!.filter(u => u.posted && u.hp && u.home === t.id).length
  advance(barracks.seconds*60 - 6)
  assert.equal(count(), 0)
  advance(6)
  assert.equal(count(), 2)
  assert.equal(j.reports.filter(e => e.kind === 'defense').length, 1)
  assert.equal(j.reports.filter(e => e.kind === 'works' && e.state === 'ready').length, 1)
  const snapshot = unpackSolo(pack(g)).basin!.journey!.opening!
  assert.deepEqual(snapshot.works.map(p => p.kind), ['tower', 'barracks'])
})

test('A second town has its own crew and store but cannot claim the first free commission', () => {
  const { b, j, o, w, t, advance, offer, market, store } = town()
  const second = w.towns[1], local = market.view.stores[second.id]
  b.land.occupy(second.site, 0)
  advance(12)
  local.stock.fruit = 1
  store.stock.fruit = 2
  assert.equal(offer('infirmary', second.id).reason, 'first')
  assert.ok(!o.build('infirmary', second.id))
  assert.ok(o.build('barracks', t.id))
  assert.equal(offer('infirmary', second.id).cost, 'fruit')
  assert.ok(o.build('infirmary', second.id))
  assert.equal(stock(local, 'fruit'), 0)
  assert.equal(stock(store, 'fruit'), 2)
  assert.equal(o.works[0].done, o.works[1].done)
  advance(360)
  assert.ok(j.reports.some(e => e.kind === 'works' && e.state === 'ready' && e.town === second.id))
  assert.ok(j.reports.some(e => e.kind === 'defense' && e.town === t.id && e.contribution === 2))
})

test('Requested freight spends only the selected load and enables a project on arrival', () => {
  const { b, j, o, w, t, advance, offer, store, market } = town()
  assert.ok(o.build('tower'))
  advance(360)
  const source = w.towns[1], ships = market.view.stores[source.id]
  source.danger = false
  ships.stock = { fruit: 5, steel: 1 }
  delete store.stock.steel
  w.view.wagons = w.wagons.filter(v => v.to !== t.id || v.cargo !== 'steel')
  assert.equal(offer('barracks').reason, 'stock')
  assert.ok(w.request(source.id, t.id, 'steel', b))
  assert.equal(stock(ships, 'steel'), 0)
  assert.equal(stock(ships, 'fruit'), 5)
  assert.equal(stock(store, 'steel'), 0)
  assert.ok(!o.build('barracks', t.id))
  ships.stock.steel = 1
  assert.ok(!w.request(source.id, t.id, 'steel', b))
  assert.equal(stock(ships, 'steel'), 1)
  const wagon = w.wagons.find(v => v.requested)!
  assert.equal(wagon.cargo, 'steel')
  assert.ok(!j.reports.some(e => e.kind === 'works' && e.state === 'supplied'))
  Object.assign(wagon, { x:t.x, y:t.y })
  advance(6)
  assert.equal(stock(store, 'steel'), 1)
  assert.equal(offer('barracks').reason, undefined)
  assert.ok(j.reports.some(e => e.kind === 'works' && e.state === 'supplied' &&
    e.project === 'barracks' && e.town === t.id && e.from === source.id))
  assert.equal(market.take(t.id, source.id, 'steel'), undefined)
  assert.equal(stock(store, 'steel'), 1)
  market.crown.view.gate = { town:t.id, ordered:b.game.tick }
  assert.equal(offer('barracks').reason, 'reserved')
  assert.ok(!o.build('barracks', t.id))
  assert.equal(stock(store, 'steel'), 1)
  delete market.crown.view.gate
  assert.ok(o.build('barracks', t.id))
})

test('A workshop can order its own material before a paid build is available. Arrival does not hire a soldier.', () => {
  const { b, j, w, t, advance, store, market } = town()
  const q = j.guilds.house(t.id)!
  j.guilds.view.observed=['ironwolf']
  j.guilds.act(false, trainingTarget(q,'ironwolf'))
  const source = w.towns[1], ships = market.view.stores[source.id]
  source.danger = false
  ships.stock.steel = 3
  delete store.stock.steel
  w.view.wagons = w.wagons.filter(v => v.to !== t.id || v.cargo !== 'steel')
  assert.ok(!w.request(source.id, t.id, 'steel', b))
  q.made = 2
  assert.ok(w.request(source.id, t.id, 'steel', b))
  assert.ok(!w.request(source.id, t.id, 'steel', b))
  assert.equal(stock(ships, 'steel'), 2)
  const cart = w.wagons.find(v => v.requested)!
  Object.assign(cart, { x:t.x, y:t.y })
  advance(6)
  assert.equal(stock(store, 'steel'), 1)
  assert.equal(q.made, 2)
  assert.ok(!market.needsOutfit(t.id, 'steel'))
  const arrivals=j.reports.filter(e => e.kind === 'shipment' && e.state === 'delivered')
  assert.equal(arrivals.length,1)
  assert.ok(arrivals[0].kind==='shipment' && arrivals[0].role==='ironwolf')
})

test('The town keeps every scrap delivery until the selected Forgewing is actually hired', () => {
  const { j, t, store, market } = town()
  const q = j.guilds.house(t.id)!
  j.guilds.view.observed=['ironwing']
  j.guilds.act(false, trainingTarget(q,'ironwing'))
  q.made = 2
  delete store.stock.scrap
  assert.equal(market.deliver(t.id, 'scrap', 1), 'ironwing')
  assert.ok(market.canOutfit(t.id, 'ironwing'))
  assert.equal(q.crafts.includes('machine'), false)
  market.deliver(t.id, 'scrap', 1)
  assert.equal(q.unit,'ironwing')
  assert.equal(stock(store, 'scrap'), 2)
  assert.ok(market.outfit(t.id, 'ironwing'))
  assert.equal(stock(store, 'scrap'), 1)
})

test('The supplier turns around with the original cargo if the buyer loses the square', () => {
  const { b, h, j, o, w, t, advance, store, market } = town()
  assert.ok(o.build('tower'))
  advance(360)
  const source = w.towns[1], ships = market.view.stores[source.id]
  source.danger = false
  ships.stock.steel = 2
  delete store.stock.steel
  w.view.wagons = w.wagons.filter(v => v.to !== t.id || v.cargo !== 'steel')
  assert.ok(w.request(source.id, t.id, 'steel', b))
  const wagon = w.wagons.find(v => v.requested)!
  Object.assign(h, j.home)
  b.wilderness[t.wild].owner = 1
  Object.assign(wagon, { x:t.x, y:t.y })
  advance(6)
  assert.equal(wagon.returning, true)
  assert.equal(wagon.to, source.id)
  assert.equal(wagon.load, 1)
  assert.equal(stock(store, 'steel'), 0)
  assert.ok(j.reports.some(e => e.kind === 'shipment' && e.state === 'returned'))
  assert.ok(!j.reports.some(e => e.kind === 'works' && e.state === 'supplied'))
})

test('Capture suspends a funded site and its workers. Liberation resumes without charging twice.', () => {
  const { b, j, o, t, h, advance, offer, store } = town()
  assert.ok(o.build('tower'))
  advance(360)
  store.stock.fruit = 1
  assert.ok(o.build('infirmary', t.id))
  assert.equal(stock(store, 'fruit'), 0)
  advance(120)
  const p = offer('infirmary').project!, left = p.done-b.game.tick
  const flag = b.wilderness[t.wild]
  Object.assign(h, j.home)
  flag.owner = 1
  assert.ok(!o.build('barracks', t.id))
  assert.equal(o.offers.some(q => q.town === t.id), false)
  advance(480)
  assert.ok(p.paused !== undefined)
  assert.equal(p.done - p.paused, left-6)
  assert.ok(!j.reports.some(e => e.kind === 'works' && e.state==='ready'))
  // Merchants can have traded with the occupier in the meantime.
  const remainingStock = stock(store, 'fruit')
  flag.owner = 0
  advance(6)
  assert.equal(p.paused, undefined)
  assert.equal(p.done-b.game.tick, left-6)
  assert.equal(stock(store, 'fruit'), remainingStock)
  advance(left-12)
  // Leave room for a full infirmary pulse at the hero's current rank.
  const wounded = maxHealth(h)-100
  Object.assign(h, { x:t.x, y:t.y, hp:wounded, hurt:1 })
  advance(6)
  assert.ok(h.hp >= wounded+healAmount(h,64) && h.hp <= maxHealth(h))
  assert.deepEqual(j.reports.filter(e => e.kind === 'works').map(e => e.state),
    ['started','paused','resumed','ready'])
})
