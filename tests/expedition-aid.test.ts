import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { advanceRule } from '../src/game/frontierRule'
import { placeWagon } from '../src/game/kingsRoad'
import { Button, HERO_HP, dist2, neutral } from '../src/game/model'
import { deployTrial } from '../src/game/warTrial'
import { rescueEscort } from '../src/game/worldTrial'

function expedition(trial?: 'bell' | 'banners') {
  const g = new Battle(40, 1, {
    // These staged aid encounters use the original 600 HP pool.
    staged:true, seed: 351, growth: true, adventure: true, opening: true, expedition: true,
    plans: [defaultPlan(), defaultPlan()],
  }, true)
  if (trial) deployTrial(g, trial)
  const b = g.basin!, j = b.journey!, f = b.frontier!
  const step = (ticks: number) => { for (let i=0; i<ticks; i++) g.advance() }
  return { g, b, j, f, step, host: g.captain(0), guest: g.captain(1) }
}

test('Garrick answers the wounded guest even when the healthy host is closer', () => {
  const {g, j, host, guest, step} = expedition()
  const shield = j.wanderers.parties.find(u => u.name === 'Garrick')!
  Object.assign(host, { x: shield.x, y: shield.y })
  Object.assign(guest, { x: shield.x + 40, y: shield.y, hp: 145 })
  assert.ok(g.asCaptain(1, () => j.travelers.use()))
  step(12)
  assert.equal(shield.aid, 12)
  assert.equal(guest.hp, 380)
  assert.equal(host.hp, HERO_HP)
  assert.ok(guest.invuln > 0)
  host.hp = 145
  step(12)
  assert.equal(host.hp, 145)
})

test('Garrick keeps riding to the wounded guest when the host crosses his path', () => {
  const {j, host, guest, step} = expedition()
  const shield = j.wanderers.parties.find(u => u.name === 'Garrick')!
  Object.assign(guest, { x: shield.x + 340, y: shield.y, hp: 145, invuln: 5 })
  step(12)
  assert.equal(shield.duty, 'help')
  Object.assign(host, { x: shield.x, y: shield.y, hp: 115, invuln: 5 })
  step(90)
  assert.equal(guest.hp, 380)
  assert.equal(host.hp, 115)
})

test('one Bell House pack heals both captains in the circle when the guest calls', () => {
  const {g, b, j, host, guest, step} = expedition('bell')
  const house = j.crossing.bells.houses[0]
  step(120)
  Object.assign(guest, { x: host.x, y: host.y, hp: 215 })
  g.asCaptain(1, () => { b.teams[0].horn = 100 })
  const cmd = { ...neutral(), press: Button.horn }
  assert.ok(g.receivePartner({round: 1, tick: g.tick, life: guest.life, sample: 1, id: 0, cmd}, cmd))
  step(6)
  assert.ok(house.runner)
  assert.equal(house.stores, 0)
  assert.equal(b.teams[0].horn, 100)
  step(108)
  assert.equal(guest.hp, 587)
  assert.equal(host.hp, 587)
  assert.equal(g.withPartner(() => b.teams[0].horn), 0)
  assert.equal(house.rescues, 1)
})

test('sheltered families also send help to a critically wounded guest without a horn', () => {
  const {j, host, guest, step} = expedition('bell')
  const bells = j.crossing.bells, house = bells.houses[0]
  step(120)
  bells.settle(house.bridge, 1, true)
  Object.assign(guest, { x: host.x, y: host.y, hp: 145 })
  host.x -= 260
  host.invuln = 5
  step(120)
  assert.ok(house.aid?.fromFamilies)
  assert.equal(guest.hp, 517)
  assert.equal(host.hp, 215)
})

test('the orchard pulse heals both captains once and skips the rival', () => {
  const {g, b, f, host, guest} = expedition('banners')
  const ash = f.towns[1], rival = g.heroes[1]
  for (const h of g.fighters) Object.assign(h, { x: ash.x + 40, y: ash.y, hp: 300 })
  g.tick = 900
  advanceRule(b, [ash])
  assert.equal(host.hp, 348)
  assert.equal(guest.hp, 348)
  assert.equal(rival.hp, 300)
})

test('Miko waits for the guest to sign after rescuing the guards alone', () => {
  const {g, b, j, f, host, guest, step} = expedition()
  const ash = f.towns[1], wagon = f.view.escape!.wagon
  const miko = j.wealth.princes.merchants.find(w => w.hiring)!
  const scout = b.creatures.find(m => m.id === f.view.rescue!.scout)!
  scout.hp = 0
  g.asCaptain(1, () => rescueEscort(b))
  placeWagon(wagon, Infinity)
  Object.assign(guest, { x: ash.x, y: ash.y })
  Object.assign(host, { x: ash.x + 850, y: ash.y })
  step(14)
  assert.ok(g.asCaptain(1, () => f.roadsfolk!.acceptEscort()))
  step(96)
  assert.ok(miko.hiring && miko.stopped && dist2(miko, guest) < 156 ** 2)
  assert.ok(g.asCaptain(1, () => j.nations.princes.sign(miko.id, miko.to, miko.good)))
  assert.ok(!miko.stopped && !miko.hiring)
})

test('an enemy forge aims one shot at the nearby guest with the host out of range', () => {
  const {g, b, f, host, guest} = expedition('banners')
  const forge = f.towns[13]
  Object.assign(forge, { owner: 1, culture: 'forge', rank: 2 })
  Object.assign(guest, { x: forge.x + 20, y: forge.y })
  assert.ok(dist2(host, forge) > 303 ** 2)
  g.tick = 900
  advanceRule(b, [forge])
  const shots = b.zones.filter(z => z.kind === 'towerShot' && z.owner === 1 && !dist2(z, forge))
  assert.equal(shots.length, 1)
  assert.equal(shots[0].tx, guest.x)
  assert.equal(shots[0].ty, guest.y)
})
