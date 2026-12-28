// Integrated late fight in the actual worker rules. Deliberately authored
// arrangements, never balance/pacing evidence. See pressure-notes.md.
// node --import tsx bench/pressure.ts [legal] [jobs] [100] [200] [300] [max] [growth] [growth-jobs] [growth-max] [--warm]
import assert from 'node:assert/strict'
import { loadPhases } from './load-phases'
import { field } from '../tests/fixture'
import type { Infantry } from '../src/game/army'
import type { Basin } from '../src/game/basin'
import { ECONOMY, MILESTONES, extraSlots, type Building } from '../src/game/content'
import { choices, opposite, plotLimit, structuresAt, worksOrder } from '../src/game/map'
import {
  Button,
  MID,
  SIDES,
  WAVE_PERIOD,
  foe,
  neutral,
  reserveSize,
  sign,
  type Side,
} from '../src/game/model'
import { layout } from '../src/game/rampart'
import { tide } from '../src/game/raids'
import { MAX_BUILDINGS, MAX_PACKET } from '../src/game/validate'
import { packSeats, unpack } from '../src/game/wire'

const size = 250,
  seed = 127
const seconds = Number(process.env.PRESSURE_SECONDS ?? 12)
assert(Number.isInteger(seconds) && seconds >= 2 && seconds <= 16)

function install(b: Basin, s: Side, site: number, kind: Building) {
  const plot = choices(b, s, false).find((p) => p.target === site && p.action === kind && !p.blocked)
  assert(plot, 'illegal plot ' + [s, site, kind].join('/'))
  return b.land.add(s, site, kind, plot, true)
}

// Fill the dedicated 250+50 pool through actual production. Run only the
// two recruitment clocks between the construction phase and the siege.
// Stage living troops in ranks away from the exits so pads clear between
// batches. No manipulation of health, reserve balance or admission timers.
function grow(b: Basin) {
  const g = b.game
  const goal = size + extraSlots(size)
  const park = (s: Side) => {
    for (const u of b.units(s))
      if (u.hp) {
        u.x = opposite(560 + (u.slot % 15) * 22, s)
        u.y = 660 + Math.floor(u.slot / 15) * 22
      }
  }
  for (const s of SIDES) park(s)
  while (g.tick < 37500 - 60 * 12) {
    g.tick++
    for (const s of SIDES) {
      if (!(g.tick % 2)) b.supply.tick(s)
      if (b.muster!.settle(s)) park(s)
    }
  }
  for (const s of SIDES) {
    const m = b.teams[s].muster!
    assert.deepEqual([m.entered, m.paid, m.losses], [size, extraSlots(size), 0])
    assert.equal(
      new Set(
        b
          .units(s)
          .filter((u) => u.hp)
          .map((u) => u.serial),
      ).size,
      goal,
    )
    b.teams[s].ground = b.onGround(s)
  }
  g.army.refreshRoster(b)
  for (const p of packSeats(g)) assert.deepEqual(unpack(p).count, [goal, goal])
}

