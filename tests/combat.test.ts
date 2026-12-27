import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Battle } from '../src/game/battle'
import { cleanInput, pack, unpack } from '../src/game/wire'
import {
  AXE, CAMPS, CAMP_HP, DASH, HERO_HP, LIGHT_VS_ARMOR, MID, RETURN_TIME, RUN_SPEED, SOLDIER_HP, Button, neutral,
  type Side, type Input,
} from '../src/game/model'

function run(game: Battle, frames: number) {
  for (let i = 0; i < frames; i++) game.advance()
}
function press(game: Battle, cmd: Partial<Input>, side: Side = 0) {
  game.input(side, { ...neutral(), ...cmd })
}
function duel() {
  const g = new Battle(0)
  g.heroes[0].x = MID.x - 24; g.heroes[1].x = MID.x + 24
  return g
}
test('same distance on diagonal movement, independent aim and no drift', () => {
  const g = new Battle(0)
  const h = g.heroes[0], origin = { ...h }
  press(g, { dx: -1, dy: -1, aim: 0 })
  run(g, 60)
  assert(Math.abs(Math.hypot(h.x - origin.x, h.y - origin.y) - RUN_SPEED) < 1e-6)
  assert.equal(h.dir, 0)
  press(g, {})
  const pos = h.x
  run(g, 60)
  assert.equal(h.x, pos)
})
test('a quick tap survives a key release before the simulation tick', () => {
  const g = duel()
  press(g, { press: Button.attack, held: Button.attack })
  press(g, {})
  run(g, 60)
  assert.equal(g.heroes[1].hp, HERO_HP - LIGHT_VS_ARMOR)
})
test('auto-attack respects facing and spends no stamina or movement', () => {
  const g = duel(), x = g.heroes[0].x
  press(g, { aim: Math.PI, auto: true })
  run(g, 60)
  assert.equal(g.heroes[1].hp, HERO_HP)
  press(g, { aim: 0, auto: true })
  run(g, 60)
  assert(g.heroes[1].hp < HERO_HP)
  assert.equal(g.heroes[0].x, x)
  assert.equal(g.heroes[0].stamina, 100)
})
test('dodge overrides an automatic swing, with invulnerability during contact', () => {
  const g = duel()
  press(g, { auto: true })
  press(g, { press: Button.attack }, 1)
  run(g, 4)
  const y = g.heroes[0].y
  press(g, { auto: true, press: Button.dash, dy: 1, aim: 0 })
  run(g, 11)
  assert(Math.abs(g.heroes[0].y - y - DASH) < 1e-6)
  assert.equal(g.heroes[0].hp, HERO_HP)
  assert.equal(g.heroes[1].hp, HERO_HP)
  assert.equal(g.heroes[0].stamina, 75)
  assert(g.fx.some(e => e.kind === 'perfect'))
})
test('a held swing commits, bash interrupts it, rush resists interruption', () => {
  const g = duel()
  press(g, { press: Button.attack, held: Button.attack })
  run(g, 24)
  assert.equal(g.heroes[0].act, 'heavy')
  assert.equal(g.heroes[0].stamina, 80)
  press(g, { press: Button.bash }, 1)
  run(g, 26)
  assert(g.fx.some(e => e.kind === 'interrupt'))
  assert.equal(g.heroes[1].hp, HERO_HP)
  const second = duel()
  press(second, { press: Button.rush })
  press(second, { press: Button.bash }, 1)
  run(second, 50)
  assert.equal(second.heroes[1].hp, HERO_HP - 102)
})
test('fresh parry rewards stamina, sustained frontal guard drains, rear hits land', () => {
  const g = duel()
  g.heroes[1].stamina = 70
  press(g, { press: Button.attack })
  press(g, { press: Button.block, held: Button.block }, 1)
  run(g, 8)
  assert.equal(g.heroes[1].hp, HERO_HP)
  assert(g.heroes[1].stamina >= 85)
  assert.equal(g.heroes[0].act, 'stagger')
  run(g, 50)
  press(g, { press: Button.attack })
  run(g, 25)
  assert.equal(g.heroes[1].hp, HERO_HP)
  assert(g.heroes[1].stamina < 80)
  press(g, { aim: 0, held: Button.block }, 1)
  press(g, { press: Button.attack })
  run(g, 9)
  assert(g.heroes[1].hp < HERO_HP)
})
test('one commander timer persists across multiple infantry deaths', () => {
  const g = new Battle(40)
  const h = g.heroes[0]
  h.hp = 0
  run(g, 1)
  assert.equal(h.back, RETURN_TIME)
  assert.equal(h.hp, SOLDIER_HP)
  const slot = h.slot
  h.hp = 0
  run(g, 1)
  assert(h.slot !== slot)
  assert(h.back < RETURN_TIME)
  assert.equal(h.downs, 1)
  run(g, RETURN_TIME * 60)
  assert.equal(h.slot, -1)
  assert.equal(h.hp, HERO_HP)
})
test('camp requires infantry presence and a new battle resets the score', () => {
  const g = new Battle(40)
  g.campHit(0, 99, CAMPS[0])
  assert.equal(g.camps[0], CAMP_HP)
  const u = g.army.troops[1][0]
  u.x = CAMPS[0].x + 88; u.y = CAMPS[0].y
  run(g, 3)
  assert(g.exposed[0])
  g.campHit(0, CAMP_HP, u)
  run(g, 1)
  assert.equal(g.outcome, 1)
  assert.equal(new Battle(40).camps[0], CAMP_HP)
})
test('full army snapshots round-trip in a single small data channel message', () => {
  const g = new Battle(250)
  run(g, 30)
  const b = pack(g), f = unpack(b)
  assert(b.byteLength < 16000)
  assert.deepEqual(f.count, [250, 250])
  assert.equal(f.armies[0].length, 250)
  assert(Math.abs(f.armies[1][230].x - g.army.troops[1][230].x) <= 0.125)
  assert.throws(() => unpack(b.slice(0, 400)))
  assert.equal(cleanInput({ dx: NaN, dy: 0 }), null)
  assert.equal(cleanInput({ dx: 100, dy: -50 })?.dy, -1)
})
test('reject incomplete round state before it reaches the renderer', () => {
  const g = new Battle(0)
  const invalid = { ...g.summary(), heroes: [{}, null] }
  const bytes = new TextEncoder().encode(JSON.stringify(invalid))
  const frame = new ArrayBuffer(2 + bytes.length)
  new DataView(frame).setUint16(0,bytes.length)
  new Uint8Array(frame,2).set(bytes)
  assert.throws(() => unpack(frame), /Bad frame/)
  assert.throws(() => unpack(new ArrayBuffer(33000)), /Bad frame size/)
})

