import type { Basin } from './basin'
import type { Assignment, BasinView, Dispatch } from './content'
import { producerImpact } from './disruption'
import { online, producer } from './map'
import { planMission } from './mission'
import { dist2, foe, type Side, type Vec } from './model'
import { RouteAtlas } from './routes'

// The enemy controls are never inspected. These warnings are visible to
// both the player and the practice opponent on the same public map.
export function threatenedProducer(v: BasinView, defender: Side, size: number, stock: number) {
  let best = -1,
    score = 0
  const consider = (index: number, from: Vec) => {
    const p = v.buildings[index]
    if (!p || p.owner !== defender || dist2(p, from) > 590 ** 2) return
    const value = producerImpact(v, size, stock, index)?.score ?? 0
    if (value > score) {
      best = index
      score = value
    }
  }
  const rival = foe(defender)
  for (const q of v.teams[rival].squads) {
    if (!q) continue
    if (q.mission === 'raid' && q.postSerial === v.buildings[q.post]?.serial) consider(q.post, q.center)
    // The intended landing producer remains private until the raid lands.
  }
  for (const m of v.creatures) if (m.hp && m.mark >= 0) consider(m.mark, m)
  return best
}

export function futileRaid(b: Basin, side: Side, q: Dispatch) {
  if (q.mission !== 'raid' || q.state === 'combat' || b.game.tick - q.ordered < 300) return false
  const post = b.buildings[q.post],
    defender = foe(side)
  if (!post || post.serial !== q.postSerial || !online(post) || post.owner !== defender) return true
  // Do not throw away a fight at the objective for a single quiet beat.
  return (
    dist2(q.center, post) > 300 ** 2 &&
    !producerImpact(b, b.game.size, b.game.army.reserves[defender], q.post)?.score
  )
}

export function planRaid(b: Basin, side: Side, atlas: RouteAtlas): Assignment | undefined {
  const defender = foe(side),
    stock = b.game.army.reserves[defender]
  if (!b.teams[side].squads.includes(null)) return
  let score = 0,
    index = -1
  // Only route the strongest useful prospect. The slow decision cadence
  // must not result in a burst of separate path fields for every structure.
  for (const [i, p] of b.buildings.entries()) {
    if (p.owner !== defender || p.vacant || !producer(p.kind) || !online(p)) continue
    const effect = producerImpact(b, b.game.size, stock, i)
    if (!effect?.score) continue
    const value = effect.score - Math.min(1, Math.sqrt(dist2(b.game.heroes[side], p)) / 3000)
    if (value > score) {
      index = i
      score = value
    }
  }
  if (index < 0) return
  const at = b.buildings[index]
  const preview = planMission(b, side, at)
  if (preview.blocked || preview.goal.post !== index || preview.goal.mission !== 'raid') return
  const routes = atlas.compare(b, side, preview.goal, preview.units, preview.passage, b.units(defender))
  const boat = routes.ferry
  // A guard widens the interval. A roaming pack, breach or thaw
  // leaves the duration unknown and rules out this trip.
  const cross = boat && boat.total !== undefined && (boat.recommended || routes.walk.seconds === undefined)
  if (cross) {
    const sailing = planMission(b, side, at, preview.id, 15, 'send', 'ferry')
    if (!sailing.blocked) return sailing.order
  }
  if (routes.walk.seconds === undefined) return
  return preview.order
}
