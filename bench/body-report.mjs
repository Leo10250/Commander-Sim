// Re-read worker truth and actual post-validation draws on each seat.
// Usage: node bench/body-report.mjs p1-check [scene ...]
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'

const [, , label, ...only] = process.argv
assert(label && /^[a-zA-Z0-9_-]+$/.test(label))
const root = resolve('.local/ce', 'body-' + label)
const read = (file) => JSON.parse(readFileSync(file, 'utf8'))
const key = (e) => [e.round, e.side, e.seq].join('/')
const rows = []
let releases = 0,
  paints = 0,
  expected = 0,
  skipped = 0,
  worst = 0
for (const name of only.length
  ? only
  : readdirSync(root).filter((p) => existsSync(resolve(root, p, 'ticks.json')))) {
  const path = resolve(root, name)
  const trace = read(resolve(path, 'ticks.json'))
  const seats = ['en-US', 'zh-CN']
    .map((lang) => read(resolve(path, lang + '.json')))
    .sort((a, b) => a.seat - b.seat)
  const cfg = seats[0].cfg
  const all = trace.flatMap((t) => t.releases ?? [])
  releases += all.length
  const byKey = new Map(all.map((e) => [key(e), e]))
  assert.equal(byKey.size, all.length)
  const after = []
  const entries = []
  for (const d of seats) {
    assert.deepEqual(d.errors, [], name)
    const which = d.seat
    const transfer = trace.find((t) => t.seats[which].back)
    const returned = transfer && trace.find((t) => t.tick > transfer.tick && !t.seats[which].back)
    if (returned) assert.equal(returned.tick - transfer.tick, 1800)
    if (cfg.roles) {
      assert.equal(transfer.seats[which].kind, cfg.roles[which])
      assert.equal(transfer.seats[which].slot, 0)
      if (returned) {
        const before = trace[returned.tick - trace[0].tick - 1].seats[which]
        const row = returned.seats[which].first
        const next = trace.find(
          (t) =>
            t.tick > returned.tick &&
            (row.hp !== t.seats[which].first.hp ||
              row.x !== t.seats[which].first.x ||
              row.y !== t.seats[which].first.y),
        )
        after.push({
          seat: which,
          tick: returned.tick,
          slot: before.slot,
          hp: row.hp,
          remaining: +row.wait.toFixed(3),
          change: next?.tick,
        })
        if (before.slot === 0) {
          assert(row.wait >= Math.max(0, before.first.wait - 1 / 60) - 0.0001)
          assert.equal(row.group, before.first.group)
          assert.equal(row.merit, before.first.merit)
        }
      }
    }
    const visible = new Set()
    let maxAge = 0
    for (const draw of d.draws) {
      const shot = byKey.get(draw.key)
      assert(shot, 'unknown paint ' + draw.key)
      assert(!visible.has(draw.key), 'duplicate paint ' + draw.key)
      visible.add(draw.key)
      for (const prop of ['side', 'kind', 'serial', 'tick', 'outcome', 'variant', 'amount', 'slot'])
        assert.equal(draw.event[prop], shot[prop], name + '/' + prop)
      for (const prop of ['x', 'y', 'endX', 'endY', 'dir'])
        assert(Math.abs(draw.event[prop] - shot[prop]) < 0.001, name + '/' + prop)
      const age = draw.tick - shot.tick
      assert(age >= 0)
      maxAge = Math.max(maxAge, age)
    }
    worst = Math.max(worst, maxAge)
    const omitted = cfg.skip === 'long' && which === 1
    if (omitted) skipped += all.length
    else expected += all.length
    paints += visible.size
    assert.equal(visible.size, omitted ? 0 : all.length, name + ' missing on ' + which)
    const shots = all.filter((e) => e.side === which)
    for (const e of shots) {
      const t = trace[e.tick - trace[0].tick]
      assert(
        !t.effects.some((f) => f.side === which && (f.kind === 'light' || f.kind === 'heavy')),
        name + ' double cue',
      )
    }
    entries.push({
      seat: which,
      kind: transfer?.seats[which].kind ?? 'commander',
      transfer: transfer?.tick,
      painted: visible.size,
      maxAge,
      own: shots.length,
      first: shots[0]?.tick,
      last: shots.at(-1)?.tick,
      actions: [...new Set(shots.map((e) => e.variant + '/' + e.outcome))],
    })
  }
  const row = { name, size: cfg.size, after, entries }
  rows.push(row)
  console.log(JSON.stringify(row))
}
assert(rows.length > 0)
console.log(JSON.stringify({ scenes: rows.length, releases, paints, expected, skipped, worst }))
