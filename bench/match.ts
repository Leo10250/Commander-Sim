import { remotePlots } from '../src/game/map'
import { Battle } from '../src/game/battle'
import { ARMIES, Button, facing, neutral, type Army } from '../src/game/model'
import { defaultPlan } from '../src/game/content'
import { packSeats, unpack } from '../src/game/wire'

// Run the worker at 60 simulation steps / 30 snapshots per second of game
// time. Measure decoding separately. None of these timings are browser FPS.
function measure(size: Army | 1000, seconds: number) {
  const stress = size === 1000
  function start(round: number) {
    // The stress fixture is deliberately outside the set of legal lobby sizes.
    // Keep the product's packet validator strict. Only measure encoding here.
    const match = new Battle(size as Army, round, {
      plans: [defaultPlan(), defaultPlan()],
      seed: 317 + round,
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
  const total: number[] = [],
    simulation: number[] = [],
    packing: number[] = []
  const decode: number[] = []
  let bytes = 0,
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
    const before = performance.now()
    battle.input(0, cmd)
    battle.advance(true)
    const advanced = performance.now()
    const seats = battle.tick % 2 === 0 || battle.outcome !== null ? packSeats(battle) : null
    const end = performance.now()
    simulation.push(advanced - before)
    total.push(end - before)
    // Both seats are projected by the worker, only the guest crosses the wire.
    const msg = seats?.[1]
    if (msg) {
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
  }
  function p95(samples: number[]) {
    if (!samples.length) return 'n/a'
    samples.sort((a, b) => a - b)
    return samples[Math.floor(0.95 * samples.length)].toFixed(3)
  }
  return {
    soldiers: size * 2,
    'step p95 ms': p95(simulation),
    'seats p95 ms': p95(packing),
    'step + encode p95 ms': p95(total),
    'decode p95 ms': p95(decode),
    'largest packet B': peak,
    'payload kbit/s': Math.round((bytes * 8) / seconds / 1000),
    'peak effects': shots,
    'peak creatures': creatures,
  }
}
measure(100, 3)
const sizes: (Army | 1000)[] = [...ARMIES]
if (process.argv.includes('--stress')) sizes.push(1000)
for (const size of sizes) console.table([measure(size, size === 1000 ? 30 : 60)])
