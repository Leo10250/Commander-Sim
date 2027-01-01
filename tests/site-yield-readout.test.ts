import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan, SITE_NAMES } from '../src/game/content'
import { siteOutput } from '../src/game/siteYield'
import { COLS, ROWS, visibility } from '../src/game/vision'
import { pack, unpackSolo } from '../src/game/wire'
import { language, zh } from '../src/i18n'
import { ownerText, reward } from '../src/view/expedition'
import { townName } from '../src/view/frontierText'
import { wareNotes } from '../src/view/marketLedger'
import { entry, topicTitle } from '../src/view/reference'
import { siteProduction } from '../src/view/siteYield'
import { goodName } from '../src/view/wealthNames'

function snapshot() {
  const g = new Battle(40, 1, { seed: 351, growth: true, adventure: true, opening: true,
    plans: [defaultPlan(), defaultPlan()] }, true)
  g.basin!.sites[6].name = 'smithy'
  g.basin!.land.occupy(6, 0)
  const f = unpackSolo(pack(g)), v = f.basin!, j = v.journey!, site = v.sites[6]
  const town = v.frontier!.towns[0], record = v.teams[0].siteYields![6]!, work = record.work!
  j.founded = true
  town.owner = 0
  work.town = town.id
  work.worked = siteOutput('smithy')!.period - 61
  return { f, v, j, site, town, record, work }
}

test('Both languages separate first capture from campaign income on all six sites', ctx => {
  const previous = zh
  Object.defineProperty(globalThis, 'document', { value: { documentElement: {} }, configurable: true })
  ctx.after(() => { language(previous); Reflect.deleteProperty(globalThis, 'document') })
  const { f, v, site } = snapshot()
  for (const cn of [false, true]) {
    language(cn)
    assert.equal(topicTitle('smithy'), cn ? '野外铁匠铺' : 'Field smithy')
    for (const name of SITE_NAMES) {
      const output = siteOutput(name)
      const { effect } = entry(name)
      if (!output) {
        assert.doesNotMatch(effect, /every \d+s|每 \d+ 秒产出/)
        continue
      }
      site.name = name
      const good = output.good === 'coins' ? cn ? '金币' : 'coin' : goodName(output.good)
      assert.match(effect, /Campaign|战役/)
      for (const text of [effect, reward(f, 0, 6).production]) {
        assert.ok(text.toLowerCase().includes(good.toLowerCase()))
        assert.ok(text.includes(String(output.period / 60)))
      }
    }
  }
  delete v.journey
  assert.equal(reward(f, 0, 6).production, '')
})

test('Site details and ledger agree on countdown and destination, including paused and buffered output', () => {
  const { f, j, site, town, record, work } = snapshot()
  const status = () => siteProduction(f, 0, 6)!.status
  record.refit = { at: 0, count: 2 }
  const report = reward(f, 0, 6)
  assert.match(report.benefit, /Shield guards \+2|转训盾兵 \+2/)
  assert.match(status(), /2s left|还需 2 秒/)
  assert.ok(status().endsWith('→ ' + townName(town)))
  assert.ok(report.production.includes(status()))
  assert.ok(wareNotes(f, 'steel').includes(status()))
  assert.ok(!wareNotes(f, 'glass').includes(status()))
  site.contested = true
  assert.match(status(), /Paused|暂停/)
  site.contested = false
  site.progress = .3
  assert.match(status(), /Paused|暂停/)
  assert.ok(!status().includes(townName(town)))
  site.progress = 0
  delete work.town
  assert.match(status(), /No safe store|暂无安全仓库/)
  work.full = true
  work.worked = siteOutput(site.name)!.period
  assert.match(status(), /1 ready.*Stores full|已暂存.*仓库已满/)
  j.founded = false
  assert.match(status(), /coronation|建国/)
  site.name = 'wagon'
  j.founded = true
  assert.match(status(), /→ (Treasury|国库)/)
})

test('Foreign flags and old sightings never report personal progress or delivery towns', () => {
  const { f, v, j, site, record } = snapshot()
  site.owner = 1
  Object.assign(f.heroes[0], { x: site.x, y: site.y })
  assert.equal(siteProduction(f, 0, 6)!.status, '')
  assert.doesNotMatch(wareNotes(f, 'steel'), /2s left|还需 2 秒/)
  j.realms = { mode: 'war', captain: 0, otherTowns: [], otherWild: [], otherPosts: [], otherFounded: true,
    otherSeat: -1, limit: 40, population: 0, entered: 0, paid: 0, canRecruit: true }
  site.owner = 0
  delete record.work
  assert.match(ownerText(f, 0, 6), /Other kingdom|另一王国/)
  assert.equal(siteProduction(f, 0, 6)!.status, '')
  const distant = { ...f }
  Object.assign(distant.heroes[0], { x: j.home.x, y: j.home.y })
  v.teams[0].explored = '_'.repeat(Math.ceil(COLS * ROWS / 6))
  assert.equal(visibility(distant, 0, site), 1)
  assert.equal(siteProduction(distant, 0, 6), undefined)
  assert.equal(reward(distant, 0, 6).benefit, '')
})
