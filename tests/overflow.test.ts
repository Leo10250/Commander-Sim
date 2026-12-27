import test from 'node:test'
import assert from 'node:assert/strict'
import { field } from './fixture'
import { pack, packSeats, unpack } from '../src/game/wire'
import { MAX_BUILDINGS, MAX_PACKET } from '../src/game/validate'
import { layout } from '../src/game/rampart'
import { RELEASE_LIMIT, SIDES } from '../src/game/model'

function full() {
  const { game, b, tick } = field(250)
  game.tick = 37500
  b.wild.schedule('blood', 0)
  tick(2)
  for (const s of SIDES) {
    b.teams[s].era = 3
    for (const i of [-1, s, 4 + s, ...(s ? [] : [2])]) {
      if (i >= 0) b.sites[i].owner = s
      const ring = layout(i, s)!
      b.land.add(s, i, 'gate', ring.edges[0], true)
    }
  }
  // Saturate every public collection, including more simultaneous bodies
  // and pending infections than the game can actually generate at once.
  while (b.buildings.length < MAX_BUILDINGS) {
    const p = b.land.add(0, -1, 'barracks', { x: 1234, y: 1389 }, true)
    p.beds = { major: true, regular: 3, closed: false }
  }
  for (let i = 0; i < 50; i++) b.land.drop('survivors', { x: 1149.25, y: 1409.375 })
  for (let i = b.creatures.length; i < 300; i++)
    b.creatures.push({
      id: 501 + i,
      x: 2289.565,
      y: 1235.541,
      dir: 1.799,
      kind: 'colossus',
      hp: 1111,
      max: 2222,
      hit: 0.131,
      mark: 111,
    })
  for (let i = 0; i < 120; i++) b.bites.push({ slot: i, side: 0, by: 548, left: 4.153 })
  for (let i = b.zones.length; i < 64; i++)
    b.zones.push({
      kind: 'dive',
      owner: 0,
      source: 111,
      x: 1445.491,
      y: 1276.352,
      tx: 1551.578,
      ty: 1361.987,
      radius: 66,
      brake: true,
      left: 1.462,
      total: 2.158,
      trail: 'dragon',
    })
  while (game.fx.length < 60)
    game.fx.push({ kind: 'interrupt', side: 0, x: 1531, y: 1511, dir: 1.544, amount: 323 })
  return { b, game }
}
test('250 vs 250 saturated frames are complete, bounded, and still validate every column', () => {
  const { game, b } = full()
  const frame = pack(game)
  assert(frame.byteLength < MAX_PACKET)
  console.log('upper-bound frame size', frame.byteLength)
  const decoded = unpack(frame)
  assert.equal(decoded.fx.length, 60)
  for (const key of ['zones', 'creatures', 'buildings', 'bites', 'loot'] as const) {
    const copy = decoded.basin![key],
      before = b[key]
    assert.equal(copy.length, before.length)
    assert.deepEqual(copy.at(-1), JSON.parse(JSON.stringify(before.at(-1))))
  }
  b.creatures[110].mark = 160
  assert.throws(() => unpack(pack(game)), /Bad frame/)
})

test('a saturated siege also transports a full release history, timers and the terminal record', () => {
  const { game, b } = full()
  game.outcome = 1
  // Deliberately exceed simultaneous legal penetration counts to protect
  // the true maximum across multiple mutable seats and receipt headers.
  for (let i = 0; i < RELEASE_LIMIT; i++) {
    const side = SIDES[i % 2]
    const h = game.heroes[side]
    game.feed.add(
      game.round,
      game.tick,
      { x: 2333.365, y: 1442.813, side, slot: -1, serial: 127, dir: -1.843 },
      { x: 2334.371, y: 1279.312 },
      {
        variant: 'pierce',
        outcome: 'miss',
        amount: 1334,
        through: Array.from({ length: 9 }, (_, j) => ({ x: 2245.313 + j, y: 1291.623 + j })),
      },
    )
    h.guide = { x: 1111.123, y: 1134.121, target: true, radius: 0 }
    for (let j = 0; j < 8; j++)
      game.seats[side].confirm(game.seats[side].ack.last + 1, game.tick, 'expiredOrder')
  }
  b.zones[0] = {
    kind: 'shell',
    owner: 1,
    source: 299,
    trail: 'artillery',
    x: 2534.214,
    y: 1334.195,
    tx: 2311.365,
    ty: 1313.587,
    radius: 55,
    total: 1.37,
    left: 1.351,
    player: true,
  }
  const frames = packSeats(game)
  console.log(
    'terminal siege + 8 piercing releases',
    frames.map((f) => f.byteLength),
  )
  const [host, guest] = frames.map(unpack)
  assert.equal(host.outcome, 1)
  assert.equal(host.fx.length, 60)
  assert.equal(host.releases.length, RELEASE_LIMIT)
  assert.deepEqual(guest.releases, host.releases)
  assert.deepEqual(guest.basin!.zones[0], b.zones[0])
  assert.equal(guest.heroes[1].guide!.x, 1111.123)
  assert(host.basin!.record && guest.basin!.record)
  for (const f of frames) assert(f.byteLength < MAX_PACKET)
  game.releases[0].through!.push({ x: 123, y: 153 })
  assert.throws(() => unpack(pack(game)), /Bad frame/)
})

test('a dense seven-circuit repair queue stays inside the feature budget on both seats',()=>{
  const {game,b}=full()
  const bare=packSeats(game)
  for(const [i,p] of b.buildings.entries()){
    p.scar=true
    p.clear=11.8
    p.stalled=true
    p.outage=i%3===0?19.8:undefined
    b.teams[p.owner].maintenance.queue[i]=i%4===0?'first':'pass'
  }
  const packed=packSeats(game)
  for(const s of SIDES){
    const delta=packed[s].byteLength-bare[s].byteLength
    assert(delta<=2048,'condition bytes '+delta)
    const v=unpack(packed[s]).basin!
    assert.deepEqual(v.teams[s].maintenance.queue,b.teams[s].maintenance.queue)
    assert.deepEqual(v.teams[s?0:1].maintenance.queue,{})
    assert.deepEqual(v.buildings,JSON.parse(JSON.stringify(b.buildings)))
  }
})
