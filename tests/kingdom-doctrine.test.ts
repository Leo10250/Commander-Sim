import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { eraSeconds } from '../src/game/campaignTime'
import { defaultPlan, MILESTONES, type Lineage } from '../src/game/content'
import { generation } from '../src/game/doctrine'
import { SETTLEMENTS } from '../src/game/kingdom'
import { dist2, foe, neutral, SIDES, type Kingdoms, type Side } from '../src/game/model'
import { FieldIntel, visibility } from '../src/game/vision'
import { pack, unpackExpedition } from '../src/game/wire'
import { lead } from '../src/view/basinFX'
import { reward } from '../src/view/expedition'
import { wagonCard } from '../src/view/signals'
import { withEscorts } from './fieldParty'

function expedition(kingdoms?: Kingdoms, seed = 351) {
  const game = new Battle(40, 1, {
    seed, growth: true, adventure: true, opening: true, expedition: true,
    kingdoms, plans: [defaultPlan(), defaultPlan()],
  }, true)
  const b = game.basin!, j = b.journey!
  const tick = (n = 1) => { for (let i = 0; i < n; i++) game.advance() }
  const frame = (seat: Side) => game.asCaptain(seat, () => unpackExpedition(pack(game)))
  const company = (seat: Side) => {
    const f = frame(seat)
    return f.basin!.journey!.company!.map(i => f.armies[0][i].kind!)
  }
  const choose = (seat: Side, lineage: Lineage) =>
    game.asCaptain(seat, () => game.input(0, { ...neutral(), lineage }))
  const nextEra = (era: 1 | 2) => {
    for (const seat of SIDES) game.asCaptain(seat, () => { b.teams[0].points = MILESTONES[era] })
    game.tick += eraSeconds(b.teams[0], game.tick) * 60
    tick(2)
  }
  const promote = (size = 10) => {
    b.creatures = []
    // Fill each company at the first era boundary without discarding veterans.
    for (const seat of SIDES) game.asCaptain(seat, () => {
      j.founded = true
      const present = b.units(0).filter(u => u.hp && u.captain === seat).length
      for (let i = present; i < size; i++) assert(j.join(game.heroes[0], 'warrior'))
    })
    nextEra(1)
  }
  return { game, b, j, tick, frame, company, choose, promote, nextEra }
}

for (const mode of ['peace', 'war'] as const)
  test(mode + ' · simultaneous civilization choices retrain each ruler’s own company', () => {
    const { promote, choose, tick, company, nextEra } = expedition(mode)
    promote()
    choose(0, 'industry')
    choose(1, 'arcane')
    tick()
    // 35% of ten rounds to four for each kingdom.
    const host = company(0), guest = company(1)
    assert.deepEqual([host.length, guest.length], [10, 10])
    assert.deepEqual([host.filter(k => k === 'knight').length, host.filter(k => k === 'rifle').length], [2, 2])
    assert.deepEqual([guest.filter(k => k === 'mage').length, guest.filter(k => k === 'healer').length], [3, 1])

    nextEra(2)
    choose(0, 'modern')
    choose(1, 'magic')
    tick()
    // Each company now fields seven specialists, four of its own branch.
    for (const seat of SIDES) {
      const ranks = company(seat).map(generation)
      assert.equal(ranks.filter(n => n === 1).length, 3)
      assert.equal(ranks.filter(n => n === 2).length, 4)
    }
  })

test('co-rulers still share one civilization and one training quota', () => {
  const { promote, choose, tick, company } = expedition()
  promote()
  choose(1, 'industry')
  tick()
  const both = [...company(0), ...company(1)]
  assert.equal(both.length, 20)
  assert.equal(both.filter(k => k === 'knight').length, 4)
  assert.equal(both.filter(k => k === 'rifle').length, 3)
})

test('only the ruler of a productive town can maintain a second ram', () => {
  const { game, b, j, promote, tick, company } = expedition('peace')
  game.asCaptain(1, () => {
    const town = b.frontier!.towns[1]
    Object.assign(game.heroes[0], { x: town.x, y: town.y })
    assert(j.found(-1))
    town.rank = 2
    town.prosperity = b.sites[town.site].prosperity = SETTLEMENTS[2]
  })
  promote()
  tick(240)
  const host = company(0), guest = company(1)
  assert.equal(host.filter(k => k === 'ram').length, 1)
  assert.equal(guest.filter(k => k === 'ram').length, 2)
  for (const troops of [host, guest]) assert.equal(troops.filter(k => k === 'archer').length, 2)
})

