import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { SIDES, foe, type Kingdoms, type Side } from '../src/game/model'
import { replaceTarget } from '../src/game/recruitExchange'
import { pack, unpackExpedition } from '../src/game/wire'
import { withEscorts } from './fieldParty'

function expedition(kingdoms?: Kingdoms) {
  const game = new Battle(40, 1, {
    seed: 351, growth: true, adventure: true, opening: true, expedition: true,
    plans: [defaultPlan(), defaultPlan()], kingdoms,
  }, true)
  const b = game.basin!
  const company = (id: Side) => b.units(0).filter(u => u.hp && u.captain === id)
  const frame = (id: Side) => game.asCaptain(id, () => unpackExpedition(pack(game)).basin!)
  const tick = (n: number) => {
    for (let i = 0; i < n; i++) game.advance()
  }
  return { game, b, company, frame, tick }
}

for (const mode of ['peace', 'war'] as const) {
  test('Each kingdom honors its own soldiers and reselects after a loss in ' + mode, () => {
    const { game, b, company, frame, tick } = expedition(mode)
    withEscorts(game)
    const [host, second] = company(0)
    const [guest, deputy] = company(1)
    Object.assign(second, { merit: 2, stands: 1 })
    deputy.merit = 3
    Object.assign(guest, { merit: 3, rescues: 1 })
    // Credit gained in the opposite player's turn still belongs to the soldier.
    game.asCaptain(1, () => b.gain(0, host))
    b.gain(0, guest)
    tick(30)
    for (const id of SIDES) {
      const view = frame(id)
      const t = view.teams[0], leader = id ? guest : host
      assert.ok(view.journey!.company!.includes(t.captain))
      assert.equal(t.captain, leader.slot)
      assert.equal(t.captainSerial, leader.serial)
      assert.equal(t.exploits, id ? 8 : 5)
      assert.equal(t.captainRescues, id ? 1 : 0)
      assert.equal(t.captainKills, 1)
      assert.equal(game.armyLeader(0, leader), game.captain(id))
    }

    // A loss from the other player's turn must not publish their next merit update.
    guest.merit++
    game.asCaptain(1, () => b.fight.hurt(host, 1e5, game.heroes[1]))
    const hostAfter = frame(0).teams[0]
    assert.equal(hostAfter.captain, second.slot)
    assert.equal(hostAfter.captainStands, 1)
    assert.equal(hostAfter.captainKills, 0)
    assert.equal(frame(1).teams[0].exploits, 8)
    b.fight.hurt(guest, 1e5, game.heroes[1])
    assert.equal(frame(1).teams[0].captain, deputy.slot)
    assert.equal(frame(0).teams[0].captain, second.slot)
    b.fight.hurt(deputy, 1e5, game.heroes[1])
    const empty = frame(1).teams[0]
    assert.equal(empty.captain, -1)
    assert.equal(empty.captainSerial, 0)
    assert.equal(empty.exploits, 0)
    assert.deepEqual([empty.captainKills, empty.captainRescues, empty.captainStands], [0, 0, 0])
  })
}

for (const id of SIDES) {
  test('A full kingdom protects its newly honored regular from permanent exchange, seat ' + id, () => {
    const { game, b, company, frame, tick } = expedition('peace')
    withEscorts(game)
    const j = b.journey!, rush = j.nations.rush
    const h = game.captain(id)
    const [guard, archer] = company(id)
    // Only the two original regulars qualify for the specialist exchange.
    game.asCaptain(id, () => {
      while (j.join(h, 'healer')) continue
    })
    const site = { id: 91, x: h.x, y: h.y, at: 0, kind: 'giant' as const, stage: 2 as const,
      claimed: true, known: true, stock: 3, cut: 3, sold: 0, changed: 0, captain: id }
    rush.view.sites.push(site)
    const offers = () => frame(id).journey!.replacements!
    const [first, other] = offers()
    assert.equal(first.slot, guard.slot)
    assert.equal(other.slot, archer.slot)
    guard.merit = 1
    company(foe(id))[0].merit = 2
    // A correctly identified regular must be protected even before the next refresh.
    const request = replaceTarget(site.id, { ...first, merit: guard.merit })
    assert.deepEqual(offers().map(c => c.slot), [archer.slot])
    assert.equal(game.asCaptain(id, () => rush.act(request)), false)
    assert.equal(b.realms!.team(id).captain, -1)
    tick(30)
    assert.equal(frame(id).teams[0].captain, guard.slot)
    assert.equal(game.asCaptain(id, () => rush.act(request)), false)
    assert.ok(game.asCaptain(id, () => rush.act(replaceTarget(site.id, other))))
    assert.equal(archer.kind, 'giant')
    assert.equal(guard.serial, first.serial)
    assert.equal(guard.merit, 1)
  })
}

