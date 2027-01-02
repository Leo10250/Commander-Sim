import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan, kindIndex } from '../src/game/content'
import { pack, unpack, unpackExpedition, unpackSolo } from '../src/game/wire'

function roster(packet: ArrayBuffer) {
  const header = new DataView(packet)
  const length = header.getUint16(0)
  return new Uint8Array(packet, length ? 2 + length : 6 + header.getUint32(2))
}

const row = [1, 1, 2, 3, 129, 55, 77, 128 + 32]
const body = { x: 64.25, y: 128.75, dir: -Math.PI, hp: 55, swing: 77 / 255, hurt: 32 / 255, moving: true }

test('eight-byte troop rows omit campaign attributes and absent flags', () => {
  const packet = pack(new Battle(40))
  roster(packet).set(row)
  assert.deepEqual(unpack(packet).armies[0][0], body)
})

test('both co-op decoders preserve packed duty, animation, and optional vehicle flags', () => {
  const game = new Battle(40, 1, {
    seed: 351, growth: true, adventure: true, opening: true, expedition: true,
    plans: [defaultPlan(), defaultPlan()],
  }, true)
  // Empty campaigns have no live troop rows. Enlist the two bodies whose
  // encoded flags are exercised below before editing their wire bytes.
  assert.ok(game.basin!.journey!.join(game.heroes[0], 'ram'))
  assert.ok(game.basin!.journey!.join(game.heroes[0], 'warrior'))
  const packet = pack(game)
  const data = roster(packet)
  data.set([...row, kindIndex.ram | 128, 128 | 64 | 32 | 16 | 4])
  data[6] |= 128
  data.set([...row, kindIndex.warrior, 0], 10)
  for (const decode of [unpackSolo, unpackExpedition]) {
    const [vehicle, soldier] = decode(packet).armies[0]
    assert.deepEqual(vehicle, {
      ...body, kind: 'ram', group: 0, veteran: 2, covered: true, recovering: true,
      guard: true, busy: true, trained: true, offline: true,
    })
    assert.deepEqual(soldier, {
      ...body, kind: 'warrior', group: 0, veteran: 0, covered: false, recovering: false,
      guard: false, busy: false, trained: false,
    })
  }
})
