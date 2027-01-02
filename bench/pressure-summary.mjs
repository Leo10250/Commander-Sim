// Usage: node bench/pressure-summary.mjs cebefore cem0
// Per label, use legal, jobs, stress files with indices 1–3 (pressure-notes.md).
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'

const labels = process.argv.slice(2)
assert(labels.length)
const mid = (a) => a.toSorted((a, b) => a - b)[Math.floor(a.length / 2)]
const peak = (a) => Math.max(...a)
const ref = new Map()
for (const label of labels) {
  assert(/^[a-z0-9-]+$/.test(label))
  const groups = new Map()
  const growth = existsSync(resolve('.local/ce', label + '-growth-1.log'))
  for (const set of ['legal', 'jobs', 'stress', ...(growth ? ['growth'] : [])])
    for (const n of [1, 2, 3]) {
      const name = resolve('.local/ce', label + '-' + set + '-' + n + '.log')
      const rows = (await readFile(name, 'utf8'))
        .split(/\r?\n/)
        .filter((line) => line.startsWith('{"'))
        .map((line) => JSON.parse(line))
      assert.equal(rows.length, set === 'growth' ? 6 : set === 'stress' ? 4 : 2)
      for (const r of rows) {
        const k = r.mode + '/' + r.pass
        if (!groups.has(k)) groups.set(k, [])
        groups.get(k).push(r)
      }
    }
  for (const [k, rows] of groups) {
    assert.equal(rows.length, 3)
    for (const r of rows) {
      assert.equal(r.mode, rows[0].mode)
      for (const key of ['seed', 'seconds', 'opening', 'actions', 'ending', 'creatures'])
        assert.deepEqual(r[key], rows[0][key], key)
    }
    const dist = (key) => [0, 1, 2, 3].map((i) => (i === 3 ? peak : mid)(rows.map((r) => r[key][i])))
    const result = {
      total: dist('total'),
      p95: rows.map((r) => r.total[1]),
      p99: rows.map((r) => r.total[2]),
      over16: rows.map((r) => r.overruns),
      even: dist('even'),
      sim: dist('sim'),
      encode: dist('pair'),
      decode: dist('decode'),
      guestMbit: mid(rows.map((r) => r.guestMbit)),
      bytes: peak(rows.map((r) => Math.max(r.peak.host, r.peak.guest))),
      exceeds: rows.filter((r) => r.total[1] > 10 || r.total[2] > 14 || r.pair[1] > 2 || r.decode[1] > 1.5)
        .length,
    }
    if (!ref.has(k)) ref.set(k, { result, row: rows[0] })
    else {
      const { result: base, row } = ref.get(k)
      result.p95ChangePct = Math.round((result.total[1] / base.total[1] - 1) * 1000) / 10
      result.matchingSetup = JSON.stringify(row.opening) === JSON.stringify(rows[0].opening)
      result.matchingOutput =
        JSON.stringify(row.ending) === JSON.stringify(rows[0].ending) && row.actions === rows[0].actions
    }
    console.log(label + '/' + k, JSON.stringify(result))
  }
}