function prepare(allJobs: boolean, growth: boolean) {
  const f = field(growth ? 40 : size, {}, undefined, seed, growth || undefined),
    { b, game, tick } = f
  // Remove the original guards and use the real capture handler to create
  // the outpost garrisons, local rewards and ownership timestamps.
  for (const m of b.creatures) b.wild.damage(m, m.hp, m.x < MID.x ? 0 : 1)
  tick(2)
  for (const i of b.sites.keys()) b.land['occupy'](i, i % 2 ? 1 : 0)
  for (const s of SIDES) {
    const t = b.teams[s]
    t.era = 3
    t.points = MILESTONES[3]
    install(b, s, -1, 'training')
    install(b, s, -1, 'barracks')
    install(b, s, s, 'range')
    install(b, s, 4 + s, 'barracks')
    install(b, s, -1, s ? 'sanctuary' : 'foundry')
    t.primary = s ? 'arcane' : 'industry'
    t.phase = 1
    install(b, s, -1, s ? 'mageTower' : 'factory')
    t.path = s ? 'magic' : 'modern'
    t.phase = 2
    install(b, s, -1, s ? 'ferocity' : 'enchant')
    t.secondary = s ? 'savage' : 'arcane'
    t.phase = 3
  }
  // Run the real build and wave clocks. No HP, slot, rest, supply or wave
  // edits. Move chosen builders within reach during this setup only.
  // Acquired bastions need a continuous 12 s clear interval before Fort.
  tick(60 * 12)
  const waves: number[][] = []
  for (const kind of ['fort', 'castle'] as const) {
    for (const [id, p] of b.buildings.entries()) {
      if (p.kind !== (kind === 'fort' ? 'bastion' : 'fort')) continue
      b.land.request(p.owner, worksOrder(b, p.site, kind, id))
      assert(p.worker >= 0)
      const worker = b.units(p.owner)[p.worker]
      worker.x = p.x
      worker.y = p.y + 56
    }
    tick(WAVE_PERIOD * 60)
    waves.push(b.teams.map((t) => t.supply.sent))
  }
  if (growth) grow(b)
  for (const s of SIDES) {
    const t = b.teams[s]
    assert.equal(game.army.count(game.heroes[s]), size + extraSlots(size))
    assert.equal(t.cap, size + extraSlots(size))
    assert.equal(game.army.reserves[s], reserveSize(game.size) - extraSlots(size) + t.supply.produced)
    assert(t.major >= 0)
    assert.equal(b.buildings.filter((p) => p.owner === s && p.kind === 'castle').length, 2)
    for (const site of [-1, s, 4 + s, ...(s ? [] : [2])]) {
      if (site === 2) install(b, s, site, 'tower')
      install(b, s, site, 'gate')
      assert.equal(structuresAt(b, s, site).length, plotLimit(site, t.era))
    }
  }
  assert.equal(b.sites.filter((v) => v.owner !== -1).length, 10)
  assert(b.buildings.length <= MAX_BUILDINGS)
  assert.equal(b.buildings.filter((p) => p.span === 0).length, 7)
  assert.equal(b.buildings.filter((p) => !p.span && ECONOMY.some((k) => k === p.kind)).length, 16)
  // Start the repair clocks before the measured siege. Active pressure
  // now releases the crew, so apply it only AFTER staging all 123 jobs.
  for (const s of SIDES) if (b.teams[s].maintenance?.auto) b.land.request(s, worksOrder(b, -1, 'repairOff'))
  const jobs = b.buildings.filter(
    (p) => allJobs || ['yard', 'castle', 'training', 'barracks'].includes(p.kind),
  )
  game.tick = 37500 - 60 * 12
  b.wild.schedule('blood', 12 + 1 / 30)
  for (const p of jobs) b.land.hit(p, 170, foe(p.owner))
  tick(60 * 12)
  for (const p of jobs) {
    b.land.request(p.owner, worksOrder(b, p.site, 'mend', b.buildings.indexOf(p)))
    assert(p.worker >= 0, JSON.stringify([p.kind, p.site, p.span, p.clear, b.teams[p.owner].note]))
  }
  // Start a late-stage Moon with normal callers, lanes and target state.
  assert.equal(game.tick, 37500)
  // Publish the attack immediately before the first maintenance update.
  // A full tick now correctly suspends any endangered job.
  b.wild.advance()
  assert.equal(b.event?.name, 'blood')
  assert(b.event.active && b.event.stage === 3)
  return { ...f, waves }
}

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

function stage(b: Basin, s: Side) {
  const game = b.game,
    h = game.heroes[s],
    enemy = foe(s)
  const gate = layout(4 + enemy, enemy)!.edges[0]
  const producer = b.buildings.find((p) => p.owner === enemy && p.site === -1 && p.kind === 'yard')!
  const destinations = [gate, producer, b.sites[2]]
  for (const [i, p] of destinations.entries()) {
    b.command(h, { ...neutral(), dispatch: { x: p.x, y: p.y, op: 'create', slot: i + 1, share: 15 } }, 0)
  }
  const d = sign(s)
  h.x = MID.x - d * 38
  h.y = MID.y
  const counts = [0, 0, 0, 0]
  for (const u of b.units(s)) {
    if (!u.hp) continue
    const i = counts[u.group]++
    if (u.group === 1) {
      u.x = gate.x - d * (26 + (i % 4) * 19)
      u.y = gate.y + (Math.floor(i / 4) - 5) * 22
    } else if (u.group === 2) {
      u.x = opposite(625 + (i % 5) * 24, enemy)
      u.y = producer.y + (Math.floor(i / 5) - 4) * 22
    } else if (u.group === 3) {
      u.x = MID.x - d * (235 + (i % 5) * 21)
      u.y = b.sites[2].y + (Math.floor(i / 5) - 3) * 20
    } else if (i < 48) {
      const anchor = b.event!.points[s + (i < 24 ? 0 : 2)]
      u.x = anchor.x + ((i % 8) - 4) * 24
      u.y = anchor.y + (i < 24 ? 1 : -1) * (45 + Math.floor((i % 24) / 8) * 22)
    } else {
      u.x = MID.x - d * (16 + ((i - 48) % 12) * 22)
      u.y = MID.y + (Math.floor((i - 48) / 12) - 5) * 22
    }
    b.constrain(u, s)
  }
  game.army.command(h, 'charge', game.tick)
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
  const { b, game, input, waves } = prepare(allJobs, growth)
  const synthetic = load !== 'legal' && load !== 'jobs'
  const openingTide = synthetic ? (load === 'max' ? 300 : Number(load)) : 2 * tide(size) + 4
  if (synthetic) adjustTide(b, openingTide)
  b.wild.advance()
  for (const s of SIDES) stage(b, s)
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
