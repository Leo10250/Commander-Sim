import test from 'node:test'
import assert from 'node:assert/strict'
import { field } from './fixture'
import { pack, packSeats, unpack } from '../src/game/wire'
import { foe } from '../src/game/model'
import { MILESTONES } from '../src/game/content'
import { choices, worksOrder, activeTechnique, economicPoint, online, PIERS } from '../src/game/map'
import { crossingPlan } from '../src/game/ferry'
import { solid } from '../src/game/rampart'
import { offers, spent } from '../src/game/discoveries'

for (const s of [0, 1] as const) {
  const e = foe(s)
  test('focus, rejected choices, edits and ferry targets stay private while confirmed choices are instant and public · ' + s, () => {
    const { game, b, tick, input } = field(100)
    const team = b.teams[s]
    b.creatures = []
    team.points = 100
    tick(8)
    const p = choices(b, s).find((o) => o.action === 'barracks' && o.target === -1)!
    Object.assign(game.heroes[s], { x: p.x, y: p.y })
    tick(12)
    input({ lineage: 'mythic' }, s)
    tick()
    assert.equal(team.primary, null)
    game.emit('siege', s, p)
    const frames = packSeats(game).map(unpack)
    const open = frames[s].basin!.teams[s],
      enemy = frames[e].basin!.teams[s]
    assert.equal(open.focus?.action, 'barracks')
    assert.equal(open.note, 'choiceLocked')
    assert.equal(enemy.focus, null)
    assert.equal(enemy.note, null)
    assert.equal(enemy.action, null)
    assert(!enemy.primary)
    assert(frames[s].fx.length)
    assert.deepEqual(frames[e].fx, frames[s].fx)
    assert.deepEqual(frames[e].armies, frames[s].armies)
    const buildings = b.buildings.length
    input({ lineage: 'arcane' }, s)
    tick()
    for (const packet of packSeats(game)) {
      const shown = unpack(packet).basin!.teams[s]
      assert.equal(shown.primary, 'arcane')
      assert.equal(shown.chosenAt, game.tick)
    }
    assert.equal(b.buildings.length, buildings)
    b.sites[3].owner = s
    const yard = b.buildings.find((post) => post.owner === e && post.kind === 'yard')!
    Object.assign(game.heroes[s], { x: yard.x, y: yard.y - 300 })
    input({ works: worksOrder(b, 3, 'sail') }, s)
    tick(6)
    const i = team.sailing - 1
    assert(i >= 0)
    team.editing = 0
    const rejoin = packSeats(game).map((a) => unpack(a).basin!.teams[s])
    assert.equal(rejoin[e].editing, -1)
    assert.equal(rejoin[s].editing, 0)
    assert.equal(rejoin[e].sailing, rejoin[s].sailing)
    assert.equal(rejoin[s].squads[i]!.landingTarget, b.buildings.indexOf(yard))
    assert.equal(rejoin[e].squads[i]?.landingTarget, undefined)
    assert.equal(rejoin[e].squads[i]?.landingSerial, undefined)
  })
  test('a ferry guards its destination if the intended producer was replaced during assembly · ' + s, () => {
    const { b, game, tick, input } = field(100)
    b.creatures = []
    b.sites[3].owner = s
    const i = e + 4,
      site = b.sites[i]
    site.owner = e
    const target = b.land.add(e, i, 'barracks', economicPoint(site, 0, false, e), true)
    const index = b.buildings.indexOf(target)
    Object.assign(game.heroes[s], { x: target.x + 350, y: target.y })
    for (const u of b.units(s)) Object.assign(u, PIERS[s])
    assert.equal(crossingPlan(b, s, b.units(s)).post, index)
    input({ works: worksOrder(b, 3, 'sail') }, s)
    tick(6)
    const t = b.teams[s],
      q = t.squads[t.sailing - 1]!
    assert.equal(q.landingSerial, target.serial)
    // Replace the visible building in the same slot while the squad boards.
    b.land.add(e, i, 'range', target, true, index)
    tick(2)
    assert.notEqual(b.buildings[index].serial, target.serial)
    assert.equal(q.landingTarget, undefined)
    for (let j = 0; j < 60 * 5 && t.sailing; j++) tick()
    assert.equal(t.sailing, 0)
    assert.equal(q.mission, 'guard')
    assert.equal(q.post, -1)
    assert.equal(q.x, PIERS[e].x)
  })
  test('a single helper cannot repair two ruins or instantly block enemies with scaffolding · ' + s, () => {
    const { game, b, tick, input } = field(40)
    b.creatures = []
    b.teams[s].points = 100
    tick(4)
    const i = b.buildings.findIndex((q) => q.kind === 'bastion' && q.owner === s)
    input({ works: worksOrder(b, -1, 'fort', i) }, s)
    tick(60 * 20)
    const p = b.buildings[i],
      wing = b.buildings.findIndex((q) => q.kind === 'wall' && q.owner === s)
    const q = b.buildings[wing],
      from = { x: p.x + 75, y: p.y },
      to = { x: p.x - 75, y: p.y }
    assert(online(p) && online(q))
    b.land.hit(p, 9999, e)
    b.land.hit(q, 9999, e)
    tick(60 * 10)
    input({ works: worksOrder(b, -1, 'mend', i) }, s)
    tick()
    assert.equal(p.worker,-1)
    assert.equal(p.hp,0)
    tick(60 * 2)
    for (const u of b.units(s).slice(1)) u.hp = 0
    for (const slot of [i, wing]) input({ works: worksOrder(b, -1, 'mend', slot) }, s)
    tick()
    assert.equal(p.worker, 0)
    assert.equal(q.upgrade, null)
    assert.equal(q.hp, 0)
    assert(!solid(p) && !b.blocked(from, to, e))
    assert.equal(b.teams[s].note, 'noCrew')
    assert(unpack(pack(game, s)))
    tick(60 * 18)
    assert(solid(p) && b.blocked(from, to, e))
    assert.equal(p.worker, -1)
  })
  test('a captured castle can be repaired only up to the new ruler’s era · ' + s, () => {
    // Isolate the ownership change from the first random wolf raid.
    // A live raider now correctly holds the repair past the next era.
    const { game, b, tick, input } = field(40, {}, 'merchant')
    b.creatures = []
    const i = 4 + s,
      site = b.sites[i]
    site.owner = e
    b.teams[e].era = 2
    b.teams[e].points = 170
    // Leave time for the capture and full repair before the next era.
    game.tick = 60 * MILESTONES[1]
    b.teams[s].era = 1
    b.teams[s].points = MILESTONES[1]
    const old = b.land.add(e, i, 'castle', { x: site.x + (s ? -148 : 148), y: site.y - 12 }, true)
    const slot = b.buildings.indexOf(old)
    Object.assign(game.heroes[s], { x: site.x, y: site.y })
    for (const [j, u] of b.units(s).entries())
      if (u.hp) Object.assign(u, { x: site.x + (j % 6) * 4, y: site.y + Math.floor(j / 6) * 4 })
    input({ order: 'hold' }, s)
    tick(13 * 60)
    assert.equal(site.owner, s)
    assert.equal(old.kind, 'fort')
    assert(!old.hp)
    assert((old.clear??0)>0)
    tick(60*6)
    input({ works: worksOrder(b, i, 'mend', slot) }, s)
    tick(15 * 60)
    assert.equal(b.teams[s].era, 1)
    assert(online(old))
    assert.equal(old.kind, 'fort')
    assert.equal(old.max, 2120)
  })
  test('a disabled or destroyed building cannot remove acquired armor or branch training · ' + s, () => {
    const { b, tick, input } = field(40)
    const t = b.teams[s],
      u = b.units(s)[0]
    Object.assign(t, { era: 3, points: MILESTONES[3] })
    for (const lineage of ['arcane', 'mythic', 'plating'] as const) {
      input({ lineage }, s)
      tick()
    }
    b.train(u, 'warrior')
    const p = b.land.add(s, -1, 'barracks', { x: 500, y: 700 }, true)
    assert.equal(activeTechnique(b, s), 'industry')
    assert.equal(b.fight.defend(u, 100, p), 85)
    b.land.disable(p, 2)
    assert.equal(b.fight.defend(u, 100, p), 85)
    p.down = 0
    assert.equal(b.fight.defend(u, 100, p), 85)
    b.land.hit(p, 9999, e)
    assert.equal(activeTechnique(b, s), 'industry')
    assert.equal(t.path, 'mythic')
    assert.equal(t.phase, 3)
    assert.equal(b.fight.defend(u, 100, p), 85)
  })
  for (const study of [true, false])
    test('a same-role recruit cannot consume a reward · ' + s + ' / ' + study, () => {
      const { game, b, tick, input } = field(40)
      b.creatures = []
      b.wild.schedule('orcs', 0)
      tick(2)
      const t = b.teams[s],
        u = b.units(s),
        fighter = u[0],
        reward = study ? 'furyAxe' : 'orc'
      b.train(fighter, reward)
      const count = () => u.filter((p) => p.hp && p.kind === reward).length
      const boss = b.creatures.find((p) => p.kind === 'chief')!
      Object.assign(boss, { x: fighter.x, y: fighter.y })
      b.wild.damage(boss, 9999, s)
      b.creatures = []
      const option = offers(b, s, game.tick)[0]
      assert.equal(count(), 1)
      if (study) input({ discover: { id: option.id, kind: option.kind } }, s)
      else {
        Object.assign(game.heroes[s], { x: fighter.x, y: fighter.y })
        tick(6)
        input({ interact: true, expect: { action: 'survivors', target: option.id } }, s)
      }
      tick(2)
      assert(option.item!.worker >= 0)
      assert.notEqual(u[option.item!.worker].kind, reward)
      tick(480)
      assert.equal(count(), 2)
      assert.equal(spent(t, 'warband'), study)
      assert.notEqual(t.assetSlot, 0)
    })
}

test('the remaining helper can build but cannot recover an identical role', () => {
  const { game, b, blue, left, tick, input } = field(40)
  b.creatures = []
  b.wild.schedule('orcs', 0)
  tick(2)
  const boss = b.creatures.find((p) => p.kind === 'chief')!
  b.wild.damage(boss, 9999, 0)
  b.creatures = []
  for (const u of left) if (u.hp) b.train(u, 'furyAxe')
  tick(6)
  const offer = offers(b, 0, game.tick)[0]
  assert.equal(blue.onlyHelper, 'furyAxe')
  assert(blue.available)
  assert.equal(unpack(pack(game, 0)).basin!.teams[0].onlyHelper, 'furyAxe')
  assert.equal(unpack(pack(game, 1)).basin!.teams[0].onlyHelper, undefined)
  input({ discover: { id: offer.id, kind: 'warband' } })
  tick(2)
  assert.equal(blue.note, 'noCrew')
  assert.equal(offer.item!.owner, -1)
  assert(!spent(blue, 'warband'))
})
