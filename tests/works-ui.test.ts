import assert from 'node:assert/strict'
import test from 'node:test'
import { field } from './fixture'
import { pack, unpack } from '../src/game/wire'
import { choices, serviceAction, serviceDelay, worksOrder, padId, structureHealth } from '../src/game/map'
import { ALL_SITES, catalog, maintenance, upgrades } from '../src/view/worksList'
import { forecast } from '../src/view/workForecast'
import { t } from '../src/i18n'

function scene() {
  const { game, b, blue, tick } = field(100)
  b.creatures = []
  if (blue.maintenance.auto) b.land.request(0, worksOrder(b, -1, 'repairOff'))
  Object.assign(blue, { era: 1, points: 110 })
  Object.assign(b.sites[0], { owner: 0, raisedAt: 0 })
  Object.assign(b.sites[4], { owner: 0, raisedAt: 0 })
  const post = b.buildings.find((p) => p.owner === 0 && p.kind === 'bastion')!
  const tower = b.land.add(0, 0, 'tower', b.sites[0], true)
  const unfinished = b.land.add(0, 4, 'range', b.sites[4], false)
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
  assert.equal(all.find((row) => row.art === 'range')?.priority, undefined)
  assert.equal(all.find((row) => row.art === 'range')?.category, t('restart'))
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

test('An occupied plot stays distinct from the independent landmark and an explicit demolition names its target', () => {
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
  const tech = catalog(f, 0, 0, 'tech')
  assert.equal(tech.length, 3)
  assert.deepEqual(tech[0].task, { project: { target: 0, action: 'foundry', raised: 0 } })
  // A repeated Enter cannot silently restart the timer. The other cards
  // and an explicit change of site are still genuine revisions.
  v.teams[0].pending = { target: 0, action: 'foundry', raised: 0 }
  v.teams[0].commitAt = f.tick + 12
  const choosing = catalog(f, 0, 0, 'tech')
  assert.equal(choosing[0].task, undefined)
  assert.deepEqual(choosing[1].task, tech[1].task)
  assert.ok(catalog(f, 0, -1, 'tech')[0].task)
  const keep = v.sites.findIndex((p) => p.name === 'keep')
  v.sites[keep].owner = 0
  assert.deepEqual(
    catalog(f, 0, keep, 'build')
      .map((row) => row.art)
      .sort(),
    ['gate', 'tower'],
  )
  assert.equal(
    catalog(f, 0, keep, 'tech').some((row) => row.task),
    false,
  )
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
