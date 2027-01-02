import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan, EVENTS, type Creature, type EventName } from '../src/game/content'
import { MID, SIDES, type Side } from '../src/game/model'
import { PREPARE_TICKS } from '../src/game/muster'
import { vitality } from '../src/game/raids'
import { threatSize } from '../src/game/threat'
import { pack, packSeats, unpack } from '../src/game/wire'

const bands = [
  { at: 239, size: 40, stage: 1, horde: 48, cap: 5, marks: 1, extra: 8, radius: 44 },
  { at: 479, size: 100, stage: 2, horde: 100, cap: 12, marks: 2, extra: 16, radius: 54 },
  { at: 480, size: 250, stage: 3, horde: 200, cap: 30, marks: 4, extra: 31, radius: 64 },
] as const

function opening(fixed?: 40 | 100 | 250) {
  return new Battle(fixed ?? 40, 1, {
    plans: [defaultPlan(), defaultPlan()], seed: 127, growth: fixed ? undefined : true,
  })
}

// A late Blood Moon can mark 30 soldiers per road. Muster both armies up
// to their era-I cap so a rejected bite still has a real, living target.
function mustered() {
  const game = opening(), b = game.basin!
  for (let tick = 1; tick <= 1 + 120 * 60; tick += PREPARE_TICKS) {
    game.tick = tick
    for (const s of SIDES) b.muster!.settle(s)
  }
  game.army.refreshRoster(b)
  for (const s of SIDES) assert.equal(game.army.count(game.heroes[s]), 40)
  return game
}

// Advance the encounter clock alone so neither army can kill a spawn before
// it is counted. The scheduled warning straddles each public boundary.
function scene(at: number, name: EventName, game = opening()) {
  const b = game.basin!
  b.creatures = []
  game.tick = at * 60
  b.teams[0].era = 3
  b.wild.schedule(name, 1)
  const step = (frames = 1) => {
    for (let i = 0; i < frames; i++) {
      game.tick += 2
      b.wild.advance()
    }
  }
  const mobs = (kind: Creature, s?: Side) => b.creatures.filter(m =>
    m.hp && m.kind === kind && (s === undefined || (m.x < MID.x) === (s === 0)))
  return { game, b, step, mobs }
}

test('G follows the warning clock down to the tick, fixed presets always use the opening size', () => {
  for (const [tick, size] of [[0, 40], [14399, 40], [14400, 100], [28799, 100], [28800, 250]]) {
    for (const fixed of [undefined, 40, 100, 250] as const) {
      const { game, b } = scene(tick / 60, 'blood', opening(fixed))
      assert.equal(threatSize(game, b.event), fixed ?? size)
      assert.equal(b.teams[1].era, 0)
      b.teams[1].era = 3
      b.teams[0].era = 0
      assert.equal(threatSize(game, b.event), fixed ?? size)
    }
  }
})

test('all G encounters match the corresponding fixed wave, HP and hazard on both banks', () => {
  for (const { at, stage, size, radius } of bands) for (const name of EVENTS) {
    const g = scene(at, name), control = scene(at, name, opening(size))
    const where = name + ' at ' + at
    assert.deepEqual(g.b.event, control.b.event, where)
    g.step(30)
    control.step(30)
    assert.equal(g.b.event!.active, true, where)
    assert.equal(g.b.event!.stage, stage, where)
    assert.equal(g.b.stage, Math.min(3, stage + 1), where)
    const forces = ({ b }: typeof g) => b.creatures.map(m => [m.kind, m.x < MID.x, m.max])
    assert.deepEqual(forces(g), forces(control), where)
    assert.equal(g.b.freeze, name === 'freeze')
    if (name === 'merchant') assert.equal(g.b.loot.length, 2)
    if (name === 'storm' || name === 'eruption' || name === 'boss') {
      g.step(16)
      assert.deepEqual(g.b.zones.map(z => z.radius), [radius, radius], where)
    }
    if (name === 'nest') {
      g.step(165)
      control.step(165)
      assert.deepEqual(forces(g), forces(control), where)
      for (const s of SIDES) assert.equal(g.mobs('wolf', s).length, [0, 5, 8, 13][stage])
    }
  }
})

test('G reserves each road’s lifetime conversions independently, including marks on the other army', () => {
  for (const { at, size, stage, horde, cap } of bands) {
    const { b, game, step, mobs } = scene(at, 'blood', mustered())
    step(30)
    assert.equal(mobs('zombie').length, horde)
    for (const s of SIDES) {
      assert.equal(mobs('zombie', s).length, horde / 2)
      assert.equal(mobs('caller', s).length, 2)
      const source = mobs('zombie', s)[0]
      const victims = b.units(s ? 0 : 1).filter(u => u.hp)
      assert.ok(victims.length > cap)
      for (const u of victims) b.wild.bite(u, source)
      assert.equal(b.bites.length, cap)
      for (const u of victims.slice(0, cap)) {
        u.hp = 0
        game.fallen(u)
        const raised = b.creatures.at(-1)!
        assert.equal(raised.kind, 'zombie')
        assert.equal(raised.max, vitality('zombie', size, stage, false))
        b.wild.damage(raised, 9999, s)
      }
      b.wild.bite(victims[cap], source)
      assert.equal(b.bites.length, 0)
      assert.equal(b.teams[s ? 0 : 1].muster!.losses, cap)
    }
  }
})

