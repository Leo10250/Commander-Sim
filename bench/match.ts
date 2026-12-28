import { loadPhases } from './load-phases'
import { remotePlots } from '../src/game/map'
import { Battle } from '../src/game/battle'
import { ARMIES, Button, facing, neutral, type Army } from '../src/game/model'
import { defaultPlan } from '../src/game/content'
import { packSeats, unpack } from '../src/game/wire'

// Run the worker at 60 simulation steps / 30 snapshots per second of game
// time. Measure decoding separately. None of these timings are browser FPS.
type Fixture = Army | 400 | 1000
function measure(size: Fixture, seconds: number, growth?: true) {
  const stress = size > 250
  function start(round: number) {
    // The stress fixture is deliberately outside the set of legal lobby sizes.
    // Keep the product's packet validator strict. Only measure encoding here.
    const match = new Battle(size as Army, round, {
      plans: [defaultPlan(), defaultPlan()],
      seed: 317 + round,
      growth,
      drill: 'blood',
    })
    if (match.basin) {
      for (const side of [0, 1] as const) {
        const team = match.basin.teams[side]
        team.points = 170
        for (const u of match.army.troops[side]) if (u.hp && u.slot % 5 === 0) match.basin.train(u, 'archer')
        match.input(side, { ...neutral(), order: 'charge' })
      }
    }
    return match
  }
  let battle = start(1)
  const phases = process.env.BENCH_PHASES && battle.basin ? loadPhases(battle.basin) : undefined
  const total: number[] = [],
    simulation: number[] = [],
    packing: number[] = []
  const decode: number[] = []
  const heap = [process.memoryUsage().heapUsed]
  let bytes = 0,
    hostBytes = 0,
    peak = 0,
    shots = 0,
    creatures = 0
  for (let step = 0; step < seconds * 60; step++) {
    if (battle.outcome !== null) battle = start(battle.round + 1)
    const [me, other] = battle.heroes
    const cmd = neutral()
    cmd.aim = facing(me, other)
    cmd.auto = true
    cmd.dx = Math.cos(cmd.aim)
    cmd.dy = Math.sin(cmd.aim) + Math.sin(step / 45) * 0.3
    if (step % 311 === 220) cmd.press = Button.rush
    if (step % 178 === 82) cmd.press = Button.bash
    if (step % 1230 === 120) cmd.press = Button.horn
    if (step % 204 === 59) cmd.press = Button.dash
    if (step % 900 === 0) cmd.order = 'charge'
    if (step % 900 === 730) cmd.order = 'follow'
    if (step % 900 === 850) cmd.dispatch = { x: 1660, y: 1540 }
    if (battle.basin && step % 60 === 0) {
      const p = remotePlots(battle.basin, 0, me).find((p) =>
        ['foundry', 'factory', 'enchant'].includes(p.action),
      )
      if (p && !battle.basin.teams[0].commitAt) cmd.project = { action: p.action, target: p.target }
    }
    phases?.begin()
    const before = performance.now()
    battle.input(0, cmd)
    battle.advance(true)
    const advanced = performance.now()
    phases?.finish()
    const seats = battle.tick % 2 === 0 || battle.outcome !== null ? packSeats(battle) : null
    const end = performance.now()
    simulation.push(advanced - before)
    total.push(end - before)
    // Both seats are projected by the worker, only the guest crosses the wire.
    const msg = seats?.[1]
    if (msg) {
      hostBytes += seats[0].byteLength
      packing.push(end - advanced)
      bytes += msg.byteLength
      peak = Math.max(peak, msg.byteLength)
      if (battle.basin) {
        shots = Math.max(shots, battle.basin.zones.length)
        creatures = Math.max(creatures, battle.basin.creatures.length)
      }
      if (!stress) {
        const begin = performance.now()
        unpack(msg)
        decode.push(performance.now() - begin)
      }
    }
    if (step % 60 === 59) heap.push(process.memoryUsage().heapUsed)
  }
  function distribution(samples: number[]) {
    if (!samples.length) return null
    samples.sort((a, b) => a - b)
    return [0.5, 0.95, 0.99, 1].map(
      (p) => +samples[Math.min(samples.length - 1, Math.floor(p * samples.length))].toFixed(3),
    )
  }
  return {
    size: growth ? 'growth' : size,
    stress,
    seconds,
    ticks: total.length,
    phases: phases?.result(),
    frames: packing.length,
    step: distribution(simulation),
    pair: distribution(packing),
    total: distribution(total),
    decode: distribution(decode),
    overruns: total.filter((t) => t > 1000 / 60).length,
    peakBytes: peak,
    guestKbps: Math.round((bytes * 8) / seconds / 1000),
    pairBufferMiB: +((hostBytes + bytes) / 2 ** 20).toFixed(2),
    sampledHeapMiB: distribution(heap.map((n) => n / 2 ** 20)),
    shots,
    creatures,
  }
}
measure(100, 3)
const sizes: Fixture[] = [...ARMIES]
if (process.argv.includes('--stress')) sizes.push(400, 1000)
console.log(
  'Distribution = p50/p95/p99/max. Timings in ms. Pair buffers include host. Heap samples include harness.',
)
for (const size of sizes) {
  if (process.env.BENCH_SIZE && size !== Number(process.env.BENCH_SIZE)) continue
  console.log(JSON.stringify(measure(size, size > 250 ? 30 : 60)))
}
if (!process.env.BENCH_SIZE || process.env.BENCH_SIZE === 'growth')
  console.log(JSON.stringify(measure(40, 60, true)))
