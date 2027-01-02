// node bench/link.mjs <unique-label> [250|growth] [--swap] [--quick]
// node bench/link.mjs <unique-label> 100 --sail [--swap]
// node bench/link.mjs <unique-label> [250|growth] --siege [--shaped] [--swap]
// node bench/link.mjs <unique-label> 0 --memory  (dedicated post-GC duel sample)
// Local two-process Chrome network / resume check. No public broker or
// external STUN. The label must be new to preserve prior evidence.
import { chromium } from '@playwright/test'
import { PeerServer } from 'peer'
import { build, preview } from 'vite'
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { cpus, release, version } from 'node:os'
import { setTimeout as wait } from 'node:timers/promises'
import assert from 'node:assert/strict'
import { installSoak, soakMatch } from './soak.mjs'
import { metricsPlugin, workerPlugin, metricsSource } from './render-probe.mjs'
import { siege, siegePlugin } from './link-siege.mjs'
import { voyage } from './link-voyage.mjs'
import { suspension } from './link-tabs.mjs'
import { installLink, compare, summarize } from './link-probe.mjs'

const [label, count = '250', ...flags] = process.argv.slice(2)
const quick = flags.includes('--quick'),
  swap = flags.includes('--swap')
const sail = flags.includes('--sail')
const soak = flags.includes('--soak')
const dense = flags.includes('--siege')
const shaped = flags.includes('--shaped')
const memory = flags.includes('--memory')
const growth = count === 'growth'
const size = growth ? 40 : Number(count),
  seed = 127
const port = Number(process.env.LINK_PORT || 4380)
assert.ok(label && /^[a-z0-9-]+$/.test(label))
assert.ok(flags.every((f) => ['--quick', '--swap', '--memory', '--soak', '--sail', '--siege', '--shaped'].includes(f)))
if (dense) assert(!soak && !memory && !quick && !sail && (size === 250 || growth))
if (shaped) assert(dense)
if (sail) assert(!soak && !memory && !quick && [40,100].includes(size))
assert.ok(memory ? size === 0 && !quick : [40, 100, 250].includes(size))
assert.ok(Number.isInteger(port) && port > 1024 && port < 65535)
const out = resolve('.local/ce', 'link-' + label)
await mkdir(resolve('.local/ce'), { recursive: true })
await mkdir(out)
const host = '127.0.0.1',
  origin = 'http://' + host + ':' + port + '/'
process.env.VITE_SIGNAL_URL = 'http://' + host + ':' + (port + 1) + '/'
const locales = swap ? ['zh-CN', 'en-US'] : ['en-US', 'zh-CN']
const viewport = { width: 1280, height: 800 }
const pages = [],
  browsers = [],
  sessions = [],
  issues = [],
  errors = [],
  phases = [],
  probes = [],
  reloads = []
const report = {
  label,
  size,
  growth,
  seed: memory ? undefined : seed,
  locales,
  viewport,
  quick,
  memory,
  issues,
  errors,
  phases,
  reloads,
  started: new Date().toISOString(),
  node: process.version,
  os: version() + ' ' + release(),
  cpu: cpus()[0]?.model.trim(),
}
let website, signaling, h, g, code
const now = () => performance.timeOrigin + performance.now()
const check = (condition, description) => {
  if (!condition) {
    console.error('CHECK', description)
    issues.push(description)
  }
}
const both = (fn) => Promise.all(pages.map(fn))
const act = (page, name) => page.locator('[data-act="' + name + '"]').first()
const stage = (page, name) => page.locator('#app[data-stage="' + name + '"]').waitFor()
const click = (page, name) => act(page, name).click()
const read = (p) => p.evaluate(() => window.linkProbe.data())
const state = (p) => p.evaluate(() => window.linkProbe.last)
const shot = (name) => both((p, i) => p.screenshot({ path: resolve(out, name + '-' + locales[i] + '.png') }))
const save = (name, data) => writeFile(resolve(out, name + '.json'), JSON.stringify(data, null, 2))
let preset
const setSize = async (n) => {
  await h.locator('[data-n="' + n + '"]').click()
  preset = n
}

function checkPreset(f) {
  const expanding = preset === 'growth'
  check(f.size === (expanding ? 40 : Number(preset)) && !!f.growth === expanding, 'incorrect confirmed preset')
  if (expanding) {
    check(f.muster?.length === 2 && f.muster.every((m,i) =>
      m.entered + m.paid - m.losses === f.count[i] && 20 + m.produced - m.paid === f.reserves[i]
    ),'incorrect Growth ledger')
  }
}

