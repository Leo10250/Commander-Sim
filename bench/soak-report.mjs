// node bench/soak-report.mjs before-soak m0-soak
// Quantile rows are typical and worst time slices. Don't turn a collection
// of p95s into one pooled percentile, or unweighted means into CPU totals.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'

const round = (n) => Math.round(n * 1000) / 1000
const mid = (a) => a.toSorted((a, b) => a - b)[Math.floor(a.length / 2)]
const sum = (a) => a.reduce((p, n) => p + n, 0)
const max = (a) => Math.max(...a)
const total = (a, k) => sum(a.map((x) => x[k]))
function summarize(rows) {
  const a = rows.filter(Boolean)
  if (!a.length) return null
  const n = total(a, 'n')
  return {
    n,
    typical: [0, 1, 2].map((i) => mid(a.map((d) => d.values[i]))),
    worst: [0, 1, 2, 3].map((i) => max(a.map((d) => d.values[i]))),
    mean: round(sum(a.map((d) => d.n * d.mean)) / n),
    over16: total(a, 'over'),
  }
}
const labels = process.argv.slice(2)
assert(labels.length, 'Need at least one label')
for (const label of labels) {
  assert(/^[a-z0-9-]+$/.test(label))
  const folder = resolve('.local/ce', 'link-' + label)
  const load = async (file) => JSON.parse(await readFile(resolve(folder, file + '.json'), 'utf8'))
  const d = await load('summary').catch((e) => {
    if (e.code !== 'ENOENT') throw e
    return load('progress')
  })
  const { worker, soakRounds: rounds } = d
  const complete = rounds.filter((g) => g.end)
  console.log(
    '### ' + label,
    JSON.stringify({
      size: d.size,
      seed: d.seed,
      started: d.started,
      chrome: d.chrome,
      errors: d.errors,
      issues: d.issues,
      games: rounds.map((r) => {
        const latest = r.end || r.samples.at(-1) || r.start
        const { tick, outcome, camps, count } = latest[0]
        return { tick, outcome, camps, count, guest: latest[1].tick }
      }),
    }),
  )
  for (const k of ['advance', 'encode'])
    console.log('worker ' + k, JSON.stringify(summarize(worker.map((d) => d[k]))))
  for (const i of [0, 1]) {
    const all = rounds.flatMap((r) => [...r.samples, ...(r.end ? [r.end] : [])].map((row) => row[i]))
    const sustained = all.filter((r) => r.elapsed >= 10000 && r.n)
    if (!sustained.length) continue
    const ends = complete.map((r) => r.end[i])
    const frames = total(sustained, 'n'),
      elapsed = total(sustained, 'elapsed')
    const key = i ? 'guest' : 'host'
    const normal = {
      n: frames,
      seconds: round(elapsed / 1000),
      fps: round((1000 * frames) / elapsed),
      medianMinute: [0, 1, 2].map((i) => mid(sustained.map((r) => r.raf[i]))),
      worstMinute: [0, 1, 2, 3].map((i) => max(sustained.map((r) => r.raf[i]))),
      over50: total(sustained, 'over50'),
      mbit: round((8 * total(sustained, 'bytes')) / 1000 / elapsed),
      packets: total(sustained, 'frames'),
      peakBytes: max(all.map((r) => r.maxBytes)),
      peakQueue: max(all.map((r) => r.peakQueue)),
    }
    console.log(key + ' frame', JSON.stringify(normal))
    const phases = {}
    for (const field of ['TaskDuration', 'ScriptDuration', 'LayoutDuration']) {
      const byRound = rounds.map((r) => {
        const end = (r.end || r.samples.at(-1) || r.start)[i]
        return (end[field] - r.start[i][field]) * 1000
      })
      phases[field] = round(sum(byRound) / total(all, 'n'))
    }
    const afterGC = {}
    for (const field of ['js', 'backing', 'nodes', 'documents', 'jsEventListeners'])
      afterGC[field] = ends.map((r) => r[field])
    const textures = all.map((r) => r.render)
    console.log(
      key + ' page',
      JSON.stringify({
        msPerFrame: phases,
        peakHeap: max(all.map((r) => r.js)),
        afterGC,
        renderer: textures.at(-1).renderer,
        texels: max(textures.map((r) => r.baseLevelPixels)),
        uploads: total(textures, 'uploads'),
        liveTextures: max(textures.map((r) => r.created - r.deleted)),
        disjoint: textures.at(-1).disjoint,
        late: textures.at(-1).late,
      }),
    )
    for (const k of ['world', 'submit', 'decode', 'hud', 'gpu', 'draws']) {
      const summary = summarize(sustained.map((d) => d.render[k]))
      if (summary && k === 'draws') delete summary.over16
      console.log(key + ' ' + k, JSON.stringify(summary))
    }
  }
}
