import assert from 'node:assert/strict'
import test from 'node:test'
import { BANK, CROSSINGS } from '../src/game/atlas'
import { Battle } from '../src/game/battle'
import { defaultPlan, type Scenario } from '../src/game/content'
import { isWater, SITE_RADIUS } from '../src/game/map'
import { dist2, MID, STEP, type Fighter, type Side, type Vec } from '../src/game/model'
import { adventureReturn } from '../src/game/revival'
import { fieldHealth } from '../src/game/vitals'

function world(mode?: 'shared' | 'war' | 'peace') {
  const scenario: Scenario = {
    seed:351, growth:true, adventure:true, opening:true,
    ...(mode && {expedition:true as const, kingdoms:mode === 'shared' ? undefined : mode}),
    plans:[defaultPlan(), defaultPlan()],
  }
  const game = new Battle(40, 1, scenario, true)
  const b = game.basin!, towns = b.frontier!.towns
  const [port, orchard] = towns
  // Keep the actual terrain, survey, banners and collision rules.
  b.creatures.length = 0
  function own(id: number, captain: Side = 0) {
    const t = towns[id]
    t.owner = 0
    t.danger = false
    if (t.site >= 0) {
      b.sites[t.site].owner = 0
      b.realms?.occupiedSite(t.site, captain)
    } else {
      Object.assign(b.wilderness[t.wild], {owner:0, guards:0})
      b.realms?.occupiedWild(t.wild, captain)
    }
  }
  function fall(h: Fighter, at: Vec) {
    Object.assign(h, {x:at.x, y:at.y, hp:0})
    game.advance()
    assert.ok(h.back && h.lastDeath)
    h.back = STEP
  }
  return { game, b, port, orchard, own, fall, hero:game.heroes[0] }
}

test('solo return chooses the nearest pledged town, including a wild settlement, by the original death site', () => {
  const { game, b, hero, own, port, orchard, fall } = world()
  own(orchard.id)
  own(port.id)
  b.journey!.seat = orchard.id
  fall(hero, {x:port.x - 330, y:port.y})
  game.advance()
  assert.ok(dist2(hero, port) < 150 ** 2)
  assert.equal(hero.hp, fieldHealth(hero))
  assert.ok(hero.invuln > 0 && hero.lastDeath)
  assert.ok(b.supply.clear(0, hero))
})

test('a crowned ruler releases the borrowed soldier in place and returns near the original defeat', () => {
  const { game, b, hero, own, port, orchard, fall } = world()
  own(orchard.id)
  own(port.id)
  const j = b.journey!
  j.founded = true
  j.seat = orchard.id
  assert.ok(j.join(orchard, 'shield'))
  fall(hero, {x:port.x, y:port.y - 310})
  const body = b.units(0)[hero.slot]
  assert.ok(body && hero.hp && dist2(hero, orchard) < 100 ** 2)
  game.advance()
  assert.ok(body.hp && dist2(body, orchard) < 100 ** 2)
  assert.equal(hero.slot, -1)
  assert.ok(dist2(hero, port) < 150 ** 2)
})

test('a besieged or freshly captured square cannot serve as a refuge or a generic flag', () => {
  for (const reason of ['alarm', 'contested', 'capture']) {
    const { game, b, hero, own, port, orchard, fall } = world()
    own(orchard.id)
    own(port.id)
    fall(hero, {x:orchard.x + 475, y:orchard.y - 200})
    if (reason === 'alarm') orchard.danger = true
    if (reason === 'contested') b.sites[orchard.site].contested = true
    if (reason === 'capture') b.sites[orchard.site].owner = 1
    game.advance()
    assert.ok(dist2(hero, port) < 150 ** 2, reason)
  }
})

test('before the first pledge, use a known peaceful town without occupying its flag', () => {
  const { game, b, hero, orchard, fall } = world()
  Object.assign(hero, {x:orchard.x - 400, y:orchard.y})
  b.survey[0].refresh(b, 0)
  assert.ok(b.survey[0].known(orchard))
  fall(hero, hero)
  game.advance()
  assert.ok(dist2(hero, orchard) > SITE_RADIUS ** 2 && dist2(hero, orchard) <= 200 ** 2)
  assert.equal(b.sites[orchard.site].owner, -1)
  assert.equal(b.journey!.seat, -1)
})

test('a landless adventurer can regroup with a surviving escort without taking their body', () => {
  const { game, b, hero, fall } = world()
  assert.ok(b.journey!.join({x:hero.x + 360, y:hero.y}, 'shield'))
  const escort = b.units(0).find(u => u.hp)!
  fall(hero, hero)
  game.advance()
  assert.ok(hero.hp && escort.hp && dist2(hero, escort) < 120 ** 2)
  assert.equal(hero.slot, -1)
})

test('a surrounded co-op captain is skipped, even when every adjacent landing fails', () => {
  const { game, b, hero, orchard, own, fall } = world('shared')
  own(orchard.id)
  const guest = game.partner!, enemy = game.heroes[1]
  fall(guest, {x:orchard.x + 400, y:orchard.y})
  Object.assign(enemy, {x:hero.x, y:hero.y})
  game.advance()
  assert.ok(guest.hp && dist2(guest, orchard) < 150 ** 2)
  assert.ok(dist2(guest, enemy) >= 200 ** 2 && b.supply.clear(0, guest))
})

