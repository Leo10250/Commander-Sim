import test from 'node:test'
import assert from 'node:assert/strict'
import { Battle } from '../src/game/battle'
import { field } from './fixture'
import { Button, neutral, type Input } from '../src/game/model'
import { PROTOCOL, type Packet } from '../src/game/delivery'
import { FrameWindow, GuestCadence, WorldQueue } from '../src/game/frame-window'
import { MAX_PACKET } from '../src/game/validate'
import { cleanInput, pack, packSeats, unpack } from '../src/game/wire'

const message = (id: number, cmd: Partial<Input>, extra: Partial<Packet> = {}): Packet => ({
  round: 1,
  tick: 0,
  life: 0,
  sample: id || 1,
  id,
  cmd: { ...neutral(), ...cmd },
  ...extra,
})

for (const side of [0, 1] as const) {
  test('host binds the decision, outcome and refresh to seat ' + side, () => {
    const { game, tick, b } = field()
    const submit = (packet: Packet) => game.receive(side, packet, cleanInput(packet.cmd))
    const pin = message(1, { pin: true, press: Button.bash })
    assert(submit(pin))
    assert(!submit(pin))
    assert.equal(game.seats[side].ack.last, 0)
    tick()
    assert(b.teams[side].pin)
    const [left, right] = packSeats(game).map(unpack)
    const pair = [left, right]
    const own = pair[side]
    assert.equal(own.protocol, PROTOCOL)
    assert.deepEqual(own.ack.recent, [[1, 1, 'pinned']])
    assert.deepEqual(pair[1 - side].ack.recent, [])
    assert.deepEqual(pair[0].armies, pair[1].armies)
    assert.equal(unpack(pack(game, side)).ack.last, 1)
    submit({ ...pin, retry: true })
    submit(message(2, { order: 'hold' }, { round: 2 }))
    tick()
    assert(b.teams[side].pin)
    assert.equal(game.seats[side].ack.last, 1)
    submit(message(2, { interact: true, expect: { action: 'claim', target: 6, raised: 0, serial: 0 } }))
    submit(message(3, { order: 'charge' }))
    tick()
    assert.deepEqual(game.seats[side].ack.recent.slice(-2), [
      [2, 3, 'changedSite'],
      [3, 3, 'ok'],
    ])
    assert.equal(game.heroes[side].order, 'charge')
  })

  test('clear cancels a held attack and buffered dash without discarding independent orders ' + side, () => {
    const { game, tick } = field()
    function deliver(i: number, cmd: Partial<Input>, clear = false) {
      const p = message(cmd.order ? 1 : 0, cmd, { sample: i, ...(clear ? { clear: true } : {}) })
      assert(game.receive(side, p, cleanInput(p.cmd)))
    }
    const h = game.heroes[side]
    deliver(1, { held: 1, press: 1 })
    tick(4)
    assert.equal(h.act, 'windup')
    deliver(2, { order: 'hold', press: Button.dash })
    deliver(3, {}, true)
    tick(2)
    assert.equal(h.act, 'idle')
    assert.equal(h.dash, 0)
    assert.equal(h.order, 'hold')
    assert.equal(game.seats[side].ack.last, 1)
  })

  test('stalled pictures cannot arm controls or prevent releases on seat ' + side, () => {
    const { game, tick } = field()
    const h = game.heroes[side]
    const send = (n: number, cmd: Partial<Input>, extra: Partial<Packet> = {}) => {
      const p = message(0, cmd, { sample: n, ...extra })
      return game.receive(side, p, cleanInput(p.cmd))
    }
    tick(42)
    assert(send(1, { press: Button.attack, held: Button.attack, dx: 1, auto: true, aim: 0.5 }))
    tick(4)
    assert.equal(h.act, 'windup')
    assert(!send(2, { dx: -1, dy: -1, held: Button.block, press: Button.dash, aim: 2 }))
    assert.equal(game.seats[side].ack.expiredPress, 2)
    const heldState = () => {
      const { dx, dy, held, press, aim, auto } = game.inputs[side]
      return { dx, dy, held, press, aim, auto }
    }
    assert.deepEqual(heldState(), { ...neutral(), aim: 0.5 })
    assert(!send(1, { held: Button.attack }, { tick: 46 }))
    tick()
    assert.equal(h.act, 'light')
    tick(22)
    assert.notEqual(h.act, 'heavy')
    assert.equal(h.dash, 0)
    assert.equal(h.stamina, 100)
    assert.equal(unpack(pack(game, side)).ack.expiredPress, 2)
    tick(24)
    assert(send(3, { held: Button.attack, press: Button.attack, dy: 1 }, { tick: game.tick }))
    tick(4)
    assert.equal(h.act, 'windup')
    assert(!send(4, {}, { clear: true }))
    tick(2)
    assert.equal(h.act, 'idle')
    assert.deepEqual(heldState(), neutral())
    assert(send(5, { held: Button.block, press: Button.block, dx: 1 }, { tick: game.tick }))
    tick(2)
    assert.equal(h.act, 'block')
    assert(!send(6, { held: Button.block, dx: 1 }))
    assert.equal(game.inputs[side].held, Button.block)
    assert(!send(7, {}))
    assert.equal(game.inputs[side].held, 0)
    tick(6) // Keep the 0.13 s minimum guard, release at the first legal tick.
    assert.equal(h.act, 'block')
    tick()
    assert.equal(h.act, 'idle')
    assert.equal(game.inputs[side].dx, 0)
  })

  test('no combat suffix from another body on takeover, second death or return ' + side, () => {
    const { game, tick } = field()
    const h = game.heroes[side]
    const cmd = message(0, { held: 1, press: Button.attack | Button.horn, dx: 1 })
    assert(game.receive(side, cmd, cleanInput(cmd.cmd)))
    h.hp = 0
    tick()
    assert.equal(h.life, 1)
    assert(h.back > 0 && h.slot >= 0)
    const timer = h.back
    assert.deepEqual(game.inputs[side], neutral())
    const stale = message(1, { order: 'hold', press: Button.dash }, { sample: 2 })
    assert(!game.receive(side, stale, cleanInput(stale.cmd)))
    tick()
    assert.deepEqual(game.seats[side].ack.recent, [[1, 2, 'expiredOrder']])
    assert.equal(h.dash, 0)
    h.hp = 0
    tick()
    assert.equal(h.life, 2)
    assert(h.back < timer)
    h.back = 1 / 60
    tick()
    assert.equal(h.life, 3)
    assert.equal(h.slot, -1)
    assert.equal(unpack(pack(game)).heroes[side].life, 3)
  })
}

