import type { Infantry } from './army'
import type { Battle } from './battle'
import { PLAN_TICKS } from './content'
import type { Side, Vec } from './model'
import { GROWTH_SLOTS } from './muster'
import { rosterDistance } from './selection'

// Nearby candidates trade places every few ticks during a march. Reproduce
// proximity ordering from the frame the player actually reviewed. Everything
// else, including role, bank, vacancies and busy state, is checked live.
// Never retain a frame buffer, accept client coordinates or move a soldier.
type Row = { tick: number; positions: Uint16Array }
const rows = new WeakMap<Battle, Row[]>()
const capacity = PLAN_TICKS + 1

// Only called by seat encoding. Both seats share this row. At 300 per side
// this ring takes at most 290,400 bytes, and a rematch creates a new Battle.
export function recordPositions(game: Battle) {
  const slots = game.army.troops[0].length
  if (!game.basin || slots > GROWTH_SLOTS) return
  let ring = rows.get(game)
  if (!ring) rows.set(game, (ring = []))
  const index = game.tick % capacity
  const row = (ring[index] ??= { tick: game.tick, positions: new Uint16Array(slots * 4) })
  row.tick = game.tick
  return row.positions
}

export function reviewedDistance(game: Battle, s: Side, tick: number) {
  if (tick === game.tick || tick > game.tick || game.tick - tick > PLAN_TICKS) return rosterDistance
  const row = rows.get(game)?.[tick % capacity]
  if (!row || row.tick !== tick) return rosterDistance
  const base = s * game.army.troops[s].length * 2
  return (u: Infantry, target: Vec) => {
    const i = base + u.slot * 2
    const x = row.positions[i]
    if (!x) return rosterDistance(u, target)
    return (x / 4 - target.x) ** 2 + (row.positions[i + 1] / 4 - target.y) ** 2
  }
}
