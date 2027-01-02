import assert from 'node:assert/strict'
import test from 'node:test'
import { atlas, configureWorld, stream } from '../src/game/atlas'
import { Battle } from '../src/game/battle'
import { ARMY_DURATION, defaultPlan, kindIndex } from '../src/game/content'
import { compressWorld, MAX_WORLD_FRAME, WorldReader, WorldWriter } from '../src/game/expeditionFrames'
import { BORDERLANDS_FIELD, CLASSIC_FIELD, FIELD } from '../src/game/model'
import { restoreWorld, worldDelta } from '../src/game/worldDelta'
import { MAX_PACKET } from '../src/game/validate'
import { deployTrial } from '../src/game/warTrial'
import { pack, unpack, unpackExpedition } from '../src/game/wire'

test('the first guest frame validates its own map size before switching terrain in either direction',()=>{
  function world(borderlands?:true){
    const game = new Battle(40,1,{
      seed:351,growth:true,adventure:true,opening:true,expedition:true,borderlands,
      plans:[defaultPlan(),defaultPlan()],
    },true)
    // Keep the rival inside this battlefield but beyond a smaller guest
    // map regardless of where future world generators put the camps.
    game.heroes[1].y=FIELD.height-40
    const summary = game.withPartner(()=>game.summary())
    const outside = { ...summary.partner!, x:FIELD.width+1 }
    return {
      first:pack(game,0,summary),
      invalid:pack(game,0,{...summary,partner:outside}),
    }
  }
  const small=world(), large=world(true)
  configureWorld(77,false,false)
  assert.throws(()=>unpackExpedition(large.invalid),/Bad world frame/)
  assert.equal(atlas.seed,77)
  assert.deepEqual(FIELD,CLASSIC_FIELD)
  const guest=unpackExpedition(large.first)
  assert.equal(guest.heroes[1].y,BORDERLANDS_FIELD.height-40)
  assert.deepEqual(FIELD,BORDERLANDS_FIELD)
  assert.throws(()=>unpackExpedition(small.invalid),/Bad world frame/)
  assert.deepEqual(FIELD,BORDERLANDS_FIELD)
  assert.equal(unpackExpedition(small.first).basin!.borderlands,undefined)
  assert.deepEqual(FIELD,CLASSIC_FIELD)
})

test('a cleared bell appears only for nearby captains and a stale choice cannot claim a second town',()=>{
  const game=new Battle(40,1,{
    seed:351,growth:true,adventure:true,opening:true,expedition:true,
    plans:[defaultPlan(),defaultPlan()],
  },true)
  const b=game.basin!, u=b.journey!.unliving
  const bells=[1,2].map(i=>{
    const bell=u.parish.bell(b.frontier!.towns[i],i)
    bell.state='black'
    return bell
  })
  const choice=()=>unpackExpedition(pack(game)).basin!.journey!.afterlife!.choice
  const move=(seat:0|1,i:number)=>{
    const {x,y}=bells[i]
    Object.assign(game.captain(seat),{x,y})
  }
  move(1,0)
  assert.equal(choice(),undefined)
  assert.equal(game.withPartner(choice),bells[0].id)
  move(0,0)
  move(1,1)
  assert.equal(choice(),bells[0].id)
  assert.equal(game.withPartner(choice),bells[1].id)
  assert.equal(game.asCaptain(0,()=>u.rite(false,bells[0].id,undefined,true)),false)
  assert.ok(game.asCaptain(0,()=>u.rite(false,bells[0].id,undefined,true,true)))
  assert.equal(game.asCaptain(1,()=>u.rite(true,bells[0].id)),false)
  assert.equal(bells[1].state,'black')
  assert.ok(game.asCaptain(1,()=>u.rite(true,bells[1].id)))
  assert.deepEqual(bells.map(t=>t.state),['bound','free'])
  assert.equal(game.withPartner(choice),undefined)
})