test('Shared co-op keeps one honor across both companies and reselects it on a loss', () => {
  const { game, b, company, frame, tick } = expedition()
  withEscorts(game)
  const [host] = company(0), [guest] = company(1)
  host.merit = 1
  guest.merit = 2
  tick(30)
  for (const id of SIDES) assert.equal(frame(id).teams[0].captain, guest.slot)
  b.fight.hurt(guest, 1e5, game.heroes[1])
  for (const id of SIDES) assert.equal(frame(id).teams[0].captain, host.slot)
})

test('The rival keeps its possessed honoree until the borrowed body falls', () => {
  const { game, b, frame, tick } = expedition('war')
  const rival = game.heroes[1]
  rival.hp = 0
  tick(1)
  assert.ok(rival.slot >= 0 && rival.hp)
  const soldier = b.units(1)[rival.slot]
  assert.equal(soldier.hp, 0)
  b.gain(1, soldier)
  tick(29)
  for (const id of SIDES) {
    const teams = frame(id).teams
    assert.equal(teams[1].captain, soldier.slot)
    assert.equal(teams[1].captainSerial, soldier.serial)
    assert.equal(teams[0].captain, -1)
  }
  rival.hp = 0
  tick(1)
  assert.equal(b.teams[1].captain, -1)
})

for (const mode of ['peace', 'war', undefined] as const) {
  test((mode ?? 'shared') + ' · last stands count surviving soldiers against their own kingdom', () => {
    const { game, b, company, frame, tick } = expedition(mode)
    const first = mode === 'war' ? 1 : 0, other = foe(first)
    for (const id of SIDES) game.asCaptain(id, () => {
      const size = id === first ? 10 : 8
      for (let n = company(id).length; n < size; n++) assert.ok(b.journey!.join(game.captain(id), 'warrior'))
    })
    assert.deepEqual([company(first).length, company(other).length], [10, 8])
    const survivors = [company(0)[0], company(1)[0]]
    const loseAllButOne = (id: Side) => {
      for (const u of company(id).slice(1)) assert.ok(b.fight.hurt(u, 1000, game.heroes[1]))
      assert.equal(company(id).length, 1)
    }
    const defend = (...seats: Side[]) => {
      const targets = seats.map(id => {
        const u = survivors[id]
        u.wait = 0
        return b.wild.roamer('guard', { x: u.x + 8, y: u.y }, 500)
      })
      const start = game.tick
      tick(19)
      for (const id of seats) assert.ok(survivors[id].actionAt! > start)
      for (const target of targets) {
        assert.ok(target.hp < target.max)
        b.wild.retireRoamer(target)
      }
    }
    const check = (id: Side, stands: number) => {
      const u = survivors[id], view = frame(id)
      assert.deepEqual([u.merit, u.stands], [stands * 2, stands])
      const row = view.journey!.service!.find(r => r[0] === u.slot)!
      assert.deepEqual([row[1], row[2], row[5] ?? 0], [u.serial, stands * 2, stands])
      if (mode) assert.equal(view.teams[0].captainStands, stands)
    }

    // One survivor out of ten qualifies, even with eight healthy allies elsewhere.
    tick(280)
    loseAllButOne(first)
    defend(first)
    check(first, 0)
    tick(1)
    check(first, mode ? 1 : 0)
    check(other, 0)

    // One of eight is above 12%. The shared army is now down to two of eighteen.
    tick(280)
    loseAllButOne(other)
    defend(first, other)
    tick(1)
    check(first, 1)
    check(other, mode ? 0 : 1)
  })
}
