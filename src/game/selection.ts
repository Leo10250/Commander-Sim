import type { Basin } from './basin'
import type { Infantry } from './army'
import type { FrontierTown } from './frontier'
import { cityRelation } from './cityStates'
import { rivalStation } from './initiativeTypes'
import {
  TYPES,
  isSupport,
  type BasinView,
  type Destination,
  type GoalReview,
  type Kind,
  type Mission,
  type Share,
  type TeamView,
} from './content'
import { CAMPS, FIELD, MID, clamp, dist2, foe, type Fighter, type Side, type Unit, type Vec } from './model'
import { captureNeeded, fortification, hasCamp, producer, snap, waypoint, isWater, BANK } from './map'
import { contact, edgeOf, intersects, solid } from './rampart'
import { sealAt } from './stormRules'

// A point can resolve to an entirely different order after a flag changes
// hands. The host always resolves identity and computes membership itself.
export function reviewGoal(v: BasinView, goal: Destination): GoalReview {
  const { mission, site, post } = goal
  const target = v.buildings[post]
  return {
    mission,
    site,
    post,
    raised: v.sites[site >= 0 ? site : (target?.site ?? -1)]?.raisedAt ?? 0,
    serial: target?.serial ?? (site<0&&mission==='guard'&&sealAt(v.event,goal)>=0?v.event!.serial:0),
  }
}

export function sameGoal(expected: GoalReview, actual: GoalReview) {
  return (
    expected.site === actual.site &&
    expected.post === actual.post &&
    expected.serial === actual.serial &&
    expected.mission === actual.mission &&
    expected.raised === actual.raised
  )
}

// In an alliance soldiers can guard the other player's square. Only its
// owner may use services like a ferry. In war the square is an attack goal.
export function friendlySite(v: BasinView, s: Side, site: number, requireOwner = false) {
  if (v.sites[site].owner !== s) return false
  if (s) return true
  if ('game' in v) {
    const b = v as Basin
    if (!b.realms || (!requireOwner && b.game.kingdoms !== 'war')) return true
    const town = b.frontier!.towns.find(t => t.site === site)
    return !town || b.realms.held(town)
  }
  const realms = v.journey?.realms
  return !realms || (!requireOwner && realms.mode !== 'war') ||
    !realms.otherTowns.some(i => v.frontier!.towns[i].site === site)
}

export function friendlyPost(v: BasinView, s: Side, index: number) {
  const post = v.buildings[index]
  if (post.owner !== s) return false
  if (s) return true
  if ('game' in v) {
    const b = v as Basin
    return b.game.kingdoms !== 'war' || b.realms?.buildingOwner(post) !== foe(b.game.seatId)
  }
  const realms = v.journey?.realms
  return realms?.mode !== 'war' || !realms.otherPosts.includes(index)
}

// Use the same flag for the command button, the map preview and the host.
// In split worlds both human armies are side zero, even during a war.
export function townDestination(v:BasinView,s:Side,target:FrontierTown|number):Destination {
  if(typeof target==='number'||target.site>=0){
    const site=typeof target==='number'?target:target.site
    const {x,y,owner}=v.sites[site]
    return {x,y,site,post:-1,mission:friendlySite(v,s,site)?'guard':owner<0?'capture':'attack'}
  }
  const b='game' in v?v as Basin:undefined,realm=v.journey?.realms
  const other=b ? b.game.kingdoms==='war'&&b.realms?.owner(target)===foe(b.game.seatId) :
    realm?.mode==='war'&&realm.otherTowns.includes(target.id)
  const seat=b?.realms?b.game.seatId:realm?.captain??0
  const hostile=!s&&(other||cityRelation(target,seat)?.state==='war')
  return {x:target.x,y:target.y,site:-1,post:-1,mission:hostile?'attack':'guard'}
}

