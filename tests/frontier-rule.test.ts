import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { fieldGoal, sendFieldOrder } from '../src/game/fieldCommand'
import { CAMPS, dist2 } from '../src/game/model'
import { pack, unpackSolo } from '../src/game/wire'

const opening = () => new Battle(40, 1, { seed: 351, growth: true, plans: [defaultPlan(), defaultPlan()] }, true)

test('Families on the road bring their own craft to a growing independent village', () => {
  const game = opening(), b = game.basin!, world = b.frontier!
  const [redwake, orchard] = world.towns
  const residents = redwake.population
  Object.assign(game.heroes[0], { x:redwake.x, y:redwake.y })
  for(let i=0;i<6;i++)game.advance()
  const cart = world.wagons.find(w=>w.kind==='refugees' && w.from===redwake.id)!
  assert.equal(cart.to, orchard.id)
  assert.equal(redwake.population+cart.load, residents)
  assert.equal(orchard.quarter, undefined)
  Object.assign(game.heroes[0], CAMPS[0])
  for(let i=0;i<16*60 && !orchard.quarter;i++)game.advance()
  assert.equal(orchard.owner, -1)
  assert.equal(orchard.culture, 'orchard')
  assert.equal(orchard.quarter, 'raider')
  assert.ok(orchard.rank>0)
  assert.ok(!world.wagons.includes(cart))
})

test('Six founders take a raider camp, gain local riders and leave a town the rival can retake', () => {
  const game = opening(), b = game.basin!, town = b.frontier!.view.towns[0]
  for (let i = 0; i < 6; i++) game.advance()
  const point = fieldGoal(unpackSolo(pack(game)), 0, town)
  assert.equal(town.culture, 'raider')
  sendFieldOrder(b, 0, [0, 1, 2, 3, 4, 5], point)
  for (let i = 0; i < 30 * 60 && town.recruits < 4; i++) game.advance()
  assert.equal(town.owner, 0)
  assert.equal(b.wilderness[town.wild].guards, 0)
  const company = b.units(0).filter(u => u.group === 1)
  assert.equal(company.filter(u => u.kind === 'outrider' && dist2(u, town) < 120 ** 2).length, 4)
  const prosperity = town.prosperity
  sendFieldOrder(b, 0, company.map(u => u.slot), { ...point, mission: 'return' })
  for (const u of company) Object.assign(u, CAMPS[0])
  sendFieldOrder(b, 1, [1, 2, 3, 4, 5, 6], { ...point, mission: 'guard' })
  for (const u of b.units(1).slice(1, 7)) Object.assign(u, { x: town.x, y: town.y })
  let volley = false
  for (let i = 0; i < 5 * 60; i++) {
    game.advance()
    volley ||= b.zones.some(z => z.kind === 'volley' && z.owner === 0 && dist2(z, town) < 1)
  }
  assert.ok(volley)
  assert.equal(town.owner, 1)
  assert.equal(town.recruits, 0)
  assert.ok(town.prosperity >= prosperity)
  for (let i = 0; i < 3 * 60; i++) game.advance()
  assert.equal(town.recruits, 2)
  assert.ok(b.units(1).some(u => u.hp && u.kind === 'outrider'))
})

test('Ashwick keeps its neutral prosperity on capture and sends healers to its garrison', () => {
  const game = opening(), b = game.basin!, town = b.frontier!.view.towns.find(t => t.site === 0)!
  const village = b.sites[0]
  for (const m of b.creatures) if (dist2(m, village) < 150 ** 2) b.wild.damage(m, 1000, 0)
  const prosperity = village.prosperity!
  const point = { x: village.x, y: village.y }
  Object.assign(b.units(0)[0], point)
  sendFieldOrder(b, 0, [0], { ...point, site: 0, post: -1, mission: 'capture' })
  for (let i = 0; i < 10 * 60; i++) game.advance()
  assert.equal(village.owner, 0)
  assert.ok(village.prosperity! >= prosperity)
  assert.equal(town.prosperity, village.prosperity)
  assert.ok(b.units(0).some(u => u.group === 1 && u.kind === 'healer'))
})
