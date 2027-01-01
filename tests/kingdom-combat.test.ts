import assert from 'node:assert/strict'
import test from 'node:test'
import {healAmount} from '../src/game/vitals'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { castLegend, tickLegend } from '../src/game/legendCombat'
import { foe, SIDES, type Side } from '../src/game/model'
import { withEscorts } from './fieldParty'

function encounter(kingdoms?: 'peace' | 'war') {
  const game = withEscorts(new Battle(40, 1, {
    seed: 351, growth: true, adventure: true, opening: true, expedition: true, kingdoms,
    plans: [defaultPlan(), defaultPlan()],
  }, true))
  const b = game.basin!
  const { x, y } = game.captain(0)
  const guards = (id: Side) => b.units(0).filter(u => u.hp && u.captain === id)
  for (const id of SIDES) {
    Object.assign(game.captain(id), {x: x + 45 * id, y, dir: id ? Math.PI : 0, invuln: 0})
    for (const u of guards(id)) Object.assign(u, {x, y: y + 320 + id * 350, wait: 0})
  }
  return {game, b, guards, x, y}
}

test('war lets both captains hit each other with weapons while the AI remains hostile', () => {
  for (const mode of [undefined, 'peace', 'war'] as const) {
    for (const id of SIDES) {
      const {game, b, x, y} = encounter(mode)
      const attacker = game.captain(id), defender = game.captain(foe(id))
      const before = defender.hp
      attacker.weapon = id ? 'bow' : 'sword'
      game.asCaptain(id, () => b.fight.strike(attacker, 'light', 30))
      assert.equal(defender.hp < before, mode === 'war')
      const ai = game.heroes[1]
      Object.assign(ai, {x, y: y + 40, invuln: 0})
      const aiHP = ai.hp
      attacker.dir = Math.atan2(ai.y - y, ai.x - attacker.x)
      game.asCaptain(id, () => b.fight.strike(attacker, 'light', 30))
      assert.ok(ai.hp < aiHP)
    }
  }
})

test('war volleys damage only the other kingdom even if the archer dies before impact', () => {
  for (const mode of ['peace', 'war'] as const) {
    for (const id of SIDES) {
      const {game, b, guards, x, y} = encounter(mode)
      const [friend, caller] = guards(id), [enemy] = guards(foe(id))
      Object.assign(friend, {x, y})
      Object.assign(enemy, {x, y})
      const own = game.captain(id), other = game.captain(foe(id))
      const before = [friend.hp, enemy.hp, own.hp, other.hp]
      assert.ok(b.fight.warn('volley', 0, caller, friend, 100, .01, 20))
      caller.hp = 0
      game.asCaptain(foe(id), () => b.fight.update())
      assert.equal(friend.hp, before[0])
      assert.equal(own.hp, before[2])
      assert.equal(enemy.hp < before[1], mode === 'war')
      assert.equal(other.hp < before[3], mode === 'war')
    }
  }
})

test('guest relic pulses keep targeting the host after control switches back', () => {
  for (const mode of ['peace', 'war'] as const) {
    const {game, b, guards} = encounter(mode)
    b.creatures = []
    for (const u of guards(0)) u.y += 400
    game.tick = 3
    b.realms!.team(1).legend = { id: 'storm', cast: 0, ready: 3, since: 3, x: 0, y: 0 }
    const host = game.captain(0), guest = game.captain(1)
    const before = host.hp, own = guest.hp
    assert.ok(game.asCaptain(1, () => castLegend(b, 0)))
    assert.equal(host.hp < before, mode === 'war')
    const afterFirst = host.hp
    game.tick = 34
    tickLegend(b)
    assert.equal(host.hp < afterFirst, mode === 'war')
    assert.equal(guest.hp, own)
    assert.equal(game.seatId, 0)
  }
})

test('both companies automatically engage nearby rival troops only at war', () => {
  for (const mode of ['peace', 'war'] as const) {
    const {game, guards, x, y} = encounter(mode)
    const [left] = guards(0), [right] = guards(1)
    Object.assign(left, {x: x + 15, y: y + 20})
    Object.assign(right, {x: x + 29, y: y + 20})
    const before = [left.hp, right.hp]
    game.advance()
    game.advance()
    assert.equal(left.hp < before[0], mode === 'war')
    assert.equal(right.hp < before[1], mode === 'war')
  }
})

