import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan, KINDS, type Kind } from '../src/game/content'
import { sendFieldOrder } from '../src/game/fieldCommand'
import { FIELD_ROLES, fieldForce, fieldRole, type FieldRole } from '../src/game/fieldRoles'
import { deployTrial } from '../src/game/warTrial'
import { pack, unpackSolo } from '../src/game/wire'

function campaign(staged?: true) {
  const g = new Battle(40, 1, {
    seed: 351, growth: true, adventure: true, opening: true, staged, plans: [defaultPlan(), defaultPlan()],
  }, true)
  return { g, b: g.basin!, h: g.heroes[0], frame: () => unpackSolo(pack(g)) }
}

test('Every troop has one field role, including hybrids, mounted archers and siege beasts', () => {
  assert.deepEqual(new Set(KINDS.map(fieldRole)), new Set(FIELD_ROLES))
  const examples: Record<FieldRole, Kind[]> = {
    infantry: ['hunter', 'knight', 'shield', 'pike', 'frostColossus'],
    cavalry: ['cavalry', 'horseBow', 'wolfRider', 'graveKnight', 'drakeKnight', 'outrider'],
    ranged: ['archer', 'rifle', 'mage', 'orcHunter', 'fireDrake', 'sunwing'],
    siege: ['ram', 'catapult', 'artillery', 'siegeMage', 'behemoth', 'demolisher'],
    support: ['healer', 'warder', 'builder', 'aegisDrone', 'repairDrone'],
  }
  for (const [role, kinds] of Object.entries(examples)) {
    for (const kind of kinds) assert.equal(fieldRole(kind), role, kind)
  }
})

test('The first party and an independently marching squad both answer field orders', () => {
  const { g, b, h, frame } = campaign()
  assert.deepEqual(fieldForce(frame()), [])
  b.journey!.join(h, 'knight')
  b.journey!.join(h, 'horseBow')
  assert.deepEqual(fieldForce(frame()), [0, 1])
  assert.equal(sendFieldOrder(b, 0, [1], { x: h.x + 240, y: h.y, site: -1, post: -1, mission: 'guard' }), 1)
  for (let i = 0; i < 16; i++) g.advance()
  const f = frame(), rider = f.armies[0][1]
  assert.equal(rider.group, 1)
  assert.equal(rider.busy, false)
  assert.deepEqual(fieldForce(f), [0, 1])
  b.units(0)[1].stun = 1
  const stunned = frame()
  assert.equal(stunned.armies[0][1].busy, true)
  assert.deepEqual(fieldForce(stunned), [0, 1])
  delete stunned.basin!.journey!.unavailable
  assert.deepEqual(fieldForce(stunned), [0])
})

test('Called columns count immediately, even at a rally flag. Town guards and returning columns stay out', () => {
  const { g, b, h, frame } = campaign(true)
  deployTrial(g, 'banners')
  const army = b.journey!.banners!, party = fieldForce(frame())
  assert.equal(party.length, army.party)
  const available = army.available
  army.order({ action: 'call' })
  const called = fieldForce(frame())
  assert.equal(called.length, party.length + available)
  assert.ok(army.marching >= 100)
  army.order({ action: 'rally', point: { x: h.x, y: h.y } })
  assert.deepEqual(fieldForce(frame()), called)
  army.order({ action: 'all' })
  assert.ok(fieldForce(frame()).length > called.length)
  for (let i = 0; i < 240; i++) g.advance()
  army.order({ action: 'home' })
  assert.ok(army.posts.some(p => p.returning))
  const home = fieldForce(frame())
  assert.ok(home.every(i => !army.posted(b.units(0)[i])))
})

test('A shift, recovery, captivity or dedicated crew assignment keeps a soldier off the field roster', () => {
  const { b, h, frame } = campaign()
  for (let i = 0; i < 7; i++) b.journey!.join(h, 'shield')
  const team = b.teams[0], units = b.units(0)
  assert.equal(sendFieldOrder(b, 0, [0, 6], { x: h.x, y: h.y, site: -1, post: -1, mission: 'guard' }), 1)
  units[0].duty = h
  units[1].recovering = true
  units[2].captive = true
  team.crew = 3
  team.assetSlot = 4
  units[5].guard = true
  b.journey!.banners!.refresh()
  assert.deepEqual(fieldForce(frame()), [6])
})
