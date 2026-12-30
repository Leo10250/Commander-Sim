// Integrated late fight in the actual worker rules. Deliberately authored
// arrangements, never balance/pacing evidence. See pressure-notes.md.
// node --import tsx bench/pressure.ts [legal] [jobs] [100] [200] [300] [max] [growth] [growth-jobs] [growth-max] [--warm]
import assert from 'node:assert/strict'
import { prepareSiege, startSiege } from './pressure-setup'
import { loadPhases } from './load-phases'
import { field } from '../tests/fixture'
import type { Infantry } from '../src/game/army'
import type { Basin } from '../src/game/basin'
import { Button, MID, SIDES } from '../src/game/model'
import { tide } from '../src/game/raids'
import { MAX_BUILDINGS, MAX_PACKET } from '../src/game/validate'
import { packSeats, unpack } from '../src/game/wire'

const size = 250,
  seed = 127
const seconds = Number(process.env.PRESSURE_SECONDS ?? 12)
assert(Number.isInteger(seconds) && seconds >= 2 && seconds <= 16)

// These runs vary only opening creature load. They are synthetic, including
// 300 which exceeds the natural tide. Use real AI memory and serials.
function adjustTide(b: Basin, n: number) {
  for (const s of SIDES) {
    const onBank = b.creatures.filter((m) => (m.x < MID.x ? 0 : 1) === s)
    const delta = n / 2 - onBank.length
    for (let i = 0; i < delta; i++) {
      const center = b.event!.points[s + 2 * (i % 2)]
      const point = {
        x: center.x + ((Math.floor(i / 2) % 9) - 4) * 22,
        y: center.y + (i % 2 ? 1 : -1) * (40 + Math.floor(i / 18) * 22),
      }
      b.wild['create']('zombie', point, s, -1, i % 2)
    }
    if (delta < 0) {
      const zombies = onBank.filter((m) => m.kind === 'zombie')
      for (let i = 0; i < -delta; i++) {
        const m = zombies[Math.floor((i * zombies.length) / -delta)]
        b.wild.damage(m, m.hp, s)
      }
    }
  }
}

function quantiles(rows: number[]) {
  rows.sort((a, b) => a - b)
  return [0.5, 0.95, 0.99, 1].map(
    (p) => +rows[Math.min(rows.length - 1, Math.floor(rows.length * p))].toFixed(3),
  )
}

// Inserting an optional field earlier for V8 should leave a replay identical.
// Inactive fields, including recovering, stay absent if undefined.
function soldierState(u: Infantry) {
  const fields = Object.keys(u).sort() as (keyof Infantry)[]
  const row: Partial<Record<keyof Infantry, unknown>> = {}
  for (const key of fields) if (u[key] !== undefined) row[key] = u[key]
  return row
}