export function destination(
  v: BasinView,
  s: Side,
  h: Fighter,
  enemies: (Vec & { hp: number })[],
  pointer: Vec,
  canReturn = false,
  known?: (p: Vec) => boolean,
): Destination {
  pointer = { x: clamp(pointer.x, 34, FIELD.width - 34), y: clamp(pointer.y, 34, FIELD.height - 34) }
  const seal=sealAt(v.event,pointer)
  if(seal>=0)return {...v.event!.points[seal],mission:'guard',site:-1,post:-1}
  let best = Infinity
  let target: Destination | undefined
  const consider = (p: Vec, mission: Mission, radius: number, site = -1, post = -1) => {
    const d = dist2(p, pointer)
    if (d >= best || d > radius ** 2) return
    best = d
    target = { mission, site, post, x: p.x, y: p.y }
  }
  for (const [i, p] of v.sites.entries())
    if (!known || known(p)) consider(p, friendlySite(v, s, i) ? 'guard' : p.owner < 0 ? 'capture' : 'attack', 97, i)
  if(!s&&v.journey)for(const t of v.frontier?.towns??[])
    if(t.wild>=0&&dist2(t,pointer)<=118**2&&(!known||known(t)))consider(t,townDestination(v,s,t).mission,118)
  for (const [i, p] of v.buildings.entries()) {
    if (!p.hp || p.vacant) continue
    const defend = friendlyPost(v, s, i)
    consider(
      contact(p, pointer),
      defend ? 'guard' : fortification(p.kind) ? 'siege' : producer(p.kind) ? 'raid' : 'attack',
      55,
      -1,
      i,
    )
  }
  if (hasCamp(v,foe(s)) && (!known || known(CAMPS[foe(s)]))) consider(CAMPS[foe(s)], 'attack', 133)
  consider(CAMPS[s], 'guard', 103)
  if (canReturn && h.hp && dist2(h, pointer) < 33 ** 2 && best > 14 ** 2) consider(h, 'return', 33)
  if (target) return target
  let nearest: Vec | undefined
  for (const u of enemies)
    if (u.hp && dist2(pointer, u) < 56 ** 2 && dist2(pointer, u) < best) {
      best = dist2(pointer, u)
      nearest = u
    }
  if (nearest) return { mission: 'attack', site: -1, post: -1, x: nearest.x, y: nearest.y }
  const p = snap(h, null, [], pointer)
  if (isWater(p, v.freeze)) p.x = MID.x + (pointer.x < MID.x ? -1 : 1) * (BANK + 20)
  return { ...p, mission: 'guard', post: -1 }
}

export function reserved(b: Basin, u: Infantry) {
  const t = b.realms?.teamFor(u) ?? b.teams[u.side]
  return !!(
    u.away ||
    (u.side ? rivalStation(b,u) : b.journey?.banners?.stationed(u)) ||
    u.duty ||
    u.guard ||
    u.recovering ||
    u.stun > 0 ||
    b.fight.locked(u) ||
    b.game.army.chops[u.side]?.slot === u.slot ||
    u.slot === t.crew ||
    u.slot === t.assetSlot ||
    u.slot === t.major ||
    b.bites.some((q) => q.side === u.side && q.slot === u.slot)
  )
}
function preference(k: Kind, m: Mission) {
  const spec = TYPES[k],
    siege = spec.attack === 'ram' || spec.attack === 'shell'
  switch (m) {
    case 'siege':
      return siege ? 0 : spec.job === 'line' ? 1 : isSupport(k) ? 2 : 3
    case 'raid':
      return spec.job === 'raid' && spec.speed >= 1.2
        ? 0
        : spec.job === 'raid'
          ? 1
          : spec.speed >= 1.1
            ? 2
            : spec.job === 'line'
              ? 3
              : siege
                ? 5
                : 4
    case 'guard':
      return k === 'shield' || spec.attack === 'heal' ? 0 : isSupport(k) ? 1 : spec.job === 'line' ? 2 : 3
    case 'capture':
    case 'attack':
      return spec.air ? 5 : spec.job === 'line' ? 0 : isSupport(k) ? 1 : spec.job === 'raid' ? 2 : 3
    case 'return':
      return 0
  }
}

// Both map seats see quarter-unit coordinates. Compare the same distances
// at admission so a rounding difference cannot change the last chosen slot.
export function rosterDistance(u: Unit, to: Vec) {
  return (Math.round(u.x * 4) / 4 - to.x) ** 2 + (Math.round(u.y * 4) / 4 - to.y) ** 2
}