test('personal progression and orders survive back-to-back snapshots of one kingdom',()=>{
  const game=new Battle(40,1,{
    seed:351,growth:true,adventure:true,opening:true,expedition:true,
    plans:[defaultPlan(),defaultPlan()],
  },true)
  const b=game.basin!, j=b.journey!
  const h=game.captain(0),g=game.captain(1)
  b.earn(h,3,'beast')
  b.earn(g,35,'beast')
  // The main campaign awards mastery for personal deeds, not horn charge.
  b.deeds!.achieve('hunt',41)
  game.withPartner(()=>{
    b.deeds!.achieve('hunt',41)
    b.deeds!.achieve('hunt',42)
  })
  game.asCaptain(1,()=>{
    assert.ok(j.join(h,'knight'))
    game.commandArmy(g,'hold')
  })
  const snapshot=()=>unpackExpedition(pack(game))
  const host=snapshot()
  const guest=game.withPartner(snapshot)
  const a=host.basin!.teams[0],c=guest.basin!.teams[0]
  assert.deepEqual([a.renown,a.mastery,a.horn],[1,0,21])
  assert.deepEqual([c.renown,c.mastery,c.horn],[2,1,100])
  assert.equal(host.heroes[0].order,'follow')
  assert.equal(guest.heroes[0].order,'hold')
  assert.deepEqual(host.basin!.journey!.company,[])
  assert.deepEqual(guest.basin!.journey!.company,[0])
  assert.deepEqual(host.basin!.journey!.partnerCompany,[0])
  assert.deepEqual(guest.basin!.journey!.partnerCompany,host.basin!.journey!.company)
  assert.ok(!host.basin!.journey!.reports!.some(e=>e.kind==='promotion'))
  assert.ok(guest.basin!.journey!.reports!.some(e=>e.kind==='promotion'))
  assert.ok(game.asCaptain(1,()=>b.horn(g)))
  assert.equal(b.teams[0].horn,21)
  assert.equal(game.withPartner(()=>b.teams[0].horn),0)
})

test('an expedition preserves the guest receipt, both captains and the founded nation past the PvP deadline', async () => {
  const game = new Battle(40, 1, {
    growth: true, adventure: true, opening: true, expedition: true,
    seed: 351, plans: [defaultPlan(), defaultPlan()],
  }, true)
  deployTrial(game, 'council')
  assert(game.basin!.journey!.found(kindIndex.healer))
  game.tick = ARMY_DURATION * 60 + 1
  game.partnerSeat!.ack.sample = 42
  const projected = game.withPartner(() => game.summary())
  const data = pack(game, 0, projected)
  assert.throws(() => unpack(data))
  const reader = new WorldReader()
  let received
  for (const chunk of await compressWorld(data)) received = await reader.read(chunk)
  assert(received)
  const frame = unpackExpedition(received)
  assert.equal(frame.ack.sample, 42)
  assert.equal(frame.tick, game.tick)
  assert.equal(frame.basin?.journey?.founded, true)
  assert.equal(frame.partner?.x, Math.round(game.heroes[0].x * 1000) / 1000)
  assert.equal(frame.heroes[0].x, Math.round(game.partner!.x * 1000) / 1000)
  assert.throws(() => unpackExpedition(pack(game, 0, { ...projected, partner: undefined })))
  const [captain, rival] = projected.heroes
  assert.throws(() => unpackExpedition(pack(game, 0, {
    ...projected, heroes: [{ ...captain, growth: undefined }, rival],
  })), /Bad world frame/)
  assert.throws(() => unpackExpedition(pack(game, 0, {
    ...projected, partner: { ...projected.partner!, growth: undefined },
  })), /Bad world frame/)
})

