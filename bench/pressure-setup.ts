// One authored assault, used by Node timing runs and a test-only browser
// build. No timers, input overrides or shortcuts after this scene opens.
import { fillRanks } from './late-field'
import type { Battle } from '../src/game/battle'
import type { Basin } from '../src/game/basin'
import { ECONOMY, MILESTONES, extraSlots, type Building } from '../src/game/content'
import { choices, opposite, plotLimit, structuresAt, worksOrder } from '../src/game/map'
import { MID, SIDES, WAVE_PERIOD, foe, neutral, reserveSize, sign, type Side } from '../src/game/model'
import { layout } from '../src/game/rampart'
import { MAX_BUILDINGS } from '../src/game/validate'
import { packSeats, unpack } from '../src/game/wire'

const size = 250

function check(value: unknown, reason = 'Assault arrangement is invalid'): asserts value {
  if (!value) throw Error(reason)
}

function equal(value: unknown, expected: unknown) {
  if (value !== expected) throw Error('Expected ' + expected + ', got ' + value)
}

function install(b: Basin, s: Side, site: number, kind: Building) {
  const plot = choices(b, s, false).find((p) => p.target === site && p.action === kind && !p.blocked)
  check(plot, 'illegal plot ' + [s, site, kind].join('/'))
  return b.land.add(s, site, kind, plot, true)
}

export function prepareSiege(game: Battle, allJobs: boolean) {
  const b = game.basin!
  const growth = !!game.growth
  check(!game.tick && b && game.size === (growth ? 40 : size))
  const tick = (steps: number) => {
    for (let i = 0; i < steps; i++) {
      game.advance(false)
      game.fx.length = 0
    }
  }
  // Remove the original guards and use the real capture handler to create
  // the outpost garrisons, local rewards and ownership timestamps.
  for (const m of b.creatures) b.wild.damage(m, m.hp, m.x < MID.x ? 0 : 1)
  tick(2)
  for (const i of b.sites.keys()) b.land['occupy'](i, i % 2 ? 1 : 0)
  for (const s of SIDES) {
    const t = b.teams[s]
    t.era = 3
    t.points = MILESTONES[3]
    install(b, s, -1, 'training')
    install(b, s, -1, 'barracks')
    install(b, s, s, 'range')
    install(b, s, 4 + s, 'barracks')
    install(b, s, -1, s ? 'sanctuary' : 'foundry')
    t.primary = s ? 'arcane' : 'industry'
    t.phase = 1
    install(b, s, -1, s ? 'mageTower' : 'factory')
    t.path = s ? 'magic' : 'modern'
    t.phase = 2
    install(b, s, -1, s ? 'ferocity' : 'enchant')
    t.secondary = s ? 'savage' : 'arcane'
    t.phase = 3
  }
  // Run the real build and wave clocks. No HP, slot, rest, supply or wave
  // edits. Move chosen builders within reach during this setup only.
  // Acquired bastions need a continuous 12 s clear interval before Fort.
  tick(60 * 12)
  const waves: number[][] = []
  for (const kind of ['fort', 'castle'] as const) {
    for (const [id, p] of b.buildings.entries()) {
      if (p.kind !== (kind === 'fort' ? 'bastion' : 'fort')) continue
      b.land.request(p.owner, worksOrder(b, p.site, kind, id))
      check(p.worker >= 0)
      const worker = b.units(p.owner)[p.worker]
      worker.x = p.x
      worker.y = p.y + 56
    }
    tick(WAVE_PERIOD * 60)
    waves.push(b.teams.map((t) => t.supply.sent))
  }
  if (growth) {
    fillRanks(b, 37500 - 60 * 12)
    for (const p of packSeats(game)) check(unpack(p).count.every((n) => n === 300))
  }
  for (const s of SIDES) {
    const t = b.teams[s]
    equal(game.army.count(game.heroes[s]), size + extraSlots(size))
    equal(t.cap, size + extraSlots(size))
    equal(game.army.reserves[s], reserveSize(game.size) - extraSlots(size) + t.supply.produced)
    check(t.major >= 0)
    equal(b.buildings.filter((p) => p.owner === s && p.kind === 'castle').length, 2)
    for (const site of [-1, s, 4 + s, ...(s ? [] : [2])]) {
      if (site === 2) install(b, s, site, 'tower')
      install(b, s, site, 'gate')
      equal(structuresAt(b, s, site).length, plotLimit(site, t.era))
    }
  }
  equal(b.sites.filter((v) => v.owner !== -1).length, 10)
  check(b.buildings.length <= MAX_BUILDINGS)
  equal(b.buildings.filter((p) => p.span === 0).length, 7)
  equal(b.buildings.filter((p) => !p.span && ECONOMY.some((k) => k === p.kind)).length, 16)
  // Start the repair clocks before the measured siege. Active pressure
  // now releases the crew, so apply it only AFTER staging all 123 jobs.
  for (const s of SIDES) if (b.teams[s].maintenance?.auto) b.land.request(s, worksOrder(b, -1, 'repairOff'))
  const jobs = b.buildings.filter(
    (p) => allJobs || ['yard', 'castle', 'training', 'barracks'].includes(p.kind),
  )
  game.tick = 37500 - 60 * 12
  b.wild.schedule('blood', 12 + 1 / 30)
  for (const p of jobs) b.land.hit(p, 170, foe(p.owner))
  tick(60 * 12)
  for (const p of jobs) {
    b.land.request(p.owner, worksOrder(b, p.site, 'mend', b.buildings.indexOf(p)))
    check(p.worker >= 0, JSON.stringify([p.kind, p.site, p.span, p.clear, b.teams[p.owner].note]))
  }
  // Start a late-stage Moon with normal callers, lanes and target state.
  equal(game.tick, 37500)
  // Publish the attack immediately before the first maintenance update.
  // A full tick now correctly suspends any endangered job.
  b.wild.advance()
  check(b.event?.name === 'blood')
  check(b.event.active && b.event.stage === 3)
  return waves
}

