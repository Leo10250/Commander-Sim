import test from 'node:test'
import assert from 'node:assert/strict'
import { field } from './fixture'
import { breachTarget } from '../src/game/breach'
import { inside, layout, portal } from '../src/game/rampart'
import { SETTLEMENTS } from '../src/game/kingdom'
import { CAMPS, SIDES, foe } from '../src/game/model'

test('Expanding army trains era II field rams from living soldiers. A second requires a safe town', () => {
  const { b, blue, left, tick } = field(40, {}, undefined, 351, true)
  const rams = () => left.filter(u => u.hp && !u.guard && u.kind === 'ram').length
  b.creatures = []
  assert.equal(rams(), 0)
  blue.era = 1
  tick(150)
  assert.equal(rams(), 1)
  Object.assign(b.sites[0], { owner: 0, prosperity: SETTLEMENTS[2], evacuation: { start: 145 } })
  tick(90)
  assert.equal(rams(), 1)
  delete b.sites[0].evacuation
  tick(90)
  assert.equal(rams(), 2)
  assert.equal(left.filter(u => u.hp).length, 16)
})

for (const s of SIDES) test('Charge opens an unseen camp’s north gate and uses the breach, seat ' + s, () => {
  const { game, b, tick, input } = field(40, {}, undefined, 351, true)
  const e = foe(s), h = game.heroes[s], army = b.units(s)
  b.teams[s].era = b.teams[e].era = 1
  b.creatures = []
  for (const q of b.wilderness) q.guards = 0
  Object.assign(b.sites[s], { owner: s, prosperity: SETTLEMENTS[2] })
  tick(300)
  const ring = layout(-1, e)!
  const face = ring.gates.find(g => g.y < CAMPS[e].y - 500)!
  b.land.add(e, -1, 'gate', ring.edges[0], true)
  const gate = b.buildings.find(p => p.owner === e && p.span === face.index)!
  assert.equal(breachTarget(b, s, h), undefined)
  Object.assign(h, portal(face, -1, 93))
  for (const u of army) if (u.hp && !u.guard) {
    const pt = portal(face, -1, 99 + Math.floor(u.slot / 5) * 23)
    u.x = pt.x + (u.slot % 5 - 2) * 21 * face.dx
    u.y = pt.y + (u.slot % 5 - 2) * 21 * face.dy
  }
  assert.equal(breachTarget(b, s, h), gate)
  input({ order: 'charge' }, s)
  tick(120)
  assert.equal(b.teams[s].sightedAt, undefined)
  assert(gate.hp < gate.max && gate.hp > 0)
  assert(!army.some(u => u.hp && inside(ring, u)))
  tick(460)
  assert.equal(gate.hp, 0)
  assert.equal(breachTarget(b, s, h), gate)
  assert(army.some(u => u.hp && inside(ring, u)))
  assert(!army.some(u => u.guard && inside(ring, u)))
  assert.equal(b.buildings.filter(p => p.owner === e && p.span !== undefined && !p.hp).length, 1)
})
