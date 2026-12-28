import assert from 'node:assert/strict'
import { test } from 'node:test'
import { FERRY_SITE } from '../src/game/ferry'
import { PIERS } from '../src/game/map'
import { foe, SIDES } from '../src/game/model'
import { RouteAtlas } from '../src/game/routes'
import { sendSquad } from '../src/game/squads'
import { futileRaid, planRaid, threatenedProducer } from '../src/game/strategy'
import { field } from './fixture'

for (const s of SIDES) {
  test('full barracks have no immediate return as raid targets, bank ' + s, () => {
    const { game, b, tick } = field(100)
    const d = foe(s),
      atlas = new RouteAtlas()
    b.sites[d].owner = d
    const point = b.sites[d]
    const barracks = b.land.add(d, d, 'barracks', { x: point.x, y: point.y + 120 }, true)
    tick(60)
    assert.equal(b.teams[d].supply.active, 1)
    assert.equal(planRaid(b, s, atlas), undefined)
    game.army.reserves[d] = 32
    assert.equal(planRaid(b, s, atlas)?.review?.post, b.buildings.indexOf(barracks))
  })
  test('a productive strike must outweigh a full store, bank ' + s, () => {
    const { game, b } = field(100)
    const d = foe(s),
      atlas = new RouteAtlas()
    const yard = b.buildings.findIndex((p) => p.owner === d && p.kind === 'yard')
    const supply = b.teams[d]
    b.sites[FERRY_SITE].owner = s
    for (const [i, u] of b.units(s).entries()) {
      u.x = PIERS[s].x + ((i % 10) - 5) * 8
      u.y = PIERS[s].y + (Math.floor(i / 10) - 5) * 8
    }
    const due = (n: number) =>
      (supply.outlook = { ready: n, noYard: n, noTraining: n, paidAt: 600, income: 0, slower: 0 })
    due(4)
    assert.equal(planRaid(b, s, atlas), undefined)
    due(15)
    const order = planRaid(b, s, atlas)
    assert(order?.plan)
    assert.equal(order.review?.post, yard)
    assert.equal(order.plan.route, 'ferry')
    sendSquad(b, game.heroes[s], order, 0)
    assert.equal(b.teams[s].sailing, 1)
    assert.equal(b.teams[s].squads[0]?.landingTarget, yard)
    assert.equal(b.teams[s].squads[0]?.start, 15)
  })
  test(
    'a visible, credible raid attracts defense and an unproductive distant raid turns back, bank ' + s,
    () => {
      const { game, b } = field(100)
      const d = foe(s),
        yard = b.buildings.findIndex((p) => p.owner === d && p.kind === 'yard')
      b.teams[d].outlook = { ready: 15, noYard: 15, noTraining: 15, paidAt: 600, income: 0, slower: 0 }
      const atlas = new RouteAtlas()
      // A massed army covers the default approach. Move it away to
      // expose the same yard, with the same number of troops and stock.
      assert.equal(planRaid(b, s, atlas), undefined)
      for (const u of b.units(d)) u.y = 240
      const raid = planRaid(b, s, atlas)
      assert(raid)
      assert.equal(raid.plan?.route, 'land')
      sendSquad(b, game.heroes[s], raid, 0)
      const q = b.teams[s].squads[0]!
      const p = b.buildings[yard]
      q.center = { x: p.x + (s ? 420 : -420), y: p.y }
      const alarm = () => threatenedProducer(b, d, game.size, game.army.reserves[d])
      assert.equal(alarm(), yard)
      game.tick = 400
      assert.equal(futileRaid(b, s, q), false)
      b.teams[d].outlook!.ready = 4
      assert.equal(alarm(), -1)
      assert.equal(futileRaid(b, s, q), true)
      q.state = 'combat'
      assert.equal(futileRaid(b, s, q), false)
    },
  )
}
