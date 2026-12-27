import { Battle } from '../src/game/battle'
import { ARMIES, Button, facing, neutral, type Army } from '../src/game/model'
import { pack, unpack } from '../src/game/wire'

// Measure the shipped worker's logic and wire format. This is a synthetic
// playthrough, so report client decoding separately and make no FPS claims.
function measure(size: Army, seconds: number) {
  let battle = new Battle(size)
  const total: number[] = []
  const decode: number[] = []
  let bytes = 0, peak = 0
  for (let step = 0; step < seconds * 60; step++) {
    if (battle.outcome !== null) battle = new Battle(size,battle.round + 1)
    const [me,other] = battle.heroes
    const cmd = neutral()
    cmd.aim = facing(me,other)
    cmd.auto = true
    cmd.dx = Math.cos(cmd.aim)
    cmd.dy = Math.sin(cmd.aim) + Math.sin(step/45) * 0.3
    if (step % 311 === 220) cmd.press = Button.rush
    if (step % 178 === 82) cmd.press = Button.bash
    if (step % 1230 === 120) cmd.press = Button.horn
    if (step % 204 === 59) cmd.press = Button.dash
    const start = performance.now()
    battle.input(0,cmd)
    battle.advance(true)
    const msg = battle.tick % 2 === 0 || battle.outcome !== null ? pack(battle) : null
    total.push(performance.now() - start)
    if (msg) {
      bytes += msg.byteLength
      peak = Math.max(peak,msg.byteLength)
      const begin = performance.now()
      unpack(msg)
      decode.push(performance.now()-begin)
    }
  }
  function p95(samples: number[]) {
    samples.sort((a,b) => a-b)
    return samples[Math.floor(0.95 * samples.length)].toFixed(3)
  }
  return { soldiers:size * 2, 'step + encode p95 ms': p95(total), 'decode p95 ms':p95(decode),
    'largest packet B':peak, 'payload kbit/s': Math.round(bytes * 8 / seconds / 1000) }
}

measure(250,8)
console.table(ARMIES.map(n=>measure(n,60)))
