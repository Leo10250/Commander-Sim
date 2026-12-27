// node --cpu-prof --cpu-prof-dir=.local/ce --cpu-prof-name=fort.cpuprofile --import tsx bench/fortifications.ts
// node bench/profile-summary.mjs .local/ce/fort.cpuprofile
import { readFile } from 'node:fs/promises'
const { nodes, samples, timeDeltas } = JSON.parse(await readFile(process.argv[2], 'utf8'))
const byId = new Map(nodes.map((n) => [n.id, n]))
const parents = new Map()
for (const n of nodes) for (const i of n.children || []) parents.set(i, n.id)
const totals = new Map()
let elapsed = 0
for (let i = 0; i < samples.length; i++) {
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
console.log('own %  incl %  source')
for (const r of ranked.slice(0, 30)) console.log(pct(r.own), pct(r.total), r.name)
