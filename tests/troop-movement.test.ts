import assert from 'node:assert/strict'
import test from 'node:test'
import { travelFactor } from '../src/game/atlas'
import { Battle } from '../src/game/battle'
import { defaultPlan, TYPES, type Kind } from '../src/game/content'
import { FORGE } from '../src/game/foundryMap'
import { raiseLandscape } from '../src/game/landscape'
import { dist2, MARCH_SPEED, neutral, RUN_SPEED, STEP, type Vec } from '../src/game/model'
import { passOrder } from '../src/game/mountainPass'
import { createPass, orderPass, passSpeed, SITES, stepPass, type PassSoldier } from '../src/game/passBattle'
import { passTraining } from '../src/game/passGear'
import { advanceRelief } from '../src/game/passRelief'
import { citadel } from '../src/game/passSiege'
import { deployTrial } from '../src/game/warTrial'

const distance = (a: Vec, b: Vec) => Math.sqrt(dist2(a, b))
const close = (actual: number, expected: number, label: string) =>
  assert.ok(Math.abs(actual - expected) < 1e-6, label + ' measured ' + actual + ', expected ' + expected)
const leader = {hp:400, max:400, stamina:100, cap:100, weapon:'sword'} as const

function field(kind: Kind, seat: 0 | 1 = 0) {
  const g = new Battle(40, 1, {seed:351, growth:true, adventure:true, opening:true, expedition:true,
    kingdoms:'peace', plans:[defaultPlan(), defaultPlan()]}, true)
  const b = g.basin!, j = b.journey!, h = g.heroes[0]
  b.creatures = []
  for (const enemy of b.units(1)) enemy.hp = 0
  // A flat, empty lane. The soldier and the hero both stay on normal terrain.
  const origin = {x:1790, y:2550}
  raiseLandscape([{...origin, r:1300}])
  Object.assign(h, origin)
  Object.assign(g.captain(1), {x:h.x + 600, y:h.y + 760})
  const start = {x:h.x - 245, y:h.y}
  g.asCaptain(seat, () => assert.ok(j.join(start, kind)))
  const u = b.units(0).find(v => v.hp && v.kind === kind && v.captain === seat)!
  Object.assign(u, start)
  return {g, b, h, u, origin}
}

function expedition(traveler: PassSoldier, map: 'road' | 'mine' | 'siege') {
  const p = createPass(leader, [traveler])
  p.foes = []
  p.towers = []
  p.ballista.hp = 0
  if (map === 'mine') {
    p.foundry = {pump:true, chain:true, ember:false}
    Object.assign(p.hero, FORGE.hub, {below:true})
    p.troops[0].below = true
  } else if (map === 'siege') {
    p.village = true
    p.siege = citadel()
    Object.assign(p.hero, SITES.line)
  }
  Object.assign(p.troops[0], {x:p.hero.x - 245, y:p.hero.y})
  orderPass(p, 'hold')
  orderPass(p, 'follow')
  return p
}

test('A recalled soldier covers the same ground on the field, pass, forge floor and siege approach', () => {
  for (const kind of ['shield','pike','cavalry','archer','healer','catapult','giant','wolfRider','fireDrake'] as const) {
    const {g, b, u} = field(kind)
    if (kind === 'pike') u.slowedUntil = g.tick + 90
    const tactics = b.journey!.banners!.tactics
    for (const tactic of ['hold','follow'] as const)
      assert.equal(tactics.issue({tactic, slots:[u.slot], whole:false}), 'tactic')
    const soldier = {kind,slot:u.slot,hp:u.hp,max:TYPES[kind].hp,...passTraining(b,u)}
    const scenes = (['road','mine','siege'] as const).map(map => ({p:expedition(soldier, map), map, walked:0}))
    const pace = u.speed * (kind === 'pike' ? .82 : 1)
    assert.ok(u.speed >= 66 * TYPES[kind].speed && u.speed <= 82 * TYPES[kind].speed)
    let walked = 0
    for (let tick = 0; tick < 60; tick++) {
      const from = {x:u.x, y:u.y}
      assert.equal(travelFactor(from), 1)
      g.advance()
      walked += distance(from, u)
      for (const scene of scenes) {
        const v = scene.p.troops[0], at = {x:v.x, y:v.y}
        stepPass(scene.p, neutral())
        scene.walked += distance(at, v)
      }
    }
    close(walked, pace, kind + ' on field')
    for (const scene of scenes) close(scene.walked, walked, kind + ' on ' + scene.map)
  }
})

test('Only my following company changes Shift pace. Running, standing, held posts and the other captain stay independent', () => {
  for (const mode of ['follow','run','idle','hold','partner','away'] as const) {
    const {g,b,u,h,origin} = field('catapult', mode === 'partner' ? 1 : 0)
    u.speed = 50
    if (mode === 'hold')
      assert.equal(b.journey!.banners!.tactics.issue({tactic:'hold',slots:[u.slot],whole:false}), 'tactic')
    if (mode === 'away') u.away = u.captive = true
    const dx = mode === 'run' ? 1 : mode === 'idle' ? 0 : MARCH_SPEED / RUN_SPEED
    g.input(0, {...neutral(), dx, aim:Math.PI})
    for (let tick = 0; tick < 60; tick++) g.advance()
    close(distance(origin, h), mode === 'follow' ? 45 : dx * RUN_SPEED, mode)
  }
})

