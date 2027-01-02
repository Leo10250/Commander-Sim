// Shared commissioning fixture for the worker pressure test and for the
// P1 real-browser late fight. No test imports in the shipped game.
import type { Basin } from '../src/game/basin'
import type { Battle } from '../src/game/battle'
import { worldStage } from '../src/game/calendar'
import { MILESTONES } from '../src/game/content'
import { choices, opposite } from '../src/game/map'
import { SIDES, type Side } from '../src/game/model'
import { FIRST_LIMIT, GROWTH_SLOTS } from '../src/game/muster'

// Fill the dedicated 250+50 pool through actual production. Run only the
// two recruitment clocks between the construction phase and the siege.
// Stage living troops in ranks away from the exits so pads clear between
// batches. No manipulation of health, reserve balance or admission timers.
export function fillRanks(b: Basin, until: number) {
  if (!b.muster) throw Error('Growth fixture requires an expanding army')
  const g = b.game
  const goal = GROWTH_SLOTS
  const park = (s: Side) => {
    for (const u of b.units(s))
      if (u.hp) {
        u.x = opposite(560 + (u.slot % 15) * 22, s)
        u.y = 660 + Math.floor(u.slot / 15) * 22
      }
  }
  for (const s of SIDES) park(s)
  while (g.tick < until) {
    g.tick++
    for (const s of SIDES) {
      if (!(g.tick % 2)) b.supply.tick(s)
      if (b.muster.settle(s)) park(s)
    }
  }
  for (const s of SIDES) {
    const m = b.teams[s].muster!
    const serials = new Set(b.units(s).filter((u) => u.hp).map((u) => u.serial))
    if (m.entered !== FIRST_LIMIT || m.paid !== goal - FIRST_LIMIT || m.losses || serials.size !== goal)
      throw Error('Incomplete roster ' + [s, m.entered, m.paid, m.losses, serials.size])
    b.teams[s].ground = b.onGround(s)
    // The setup advances only production. Refresh the wave prediction at
    // the same boundary as Battle.advance before validating both seats.
    b.disruption.settle(s)
  }
  g.army.refreshRoster(b)
}

// Authored, symmetric camps and two towns each. Start on a quiet interval,
// with ranks already earned. Natural progression is measured separately.
export function prepareLate(game: Battle, until: number, unrankedGuest = false) {
  const b = game.basin
  if (!game.growth || !b?.muster || game.tick) throw Error('Expected a fresh growth room')
  game.tick = 1
  for (const s of SIDES) {
    const team = b.teams[s]
    team.era = 3
    team.points = MILESTONES[3]
    for (const site of [s, 4 + s]) b.land['occupy'](site, s)
    for (const [site, kind] of [
      [-1, 'training'],
      [-1, 'barracks'],
      [s, 'barracks'],
      [4 + s, 'barracks'],
    ] as const) {
      const plot = choices(b, s, false).find((p) => p.target === site && p.action === kind && !p.blocked)
      if (!plot) throw Error('Missing ' + [s, site, kind])
      b.land.add(s, site, kind, plot, true)
    }
    for (const n of s && unrankedGuest ? [3] : [6, 10, 16]) b.earn(game.heroes[s], n)
    b.supply.refresh(s)
  }
  fillRanks(b, until)
  b.stage = worldStage(until / 60)
  b.wild.schedule('merchant', 60)
}
