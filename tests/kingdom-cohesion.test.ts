import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { foe, neutral, SIDES, type Kingdoms, type Side } from '../src/game/model'
import { pack, unpackExpedition } from '../src/game/wire'

function charge(kingdoms: Kingdoms | undefined, lead: Side) {
  const game = new Battle(40, 1, {
    seed: 351, growth: true, adventure: true, opening: true, expedition: true,
    kingdoms, plans: [defaultPlan(), defaultPlan()],
  }, true)
  const b = game.basin!, journey = b.journey!
  b.creatures = []
  const company = (seat: Side) => b.units(0).filter(u => u.hp && u.captain === seat)
  const view = (seat: Side) => game.asCaptain(seat, () => unpackExpedition(pack(game)).basin!.teams[0])
  const step = (ticks: number) => { for (let i = 0; i < ticks; i++) game.advance() }
  // Era II admits 80 soldiers in a shared kingdom. In a war give the other ruler
  // a smaller company so halving the combined roster cannot yield the right threshold.
  for (const seat of SIDES) game.asCaptain(seat, () => {
    journey.founded = true
    b.teams[0].era = 1
    const hero = game.heroes[0]
    const size = kingdoms === 'war' && seat !== lead ? 30 : 40
    for (let i = company(seat).length; i < size; i++) {
      const at = { x: hero.x + (i % 8 - 4) * 18, y: hero.y + (Math.floor(i / 8) - 2) * 18 }
      assert(journey.join(at, 'warrior'))
    }
    assert.equal(company(seat).length, size)
    game.input(0, { ...neutral(), order: 'charge' })
  })
  step(96)
  for (const seat of SIDES) assert.equal(game.captain(seat).order, 'charge')
  const lose = (seat: Side, count: number) => {
    const victims = company(seat).filter(u => u.kind === 'warrior').slice(0, count)
    assert.equal(victims.length, count)
    for (const u of victims) assert(b.fight.hurt(u, 5000, game.heroes[1]))
  }
  const regrouping = (seat: Side) => company(seat).some(u => u.rotation?.task === 'regroup')
  return { game, view, step, lose, regrouping }
}

for (const seat of SIDES) {
  const other = foe(seat)
  for (const mode of ['peace', 'war'] as const)
    test(mode + ' · casualty alarms and regrouping use captain ' + seat + '’s own issued troops', () => {
      const { game, view, step, lose, regrouping } = charge(mode, seat)
      // Five nearby losses shake a charge of 40. Eight in 15 seconds sound the alarm.
      lose(seat, 4)
      step(12)
      assert.equal(view(seat).regrouping, false)
      lose(seat, 1)
      step(24)
      assert(view(seat).regrouping && regrouping(seat))
      assert(!view(other).regrouping && !regrouping(other))

      lose(seat, 2)
      step(2)
      assert.equal(view(seat).signals.warned, -1)
      lose(seat, 1)
      step(2)
      const own = view(seat).signals, theirs = view(other).signals
      assert.deepEqual([own.recent, own.losses, own.warned], [8, 8, game.tick])
      assert.deepEqual([theirs.recent, theirs.losses, theirs.warned], [0, 0, -1])
    })

  test('co-rulers pool casualties when captain ' + seat + ' takes the first losses', () => {
    const { game, view, step, lose, regrouping } = charge(undefined, seat)
    // One kingdom of 80 needs ten nearby losses to regroup and sixteen to warn both rulers.
    lose(seat, 8)
    lose(other, 1)
    step(12)
    for (const id of SIDES) assert.equal(view(id).regrouping, false)
    lose(other, 1)
    step(24)
    for (const id of SIDES) assert(view(id).regrouping && regrouping(id))
    lose(other, 5)
    step(2)
    for (const id of SIDES) assert.equal(view(id).signals.warned, -1)
    lose(other, 1)
    step(2)
    for (const id of SIDES) {
      const { recent, losses, warned } = view(id).signals
      assert.deepEqual([recent, losses, warned], [16, 16, game.tick])
    }
  })
}
