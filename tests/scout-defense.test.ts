import assert from 'node:assert/strict'
import test from 'node:test'
import { field } from './fixture'
import { scoutPreview } from '../src/exploration'
import { pack, unpack } from '../src/game/wire'
import { CAMPS, MID, SIDES, SIEGE_RADIUS, dist2, foe } from '../src/game/model'
import { CAMP_BOW_RANGE, campVolley } from '../src/game/perimeter'
import { sendSquad, updateSquads } from '../src/game/squads'

for (const s of SIDES) {
  test('Camp ' + s + ' intercepts lone scouts from every direction, even with the army away', () => {
    for (let i = 0; i < 8; i++) {
      const { b, game, tick, input } = field()
      const e = foe(s), camp = CAMPS[s], scout = b.units(e)[0]
      // Isolate the roof battery. There is no friendly unit near this camp.
      b.creatures = []
      Object.assign(game.heroes[s], MID)
      for (const u of b.units(s)) Object.assign(u, MID, { stun: 30 })
      for (const u of b.units(e)) if (u !== scout) u.hp = 0
      scout.x = camp.x + Math.cos(Math.PI * i / 4) * 600
      scout.y = camp.y + Math.sin(Math.PI * i / 4) * 600
      input({ dispatch: { ...camp, scout: true, share: 10, slot: 1, op: 'create' } }, e)
      let shot = false, retreat = false
      for (let k = 0; k < 260 && scout.hp; k += 2) {
        tick(2)
        if (b.zones.some(z => z.kind === 'volley' && z.owner === s && dist2(z, camp) < 1)) shot = true
        if (b.teams[e].squads[0]?.mission === 'return') retreat = true
        assert(dist2(scout, camp) > SIEGE_RADIUS ** 2)
      }
      assert(shot && retreat)
      assert.equal(scout.hp, 0)
      assert.equal(b.teams[e].squadNews?.event, 'lostSquad')
    }
  })
}

test('Roof arrows have a fixed landing zone, limited range, and a destructible firing post', () => {
  const { b, game, left } = field()
  const camp = CAMPS[1], archer = left[0]
  const post = b.buildings.find(p => p.kind === 'bastion' && p.owner === 1)!
  Object.assign(archer, { x: camp.x, y: camp.y - CAMP_BOW_RANGE - 12, vy: 150 })
  assert(!campVolley(b, 1))
  archer.y += 30
  post.down = 10
  assert(!campVolley(b, 1))
  post.down = 0
  game.exposed[1] = true
  assert(!campVolley(b, 1))
  game.exposed[1] = false
  assert(campVolley(b, 1))
  const z = b.zones.at(-1)!, hp = archer.hp
  assert(z.ty > archer.y)
  archer.x += 160
  for (let i = 0; i < 22; i++) {
    game.tick += 2
    b.fight.update()
  }
  assert(!b.zones.includes(z))
  assert.equal(archer.hp, hp)
  post.hp = 0
  archer.x = camp.x
  assert(!campVolley(b, 1))
})

test('A patrol breaks reconnaissance mid-route. A regular detachment keeps its orders.', () => {
  for (const scout of [true, false]) {
    const { b, game, hero, blue, left, right } = field()
    sendSquad(b, hero, { ...MID, share: 10, slot: 1, op: 'create', ...(scout && { scout }) }, 0)
    const member = left.find(u => u.group === 1)!
    Object.assign(right[0], { x: member.x, y: member.y + 40 })
    game.army.refreshRoster(b)
    updateSquads(b, 0)
    assert.equal(blue.squads[0]?.mission, scout ? 'return' : 'guard')
    if (scout) assert.equal(blue.squadNews?.event, 'overrun')
  }
})

test('A safe scouting run still charts land and makes it back to the commander', () => {
  const { b, blue, input, tick } = field()
  const c = CAMPS[0], goal = { x: c.x, y: c.y + (c.y < MID.y ? 690 : -690) }
  assert(!b.survey[0].known(goal))
  input({ dispatch: { ...goal, scout: true, share: 10, slot: 1, op: 'create' } })
  tick(2)
  assert(blue.squads[0]?.scout)
  tick(60 * 18)
  assert(b.survey[0].known(goal))
  assert.equal(blue.squads[0], null)
  assert.equal(blue.squadNews?.event, 'returned')
})

test('Scout previews and dispatch use the same hunters. Reinforcements form an ordinary garrison.', () => {
  const { game, b, hero, blue, left } = field()
  const f = unpack(pack(game, 0))
  const preview = scoutPreview(f, 0, MID)
  assert(preview.units.length && preview.units.every(u => u.kind === 'hunter'))
  sendSquad(b, hero, preview.order, 0)
  const party = left.filter(u => u.group === 1)
  assert.equal(party.length, preview.units.length)
  assert(party.every(u => preview.units.includes(f.armies[0][u.slot])))
  sendSquad(b, hero, { ...MID, share: 50, slot: 1, op: 'reinforce' }, 0)
  assert(blue.squads[0] && blue.squads[0].left > party.length)
  assert.equal(blue.squads[0].scout, undefined)
})
