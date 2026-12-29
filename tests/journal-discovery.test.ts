import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { tuskerReport } from '../src/game/vision'
import { pack, unpackSolo } from '../src/game/wire'
import { councilTown, townName } from '../src/view/frontierText'
import { siteName } from '../src/view/insight'
import { councilHint, tales } from '../src/view/trails'

test('Only personal encounters fill the journal and the road to the throne keeps its first slot', () => {
  const g = new Battle(40, 1, {
    seed: 351, growth: true, adventure: true, plans: [defaultPlan(), defaultPlan()],
  }, true)
  const h = g.heroes[0], b = g.basin!, j = b.journey!
  const visit = (p: {x:number; y:number}) => {
    Object.assign(h, { x:p.x, y:p.y })
    for (let i=0; i<6; i++) g.advance()
    return unpackSolo(pack(g))
  }
  const start = visit(j.regalia.rivalPosition!)
  assert.deepEqual(tales(start).map(t=>t.kind), ['kingdom'])
  assert.equal(tuskerReport(start.basin!), undefined)

  const drums = visit(b.frontier!.horde!.view.drumsAt!)
  assert.deepEqual(tales(drums).map(t=>t.kind), ['kingdom','drum'])
  const king = visit(j.regalia)
  assert.deepEqual(tales(king).map(t=>t.kind), ['kingdom','drum','blades'])
  const nest = visit(j.dragon.nest)
  assert.deepEqual(tales(nest).map(t=>t.kind), ['kingdom','drum','blades','dragon'])
  assert.equal(nest.basin!.journey!.dragon.stage, 'carried')

  const discoveredAt = j.discoveredAt
  h.hp = 0
  const dropped = visit(h)
  const routes = tales(dropped)
  assert.deepEqual(routes.map(t=>t.kind), ['kingdom','drum','blades','dragon'])
  assert.equal(j.discoveredAt, discoveredAt)
  assert.deepEqual(routes[3].place, dropped.basin!.journey!.dragon.egg)
})

test('An east-bank coronation names the same town on the map and in the journal, even from afar', () => {
  const g = new Battle(40, 1, {
    seed: 351, growth: true, adventure: true, plans: [defaultPlan(), defaultPlan()],
  }, true)
  const b = g.basin!, j = b.journey!
  const forge = b.frontier!.towns.find(p => p.site === 5)!
  b.land.occupy(0, 0)
  b.land.occupy(forge.site, 0)
  j.seat = forge.id
  j.schools.push('wolfRider')
  for (let i=0; i<6; i++) g.advance()
  const f = unpackSolo(pack(g)), v = f.basin!
  assert.equal(v.journey!.town, -1)
  assert.equal(councilTown(v)?.id, forge.id)
  assert.equal(siteName(v, forge.site), townName(forge))
  assert.equal(tales(f)[0].mark, siteName(v, forge.site))
  assert.notEqual(siteName(v, 4), siteName(v, 5))
  assert.ok(councilHint(f))
  delete v.journey!.envoy
  assert.equal(councilTown(v), undefined)
  assert.equal(councilHint(f), undefined)
})
