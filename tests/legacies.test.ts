import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Battle } from '../src/game/battle'
import { defaultPlan, LEGEND_COOLDOWN, LEGENDS, LEGEND_TROOP, TYPES } from '../src/game/content'
import { legalPayload } from '../src/game/delivery'
import { neutral } from '../src/game/model'
import { cleanInput, pack, packSeats, unpack } from '../src/game/wire'
import { field } from './fixture'

test('Seeded relics offer all six pairings without rerolling the encounter calendar', () => {
  const pairs = new Set<string>()
  for (let seed = 0; seed < 48; seed++) {
    const { b, blue, red } = field(40, {}, undefined, seed)
    const copy = field(40, {}, undefined, seed)
    b.legacies.offer(0, 'battle')
    b.legacies.offer(1, 'ruins')
    copy.b.legacies.offer(0, 'ruins')
    const first = blue.relic!.choices
    assert.deepEqual(first, copy.blue.relic!.choices)
    assert.equal(new Set([...first, ...red.relic!.choices]).size, 4)
    pairs.add([...first].sort().join('/'))
    assert.equal(b.calendarRoll(), copy.b.calendarRoll())
  }
  assert.equal(pairs.size, 6)
})

test('A first capture reward coexists with the original device, and only one offered oath can bind', () => {
  const { b, game, left, hero, input, tick, blue } = field(40, {}, undefined, 6530)
  const p = b.sites.find(site=>site.name==='ruins')!
  b.creatures = []
  assert.equal(p.name, 'ruins')
  Object.assign(hero, { x: p.x, y: p.y })
  for (const [i, u] of left.slice(0, 12).entries()) Object.assign(u, { x: p.x + i * 2, y: p.y })
  game.army.command(hero, 'hold', 0)
  tick(370)
  assert.equal(p.owner, 0)
  assert.equal(blue.relic?.source, 'ruins')
  assert(b.loot.some((l) => l.offer?.kind === 'lostArts'))
  const choices = blue.relic!.choices
  input({ awaken: LEGENDS.find((k) => !choices.includes(k)) })
  tick()
  assert(!blue.legend)
  const ids = left.map((u) => u.serial)
  input({ awaken: choices[0] })
  input({ awaken: choices[1] })
  tick()
  assert.equal(unpack(pack(game)).basin!.teams[0].legend?.id, choices[0])
  assert(!blue.relic)
  b.legacies.offer(0, 'battle')
  assert(!blue.relic)
  assert.deepEqual(
    left.map((u) => u.serial),
    ids,
  )
  assert.equal(left.filter((u) => u.kind === LEGEND_TROOP[choices[0]]).length, 8)
})

test('No timed discovery even in a featured event, both seat snapshots, AI and live reinforcement training', () => {
  const game = new Battle(40, 1, {
    growth: true,
    crisis: true,
    seed: 783,
    plans: [defaultPlan(), defaultPlan()],
  })
  const b = game.basin!
  const [blue, red] = b.teams
  const run = (n: number) => {
    for (let i = 0; i < n; i++) {
      game.advance(true)
      game.fx.length = 0
    }
  }
  run(25 * 60)
  assert(!b.teams[0].legend && !Object.hasOwn(blue,'relic'))
  b.legacies.spoils(0,1,true)
  b.legacies.spoils(1,1,true)
  assert.equal(blue.relic!.source, 'battle')
  const key = blue.relic!.choices[0]
  for (const snap of packSeats(game)) assert.equal(unpack(snap).basin!.teams[0].relic?.choices[0], key)
  const decision = { ...neutral(), awaken: key }
  assert(legalPayload(decision, cleanInput(decision), 1))
  assert(!legalPayload(decision, cleanInput(decision), 0))
  assert(!cleanInput({ ...decision, invoke: true }))
  assert(!cleanInput({ ...decision, awaken: 'other' as never }))
  game.input(0, decision)
  run(1)
  const role = LEGEND_TROOP[key]
  const troops = () => b.units(0).filter((u) => u.kind === role && u.hp)
  const initial = Math.round(b.units(0).filter(u => u.hp).length / 5)
  assert.equal(troops().length, initial)
  assert(troops().every((u) => u.hp <= TYPES[role].hp))
  game.input(0, { ...neutral(), invoke: true })
  run(1)
  const cast = game.tick
  game.input(0, { ...neutral(), invoke: true })
  blue.points = 65
  run(750)
  assert.equal(blue.legend?.ready, cast + LEGEND_COOLDOWN)
  assert.equal(blue.legend?.cast, cast)
  assert(red.legend && red.legend.id !== key)
  assert(troops().length > initial)
  for (const snap of packSeats(game)) assert.deepEqual(unpack(snap).basin!.teams[0].legend, blue.legend)
})
