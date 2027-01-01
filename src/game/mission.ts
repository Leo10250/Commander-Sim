import type { Infantry } from './army'
import type { Basin } from './basin'
import {
  BUILDINGS,
  MISSIONS,
  PLAN_TICKS,
  RAID_RETURN,
  TYPES,
  kindIndex,
  type Assignment,
  type BasinView,
  type Destination,
  type Dispatch,
  type MissionPlan,
  type Share,
} from './content'
import { FERRY_SITE } from './ferry'
import { marchRequirement, type FlagRequirement } from './flagRules'
import { captureNeeded, online, waypoint } from './map'
import { FIELD, clamp, foe, type Fighter, type Frame, type Side, type Unit, type Vec } from './model'
import { reviewedDistance } from './reviewPositions'
import { passage, routeKey, type Passage } from './routes'
import { center, commandsUnit, destination, estimate, picks, remainingColumn, reserved, reviewGoal, rosterDistance } from './selection'
import { liveSight, visibility } from './vision'
import { sealAt } from './stormRules'

export type MissionRoute = MissionPlan['route']
export type TacticalPreview = {
  id: number
  goal: Destination
  units: Unit[]
  origin: Vec
  corner: Vec
  size: Share
  ground: number
  needed: number
  requirement?: FlagRequirement
  remaining: number
  eta?: number
  op: Assignment['op']
  existing: boolean
  order: Assignment
}
export type MissionPreview = TacticalPreview & {
  route: MissionRoute
  passage?: Passage
  blocked?: 'slot' | 'empty' | 'changed' | 'returning' | 'crossing' | 'producer'
}

export const onField = (at: Vec) => ({
  x: clamp(at.x, 34, FIELD.width - 34),
  y: clamp(at.y, 34, FIELD.height - 34),
})

// Three URL-safe characters fit the stable slot, role, existing assignment and
// possession bit. No positions or HP. A dead slot cannot be reused during
// PLAN_TICKS (the shortest casualty delay is 18 seconds). The host compares
// these bytes to its own selection. It never decodes a list of recruits.
const alphabet = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_'
function partyKey(army: Unit[], selected: Unit[], h: Fighter, id: number) {
  const chosen = new Set(selected)
  let key = ''
  for (const [i, u] of army.entries()) {
    const occupied = i === h.slot && h.hp > 0
    const assigned = u.group === id && (u.hp > 0 || occupied)
    if (!assigned && !chosen.has(u)) continue
    const bits = i | (kindIndex[u.kind!] << 9) | (Number(assigned) << 16) | (Number(occupied) << 17)
    key += alphabet[bits >> 12] + alphabet[(bits >> 6) & 63] + alphabet[bits & 63]
  }
  return key
}

function posture(v: BasinView, goal: Destination, old?: Dispatch | null) {
  const p = v.buildings[goal.post],
    site = v.sites[p?.site ?? goal.site]
  // A completed upgrade or changed service can retain the same pad serial.
  return (
    (p ? (BUILDINGS.indexOf(p.kind) + 1) | (p.owner << 6) | (+online(p) << 7) | (+!!p.upgrade << 8) : 0) |
    (((site?.owner ?? -1) + 1) << 9) |
    ((old ? MISSIONS.indexOf(old.mission) + 1 : 0) << 11)
  )
}

