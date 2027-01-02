// node bench/possession-report.mjs .local/ce/roles-m0.jsonl [reference] [--same]
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const [file, ref] = process.argv.slice(2)
const read = async (name) =>
  (await readFile(name, 'utf8'))
    .trim()
    .split(/\r?\n/)
    .map((line) => JSON.parse(line))
    .map((row) => {
      assert(row.role && row.mode)
      return row
    })
const rows = await read(file)
const control = ref ? await read(ref) : []
const identity = (r) => [r.role, r.side, r.mode].join('/')
assert.equal(new Set(rows.map(identity)).size, rows.length)
const byId = new Map(control.map((r) => [identity(r), r]))
const result = (r) => ({
  contacts: r.contacts,
  merit: r.merit,
  ticks: r.ticks,
  travel: r.travel,
  hp: r.targetHP,
  wait: r.wait,
})
const all = Object.groupBy(rows, (r) => r.attack)
for (const [family, bodies] of Object.entries(all)) {
  const roles = [...new Set(bodies.map((r) => r.role))]
  const distance = bodies.filter((r) => r.mode === 'move').map((r) => r.travel)
  console.log(family, roles.join(','), '30t travel', Math.min(...distance), Math.max(...distance))
  for (const mode of ['j', 'auto']) {
    const group = bodies.filter((r) => r.mode === mode)
    let same = 0,
      matched = 0
    const aggregate = {
      tests: group.length,
      legacy: 0,
      feed: 0,
      first: [],
      gap: [],
      damaged: 0,
      healed: 0,
      post: 0,
      noContact: [],
    }
    for (const r of group) {
      const base = byId.get(identity(r))
      if (base) {
        matched++
        same += Number(JSON.stringify(result(base)) === JSON.stringify(result(r)))
        if (process.argv.includes('--same')) assert.deepEqual(result(r), result(base), identity(r))
      }
      const times = r.releases.length ? r.releases.map((a) => a.tick) : r.lights
      if (times.length) aggregate.first.push(times[0])
      if (times.length > 1) aggregate.gap.push(times[1] - times[0])
      aggregate.legacy += r.lights.length
      aggregate.feed += r.releases.length
      aggregate.damaged += Number(r.contacts.some((row) => row[1] < r.targetHP[0]))
      aggregate.healed += Number(r.contacts.some((row) => row[2] > r.targetHP[1]))
      aggregate.post += Number(r.contacts.some((row) => row[3] < r.targetHP[2]))
      if (!r.contacts.length) aggregate.noContact.push(r.role + '/' + r.side)
    }
    if (process.argv.includes('--same')) assert.equal(matched, group.length)
    console.log(mode, JSON.stringify({ ...aggregate, matched, same }))
  }
}
