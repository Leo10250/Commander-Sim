import type { Infantry } from './army'
import type { Basin } from './basin'
import { TYPES, type Destination, type Dispatch, type Mob, type TeamView } from './content'
import { CAMPS, dist2, foe, type Fighter, type Frame, type Side, type Unit, type Vec } from './model'
import { center, destination, living, membersOf } from './selection'
import { visibility } from './vision'

// Call whole banners once per command. A detachment marching across the
// valley keeps its destination even if one straggler passes the commander.
export const CALL_RADIUS = 440
export function canCall(h: Vec, q: Dispatch) {
  return dist2(h,q.center) <= CALL_RADIUS**2 ||
    (q.state === 'garrison' && dist2(h,q) <= CALL_RADIUS**2)
}

// Field orders can pull a sentry off the gate or interrupt a shift at a
// workshop. Leave the commander and dedicated machine crews at their posts.
function selectable(u: Unit, slot: number, t: TeamView) {
  return u.hp > 0 && u.kind && !TYPES[u.kind].major && slot !== t.crew && slot !== t.assetSlot
}

export function fieldRoster(f: Frame, s: Side) {
  const slots: number[] = []
  f.armies[s].forEach((u, i) => {
    if (selectable(u, i, f.basin!.teams[s])) slots.push(i)
  })
  return slots
}

// Resolve on the player's projected frame. Unknown ground is a valid
// destination, but shouldn't magnetize the cursor onto an undiscovered flag.
export function fieldGoal(f: Frame, s: Side, at: Vec): Destination {
  const h = f.heroes[s], v = f.basin!, e = foe(s)
  if (h.hp && dist2(at, h) < 35 ** 2)
    return { x: h.x, y: h.y, mission: 'return', site: -1, post: -1 }
  const market = v.frontier?.towns.find(t=>t.wild>=0 && dist2(t,at)<118**2 && visibility(f,s,t))
  if(market)return {x:market.x,y:market.y,mission:'guard',site:-1,post:-1}
  const threats = [f.heroes[e], ...f.armies[e], ...v.creatures]
  const goal = destination(v, s, h, threats, at, false, p => !!visibility(f, s, p))
  // A company holds the ruins after a successful assault. The older
  // commerce raid has a different purpose and automatically goes home.
  if (goal.mission === 'raid') goal.mission = 'siege'
  return goal
}

type Threat = Infantry | Fighter | Mob
const pursuit = new WeakMap<Dispatch, Threat>()

// A clicked opponent can run. Break pursuit at the last known position
// instead of following it through fog or chasing a replacement soldier.
export function followContact(b: Basin, s: Side, q: Dispatch) {
  const target = pursuit.get(q)
  if (!target) return
  if (!target.hp || !b.survey[s].live(target)) {
    pursuit.delete(q)
    return
  }
  q.x = target.x
  q.y = target.y
}