export function startSiege(b: Basin) {
  b.wild.advance()
  for (const s of SIDES) stage(b, s)
}

function stage(b: Basin, s: Side) {
  const game = b.game,
    h = game.heroes[s],
    enemy = foe(s)
  const gate = layout(4 + enemy, enemy)!.edges[0]
  const producer = b.buildings.find((p) => p.owner === enemy && p.site === -1 && p.kind === 'yard')!
  const destinations = [gate, producer, b.sites[2]]
  for (const [i, p] of destinations.entries()) {
    b.command(h, { ...neutral(), dispatch: { x: p.x, y: p.y, op: 'create', slot: i + 1, share: 15 } }, 0)
  }
  const d = sign(s)
  h.x = MID.x - d * 38
  h.y = MID.y
  const counts = [0, 0, 0, 0]
  for (const u of b.units(s)) {
    if (!u.hp) continue
    const i = counts[u.group]++
    if (u.group === 1) {
      u.x = gate.x - d * (26 + (i % 4) * 19)
      u.y = gate.y + (Math.floor(i / 4) - 5) * 22
    } else if (u.group === 2) {
      u.x = opposite(625 + (i % 5) * 24, enemy)
      u.y = producer.y + (Math.floor(i / 5) - 4) * 22
    } else if (u.group === 3) {
      u.x = MID.x - d * (235 + (i % 5) * 21)
      u.y = b.sites[2].y + (Math.floor(i / 5) - 3) * 20
    } else if (i < 48) {
      const anchor = b.event!.points[s + (i < 24 ? 0 : 2)]
      u.x = anchor.x + ((i % 8) - 4) * 24
      u.y = anchor.y + (i < 24 ? 1 : -1) * (45 + Math.floor((i % 24) / 8) * 22)
    } else {
      u.x = MID.x - d * (16 + ((i - 48) % 12) * 22)
      u.y = MID.y + (Math.floor((i - 48) / 12) - 5) * 22
    }
    b.constrain(u, s)
  }
  game.army.command(h, 'charge', game.tick)
}