test('guest updates speed up only on distinct fast echoes and back off when the link stalls', () => {
  const cadence = new GuestCadence()
  const echo = (tick: number, sent: number, delay: number) => {
    cadence.published(tick, sent)
    cadence.received(tick, sent + delay)
    return cadence.interval(sent + delay)
  }
  assert.equal(cadence.interval(0), 4)
  // A quick ping with 40 ms of serialization still cannot sustain 30 Hz.
  for (let i = 0; i < 20; i++) assert.equal(echo(i*4, i*67, 40), 4)
  for (let i = 0; i < 10; i++) {
    cadence.received(76, 1340 + i) // same guest picture, multiple commands
    cadence.received(77, 1340 + i) // never published
  }
  assert.equal(cadence.interval(1350), 4)
  for (let i = 0; i < 5; i++) assert.equal(echo(80 + i*4, 1400 + i*67, 20), 4)
  assert.equal(echo(100, 1735, 20), 2)
  assert.equal(echo(102, 1768, 42), 2)
  assert.equal(echo(104, 1801, 115), 4)
  // Don't oscillate when the queue drains after falling back.
  for (let i = 0; i < 74; i++) assert.equal(echo(112 + i*4, 1920 + i*67, 16), 4)
  for (let i = 0; i < 6; i++) echo(412 + i*4, 6950 + i*67, 16)
  assert.equal(cadence.interval(7310), 2)
  assert.equal(cadence.interval(7500), 4)
})

test('validated guest receipts measure the link before the next input heartbeat', () => {
  const frames = new FrameWindow(), cadence = new GuestCadence()
  frames.reset(3)
  for (let i = 1; i <= 6; i++) {
    const tick = i * 4, now = i * 67
    cadence.published(tick, now)
    assert(frames.admit(tick, 3200, 0, now))
    assert(!frames.seen(2, tick))
    assert(!frames.seen(3, tick + 4))
    assert(frames.seen(3, tick))
    cadence.received(tick, now + 24)
    assert(!frames.seen(3, tick))
    cadence.received(tick, now + 55)
    assert.equal(cadence.interval(now + 55), i === 6 ? 2 : 4)
  }
})

function pendingCompression() {
  let finish!: () => void
  const ready = new Promise<void>(resolve => { finish = resolve })
  return { ready, finish }
}

test('busy compression starts only the newest waiting snapshot as soon as it can', async () => {
  const queue = new WorldQueue(), pending = pendingCompression()
  const started: number[] = [], sent: number[] = []
  const send = (tick: number) => queue.send(false, async current => {
    started.push(tick)
    if (tick === 2) await pending.ready
    if (current()) sent.push(tick)
  })
  const first = send(2)
  await send(4)
  await send(6)
  assert.deepEqual(started, [2])
  pending.finish()
  await first
  assert.deepEqual(started, [2, 6])
  assert.deepEqual(sent, [2, 6])
})

