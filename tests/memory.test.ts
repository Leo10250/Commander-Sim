import assert from 'node:assert/strict'
import { test } from 'node:test'
import { field } from './fixture'
import { type Lens, Memory, topics, section, shelves } from '../src/game/memory'
import { pack, unpack } from '../src/game/wire'
import { TILT } from '../src/game/model'
import { markFound } from '../src/game/discoveries'

const lens = (x: number, y: number, z = 1): Lens => ({
  width: 360,
  height: 280,
  z,
  ox: 180 - z * x,
  oy: 140 - z * y * TILT,
})
test('only things in the actual view and completed allied works enter a local chronicle', () => {
  const { game, b, blue, red, left, right, hero, rival } = field()
  const book = new Memory()
  b.creatures = []
  const point = { x: 1500, y: 657 }
  b.land.add(0, -1, 'foundry', hero)
  b.land.add(1, -1, 'lodge', rival, true)
  blue.era = red.era = 2
  red.primary = 'savage'
  red.phase = 1
  blue.primary = 'industry'
  b.train(left[3], 'mage')
  b.train(right[2], 'orc')
  const look = () => book.record(unpack(pack(game)), 0, lens(point.x, point.y))
  assert(look())
  for (const k of ['lodge', 'savage', 'foundry', 'industry', 'orc', 'arcane', 'magic'] as const)
    assert(!book.known.has(k))
  assert(book.known.has('mage'))
  assert(!look())
  b.buildings.find((b) => b.kind === 'foundry')!.progress = 1
  blue.phase = 1
  blue.path = 'alien'
  assert(look())
  assert(book.known.has('foundry') && book.known.has('industry') && !book.known.has('alien'))
  right[2].x = point.x + 178
  right[2].y = point.y
  assert(!book.record(unpack(pack(game)), 0, lens(point.x, point.y, 2)))
  assert(look())
  assert(book.known.has('orc') && !book.known.has('savage'))
  const prior = game.tick
  const view = unpack(pack(game))
  assert(book.record(view, 0, lens(rival.x, rival.y)))
  assert(book.known.has('savage') && book.known.has('lodge'))
  assert(!book.known.has('earthbreak'))
  red.asset = 'device'
  markFound(red, 'earthbreak', 1)
  look()
  assert(!book.known.has('earthbreak'))
  blue.asset = 'device'
  markFound(blue, 'earthbreak', 2)
  look()
  assert(book.known.has('earthbreak'))
  assert.equal(game.tick, prior)
})
test('knowledge has no field in a rematch and cannot change a worker, strategy or recruit', () => {
  const { game, b } = field()
  const book = new Memory('foo,</img>,warrior,warrior,alien,rush,taming')
  assert.deepEqual([...book.known], ['warrior', 'alien', 'taming'])
  const m = b.creatures.find((m) => m.kind === 'guard')!
  const snap = unpack(pack(game))
  const before = structuredClone(snap)
  book.record(snap, 1, lens(m.x, m.y))
  assert(book.known.has('guard'))
  assert(book.acquired > 0)
  assert.deepEqual(before, snap)
  book.begin()
  assert(!book.recent && !book.acquired)
  const fresh = new Memory(book.pack())
  assert.deepEqual(fresh.known, book.known)
  assert.deepEqual([...new Memory(topics.join(',')).known], topics)
  assert.equal(new Set(topics).size, topics.length)
  for (const k of topics) assert((shelves[section(k)] as readonly string[]).includes(k))
  const clean = field()
  assert.equal(clean.b.teams[1].research.used, 0)
  assert(!clean.b.teams[1].primary)
  assert.equal(clean.b.teams[1].exploits, 0)
  assert.equal(clean.b.teams[1].captain, -1)
})
