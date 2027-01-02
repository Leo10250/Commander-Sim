import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Basin } from '../src/game/basin'
import { FERRY_SITE } from '../src/game/ferry'
import { PIERS } from '../src/game/map'
import { planMission } from '../src/game/mission'
import { CAMPS, dist2, foe, neutral, SIDES, type Side, type Vec } from '../src/game/model'
import { RouteAtlas } from '../src/game/routes'
import { center } from '../src/game/selection'
import { sendSquad } from '../src/game/squads'
import { futileRaid, planRaid, threatenedProducer } from '../src/game/strategy'
import { field } from './fixture'

const wave = (ready: number) => ({ ready, noYard: ready, noTraining: ready, paidAt: 600, income: 0, slower: 0 })

function place(u: Vec, at: Vec) {
  u.x = at.x
  u.y = at.y
}

function placeRaid(b: Basin, s: Side, at: Vec, spread = 0) {
  const q = b.teams[s].squads[0]!
  assert.equal(q.mission, 'raid')
  const party = b.units(s).filter((u) => u.hp && u.group === 1)
  assert(party.length)
  for (const [i, u] of party.entries()) place(u, { x: at.x, y: at.y + (i % 2 ? spread : -spread) })
  q.center = center(party, at)
  return party
}

for (const s of SIDES) {
  test('a training camp with full reserves and no pending wave offers no immediate gain, bank ' + s, () => {
    const { game, b } = field(100)
    const d = foe(s),
      atlas = new RouteAtlas()
    b.sites[d].owner = d
    const point = b.sites[d]
    const training = b.land.add(d, d, 'training', { x: point.x, y: point.y + 120 }, true)
    b.supply.refresh(d)
    place(game.heroes[s], point)
    b.survey[s].refresh(b, s)
    assert(b.survey[s].live(training))
    assert.equal(b.teams[d].supply.active, 1)
    assert.equal(planRaid(b, s, atlas), undefined)
    game.army.reserves[d] = 32
    assert.equal(planRaid(b, s, atlas)?.review?.post, b.buildings.indexOf(training))
  })
  test('a visible yard worth disrupting justifies a faster ferry raid, bank ' + s, () => {
    // On this map the boat saves several seconds in both directions.
    const { game, b } = field(100, {}, undefined, 28)
    const d = foe(s),
      atlas = new RouteAtlas()
    const yard = b.buildings.findIndex((p) => p.owner === d && p.kind === 'yard')
    const p = b.buildings[yard]
    b.creatures = []
    b.sites[FERRY_SITE].owner = s
    for (const [i, u] of b.units(s).entries()) {
      u.x = PIERS[s].x + ((i % 10) - 5) * 8
      u.y = PIERS[s].y + (Math.floor(i / 10) - 5) * 8
    }
    place(game.heroes[s], { x: p.x, y: p.y - 160 })
    b.survey[s].refresh(b, s)
    assert(b.survey[s].live(p))
    b.teams[d].outlook = wave(4)
    assert.equal(planRaid(b, s, atlas), undefined)
    b.teams[d].outlook = wave(15)
    const order = planRaid(b, s, atlas)
    assert(order?.plan)
    assert.equal(order.review?.post, yard)
    assert.equal(order.plan.route, 'ferry')
    sendSquad(b, game.heroes[s], order, 0)
    assert.equal(b.teams[s].sailing, 1)
    assert.equal(b.teams[s].squads[0]?.landingTarget, yard)
    // The Home Guard leaves 75 available for the 15% expedition.
    assert.equal(b.teams[s].squads[0]?.start, 11)
  })
  test('only a spotted roadblock can deter a raid on a visible yard, bank ' + s, () => {
    const { game, b } = field(100)
    const d = foe(s)
    const yard = b.buildings.find((p) => p.owner === d && p.kind === 'yard')!
    const atlas = new RouteAtlas()
    b.creatures = []
    b.teams[d].outlook = wave(15)
    assert(!b.survey[s].known(yard))
    assert.equal(planRaid(b, s, atlas), undefined)
    place(game.heroes[s], { x: yard.x, y: yard.y - 160 })
    b.survey[s].refresh(b, s)
    const { goal, units } = planMission(b, s, yard)
    const road = atlas.compare(b, s, goal, units).walk.points[1]
    for (const u of b.units(d)) place(u, road)
    assert(!b.survey[s].live(road))
    assert.equal(planRaid(b, s, atlas)?.review?.post, b.buildings.indexOf(yard))
    place(b.units(s).find((u) => u.guard)!, road)
    b.survey[s].refresh(b, s)
    assert(b.survey[s].live(road))
    assert.equal(planRaid(b, s, atlas), undefined)
  })
  test(
    'a visible, credible raid attracts defense and an unproductive distant raid turns back, bank ' + s,
    () => {
      const { game, b } = field(100)
      const d = foe(s),
        yard = b.buildings.findIndex((p) => p.owner === d && p.kind === 'yard')
      const p = b.buildings[yard]
      const lookout = { x: p.x, y: p.y - 160 }
      place(game.heroes[s], lookout)
      b.survey[s].refresh(b, s)
      b.teams[d].outlook = wave(15)
      const atlas = new RouteAtlas()
      for (const u of b.units(d)) place(u, p)
      assert(b.survey[s].live(p))
      assert.equal(planRaid(b, s, atlas), undefined)
      for (const u of b.units(d)) u.y = 240
      const raid = planRaid(b, s, atlas)
      assert(raid)
      assert.equal(raid.plan?.route, 'land')
      sendSquad(b, game.heroes[s], raid, 0)
      const q = b.teams[s].squads[0]!
      placeRaid(b, s, { x: p.x + (s ? 420 : -420), y: p.y })
      place(game.heroes[d], q.center)
      b.survey[d].refresh(b, d)
      assert(b.survey[d].live(q.center))
      const alarm = () => threatenedProducer(b, d, game.size, game.army.reserves[d])
      assert.equal(alarm(), yard)
      game.tick = 400
      assert.equal(futileRaid(b, s, q), false)
      // Losing the lookout leaves a remembered yard. A change behind fog
      // can clear the defender's alarm without informing the raiders.
      place(game.heroes[s], CAMPS[s])
      b.survey[s].refresh(b, s)
      assert(b.survey[s].known(p) && !b.survey[s].live(p))
      b.teams[d].outlook = wave(4)
      assert.equal(alarm(), -1)
      assert.equal(futileRaid(b, s, q), false)
      place(game.heroes[s], lookout)
      b.survey[s].refresh(b, s)
      assert.equal(futileRaid(b, s, q), true)
      q.state = 'combat'
      assert.equal(futileRaid(b, s, q), false)
    },
  )
}

