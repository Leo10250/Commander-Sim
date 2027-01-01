import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { healAmount, maxHealth } from '../src/game/vitals'
import { patrolPosts } from '../src/game/workshop'
import { pack, unpackSolo } from '../src/game/wire'

function pledge(id = 0) {
  const g = new Battle(40, 1, {
    seed: 351, growth: true, adventure: true, opening: true, plans: [defaultPlan(), defaultPlan()],
  }, true)
  const b = g.basin!, h = g.heroes[0], j = b.journey!, o = j.opening!, w = b.frontier!, t = w.towns[id]
  const advance = (n: number) => { for (let i = 0; i < n; i++) g.advance() }
  advance(6)
  assert.equal(o.build('tower'), false)
  Object.assign(h, { x: t.x, y: t.y })
  if (t.wild >= 0) for (const m of b.wild.militia(t.wild)) b.wild.damage(m, 3000, 0, true, true)
  j.win(t)
  assert.ok(j.found())
  advance(18)
  assert.ok(o.ready)
  const raiders = () => b.creatures.filter(m => m.hp && w.horde!.destination(m) === t.id)
  return { g, b, h, j, o, w, t, advance, raiders }
}

test('Redwake sends one volunteer. Two barracks wardens guard the square without joining the army.', () => {
  const { g, b, j, o, w, t, advance } = pledge()
  assert.ok(o.build('barracks'))
  assert.equal(o.build('tower'), false)
  advance(354)
  assert.equal(o.view.raid, undefined)
  advance(6)
  const view = unpackSolo(pack(g)).basin!.journey!.opening!
  assert.equal(view.project?.kind, 'barracks')
  assert.equal(view.raid?.to, t.id)
  assert.equal(view.raid?.count, 8)
  assert.equal(view.raid?.count,b.creatures.filter(m=>m.hp&&w.horde!.destination(m)===t.id).length)
  assert.ok(w.towns[view.raid!.from].orcs)
  assert.equal(w.view.folk!.filter(u => u.posted && u.home === t.id && u.hp).length, 2)
  assert.equal(b.wilderness[t.wild].trained, 1)
  assert.equal(j.followers, 1)
  assert.deepEqual(j.reports.map(e => e.kind), ['milestone','promotion','pledge','volunteer','build'])
})

test('An ordinary village can become the first seat, keeping the other volunteers at work', () => {
  const { j, o, t, advance } = pledge(1)
  assert.equal(t.site, 0)
  assert.ok(o.build('tower'))
  advance(366)
  assert.equal(o.raid?.to, t.id)
  assert.equal(t.recruits, 1)
  assert.equal(j.followers, 1)
})

test('An infirmary heals in combat and intercepting the raiders grants one healer', () => {
  const { b, h, j, o, advance, raiders } = pledge()
  assert.ok(o.build('infirmary'))
  advance(354)
  const wounded = Math.floor(maxHealth(h) / 2), dose = healAmount(h, 64)
  h.hp = wounded
  h.hurt = 1
  advance(6)
  assert.ok(h.hp >= wounded + dose)
  for (const m of raiders()) b.wild.damage(m, 3000, 0, true, true)
  advance(60)
  assert.equal(o.result, 'saved')
  assert.equal(o.outcome, 'intercepted')
  assert.equal(o.reward, 'healer')
  assert.ok(j.reports.some(e=>e.kind==='defense' && e.project==='infirmary' && e.contribution>=dose))
  assert.equal(o.raid, undefined)
  assert.equal(j.followers, 2)
})

test('A peaceful road finishes the building without inventing an attack', () => {
  const { j, o, w, advance } = pledge()
  assert.ok(o.build('tower'))
  for (const t of w.towns) t.orcs = false
  advance(390)
  assert.equal(o.result, 'saved')
  assert.equal(o.outcome, 'safe')
  assert.equal(o.reward, 'archer')
  assert.equal(o.raid, undefined)
  const results = j.reports.filter(e => e.kind === 'defense')
  assert.deepEqual(results.map(e => e.result), ['safe'])
})