// Use Chrome's global P2P rule on one endpoint only. Network must be
// enabled and a rule present BEFORE PeerJS creates the RTCPeerConnection.
// A later HTTP-only rule, or deleting the initial rule, can leave RTC fully
// unthrottled. Verify actual RTT and a transport silence pulse in every run.
async function link(rtt = 0, mbps = 0, packetLoss = 0) {
  const rate = mbps ? mbps * 125000 : -1
  await sessions[1].send('Network.emulateNetworkConditionsByRule', {
    matchedNetworkConditions: [
      { urlPattern: '', latency: rtt / 2, uploadThroughput: rate, downloadThroughput: rate, packetLoss },
    ],
  })
}

async function launch() {
  const options = {
    root: process.env.BENCH_ROOT || process.cwd(),
    configFile: false,
    base: './',
    plugins: soak || dense ? [metricsPlugin] : [],
    worker: { format: 'es', plugins: () => dense ? [siegePlugin, workerPlugin] : soak ? [workerPlugin] : [] },
    logLevel: 'error',
    build: { target: 'es2022', outDir: resolve(out, 'client'), emptyOutDir: false },
    preview: { host, port, strictPort: true },
  }
  await build(options)
  signaling = await new Promise((ok) => PeerServer({ host, port: port + 1, path: '/' }, ok))
  website = await preview(options)
  for (const [i, locale] of locales.entries()) {
    const b = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
    browsers.push(b)
    report.chrome = b.version()
    const page = await b.newPage({ locale, viewport })
    pages.push(page)
    page.setDefaultTimeout(15000)
    page.on('pageerror', (e) => errors.push([locale, e.message]))
    const session = await page.context().newCDPSession(page)
    sessions.push(session)
    await session.send('Network.enable')
    if (soak || dense) {
      if (!i) {
        report.worker = []
        page.on('console', (m) => {
          const row = m.text()
          if (row.startsWith('WORKER_PHASE ')) report.worker.push(JSON.parse(row.slice(13)))
        })
      }
      await page.addInitScript({ content: metricsSource })
    }
    if (soak) await page.addInitScript(installSoak, { host: i === 0, seed })
    else if (!memory) {
      if (i === 1) await link(2, 100)
      await page.addInitScript(installLink, { host: i === 0, seed, sail, dense })
    }
    await page.goto(origin)
    await stage(page, 'home')
  }
  ;[h, g] = pages
}

async function lobby() {
  await click(h, 'create')
  code = await h.locator('#room-code').innerText()
  assert.match(code, /^[A-HJ-NP-Z2-9]{6}$/)
  await setSize(count)
  if (swap) {
    await click(g, 'join')
    await g.locator('#code').fill(code.toLowerCase())
  } else {
    await g.goto(origin + '#join=' + code)
    assert.equal(await g.locator('#code').inputValue(), code)
  }
  await g.locator('#codeform button').click()
  await g.locator('#room-code').waitFor()
  assert.equal(await g.locator('#room-code').innerText(), code)
  if (!quick && !memory && !soak) {
    report.denied = []
    for (const obsolete of [true, false]) {
      const p = await browsers[1].newPage({ locale: 'en-US', viewport })
      try {
        if (dense) await p.addInitScript({ content: metricsSource })
        await p.addInitScript(installLink, { host: false, seed, obsolete })
        await p.goto(origin + '#join=' + code)
        await p.locator('#codeform button').click()
        await stage(p, 'error')
        const reason = await p.locator('#veil').innerText()
        report.denied.push(reason)
        check(obsolete ? /version/i.test(reason) : /full/i.test(reason), 'incorrect denial reason')
      } finally {
        await p.close()
      }
    }
  }
  await both(async (p) => {
    if ((await act(p, 'auto').getAttribute('aria-checked')) !== 'true') await click(p, 'auto')
  })
}

async function start() {
  await click(g, 'ready')
  await click(h, 'start')
  await both((p) => stage(p, 'game'))
  await both((p) =>
    p.waitForFunction(
      (min) => window.linkProbe.last?.tick > min && /^(19|9):/.test(document.querySelector('.timer')?.textContent),
      dense ? 37500 : 0,
    ),
  )
  for (const f of await both(state)) checkPreset(f)
}

async function reset() {
  await h.keyboard.press('Escape')
  await click(h, 'change')
  await click(h, 'endRound')
  await both((p) => stage(p, 'lobby'))
}

