// Long-running stability control. Bound the observer itself: histogram bins,
// one last header, one row per minute. No browser is asked to skip game time.
import { setTimeout as wait } from 'node:timers/promises'
import assert from 'node:assert/strict'

export function installSoak({ host, seed }) {
  let perFrame = new Uint32Array(1001)
  let last = 0,
    elapsed = 0,
    slowest = 0,
    maxBytes = 0,
    bytes = 0,
    frames = 0,
    peakQueue = 0
  const mark = (now) => {
    if (last) {
      const ms = now - last
      perFrame[Math.min(1000, Math.round(ms * 10))]++
      slowest = Math.max(slowest, ms)
      elapsed += ms
    }
    last = now
    requestAnimationFrame(mark)
  }
  requestAnimationFrame(mark)
  const consume = (d) => {
    if (!(d instanceof ArrayBuffer)) return
    const { tick, round, outcome, count, camps, heroes, basin } = JSON.parse(
      new TextDecoder().decode(new Uint8Array(d, 2, new DataView(d).getUint16(0))),
    )
    window.soak.last = {
      tick,
      round,
      outcome,
      count,
      camps,
      slot: heroes.map((h) => h.slot),
      ranks: basin.teams.map((t) => t.mastery),
      event: basin.event?.name,
    }
    maxBytes = Math.max(maxBytes, d.byteLength)
    bytes += d.byteLength
    frames++
  }
  if (host) {
    const post = Worker.prototype.postMessage
    const watching = new WeakSet()
    Worker.prototype.postMessage = function (m, ...args) {
      if (m.type === 'start') {
        if (!watching.has(this)) {
          watching.add(this)
          this.addEventListener('message', ({ data }) => consume(data[1]))
        }
        m = { ...m, scenario: { ...m.scenario, seed } }
      }
      return post.call(this, m, ...args)
    }
  }
  const sent = RTCDataChannel.prototype.send
  const observed = new WeakSet()
  RTCDataChannel.prototype.send = function (d) {
    if (!host && !observed.has(this)) {
      observed.add(this)
      this.addEventListener('message', ({ data }) => consume(data))
    }
    peakQueue = Math.max(peakQueue, this.bufferedAmount)
    return sent.call(this, d)
  }
  window.soak = {
    last: null,
    read() {
      const count = perFrame.reduce((s, n) => s + n, 0)
      const q = (p) => {
        let n = count * p
        const i = perFrame.findIndex((x) => (n -= x) <= 0)
        return i / 10
      }
      const row = {
        ...this.last,
        render: window.renderStats.read(),
        n: count,
        fps: Math.round((1000 * count) / elapsed),
        raf: [q(0.5), q(0.95), q(0.99), +slowest.toFixed(1)],
        over50: perFrame.slice(501).reduce((s, n) => s + n, 0),
        elapsed: Math.round(elapsed),
        frames,
        maxBytes,
        bytes,
        peakQueue,
        timer: document.querySelector('.timer')?.textContent,
        phase: document.querySelector('#app').dataset.stage,
      }
      perFrame.fill(0)
      last = elapsed = slowest = maxBytes = bytes = frames = peakQueue = 0
      return row
    },
  }
}

export async function soakMatch({ both, sessions, click, stage, save, h, g, report, errors, shot }) {
  const rounds = (report.soakRounds = [])
  const minimumSeconds = Number(process.env.SOAK_SECONDS || 3600)
  assert.ok(minimumSeconds >= 10)
  for (const s of sessions) await s.send('Performance.enable')
  const sample = async (gc = false) =>
    both(async (p, i) => {
      const s = sessions[i]
      if (gc) await s.send('HeapProfiler.collectGarbage')
      const usage = await s.send('Runtime.getHeapUsage')
      const dom = await s.send('Memory.getDOMCounters')
      const { metrics } = await s.send('Performance.getMetrics')
      const cpu = Object.fromEntries(
        metrics
          .filter((x) => ['ScriptDuration', 'TaskDuration', 'LayoutDuration'].includes(x.name))
          .map((x) => [x.name, x.value]),
      )
      return {
        ...(await p.evaluate(() => window.soak.read())),
        gc,
        ...dom,
        ...cpu,
        js: usage.usedSize,
        backing: usage.backingStorageSize,
      }
    })
  let seconds = 0
  await click(g, 'ready')
  await click(h, 'start')
  while (seconds < minimumSeconds) {
    const index = rounds.length + 1
    await both((p) => stage(p, 'game'))
    await both((p) =>
      p.waitForFunction((n) => window.soak.last?.round === n && window.soak.last.tick > 0, index),
    )
    // Exercise the same two large garrisons, camera and threat patterns each round.
    await both((p) => p.keyboard.press('2'))
    const row = { index, start: await sample(), samples: [] }
    rounds.push(row)
    console.log('Playing', index)
    const start = performance.now()
    let next = 0
    while (true) {
      await wait(1000)
      assert.equal(errors.length, 0)
      const terminal = await h.locator('#app').getAttribute('data-stage')
      if (terminal === 'end') break
      assert.equal(terminal, 'game')
      const t = (performance.now() - start) / 1000
      if (t >= next) {
        next += 60
        const pair = await sample()
        row.samples.push(pair)
        console.log(JSON.stringify(pair))
        assert(pair.every((r) => r.maxBytes < 61440 && r.round === index))
        if (t > 60)
          assert(
            pair.every(
              (r) => r.frames > 120 && r.tick > 0 && r.render.world && r.render.hud && r.render.decode,
            ),
          )
        if (row.samples.length === 4) await shot('minute-3-' + index)
        await save('progress', report)
      }
      if (minimumSeconds < 1200 && t >= minimumSeconds) {
        row.end = await sample(true)
        assert(report.worker.length > 0)
        return
      }
      assert(t < 1320, 'no terminal state in 22 minutes')
    }
    await both((p) => stage(p, 'end'))
    await wait(900)
    row.end = await sample(true)
    assert.equal(row.end[0].tick, row.end[1].tick)
    assert.deepEqual(row.end[0].camps, row.end[1].camps)
    assert.equal(row.end[0].outcome, row.end[1].outcome)
    seconds += row.end[0].tick / 60
    console.log('After GC', JSON.stringify(row.end), 'seconds', seconds)
    await save('progress', report)
    if (seconds < minimumSeconds) {
      await click(g, 'again')
      await click(h, 'again')
    }
  }
  for (const i of [0, 1]) {
    const data = rounds.slice(-3).map((row) => row.end[i])
    const heaps = data.map((d) => d.js)
    assert(Math.max(...heaps) / Math.min(...heaps) <= 1.15, 'page heap range exceeds 15%')
    for (const key of ['nodes', 'jsEventListeners'])
      assert(!data.every((r, j) => !j || r[key] > data[j - 1][key]), key + ' monotonically growing')
  }
}
