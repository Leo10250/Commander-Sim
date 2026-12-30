import assert from 'node:assert/strict'
import { test } from 'node:test'
import { field } from './fixture'
import { crossingPlan, FERRY_SITE, updateCrossing } from '../src/game/ferry'
import { choices, expectPlot, PIERS, worksOrder } from '../src/game/map'
import { previewMission } from '../src/game/mission'
import { dist2, foe, neutral, SIDES, sign, type Frame, type Input, type Side } from '../src/game/model'
import { FieldIntel, visibility } from '../src/game/vision'
import { cleanInput, packSeats, unpack } from '../src/game/wire'

function dock(s: Side) {
  const { b, game } = field(40)
  const e = foe(s), hero = game.heroes[s], team = b.teams[s]
  const intel = new FieldIntel()
  b.creatures = []
  b.sites[FERRY_SITE].owner = s
  Object.assign(hero, PIERS[s])
  for (const u of b.units(s)) Object.assign(u, PIERS[s])
  const scout = b.units(s).find((u) => u.guard)!
  const yard = b.buildings.find((p) => p.owner === e && p.kind === 'yard')!
  const frame = () => {
    const f = unpack(packSeats(game)[s])
    intel.project(f, s)
    return f
  }
  const review = (f: Frame, key: 'B' | 'F') => {
    const v = f.basin!
    if (key === 'B') return { works: worksOrder(v, FERRY_SITE, 'sail') }
    const pier = choices(v, s).find((p) => p.action === 'sail' && p.x === PIERS[s].x)!
    return { interact: true, expect: expectPlot(v, pier) }
  }
  const submit = (input: Partial<Input>) => {
    const cmd = cleanInput({ ...neutral(), ...input })
    assert(cmd)
    b.command(hero, cmd, 0)
  }
  const board = (steps = 120) => {
    for (let i = 0; i < steps; i++) {
      game.tick += 2
      updateCrossing(b, s)
    }
  }
  return { b, e, game, team, scout, yard, frame, review, submit, board }
}

for (const s of SIDES) {
  for (const key of ['B', 'F'] as const) {
    test(key + ' guards an unscouted landing even if a target appears during boarding, bank ' + s, () => {
      const { b, e, team, scout, yard, frame, review, submit, board } = dock(s)
      const f = frame()
      assert.equal(visibility(f, s, yard), 0)
      const guard = review(f, key)
      assert.equal(guard.works?.slot ?? guard.expect?.landing, -1)
      assert.equal(guard.works?.serial ?? guard.expect?.serial, 0)
      // Hidden activity cannot change the order or the response to it.
      yard.hp = 0
      assert.deepEqual(review(frame(), key), guard)
      yard.hp = yard.max
      const explored = team.explored
      submit(guard)
      assert.equal(team.sailing, 1)
      const q = team.squads[0]!
      assert.equal(q.landingTarget, -1)
      assert.equal(q.landingSerial, undefined)
      assert.equal(team.explored, explored)
      board(30)
      assert.equal(visibility(frame(), s, yard), 0)
      Object.assign(scout, { x: yard.x, y: yard.y })
      board(90)
      assert.equal(team.sailing, 0)
      assert.equal(q.mission, 'guard')
      assert.equal(q.post, -1)
      assert.equal(dist2(q, PIERS[e]), 0)
      assert(b.units(s).some((u) => u.group === 1 && dist2(u, PIERS[e]) < 100 ** 2))
    })
  }

  for (const key of ['B', 'F', 'M'] as const) {
    test(key + ' raids the visible yard past a closer producer in fog, bank ' + s, () => {
      const { b, e, game, team, scout, yard, frame, review, submit, board } = dock(s)
      const landing = PIERS[e]
      const closer = b.land.add(e, 4 + e, 'barracks', { x: landing.x + sign(s) * 500, y: landing.y }, true)
      assert(dist2(closer, landing) < dist2(yard, landing))
      const target = b.buildings.indexOf(yard)
      Object.assign(scout, { x: yard.x, y: yard.y })
      const first = frame()
      assert.equal(visibility(first, s, closer), 0)
      assert.equal(worksOrder(first.basin!, FERRY_SITE, 'sail').slot, target)
      // Remember the barracks, then move the scout before the next survey tick.
      Object.assign(scout, { x: closer.x, y: closer.y })
      b.survey[s].refresh(b, s)
      assert.equal(worksOrder(frame().basin!, FERRY_SITE, 'sail').slot, b.buildings.indexOf(closer))
      Object.assign(scout, { x: yard.x, y: yard.y })
      const f = frame()
      assert.equal(visibility(f, s, closer), 1)
      assert.equal(visibility(f, s, yard), 2)
      assert.equal(crossingPlan(f.basin!, s, f.armies[s]).post, target)
      if (key === 'M') {
        const plan = previewMission(f, s, yard, 1, 15, 'send', 'ferry')
        assert(!plan.blocked)
        submit({ dispatch: plan.order })
      } else submit(review(f, key))
      assert.equal(team.sailing, 1)
      const q = team.squads[0]!
      assert.equal(q.landingTarget, target)
      assert.equal(q.landingSerial, yard.serial)
      const rival = unpack(packSeats(game)[e]).basin!.teams[s].squads[0]!
      assert.equal(rival.landingTarget, undefined)
      assert.equal(rival.landingSerial, undefined)
      board()
      assert.equal(q.mission, 'raid')
      assert.equal(q.post, target)
      assert.equal(q.postSerial, yard.serial)
    })
  }

  test('losing sight invalidates a raid without reporting what changed in fog, bank ' + s, () => {
    const { b, e, team, scout, yard, frame, review, submit, board } = dock(s)
    Object.assign(scout, { x: yard.x, y: yard.y })
    b.survey[s].refresh(b, s)
    const raid = review(frame(), 'B')
    Object.assign(scout, PIERS[s])
    const memory = frame()
    assert.equal(visibility(memory, s, yard), 1)
    assert.equal(worksOrder(memory.basin!, FERRY_SITE, 'sail').slot, -1)
    submit(raid)
    assert.equal(team.note, 'changedSite')
    assert.equal(team.sailing, 0)
    Object.assign(scout, { x: yard.x, y: yard.y })
    submit(review(frame(), 'B'))
    assert.equal(team.sailing, 1)
    board(30)
    Object.assign(scout, PIERS[s])
    board(90)
    const q = team.squads[0]!
    assert.equal(q.mission, 'guard')
    assert.equal(q.post, -1)
    assert.equal(dist2(q, PIERS[e]), 0)
  })
}