test('steering plus timed parries wins the same duel that unattended auto-attack loses', () => {
  const g = new Battle(0)
  let parries = 0
  for (let i = 0; i < 60 * 45 && g.outcome === null; i++) {
    const [h,bot] = g.heroes
    const dx = bot.x-h.x, dy = bot.y-h.y
    const d = Math.hypot(dx,dy)
    const angle = Math.atan2(dy,dx)
    const danger = (bot.act === 'heavy' && bot.time > .36 && bot.time < .47) ||
      (bot.act === 'rush' && bot.time > .55 && bot.time < .68)
    const cmd = neutral()
    if (d > 48) { cmd.dx = Math.cos(angle); cmd.dy = Math.sin(angle) }
    cmd.aim = angle
    cmd.auto = true
    if (danger) cmd.held = cmd.press = Button.block
    g.input(0,cmd)
    g.advance(true)
    parries += g.fx.filter(f=>f.kind === 'parry' && f.side === 0).length
    g.fx.length = 0
  }
  assert(parries > 0)
  assert.equal(g.outcome,0)
  assert(g.heroes[0].hp > HERO_HP * 0.4)
})
test('AI closes on an idle duelist and can win', () => {
  const g = new Battle(0)
  for (let i = 0; i < 60 * 45 && g.outcome === null; i++) g.advance(true)
  assert.equal(g.outcome, 1)
})

test('facing forward with unattended auto-attack cannot trivialize the practice duel', () => {
  const g = new Battle(0)
  press(g,{auto:true})
  for (let i = 0; i < 60 * 25 && g.outcome === null; i++) g.advance(true)
  assert.equal(g.outcome,1)
  assert(g.heroes[1].hp < HERO_HP)
})

test('a tap inside the recovery buffer connects once and a tap outside expires', () => {
  for (const frame of [7,16]) {
    const g = duel()
    press(g,{press:Button.attack})
    run(g,frame)
    press(g,{press:Button.attack})
    run(g,45)
    assert.equal(g.fx.filter(f => f.kind === 'light').length,frame === 16 ? 2 : 1)
  }
})

function oneAxe() {
  const g = new Battle(40)
  for (const u of g.army.troops.flat()) { u.hp = 0; u.rest = 18 }
  const soldier = g.army.troops[1][3]
  Object.assign(soldier,{x:g.heroes[0].x + 52,y:g.heroes[0].y,wait:0,hp:SOLDIER_HP})
  run(g,2)
  assert.equal(unpack(pack(g)).chops[1]?.slot,3)
  return g
}
test('an axe warning locks direction, can be sidestepped or interrupted, and hits on the indicated tick', () => {
  const stationary = oneAxe()
  run(stationary,47)
  assert.equal(stationary.heroes[0].hp,HERO_HP)
  run(stationary,1)
  assert.equal(stationary.heroes[0].hp,HERO_HP - AXE.damage)
  const evade = oneAxe()
  press(evade,{dy:1})
  run(evade,48)
  assert.equal(evade.heroes[0].hp,HERO_HP)
  const interrupt = oneAxe()
  press(interrupt,{press:Button.attack})
  run(interrupt,10)
  assert.equal(interrupt.army.chops[1],null)
  assert.equal(interrupt.army.troops[1][3].hp,0)
  assert(interrupt.fx.some(e => e.kind === 'interrupt'))
})

test('a parry tap works across several ticks, staggering only the attacker', () => {
  const g = oneAxe()
  run(g,43)
  press(g,{press:Button.block})
  run(g,6)
  assert(g.fx.some(e => e.kind === 'parry'))
  assert.equal(g.heroes[0].hp,HERO_HP)
  assert.equal(g.heroes[1].act,'idle')
  assert(g.army.troops[1][3].stun > 0)
})
