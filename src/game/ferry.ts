import type { Infantry } from './army'
import { FERRY_TIME, TYPES, isSupport, type BasinView, type Dispatch } from './content'
import { MID, dist2, foe, homeBank, type Unit, type Side, type Vec } from './model'
import { PIERS, contain, producer, online, landingTarget } from './map'
import { center, estimate, friendlySite, inSquad, membersOf, reserved, rosterDistance } from './selection'
import type { Basin } from './basin'
import { targetSight } from './vision'

export const FERRY_SITE = 3
export const seats = 20
export const boardingRange = 120
export const holdLimit = 45 * 60
export const boardingQuorum = (n: number) => Math.ceil(Math.min(seats, n) * 0.55)
const isGround = (u: Unit) => u.hp > 0 && u.kind && !TYPES[u.kind].major && !TYPES[u.kind].air
const atPier = (u: Unit, pier: Side) => dist2(u, PIERS[pier]) < boardingRange ** 2
export const leaving = (q: Dispatch): Side => (q.x < MID.x ? 0 : 1)

export { landingTarget }

// Only a party already assigned to the dock is reused. A distant guard
// or a player-controlled unit is never taken away from another mission.
export function crossingPlan<U extends Unit>(
  b: BasinView,
  s: Side,
  units: U[],
  pier: Side = homeBank(s),
  busy: (u: U) => boolean = (u) => !!u.busy,
  timing = true,
  distance: (u: U, to: Vec) => number = rosterDistance,
) {
  const team = b.teams[s],
    origin = PIERS[pier],
    landing = PIERS[foe(pier)]
  // The host checks the issuing captain. Both clients receive their own
  // company as roster indices, so previews can keep the original slot IDs.
  const game = 'game' in b ? (b as Basin).game : undefined
  const company = b.journey?.company && new Set(b.journey.company)
  const owned = (i: number) => s || (game?.partner
    ? game.army.troops[0][i].captain === game.seatId
    : !company || company.has(i))
  // The active captain's banner can board even when the other captain is
  // sailing under the same number. Filter the roster by seat below.
  const existing = team.squads.findIndex(
    q => q && q.mission === 'guard' && q.site < 0 && q.post < 0 && dist2(q, origin) < 100 ** 2,
  )
  const slot = existing < 0 ? team.squads.indexOf(null) : existing
  const eligible = units.filter(
    (u, i) =>
      isGround(u) &&
      owned(i) &&
      !busy(u) &&
      i !== team.assetSlot &&
      i !== team.crew &&
      i !== team.major &&
      (existing >= 0
        ? u.group === slot + 1
        : !u.group && !(team.pin && isSupport(u.kind!)) && u.x < MID.x === (pier === 0)),
  )
  const party = eligible
    .sort((a, c) => distance(a, origin) - distance(c, origin))
    .slice(0, existing >= 0 ? seats : Math.min(seats, Math.max(1, Math.round(0.15 * eligible.length))))
  const post = landingTarget(b, s, pier)
  // Only the compact B panel needs this quick estimate. M caches its own
  // comparison, and committing a crossing never needs to time the walk.
  const travel = !timing ? undefined
    : party.length && party.filter((u) => atPier(u, pier)).length >= boardingQuorum(party.length)
      ? 0
      : estimate(center(party, origin), origin, party, b, s)
  const site = b.sites[FERRY_SITE]
  const reason =
    !friendlySite(b,s,FERRY_SITE,true)
      ? 'claim'
      : site.contested
        ? 'contested'
        : team.sailing
          ? 'busy'
          : slot < 0
            ? 'slots'
            : !party.length
              ? 'empty'
              : null
  return { pier, slot, party, post, landing, travel, reason }
}

