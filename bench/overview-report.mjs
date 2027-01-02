// node bench/overview-report.mjs ce-chart 40 100 250 growth
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'

const [label, ...sizes] = process.argv.slice(2)
assert(label && /^[a-z0-9-]+$/.test(label))
assert(sizes.length && sizes.every((s) => ['40', '100', '250', 'growth'].includes(s)))
const mid = (xs) => xs.toSorted((a, b) => a - b)[1]
const max = (xs) => Math.max(...xs)
const sum = (xs) => xs.reduce((a, b) => a + b, 0)
const views = ['wide', 'chart', 'near']
const report = []
for (const size of sizes) {
  const runs = await Promise.all(
    [1, 2, 3].map(async (i) => {
      const file = resolve('.local/v1/web-' + label + '-' + i, size + '-views.json')
      const d = JSON.parse(await readFile(file, 'utf8'))
      assert.equal(String(d.size), size)
      assert.deepEqual(d.errors, [])
      assert.deepEqual(Object.keys(d.results), views.slice(i - 1).concat(views.slice(0, i - 1)))
      return d
    }),
  )
  for (const name of views)
    for (const seat of [0, 1]) {
      const data = runs.map((r) => r.results[name][seat])
      const frame = (k) => data.map((d) => d.metrics[k])
      const timing = (k) =>
        frame(k).every(Boolean)
          ? ['p50', 'p95', 'p99', 'max'].map((s, i) => (i === 3 ? max : mid)(frame(k).map((m) => m[s])))
          : null
      const timers = (k) =>
        data.every((d) => d.render[k])
          ? [0, 1, 2, 3].map((i) => (i === 3 ? max : mid)(data.map((d) => d.render[k].values[i])))
          : null
      const counts = runs.flatMap((d) =>
        d.events
          .filter((e) => e.state.startsWith(name + '-'))
          .flatMap((e) => e.values[seat].counts.map(Number)),
      )
      assert.equal(counts.length, 12)
      const keys = data.flatMap((d) => d.phase.keys)
      assert.equal(keys.length, name === 'chart' ? 36 : 0)
      assert(
        keys.every((k) => k.state === (k.key === 'ArrowUp' ? '30%' : '15%')),
        'unexpected selection',
      )
      report.push({
        size,
        name,
        seat,
        counts: [Math.min(...counts), max(counts)],
        frames: sum(frame('frameMs').map((x) => x.n)),
        over25: sum(frame('framesOver25ms')),
        over50: sum(frame('framesOver50ms')),
        interval: timing('frameMs'),
        main: mid(frame('mainTaskMsPerFrame')),
        world: timers('world'),
        hud: timers('hud'),
        chart: timers('overview'),
        decode: timers('decode'),
        choice: timing('inputToNextFrameMs'),
        missed: sum(frame('missed')),
        draws: timers('draws'),
        gpu: timers('gpu'),
        disjoint: max(data.map((d) => d.render.disjoint)),
        maxTextures: max(data.map((d) => d.render.created - d.render.deleted)),
        pixels: max(data.map((d) => d.render.baseLevelPixels)),
        uploads: sum(data.map((d) => d.render.uploads)),
      })
    }
}
console.log(JSON.stringify(report, null, 2))
