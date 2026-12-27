import test from 'node:test'
import assert from 'node:assert/strict'
import { Inbox, Outbox, WINDOW, envelope, validAck, replaceable, type Packet } from '../src/game/delivery'
import { Button, neutral, type Input } from '../src/game/model'
import { cleanInput } from '../src/game/wire'

function channel() {
  const client = new Outbox(),
    worker = new Inbox(),
    wire: Packet[] = []
  let now = 1000
  const send = (m: Packet) => {
    wire.push(structuredClone(m))
  }
  const issue = (cmd: Partial<Input>) => client.issue({ ...neutral(), ...cmd }, 80, 2, now, send)
  const receive = (p: Packet) => worker.receive(p, cleanInput(p.cmd), 5, 84, 2)
  const ack = (ms = 0) => client.reconcile(worker.ack, (now += ms), send)
  const execute = () => {
    for (const cmd of worker.queue) worker.confirm(cmd.ticket!, 85, cmd.rejection ?? 'ok')
    worker.queue.length = 0
  }
  client.reset(5)
  ack()
  return { wire, issue, receive, ack, execute, client, worker, send }
}

test('delayed earlier order fills a gap without rewinding the later sample or replaying presses', () => {
  const { wire, issue, receive, ack, execute, worker } = channel()
  issue({ order: 'hold', dx: -1, press: Button.bash })
  issue({ order: 'charge', dx: 1 })
  assert.equal(receive(wire[1])?.dx, 1)
  assert.equal(worker.ack.request, 'gap')
  assert.equal(worker.queue.length, 0)
  assert.equal(receive(wire[0]), undefined)
  ack(80)
  assert.equal(wire.length, 4)
  for (const p of wire.slice(2)) {
    assert(p.retry)
    assert.equal(receive(p), undefined)
  }
  assert.deepEqual(
    worker.queue.map((c) => c.order),
    ['hold', 'charge'],
  )
  execute()
  assert.equal(ack()?.length, 2)
  assert.equal(receive(wire[0]), undefined)
  assert.equal(worker.queue.length, 0)
  assert.deepEqual(ack(500), [])
  assert.equal(wire.length, 4)
})

test('a retry that arrives first cannot be followed by a late press from its original', () => {
  const { wire, issue, receive, execute, worker } = channel()
  issue({ pin: true, press: Button.bash, held: Button.attack })
  assert.equal(receive({ ...wire[0], retry: true }), undefined)
  assert.equal(receive(wire[0]), undefined)
  execute()
  assert.equal(receive({ ...wire[0], sample: 3 }), undefined)
  assert.equal(worker.ack.last, 1)
  assert.equal(worker.buttons(), 0)
})

test('a backlogged channel may skip aim refreshes but never release, stop or direction changes', () => {
  const { wire, issue } = channel()
  issue({ dx: 1, held: Button.attack })
  issue({ dx: 1, held: Button.attack, aim: 1 })
  issue({ dx: 1 })
  issue({ dx: -1 })
  issue({})
  issue({ auto: true })
  issue({ auto: true, held: Button.block })
  issue({ auto: true })
  issue({ auto: true, pin: true })
  assert.deepEqual(
    wire.map((p, i) => replaceable(p, wire[i - 1]?.cmd)),
    [false, true, false, false, false, false, false, false, false],
  )
})

test('a full transaction window keeps movement and defense live and bounds both ends', () => {
  const { wire, issue, receive, ack, execute, worker } = channel()
  for (let i = 0; i < WINDOW; i++) assert(issue({ pin: true }))
  assert.equal(issue({ order: 'hold', press: Button.dash, dy: 1 }), false)
  assert.equal(wire.at(-1)!.id, 0)
  for (const p of wire.slice(0, -1)) receive(p)
  const move = receive(wire.at(-1)!)
  assert.equal(worker.buttons(), Button.dash)
  assert.equal(worker.buttons(), 0)
  assert.equal(move?.dy, 1)
  assert.equal(move?.order, undefined)
  const extra = { ...wire[0], id: 9, sample: 10 }
  receive(extra)
  assert.equal(worker.ack.request, 'busy')
  assert.equal(worker.queue.length, WINDOW)
  execute()
  assert.equal(ack()?.length, 8)
  receive(extra)
  execute()
  assert.equal(worker.ack.recent.length, 8)
  assert.equal(worker.ack.recent[0][0], 2)
  assert.equal(worker.ack.request, undefined)
})

