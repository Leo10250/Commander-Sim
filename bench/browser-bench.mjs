// Run from project root with Node 22.23.3: node bench/browser-bench.mjs baseline 100 250
// Then run with 'current' instead of 'baseline' to compare the working tree.
import { chromium } from '@playwright/test'
import { PeerServer } from 'peer'
import { build, preview } from 'vite'
import { fileURLToPath } from 'node:url'
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import assert from 'node:assert/strict'
import { metricsPlugin, metricsSource } from './render-probe.mjs'
import { measureViews } from './overview-bench.mjs'

const views = Number(process.env.BENCH_VIEWS || 0)
assert([0, 1, 2, 3].includes(views))

const [target = 'baseline', ...sizes] = process.argv.slice(2)
assert.ok(/^[a-z0-9-]+$/.test(target))
const here = fileURLToPath(new URL('../.local/v1/', import.meta.url))
const root = process.env.BENCH_ROOT
  ? resolve(process.env.BENCH_ROOT)
  : target.startsWith('baseline')
    ? resolve(here, 'baseline')
    : resolve(here, '../..')
const output = resolve(here, 'web-' + target)
const battles = sizes.length ? sizes.map(s => s === 'growth' ? s : Number(s)) : [100, 250]
assert.ok(battles.every((s) => [40, 100, 250, 'growth'].includes(s)))
const host = '127.0.0.1',
  url = 'http://' + host + ':4320/',
  seed = 127
const viewport = { width: 1280, height: 800 }
const args = ['--enable-unsafe-swiftshader']
const players = process.env.BENCH_SWAP ? ['zh-CN', 'en-US'] : ['en-US', 'zh-CN']
let signaling, website
const rounded = (n) => Math.round(n * 100) / 100
const stats = (values) => {
  if (!values.length) return null
  const sorted = values.toSorted((a, b) => a - b)
  const quantile = (p) => rounded(sorted[Math.ceil(sorted.length * p) - 1])
  return {
    n: sorted.length,
    mean: rounded(sorted.reduce((p, n) => p + n, 0) / sorted.length),
    p50: quantile(0.5),
    p95: quantile(0.95),
    p99: quantile(0.99),
    max: quantile(1),
  }
}
const act = (p, action) => p.locator('[data-act="' + action + '"]').first()
const click = (p, action) => act(p, action).click()
const stages = (p, value) => p.locator('#app[data-stage="' + value + '"]').waitFor()