async function phase(name, rtt, mbps, loss = 0, dropEvery = 0) {
  console.log('Running', name)
  await link(rtt, mbps, loss)
  await h.evaluate((n) => (window.linkProbe.dropEvery = n), dropEvery)
  await wait(900)
  const start = now(),
    duration = quick ? 4100 : 7600
  // Vary one-way delay by ±3 ms during shaped phases. The PeerJS ping
  // samples below include serialization, head-of-line and browser work.
  let step = 0
  const next = [450, 2550, ...(quick ? [] : [4600, 6320])]
  while (now() - start < duration) {
    if (now() - start >= next[0]) {
      next.shift()
      await g.keyboard.press('4')
    }
    if (rtt) await link(rtt + [0, -6, 4, 6, 0, -2][step++ % 6], mbps, loss)
    await wait(185)
  }
  const end = now()
  const phase = { name, start, end, rtt, mbps, loss, dropEvery, ping: await g.locator('.ping').innerText() }
  phases.push(phase)
  await shot(name)
  await h.evaluate(() => (window.linkProbe.dropEvery = 0))
  await link()
  phase.clear = now()
  await wait(1200)
}

// In a real SCTP stream a lost packet delays subsequent ordered data.
// Check that a complete transport interruption actually stopped frames,
// and measure recovery to fresh data rather than a retransmitted backlog.
async function pulse() {
  await link(0, 8, 100)
  const at = now()
  await wait(1000)
  const until = now()
  await link()
  await wait(2800)
  const guest = await read(g)
  const sources = compare(await read(h), guest).received
  const blocked = guest.frames.filter((f) => f.at > at + 250 && f.at < until).length
  const fresh = guest.frames.find((f) => f.at >= until && f.shown && sources.get(f.at)?.at >= until - 120)
  report.pulse = { blocked, restoredMs: fresh ? Math.round(fresh.shown - until) : null }
  check(!blocked, '100% transport loss failed to silence the established RTC channel')
  check(!!fresh && fresh.shown - until <= 2000, 'RTC did not return to fresh HUD within two seconds')
  console.log('Loss pulse', report.pulse)
}

async function reload(final = false) {
  const { tick, round, outcome } = await state(g)
  probes.push(await read(g))
  await g.reload()
  await stage(g, final ? 'end' : 'game')
  await g.waitForFunction(
    ([t, r]) => window.linkProbe.last?.tick >= t && window.linkProbe.last?.round === r,
    [tick, round],
  )
  await wait(150)
  const guest = await read(g)
  check(!guest.countdown, 'opening countdown replayed during guest resume')
  const seen = guest.frames.find((f) => f.shown)
  const opened = guest.events.find(([, name]) => name === 'open')?.[0]
  const frame = await state(g)
  checkPreset(frame)
  const restoredMs = seen && opened ? Math.round(seen.shown - opened) : null
  reloads.push({ final, round, tick, outcome, restoredMs, frame })
  check(
    frame.outcome === outcome && restoredMs !== null && restoredMs <= 2000,
    'reload failed to present same round within two seconds of opening RTC',
  )
  await shot(final ? 'final-rejoin' : 'rejoin')
}

async function commandChecks() {
  const pin = () => act(g, 'pin').getAttribute('aria-pressed')
  const before = await pin()
  await g.evaluate(() => (window.linkProbe.duplicate = true))
  await g.keyboard.press('4')
  await wait(620)
  const after = await pin()
  const saved = await g.evaluate(() => window.linkProbe.savedPin)
  await g.evaluate(() => (window.linkProbe.reorder = true))
  await g.keyboard.press('2')
  await g.keyboard.press('3')
  await wait(1050)
  const order = (await state(h)).heroes[1].order
  const tx = await g.evaluate(() => window.linkProbe.tx.filter((r) => ['duplicate', 'late'].includes(r[1])))
  const beforeDrop = await pin()
  await g.evaluate(() => (window.linkProbe.lose = true))
  await g.keyboard.press('4')
  await wait(1000)
  const afterDrop = await pin()
  const { edges, receipts, version } = await read(g)
  report.faults = { before, after, order, tx, beforeDrop, afterDrop, edges, receipts }
  check(!!saved && tx.length === 2, 'did not observe both guest fault injections')
  check(after !== before, 'duplicate pin command toggled support twice')
  check(order === 'charge', 'late Hold superseded newer Charge')
  check(beforeDrop !== afterDrop, 'dropped Pin did not recover')
  if (version >= 18) {
    check(
      edges.length >= 4 && edges.every((e) => e.id > 0 && e.round > 0 && e.life >= 0 && e.sample > 0),
      'missing command identity',
    )
    const orders = edges.filter((e) => !e.retry)
    for (const original of orders) {
      const allowed = original.action === 'pin' ? ['pinned', 'released', 'ok'] : ['ok']
      check(
        receipts.some(
          (r) =>
            r.round === original.round &&
            r.recent.some(([id, , result]) => id === original.id && allowed.includes(result)),
        ),
        'no successful receipt for command ' + original.id,
      )
    }
    for (const edge of orders.slice(-3)) {
      check(
        edges.some(
          (r) =>
            r.id === edge.id &&
            r.retry &&
            r.sample === edge.sample &&
            r.round === edge.round &&
            r.action === edge.action,
        ),
        'gap/drop retry changed identity or missing ' + edge.id,
      )
    }
    check(
      receipts.some((r) => r.request === 'gap'),
      'missing sequence gap feedback',
    )
  }
  if (saved) {
    await reset()
    await start()
    await g.evaluate((data) => window.linkProbe.replay(data), saved)
    await wait(600)
    report.faults.stalePin = await pin()
    check(report.faults.stalePin === 'false', 'prior round pin accepted by fresh round')
  }
  console.log('Input faults', report.faults)
}

