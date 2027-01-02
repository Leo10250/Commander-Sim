import assert from 'node:assert/strict'
import { withEscorts } from './fieldParty'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan, kindIndex } from '../src/game/content'
import { dist2, neutral, type Fighter, type Vec } from '../src/game/model'

test('two rulers pledge separate towns, keep their armies and return beside each other after founding', () => {
  const game = new Battle(40, 1, {
    seed: 351, growth: true, adventure: true, opening: true, expedition: true,
    plans: [defaultPlan(), defaultPlan()],
  }, true)
  const b = game.basin!, journey = b.journey!
  const [capital, second] = b.frontier!.towns
  const host = game.heroes[0], guest = game.partner!
  const move = (h: Fighter, p: Vec) => { h.x = p.x; h.y = p.y }
  const step = (ticks: number) => { for (let i = 0; i < ticks; i++) game.advance() }

  assert.equal(journey.followers,0)
  withEscorts(game)
  step(6)
  move(host, capital)
  for (const guard of b.wild.militia(capital.wild)) b.wild.damage(guard, 3000, 0, true, true)
  journey.win(capital)
  assert(journey.found(-1))
  step(18)
  move(guest, second)
  journey.win(second)
  assert(!journey.ready)
  game.withPartner(() => {
    assert.equal(journey.view.town, second.id)
    assert(journey.found(-1))
    assert(!journey.found(-1))
  })
  step(12)
  assert.equal(journey.pledged.length, 2)
  assert(journey.opening!.build('tower', capital.id))
  step(360)
  for (const m of b.creatures) {
    if (m.hp && b.frontier!.horde?.destination(m) === capital.id) b.wild.damage(m, 3000, 0, true, true)
  }
  for (let i = 0; i < 120 && !journey.envoy?.arrived; i++) step(6)
  move(host, second)
  move(guest, capital)
  assert(!journey.view.ready)
  assert(game.withPartner(() => journey.found(kindIndex.pike)))
  assert(journey.founded)
  assert(!journey.found(kindIndex.pike))

  const cmd = { ...neutral(), order: 'follow' as const }
  assert(game.receivePartner({ round: 1, tick: game.tick, life: guest.life, sample: 1, id: 1, cmd }, cmd))
  step(1)
  assert.equal(game.armyLeader(0,b.units(0)[2]), guest)
  assert.equal(game.armyLeader(0,b.units(0)[0]), host)
  assert.equal(game.partnerSeat!.ack.last, 1)
  assert.equal(game.seats[0].ack.last, 0)
  guest.invuln = 0
  game.hitHero(guest, game.heroes[1], 7000, 0)
  step(1)
  assert(guest.back && !host.back)
  assert.equal(guest.slot, -1)
  assert.equal(game.armyLeader(0,b.units(0)[2]), guest)
  step(156)
  assert(guest.hp && dist2(guest, host) < 120 ** 2)
  assert.equal(game.heroes[0], host)
  assert.equal(game.partner, guest)
})