test('smiths, barracks and their healing remain private in peace and war', () => {
  for (const mode of ['peace', 'war'] as const) {
    const {game, b, guards, x, y} = encounter(mode)
    const [host] = guards(0), [guest] = guards(1)
    for (const u of [host, guest]) Object.assign(u, {x, y, hp: 1})
    const forge = game.asCaptain(1, () => {
      b.journey!.founded = true
      b.teams[0].primary = 'arcane'
      b.land.add(0, -1, 'barracks', {x, y}, true)
      return b.land.add(0, -1, 'smith', {x, y}, true)
    })
    b.arms.refresh()
    assert.equal(b.arms.attack(host), 1)
    assert.equal(b.arms.armor(0, host), 1)
    assert.ok(b.arms.attack(guest) > 1.45)
    assert.ok(b.arms.armor(0, guest) < .66)
    game.tick = 120
    b.arms.step()
    assert.equal(host.hp, 1)
    assert.equal(guest.hp, 5)
    forge.hp = 0
    b.arms.refresh()
    assert.equal(b.arms.attack(guest), 1.45)
    assert.equal(b.realms!.team(1).gear, 0)
  }
})

test('both captains can finish a workshop and automatic repairs with their own workers', () => {
  const {game, b, guards, x, y} = encounter('peace')
  const posts = SIDES.map(id => game.asCaptain(id, () => {
    b.journey!.founded = true
    b.teams[0].maintenance.auto = true
    for (const u of guards(id)) Object.assign(u, {x, y, hurt:0, stun:0, swing:0})
    const p = b.land.add(0, -1, id ? 'smith' : 'barracks', {x, y})
    p.progress = .9999
    return p
  }))
  game.tick = 2
  b.land.update()
  b.land.after()
  for (const id of SIDES) {
    const p = posts[id]
    assert.equal(p.progress, 1)
    assert.equal(b.realms!.team(id).completion?.kind, p.kind)
    p.hp -= 20
  }
  game.tick = 6
  b.land.update()
  for (const id of SIDES) {
    const p = posts[id]
    assert.equal(b.units(0)[p.worker]?.captain, id)
    p.work = .9999
  }
  game.tick = 8
  b.land.update()
  b.land.after()
  for (const id of SIDES) {
    assert.equal(posts[id].hp, posts[id].max)
    assert.equal(b.realms!.team(id).completion?.repair, true)
    assert.equal(posts[id].worker, -1)
  }
})

test('two loot recovery crews can work at once and send their finds to different captains', () => {
  const {game, b, guards, x, y} = encounter('peace')
  for (const id of SIDES) game.asCaptain(id, () => {
    for (const u of guards(id)) Object.assign(u, {x, y, hurt:0, stun:0})
    b.land.drop(id ? 'salvage' : 'survivors', {x, y})
    const l = b.loot.at(-1)!
    b.land.claim(0, l)
    assert.equal(b.units(0)[l.worker]?.captain, id)
    l.progress = .9999
  })
  game.tick = 2
  b.land.update()
  for (const id of SIDES) {
    const t = b.realms!.team(id)
    assert.equal(t.asset, id ? 'salvage' : 'survivors')
    assert.equal(b.units(0)[t.assetSlot].captain, id)
  }
})

test('opening infirmary treats its own captain and watchtower fires on the rival only at war', () => {
  for (const mode of ['peace', 'war'] as const) {
    const {game, b} = encounter(mode)
    b.creatures = []
    const host = game.captain(0), guest = game.captain(1)
    game.asCaptain(1, () => {
      const t = b.frontier!.towns.find(t => b.realms!.canClaim(t))!
      Object.assign(guest, {x:t.x, y:t.y, hp:200})
      assert.ok(b.realms!.claim())
      Object.assign(host, {x:t.x+8, y:t.y, hp:200})
      const works = b.journey!.opening!.construction
      const project = {town:t.id, x:t.x+85, y:t.y, start:0, done:0}
      works.projects.push({...project, kind:'tower'}, {...project, kind:'infirmary'})
      works.advance()
      assert.equal(guest.hp, 200+healAmount(guest,64))
      assert.equal(host.hp, 200)
    })
    for (let i = 0; i < 16; i++) b.fight.update()
    assert.equal(host.hp < 200, mode === 'war')
    assert.equal(guest.hp, 200+healAmount(guest,64))
  }
})

test('an enemy tower can shoot the rival and be attacked without taking damage from its builder', () => {
  for (const mode of ['peace', 'war'] as const) {
    const {game, b, x, y} = encounter(mode)
    const host = game.captain(0), guest = game.captain(1)
    const tower = game.asCaptain(1, () => b.land.add(0, -1, 'bastion', {x: x + 90, y}, true))
    const hp = tower.hp
    assert.equal(b.realms!.buildingOwner(tower), 1)
    b.land.hit(tower, 17, 0, guest)
    assert.equal(tower.hp, hp)
    b.land.hit(tower, 17, 0, host)
    assert.equal(tower.hp < hp, mode === 'war')
    game.tick = 12
    b.fight.update()
    assert.equal(b.zones.some(z => z.x === tower.x && z.y === tower.y && z.tx === host.x), mode === 'war')
  }
})