async function duel() {
  await reset()
  await setSize(0)
  if ((await act(h, 'auto').getAttribute('aria-checked')) === 'true') await click(h, 'auto')
  await link(200, 2, 1)
  await start()
  await g.keyboard.down('a')
  await both((p) => p.locator('#app[data-stage=end]').waitFor({ timeout: 40000 }))
  await g.keyboard.up('a')
  const final = await both(state)
  report.final = final
  check(
    final[0].tick === final[1].tick && final[0].outcome === final[1].outcome && final[1].outcome !== null,
    'terminal packet missing or divergent under impairment',
  )
  await link()
  await reload(true)
  await click(g, 'again')
  await click(h, 'again')
  await both((p) => stage(p, 'game'))
  await both((p) => p.waitForFunction((r) => window.linkProbe.last?.round === r, final[0].round + 1))
  const rematch = await both(state)
  report.rematch = rematch
  check(
    rematch.every((f) => f.heroes.every((h) => h.hp === 600) && f.outcome === null),
    'rematch did not reset commander state',
  )
}

async function expire() {
  probes.push(await read(g))
  await g.goto('about:blank')
  await h.locator('#veil:not([hidden])').waitFor()
  const lost = now()
  await h.locator('#app[data-stage=error]').waitFor({ timeout: 50000 })
  const ms = Math.round(now() - lost)
  const reason = await h.locator('#veil').innerText()
  report.grace = { ms, reason }
  check(ms >= 44000 && ms < 48000, 'unexpected reconnect grace')
}

async function summarizeRun() {
  const host = await read(h),
    guest = probes[0]
  report.protocol = guest.version
  await save('host', host)
  await save('guests', probes)
  report.seats = {
    published: host.frames.length,
    sharedMismatch: host.wrongSeat,
    hostHudSkew: host.skew,
    guests: probes.map((p) => ({
      n: p.frames.length,
      hudSkew: p.skew,
      unmatched: compare(host, p).errors.length,
    })),
  }
  check(!host.wrongSeat, 'shared mismatch between worker seat projections')
  check(
    report.seats.guests.every((p) => p.n && !p.unmatched),
    'delivered guest frames mismatch worker output',
  )
  check(
    host.frames.every((f) => f.bytes < 60 * 1024),
    'strict guest frame byte limit exceeded',
  )
  const { received } = compare(host, guest)
  for (const ph of phases) {
    const s = summarize(host, guest, ph)
    ph.summary = s
    const fresh = guest.frames.find(
      (f) => f.at >= ph.clear && f.shown && received.get(f.at)?.at >= ph.clear - 120,
    )
    ph.recoveryMs = fresh ? Math.round(fresh.shown - ph.clear) : null
    check(fresh && ph.recoveryMs <= 2000, ph.name + ' stale backlog after restoring transport')
    check(
      s.received > 0 && s.rttMs && (!ph.rtt || s.rttMs.p50 > ph.rtt * 0.75),
      ph.name + ' insufficient RTC impairment evidence',
    )
    check(s.keyAttempts > 0 && s.keyAttempts === s.keyToHudFrameMs?.n, ph.name + ' missed Pin response')
    if (ph.name === 'direct' || ph.name === 'siege-direct') {
      check(s.displayedAgeMs?.p95 <= 120, 'direct p95 state age above 120 ms')
      // The 6 Mbit/s budget is for normal play. Surface the separate
      // cost of a staged maximum-capacity Moon, including the raw bytes.
      if (ph.name === 'direct') check(s.guestPayloadMbit <= 6, 'direct average payload above 6 Mbit/s')
      check(s.keyToHudFrameMs?.p95 <= 80, 'direct p95 Pin to HUD above 80 ms')
    }
    if (ph.rtt === 100 && ph.mbps === 8 && !ph.loss)
      check(s.displayedAgeMs?.p95 <= 250, '100 ms / 8 Mbit p95 age above 250 ms')
    if (ph.dropEvery) check(s.injectedDrops > 0, 'no app drops injected')
    console.log(ph.name, JSON.stringify(s))
  }
  console.log(JSON.stringify(report.seats))
  check(!errors.length, 'unexpected browser errors')
}