test('crossing 80 recruits between two kingdoms does not double either training wave', () => {
  const { game, b, j, promote, nextEra, tick, company } = expedition('war')
  withEscorts(game)
  promote(40)
  game.asCaptain(1, () => assert(j.join(game.heroes[0], 'warrior')))
  const regulars = (seat: Side) => company(seat).filter(k => k === 'warrior').length
  assert.deepEqual(SIDES.map(regulars), [38, 39])
  tick(120)
  assert.deepEqual(SIDES.map(regulars), [37, 38])

  // A ruler who has issued 81 slots keeps two training places after a loss.
  nextEra(2)
  game.asCaptain(1, () => {
    for (let i = 41; i < 81; i++) assert(j.join(game.heroes[0], 'warrior'))
    const casualty = b.units(0).find(u => u.hp && u.captain === 1 && u.kind === 'warrior')!
    b.fight.hurt(casualty, 1000, b.units(1)[0])
  })
  assert.equal(company(1).length, 80)
  const before = SIDES.map(regulars)
  tick(120)
  assert.deepEqual(SIDES.map(regulars), [before[0] - 1, before[1] - 2])
})

for (const mode of ['peace', 'war', undefined] as const)
  test((mode ?? 'shared') + ' · smithy and wagon previews match the capturing kingdom’s refits', () => {
    // Seed 13 offers both one-time refits. Eleven recruits qualify for one
    // conversion each, while a shared roster of 22 qualifies for two.
    const { game, b, promote, tick, frame, company } = expedition(mode, 13)
    withEscorts(game)
    const smithy = b.sites.findIndex(p => p.name === 'smithy')
    const wagon = b.sites.findIndex(p => p.name === 'wagon')
    const expected = mode ? 1 : 2
    promote(11)
    tick(24)
    for (const seat of SIDES) {
      const preview = frame(seat).basin!.teams[0].candidates
      assert.equal(preview?.[smithy]?.ready, expected)
      assert.equal(preview?.[wagon]?.ready, expected)
    }
    const capture = (seat: Side, site: number) => game.asCaptain(seat, () => {
      b.land.occupy(site, 0)
      b.realms?.occupiedSite(site, seat)
    })
    capture(1, smithy)
    assert.equal(frame(1).basin!.teams[0].siteYields?.[smithy]?.refit?.count, expected)
    const shields = SIDES.map(seat => company(seat).filter(k => k === 'shield').length)
    if (mode) assert.deepEqual(shields, [1, 2])
    else assert.equal(shields[0] + shields[1], 4)
    capture(0, wagon)
    assert.equal(frame(0).basin!.sites[wagon].rescue?.riders.length, expected)
    const riders = SIDES.map(seat => company(seat).filter(k => k === 'cavalry').length)
    if (mode) assert.deepEqual(riders, [1, 0])
    else assert.equal(riders[0] + riders[1], 2)
    for (const seat of SIDES) {
      const preview = frame(seat).basin!.teams[0].candidates
      assert.equal(preview?.[smithy], undefined)
      assert.equal(preview?.[wagon], undefined)
    }
  })

function clearWagon(mode?: Kingdoms) {
  const world = expedition(mode, 13)
  const { game, b } = world
  const i = b.sites.findIndex(p => p.name === 'wagon'), site = b.sites[i]
  const guards = b.creatures.filter(m => m.kind === 'guard' && dist2(m, site) < 55 ** 2)
  assert.equal(guards.length, 2)
  game.asCaptain(1, () => {
    Object.assign(game.heroes[0], { x: site.x, y: site.y })
    for (const m of guards) b.wild.damage(m, 1000, 0, true, true)
  })
  assert(!b.wild.guarded(i))
  return { ...world, i, site }
}