type Options = [at: Vec, id?: number, size?: Share, op?: Assignment['op'], route?: MissionRoute]
type Roster<U extends Unit> = {
  v: BasinView
  tick: number
  s: Side
  h: Fighter
  count: number
  army: U[]
  enemies: Unit[]
  visible: (p: Vec) => boolean
  busy?: (u: U) => boolean
  distance?: (u: U, to: Vec) => number
}
function project<U extends Unit>(
  { v, tick, s, h, count, army, enemies, visible, busy, distance }: Roster<U>,
  strategic: boolean,
  at: Vec,
  id?: number,
  size: Share = 15,
  op: Assignment['op'] = 'send',
  choice?: MissionRoute,
) {
  // A host shares blue slots across both kingdoms. Use the same company
  // size during selection as the projected client, including ranged picks.
  const base = v.teams[s]
  const team = !s && 'game' in v && (v as Basin).realms
    ? {...base,ground:army.reduce((n,u)=>n+Number(u.hp>0 && !!u.kind && !TYPES[u.kind].air),0)}
    : base
  const free = team.squads.indexOf(null)
  const unavailable = id == null && free < 0
  id ??= free < 0 ? 1 : free + 1
  const old = team.squads[id - 1]
  const goal =
    old && op === 'recall'
      ? { mission: 'return' as const, site: -1, post: -1, x: h.x, y: h.y }
      : old && op === 'reinforce'
        ? old
        : destination(v, s, h, strategic ? [] : enemies, at, !!old && (op === 'send' || op === 'retarget'))
  const recall = goal.mission === 'return'
  const adding = !old || op === 'reinforce'
  const assigned: Unit[] = old ? army.filter((u) => u.hp && u.group === id) : []
  const soldier = army[h.slot]
  if (old && h.hp && soldier?.group === id && !soldier.hp)
    assigned.push({ ...soldier, x: h.x, y: h.y, hp: h.hp })
  // Walking and sailing may be compared only for one identical expedition.
  // Advanced T, reinforcements and ordinary marches keep the role selector.
  const trip =
    strategic && goal.mission === 'raid' && op !== 'reinforce'
      ? passage(v, s, army, goal, id, size, busy, h.slot, distance)
      : undefined
  const comparable = !!trip && !trip.reason
  const route = choice ?? (comparable ? 'walk' : 'land')
  const paired = route !== 'land'
  const sealing=goal.mission==='guard'&&sealAt(v.event,goal)>=0
  const unavailableAtSeal=(u:U)=>!!(u.kind&&TYPES[u.kind].air)||(busy?busy(u):!!u.busy)
  const additions = adding
    ? paired
      ? comparable
        ? trip.party
        : []
      : picks(army, team, goal, size, sealing?unavailableAtSeal:busy, distance)
    : []
  const units = adding ? additions : assigned
  const origin = center(units, h)
  const ground = (op === 'reinforce' ? [...units, ...assigned] : units).filter(
    (u) => u.kind && !TYPES[u.kind].air,
  ).length
  const remaining = remainingColumn(army, team, count, additions.length)
  const order: Assignment = {
    slot: id,
    ...(old ? { stamp: old.ordered } : {}),
    op: recall ? 'recall' : op === 'send' ? (old ? 'retarget' : 'create') : op,
    // Preserve the original point. A second snap at the entity's center
    // can select another flag or the commander.
    ...onField(at),
    share: size,
    ...(recall ? {} : { review: reviewGoal(v, goal) }),
  }
  let blocked: MissionPreview['blocked']
  if (strategic) {
    const post = v.buildings[goal.post]
    if (unavailable || id < 1 || id > 3) blocked = 'slot'
    else if (old ? op === 'create' : op !== 'create' && op !== 'send') blocked = 'changed'
    else if (op === 'reinforce' && recall) blocked = 'returning'
    else if (op === 'reinforce' && old?.postSerial !== post?.serial) blocked = 'changed'
    else if (goal.mission === 'raid' && (!post || !online(post) || post.vacant || post.owner === s))
      blocked = 'producer'
    else if (paired && !comparable) blocked = 'crossing'
    else if (!units.length||sealing&&!ground) blocked = 'empty'
    if (!recall) {
      order.plan = {
        at: tick,
        route,
        // The atlas can draw remembered walls, but a command must never
        // report whether one of those walls has fallen out of sight.
        terrain: routeKey(v, (post) => post.owner === s || visible(post)),
        posture: posture(v, goal, old),
        party: partyKey(army, additions, h, id),
        endpoint: Math.round(goal.x * 4) * 65536 + Math.round(goal.y * 4),
        landing: paired ? (v.sites[FERRY_SITE]?.raisedAt ?? 0) : 0,
      }
    }
  }
  const taking = goal.site >= 0 && goal.mission !== 'guard'
  const requirement = taking && !s ? marchRequirement(v,goal.site,team.ground) : undefined
  const preview: MissionPreview = {
    id,
    goal,
    units,
    origin,
    corner: waypoint(origin, goal, v.freeze, v.journey?.walking?.breaches),
    size,
    ground,
    needed: !taking || requirement ? 0 : op==='reinforce' && old?.banner ? 1 : captureNeeded(team.ground),
    ...(requirement && {requirement}),
    remaining,
    eta: strategic ? undefined : estimate(origin, goal, units, v, s),
    op,
    existing: !!old,
    order,
    route,
    passage: trip,
    blocked,
  }
  return { preview, additions }
}