export function startCrossing(
  b: Basin, s: Side, pier: Side, distance?: (u: Infantry, to: Vec) => number,
) {
  const t = b.teams[s]
  const { slot, reason, party, post } = crossingPlan(b, s, b.units(s), pier, (u) => reserved(b, u), false, distance)
  if (reason) {
    b.say(
      s,
      reason === 'busy' ? 'occupied' : reason === 'empty' || reason === 'slots' ? 'noSquad' : 'changedSite',
    )
    return
  }
  const id = slot + 1
  for (const u of party) {
    u.group = id
    u.rotation = undefined
  }
  const whole = membersOf(b, s, id)
  const q: Dispatch = {
    ...PIERS[pier],
    mission: 'guard',
    site: -1,
    post: -1,
    landingTarget: post,
    landingSerial: b.buildings[post]?.serial,
    state: 'march',
    center: center(whole, PIERS[pier]),
    ordered: b.game.tick,
    changed: b.game.tick,
    start: whole.length,
    left: whole.length,
  }
  t.squads[slot] = q
  t.sailing = id
  t.ferry = 0
  t.squadNews = { id, event: 'ordered', at: b.game.tick }
  b.say(s, 'ferryGo')
}

// A replacement reuses an array index. Pin the exact construction selected
// at departure so an order never silently changes to a different building.
export function landingPost(b: BasinView, s: Side, q: Dispatch) {
  const p = b.buildings[q.landingTarget ?? -1]
  if (!p || p.serial !== q.landingSerial || p.owner === s || p.vacant || !producer(p.kind) || !online(p)) return
  // Losing the lookout has the same result regardless of what happens in fog.
  // No silent retargeting or remote reports of a demolition or replacement.
  if (targetSight(b, s)?.(p) === false) return
  return p
}
function clearTarget(q: Dispatch) {
  q.landingTarget = undefined
  q.landingSerial = undefined
}

export function updateCrossing(b: Basin, s: Side) {
  const t = b.teams[s],
    id = t.sailing
  if (!id) return
  const q = t.squads[id - 1],
    ferry = b.sites[FERRY_SITE]
  if (
    !q ||
    q.mission !== 'guard' ||
    !friendlySite(b,s,FERRY_SITE,true) ||
    ferry.contested ||
    b.game.tick - q.ordered > holdLimit
  ) {
    t.ferry = t.sailing = 0
    if (q) {
      q.mission = 'return'
      clearTarget(q)
    }
    b.say(s, 'ferryStopped')
    return
  }
  const post = landingPost(b, s, q)
  if (!post && q.landingTarget !== -1) clearTarget(q)
  const pier = leaving(q),
    landing = PIERS[foe(pier)]
  // Count the whole squad for the HUD, but only boat-eligible ground
  // troops for boarding. A pilot or possessed soldier cannot sail.
  const eligible = b.units(s).filter((u) => inSquad(b, u, id) && isGround(u) && !reserved(b, u))
  const party = eligible.filter((u) => atPier(u, pier)).slice(0, seats)
  if (!t.ferry) {
    if (!party.length || party.length < boardingQuorum(eligible.length)) return
    t.ferry = FERRY_TIME
    b.say(s, 'sailingNow')
  }
  t.ferry = Math.max(0, t.ferry - 1 / 30)
  if (t.ferry > 1e-6) return
  t.ferry = 0
  if (!party.length) return
  // Loading takes place in full view. Only living, eligible boarders can
  // cross. Stragglers follow over land, and the commander never warps.
  for (const [i, u] of party.entries()) {
    u.x = landing.x + ((i % 5) - 2) * 19
    u.y = landing.y + (Math.floor(i / 5) - 1.5) * 20
    contain(u, b, s)
    u.rotation = undefined
  }
  q.mission = post ? 'raid' : 'guard'
  q.post = post ? q.landingTarget! : -1
  q.postSerial = post?.serial
  clearTarget(q)
  q.changed = q.ordered = b.game.tick
  q.state = 'march'
  q.x = post?.x ?? landing.x
  q.y = post?.y ?? landing.y
  t.sailing = 0
  b.say(s, 'ferryLanded')
}
