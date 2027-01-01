import assert from 'node:assert/strict'
import test from 'node:test'
import { guestOrder } from '../src/game/adventureOrders'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { Button, neutral, type Side } from '../src/game/model'
import { pack, unpackExpedition } from '../src/game/wire'
import { fieldActions } from '../src/view/fieldActions'

function scene(kingdoms: 'peace' | 'war') {
  const game = new Battle(40, 1, {
    seed: 351, growth: true, adventure: true, opening: true, expedition: true, kingdoms,
    plans: [defaultPlan(), defaultPlan()],
  }, true)
  const journey = game.basin!.journey!
  const actions = (seat: Side) => game.asCaptain(seat, () => {
    const frame = unpackExpedition(pack(game))
    if (seat) frame.visiting = true
    return fieldActions(frame).map(action => action.id)
  })
  const step = (ticks: number) => {
    for (let i = 0; i < ticks; i++) game.advance()
  }
  return { game, journey, wing: journey.roost.view, guest: game.captain(1), host: game.captain(0), actions, step }
}

for (const kingdoms of ['peace','war'] as const) {
  test(kingdoms + ' keeps Ember and her flight controls with the guest who hatched her', () => {
    const { game, journey, wing, guest, host, actions, step } = scene(kingdoms)
    Object.assign(guest, wing.egg)
    journey.roost.advance()
    assert.equal(wing.stage, 'carried')
    assert.equal(journey.roost.owner, 1)
    assert.equal(journey.dragon.partnerOwned, true)
    wing.heat = 1
    journey.roost.advance()
    wing.growth = 1
    journey.roost.advance()
    assert.equal(wing.stage, 'grown')
    assert.equal(game.asCaptain(1, () => game.basin!.teams[0].horn), 100)
    assert.ok(guestOrder({type:'ride',round:1}, game))
    assert.ok(actions(1).includes('ride'))
    assert.ok(!actions(0).includes('ride'))
    journey.roost.rider.toggle()
    assert.ok(!wing.mounted)
    game.asCaptain(1, () => {
      journey.roost.rider.toggle()
      game.input(0, {...neutral(), dx:1, press:Button.dash})
    })
    assert.ok(actions(1).includes('ride:land'))
    assert.equal(journey.dragon.partnerMounted, true)
    assert.equal(journey.dragon.mounted, false)
    journey.roost.rider.toggle()
    const start = guest.x
    step(6)
    assert.ok(guest.x > start + 60)
    assert.equal(wing.ally?.x, guest.x)
    assert.notEqual(host.x, guest.x)
    game.asCaptain(1, () => journey.roost.rider.toggle())
    assert.ok(!wing.mounted)

    Object.assign(host, { x:guest.x + 100, y:guest.y, invuln:0 })
    const before = host.hp
    game.asCaptain(1, () => journey.sky.burn(wing.ally!, host, 25, 50, true, new Set()))
    assert.equal(host.hp < before, kingdoms === 'war')
  })
}

test('a dropped egg can change hands before it hatches', () => {
  const { game, journey, wing, guest, host } = scene('peace')
  Object.assign(guest, wing.egg)
  journey.roost.advance()
  guest.hp = 0
  journey.roost.advance()
  assert.equal(wing.stage, 'lost')
  Object.assign(host, wing.egg)
  journey.roost.advance()
  assert.equal(wing.stage, 'carried')
  assert.equal(journey.roost.owner, 0)
  assert.equal(guestOrder({type:'ride', round:1}, game), false)
})

test('a guest riding a beam controls the trip and its return pad', () => {
  const { game, guest, host, journey, actions, step } = scene('peace')
  const shuttle = journey.harvesters
  game.asCaptain(1, () => shuttle.trial('abduction'))
  step(18)
  assert.ok(actions(1).some(id => id.startsWith('harvest:ride:')))
  assert.ok(guestOrder({type:'harvest',round:1,order:false}, game))
  const origin = {x:guest.x,y:guest.y}
  game.asCaptain(1, () => shuttle.act(false))
  assert.ok(actions(1).includes('harvest:jump'))
  assert.equal(journey.harvest.flight, undefined)
  Object.assign(host, origin)
  shuttle.act(false)
  assert.ok(actions(1).includes('harvest:jump'))
  step(140)
  const gate = game.asCaptain(1, () => journey.harvest.gate)
  assert.ok(gate)
  assert.equal(journey.harvest.gate, undefined)
  assert.ok(Math.abs(guest.x - shuttle.view.mother.x) < 160)
  assert.ok(Math.abs(host.x - shuttle.view.mother.x) > 300)
})

test('In a shared realm the guest sees the host on the same mount without receiving flight controls',()=>{
  const game=new Battle(40,1,{seed:351,growth:true,adventure:true,opening:true,expedition:true,
    plans:[defaultPlan(),defaultPlan()]},true)
  const j=game.basin!.journey!,roost=j.roost,wing=roost.view
  Object.assign(game.captain(0),wing.egg)
  roost.advance()
  wing.heat=1
  roost.advance()
  wing.growth=1
  roost.advance()
  roost.rider.toggle()
  assert.ok(wing.mounted)
  game.withPartner(()=>{
    const visitor=unpackExpedition(pack(game)).basin!.journey!.dragon
    assert.ok(visitor.partnerMounted)
    assert.ok(!visitor.mounted)
  })
  assert.ok(wing.mounted)
})
