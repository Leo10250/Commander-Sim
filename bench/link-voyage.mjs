// No fixtures or game-state writes. Take Reed Ferry, send a reviewed
// raid from the real M chart, then close the guest during the countdown.
import { setTimeout as wait } from 'node:timers/promises'
import assert from 'node:assert/strict'
import { summarize } from './link-probe.mjs'

export async function voyage({ h, g, read, state, link, now, reload, shot, check }) {
  const travel = async (x, y) => {
    let keys = []
    const start = now()
    try {
      while (now() - start < 26000) {
        const frame = await state(g)
        const hero = frame.heroes[1]
        const dx = x - hero.x,
          dy = y - hero.y
        if (Math.hypot(dx, dy) < 34) return
        const wanted = []
        if (Math.abs(dx) > 18) wanted.push(dx > 0 ? 'd' : 'a')
        if (Math.abs(dy) > 18) wanted.push(dy > 0 ? 's' : 'w')
        for (const key of keys) if (!wanted.includes(key)) await g.keyboard.up(key)
        for (const key of wanted) if (!keys.includes(key)) await g.keyboard.down(key)
        keys = wanted
        await wait(50)
      }
      throw Error('could not reach pier at ' + x + ' / ' + y)
    } finally {
      for (const key of keys) await g.keyboard.up(key)
    }
  }
  await h.keyboard.press('2')
  await g.keyboard.press('1')
  await g.keyboard.down('Shift')
  await travel(2080, 1550)
  await travel(1730, 1550)
  await g.keyboard.up('Shift')
  await g.waitForFunction(() => window.linkProbe.last.boat.owner === 1, undefined, { timeout: 40000 })
  await travel(2080, 1550)
  await g.keyboard.press('2')
  await wait(3600)
  await link(100, 8)
  await wait(1600)
  const shaped = now()
  const button = (key) => g.locator('#overview [data-atlas="' + key + '"]')
  await g.keyboard.press('m')
  await button('pier').click()
  await button('ferry').click()
  await wait(580)
  await shot('sail-review')
  const route = await g.locator('.chart-stages').innerText()
  await g.evaluate(() => {
    window.linkProbe.dropDispatch = true
    window.linkProbe.copyDispatch = true
  })
  const sent = now()
  await g.keyboard.press('Enter')
  await g.locator('#overview').waitFor({ state: 'hidden', timeout: 4500 })
  const approved = now()
  await g.waitForFunction(() => window.linkProbe.last.boat.loading > 0)
  const boarding = await state(g)
  assert(boarding.boat.group === 1 && boarding.boat.parties === 1 && boarding.boat.serial != null)
  const dock = g.locator('.context')
  const boardingHint = async () => {
    assert(await dock.isDisabled())
    assert.match(await dock.innerText(), /Boarding [1-4]s|登船中 [1-4]秒/)
    assert.doesNotMatch(await dock.innerText(), /Already working|正在施工/)
  }
  await boardingHint()
  await shot('boarding')
  const guest = await read(g)
  const edges = guest.edges.filter((e) => e.action === 'dispatch')
  check(
    new Set(edges.map((e) => e.id)).size === 1 && edges.length > 1 && edges[1].retry,
    'expected a single retryable order',
  )
  check(
    guest.tx.some(([, t]) => t === 'duplicateDispatch'),
    'missing duplicated packet',
  )
  const first = await read(h)
  const section = summarize(first, guest, { start: shaped, end: now() })
  check(section.rttMs?.p50 >= 75, 'insufficient latency proof during crossing')
  await reload()
  const rejoined = await state(g)
  await boardingHint()
  const same = (b) =>
    b.group === 1 &&
    b.parties === 1 &&
    b.serial === boarding.boat.serial &&
    b.post === boarding.boat.post &&
    b.ordered === boarding.boat.ordered
  check(
    same(rejoined.boat) && rejoined.boat.loading > 0 && rejoined.boat.loading < boarding.boat.loading,
    'lost, replaced or finished order before loaded guest resumed',
  )
  await g.waitForFunction(() => window.linkProbe.last.boat.group === 0, undefined, { timeout: 12000 })
  const landed = await state(g)
  assert(await dock.isEnabled())
  assert.match(await dock.innerText(), /Est. party|预计小队/)
  await shot('landing')
  await link()
  await wait(600)
  const host = await read(h)
  const timeline = host.crossings
  const begins = timeline.filter((e) => e.group && !e.loading)
  const departures = timeline.filter((e) => e.group && e.loading)
  const arrivals = timeline.filter((e) => !e.group && e.mission === 'raid')
  const a = landed.boat
  check(
    a.parties === 1 &&
      a.mission === 'raid' &&
      a.destination === boarding.boat.post &&
      a.after === boarding.boat.serial,
    'raid changed destination or party after loading',
  )
  check(
    begins.length <= 1 &&
      departures.length === 1 &&
      arrivals.length === 1 &&
      departures[0].ordered === boarding.boat.ordered,
    'unexpected crossing count or replayed dispatch',
  )
  check(
    Math.abs(landed.heroes[1].x - boarding.heroes[1].x) < 40 && !landed.heroes[1].moving,
    'a reconnect moved the commander',
  )
  check(await g.locator('#overview').isHidden(), 'chart armed again on reload')
  console.log(
    'Sail',
    JSON.stringify({ route, edges, boarding: boarding.boat, rejoined: rejoined.boat, landed: a, timeline }),
  )
  return {
    route,
    edges,
    approvalMs: Math.round(approved - sent),
    section,
    boarding,
    rejoined,
    landed,
    timeline,
  }
}