test('a terminal result supersedes both pending and running compression', async () => {
  const queue = new WorldQueue(), pending = pendingCompression()
  const sent: number[] = []
  const first = queue.send(false, async current => {
    await pending.ready
    if (current()) sent.push(2)
  })
  await queue.send(false, async () => { assert.fail('obsolete queued world') })
  await queue.send(true, async current => {
    await queue.send(false, async () => { assert.fail('world queued after terminal') })
    if (current()) sent.push(6)
  })
  pending.finish()
  await first
  assert.deepEqual(sent, [6])
})

test('a reconnect on the same tick cannot publish stale work or clear the new queue', async () => {
  const queue = new WorldQueue(), before = pendingCompression(), after = pendingCompression()
  const sent: string[] = []
  const old = queue.send(false, async current => {
    await before.ready
    if (current()) sent.push('old')
  })
  await queue.send(false, async () => { assert.fail('old waiting world') })
  queue.reset()
  const fresh = queue.send(false, async current => {
    await after.ready
    if (current()) sent.push('resume')
  })
  await queue.send(false, async current => { if (current()) sent.push('next') })
  before.finish()
  await old
  assert.deepEqual(sent, [])
  after.finish()
  await fresh
  assert.deepEqual(sent, ['resume', 'next'])
})

test('full snapshots retain at most four unacknowledged frames and still probe after app drops', () => {
  const x = new FrameWindow()
  x.reset(5)
  for (const i of [2, 4, 6, 8]) assert(x.admit(i, 13000, 0, i))
  assert(x.saturated(10))
  assert(!x.admit(10, 13000, 0, 10))
  x.seen(6, 6)
  x.seen(5, 10)
  assert(!x.admit(12, 13000, 0, 12))
  x.seen(5, 4)
  assert(!x.saturated(14))
  assert(x.admit(14, 13000, 0, 14))
  assert(x.admit(16, 13000, 0, 16))
  assert(!x.admit(18, 13000, 0, 18))
  assert(!x.saturated(516))
  assert(x.admit(20, 13000, 0, 516))
  assert(!x.admit(22, 13000, 0, 518))
  x.reset(6)
  assert(!x.admit(1, 59000, 120000, 600))
  assert(x.admit(2, 59000, 0, 600))
  assert(x.admit(4, 59000, 0, 630))
  assert(!x.admit(6, 59000, 0, 660))
  x.seen(6, 4)
  assert(x.admit(8, 59000, 0, 690))
})

test('strict application limit at -1, exactly, +1, and incompatible header with a valid soldier tail', () => {
  const { game } = field(250)
  const data = pack(game)
  const len = new DataView(data).getUint16(0)
  const head = new TextDecoder().decode(new Uint8Array(data, 2, len))
  const rest = new Uint8Array(data, 2 + len)
  const padded = (bytes: number, text = head) => {
    const out = new ArrayBuffer(bytes)
    const view = new DataView(out)
    const n = bytes - rest.byteLength - 2
    view.setUint16(0, n)
    const header = new Uint8Array(out, 2, n)
    header.fill(32)
    header.set(new TextEncoder().encode(text))
    new Uint8Array(out, n + 2).set(rest)
    return out
  }
  assert.equal(unpack(padded(MAX_PACKET - 1)).size, 250)
  for (const n of [MAX_PACKET, MAX_PACKET + 1]) assert.throws(() => unpack(padded(n)), /frame size/)
  const altered = JSON.parse(head)
  altered.protocol--
  assert.throws(() => unpack(padded(MAX_PACKET - 1, JSON.stringify(altered))), /Bad frame/)
  altered.protocol = PROTOCOL
  altered.ack.last++
  assert.throws(() => unpack(padded(MAX_PACKET - 1, JSON.stringify(altered))), /Bad frame/)
  const stray = padded(MAX_PACKET - 1)
  new Uint8Array(stray)[len + 2] = 0xff
  assert.throws(() => unpack(stray))
})

test('shared serialization is byte-identical to two independent seat snapshots in duel and a dense siege', () => {
  for (const n of [0, 250] as const) {
    const game = n ? field(n).game : new Battle(0)
    const b = game.basin
    game.seats[1].confirm(1, 0, 'badOrder')
    if (b) {
      b.teams[0].note = 'working'
      b.teams[0].action = 'gate'
      for (let i = 0; i < 225; i++) {
        b.creatures.push({
          id: 1000 + i,
          x: 970.371289,
          y: 1101.382691,
          dir: 1.273598,
          hp: 41,
          max: 42,
          hit: 0.21,
          kind: 'zombie',
          mark: -1,
        })
      }
    }
    const fx = [{ x: 201.1999999, y: 755, dir: 1.272, kind: 'hit' as const, side: 0 as const, amount: 22 }]
    game.fx.push(...fx)
    const both = packSeats(game)
    for (const side of [0, 1] as const) {
      assert.equal(game.fx.length, 0)
      game.fx.push(...fx)
      const single = pack(game, side)
      assert.deepEqual(new Uint8Array(both[side]), new Uint8Array(single))
      assert.equal(unpack(both[side]).fx.length, 1)
    }
  }
})
