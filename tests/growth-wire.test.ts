import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan, TYPES } from '../src/game/content'
import { SIDES, type Summary } from '../src/game/model'
import { FIRST_BATCH, FOUNDERS, paidSlot } from '../src/game/muster'
import { pack, packSeats, unpack } from '../src/game/wire'

function setup() {
  const game = new Battle(40, 1, { plans: [defaultPlan(), defaultPlan()], seed: 127, growth: true })
  const b = game.basin!
  const team = b.teams[0]
  // Drive the first unlock through normal host decisions.
  function beat() {
    team.points = 100
    do game.advance()
    while (!team.muster!.at && game.tick < 1200)
    assert.equal(team.muster!.entered, FOUNDERS + FIRST_BATCH)
  }
  return { game, b, team, beat }
}

function parts(packet: ArrayBuffer) {
  const n = new DataView(packet).getUint16(0)
  const summary: Summary = JSON.parse(new TextDecoder().decode(new Uint8Array(packet, 2, n)))
  return { summary, body: new Uint8Array(packet, 2 + n) }
}

function edited(data: ArrayBuffer, fn: (s: Summary, body: Uint8Array) => void) {
  const { summary, body } = parts(data.slice(0))
  fn(summary, body)
  const header = new TextEncoder().encode(JSON.stringify(summary))
  const changed = new ArrayBuffer(2 + header.length + body.length)
  new DataView(changed).setUint16(0, header.length)
  new Uint8Array(changed, 2).set(header)
  new Uint8Array(changed, 2 + header.length).set(body)
  return changed
}

test('sparse paired frames reconstruct stable indices on an asymmetric first and paid wave', () => {
  const { game, b, beat } = setup()
  const start = pack(game)
  assert.equal(parts(start).body.byteLength, 2 * FOUNDERS * 10)
  assert.equal(paidSlot(-1, 40, 0), false)
  assert.equal(paidSlot(300, 250, 100), false)
  assert.throws(() => unpack(start.slice(0, -1)))
  const padded = new Uint8Array(start.byteLength + 5200)
  padded.set(new Uint8Array(start))
  assert.throws(() => unpack(padded.buffer))
  beat()
  const unit = b.units(1)[11]
  unit.hp = 0
  game.fallen(unit)
  const at = game.tick
  while (game.tick < at + 1202) game.advance()
  assert.equal(b.teams[1].muster!.paid, 1)
  const pair = packSeats(game)
  for (const packet of pair) {
    // No previous packets on this receiver.
    const f = unpack(packet)
    const [blue, red] = f.basin!.teams.map((t) => t.muster!)
    assert.equal(parts(packet).body.length, (blue.entered + red.entered + 50) * 10)
    for (const s of SIDES) {
      assert.equal(f.armies[s].length, 300)
      const troops = b.units(s)
      for (const [slot, u] of f.armies[s].entries()) {
        assert.equal(u.hp, Math.ceil(troops[slot].hp))
        if (u.hp) {
          assert.equal(u.kind, troops[slot].kind)
          assert.equal(u.x, Math.round(troops[slot].x * 4) / 4)
        }
      }
    }
  }
})

test('reject mixed fixed/growth settings, impossible balances and contradictory home receipts', () => {
  const { game, beat } = setup()
  beat()
  const packet = pack(game)
  assert.equal(unpack(packet).count[0], FOUNDERS + FIRST_BATCH)
  const reject = (edit: (s: Summary) => void) =>
    assert.throws(() => unpack(edited(packet, edit)), /Bad/, edit.toString())
  reject((s) => s.protocol--)
  reject((s) => (s.size = 100))
  reject((s) => delete s.growth)
  reject((s) => delete s.basin)
  reject((s) => delete s.basin!.teams[1].muster)
  reject((s) => (s.basin!.teams[0].cap = 96))
  reject((s) => (s.basin!.teams[0].supply.progress = 1))
  reject((s) => (s.basin!.teams[0].supply.sent = 1))
  reject((s) => s.reserves[0]--)
  reject((s) => s.count[1]++)
  for (const invalid of [
    { expanded: true },
    { entered: FOUNDERS + FIRST_BATCH + 1 },
    { entered: FOUNDERS + FIRST_BATCH - 1, losses: -1 },
    { losses: 1 },
    { paid: 1 },
    { eligible: 1 },
    { staged: 1 },
    { opened: 0 },
    { opened: game.tick - 599 },
    { at: game.tick - 1 },
    { sent: 0 },
    { sent: 4 },
    { sent: 6 },
    { origin: 'blocked' },
    { blocked: 'danger' },
    { blocked: 'yard' },
    { blocked: 'repair' },
    { recoverAt: game.tick },
    { recoverAt: game.tick + 1 },
    { recoverAt: game.tick + 1081 },
  ])
    reject((s) => Object.assign(s.basin!.teams[0].muster!, invalid))
  const fixed = new Battle(40, 1, { plans: [defaultPlan(), defaultPlan()], seed: 127 })
  const legacy = pack(fixed)
  assert.throws(() => unpack(edited(legacy, (s) => (s.growth = true))))
  assert.throws(() =>
    unpack(edited(legacy, (s) => (s.basin!.teams[0].muster = parts(packet).summary.basin!.teams[0].muster))),
  )
})

test('a valid historical release survives a death, locked slots and unissued serials never do', () => {
  const { game, b } = setup()
  const unit = b.units(0)[0]
  unit.hp = 0
  game.fallen(unit)
  game.advance()
  const packet = edited(pack(game), (s) => {
    s.releases = [
      {
        round: 1,
        tick: 1,
        side: 0,
        slot: 0,
        serial: 1,
        seq: 1,
        kind: 'warrior',
        variant: 'slash',
        outcome: 'hit',
        x: 100,
        y: 100,
        dir: 0,
        endX: 122,
        endY: 104,
        amount: 20,
      },
    ]
  })
  assert.equal(unpack(packet).releases[0].slot, 0)
  const reject = (edit: (s: Summary, body: Uint8Array) => void) =>
    assert.throws(() => unpack(edited(packet, edit)), /Bad/, edit.toString())
  reject((s) => (s.releases[0].serial = 2))
  reject((s) => (s.releases[0].serial = 301))
  reject((s) => Object.assign(s.releases[0], { slot: 40, serial: 41 }))
  reject((s) => Object.assign(s.releases[0], { slot: 250, serial: 251 }))
  reject((s) => (s.basin!.teams[0].crew = 40))
  reject((s) => (s.basin!.teams[0].crew = 0))
  reject((s) => (s.basin!.teams[0].crew = 250))
  reject((s) => Object.assign(s.basin!.teams[0], { captain: 1, captainSerial: 43 }))
  reject((s) => (s.basin!.buildings[0].worker = 46))
  reject((s) =>
    Object.assign(s.heroes[0], { back: 18, hp: 10, weapon: undefined, kind: 'warrior', slot: 40 }),
  )
  reject((s) => Object.assign(s.heroes[0], { back: 18, hp: 10, weapon: undefined, kind: 'warrior', slot: 1 }))
  reject((_, body) => (body[5] = 1))
  reject((_, body) => (body[15] = TYPES.warrior.hp + 2))
  reject((_, body) => (body[18] = 127))
  reject((_, body) => (body[19] = 255))
})
