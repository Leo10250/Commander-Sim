import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { fieldGoal, sendFieldOrder } from '../src/game/fieldCommand'
import { SIDES, validArmy, type Kingdoms, type Side } from '../src/game/model'
import { friendlyPost, friendlySite, membersOf } from '../src/game/selection'
import { disband, updateSquads } from '../src/game/squads'
import { FieldIntel, liveSight, visibility } from '../src/game/vision'
import { pack, unpackExpedition } from '../src/game/wire'
import { withEscorts } from './fieldParty'

function expedition(kingdoms: Kingdoms) {
  return withEscorts(new Battle(40, 1, {
    seed: 351, growth: true, adventure: true, opening: true, expedition: true,
    plans: [defaultPlan(), defaultPlan()], kingdoms,
  }, true))
}

test('only Unknown World rooms accept the two independent kingdom rules', () => {
  for (const mode of ['peace', 'war']) {
    assert.equal(validArmy(40, true, undefined, true, mode), true)
    assert.equal(validArmy(40, true, undefined, undefined, mode), false)
    assert.equal(validArmy(40, undefined, true, undefined, mode), false)
  }
  assert.equal(validArmy(40, true, undefined, true), true)
  assert.equal(validArmy(40, true, undefined, true, 'pvp'), false)
})

for (const mode of ['peace', 'war'] as const) {
  test(mode + ' · overlapping squad numbers remain independent across orders, recalls and losses', () => {
    const game = expedition(mode), b = game.basin!
    const troops = (id: Side) => b.units(0).filter(u => u.hp && u.captain === id)
    const order = (id: Side, x: number) => game.asCaptain(id, () =>
      sendFieldOrder(b, 0, b.units(0).filter(u => u.hp).map(u => u.slot),
        { mission: 'guard', x, y: 2100, site: -1, post: -1 }))
    assert.equal(order(0, 1500), 1)
    assert.equal(order(1, 2400), 1)
    assert.equal(order(1, 2800), 1)
    assert.equal(b.realms!.team(0).squads[0]?.x, 1500)
    assert.equal(b.realms!.team(1).squads[0]?.x, 2800)
    for (const seat of SIDES) game.asCaptain(seat, () => {
      updateSquads(b, 0)
      assert.equal(b.teams[0].squads[0]?.left, 2)
      assert.deepEqual(membersOf(b, 0, 1), troops(seat))
      const f = unpackExpedition(pack(game))
      assert.deepEqual(troops(seat).map(u => f.armies[0][u.slot].group), [1, 1])
      assert.deepEqual(troops(seat ? 0 : 1).map(u => f.armies[0][u.slot].group), [0, 0])
    })
    game.asCaptain(1, () => disband(b, 0, 1))
    assert.deepEqual(troops(1).map(u => u.group), [0, 0])
    assert.deepEqual(troops(0).map(u => u.group), [1, 1])
    assert.equal(order(1, 2400), 1)
    for (const u of troops(0)) u.hp = 0
    updateSquads(b, 0)
    assert.equal(b.teams[0].squads[0], null)
    assert.deepEqual(troops(1).map(u => u.group), [1, 1])
    assert.equal(b.realms!.team(1).squads[0]?.left, 2)
  })

  test(mode + ' · separate maps, private scouting, and rival captains visible only in sight', () => {
    const game = expedition(mode), b = game.basin!
    for (const seat of SIDES) game.asCaptain(seat, () => {
      const me = game.heroes[0], other = game.partner!
      assert.equal(b.survey[0].live(me), true)
      assert.equal(b.survey[0].known(other), false)
      assert.equal(liveSight(b, 0)(other), false)
      const intel = new FieldIntel()
      const frame = () => {
        const f = unpackExpedition(pack(game))
        intel.project(f, 0)
        return f
      }
      const distant = frame()
      assert.equal(visibility(distant, 0, other), 0)
      assert.equal(!!distant.partner?.hp, mode === 'peace')
      assert.ok(distant.basin!.journey!.partnerCompany!.every(i => !distant.armies[0][i].hp))
      const { x, y } = other
      other.x = me.x + 60
      other.y = me.y
      assert.ok(frame().partner?.hp)
      Object.assign(other, {x, y})
    })
  })

  test(mode + ' · orders and previews agree on the other kingdom’s settlements and towers', () => {
    const game = expedition(mode), b = game.basin!
    const town = b.frontier!.towns[1]
    assert.ok(town.site >= 0)
    b.creatures = b.creatures.filter(m => Math.hypot(m.x - town.x, m.y - town.y) > 350)
    const post = game.asCaptain(1, () => {
      Object.assign(game.heroes[0], {x: town.x, y: town.y})
      assert.ok(b.journey!.found(-1))
      return b.land.add(0, -1, 'bastion', {x: town.x + 220, y: town.y}, true)
    })
    Object.assign(game.heroes[0], {x: town.x, y: town.y + 150})
    const f = unpackExpedition(pack(game))
    new FieldIntel().project(f, 0)
    for (const view of [b, f.basin!]) {
      assert.equal(friendlySite(view, 0, town.site), mode === 'peace')
      assert.equal(friendlySite(view, 0, town.site, true), false)
      assert.equal(friendlyPost(view, 0, b.buildings.indexOf(post)), mode === 'peace')
    }
    const goal = fieldGoal(f, 0, town)
    assert.equal(goal.mission, mode === 'war' ? 'attack' : 'guard')
    assert.equal(sendFieldOrder(b, 0, f.basin!.journey!.company!, goal), 1)
    updateSquads(b, 0)
    assert.equal(b.teams[0].squads[0]?.mission, goal.mission)
  })
}
