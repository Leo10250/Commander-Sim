import test from 'node:test'
import assert from 'node:assert/strict'
import { field } from './fixture'
import { pack, unpack } from '../src/game/wire'
import { MAX_BUILDINGS, MAX_PACKET } from '../src/game/validate'
import { layout } from '../src/game/rampart'
import { SIDES } from '../src/game/model'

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
