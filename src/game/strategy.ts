import type { Basin } from './basin'
import type { Assignment, BasinView, Dispatch } from './content'
import { producerImpact } from './disruption'
import { online, producer } from './map'
import { planMission } from './mission'
import { dist2, foe, type Side, type Vec } from './model'
import { RouteAtlas } from './routes'
import { membersOf } from './selection'
import { liveSight, targetSight } from './vision'

export function threatenedProducer(v: BasinView, defender: Side, size: number, stock: number) {
  const rival = foe(defender)
  const squads = v.teams[rival].squads
  if (!squads.some((q) => q?.mission === 'raid') && !v.creatures.some((m) => m.hp && m.mark >= 0)) return -1
  const visible = targetSight(v, defender)
  let best = -1,
    score = 0
  const consider = (index: number, attackers: Vec[]) => {
    const p = v.buildings[index]
    if (!p || p.owner !== defender) return
    if (!attackers.some((u) => dist2(p, u) <= 590 ** 2 && (!visible || visible(u)))) return
    const value = producerImpact(v, size, stock, index)?.score ?? 0
    if (value > score) {
      best = index
      score = value
    }
  }
  // A squad's center can be in sight even when all of its soldiers are
  // hidden. Only a real sighting near the producer can sound the alarm.
  if ('game' in v) {
    for (const [i, q] of squads.entries()) {
      if (q?.mission === 'raid' && q.postSerial === v.buildings[q.post]?.serial)
        consider(q.post, membersOf(v as Basin, rival, i + 1))
    }
  }
  for (const m of v.creatures) if (m.hp && m.mark >= 0) consider(m.mark, [m])
  return best
}

// Keep building indices stable for the order. Hidden backup workshops,
// walls and roaming packs must not influence the opponent's route choice.
function raidView(b: Basin, side: Side, visible: (p: Vec) => boolean) {
  const view = b.snapshot()
  view.buildings = view.buildings.map((p) =>
    p.owner === side || visible(p) ? p : { ...p, hp: 0, vacant: true },
  )
  view.creatures = view.creatures.filter(visible)
  return view
}

export function futileRaid(b: Basin, side: Side, q: Dispatch) {
  if (q.mission !== 'raid' || q.state === 'combat' || b.game.tick - q.ordered < 300) return false
  const visible = liveSight(b, side)
  if (!visible(q)) return false
  const post = b.buildings[q.post],
    defender = foe(side)
  if (!post || post.serial !== q.postSerial || !online(post) || post.owner !== defender) return true
  // Do not throw away a fight at the objective for a single quiet beat.
  return (
    dist2(q.center, post) > 300 ** 2 &&
    !producerImpact(raidView(b, side, visible), b.game.size, b.game.army.reserves[defender], q.post)?.score
  )
}

export function planRaid(b: Basin, side: Side, atlas: RouteAtlas): Assignment | undefined {
  const defender = foe(side),
    stock = b.game.army.reserves[defender]
  if (!b.teams[side].squads.includes(null)) return
  const visible = liveSight(b, side)
  const view = raidView(b, side, visible)
  let score = 0,
    index = -1
  // Only route the strongest useful prospect. The slow decision cadence
  // must not result in a burst of separate path fields for every structure.
  for (const [i, p] of view.buildings.entries()) {
    if (p.owner !== defender || p.vacant || !producer(p.kind) || !online(p)) continue
    const effect = producerImpact(view, b.game.size, stock, i)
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
  const routes = atlas.compare(
    view, side, preview.goal, preview.units, preview.passage, b.units(defender).filter(visible), b.game.tick,
  )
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
