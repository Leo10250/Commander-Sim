import assert from 'node:assert/strict'
import test from 'node:test'
import { field } from './fixture'
import { pack, unpack } from '../src/game/wire'
import { choices, serviceAction, serviceDelay, worksOrder, padId, structureHealth } from '../src/game/map'
import { ALL_SITES, catalog, maintenance, upgrades } from '../src/view/worksList'
import { forecast } from '../src/view/workForecast'
import { t } from '../src/i18n'
import { FAMILIES, MILESTONES, isProject } from '../src/game/content'
import { adopt } from '../src/game/lineage'
import { lineFor, siteLine, sites, tabsFor } from '../src/view/workCards'
import { preview } from '../src/view/insight'

function scene() {
  const { game, b, blue, tick } = field(100)
  b.creatures = []
  if (blue.maintenance.auto) b.land.request(0, worksOrder(b, -1, 'repairOff'))
  if (blue.maintenance.improve) b.land.request(0, worksOrder(b, -1, 'upgradeOff'))
  Object.assign(blue, { era: 1, points: MILESTONES[1] })
  Object.assign(b.sites[0], { owner: 0, raisedAt: 0 })
  Object.assign(b.sites[4], { owner: 0, raisedAt: 0 })
  const post = b.buildings.find((p) => p.owner === 0 && p.kind === 'bastion')!
  const tower = b.land.add(0, 0, 'tower', b.sites[0], true)
  const unfinished = b.land.add(0, 4, 'training', b.sites[4], false)
  const yard = b.buildings.find((p) => p.owner === 0 && p.kind === 'yard')!
  const frame = () => unpack(pack(game, 0))
  tick(6)
  return { game, b, blue, tick, frame, post, tower, unfinished, yard }
}

test('All sites and local repairs refer to the same footprint, keep upgrades visible separately, and report a manual restart', () => {
  const { b, tick, post, tower, unfinished, yard, frame } = scene()
  for (const p of [yard, tower, unfinished]) b.land.hit(p, 10000, 1)
  b.land.hit(post, 20, 1)
  b.land.request(0, worksOrder(b, -1, 'sweep'))
  tick(6)
  const f = frame(),
    v = f.basin!,
    all = catalog(f, 0, ALL_SITES, 'service')
  assert.equal(all[0].art, 'yard')
  assert.deepEqual(maintenance(v, 0), { active: 0, waiting: 3, support: 3, damaged: 3 })
  assert.equal(upgrades(v, 0).length, 0)
  assert.equal(all.find((row) => row.art === 'fort')?.button, t('repairFirst'))
  assert.equal(all.find((row) => row.art === 'training')?.priority, undefined)
  assert.equal(all.find((row) => row.art === 'training')?.category, t('restart'))
  assert.equal(all.find((row) => row.art === 'yard')?.priority, 'waiting')
  assert.ok(all.filter((row) => row.task).length === 0)
  const yardInfo = v.buildings[b.buildings.indexOf(yard)]
  assert.ok(serviceDelay(yardInfo, true) > serviceDelay(yardInfo))
  for (const row of all) {
    const home = catalog(f, 0, row.site, 'service')
    assert.deepEqual(
      row,
      home.find((other) => other.key === row.key),
    )
  }
})

test('Orders and previews read the same eligibility and generation after intervening safety locks', () => {
  const { b, tick, post, tower, frame } = scene()
  b.land.hit(tower, 35, 1)
  tick(6)
  const slot = b.buildings.indexOf(tower),
    tier = b.buildings.indexOf(post)
  const verify = (safe: boolean) => {
    const f = frame(),
      v = f.basin!,
      rows = catalog(f, 0, ALL_SITES, 'service')
    for (const plot of choices(v, 0, false)) {
      if (!serviceAction(plot.action)) continue
      const r = rows.find(
        (row) => row.existing === plot.target && (row.art === 'fort') === (plot.action === 'fort'),
      )
      assert.ok(r)
      assert.equal(!!r.task, !plot.blocked && v.teams[0].available)
      if (r.task) assert.deepEqual(r.task, { works: worksOrder(v, r.site, plot.action, plot.target) })
    }
    assert.equal(!!rows.find((row) => row.existing === slot)?.task, safe)
    assert.deepEqual(upgrades(v, 0), [tier])
  }
  verify(false)
  tick(747)
  verify(true)
})