// The guest clears both guards. Only the claimant's troops raise the flag,
// while the other commander watches from closer to the wagon.
function rescue(mode: Kingdoms | undefined, claimant: Side) {
  const { game, b, j, frame, tick, i, site } = clearWagon(mode)
  withEscorts(game)
  for (const seat of SIDES) game.asCaptain(seat, () => {
    j.founded = true
    Object.assign(game.heroes[0], { x: site.x, y: site.y + (seat === claimant ? -350 : 180) })
  })
  const troops = b.units(0).filter(u => u.hp && u.captain === claimant)
  for (let k = 0; k < 60; k++) {
    for (const u of troops) Object.assign(u, { x: site.x, y: site.y })
    // Isolate the last flag tick's three points at seven horn charge each.
    if (k === 59) for (const seat of SIDES) game.asCaptain(seat, () => { b.teams[0].horn = 0 })
    tick(6)
  }
  assert.equal(site.owner, 0)
  if (mode) assert.equal(b.realms!.siteOwner(i), claimant)
  const inspect = (seat: Side) => {
    const f = frame(seat), v = f.basin!
    new FieldIntel().project(f, 0)
    assert.equal(visibility(f, 0, site), 2)
    const receipt = v.sites[i].rescue!
    return {
      team: v.teams[0], receipt, label: lead(v, 0, i),
      wagon: reward(f, 0, i), home: reward(f, 0, -1), card: wagonCard(v, 0, receipt),
    }
  }
  return { game, b, i, inspect }
}

for (const [mode, claimant] of [['peace', 0], ['war', 1]] as const)
  test(mode + ' · first wagon rescue stays with the capturing kingdom after recapture', () => {
    const { game, b, i, inspect } = rescue(mode, claimant)
    const other = foe(claimant)
    const check = () => {
      const own = inspect(claimant), observer = inspect(other)
      assert.equal(own.receipt.captain, claimant)
      assert.equal(own.receipt.fought, claimant === 1)
      assert.match(own.card!.title, /Family safe/)
      assert.equal(own.card!.line.includes('You fought the guards'), claimant === 1)
      assert.equal(own.label, 'Family home')
      assert.match(own.wagon.benefit, /Family safe at home · 1 became cavalry/)
      assert.equal(own.wagon.facts.includes('Commander fought'), claimant === 1)
      assert.match(own.home.record, /Wagon camp/)
      assert.equal(observer.card, undefined)
      assert.equal(observer.label, 'Family rescued')
      assert.match(observer.wagon.benefit, /Other kingdom/)
      assert.doesNotMatch(observer.wagon.facts, /Commander fought/)
      assert.equal(observer.wagon.record, '')
      assert.equal(observer.home.record, '')
      assert.deepEqual([own.team.horn, observer.team.horn], [21, 0])
      assert.deepEqual([own.team.household, observer.team.household], ['wagon', undefined])
    }
    check()
    b.land.occupy(i, 1)
    game.asCaptain(other, () => {
      b.land.occupy(i, 0)
      b.realms!.occupiedSite(i, other)
    })
    assert.equal(b.realms!.siteOwner(i), other)
    assert.match(inspect(other).wagon.production, /Treasury/)
    check()
  })

test('co-rulers share wagon participation and still reward the nearest commander', () => {
  const { inspect } = rescue(undefined, 0)
  for (const seat of SIDES) {
    const { team, receipt, wagon, home, card } = inspect(seat)
    assert.equal(receipt.captain, undefined)
    assert.equal(receipt.fought, true)
    assert.match(card!.line, /You fought the guards/)
    assert.equal(team.horn, seat ? 21 : 0)
    assert.match(wagon.facts, /Commander fought/)
    assert.match(home.record, /Wagon camp/)
  }
})

test('a guest clearing the wagon guards cannot earn participation for the rival AI', () => {
  const { b, frame, i } = clearWagon('war')
  b.land.occupy(i, 1)
  const f = frame(1), v = f.basin!, receipt = v.sites[i].rescue!
  new FieldIntel().project(f, 0)
  assert.equal(receipt.side, 1)
  assert.equal(receipt.captain, undefined)
  assert.equal(receipt.fought, false)
  assert.match(reward(f, 0, i).benefit, /Rival rescued the family/)
  assert.equal(wagonCard(v, 0, receipt), undefined)
})

test('two wagon camps on opposite banks give each kingdom one family and one rider', () => {
  const { game, b, frame } = expedition('peace', 92)
  withEscorts(game)
  const wagons = b.sites.flatMap((p, i) => p.name === 'wagon' ? [i] : [])
  assert.equal(wagons.length, 2)
  for (const seat of SIDES) game.asCaptain(seat, () => {
    b.land.occupy(wagons[seat], 0)
    b.realms!.occupiedSite(wagons[seat], seat)
  })
  for (const seat of SIDES) {
    const home = reward(frame(seat), 0, -1)
    assert.equal(home.facts, 'Family safe · 1 retrained')
    assert.equal(home.record.match(/Wagon camp/g)?.length, 1)
  }
})