test('large worlds recover from an incomplete transfer and reject incorrect decompression lengths', async () => {
  const roll = stream(351)
  const data = new Uint8Array(110 * 1024)
  for (let i = 0; i < data.length; i++) data[i] = Math.floor(roll() * 256)
  const chunks = await compressWorld(data.buffer)
  assert(chunks.length > 1)
  assert(chunks.every(chunk => chunk.byteLength < MAX_PACKET))
  const reader = new WorldReader()
  assert.equal(await reader.read(chunks[1]), undefined)
  assert.equal(await reader.read(chunks[0]), undefined)
  let received
  for (const chunk of chunks) received = await reader.read(chunk)
  assert.deepEqual(received, data.buffer)

  const [small] = await compressWorld(new ArrayBuffer(4096))
  for (const invalid of [1, MAX_WORLD_FRAME + 1]) {
    new DataView(small).setUint32(0, invalid)
    assert.equal(await reader.read(small), undefined)
  }
  await assert.rejects(compressWorld(new ArrayBuffer(MAX_WORLD_FRAME + 1)))
})

async function encode(writer: WorldWriter, data: ArrayBuffer, admitted = true) {
  let result: ArrayBuffer[] = []
  await writer.send(data, parts => {
    result = parts
    return admitted
  })
  return result
}

async function receive(reader: WorldReader, parts: ArrayBuffer[]) {
  let result
  for (const part of parts) result = await reader.read(part)
  return result
}

test('a busy kingdom sends smaller guest updates without losing a soldier, receipt or effect', async () => {
  const game = new Battle(40, 1, {
    seed: 351, growth: true, adventure: true, opening: true, expedition: true,
    plans: [defaultPlan(), defaultPlan()],
  }, true)
  deployTrial(game, 'banners')
  const writer = new WorldWriter(), reader = new WorldReader()
  const bytes = (parts: ArrayBuffer[]) => parts.reduce((sum, p) => sum + p.byteLength, 0)
  let full = 0, sent = 0
  const receipts: number[] = []
  for (let i = 0; i < 16; i++) {
    for (let step = 0; step < 4; step++) game.advance()
    game.partnerSeat!.ack.sample = i + 1
    const data = game.withPartner(() => pack(game))
    if (receipts.length >= 2) writer.seen(receipts.shift()!)
    const parts = await encode(writer, data)
    const restored = await receive(reader, parts)
    assert(restored)
    assert.deepEqual(restored, data)
    assert.equal(unpackExpedition(restored).ack.sample, i + 1)
    receipts.push(reader.idFor(restored)!)
    full += bytes(await compressWorld(data))
    sent += bytes(parts)
  }
  assert(sent < full * .7, `sent ${sent} bytes for ${full} bytes of full updates`)
})

test('repeated creature fields still compress when moving coordinates gain or lose digits', async () => {
  const snapshot = (n: number) => new TextEncoder().encode(JSON.stringify(Array.from({length:160}, (_, id) => ({
    x: 2300 + ((id * 3713 + n * 457) % 90000) / 1000,
    y: 4200 + ((id * 1933 + n * 174) % 90000) / 1000,
    id, kind: 'guard', hp: 192, max: 192, dir: ((id * 317 + n * 116) % 3000) / 1000, hit: 0, mark: -1,
  })))).buffer
  const writer = new WorldWriter(), reader = new WorldReader()
  const first = await receive(reader, await encode(writer, snapshot(0)))
  assert(first)
  writer.seen(reader.idFor(first)!)
  const next = snapshot(1)
  const parts = await encode(writer, next)
  assert.deepEqual(await receive(reader, parts), next)
  const size = (chunks: ArrayBuffer[]) => chunks.reduce((n, p) => n + p.byteLength, 0)
  assert(size(parts) < size(await compressWorld(next)) * .85)
})

