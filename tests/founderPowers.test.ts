import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { divePoint, diveTime } from '../src/game/emberCrown'
import { dist2 } from '../src/game/model'
import { deployTrial } from '../src/game/warTrial'

// Take the real oath, then isolate a second town so its patrol is the only
// one fighting. Every oath in this assembly knows all three schools.
function colony(oath: 'wolfRider' | 'fireDrake' | 'healer', school: 'wolfRider' | 'fireDrake') {
  const game = new Battle(40, 1, {
    seed: 351, growth: true, adventure: true, plans: [defaultPlan(), defaultPlan()],
  }, true)
  deployTrial(game, 'assembly')
  const b = game.basin!, j = b.journey!, hero = game.heroes[0]
  const banner = j.heart.delegates.find((d) => d.kind === oath)!
  hero.x = banner.x
  hero.y = banner.y
  assert(j.found())
  assert(j.schools.includes(school))
  const town = b.frontier!.towns[j.pledged.find((id) => id !== j.seat)!]
  const home = j.civilization.build(town, school)
  assert(!home.capital)
  b.creatures = []
  hero.x = home.x + 350
  hero.y = home.y
  const patrol = school === 'wolfRider' ? j.civilization.wolves : j.civilization.dragons
  const step = (ticks: number) => {
    for (let i = 0; i < ticks; i++) {
      game.tick++
      patrol.advance([home])
    }
  }
  step(2)
  return { b, game, home, hero, step, heart: j.heart }
}

test('a young Wolf lodge answers the horn and runs down a real raider before earning a trophy', () => {
  const { b, home, hero, step, heart } = colony('wolfRider', 'wolfRider')
  const lodge = heart.wolves.lodges[0]
  const pack = [...lodge.pack]
  assert.equal(pack.length, 7)
  assert.equal(lodge.trophies, 0)
  const raider = b.wild.roamer('raider', hero, 480)
  assert(b.horn(hero))
  step(12)
  assert.equal(lodge.duty, 'ambush')
  assert.equal(raider.hp, raider.max)
  assert(pack.every((u) => dist2(u, home) < 110 ** 2))
  step(108)
  assert(raider.hp < raider.max)
  assert(pack.some((u) => u.bite > 0 && lodge.pack.includes(u)))
})

test('a lodge under a different oath still needs its hunt trophy', () => {
  const { b, game, hero, heart } = colony('healer', 'wolfRider')
  const lodge = heart.wolves.lodges[0]
  assert.equal(lodge.pack.length, 5)
  assert(b.horn(hero))
  assert(lodge.called < 0)
  lodge.trophies++
  b.teams[0].horn = 100
  assert(b.horn(hero))
  assert.equal(lodge.called, game.tick)
})

test('a royal lodge takes a distant caravan under escort without a horn', () => {
  const { b, home, step, heart } = colony('wolfRider', 'wolfRider')
  const wagons = b.frontier!.wagons
  wagons.length = 0
  wagons.push({
    from: home.town, to: heart.coronation!.town, kind: 'settlers', load: 3, dir: 0,
    x: home.x + 1800, y: home.y,
  })
  step(12)
  const lodge = heart.wolves.lodges[0]
  assert.equal(lodge.duty, 'escort')
  assert(lodge.called < 0)
})

test('an Ember wing dives through three successive targets once per horn', () => {
  const { b, game, hero, step, heart } = colony('fireDrake', 'fireDrake')
  const wing = heart.dragons.wings[0]
  const middle = b.wild.roamer('invader', hero, 480)
  const start = { x: wing.x, y: wing.y }
  assert(b.horn(hero))
  assert.equal(dist2(wing, start), 0)
  step(10)
  const shot = wing.fire!
  assert(shot.dive)
  const first = b.wild.roamer('invader', divePoint(shot, 0), 480)
  const last = b.wild.roamer('invader', divePoint(shot, 2), 480)
  const victims = [first, middle, last]
  for (let i = 0; i < 3; i++) {
    step(shot.at + diveTime(i) - game.tick)
    assert.equal(shot.dive.hits, i + 1)
    assert(victims.every((m, index) => (m.hp < m.max) === (index <= i)))
  }
  assert(shot.landed)
  assert.equal(heart.dragons.keepers[0].sorties, 1)
  assert(dist2(wing, start) > 240 ** 2)
  step(108)
  assert(wing.fire && wing.fire.at > shot.at)
  assert.equal(wing.fire.dive, undefined)
})

test('other oaths can call a learned roost for a normal single blast', () => {
  const { b, hero, step, heart } = colony('healer', 'fireDrake')
  const target = b.wild.roamer('invader', hero, 480)
  assert(b.horn(hero))
  step(70)
  const wing = heart.dragons.wings[0]
  assert(wing.called !== undefined && wing.fire?.landed)
  assert.equal(wing.fire.dive, undefined)
  assert(target.hp < target.max)
})

test('a royal wing finishes a patrol shot before diving, and losing the roost interrupts the pass', () => {
  const { b, hero, home, step, heart } = colony('fireDrake', 'fireDrake')
  const wing = heart.dragons.wings[0]
  const target = b.wild.roamer('invader', { x: home.x + 410, y: home.y }, 480)
  step(10)
  const patrol = wing.fire!
  assert(patrol && !patrol.dive)
  assert(b.horn(hero))
  step(54)
  assert(patrol.landed && target.hp < target.max)
  step(48)
  assert(wing.fire?.dive)
  const hp = target.hp
  home.owner = 1
  step(66)
  assert.equal(wing.called, undefined)
  assert(!wing.fire?.dive)
  assert.equal(target.hp, hp)
})