for (const mode of ['peace', 'war'] as const) {
  test(mode + ' applies the guest’s own bell choices and checks whether the host is hostile', () => {
    const { game, b, port, orchard, own, hero } = world(mode)
    const guest = game.partner!, dead = b.journey!.unliving
    const foreign = dead.parish.bell({x:1910, y:1850}, -1)
    foreign.captain = 0
    foreign.state = 'bound'
    game.withPartner(() => {
      dead.crown.view.raised = 14
      for (const town of [port, orchard]) {
        own(town.id, 1)
        const bell = dead.parish.bell(town, town.id)
        bell.captain = 1
        bell.state = 'free'
        dead.crown.conquer(bell)
      }
    })
    Object.assign(hero, {x:orchard.x, y:orchard.y})
    Object.assign(guest, {x:orchard.x + 600, y:orchard.y, hp:0})
    game.advance()
    assert.ok(!guest.back && guest.invuln === 3)
    assert.ok(dist2(guest, mode === 'war' ? port : orchard) < 150 ** 2)
    assert.equal(dead.crown.view.nextLife, 0)
    assert.equal(game.withPartner(() => dead.crown.view.nextLife), game.tick + 3600)
  })

  test(mode + ' keeps the guest in their own nearest town, independent of the host and their distant capital', () => {
    const { game, b, port, orchard, own, fall } = world(mode)
    own(12, 1)
    own(orchard.id, 0)
    own(port.id, 1)
    const guest = game.partner!
    assert.equal(game.withPartner(() => b.journey!.seat), 12)
    fall(guest, {x:orchard.x + 300, y:orchard.y - 120})
    game.advance()
    assert.ok(guest.hp && dist2(guest, port) < 150 ** 2)
    assert.ok(dist2(guest, orchard) > 620 ** 2)
    assert.equal(game.seatId, 0)
  })
}

test('war checks the other blue army, its tower and pending attacks even with no AI nearby', () => {
  const { game, b, hero, orchard, own } = world('war')
  own(orchard.id)
  const guest = game.partner!
  assert.ok(game.asCaptain(1,()=>b.journey!.join(guest,'shield')))
  const soldier = b.units(0).find(u => u.hp && u.captain === 1)!
  hero.lastDeath = {x:orchard.x + 350, y:orchard.y}
  const here = {x:orchard.x, y:orchard.y}
  const away = {x:100, y:100}
  const check = () => {
    const point = adventureReturn(b, hero)!
    assert.ok(dist2(point, orchard) > 190 ** 2)
  }
  Object.assign(guest, here)
  check()
  Object.assign(guest, away)
  Object.assign(soldier, here)
  check()
  Object.assign(soldier, away)
  const tower = game.withPartner(() => b.land.add(0, -1, 'tower', here, true))
  check()
  tower.hp = 0
  assert.ok(b.fight.warn('volley', 0, guest, here, 180, 1, 20))
  check()
  b.zones.length = 0
  assert.ok(dist2(adventureReturn(b, hero)!, orchard) < 150 ** 2)
})

test('a distant partner does not drag the player away from a nearby home', () => {
  const { game, b, hero, orchard, own } = world('shared')
  own(orchard.id)
  hero.lastDeath = {x:orchard.x - 280, y:orchard.y}
  Object.assign(game.partner!, {x:6500, y:3100})
  assert.ok(dist2(adventureReturn(b, hero)!, orchard) < 150 ** 2)
})

test('a co-op return stays on the accessible side of a broken crossing', () => {
  const { game, b, hero } = world('shared')
  const y = CROSSINGS[0]
  b.journey!.walking.breaches.push({y, at:game.tick})
  Object.assign(game.partner!, {x:MID.x - 32, y})
  hero.lastDeath = {x:MID.x - 400, y}
  const p = adventureReturn(b, hero)!
  assert.ok(!isWater(p, false) && p.x <= MID.x - 30 && p.x >= MID.x - BANK - 100)
  assert.ok(dist2(p, game.partner!) < 120 ** 2)
})

test('an exhausted search waits for safe ground without losing a life or dropping the death marker', () => {
  const { game, b, hero, fall } = world()
  fall(hero, hero)
  const life = hero.life, site = hero.lastDeath
  const clear = b.supply.clear
  b.supply.clear = () => false
  game.advance()
  assert.ok(!hero.hp && hero.back > 0)
  assert.equal(hero.life, life)
  assert.equal(hero.lastDeath, site)
  b.supply.clear = clear
  hero.back = STEP
  game.advance()
  assert.ok(hero.hp && hero.invuln && !hero.back)
  assert.equal(hero.life, life + 1)
  assert.equal(hero.lastDeath, site)
})

test('falling in the middle of a hostile town retreats just beyond its longest tower range', () => {
  const { b, hero, orchard } = world()
  b.sites[orchard.site].owner = orchard.owner = 1
  hero.lastDeath = {x:orchard.x, y:orchard.y}
  const point = adventureReturn(b, hero)!
  assert.ok(dist2(point, orchard) >= 620 ** 2 && dist2(point, orchard) <= 761 ** 2)
})