export type FieldGoal=Destination & {searching?:true; defendTown?:number}
export function sendFieldOrder(b: Basin, s: Side, slots: number[], goal: FieldGoal) {
  const t = b.teams[s], units = b.units(s), h = b.game.heroes[s], tick = b.game.tick
  if(goal.searching){
    const search=b.journey?.conquest?.search
    if(s!==0||!search||t.sightedAt!==undefined||dist2(goal,search)>1)return 'blocked' as const
  }
  const requested = new Set(slots)
  if(goal.defendTown!==undefined){
    const j=b.journey, army=j?.banners, attack=j?.conquest?.invasion
    const town=b.frontier?.towns[goal.defendTown]
    if(s||!army||army.active||!attack||attack.town!==goal.defendTown||
      !['muster','march','battle'].includes(attack.stage)||town?.owner!==0||
      goal.mission!=='guard'||dist2(town,goal)>1)return 'blocked' as const
    // The map explicitly offered a normal call and defense in one order.
    // Leave the same guard detail as the Army panel would.
    army.order({action:'call'})
    const watch=new Set(army.homeSlots)
    for(const p of army.posts)for(const i of p.slots)if(!watch.has(i))requested.add(i)
  }
  const chosen = units.filter(u => requested.has(u.slot) && selectable(u, u.slot, t))
  if (!chosen.length) return 'empty' as const

  // Reuse a banner at this destination, or the first whole company in
  // the selection. Splitting off a few troops needs an unused banner.
  const sources = new Set(chosen.map(u => u.group).filter(Boolean))
  const matching = t.squads.findIndex(q => q?.banner && q.site === goal.site && q.post === goal.post &&
    dist2(q, goal) < 36 ** 2)
  let id = 0
  if (goal.mission !== 'return') {
    const whole = [...sources].find(i => !units.some(u =>
      u.group === i && !requested.has(u.slot) && living(u, h)))
    id = matching >= 0 ? matching + 1 : whole ?? t.squads.indexOf(null) + 1
    if (!id) return 'full' as const
  }

  for (const u of chosen) {
    if(!s)b.journey?.banners?.tactics.forget(u)
    if (u.duty) b.land.releaseSoldier(u)
    if (u.recovering) b.recovery.release(u)
    u.guard = false
    u.rotation = undefined
    u.group = id
  }
  // The player can issue another order while time is still stopped.
  // Update the real dispatches immediately, including partial transfers.
  for (const i of sources) {
    if (t.sailing === i) t.sailing = t.ferry = 0
    if (i === id) continue
    const q = t.squads[i - 1]!
    const rest = membersOf(b, s, i)
    if (!rest.length) {
      t.squads[i - 1] = null
      for (const u of units) if (u.group === i) u.group = 0
    } else {
      q.left = q.start = rest.length
      q.center = center(rest, h)
    }
  }
  if (!id) return 0

  const group = membersOf(b, s, id)
  const old = t.squads[id - 1]
  const q: Dispatch = {
    ...goal, postSerial: b.buildings[goal.post]?.serial,
    banner: matching >= 0 ? old!.banner : {},
    start: group.length, left: group.length, center: center(group, h),
    state: matching >= 0 ? old!.state : 'march', changed: tick, ordered: tick,
  }
  const e = foe(s)
  if (q.mission === 'attack' && q.site < 0 && q.post < 0 && dist2(q, CAMPS[e]) > 1) {
    const target = [b.game.heroes[e], ...b.units(e), ...b.creatures].find(u => u.hp && dist2(u, q) < 1)
    if (target) pursuit.set(q, target)
  }
  t.squads[id - 1] = q
  if(s===0)b.journey?.patrol?.order(q,id)
  t.squadNews = { id, event: 'ordered', at: tick }
  return id
}

// One living bearer anchors the storm. Chain through nearby bodies in
// order of distance, sharing ordinary kill credit with the bearer.
export function stormBanner(b: Basin, s: Side, q: Dispatch, bearer?: Infantry) {
  const banner = q.banner!, tick = b.game.tick
  if (!bearer) {
    delete banner.planted
    return
  }
  banner.planted ??= tick
  if (tick % 12 || (banner.strike && tick - banner.strike.at < 144)) return
  const e = foe(s), targets: Threat[] = []
  const consider = (u: Threat) => {
    if (u.hp && dist2(q, u) < 245 ** 2 && b.survey[s].live(u)) targets.push(u)
  }
  consider(b.game.heroes[e])
  b.game.army.nearby(q, 245, consider, e)
  for (const m of b.targets.at(q, 245, b.creatures)) consider(m)
  if (!targets.length) return

  const chain: Vec[] = [], origin = { x: q.x, y: q.y, side: s }
  for (let i = 0; targets.length && i < Math.min(8, 3 + q.left); i++) {
    const from = chain.at(-1) ?? origin
    const u = targets.reduce((a, c) => dist2(a, from) < dist2(c, from) ? a : c)
    targets.splice(targets.indexOf(u), 1)
    chain.push({ x: u.x, y: u.y })
    if ('formation' in u) {
      if (b.fight.hurt(u, 52, origin)) bearer.merit++
    } else if ('id' in u) {
      if (b.wild.damage(u, 108, s, true, false, bearer, false)) bearer.merit += 2
    } else {
      b.game.hitHero(u, origin, 84, 12, 'special')
      if (!u.hp && !u.back) b.gain(s, bearer, false)
    }
  }
  banner.strike = { at: tick, chain }
  b.game.emit('siege', s, q)
}