test('A full village permits demolition but never asks for a civilization. Every family keeps the same build list', () => {
  const { b, frame, tower } = scene(),
    f = frame(),
    v = f.basin!,
    slot = b.buildings.indexOf(tower)
  const normal = catalog(f, 0, 0, 'build')
  assert.ok(normal.every((row) => !row.task))
  assert.ok(normal.find((row) => row.art === 'tower')?.swap)
  const replacement = catalog(f, 0, 0, 'build', slot)
  const clear = replacement.find((row) => row.key === 'removePlot')
  assert.deepEqual(clear?.task, { works: worksOrder(v, 0, 'removePlot', slot) })
  const available = catalog(f, 0, -1, 'build')
  const workshops = ['barracks', 'smith', 'tower', 'training']
  assert.deepEqual(available.map(row => row.key).sort(), workshops)
  assert(available.every(row => row.task?.works && !isProject(row.art)))
  for (const site of [ALL_SITES, -1, 0, 4]) {
    const tabs = tabsFor(v, site, 'build', [])
    assert(tabs.includes('tab/build') && tabs.includes('tab/service'))
    assert(!tabs.includes('tab/tech'))
  }
  for (const family of FAMILIES) {
    const frame = structuredClone(f)
    assert(adopt(frame.basin!.teams[0], family, frame.tick))
    assert.deepEqual(catalog(frame, 0, -1, 'build').map(row => row.task), available.map(row => row.task))
    assert(!catalog(frame, 0, 0, 'build').some(row => row.task))
    assert(!choices(frame.basin!, 0).some(plot => isProject(plot.action)))
  }
  const keep = v.sites.findIndex((p) => p.name === 'keep')
  v.sites[keep].owner = 0
  assert.deepEqual(
    catalog(f, 0, keep, 'build')
      .map((row) => row.art)
      .sort(),
    ['tower'],
  )
  assert.ok(clear?.task)
  b.land.request(0, clear.task.works)
  assert.equal(tower.vacant, true)
  const reopened = catalog(frame(), 0, 0, 'build')
  assert.deepEqual(reopened.map(row => row.task?.works.action).sort(), workshops)
})

test('Crown Keep shows one tower plot in every era and offers only demolition once built', () => {
  const { b, blue, game, tick } = field()
  b.creatures = []
  const keep = b.sites.findIndex(p => p.name === 'keep')
  b.sites[keep].owner = 0
  for (const era of [0, 1, 2, 3]) {
    blue.points = MILESTONES[era]
    tick(6)
    assert.equal(blue.era, era)
    const empty = unpack(pack(game))
    const plot = choices(empty.basin!, 0).find(p => p.target === keep && p.action === 'tower')
    assert.ok(plot)
    assert.match(preview(empty, 0, plot).note, /0\/1/)
    assert.match(lineFor(empty, 0, keep, 'build', -1), /one watchtower/i)
    const tower = b.land.add(0, keep, 'tower', plot, true)
    const f = unpack(pack(game))
    const slot = b.buildings.indexOf(tower)
    assert.match(siteLine(f, 0, keep, '', false), /1\/1 · Full/)
    assert.match(sites(f, 0, keep, [keep], []), /Plots 1\/1/)
    const [row] = catalog(f, 0, keep, 'build')
    assert.equal(row.button, t('removePlot'))
    assert.ok(row.swap)
    assert.match(lineFor(f, 0, keep, 'build', slot), /Demolish/)
    const orders = catalog(f, 0, keep, 'build', slot).map(r => r.task?.works)
    assert.deepEqual(orders, [worksOrder(f.basin!, keep, 'removePlot', slot)])
    b.land.request(0, orders[0]!)
    assert.ok(tower.vacant)
  }
})

test('A shared crew must leave a defender and can wait even when a manual request is possible', () => {
  const { b, tower, frame } = scene()
  const f = frame(),
    v = f.basin!,
    slot = b.buildings.indexOf(tower),
    team = v.teams[0]
  v.buildings[slot].hp--
  team.maintenance.queue[slot] = 'pass'
  team.maintenance.available = false
  const row = () => catalog(f, 0, ALL_SITES, 'service').find((r) => r.existing === slot)!
  assert.equal(row().badge, t('noCrew'))
  assert.equal(row().priority, 'waiting')
  assert.deepEqual(row().task, { works: worksOrder(v, 0, 'mend', slot) })
  team.available = false
  assert.equal(row().task, undefined)
  assert.equal(row().button, t('noCrew'))
})

