import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { chroniclePrompt } from '../src/game/chronicle'
import { defaultPlan } from '../src/game/content'
import type { Kin } from '../src/game/diaspora'
import { pack, unpackSolo } from '../src/game/wire'
import { fieldActions } from '../src/view/fieldActions'

function road() {
  const g = new Battle(40, 1, {
    seed: 351, growth: true, adventure: true, opening: true, plans: [defaultPlan(), defaultPlan()],
  }, true)
  const h = g.heroes[0], b = g.basin!, j = b.journey!, dead = j.unliving, c = dead.crown
  const { graves, allies } = dead.view
  graves.length = 0
  return { g, h, b, j, dead, c, graves, allies }
}

test('A battlefield restores the horn once and leaves the dead for a separate, earned rite', () => {
  const { g, h, b, j, dead, c, graves, allies } = road()
  const actions = () => fieldActions(unpackSolo(pack(g)))
  for (let i = 0; i < 5; i++) dead.remember(h, 'pike')
  j.chronicle.advance()
  const history = j.chronicle.view
  assert.equal(chroniclePrompt(history, h, !!j.opening), 'salvage')
  assert.ok(actions().some(a => a.id === 'history:salvage'))
  assert.ok(!actions().some(a => a.id.startsWith('rite:')))
  b.teams[0].horn = 0
  assert.ok(j.chronicle.use())
  assert.equal(j.chronicle.use(), false)
  assert.equal(b.teams[0].horn, 100)
  assert.equal(j.reports.at(-1)?.kind, 'horn')
  assert.equal(dead.rite(false), false)
  assert.equal(allies.length, 0)
  assert.equal(graves.length, 5)

  const king = dead.hostiles.find(m => m.undead.role === 'king')!
  Object.assign(king, {x:h.x, y:h.y, hp:0})
  dead.death(king)
  dead.advance()
  assert.equal(c.view.stage, 1)
  assert.equal(j.reports.filter(r => r.kind === 'crown').length, 1)
  assert.ok(actions().some(a => a.id.startsWith('rite:')))
  assert.ok(dead.rite(false))
  assert.equal(dead.view.allies.length, 1)
  assert.equal(graves.length, 4)
  assert.equal(dead.rite(false), false)
  assert.ok(!actions().some(a => a.id.startsWith('rite:')))
})

test('Grave Medic and Bell Knight assist heal first and share Crown limits on revival', () => {
  const { g, h, b, j, dead, c, graves, allies } = road()
  const t = b.frontier!.towns[0], s = j.guilds.sorties
  function recruit(kind:'mercy'|'relic') {
    assert.ok(j.join(h, kind === 'mercy' ? 'healer' : 'graveKnight'))
    const u = b.units(0)[b.teams[0].muster!.entered-1]
    const k:Kin = {town:t.id, kind, side:0, soldier:u.slot, serial:u.serial,
      born:0, ready:0, honors:0, veteran:false}
    j.diaspora.members.push(k)
    return () => {
      g.tick = Math.max(g.tick, k.ready)
      s.fight(k,u,t)
      assert.ok(k.cast)
      g.tick += k.cast.wind
      s.fight(k,u,t)
    }
  }
  const medic = recruit('mercy'), bell = recruit('relic')
  const captain = dead.remember(h, 'pike', {name:'Rowan', side:0})
  dead.remember(h, 'giant', {side:0})
  const soldier = dead.remember(h, 'pike', {side:0})
  h.hp = 150
  medic()
  assert.equal(h.hp, 181)
  dead.spawn('revenant', h, 0)
  bell()
  assert.equal(h.hp, 204)
  assert.equal(allies.length, 0)
  assert.equal(graves.length, 3)

  c.take(h)
  medic()
  assert.equal(allies[0].undead.memory?.id, soldier.id)
  assert.ok(graves.includes(captain))
  assert.equal(c.view.raised, 1)
  assert.equal(c.cast(false), false)
  assert.ok(c.view.cooldown > g.tick)
})

test('Ghost Bell horn and passive crew require an earned Crown and share its rank and cooldown', () => {
  const { g, h, j, c, graves, allies } = road()
  j.citadel.trial('ossuary')
  j.citadel.horn()
  j.citadel.advance()
  assert.equal(allies.length, 0)
  c.take(h)
  j.citadel.horn()
  assert.equal(allies.length, 1)
  j.citadel.advance()
  assert.equal(allies.length, 1)
  g.tick = 168
  j.citadel.advance()
  assert.equal(allies.length, 2)
  assert.equal(c.view.raised, 2)
  assert.ok(graves.some(g => g.kind === 'giant'))
  assert.equal(c.cast(false), false)
})

test('Assistants cannot take a hearse claim, reach a remote grave or spend a high-rank wall on an empty cast', () => {
  const { h, dead, c, graves, allies } = road()
  c.take(h)
  c.view.stage = 4
  dead.remember({x:h.x+450, y:h.y}, 'knight')
  dead.remember(h, 'axe').claimed = 3
  assert.equal(c.assist(graves, 4, -1), false)
  assert.equal(c.view.cooldown, 0)
  assert.equal(c.view.wall, undefined)
  assert.equal(allies.length, 0)
  const giant = dead.remember(h, 'giant')
  assert.ok(c.assist(graves, 4, -1))
  assert.equal(allies[0].undead.memory?.id, giant.id)
  assert.equal(graves.length, 2)
  assert.equal(c.view.wall, undefined)
})

test('Hostile raising still works. A stolen captain requires Soulbinder to answer the horn', () => {
  const { g, h, dead, c, allies } = road()
  const fallen = dead.remember(h, 'pike', {name:'Rowan', side:0})
  const knight = dead.raise(fallen, h, false, 0)!
  knight.undead.broken = true
  assert.equal(dead.horn(), false)
  c.take(h)
  assert.equal(dead.horn(), false)
  c.view.stage = 3
  c.view.cooldown = 10
  assert.equal(dead.horn(), false)
  g.tick = 10
  assert.ok(dead.horn())
  assert.equal(allies[0].undead.memory?.name, 'Rowan')
  assert.ok(c.view.cooldown > g.tick)
})

test('Allied callers choose a reachable grave and spend the same cooldown as the commander', () => {
  const { g, h, dead, c, graves } = road()
  c.take(h)
  const caller = dead.spawn('caller', h, 0, true)
  const named = dead.remember(h, 'knight', {name:'Rowan'})
  dead.remember({x:h.x+40, y:h.y}, 'archer')
  dead.guard.act(caller, h)
  assert.ok(caller.undead.cast)
  g.tick = caller.undead.cast
  dead.guard.act(caller, h)
  assert.deepEqual(graves, [named])
  assert.equal(c.view.raised, 1)
  assert.ok(c.view.cooldown > g.tick)
})
