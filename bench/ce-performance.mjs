// Per-run tails matter. Do not average away an expensive simulation or one slow seat.
// node bench/ce-performance.mjs ce-before [ce-playable] (three comparisons per label)
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'

const labels = process.argv.slice(2)
assert(labels.length)
const files = resolve('.local/ce')
const read = async (name, key) =>
  (await readFile(resolve(files, name + '-' + key + '.log'), 'utf8'))
    .split(/\r?\n/)
    .filter((line) => line.startsWith('{"'))
    .map((line) => JSON.parse(line))
const mid = (a) => a.toSorted((a, b) => a - b)[Math.floor(a.length / 2)]
const dist = (rows, key) =>
  [0, 1, 2, 3].map((i) =>
    i === 3 ? Math.max(...rows.map((r) => r[key][i])) : mid(rows.map((r) => r[key][i])),
  )
const round = (n) => Math.round(n * 100) / 100
const first = {}
for (const label of labels) {
  assert(/^[a-z0-9-]+$/.test(label))
  console.log('### ' + label)
  const names = [label, label + '-2', label + '-3']
  const [matches, fort] = await Promise.all(
    ['bench', 'fort'].map((k) => Promise.all(names.map((n) => read(n, k)))),
  )
  const sets = { worker: matches, defense: fort }
  for (const [name, data] of Object.entries(sets)) {
    for (let i = 0; i < data[0].length; i++) {
      const rows = data.map((d) => d[i]),
        r = rows[0],
        key = r.size !== undefined ? 'total' : 'withEncoding'
      const id =
        name + '/' + (r.size ?? (r.walls ? (r.parties ? 'six' : r.charge ? 'charge' : 'follow') : 'open'))
      assert(
        rows.every(
          (q) => q.size === r.size && q.walls === r.walls && q.parties === r.parties && q.charge === r.charge,
        ),
        'Incompatible fixtures',
      )
      const total = dist(rows, key)
      const summary = {
        step: dist(rows, r.size !== undefined ? 'step' : 'simulation'),
        total,
        p95: rows.map((q) => q[key][1]),
        p99: rows.map((q) => q[key][2]),
        overruns: rows.map((q) => q.overruns),
        peak: Math.max(...rows.map((q) => q.peakBytes ?? q.peak)),
      }
      if (r.size !== undefined)
        Object.assign(summary, {
          pair: dist(rows, 'pair'),
          decode: r.decode && dist(rows, 'decode'),
          kbps: mid(rows.map((q) => q.guestKbps)),
          heap: dist(rows, 'sampledHeapMiB'),
          pairBuffersMiB: r.pairBufferMiB,
        })
      if (!first[id]) first[id] = total[1]
      else summary.p95ChangePct = round(100 * (total[1] / first[id] - 1))
      summary.exceeds = rows.filter(
        (q) =>
          q[key][1] > 10 || q[key][2] > 14 || q.pair?.[1] > 2 || q.decode?.[1] > 1.5 || q.guestKbps > 6000,
      ).length
      console.log(id, JSON.stringify(summary))
    }
  }
  for (const size of ['40', '100', '250', 'growth']) {
    let rows
    try {
      rows = await Promise.all(
        names.map(async (n) =>
          JSON.parse(await readFile(resolve('.local/v1', 'web-' + n, size + '-summary.json'), 'utf8')),
        ),
      )
    } catch (e) {
      if (e.code === 'ENOENT') continue
      throw e
    }
    for (const i of [0, 1]) {
      const all = rows.map((r) => r.readings[i].combined)
      const timing = (k) =>
        ['p50', 'p95', 'p99', 'max'].map((key) =>
          key === 'max' ? Math.max(...all.map((r) => r[k]?.[key] || 0)) : mid(all.map((r) => r[k]?.[key])),
        )
      const chosen = {
        fps: all.map((r) => r.fps),
        raf: timing('frameMs'),
        mainMs: all.map((r) => r.mainTaskMsPerFrame),
        workerReceipt: timing('toWorkerMs'),
        pinNext: timing('inputToNextFrameMs'),
        release: timing('releaseToNextFrameMs'),
        kbps: all.map((r) => r.networkKbps),
        maxBacklog: timing('queuedBytes').at(-1),
        attempts: all.reduce((n, r) => n + r.inputs, 0),
        missed: all.reduce((n, r) => n + r.missed, 0),
        exceeds: all.filter(
          (r) =>
            r.frameMs.p95 > 20 ||
            r.framesOver50ms / r.frameMs.n >= 0.01 ||
            r.inputToNextFrameMs.p95 > 80 ||
            r.missed > 0,
        ).length,
      }
      console.log('browser/' + size + '/' + (i ? 'guest' : 'host'), JSON.stringify(chosen))
    }
  }
}
