import assert from 'node:assert/strict'
import test from 'node:test'
import { legalPayload } from '../src/game/delivery'
import { offers, spent } from '../src/game/discoveries'
import { aroundAllies, expectPlot, waypoint } from '../src/game/map'
import { Memory } from '../src/game/memory'
import {
  CAMPS,
  SIDES,
  WAVE_PERIOD,
  dist2,
  facing,
  foe,
  neutral,
  type Input,
} from '../src/game/model'
import { cleanInput, packSeats, unpack } from '../src/game/wire'
import { field, rearLane } from './fixture'

for (const side of SIDES) {
  test('paired ruins from spawn, one V or field reward, then a village market · ' + side, () => {
    // Seed 93 has two guarded ruins and no wagon. March from the actual
    // start and fight the guards. Swap which side chooses the discovery.
    const { game, b, tick, input } = field(40, {}, undefined, 93)
    const claims: (
      | undefined
      | { id: number; expected: NonNullable<Input['expect']>; renown: number }
    )[] = []
    const retried = [false, false]
    assert(!b.sites.some((p) => p.name === 'wagon'))
    for (const s of SIDES) {
      assert.equal(b.sites[6 + s].name, 'ruins')
      assert(b.wild.guarded(6 + s))
    }
    for (let i = 0; i < 60 * 60 && !b.teams.every((t) => t.household); i++) {
      for (const s of SIDES) {
        const t = b.teams[s],
          h = game.heroes[s],
          ruin = b.sites[6 + s]
        const path = aroundAllies(h, waypoint(h, t.asset ? b.sites[s] : ruin, b.freeze), b, s)
        const walk = facing(h, path),
          cmd = neutral()
        const guard = b.creatures.find((m) => m.hp && dist2(h, m) < 98 ** 2)
        cmd.auto = true
        cmd.aim = guard ? facing(h, guard) : walk
        if (dist2(h, path) > 18 ** 2) {
          cmd.dx = 0.78 * Math.cos(walk)
          cmd.dy = 0.78 * Math.sin(walk)
        }
        const old = claims[s]
        if (!old && t.focus?.action === 'device') {
          const id = t.focus.target
          assert(ruin.spent && ruin.owner === s)
          assert(!b.wild.guarded(6 + s))
          assert(offers(b, s, game.tick).some((o) => o.kind === 'lostArts' && o.id === id))
          const expected = expectPlot(b, t.focus)
          claims[s] = { id, expected, renown: t.renown }
          if (s === side) cmd.discover = { kind: 'lostArts', id }
          else {
            cmd.interact = true
            cmd.expect = expected
          }
        } else if (old && t.asset && !retried[s]) {
          assert.equal(t.renown, old.renown)
          assert.equal(t.household, undefined)
          assert.equal(t.asset, 'device')
          assert(!b.loot.some((l) => l.id === old.id))
          // A late request for the other use must not create another
          // recruit, family or research credit for the same item.
          if (s === side) {
            cmd.interact = true
            cmd.expect = old.expected
          } else cmd.discover = { kind: 'lostArts', id: old.id }
          retried[s] = true
        }
        if (cmd.interact || cmd.discover) assert(legalPayload(cmd, cleanInput(cmd), 1))
        input(cmd, s)
      }
      tick()
    }
    const frames = packSeats(game).map(unpack)
    for (const s of SIDES) {
      const t = b.teams[s]
      assert(retried[s] && t.marketAt && t.household === 'market')
      assert.equal(b.sites[s].owner, s)
      assert.equal(t.rescues, 0)
      assert.equal(t.asset, 'device')
      assert.equal(spent(t, 'lostArts'), s === side)
      assert.equal(b.units(s).filter((u) => u.kind === 'repairDrone').length, Number(s === side))
      assert.equal(b.loot.length, 0)
      const journal = new Memory()
      journal.record(frames[s], s, { ox: 0, oy: 0, width: 1, height: 1, z: 1 })
      assert(journal.known.has('ruins'))
      assert(!journal.known.has('wagon'))
      assert.equal(journal.known.has('lostArts'), s === side)
    }
  })

  test('a fully blocked wave spends nothing, then pays once on the next safe wave · ' + side, () => {
    const { game, b, tick } = field(40, {}, 'merchant', 127)
    const t = b.teams[side],
      v = b.sites[side],
      e = foe(side),
      home = CAMPS[side]
    b.creatures = []
    v.owner = side
    t.rally = side
    Object.assign(game.heroes[e], { x: v.x, y: v.y })
    tick(3 * 60)
    const blockade = b.units(e).slice(0, 3)
    Object.assign(blockade[0], home)
    Object.assign(blockade[1], rearLane(side, 1))
    Object.assign(blockade[2], rearLane(side, -1))
    for (const u of b.units(side).slice(0, 4)) {
      u.hp = 0
      game.fallen(u)
      u.vacantUntil = u.rest = 0
    }
    game.army.wave[side] = 0.001
    const before = game.army.reserves[side]
    tick(2)
    assert.equal(t.supply.rear, 'blocked')
    assert.equal(t.supply.sent, 0)
    assert.equal(t.supply.detour, undefined)
    assert.equal(game.army.reserves[side], before)
    assert.equal(game.army.count(game.heroes[side]), 36)
    assert.equal(game.army.wave[side], WAVE_PERIOD)
    Object.assign(game.heroes[e], CAMPS[e])
    for (const u of blockade) Object.assign(u, CAMPS[e])
    tick(WAVE_PERIOD * 60 + 6)
    assert.equal(t.supply.sent, 4)
    assert.equal(t.supply.forward, 3)
    assert.equal(t.supply.destination, side)
    assert.equal(t.supply.detour, undefined)
    assert.equal(game.army.reserves[side], before - 4)
    assert.equal(game.army.count(game.heroes[side]), 40)
    for (const data of packSeats(game))
      assert.deepEqual(unpack(data).basin!.teams[side].supply, t.supply)
  })
}