test('caller spells, delayed conversions and the single 17s reinforcement inherit the warning', () => {
  for (const { at, size, stage, marks, horde, extra } of bands) {
    // Start the bite before the next stage, expire it on the boundary.
    const { b, game, step, mobs } = scene(stage === 3 ? at : at - 5, 'blood')
    // Both camps can share a bank. Target a squad at each outpost so
    // each road's summons and converts can be counted independently.
    for (const s of SIDES) {
      const post = b.sites.find(p => p.name === 'outpost' && (p.x < MID.x) === (s === 0))!
      for (const [i, u] of b.units(s).slice(0, 5).entries()) {
        u.x = post.x + (i - 2) * 22
        u.y = post.y
      }
    }
    game.army.refreshRoster(b)
    step(30)
    for (const s of SIDES) {
      const caller = mobs('caller', s)[0]
      assert(b.fight.warn('spell', -1, caller, b.units(s)[2], 76, 1, 0, caller))
      b.wild.impact(caller, b.zones.at(-1)!)
      assert.equal(b.bites.filter(q => q.side === s).length, marks)
      assert.equal(mobs('zombie', s).length, horde / 2 + stage - 1)
    }
    // Keep the caller marks, remove nearby melee sources before the wait.
    for (const m of mobs('zombie')) b.wild.damage(m, 9999, 0)
    step(150)
    assert.equal(b.stage, Math.min(3, stage + 1))
    for (const s of SIDES) {
      assert.equal(b.teams[s].muster!.losses, marks)
      assert.equal(mobs('zombie', s).length, marks)
    }
    // Interrupt the converts to break any immediate second generation.
    for (const m of mobs('zombie')) b.wild.damage(m, 9999, 0, true)
    assert.equal(b.bites.length, 0)
    step(359)
    assert.equal(mobs('zombie').length, 0)
    step(2)
    for (const s of SIDES) {
      const raised = mobs('zombie', s)
      assert.equal(raised.length, extra)
      assert(raised.every(m => m.max === vitality('zombie', size, stage, false)))
    }
    for (const m of mobs('zombie')) b.wild.damage(m, 9999, 0)
    step(60)
    assert.equal(mobs('zombie').length, 0)
  }
})

test('no deferred spawn when the tide was full, and no delayed bite or caller spell after dawn', () => {
  const { b, step, mobs } = scene(479, 'blood')
  // No eligible ground targets until after the reinforcement beat.
  for (const s of SIDES) for (const u of b.units(s)) b.train(u, 'scout')
  step(30 + 512)
  assert.equal(mobs('zombie').length, 100)
  for (const m of mobs('zombie')) b.wild.damage(m, 9999, 0)
  step(12)
  assert.equal(mobs('zombie').length, 0)
  const caller = mobs('caller')[0], victim = b.units(0)[0]
  b.train(victim, 'warrior')
  b.fight.stop(caller)
  b.wild.bite(victim, caller)
  assert.equal(b.bites.length, 1)
  assert(b.fight.warn('spell', -1, caller, victim, 76, 1, 0, caller))
  const spell = b.zones.at(-1)!
  for (const m of mobs('caller')) b.wild.damage(m, 9999, 0)
  step(60)
  assert.equal(b.event, null)
  assert.equal(b.bites.length, 0)
  assert(!b.zones.includes(spell))
  b.wild.impact(caller, spell)
  assert.equal(mobs('zombie').length, 0)
  step(220)
  assert.equal(mobs('caller').length, 0)
  assert.equal(b.teams[0].muster!.losses, 0)
})

test('late G frames admit all guards and both full bite budgets, reject overflow and a forged warning', () => {
  const game = mustered()
  const b = game.basin!, guards = b.creatures.length
  game.tick = 500 * 60
  b.wild.schedule('blood', 0)
  game.advance()
  game.advance()
  const ev = b.event!
  ev.stage = 1
  assert.throws(() => unpack(pack(game)), /Bad frame/)
  ev.stage = 3
  for (const s of SIDES) {
    const source = b.creatures.find(m => m.kind === 'zombie' && (m.x < MID.x) === (s === 0))!
    for (const u of b.units(s).slice(0, 30)) b.wild.bite(u, source)
  }
  for (const f of packSeats(game).map(unpack)) assert.equal(f.basin!.bites.length, 60)
  b.bites.push({ ...b.bites[0], slot: 30 })
  assert.throws(() => unpack(pack(game)), /Bad frame/)
  b.bites.pop()
  for (const s of SIDES) for (const u of b.units(s).slice(0, 30)) {
    u.hp = 0
    game.fallen(u)
  }
  game.advance()
  for (const f of packSeats(game).map(unpack)) {
    assert.equal(f.basin!.creatures.length, guards + 4 + 260)
    assert.equal(f.basin!.bites.length, 0)
    assert.deepEqual(f.count, [10, 10])
  }
})

test('a G bite under possession across 480s consumes one life and keeps the original return clock', () => {
  const game = mustered()
  const b = game.basin!, h = game.heroes[0], body = b.units(0)[0]
  game.tick = 474 * 60
  b.wild.schedule('blood', 0)
  game.advance()
  game.advance()
  const source = b.creatures.find(m => m.kind === 'zombie')!
  Object.assign(body, { x: h.x, y: h.y })
  b.wild.bite(body, source)
  h.hp = 0
  game.advance()
  const clock = h.back
  assert.equal(h.slot, body.slot)
  for (const f of packSeats(game).map(unpack)) assert.equal(f.basin!.bites[0].slot, f.heroes[0].slot)
  for (let i = 0; i < 360; i++) {
    game.advance()
    game.fx.length = 0
  }
  assert.equal(b.stage, 3)
  assert.equal(b.event!.stage, 2)
  assert(h.slot > 0 && Math.abs(h.back - (clock - 6)) < 1e-6)
  assert.equal(b.teams[0].muster!.losses, 1)
  assert.equal(unpack(pack(game)).count[0], 39)
})
