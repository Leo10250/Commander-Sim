import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan, TYPES, type Kind } from '../src/game/content'
import { sendFieldOrder } from '../src/game/fieldCommand'
import { HERO_HP, dist2 } from '../src/game/model'
import { deployTrial } from '../src/game/warTrial'
import { pack, unpackSolo } from '../src/game/wire'

function assembly() {
  const game = new Battle(40, 1, {
    growth: true, adventure: true, seed: 351, plans: [defaultPlan(), defaultPlan()],
  }, true)
  deployTrial(game, 'assembly')
  const b = game.basin!, j = b.journey!, f = b.frontier!
  return { game, b, j, f, hero: game.heroes[0], town: f.towns[j.seat] }
}

// Run the local ward clock with two real gardens, keeping the test party at
// their assigned positions and out of the simulation's unrelated skirmishes.
function garden() {
  const scene = assembly()
  const { b, game, j, f, town } = scene
  const point = (dx: number) => ({ x: town.x + 200 + dx, y: town.y })
  const home = j.civilization.build(town, 'healer', false, 1, undefined, point(0))
  const remote = j.civilization.build(f.towns.find(t => t.owner === 0 && t !== town)!, 'healer')
  const gardens = j.civilization.gardens
  const tick = (count: number) => {
    for (let i = 0; i < count; i += 2) {
      game.tick += 2
      gardens.advance([home, remote])
    }
  }
  const add = (kind: Kind, dx: number) => {
    const slot = b.teams[0].muster!.entered
    assert(j.join(point(dx), kind))
    return b.units(0)[slot]
  }
  gardens.advance([home, remote])
  const { teams, gardens: plots } = gardens.view
  return { ...scene, home, remote, tick, point, add, medic: teams[0], plot: plots[0] }
}

test('Knowing both schools and hosting a wolf lodge cannot teach a garden without a shared rescue', () => {
  const { j, town, home, tick, add, medic, plot } = garden()
  assert(j.schools.includes('wolfRider') && j.schools.includes('healer'))
  j.guilds.receive(town, 'wolf')
  j.civilization.build(town, 'wolfRider')
  const rider = add('wolfRider', 72)
  const patient = add('knight', 43)
  tick(90)
  assert(!home.lantern && !medic.lantern)
  rider.hp -= 20
  patient.hp -= 15
  const doses = plot.doses
  tick(90)
  assert.equal(rider.hp, TYPES.wolfRider.hp)
  assert.equal(patient.hp, TYPES.knight.hp)
  assert.equal(plot.doses, doses - 1)
  assert.equal(rider.rescues, 0)
  assert(!home.lantern && !medic.lantern)
})

test('A critical delivery beyond the medic’s reach teaches only that garden', () => {
  const { j, f, home, remote, tick, point, add, medic, plot } = garden()
  const bystander = add('wolfRider', -48)
  const rider = add('wolfRider', 105)
  add('knight', 44)
  j.legion.feat(rider, 'rush')
  assert.equal(j.legion.view?.captain, rider.slot)
  const patient = f.view.folk!.find(p => p.name === 'Aldric')!
  tick(76)
  Object.assign(patient, point(188), { hp: patient.max * .4 })
  const doses = plot.doses
  tick(2)
  assert(medic.relay && !medic.lantern)
  assert(patient.hp < patient.max)
  tick(30)
  assert.equal(patient.hp, patient.max)
  assert.equal(plot.doses, doses - 1)
  assert.equal(bystander.rescues, 0)
  assert.equal(rider.rescues, 1)
  assert.equal(home.lantern?.partner, j.legion.view!.name)
  assert.equal(home.lantern?.patient, patient.name)
  assert(medic.lantern && !medic.relay)
  assert(!remote.lantern && !j.heart.gardens.teams[1].lantern)
})

test('A minor fire drake wound gets a dose but no legend, including if another healer arrived first', () => {
  for (const startingHP of [40, 6]) {
    const { home, tick, add, medic, plot } = garden()
    const rider = add('wolfRider', 105), patient = add('fireDrake', 188)
    patient.hp = startingHP
    const doses = plot.doses
    tick(78)
    assert(medic.relay)
    patient.hp = 40
    tick(30)
    assert.equal(patient.hp, TYPES.fireDrake.hp)
    assert.equal(rider.rescues, 1)
    assert.equal(plot.doses, doses - 1)
    assert(!home.lantern && !medic.lantern)
  }
})

test('A later rider with a critical patient gets priority over the first routine delivery', () => {
  const { home, tick, add, medic } = garden()
  const first = add('wolfRider', 105), drake = add('fireDrake', 188)
  const second = add('wolfRider', -105), knight = add('knight', -188)
  drake.hp = 40
  knight.hp = 9
  tick(108)
  assert.equal(first.rescues, 0)
  assert.equal(drake.hp, 40)
  assert.equal(second.rescues, 1)
  assert.equal(knight.hp, TYPES.knight.hp)
  assert.ok(home.lantern && medic.lantern)
})