// Use the same pages for four natural terminal states. Keep the probe
// out of those pages so recorded samples cannot manufacture heap growth.
async function memoryTest() {
  await click(h, 'auto')
  await click(g, 'ready')
  await click(h, 'start')
  const samples = (report.memorySamples = [])
  for (let round = 0; round < 4; round++) {
    await both((p) => stage(p, 'game'))
    await both((p) => p.waitForFunction(() => /^9:/.test(document.querySelector('.timer')?.textContent)))
    await g.keyboard.down('a')
    await both((p) => p.locator('#app[data-stage=end]').waitFor({ timeout: 40000 }))
    await g.keyboard.up('a')
    await wait(850)
    const row = await Promise.all(
      sessions.map(async (s, i) => {
        await s.send('HeapProfiler.collectGarbage')
        const heap = await s.send('Runtime.getHeapUsage')
        const dom = await s.send('Memory.getDOMCounters')
        const result = await pages[i].locator('#panel-heading').innerText()
        return { result, used: heap.usedSize, backing: heap.backingStorageSize, ...dom }
      }),
    )
    console.log('Post-GC', round, row)
    samples.push(row)
    if (round !== 3) {
      await click(g, 'again')
      await click(h, 'again')
    }
  }
  for (const seat of [0, 1]) {
    const measured = samples.slice(1).map((r) => r[seat])
    const heaps = measured.map((r) => r.used)
    const growing = (key) => measured.every((r, i) => i === 0 || r[key] > measured[i - 1][key])
    check(Math.max(...heaps) <= Math.min(...heaps) * 1.15, 'retained heap range above 15% seat ' + seat)
    check(!growing('jsEventListeners'), 'monotone listener count seat ' + seat)
    check(!growing('nodes'), 'monotone node count seat ' + seat)
  }
  check(!errors.length, 'unexpected browser errors')
}

async function matrix() {
  await start()
  await both((p) => p.keyboard.press('3'))
  await both((p, i) => p.keyboard.down(i ? 'a' : 'd'))
  await wait(1650)
  await both((p, i) => p.keyboard.up(i ? 'a' : 'd'))
  await phase('direct', 0, 0)
  if (!quick) await phase('moderate', 50, 8)
  await phase('target', 100, 8)
  if (!quick) {
    await phase('reduced', 100, 4)
  }
  await phase('limited', 200, 2)
  if (!quick) {
    await phase('loss1', 100, 8, 1)
    await phase('loss3', 100, 8, 3)
  }
  await phase('drop', 0, 0, 0, 5)
  await pulse()
  if (growth && !quick) {
    await g.waitForFunction(() => window.linkProbe.last?.muster?.every(m => m.entered > 40),
      undefined, { timeout: 62000 })
    await phase('recruiting', 100, 8)
  }
  await reload()
  await commandChecks()
  if (!quick) {
    await duel()
    await expire()
  } else probes.push(await read(g))
  await summarizeRun()
  await both((p) => p.close())
  report.freeze = await suspension({ browsers, locales, seed, origin, check })
  console.log('Suspension', JSON.stringify(report.freeze))
}

try {
  await launch()
  await lobby()
  if (soak) await soakMatch({ both, sessions, click, stage, save, h, g, report, errors, shot })
  else if (dense) {
    await start()
    await siege({both, h, g, shot, phase, report, state, shaped, check, read})
    probes.push(await read(g))
    await summarizeRun()
  } else if (sail) {
    await start()
    report.voyage = await voyage({h, g, read, state, link, now, reload, shot, check})
    probes.push(await read(g))
    await summarizeRun()
  }
  else if (memory) await memoryTest()
  else await matrix()
  if (issues.length) process.exitCode = 1
} catch (error) {
  errors.push(String(error))
  console.error(error)
  await shot('failure').catch(() => {})
  if (probes.length) await save('partial-guests', probes)
  await both(async (p, i) => save('partial-' + i, await read(p))).catch(() => {})
  process.exitCode = 1
} finally {
  await save('summary', report)
  await Promise.all(browsers.map((b) => b.close()))
  await website?.close()
  signaling?.close()
  process.exit(process.exitCode || 0)
}
