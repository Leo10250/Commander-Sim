// npx tsx bench/expedition.ts 250 300   (set CLASH=1 for a crowded fight)
// 60 Hz simulation, 30 Hz host and 15 Hz guest. Acknowledge every update
// three frames later, as on a 200 ms round trip. Timing excludes setup and
// the first two seconds. Each reconstructed snapshot is checked byte-for-byte.
import assert from 'node:assert/strict'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { WorldReader, WorldWriter, compressWorld } from '../src/game/expeditionFrames'
import { neutral } from '../src/game/model'
import { pack, unpackExpedition } from '../src/game/wire'
import { expeditionRanks } from './expeditionRanks'

const now = () => performance.now()
const cpu = () => {
  const {user,system} = process.threadCpuUsage?.() ?? process.cpuUsage()
  return (user+system)/1000
}
const avg = (rows: number[]) => rows.reduce((sum, n) => sum + n, 0) / rows.length
const round = (n: number) => Math.round(n * 100) / 100
const timing = (rows: number[]) => {
  const sorted = rows.toSorted((a,b)=>a-b)
  return {mean: round(avg(rows)), p95: round(sorted[Math.floor(sorted.length * .95)]), max: round(sorted.at(-1)!)}
}
const bytes = (parts: ArrayBuffer[]) => parts.reduce((n,p)=>n+p.byteLength,0)

async function run(count: number, clash: boolean) {
  const game = new Battle(40, 1, {
    seed: 351, growth: true, adventure: true, opening: true, expedition: true,
    plans: [defaultPlan(), defaultPlan()],
  }, true)
  expeditionRanks(game, count, clash)
  const writer = new WorldWriter(), reader = new WorldReader()
  const receipts: number[] = [], sim: number[] = [], worker: number[] = [], encoding: number[] = []
  const decoding: number[] = [], sent: number[] = [], full: number[] = [], raw: number[] = []
  const workerCpu: number[] = []
  let moving = 0
  for (let i = 0; i < 120; i++) {
    const warm = i < 30
    const cmd = {...neutral(), dx: Math.floor(i/15)%2 ? -1 : 1}
    game.input(0, cmd)
    game.withPartner(()=>game.input(0, cmd))
    let data: ArrayBuffer | undefined
    for (let t=0; t<4; t++) {
      const before = now(), active = cpu()
      game.advance(true)
      if (!warm) sim.push(now()-before)
      if (t%2===1) {
        const local = game.summary()
        pack(game, 0, local)
        if (t===3) data = game.withPartner(()=>pack(game, 0, {
          ...local, heroes: game.heroes, partner: game.partner, ack: game.seats[0].ack, basin: game.basin!.snapshot(),
        }))
      }
      if (!warm) { worker.push(now()-before); workerCpu.push(cpu()-active) }
    }
    if (receipts.length>=3) writer.seen(receipts.shift()!)
    let parts: ArrayBuffer[] = []
    const start = now()
    await writer.send(data!, batch=>{parts=batch; return true})
    const split = now()
    let restored
    for (const p of parts) restored = await reader.read(p)
    assert(restored)
    const frame = unpackExpedition(restored)
    const end = now()
    assert.deepEqual(restored, data)
    assert.equal(frame.tick, game.tick)
    receipts.push(reader.idFor(restored)!)
    if (!warm) {
      raw.push(data!.byteLength)
      sent.push(bytes(parts))
      full.push(bytes(await compressWorld(data!)))
      encoding.push(split-start)
      decoding.push(end-split)
      moving += frame.armies.flat().filter(u=>u.hp && u.moving).length
    }
  }
  console.log(JSON.stringify({count, clash, remaining: game.summary().count, moving:Math.round(moving/sent.length),
    simMs:timing(sim), workerMs:timing(worker), workerCpuMs:timing(workerCpu), encodeMs:timing(encoding), decodeMs:timing(decoding),
    rawBytes:Math.round(avg(raw)), fullBytes:Math.round(avg(full)), deltaBytes:Math.round(avg(sent)),
    kbps: Math.round(avg(sent)*15*8/1000)}))
}

const counts = process.argv.slice(2).map(Number)
for (const count of counts.length ? counts : [250,300]) await run(count, process.env.CLASH === '1')