// Capture only timing and the visible state of HUD controls. Keep room/session RNG intact.
function install({ seed, isHost }) {
  const probe = (window.bench = { seeded: false, samples: [], phase: null })
  const send = RTCDataChannel.prototype.send
  RTCDataChannel.prototype.send = function (payload) {
    const phase = probe.phase
    if (phase) {
      phase.buffer.push(this.bufferedAmount)
      phase.bytes.push(
        typeof payload === 'string' ? new TextEncoder().encode(payload).byteLength : payload.byteLength,
      )
    }
    return send.call(this, payload)
  }
  if (isHost) {
    const post = Worker.prototype.postMessage
    Worker.prototype.postMessage = function (message, ...rest) {
      if (message?.type === 'start' && message.scenario) {
        message = { ...message, scenario: { ...message.scenario, seed } }
        probe.seeded = true
      }
      return post.call(this, message, ...rest)
    }
  }
  probe.begin = (name) => {
    const phase = (probe.phase = {
      name,
      frames: [],
      buffer: [],
      bytes: [],
      keys: [],
      start: performance.now(),
    })
    probe.samples.push(phase)
    const tick = (time) => {
      if (probe.phase !== phase) return
      phase.frames.push(time)
      requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  }
  probe.end = () => {
    probe.phase.end = performance.now()
    probe.phase = null
  }
  window.addEventListener(
    'keyup',
    (event) => {
      const k = probe.phase?.keys.at(-1)
      if (k && k.key === event.code) k.released = event.timeStamp
    },
    true,
  )
  window.addEventListener(
    'keydown',
    (event) => {
      if (!probe.phase || event.code !== 'Digit4' || event.repeat) return
      const pin = document.querySelector('[data-act=pin]')
      const old = pin?.getAttribute('aria-pressed')
      const sample = {
        origin: performance.timeOrigin,
        key: event.code,
        start: event.timeStamp,
        dispatch: performance.now(),
        old,
      }
      probe.phase.keys.push(sample)
      if (!pin) return
      const observer = new MutationObserver(() => {
        const state = pin.getAttribute('aria-pressed')
        if (old === state) return
        sample.dom = performance.now()
        sample.state = state
        observer.disconnect()
        // First frame opportunity with the acknowledged state, not physical display latency.
        requestAnimationFrame(() => {
          sample.nextFrame = performance.now()
        })
      })
      observer.observe(pin, { attributes: true, attributeFilter: ['aria-pressed'] })
      setTimeout(() => observer.disconnect(), 1000)
    },
    true,
  )
}

function summarize(phases) {
  const frames = phases.flatMap((phase) => phase.frames.slice(1).map((t, i) => t - phase.frames[i]))
  const keys = phases.flatMap((phase) => phase.keys)
  const accepted = keys.filter((k) => k.nextFrame !== undefined)
  const perFrame = (key) =>
    rounded((1000 * phases.reduce((s, p) => s + p.after[key] - p.before[key], 0)) / frames.length)
  return {
    networkKbps: rounded(
      (8 * phases.flatMap((p) => p.bytes).reduce((s, n) => s + n, 0)) /
        phases.reduce((s, p) => s + p.end - p.start, 0),
    ),
    sends: stats(phases.flatMap((p) => p.bytes)),
    queuedBytes: stats(phases.flatMap((p) => p.buffer)),
    heapMiB: phases.map((p) => [p.before, p.after].map((x) => rounded(x.JSHeapUsedSize / 2 ** 20))),
    documents: phases.map((p) => [p.after.Documents, p.after.Nodes, p.after.JSEventListeners]),
    fps: rounded((1000 * frames.length) / frames.reduce((a, b) => a + b, 0)),
    frameMs: stats(frames),
    framesOver25ms: frames.filter((x) => x > 25).length,
    framesOver50ms: frames.filter((x) => x > 50).length,
    mainTaskMsPerFrame: perFrame('TaskDuration'),
    scriptMsPerFrame: perFrame('ScriptDuration'),
    inputs: keys.length,
    missed: keys.length - accepted.length,
    toWorkerMs: stats(keys.filter((k) => k.worker !== undefined).map((k) => k.worker - k.start)),
    releaseToNextFrameMs: stats(
      accepted.filter((k) => k.released !== undefined).map((k) => k.nextFrame - k.released),
    ),
    queueMs: stats(accepted.map((k) => k.dispatch - k.start)),
    inputToDomMs: stats(accepted.map((k) => k.dom - k.start)),
    inputToNextFrameMs: stats(accepted.map((k) => k.nextFrame - k.start)),
  }
}

async function battle(size) {
  const browsers = [],
    pages = [],
    errors = [],
    events = [],
    profiles = [],
    deltas = []
  const prefix = resolve(output, String(size))
  const received = [[], []]
  const both = (fn) => Promise.all(pages.map(fn))
  const shot = (name) =>
    both((p, i) => p.screenshot({ path: prefix + '-' + players[i] + '-' + name + '.png' }))
  const counters = () =>
    Promise.all(
      profiles.map(async (profiler) => {
        const { metrics } = await profiler.send('Performance.getMetrics')
        return Object.fromEntries(
          metrics
            .filter((m) =>
              [
                'ScriptDuration',
                'TaskDuration',
                'JSHeapUsedSize',
                'Documents',
                'Nodes',
                'JSEventListeners',
              ].includes(m.name),
            )
            .map((m) => [m.name, m.value]),
        )
      }),
    )
  const record = async (state) => {
    const values = await both((p) =>
      p.evaluate(() => {
        const read = (selector) => document.querySelector(selector)?.textContent
        return {
          timer: read('.timer'),
          counts: [...document.querySelectorAll('.team .count')].map((e) => e.textContent),
          hp: read('.health b'),
          fighter: read('#who'),
          order: document.querySelector('[data-order][aria-pressed=true]')?.dataset.order,
          ping: read('.ping'),
          event: read('.global strong'),
          visible: document.visibilityState,
        }
      }),
    )
    events.push({ state, values })
    console.log(size, state, JSON.stringify(values))
  }
  const phase = async (name) => {
    await record(name + '-start')
    const before = await counters()
    await both((p) => p.evaluate((name) => window.bench.begin(name), name))
    const start = performance.now()
    // Alternate pin/release without interrupting charge. The uneven offsets sample different tick phases.
    for (const offset of [330, 1017, 1760, 2568, 3349, 4080, 4795, 5645, 6410, 7170, 7942, 8656]) {
      await delay(Math.max(0, start + offset - performance.now()))
      await both((p) => p.keyboard.press('4'))
    }
    await delay(Math.max(0, start + 9400 - performance.now()))
    await both((p) => p.evaluate(() => window.bench.end()))
    deltas.push({ before, after: await counters() })
    await record(name + '-end')
  }
  try {
    console.log('Launching', target, size, 'v', size)
    for (const [i, locale] of players.entries()) {
      const browser = await chromium.launch({ channel: 'chrome', headless: true, args })
      browsers.push(browser)
      const p = await browser.newPage({ locale, viewport, deviceScaleFactor: 1 })
      pages.push(p)
      profiles.push(await p.context().newCDPSession(p))
      await profiles[i].send('Performance.enable')
      if (!i)
        p.on('console', (message) => {
          const m = /^PIN (0|1) ([\d.]+)$/.exec(message.text())
          if (m) received[Number(m[1])].push(Number(m[2]))
        })
      p.on('pageerror', (err) => errors.push([locale, err.message]))
      if (views) await p.addInitScript({ content: metricsSource })
      await p.addInitScript(install, { seed, isHost: !i })
      await p.goto(url)
      await stages(p, 'home')
    }
    const [h, g] = pages
    await click(h, 'create')
    const code = await h.locator('#room-code').innerText()
    assert.match(code, /^[A-HJ-NP-Z2-9]{6}$/)
    await h.locator('[data-n="' + size + '"]').click()
    await click(g, 'join')
    await g.locator('#code').fill(code)
    await g.locator('#codeform button').click()
    await g.locator('#room-code').waitFor()
    await both(async (p) => {
      if ((await act(p, 'auto').getAttribute('aria-checked')) !== 'true') await click(p, 'auto')
    })
    await click(g, 'ready')
    await h.waitForSelector('[data-act=start]:enabled')
    await shot('lobby')
    await click(h, 'start')
    await both((p) => stages(p, 'game'))
    if (views) {
      const results = await measureViews({ views, both, counters, shot, record, summarize })
      await writeFile(prefix + '-views.json', JSON.stringify({ target, size, seed, viewport,
        browser: browsers[0].version(), players, results, events, errors }, null, 2))
      assert.deepEqual(errors, [])
      return
    }
    await both(async (p, i) => {
      await p.keyboard.press('3')
      await p.keyboard.down('Shift')
      await p.keyboard.down(i ? 'ArrowLeft' : 'ArrowRight')
    })
    await both((p) => p.waitForFunction(() => /^19:/.test(document.querySelector('.timer')?.textContent)))
    assert.equal(await h.evaluate(() => window.bench.seeded), true)
    if (size === 'growth') for (const p of pages) assert.equal(await p.locator('.team .supply.growth').count(),2)
    const data = await both((p) =>
      p.evaluate(() => {
        const gl = document.querySelector('#field canvas').getContext('webgl2')
        const extension = gl?.getExtension('WEBGL_debug_renderer_info')
        const renderer = extension ? gl.getParameter(extension.UNMASKED_RENDERER_WEBGL) : 'unavailable'
        return { renderer, language: document.documentElement.lang, cores: navigator.hardwareConcurrency }
      }),
    )
    await both((p) => p.locator('[data-act=pin]').waitFor({ state: 'visible' }))
    await both((p) => p.locator('[data-order=charge][aria-pressed=true]').waitFor())
    await record('start')
    await shot('start')
    await h.waitForFunction(() => document.querySelector('.timer')?.textContent <= '19:56')
    await phase('advance')
    await shot('contact')
    await h.waitForFunction(() => document.querySelector('.timer')?.textContent <= '19:45')
    await shot('clash')
    await h.waitForFunction(() => document.querySelector('.timer')?.textContent <= '19:44')
    await both(async (p, i) => {
      await p.keyboard.up(i ? 'ArrowLeft' : 'ArrowRight')
      await p.keyboard.up('Shift')
    })
    await phase('melee')
    await shot('melee')
    const samples = await both((p) => p.evaluate(() => window.bench.samples))
    samples.forEach((phases, i) =>
      phases.forEach((row, j) => {
        for (const k of row.keys) {
          const time = received[i].find((t) => t >= k.origin + k.start - 1 && t < k.origin + k.start + 450)
          if (time) k.worker = time - k.origin
        }
        row.before = deltas[j].before[i]
        row.after = deltas[j].after[i]
      }),
    )
    const readings = samples.map((phases, i) => ({
      ...data[i],
      combined: summarize(phases),
      phases: phases.map((row) => ({ name: row.name, ...summarize([row]) })),
    }))
    await both((p) => p.keyboard.press('2'))
    await both((p) => p.locator('[data-order=hold][aria-pressed=true]').waitFor())
    await both((p) => p.keyboard.press('t'))
    await delay(420)
    await shot('squad')
    await record('hold-and-dispatch')
    const result = {
      target,
      size,
      seed,
      viewport,
      players,
      args,
      browser: browsers[0].version(),
      readings,
      events,
      errors,
    }
    await writeFile(prefix + '-summary.json', JSON.stringify(result, null, 2))
    await writeFile(prefix + '-samples.json', JSON.stringify(samples, null, 2))
    console.log(
      JSON.stringify(
        readings.map((x) => [x.language, x.combined]),
        null,
        2,
      ),
    )
    assert.deepEqual(errors, [])
  } catch (e) {
    await shot('failure').catch(() => {})
    console.error(
      errors,
      await both((p) =>
        p
          .locator('body')
          .innerText({ timeout: 1000 })
          .catch(() => 'closed'),
      ),
    )
    throw e
  } finally {
    await Promise.all(browsers.map((b) => b.close()))
  }
}
try {
  process.env.VITE_SIGNAL_URL = 'http://' + host + ':4321/'
  await mkdir(here, { recursive: true })
  await mkdir(output)
  const options = {
    root,
    configFile: false,
    plugins: views ? [metricsPlugin] : [],
    base: './',
    // Timestamp actual Worker delivery in the benchmark build only. No new
    // messages on the gameplay channel, no timing hooks in player builds.
    worker: {
      format: 'es',
      plugins: () => [
        {
          name: 'worker-input-probe',
          enforce: 'pre',
          transform(code, id) {
            if (!id.replaceAll('\\', '/').endsWith('/game/runner.ts')) return
            const gate = "case 'input': {"
            assert(code.includes(gate), 'Worker dispatch changed')
            return code.replace(
              gate,
              gate +
                ' if(msg.cmd?.pin&&!msg.retry) console.debug("PIN",msg.side,performance.timeOrigin+performance.now());',
            )
          },
        },
      ],
    },
    logLevel: 'error',
    build: { outDir: resolve(output, 'client'), emptyOutDir: false, target: 'es2022' },
    preview: { host, port: 4320, strictPort: true },
  }
  await build(options)
  signaling = await new Promise((resolveServer) => PeerServer({ host, port: 4321, path: '/' }, resolveServer))
  website = await preview(options)
  for (const size of battles) await battle(size)
} catch (error) {
  console.error(error)
  process.exitCode = 1
} finally {
  await website?.close()
  signaling?.close()
  // PeerServer has its own polling timers even when its HTTP service is closed.
  process.exit(process.exitCode || 0)
}
