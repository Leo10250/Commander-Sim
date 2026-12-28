import test from 'node:test'
import assert from 'node:assert/strict'
import { field } from './fixture'
import { WORKSHOPS } from '../src/game/content'
import { Empire, MUSTER_TIME } from '../src/game/empire'
import { SETTLEMENTS } from '../src/game/kingdom'
import { sendSquad } from '../src/game/squads'
import { CAMPS, dist2 } from '../src/game/model'
import { online } from '../src/game/map'
import { FieldIntel, visibility } from '../src/game/vision'
import { pack, unpack } from '../src/game/wire'
import { raidLocations } from '../src/view/raidMap'

function border() {
  const { b, game, rival, right, red } = field()
  const [ours, theirs] = b.sites
  Object.assign(theirs, { owner: 1, prosperity: SETTLEMENTS[2] })
  Object.assign(ours, { owner: 0, prosperity: 0 })
  red.era = 1
  const post = b.land.add(1, 1, 'smith', theirs, true)
  const empire = new Empire(b)
  const issue = () => {
    empire.observe()
    const order = empire.order()
    if (order) sendSquad(b, rival, order, 0)
    return order
  }
  return { b, right, red, empire, ours, theirs, issue, game, post }
}

test('The rival stages real troops, leaves its guards home and cannot target an unknown capital or hamlet', () => {
  const { right, red, empire, ours, theirs, issue, game, post } = border()
  post.down = 3
  assert.equal(issue(), undefined)
  post.down = 0
  assert.equal(issue()?.op, 'create')
  const party = right.filter(u => u.group === 3)
  assert(party.length >= 3 && party.every(u => !u.guard && !u.duty))
  assert(right.some(u => u.guard && !u.group))
  assert(right.some(u => !u.guard && !u.group))
  for (const u of party) Object.assign(u, { x: theirs.x, y: theirs.y })
  game.tick += MUSTER_TIME
  assert.equal(issue(), undefined)
  assert.equal(empire.report.raid, undefined)
  ours.prosperity = SETTLEMENTS[2]
  issue()
  const report = () => empire.report.raid
  assert.equal(report()?.stage, 'muster')
  assert.equal(report()?.target, 0)
  game.tick += MUSTER_TIME - 1
  assert.equal(issue(), undefined)
  game.tick++
  assert.equal(issue()?.op, 'retarget')
  assert.equal(red.squads[2]?.mission, 'attack')
  assert.equal(report()?.stage, 'march')
  assert.equal(red.squads[2]?.left, party.length)
  assert(party.every(u => dist2(u, theirs) < 1))
  post.hp = 0
  assert.equal(issue()?.op, 'recall')
  assert.equal(report()?.stage, 'broken')
  assert.equal(red.squads[2]?.mission, 'return')
})

test('Real solo AI develops occupied land, stages a raid and discloses a distant flag without camp, workshop or unit vision', () => {
  const { b, game, tick, red } = field(40, {}, undefined, 351, true)
  const village = b.sites[0]
  b.creatures = b.creatures.filter(m => dist2(m, village) > 350 ** 2)
  village.owner = 0
  b.land.add(0, 0, 'training', {x: village.x - 115, y: village.y + 44}, true)
  for (let i = 0; i < 140 && !b.practice.empire?.report.raid; i++) tick(60, true)
  const frame = unpack(pack(game)), report = frame.basin!.empire!
  assert(report.holds >= 1 && report.towns >= 1)
  assert(red.primary)
  assert.equal(report.raid?.stage, 'muster')
  const source = report.raid!.source
  assert.equal(b.sites[source].owner, 1)
  assert(b.buildings.some(p => p.site === source && WORKSHOPS.some(k => k === p.kind) && online(p)))
  new FieldIntel().project(frame, 0)
  const marks = raidLocations(frame, 0)!
  assert.equal(marks.origin, frame.basin!.sites[source])
  assert.equal(marks.objective, frame.basin!.sites[0])
  assert.equal(visibility(frame, 0, marks.origin!), 1)
  assert.equal(visibility(frame, 0, CAMPS[1]), 0)
  assert(!frame.basin!.buildings.some(p => p.site === source && p.hp))
  assert(!frame.armies[1].some(u => u.hp && u.group === 3))
  tick(MUSTER_TIME + 60, true)
  assert.equal(unpack(pack(game)).basin!.empire?.raid?.stage, 'march')
  b.sites[source].owner = 0
  tick(36, true)
  const after = unpack(pack(game))
  assert.equal(after.basin!.empire?.raid?.stage, 'broken')
  assert.equal(raidLocations(after, 0), undefined)
})

test('Ordinary rooms and fixed armies have no campaign intelligence', () => {
  for (const growth of [true, undefined] as const) {
    const { b, game, tick } = field(40, {}, undefined, 351, growth)
    Object.assign(b.sites[1], {owner:1, prosperity: SETTLEMENTS[2]})
    tick(12, !growth)
    const frame = unpack(pack(game))
    assert.equal(frame.basin!.empire, undefined)
    assert.equal(visibility(frame, 0, b.sites[1]), 0)
  }
})
