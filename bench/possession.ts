// Compare the inherited common attack loop, release-only changes and body
// mechanics. A small sandbox per ground role, using live targeting and HP.
// node --import tsx bench/possession.ts [archer ...] > .local/ce/ROLES.jsonl
import assert from 'node:assert/strict'
import { field } from '../tests/fixture'
import { KINDS, TYPES, type Kind } from '../src/game/content'
import { Button, SIDES, type Side } from '../src/game/model'

const roles = KINDS.filter((k) => !TYPES[k].air)
const args = process.argv.slice(2)
const cases = args.length ? roles.filter((k) => args.includes(k)) : roles
assert(!args.length || cases.length === args.length, 'Expected distinct, eligible ground bodies')
type Mode = 'j' | 'auto' | 'move'
type Seen = { side: Side; seq: number; tick: number; variant?: string; outcome?: string }

function play(role: Kind, mode: Mode, side: Side) {
  const f = field(40, {}, undefined, 377)
  const { b, game } = f
  const target = side === 1 ? 0 : 1,
    sign = side ? -1 : 1
  const h = game.heroes[side],
    victim = game.heroes[target]
  const unit = b.units(side)[0],
    ally = b.units(side)[1]
  const spec = TYPES[role]
  const x = side ? 2040 : 1280,
    y = 930
  const gap = Math.max(26, Math.floor(spec.reach * 0.75))
  const step = (dx: number) => ({ x: x + sign * dx, y })
  b.creatures = []
  for (const s of SIDES) game.army.command(game.heroes[s], 'hold', 0)
  Object.assign(h, step(0))
  Object.assign(victim, step(spec.attack === 'ram' || spec.attack === 'heal' ? 260 : gap))
  b.train(unit, role)
  Object.assign(unit, step(0), { wait: 0, merit: 3 })
  if (spec.attack === 'heal') Object.assign(ally, step(55), { hp: 15, struckAt: 0, stun: 15 })
  const gate = spec.attack === 'ram' ? b.land.add(target, -1, 'gate', step(56), true) : undefined
  const start = [victim.hp, ally.hp, gate?.hp || 0]
  const serial = unit.serial
  game.hitHero(h, victim, 9000, 0, 'heavy')
  f.tick()
  assert.equal(h.slot, unit.slot, role)
  assert.equal(h.kind, role)
  assert.equal(h.hp, spec.hp)
  assert.equal(h.back, 30)
  const releases: Seen[] = []
  const lights: number[] = []
  const contacts: number[][] = []
  let observed = start
  const frames = mode === 'move' ? 30 : 360
  const from = [h.x, h.y]
  for (let i = 0; i < frames; i++) {
    const tap = mode === 'j' && i % 15 === 0
    f.input(
      {
        dy: mode === 'move' ? -1 : 0,
        aim: mode === 'move' ? null : side ? Math.PI : 0,
        auto: mode === 'auto',
        press: tap ? Button.attack : 0,
        held: tap ? Button.attack : 0,
      },
      side,
    )
    game.advance()
    for (const item of (game as typeof game & { releases?: Seen[] }).releases ?? [])
      if (item.side === side && item.tick === game.tick) releases.push({ ...item })
    for (const effect of game.fx) if (effect.side === side && effect.kind === 'light') lights.push(game.tick)
    game.fx.length = 0
    const now = [victim.hp, ally.hp, gate?.hp || 0]
    if (now.some((v, j) => v !== observed[j])) contacts.push([game.tick, ...now])
    observed = now
    if (victim.back || h.slot !== unit.slot) break
  }
  assert.equal(unit.serial, serial)
  return {
    role,
    mode,
    side,
    serial,
    attack: spec.attack,
    nativeSeconds: spec.period,
    baseSpeed: spec.speed,
    ticks: game.tick,
    origin: from,
    travel: +Math.hypot(h.x - from[0], h.y - from[1]).toFixed(3),
    targetHP: start,
    contacts,
    lights,
    releases,
    wait: unit.wait,
    merit: unit.merit,
  }
}
for (const role of cases)
  for (const mode of ['j', 'auto', 'move'] as const)
    for (const side of SIDES) console.log(JSON.stringify(play(role, mode, side)))