test('dropped, crowded and unacknowledged updates recover without a chain of dependencies', async () => {
  const reader = new WorldReader(), writer = new WorldWriter()
  const snapshot = (n: number) => {
    const data = new Uint8Array(8192)
    for (let i = 0; i < data.length; i++) data[i] = i % 251
    data[2048] = n
    return data.buffer
  }
  const first = await receive(reader, await encode(writer, snapshot(1)))
  assert(first)
  writer.seen(reader.idFor(first)!)
  await encode(writer, snapshot(2), false)
  writer.seen(2) // a frame rejected by the send window cannot become a base
  const batch = []
  for (let n = 3; n <= 5; n++) batch.push(await encode(writer, snapshot(n)))
  const burst = await Promise.all(batch.map(([part]) => reader.read(part)))
  assert.deepEqual(burst, [snapshot(3), undefined, snapshot(5)])
  const fresh = new WorldReader()
  assert.equal(await receive(fresh, batch[2]), undefined)
  // Even if no receipt makes it back, a full update eventually gets through.
  for (let n = 6; n <= 8; n++) await encode(writer, snapshot(n))
  assert.deepEqual(await receive(fresh, await encode(writer, snapshot(9))), snapshot(9))
  assert.deepEqual(await receive(fresh, await compressWorld(snapshot(10))), snapshot(10))
  assert.deepEqual(await receive(new WorldReader(), await encode(new WorldWriter(), snapshot(11))), snapshot(11))
})

test('shifted world records survive insertion and removal, bad copy ranges and sizes are rejected', () => {
  const roll = stream(351)
  const base = new Uint8Array(90000)
  for (let i = 0; i < base.length; i++) base[i] = Math.floor(roll() * 256)
  const next = new Uint8Array(90017)
  next.set(base.subarray(0, 40000), 21)
  next.set(base.subarray(40100), 40031)
  const delta = worldDelta(base.buffer, next.buffer, new Uint32Array(65536))
  assert(delta)
  assert.deepEqual(restoreWorld(base.buffer, delta.slice().buffer, MAX_WORLD_FRAME), next.buffer)
  const read = (...bytes: number[]) => restoreWorld(base.buffer, new Uint8Array(bytes).buffer, MAX_WORLD_FRAME)
  assert.equal(read(0, 0, 0, 8, 128, 255, 255, 255), undefined)
  assert.equal(read(0, 0, 0, 8, 128, 0, 0, 2), undefined)
  assert.equal(read(0, 0, 0, 8, 128, 0, 0), undefined)
  assert.equal(read(0, 0, 0, 1, 0), undefined)
  assert.equal(read(0, 0, 0, 7, 128, 0, 0, 0), undefined)
  assert.equal(read(0, 8, 0, 1, 0, 0), undefined)
})

test('moving roster deltas round-trip shifted headers and reject truncated or mismatched rows',()=>{
  const make=(length:number, rows:number, at:number)=>{
    const offset=length>65535?6:2, start=length+offset
    const data=new ArrayBuffer(start+10*rows), view=new DataView(data)
    if(offset===2)view.setUint16(0,length)
    else view.setUint32(2,length)
    new Uint8Array(data,offset,length).fill(65)
    view.setUint8(start-1,125)
    for(let i=0;i<rows;i++){
      const pos=start+i*10
      view.setUint16(pos,1270*i+at)
      view.setUint16(pos+2,900*i-at)
      view.setInt8(pos+4,i+at)
      view.setUint8(pos+5,48)
      view.setUint8(pos+8,i%12)
    }
    return data
  }
  const old=make(65530,500,0)
  for(const rows of [500,501,496]){
    const next=make(65547,rows,17)
    const patch=worldDelta(old,next,new Uint32Array(65536))!.slice().buffer
    assert.deepEqual(restoreWorld(old,patch,MAX_WORLD_FRAME),next)
    assert.equal(restoreWorld(old,patch.slice(0,-1),MAX_WORLD_FRAME),undefined)
    if(rows===500)assert.equal(restoreWorld(old.slice(0,-10),patch,MAX_WORLD_FRAME),undefined)
  }
})