test('A dismantled tower advertises the remaining safety wait on its original plot until it is legal', () => {
  const { b, tick, tower, frame } = scene()
  b.land.hit(tower, 90, 1)
  b.land.request(0, worksOrder(b, 0, 'removePlot', b.buildings.indexOf(tower)))
  assert.equal(tower.vacant, true)
  const wait = () => {
    const f = frame()
    const remaining = f.basin!.teams[0].maintenance.blocked?.[padId(0, 'tower')]
    const row = catalog(f, 0, 0, 'build').find((r) => r.art === 'tower')!
    if (remaining) {
      assert.equal(row.task, undefined)
      assert.equal(row.button, row.badge)
      assert.ok(row.badge.includes(Math.ceil(remaining) + t('sec')))
    } else {
      assert.deepEqual(row.task, { works: worksOrder(f.basin!, 0, 'tower') })
    }
    return remaining
  }
  tick(54)
  const early = wait()
  tick(312)
  const later = wait()
  assert.ok(early && later && early > later)
  tick(394)
  assert.equal(wait(), undefined)
})

test('Default maintenance shows the active fort crew without offering a duplicate upgrade', () => {
  const { b, blue, game, tick } = field()
  blue.points = MILESTONES[1]
  tick(6)
  const slot = b.buildings.findIndex(p => p.owner === 0 && p.kind === 'bastion')
  const f = unpack(pack(game)), v = f.basin!
  const row = catalog(f, 0, -1, 'service').find(r => r.existing === slot)!
  assert.equal(v.teams[0].maintenance.improve, true)
  assert.ok(row.active)
  assert.equal(row.active.upgrade, 'fort')
  assert.ok(row.active.worker >= 0)
  assert.equal(row.task, undefined)
  assert.deepEqual(upgrades(v, 0), [])
})

test('Tier locks, queued upgrades, canceled upgrades and finished castles have distinct actions', () => {
  const { b, frame, post } = scene()
  const slot = b.buildings.indexOf(post)
  const f = frame()
  const v = f.basin!,
    team = v.teams[0],
    p = v.buildings[slot]
  const row = () => catalog(f, 0, -1, 'service').find((r) => r.existing === slot)!
  team.era = 0
  assert.match(row().button, /II$/)
  assert.equal(row().task, undefined)
  team.era = 1
  assert.equal(row().priority, undefined)
  assert.deepEqual(row().task, { works: worksOrder(v, -1, 'fort', slot) })
  team.maintenance.improve = true
  team.maintenance.queue[slot] = 'first'
  assert.equal(row().priority, 'first')
  team.maintenance.paused = true
  assert.equal(row().priority, 'waiting')
  const paused = row().badge
  team.maintenance.queue[slot] = 'skip'
  assert.notEqual(row().badge, paused)
  assert.equal(row().priority, 'eligible')
  delete team.maintenance.queue[slot]
  Object.assign(p, { kind: 'fort', hp: structureHealth('fort'), max: structureHealth('fort') })
  assert.match(row().button, /III$/)
  team.era = 2
  assert.deepEqual(row().task, { works: worksOrder(v, -1, 'castle', slot) })
  Object.assign(p, { kind: 'castle', hp: structureHealth('castle'), max: structureHealth('castle') })
  assert.equal(row().task, undefined)
  assert.equal(row().priority, undefined)
  assert.equal(
    catalog(f, 0, ALL_SITES, 'service').some((r) => r.existing === slot),
    false,
  )
})

test('The worker estimate follows the assigned soldier, builder rate, interrupted progress and actual travel', () => {
  const { frame } = scene(),
    f = frame(),
    v = f.basin!,
    p = v.buildings.find((q) => q.owner === 0 && q.kind === 'bastion')!
  Object.assign(p, { upgrade: 'fort', work: 0, worker: 1 })
  const u = f.armies[0][1]
  Object.assign(u, { x: p.x, y: p.y, kind: 'warrior' })
  const plain = forecast(f, 0, p, 'fort', p)
  assert.match(plain, /6/)
  u.kind = 'builder'
  const builder = forecast(f, 0, p, 'fort', p)
  assert.match(builder, /5/)
  assert.notEqual(builder, plain)
  p.work = 0.6
  const partial = forecast(f, 0, p, 'fort', p)
  assert.match(partial, /2/)
  u.x += 800
  assert.notEqual(forecast(f, 0, p, 'fort', p), partial)
})
