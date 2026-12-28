// node --cpu-prof --cpu-prof-dir=.local/ce --cpu-prof-name=fort.cpuprofile --import tsx bench/fortifications.ts
// node bench/profile-summary.mjs .local/ce/fort.cpuprofile
// Append --battle [milliseconds] for a single pressure.ts pass to exclude
// staging and optionally isolate the beginning of the dense fight.
import { readFile } from 'node:fs/promises'
const { nodes, samples, timeDeltas } = JSON.parse(await readFile(process.argv[2], 'utf8'))
const byId = new Map(nodes.map((n) => [n.id, n]))
const parents = new Map()
for (const n of nodes) for (const i of n.children || []) parents.set(i, n.id)
let first = 0,
  end = samples.length,
  limit = Infinity
if (process.argv[3] === '--battle') {
  const top = nodes.find((n) =>
    n.callFrame.functionName === 'measure' && /\/(?:pressure|matrix)\.ts/.test(n.callFrame.url),
  )
  if (!top) throw Error('Expected a pressure profile')
  // Select only direct advance, bypassing the many updates inside prepare.
  // Keep intervening samples outside JS, including GC, in the denominator.
  const child = (id) => {
    while (id !== undefined && parents.get(id) !== top.id) id = parents.get(id)
    return id
  }
  const calls = samples.map((id) => byId.get(child(id))?.callFrame)
  first = calls.findIndex((f) => f?.functionName === 'advance' && f.url.includes('/battle.ts'))
  end = 1 + calls.findLastIndex((f) => f?.functionName === 'unpack' && f.url.includes('/wire.ts'))
  if (first < 0 || first >= end) throw Error('No direct advance through unpack interval')
  if (process.argv[4] !== undefined) limit = 1000 * Number(process.argv[4])
  if (!(limit > 0)) throw Error('Expected positive milliseconds')
}
const totals = new Map()
let elapsed = 0
let measured = 0
for (let i = first; i < end && elapsed < limit; i++) {
  measured++
  const t = timeDeltas[i]
  elapsed += t
  const seen = new Set()
  for (let id = samples[i]; id; id = parents.get(id)) {
    const { functionName, url, lineNumber } = byId.get(id).callFrame
    const key = (url.split('/').at(-1) || 'v8') + ':' + (1 + lineNumber) + ' ' + functionName
    if (seen.has(key)) continue
    seen.add(key)
    if (!totals.has(key)) totals.set(key, { name: key, own: 0, total: 0 })
    const row = totals.get(key)
    row.total += t
    if (id === samples[i]) row.own += t
  }
}
const ranked = [...totals.values()].sort((x, y) => y.own - x.own)
const pct = (n) => ((100 * n) / elapsed).toFixed(1).padStart(5)
if (process.argv[3] === '--battle')
  console.log(measured, 'samples over', (elapsed / 1e3).toFixed(2), 'ms, beginning with the first sampled advance')
console.log('own %  incl %  source')
for (const r of ranked.slice(0, 30)) console.log(pct(r.own), pct(r.total), r.name)
