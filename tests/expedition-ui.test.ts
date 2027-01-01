import test from 'node:test'
import assert from 'node:assert/strict'
import { field } from './fixture'
import { pack, unpack } from '../src/game/wire'
import { CAMPS, SIDES, type Side } from '../src/game/model'
import { alarm, EVACUATE, QUIET, RETURN } from '../src/game/activity'
import { riderLimit } from '../src/game/expedition'
import { tactics, previewOrder, sameObjective, suggestedTarget } from '../src/tactics'
import { catalog } from '../src/view/worksList'
import {
  assignment,
  comparison,
  detourText,
  homeMark,
  leads,
  localActivity,
  objective,
  reward,
} from '../src/view/expedition'

function scene(seed = 44) {
  const battle = field(100, {}, undefined, seed)
  const { game, b, tick } = battle
  b.creatures = []
  tick(24)
  // Survey all four leads, ending with each side's own resource site in sight.
  for (const s of SIDES) {
    for (const i of [8, 9, 7 - s, 6 + s]) {
      const { x, y } = b.sites[i]
      Object.assign(game.heroes[s], { x, y: y + 180 })
      b.survey[s].refresh(b, s)
    }
  }
  const frame = (s: Side = 0) => unpack(pack(game, s))
  return { ...battle, frame }
}

test('the B expedition uses T eligibility, with a private volunteer preview and a public one-off result', () => {
  const { frame, b, blue } = scene()
  const site = b.sites[6]
  const f = frame(),
    v = f.basin!,
    rival = frame(1).basin!
  assert.deepEqual(leads(v, 0), [6, 7, 8, 9])
  assert.deepEqual(leads(rival, 1), [7, 6, 9, 8])
  assert.deepEqual(leads(v, 1), [])
  assert.deepEqual(leads(rival, 0), [])
  assert.equal(v.teams[1].candidates, undefined)
  assert.equal(rival.teams[0].candidates, undefined)
  const n = riderLimit(f.size)
  assert.deepEqual(v.teams[0].candidates?.[6], { ready: n, nearby: 0 })
  assert.match(reward(f, 0, 6).facts, /5 eligible.*0 here.*5 elsewhere/)
  assert.match(comparison(v, 0, 6), /Ashwick.*Forward waves/)
  assert.match(comparison(rival, 1, 7), /Bramble.*Forward waves/)
  assert.match(comparison(rival, 1, 1), /East.*wagon/)
  const a = assignment(f, 0, 6)
  assert.deepEqual(a.job, previewOrder(f, 0, site, 1).order)
  const guards = f.armies[0].filter(u => u.hp && u.guard)
  assert.equal(guards.length, 25)
  assert(a.p && a.p.units.every(u => !u.guard))
  assert.equal(a.p.units.length, 11) // 15% of the 75 mobile soldiers.
  assert.equal(a.p.remaining, 64)
  assert.equal(a.job?.review?.mission, 'capture')
  assert.equal(a.job?.share, 15)
  assert.ok(a.p?.eta)
  assert.match(objective(f, 0, 6), /Need 6.*Hold 6s/)
  Object.assign(site, { owner: 0, spent: true, raisedAt: b.game.tick })
  b.expeditions.guardHit(6, 0)
  b.expeditions.convert(6, 0)
  const receipt = site.rescue!
  assert.equal(receipt.riders.length, n)
  assert.match(reward(frame(), 0, 6).facts, /Commander fought/)
  assert.deepEqual(catalog(frame(), 0, 6, 'build'), [])
  site.owner = 1
  blue.rescues += 9
  const changed = frame()
  const record = reward(changed, 0, 6)
  assert.match(record.benefit, /Family safe.*5 became cavalry/)
  for (const id of receipt.riders) assert.ok(record.record.includes('№' + id))
  assert.match(homeMark(changed.basin!, 0), /Family safe.*5 retrained/)
  assert.match(reward(frame(1), 1, 6).benefit, /Rival rescued/)
  assert.equal(homeMark(frame(1).basin!, 1), '')
  assert.equal(comparison(changed.basin!, 0, 6), '')
})

test('an empty rider list still brings the family home, a map without a wagon marks the first village', () => {
  const { frame, b, left } = scene()
  for (const u of left) b.train(u, 'cavalry')
  b.expeditions.preview(0)
  assert.match(reward(frame(), 0, 6).facts, /No eligible riders.*Family still saved/)
  const site = b.sites[6]
  Object.assign(site, { owner: 0, spent: true, raisedAt: b.game.tick })
  b.expeditions.convert(6, 0)
  assert.match(reward(frame(), 0, -1).facts, /Family safe.*No eligible riders/)
  const market = scene(351)
  assert.match(reward(market.frame(1), 1, 1).facts, /First village opens a market/)
  market.b.sites[1].owner = 1
  market.b.expeditions.village(market.b.sites[1], 1)
  assert.match(homeMark(market.frame(1).basin!, 1), /Market opened/)
})