export function picks<U extends Unit>(
  units: U[],
  team: TeamView,
  goal: Destination,
  share: Share,
  busy: (u: U) => boolean = (u) => !!u.busy,
  distance: (u: U, target: Vec) => number = dist2,
) {
  const roster = units.filter(
    (u, i) =>
      u.hp &&
      u.kind &&
      !u.group &&
      !u.guard &&
      !busy(u) &&
      !TYPES[u.kind].major &&
      !(team.pin && isSupport(u.kind)) &&
      i !== team.crew &&
      i !== team.major &&
      i !== team.assetSlot,
  )
  const n = roster.length ? Math.max(1, Math.round((roster.length * share) / 100)) : 0
  // Stagger each column of a large force by role. Keep shields and ranged
  // support together where possible, and prefer nearby soldiers within a role.
  const score = (u: U) => preference(u.kind!, goal.mission)
  const order = (a: U, b: U) => score(a) - score(b) || distance(a, goal) - distance(b, goal)
  roster.sort(order)
  const selected = roster.slice(0, n)
  if (n >= 4 && (goal.mission === 'guard' || goal.mission === 'capture' || goal.mission === 'siege')) {
    const wanted = Math.min(
      Math.floor(n / 4),
      goal.mission === 'capture' ? Math.max(0, n - captureNeeded(team.ground)) : n,
    )
    const ranged = (u: U) => isSupport(u.kind!) && !TYPES[u.kind!].air
    const back = roster.slice(n).filter(ranged)
    let extra = wanted - selected.filter(ranged).length
    for (let i = n - 1; i >= 0 && extra > 0 && back.length; i--) {
      if (ranged(selected[i]) || TYPES[selected[i].kind!].attack === 'ram') continue
      selected[i] = back.shift()!
      extra--
    }
  }
  return selected
}

/** Both the map and quick order preview show who remains with the
 * commander. Sentries at home are not part of that column. */
export function remainingColumn(army: Unit[], team: TeamView, living: number, sent: number) {
  const home = army.reduce((n, u) => n + Number(!!u.guard && u.hp > 0), 0)
  return Math.max(0, living - home - team.squads.reduce((n, q) => n + (q?.left ?? 0), 0) - sent)
}

// Recon borrows the mobile roster preference, but never resolves the
// hidden destination or attacks it as a raid. Preview and host use the
// same quarter-unit tie breaks when picking the lead riders.
export function scoutParty<U extends Unit>(units: U[], team: TeamView, point: Vec, busy?: (u: U) => boolean) {
  return picks(units, team, { x: point.x, y: point.y, mission: 'raid', site: -1, post: -1 }, 10, busy, rosterDistance)
}

export function estimate(from: Vec, to: Vec, units: Unit[], v: BasinView, s: Side) {
  if (!units.length) return
  const p = waypoint(from, to, v.freeze, v.journey?.walking?.breaches)
  if (
    v.buildings.some((w) => {
      const e = edgeOf(w)
      return (
        e &&
        solid(w) &&
        !(e.gate && w.owner === s) &&
        (intersects(e, from, p, 10) || intersects(e, p, to, 10))
      )
    })
  )
    return
  const speed = units.reduce((n, u) => n + TYPES[u.kind!].speed * 74, 0) / units.length
  return Math.max(1, Math.ceil((Math.sqrt(dist2(from, p)) + Math.sqrt(dist2(p, to))) / speed))
}
export function center(units: readonly Vec[], fallback: Vec): Vec {
  let x = 0,
    y = 0
  for (const u of units) {
    x += u.x
    y += u.y
  }
  return units.length ? { x: x / units.length, y: y / units.length } : { x: fallback.x, y: fallback.y }
}

// The host removes a possessed body's HP from the infantry array while
// keeping its duty and identity. Count the player's live body exactly once.
export function living(u: Infantry, h: Fighter): Infantry | Fighter | undefined {
  return u.hp ? u : h.slot === u.slot && h.hp ? h : undefined
}

// Both co-rulers and independent rulers have their own three banners. The
// army index is shared, so a banner number alone never identifies a unit.
export function commandsUnit(b:Basin,u:Infantry) {
  return u.side===1 || !b.game.partner || u.captain===b.game.seatId
}

export function inSquad(b: Basin, u: Infantry, id: number) {
  return u.group === id && commandsUnit(b,u)
}

export function membersOf(b: Basin, s: Side, id: number) {
  const members: Vec[] = []
  for (const u of b.units(s)) {
    if (!inSquad(b, u, id)) continue
    const member = living(u, b.game.heroes[s])
    if (member) members.push(member)
  }
  return members
}
