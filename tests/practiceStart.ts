import type { Battle } from '../src/game/battle'

// The wounded commander must see our camp before withdrawing to counterattack.
export const fieldClashSeed = 286

// Use the same staging in Node and the isolated dev worker. An exposed,
// wounded opponent has reached our forward guard. All input after t=0 is live.
export function fieldClash(battle: Battle) {
  const b = battle.basin!
  const [h, g] = battle.heroes
  const [blue, red] = b.teams
  b.creatures = []
  b.event = null
  Object.assign(h, { x: 1140, y: 930 })
  Object.assign(g, { x: 1320, y: 930, hp: 198 })
  for (const s of [0, 1] as const) {
    const t = s ? red : blue
    Object.assign(t, { era: 3, points: 231, advanceAt: 0 })
    for (const u of b.units(s))
      if (u.hp) {
        u.x = (s ? 1380 : 1065) + ((u.slot % 5) - 2) * 24
        u.y = 930 + (Math.floor(u.slot / 5) - 3) * 23
      }
  }
  b.sites[1].owner = b.sites[5].owner = 1
  b.land.add(1, 1, 'barracks', { x: 2509, y: 892 }, true)
  b.land.add(1, 5, 'tower', { x: 2026, y: 1262 }, true)
  battle.army.command(h, 'hold', 0)
}