function measure(mode: string, pass: 'first' | 'warm') {
  const growth = mode.startsWith('growth')
  const load = growth ? mode.split('-')[1] || 'legal' : mode
  const allJobs = load === 'jobs' || load === 'max'
  const { b, game, input } = field(growth ? 40 : size, {}, undefined, seed, growth || undefined)
  const waves = prepareSiege(game, allJobs)
  const synthetic = load !== 'legal' && load !== 'jobs'
  const openingTide = synthetic ? (load === 'max' ? 300 : Number(load)) : 2 * tide(size) + 4
  if (synthetic) adjustTide(b, openingTide)
  startSiege(b)
  // Explicit schema pressure only. Retired slots add no new combat targets.
  const installed = b.buildings.length
  if (load === 'max') {
    const history = b.buildings.filter((p) => p.kind === 'barracks')
    while (b.buildings.length < MAX_BUILDINGS) {
      const i = b.buildings.length
      b.buildings.push({
        ...history[i % history.length],
        serial: 10000 + i,
        hp: 0,
        vacant: true,
        worker: -1,
        upgrade: null,
        work: undefined,
        beds: undefined,
      })
    }
  }
  const count = () => SIDES.map((s) => game.army.count(game.heroes[s]))
  const squads = () => b.teams.reduce((n, t) => n + t.squads.filter(Boolean).length, 0)
  const jobs = () => b.buildings.filter((p) => p.worker >= 0).length
  const opening = {
    count: count(),
    muster: growth ? b.teams.map((t) => ({ ...t.muster! })) : undefined,
    installed,
    waves,
    reserves: [...game.army.reserves],
    produced: b.teams.map((t) => t.supply.produced),
    majors: SIDES.map((s) => b.units(s)[b.teams[s].major].kind),
    sites: b.sites.length,
    buildings: b.buildings.length,
    segments: b.buildings.filter((p) => p.span !== undefined).length,
    jobs: jobs(),
    squads: squads(),
    creatures: b.creatures.length,
  }
  assert.equal(opening.squads, 6)
  assert(opening.jobs > 0)
  if (allJobs) assert.equal(opening.jobs, installed)
  assert.equal(opening.creatures, openingTide)
  const sim: number[] = [],
    total: number[] = [],
    even: number[] = [],
    pair: number[] = [],
    decode: number[] = [],
    creatures: number[] = []
  const peak = { guest: 0, host: 0, bites: 0, hazards: 0, shells: 0, fx: 0 }
  const tracing = !!process.env.BENCH_TRACE
  let guest = 0,
    actions = 0,
    over = 0,
    trace = 0
  const phases = process.env.BENCH_PHASES ? loadPhases(b) : undefined
  for (let i = 0; i < seconds * 60; i++) {
    phases?.begin()
    const start = performance.now()
    if (i % 2 === 0)
      for (const s of SIDES) {
        const press = i % 180 === 10 ? Button.bash : i % 180 === 90 ? Button.rush : 0
        input({ auto: true, press }, s)
      }
    game.advance(false)
    const after = performance.now()
    const packets = game.tick % 2 === 0 ? packSeats(game) : undefined
    const end = performance.now()
    phases?.finish()
    sim.push(after - start)
    total.push(end - start)
    if (end - start > 1000 / 60) over++
    if (!packets) continue
    even.push(end - start)
    pair.push(end - after)
    const beginRead = performance.now()
    const frame = unpack(packets[1])
    decode.push(performance.now() - beginRead)
    assert.equal(frame.tick, game.tick)
    assert.equal(unpack(packets[0]).tick, game.tick)
    peak.guest = Math.max(peak.guest, packets[1].byteLength)
    peak.host = Math.max(peak.host, packets[0].byteLength)
    guest += packets[1].byteLength
    peak.bites = Math.max(peak.bites, b.bites.length)
    peak.hazards = Math.max(peak.hazards, b.zones.length)
    peak.shells = Math.max(peak.shells, b.zones.filter((z) => z.kind === 'shell').length)
    peak.fx = Math.max(peak.fx, frame.fx.length)
    creatures.push(b.creatures.length)
    for (const s of SIDES) for (const u of b.units(s)) if (u.actionAt === game.tick) actions++
    if (tracing) {
      // Keep the gameplay trace independent of the packet layout and float
      // quantization. This slow path is for parity runs only.
      const state = JSON.stringify({
        tick: game.tick,
        heroes: game.heroes.map((h) => ({ ...h, life: undefined })),
        camps: game.camps,
        army: game.army.troops.map((side) => side.map(soldierState)),
        reserves: game.army.reserves,
        basin: b.snapshot(),
        outcome: game.outcome,
      })
      for (let j = 0; j < state.length; j++) trace = (Math.imul(trace, 31) + state.charCodeAt(j)) | 0
    }
  }
  assert(peak.guest < MAX_PACKET && peak.host < MAX_PACKET)
  assert(peak.hazards > 0 && peak.shells > 0 && peak.fx > 0 && actions > 0)
  if (!synthetic) assert(peak.bites > 0)
  assert.equal(total.length, seconds * 60)
  assert.equal(even.length, seconds * 30)
  // Optional diagnostic after the run, prior to percentile sorting.
  const slowest = process.env.BENCH_TAIL
    ? total
        .map((elapsed, i) => ({
          i,
          at: game.tick - total.length + 1 + i,
          advance: +sim[i].toFixed(3),
          both: +elapsed.toFixed(3),
        }))
        .sort((a, b) => b.both - a.both)
        .slice(0, 16)
    : undefined
  console.log(
    JSON.stringify({
      mode,
      phases: phases?.result(),
      slowest,
      pass,
      synthetic,
      seed,
      seconds,
      opening,
      peak,
      actions,
      ending: { count: count(), jobs: jobs(), squads: squads(), creatures: b.creatures.length },
      creatures: quantiles(creatures),
      sim: quantiles(sim),
      total: quantiles(total),
      even: quantiles(even),
      pair: quantiles(pair),
      decode: quantiles(decode),
      guestMbit: +((guest * 8) / 1e6 / seconds).toFixed(3),
      overruns: over,
      ...(tracing ? { trace } : {}),
    }),
  )
  return tracing ? trace : undefined
}

const warm = process.argv.includes('--warm')
const cases = process.argv.slice(2).filter((arg) => arg !== '--warm')
const modes = ['legal', 'jobs', '100', '200', '300', 'max', 'growth', 'growth-jobs', 'growth-max']
for (const mode of cases.length ? cases : modes) {
  assert(modes.includes(mode))
  const first = measure(mode, 'first')
  if (warm) assert.equal(measure(mode, 'warm'), first, 'gameplay changed on warm repeat')
}