test('retry only the missing decision on resume, reload continues ids, rematch discards intent', () => {
  const { wire, issue, receive, ack, execute, worker, client, send } = channel()
  issue({ pin: true })
  receive(wire[0])
  execute()
  issue({ order: 'hold' })
  receive(wire[1])
  worker.release()
  client.reset(5)
  assert.equal(issue({ pin: true }), false)
  ack()
  assert.equal(wire.length, 3)
  assert.deepEqual(wire[2], { ...wire[1], retry: true })
  receive(wire[2])
  execute()
  const reload = new Outbox()
  reload.reset(5)
  assert.deepEqual(reload.reconcile(worker.ack, 1200, send), [])
  reload.issue({ ...neutral(), pin: true }, 86, 2, 1210, send)
  assert.equal(wire[3].id, 3)
  assert.equal(wire[3].sample, 3)
  client.reset(6)
  client.reconcile(new Inbox().ack, 2000, send)
  assert.equal(wire.length, 4)
  issue({ order: 'charge' })
  assert.equal(wire[4].id, 1)
  assert.equal(receive(wire[4]), undefined)
  assert.equal(worker.queue.length, 0)
})

test('host rejects old life, forged position and invalid payload once, no opposing command involved', () => {
  const { wire, issue, receive, execute, worker } = channel()
  issue({ interact: true, expect: { action: 'claim', target: 1, raised: 0, serial: 0 } })
  issue({ dispatch: { x: 99999, y: 200, slot: 1, op: 'create' } })
  issue({ order: 'hold', pin: true })
  issue({ pin: true })
  wire[0].life = 1
  wire.forEach(receive)
  execute()
  assert.deepEqual(
    worker.ack.recent.map((r) => r[2]),
    ['expiredOrder', 'badOrder', 'badOrder', 'ok'],
  )
  assert(validAck(worker.ack, 86))
  assert(!validAck(worker.ack, 80))
  for (const key of ['tick', 'sample', 'round', 'life', 'id']) {
    for (const v of [-1, 2 ** 45, 0.2, NaN]) assert(!envelope({ ...wire[0], [key]: v }))
  }
  for (const a of [{ last: 2 }, { sample: -1 }, { recent: [[9, 1, 'ok']] }, { request: 'unknown' }])
    assert(!validAck({ ...worker.ack, ...a } as never, 86))
})

test('combat edges have a separate eight-press limit and an explicit rejection independent of movement', () => {
  const { wire, issue, receive, worker } = channel()
  for (let i = 0; i < WINDOW; i++) issue({ press: Button.block })
  issue({ dx: 1, press: Button.attack })
  for (const p of wire.slice(0, WINDOW)) receive(p)
  assert.equal(receive(wire.at(-1)!)?.dx, 1)
  assert.equal(worker.buttons(), Button.block)
  assert.equal(worker.ack.rejectedPress, WINDOW + 1)
  assert(validAck(worker.ack, 0))
  assert(!validAck({ ...worker.ack, rejectedPress: 9999 }, 0))
  assert.equal(worker.ack.last, 0)
})

test('an invented price or roster is not a valid network proposal', () => {
  const { worker, receive, execute } = channel()
  for (const [i, sideEffect] of [{ price: -10 }, { roster: [0, 1, 2] }].entries()) {
    const cmd = {
      ...neutral(),
      works: { action: 'gate' as const, site: -1, slot: -1, serial: 0, raised: 0, ...sideEffect },
    }
    receive({ round: 5, sample: i + 1, id: i + 1, tick: 80, life: 2, cmd })
  }
  execute()
  assert.deepEqual(
    worker.ack.recent.map((row) => row[2]),
    ['badOrder', 'badOrder'],
  )
})

test('malformed samples cannot arm a combat button or advance the input clock', () => {
  const { receive, worker } = channel()
  for (const patch of [
    { held: -1 },
    { press: 1.5 },
    { press: -1 },
    { press: 64 },
    { held: 4 },
    { aim: Math.PI + 1 },
    { dir: 12 },
    { dx: -2 },
    { kind: 'dragon' },
    { auto: 'yes' },
  ]) {
    const cmd = { ...neutral(), ...patch } as Input
    assert.equal(receive({ round: 5, sample: 1, id: 0, cmd, tick: 80, life: 2 }), undefined)
    assert.equal(worker.ack.sample, 0)
    assert.equal(worker.buttons(), 0)
  }
})
