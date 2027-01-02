// node --import tsx bench/mission-review.ts
// A controlled formation march, with no combat, captures or actual orders.
// Each decision is checked twice without changing the world: first with
// arrival-time ranking, then with the reviewed proximity ranking. All other
// checks, including current availability and exact identity, stay enabled.
import assert from 'node:assert/strict'
import { PLAN_TICKS, type Assignment } from '../src/game/content'
import { FERRY_SITE } from '../src/game/ferry'
import { previewMission, verifyMission } from '../src/game/mission'
import { SIDES, neutral } from '../src/game/model'
import { recordPositions } from '../src/game/reviewPositions'
import { pack, packSeats, unpack } from '../src/game/wire'
import { field } from '../tests/fixture'

const delays = [0, 2, 4, 6, 9, 12, 18]
const counters = () => ({
  plans: 0,
  liveRejected: delays.map(() => 0),
  reviewedRejected: delays.map(() => 0),
})

for (const n of [40, 100, 250] as const) {
  const { game, b, tick } = field(n)
  b.sites[FERRY_SITE].owner = 0
  b.creatures = []
  const yard = b.buildings.find((p) => p.owner === 1 && p.kind === 'yard')!
  const objectives = { capture: b.sites[2], guard: { x: 695, y: 1206 }, raid: yard, sail: yard }
  const pending: { order: Assignment; stats: ReturnType<typeof counters> }[] = []
  const measures: Record<string, ReturnType<typeof counters>> = {}
  for (let t = 0; t <= 720 + delays.at(-1)!; t++) {
    if (t < 720 && t % 180 === 0) game.input(0, { ...neutral(), dx: t % 360 ? -1 : 1, order: 'follow' })
    if (t < 720 && t % 6 === 0) {
      const f = unpack(pack(game))
      for (const [action, at] of Object.entries(objectives)) {
        const p = previewMission(f, 0, at, 1, 15, 'send', action === 'sail' ? 'ferry' : 'land')
        assert(!p.blocked && p.order.plan)
        const stats = (measures[action] ??= counters())
        stats.plans++
        pending.push({ order: p.order, stats })
      }
    }
    while (pending.length && t - pending[0].order.plan!.at > delays.at(-1)!) pending.shift()
    for (const { order, stats } of pending) {
      const i = delays.indexOf(t - order.plan!.at)
      if (i < 0) continue
      const now = { ...order, plan: { ...order.plan!, at: t } }
      if (!verifyMission(b, 0, now)) stats.liveRejected[i]++
      if (!verifyMission(b, 0, order)) stats.reviewedRejected[i]++
    }
    tick()
  }
  for (const stats of Object.values(measures)) {
    assert.equal(stats.plans, 120)
    assert(!stats.reviewedRejected.some(Boolean))
  }
  console.log(JSON.stringify({ n, delays, measures }))
}

// Isolate the size and order of magnitude of the writes. Re-quantizing
// positions here is extra work. Production shares that with packet encoding.
// Timings are separate diagnostics. Do not subtract these distributions or
// substitute a static fixture for the full simulation and transport gates.
const { game } = field(250)
const rows = new Set<Uint16Array>()
const archive: number[] = [],
  seats: number[] = []
for (let i = 0; i < 1500; i++) {
  game.tick += 2
  const start = performance.now()
  const positions = recordPositions(game)!
  for (const side of SIDES) {
    const army = game.army.troops[side]
    const base = side * army.length * 2
    for (const u of army) {
      const index = base + u.slot * 2
      const x = Math.max(0, Math.round(u.x * 4)),
        y = Math.max(0, Math.round(u.y * 4))
      positions[index] = u.hp ? x : 0
      positions[index + 1] = y
    }
  }
  const middle = performance.now()
  packSeats(game)
  const end = performance.now()
  rows.add(positions)
  if (i >= 300) {
    archive.push(middle - start)
    seats.push(end - middle)
  }
}
assert.equal(rows.size, PLAN_TICKS + 1)
function stats(values: number[]) {
  values.sort((a, b) => a - b)
  return [0.5, 0.95, 0.99, 1].map((f) => +values[Math.ceil(f * values.length) - 1].toFixed(5))
}
console.log(
  JSON.stringify({
    rows: rows.size,
    bytes: [...rows].reduce((a, b) => a + b.byteLength, 0),
    measured: seats.length,
    ms: ['p50', 'p95', 'p99', 'max'],
    archiveWithQuantization: stats(archive),
    packSeats: stats(seats),
  }),
)