test('Losing the courier or the wound before delivery leaves the lesson unearned', () => {
  for (const interruption of ['death', 'replacement', 'departure', 'healed', 'patient replaced', 'different wound']) {
    const { home, tick, add, medic, plot, point } = garden()
    const rider = add('wolfRider', 105), patient = add('knight', 188)
    patient.hp = 14
    const doses = plot.doses
    tick(78)
    assert(medic.relay)
    if (interruption === 'death') rider.hp = 0
    if (interruption === 'replacement') rider.serial++
    if (interruption === 'departure') Object.assign(rider, point(600))
    if (interruption === 'healed') patient.hp = TYPES.knight.hp
    if (interruption === 'patient replaced') patient.serial++
    if (interruption === 'different wound') {
      patient.hp = TYPES.knight.hp
      add('shield', 190).hp = 5
    }
    tick(30)
    assert(!home.lantern && !medic.lantern && !medic.relay)
    assert.equal(rider.rescues, 0)
    assert.equal(plot.doses, doses)
  }
})

test('A fallen soldier beside the garden returns safely without needing a mounted escort', () => {
  const { game, home, tick, add, medic } = garden()
  const rider = add('wolfRider', 72), patient = add('knight', 90)
  patient.hp = 0
  game.fallen(patient)
  tick(100)
  assert(patient.hp)
  assert.equal(rider.rescues, 0)
  assert(!home.lantern && !medic.lantern)
})

test('The lodge hunter earns the lesson only by escorting the original casualty home', () => {
  for (const outcome of ['lost', 'turned back', 'stood at gate', 'completed']) {
    const { j, game, town, home, tick, add, medic, point } = garden()
    const lodge = j.civilization.build(town, 'wolfRider', false, 1, undefined, point(172))
    j.civilization.wolves.advance([lodge])
    const lead = j.heart.wolves.lodges[0].pack[0]
    if (outcome === 'stood at gate') Object.assign(lead, point(90))
    const patient = add('knight', 172)
    const serial = patient.serial
    patient.hp = 0
    game.fallen(patient)
    for (let i = 0; i < 60 && medic.carrying === undefined; i++) tick(2)
    assert(medic.relay && !medic.lantern && !patient.hp)
    if (outcome === 'lost') lead.hp = 0
    if (outcome === 'turned back') Object.assign(lead, point(135))
    // Measure admission itself, before the next regular bedside treatment.
    for (let i = 0; i < 48 && !patient.hp; i++) {
      if (outcome === 'completed') Object.assign(lead, { x: medic.x, y: medic.y })
      tick(2)
    }
    const interrupted = outcome !== 'completed'
    assert.equal(patient.serial, serial)
    assert(patient.hp)
    assert.equal(medic.lantern, !interrupted)
    assert.equal(home.lantern?.partner, interrupted ? undefined : lodge.name)
    assert.equal(patient.hp, interrupted ? Math.ceil(TYPES.knight.hp * .72) : TYPES.knight.hp)
  }
})

function pickup(source: 'troop' | 'lodge') {
  const scene = garden()
  const { town, game, j, add, point, medic, tick } = scene
  const lodge = source === 'lodge' && j.civilization.build(town, 'wolfRider', false, 1, undefined, point(410))
  if (lodge) j.civilization.wolves.advance([lodge])
  const rider = lodge ? j.heart.wolves.lodges[0].pack[0] : add('wolfRider', 410)
  const patient = add('knight', 410)
  patient.hp = 0
  game.fallen(patient)
  for (let i = 0; i < 120 && medic.carrying === undefined; i++) tick(2)
  assert(medic.relay && medic.carrying !== undefined)
  return { ...scene, rider, patient }
}

test('A stretcher cannot take a rider away from a player, a guard post or a horn call', () => {
  for (const order of ['player', 'guard', 'horn']) {
    const { j, game, hero, town, home, add, point, medic, tick } = garden()
    if (order === 'horn') {
      const lodge = j.civilization.build(town, 'wolfRider', false, 1, undefined, point(410))
      j.civilization.wolves.advance([lodge])
      j.heart.wolves.lodges[0].called = game.tick
    } else {
      const rider = add('wolfRider', 410)
      if (order === 'player') hero.slot = rider.slot
      else rider.guard = true
    }
    const patient = add('knight', 410)
    patient.hp = 0
    game.fallen(patient)
    for (let i = 0; i < 120 && medic.carrying === undefined; i++) tick(2)
    assert(medic.carrying !== undefined && !medic.relay, order)
    tick(200)
    assert(patient.hp && !home.lantern, order)
  }
})