test('discovering a wagon does not turn a held scouting order into a capture', () => {
  const { game, b, hero } = field(100, {}, undefined, 44)
  const site = b.sites[6]
  const unseen = unpack(pack(game))
  assert.deepEqual(leads(unseen.basin!, 0), [])
  tactics.clear()
  tactics.refresh(unseen, 0)
  tactics.begin(site)
  const scout = tactics.preview!.order
  assert.equal(scout.scout, true)
  assert.equal(scout.review, undefined)
  Object.assign(hero, { x: site.x, y: site.y + 180 })
  b.survey[0].refresh(b, 0)
  const seen = unpack(pack(game))
  assert.deepEqual(leads(seen.basin!, 0), [6])
  tactics.refresh(seen, 0)
  assert.equal(tactics.blocked, 'changed')
  assert.equal(tactics.release(), undefined)
  assert.equal(tactics.commit(), undefined)
  tactics.key('Digit1')
  assert.equal(tactics.commit()?.review?.mission, 'capture')
  tactics.clear()
})

test('a reviewed flag that changes hands cannot turn a held release into an attack', () => {
  const { b, blue, frame, input, tick } = scene()
  const site = b.sites[6]
  tactics.clear()
  tactics.refresh(frame(), 0)
  tactics.begin(site)
  const old = tactics.preview!.order
  assert.equal(old.review?.mission, 'capture')
  Object.assign(site, { owner: 1, raisedAt: 22 })
  tactics.refresh(frame(), 0)
  assert.equal(tactics.blocked, 'changed')
  assert.equal(tactics.releaseReady, false)
  assert.equal(tactics.release(), undefined)
  assert.equal(tactics.commit(), undefined)
  assert.equal(sameObjective(old, tactics.preview!.order), false)
  input({ dispatch: old })
  tick(2)
  assert.equal(blue.squads.some(Boolean), false)
  tactics.key('Digit1')
  const reviewed = tactics.commit()!
  assert.equal(reviewed.review?.mission, 'attack')
  assert.equal(reviewed.review?.raised, 22)
  input({ dispatch: reviewed })
  tick(2)
  assert.equal(blue.squads[0]?.mission, 'attack')
  const recall = assignment(frame(), 0, 6).job!
  assert.equal(recall.op, 'recall')
  assert.equal(recall.stamp, blue.squads[0]?.ordered)
  tactics.clear()
})

test('a full roster needs a deliberate slot choice, including the advanced button from Defend', () => {
  const { frame, b, input, tick } = scene()
  for (const i of [0, 4, 6]) {
    input({ dispatch: assignment(frame(), 0, i).job })
    tick(2)
  }
  const f = frame()
  const home = assignment(f, 0, -1)
  assert.equal(home.id, 0)
  assert.equal(home.job, undefined)
  tactics.clear()
  tactics.refresh(f, 0)
  tactics.inspect(home.point)
  assert.equal(tactics.blocked, 'slot')
  assert.equal(tactics.commit(), undefined)
  tactics.key('Digit2')
  const replace = tactics.commit()!
  assert.equal(replace.op, 'retarget')
  assert.equal(replace.stamp, b.teams[0].squads[1]?.ordered)
  assert.equal(replace.review?.mission, 'guard')
  assert.equal(replace.x, CAMPS[0].x)
  tactics.clear()
})

test('village recovery affects the rally, not camp recruitment, outposts or historical delivery counts', () => {
  const f = scene().frame()
  const v = f.basin!,
    t = v.teams[0],
    village = v.sites[0],
    post = v.sites[4]
  assert.equal(suggestedTarget(f, 0), v.sites[6])
  post.owner = village.owner = 0
  alarm(village, f.tick, true)
  alarm(post, f.tick, true)
  alarm(t, f.tick, true)
  assert.equal(suggestedTarget(f, 0), village)
  assert.match(localActivity(f, 0, 0), /Evacuating.*Rally paused/)
  assert.doesNotMatch(localActivity(f, 0, 4), /paused/)
  assert.doesNotMatch(localActivity(f, 0, -1), /paused/)
  f.tick += EVACUATE
  alarm(village, f.tick, false)
  assert.match(localActivity(f, 0, 0), /Sheltering.*15s/)
  t.supply.detour = { at: f.tick, site: 0, count: 4, seconds: 10, recovery: true }
  assert.match(detourText(t, 0), /Evacuation.*4.*10s/)
  assert.equal(detourText(t, 4), '')
  f.tick += QUIET
  assert.match(localActivity(f, 0, 0), /Returning.*3s/)
  f.tick += RETURN
  assert.equal(localActivity(f, 0, 0), '')
  assert.match(detourText(t, 0), /Evacuation.*4.*10s/)
  t.signals.attack = f.tick
  assert.equal(suggestedTarget(f, 0), CAMPS[0])
})