test('Intercepting an existing expedition during construction prevents a second raid', () => {
  const { b, o, w, t, advance, raiders } = pledge()
  assert.ok(o.build('barracks'))
  w.horde!.retaliate(b, t)
  advance(12)
  assert.ok(o.raid)
  for (const m of raiders()) b.wild.damage(m, 3000, 0, true, true)
  advance(12)
  assert.equal(o.view.raid, undefined)
  assert.equal(o.reward, undefined)
  advance(342)
  assert.equal(o.outcome, 'intercepted')
  assert.equal(o.reward, 'shield')
  assert.equal(raiders().length, 0)
})

test('Winning the fight at the square counts as a defense', () => {
  const { b, o, t, advance, raiders } = pledge()
  assert.ok(o.build('tower'))
  advance(360)
  for (const m of raiders()) Object.assign(m, { x: t.x, y: t.y })
  advance(12)
  for (const m of raiders()) b.wild.damage(m, 3000, 0, true, true)
  advance(12)
  assert.equal(o.outcome, 'saved')
})

test('Before coronation, workshop specialists wait for the player to hire them', () => {
  const { b, h, j, t, advance } = pledge()
  const workshops = j.guilds
  workshops.receive(t, 'stone')
  advance(480)
  const house=workshops.house(t.id)!
  assert.ok(house.established)
  assert.equal(j.followers, 1)
  // A finished workshop cannot teach the commander an unseen specialty.
  workshops.act(false)
  assert.equal(house.made, 0)
  const patrol=patrolPosts(j.wealth.riches.fields,j.unliving.view.bells).find(p=>p.role===house.unit)!
  Object.assign(h,{x:patrol.x,y:patrol.y})
  b.survey[0].refresh(b,0)
  advance(12)
  assert(workshops.observed().includes(house.unit))
  assert.equal(j.followers, 1)
  Object.assign(h,{x:t.x,y:t.y})
  workshops.act(false)
  assert.equal(j.followers, 2)
  assert.equal(house.made, 1)
  advance(510)
  assert.equal(j.followers, 2)
})

test('A tower shoots from its plot, falls to an unopposed siege and returns after liberation', () => {
  const { b, h, j, o, t, advance, raiders } = pledge()
  assert.ok(o.build('tower'))
  advance(360)
  const plot = o.project!
  Object.assign(h, j.home)
  for (const m of raiders()) Object.assign(m, { x: t.x, y: t.y })
  advance(24)
  assert.ok(b.zones.some(z => z.kind === 'towerShot' && z.x === plot.x && z.y === plot.y))
  // A fortified tower can now defeat a normal unattended raid. Keep this
  // siege supplied until the flag actually falls, then exercise recovery.
  for(let i=0;i<240 && !o.result;i++){
    for(const m of raiders())m.hp=m.max
    advance(6)
  }
  assert.equal(o.view.result, 'lost')
  assert.equal(o.view.outcome, 'lost')
  assert.ok(t.orcs)
  for (const m of raiders()) b.wild.damage(m, 3000, 0, true, true)
  Object.assign(h, { x: t.x, y: t.y })
  advance(12)
  assert.ok(j.found())
  advance(120)
  assert.equal(o.view.result, 'saved')
  assert.equal(o.view.outcome, 'reclaimed')
  assert.deepEqual(j.reports.filter(e => e.kind === 'defense').map(e => e.result), ['lost','reclaimed'])
  assert.ok(j.reports.some(e=>e.kind==='defense' && e.project==='tower' && e.result==='lost' && e.contribution>0))
  assert.equal(j.reports.filter(e => e.kind === 'volunteer').length, 1)
  assert.equal(o.reward, 'archer')
  assert.equal(o.project, plot)
  assert.equal(o.raid, undefined)
})