for (const growth of [undefined, true] as const) {
  test('practice defends a yard only after spotting raiders, ' + (growth ? 'growth' : 'fixed'), () => {
    const { game, b, hero, tick } = field(growth ? 40 : 100, {}, undefined, 351, growth)
    tick(2, true)
    // Growth has a first batch due. Supply a paid wave in the fixed army.
    if (!growth) b.teams[1].outlook = wave(15)
    const yard = b.buildings.find((p) => p.owner === 1 && p.kind === 'yard')!
    place(hero, { x: yard.x, y: yard.y - 160 })
    b.survey[0].refresh(b, 0)
    sendSquad(b, hero, planMission(b, 0, yard).order, 0)
    place(hero, CAMPS[0])
    // Two flanks can straddle a sentry without a single soldier in sight.
    const party = placeRaid(b, 0, { x: yard.x - 395, y: yard.y }, 410)
    const middle = b.teams[0].squads[0]!.center
    const sentry = b.units(1).find((u) => u.hp && u.kind !== 'scout')!
    place(sentry, middle)
    b.survey[1].refresh(b, 1)
    assert(b.survey[1].live(middle))
    assert(party.every((u) => !b.survey[1].live(u)))
    game.tick += 24
    b.practice.order(neutral())
    assert.notEqual(b.practice.state, 'defend')

    // A sighting on one flank is enough, even with the middle in fog.
    place(sentry, { x: party[0].x + 160, y: party[0].y })
    b.survey[1].refresh(b, 1)
    assert(!b.survey[1].live(middle))
    assert(b.survey[1].live(party[0]))
    game.tick += 24
    const objective = b.practice.order(neutral())
    assert.equal(b.practice.state, 'defend')
    assert.equal(dist2(objective, yard), 0)
  })
}