// Preserve the real slot indices used by partyKey, crew locks and ferry plans.
// Even co-rulers have independent companies. Filter before ranking so a
// nearby ally cannot take the slot and then be rejected at dispatch.
function companyRoster<U extends Unit>(army: U[], owns: (u: U, slot: number) => boolean) {
  return army.map((u, i) => u.hp && !owns(u, i) ? { ...u, hp: 0, group: 0, guard: false } : u)
}

function roster(f: Frame, s: Side): Roster<Unit> {
  const journey = f.basin?.journey
  const own = s === 0 && journey?.company && new Set(journey.company)
  return {
    v: f.basin!,
    tick: f.tick,
    s,
    h: f.heroes[s],
    count: own ? own.size : f.count[s],
    army: own ? companyRoster(f.armies[s], (_, i) => own.has(i)) : f.armies[s],
    enemies: f.armies[foe(s)],
    visible: (p) => visibility(f, s, p) === 2,
  }
}

export function previewOrder(f: Frame, s: Side, ...args: Options): TacticalPreview {
  return project(roster(f, s), false, ...args).preview
}
export function previewMission(f: Frame, s: Side, ...args: Options): MissionPreview {
  return project({ ...roster(f, s), distance: rosterDistance }, true, ...args).preview
}
function host(b: Basin, s: Side, at: number, ...args: Options) {
  const h = b.game.heroes[s],
    distance = reviewedDistance(b.game, s, at)
  const personal = s === 0 && !!b.game.partner
  const army = personal ? companyRoster(b.units(s), u => commandsUnit(b,u)) : b.units(s)
  const result = project<Infantry>(
    {
      v: b,
      tick: b.game.tick,
      s,
      h,
      count: personal ? army.filter(u => u.hp).length : b.game.army.count(h),
      army,
      enemies: b.units(foe(s)),
      visible: liveSight(b, s),
      busy: (u) => reserved(b, u),
      distance,
    },
    true,
    ...args,
  )
  return { ...result, distance }
}
export function planMission(b: Basin, s: Side, ...args: Options): MissionPreview {
  return host(b, s, b.game.tick, ...args).preview
}

export function sameObjective(a: Assignment, b: Assignment) {
  const l = a.review,
    r = b.review
  const x = a.plan,
    y = b.plan
  return (
    a.slot === b.slot &&
    a.stamp === b.stamp &&
    a.op === b.op &&
    l?.mission === r?.mission &&
    l?.site === r?.site &&
    l?.post === r?.post &&
    l?.raised === r?.raised &&
    l?.serial === r?.serial &&
    x?.route === y?.route &&
    x?.terrain === y?.terrain &&
    x?.landing === y?.landing &&
    x?.posture === y?.posture &&
    x?.endpoint === y?.endpoint
  )
}
export function sameMission(a: MissionPreview, b: MissionPreview) {
  return a.size === b.size && a.route === b.route && sameObjective(a.order, b.order)
}

export function verifyMission(b: Basin, s: Side, order: Assignment) {
  const plan = order.plan
  if (!plan || plan.at > b.game.tick || b.game.tick - plan.at > PLAN_TICKS) return
  const { preview, additions, distance } = host(
    b,
    s,
    plan.at,
    order,
    order.slot,
    order.share,
    order.op,
    plan.route,
  )
  const checked = preview.order.plan
  if (preview.blocked || !checked || checked.party !== plan.party || !sameObjective(preview.order, order))
    return
  return {
    goal: preview.goal,
    additions,
    distance,
    pier: plan.route === 'ferry' ? preview.passage!.pier : undefined,
  }
}

export function retreatAt(q: Dispatch) {
  return Math.floor((q.start * RAID_RETURN.percent) / 100)
}

export function retreatWarning(q: Dispatch, tick: number) {
  const limit = retreatAt(q)
  return (
    q.mission === 'raid' && limit > 0 && tick >= q.ordered && q.left <= Math.max(limit + 1, q.start * 0.4)
  )
}