test('The same mixed column regroups with a forward screen and the same two support posts despite aiming backward', () => {
  const {g,b,h,u:first} = field('shield')
  Object.assign(first, {x:h.x - 85, y:h.y + 32})
  for (const [i,kind] of (['shield','warrior','warrior','cavalry','archer','healer'] as const).entries()) {
    const start = {x:h.x - 100 - i * 15, y:h.y + (i%2 ? 32 : -32)}
    assert.ok(b.journey!.join(start, kind))
    Object.assign(b.units(0).filter(v => v.hp).at(-1)!, start)
  }
  const ranks = b.units(0).filter(v => v.hp)
  const p = createPass(leader, ranks.map(v => ({
    slot:v.slot, kind:v.kind, hp:v.hp, max:TYPES[v.kind].hp, ...passTraining(b,v),
  })))
  const offset = (v: Vec, hero: Vec) => ({x:v.x - hero.x, y:v.y - hero.y})
  for (const [i,v] of ranks.entries()) {
    const delta = offset(v,h)
    Object.assign(p.troops[i], {x:p.hero.x + delta.x, y:p.hero.y + delta.y})
  }
  for (let i = 0; i < 720; i++) {
    const cmd = {...neutral(), dx:i < 120 ? 1 : 0, aim:Math.PI}
    g.input(0,cmd)
    g.advance()
    stepPass(p,cmd)
    if (i === 119) {
      assert.ok(ranks.every(v => v.x < h.x - 200))
      assert.ok(p.troops.every(v => v.x < p.hero.x - 200))
    }
  }
  assert.ok(ranks.some(v => v.x > h.x))
  assert.ok(p.troops.some(v => v.x > p.hero.x))
  for (const support of ranks.slice(-2)) {
    const rear = offset(support,h)
    const abroad = offset(p.troops.find(v => v.slot === support.slot)!,p.hero)
    assert.ok(rear.x < -30 && abroad.x < -30)
    assert.ok(distance(rear,abroad) < 6)
  }
})

test('Formation pressure never adds another stride to a slow soldier, including a restored legacy slot', () => {
  const p = createPass(leader, Array.from({length:16}, (_,slot) => ({
    slot, kind:slot%2 ? 'shield' : 'catapult', hp:30, max:30,
    speed:slot === 0 ? undefined : 50 + slot,
  })))
  const old = p.troops[0]
  close(passSpeed(old), 74 * TYPES.catapult.speed, 'legacy slot zero')
  for (const u of p.troops) Object.assign(u, SITES.camp)
  for (let i = 0; i < 300; i++) {
    const before = p.troops.map(({x,y}) => ({x,y}))
    stepPass(p, {...neutral(), dx:1, aim:Math.PI})
    for (const [k,u] of p.troops.entries())
      assert.ok(distance(before[k],u) <= passSpeed(u) * STEP + 1e-7)
  }
  assert.ok(p.troops.every(u => distance(u, SITES.camp) > 100))
})

test('The wide siege ranks still let shields close with a blocking defender and land repeated blows', () => {
  const p = createPass(leader, Array.from({length:56}, (_,slot) => ({
    slot, kind:'shield', hp:74, max:74, speed:70,
  })))
  p.siege = citadel()
  p.village = true
  Object.assign(p.hero, SITES.line)
  // One isolated vanguard. The rest are still on the road from camp.
  const shield = p.troops[0], blocker = p.foes[0]
  Object.assign(shield, {x:p.hero.x + 72, y:p.hero.y})
  Object.assign(blocker, {x:shield.x + 90, y:shield.y, hp:500, stun:300})
  p.foes = [blocker]
  let hits = 0
  for (let i = 0; i < 220; i++) {
    const hp = blocker.hp
    stepPass(p, neutral())
    if (blocker.hp < hp) hits++
  }
  assert.ok(hits >= 2)
  assert.ok(distance(shield, blocker) <= TYPES.shield.reach)
})

test('Relief escorts turn at their own speed and join at their last road position', () => {
  const g = new Battle(40,1,{growth:true,adventure:true,opening:true,plans:[defaultPlan(),defaultPlan()],seed:351},true)
  deployTrial(g, 'frosthaven')
  const b = g.basin!, s = b.journey!.pass!
  assert.ok(passOrder(b, 'prepare') && passOrder(b, 'field'))
  const p = s.expedition!
  p.foes = p.foes.filter(f => f.site === 'west' || f.site === 'east')
  p.outpost = p.village = p.pen = p.bridge = true
  advanceRelief(b,s)
  const c = p.support!
  assert.ok(c.crew.length > 1)
  const deadline = p.tick + c.eta * 60 + 1
  while (p.tick < deadline && c.phase === 'march') {
    const from = c.crew.map(({x,y}) => ({x,y}))
    p.tick++
    advanceRelief(b,s)
    for (const [i,v] of c.crew.entries())
      assert.ok(distance(from[i], v) <= b.units(0)[v.slot].speed * STEP + 1e-7)
  }
  assert.equal(c.phase, 'arrived')
  for (const v of c.crew) {
    const u = p.troops.find(u => u.slot === v.slot)!
    assert.equal(distance(v,u), 0)
    assert.equal(passSpeed(u), b.units(0)[u.slot].speed)
  }
})