test('A free rider stays alongside the litter through real movement, then returns to ordinary duty', () => {
  for (const source of ['troop', 'lodge'] as const) {
    const { game, home, j, medic, rider, patient } = pickup(source)
    const start = { x: rider.x, y: rider.y }, serial = patient.serial
    for (let i = 0; i < 190 && !patient.hp; i++) {
      const previous = { x: rider.x, y: rider.y }
      game.advance()
      assert(dist2(previous, rider) < 28 ** 2)
      assert(dist2(medic, rider) < 160 ** 2)
    }
    assert(dist2(start, rider) > 270 ** 2)
    assert.equal(patient.hp, TYPES.knight.hp)
    assert.equal(patient.serial, serial)
    assert.equal(home.lantern?.rescue, 'escort')
    assert.equal(j.civilization.gardens.escortGoal(rider), undefined)
    assert(!medic.relay)
    if ('formation' in rider) assert.equal(rider.rescues, 1)
  }
})

test('A posting, a new order or a different life breaks an escort without stranding the medic', () => {
  for (const reason of ['post', 'order', 'replacement'] as const) {
    const { game, b, hero, home, j, medic, rider, patient, point } = pickup('troop')
    assert('formation' in rider)
    for (let i = 0; i < 10; i++) game.advance()
    if (reason === 'post') assert.equal(sendFieldOrder(b, 0, [rider.slot], {
      ...point(640), mission: 'guard', site: -1, post: -1,
    }), 1)
    if (reason === 'order') game.army.command(hero, 'follow', game.tick)
    if (reason === 'replacement') rider.serial += 10000
    assert.equal(j.civilization.gardens.escortGoal(rider), undefined)
    for (let i = 0; i < 2; i++) game.advance()
    assert(!medic.relay && medic.carrying !== undefined)
    assert.equal(j.civilization.gardens.escortGoal(rider), undefined)
    if (reason === 'post') assert.equal(rider.group, 1)
    for (let i = 0; i < 210 && !patient.hp; i++) game.advance()
    assert(patient.hp, reason)
    assert(!home.lantern && !medic.lantern && !rider.rescues)
  }
})

test('An ambush drops the original stretcher and releases its rider', () => {
  const { game, b, home, j, medic, rider, patient, tick } = pickup('troop')
  while ((game.tick + 2) % 30) game.advance()
  assert(medic.relay && medic.carrying !== undefined)
  b.wild.roamer('invader', { x: medic.x + 6, y: medic.y }, 260)
  tick(2)
  assert(!medic.relay && medic.carrying === undefined && !home.lantern)
  assert.equal(j.civilization.gardens.escortGoal(rider), undefined)
  assert(j.afterlife.graves.some(a => a.serial === patient.serial))
})

test('Crowning an existing garden gives it a single opening harvest', () => {
  const { j, hero, home, tick, plot } = garden()
  const banner = j.heart.delegates.find(d => d.kind === 'healer')!
  Object.assign(hero, { x: banner.x, y: banner.y })
  const trees = plot.trees.length
  assert(j.found())
  tick(6)
  assert(home.capital)
  assert.equal(plot.trees.length, trees + 4)
  assert.equal(plot.harvest, 2)
})

test('The Orchard oath stocks the founding ward and its horn blooms around the medic', () => {
  const { game, b, j, hero, town } = assembly()
  const banner = j.heart.delegates.find(d => d.kind === 'healer')!
  Object.assign(hero, { x: banner.x, y: banner.y })
  assert(j.found())
  game.advance()
  game.advance()
  const { gardens, teams } = j.heart.gardens
  const plot = gardens.find(p => p.town === town.id)!, medic = teams.find(p => p.town === town.id)!
  assert(plot.trees.length >= 4 && plot.harvest && plot.doses)
  const [near, far] = b.units(0).filter(u => u.hp && !u.guard)
  Object.assign(near, { x: medic.x + 270, y: medic.y, hp: 1 })
  Object.assign(far, { x: medic.x + 560, y: medic.y, hp: 1 })
  Object.assign(hero, { x: medic.x - 230, y: medic.y, hp: 100, invuln: 0 })
  const doses = plot.doses
  assert(b.horn(hero))
  assert.equal(plot.doses, doses - 1)
  assert.equal(near.hp, TYPES[near.kind].hp)
  assert.equal(far.hp, 1)
  assert.equal(hero.hp, HERO_HP)
  assert(hero.invuln > 0)
  assert.equal(j.grove.protect(near, 18), 0)
  assert.equal(j.grove.protect(near, 18), 18)
  assert(!medic.lantern)
  assert.equal(unpackSolo(pack(game)).basin!.journey!.heart!.coronation?.kind, 'healer')
})
