import { FERRY_TIME, TYPES, isSupport, type BasinView, type Dispatch } from './content'
import { MID, dist2, foe, type Unit, type Side } from './model'
import { PIERS, contain, producer, online } from './map'
import { center, estimate, reserved } from './squads'
import type { Basin } from './basin'

export const FERRY_SITE = 3
export const seats = 20
export const boardingRange = 120
const holdLimit = 45 * 60
const isGround = (u: Unit) => u.hp > 0 && u.kind && !TYPES[u.kind].major && !TYPES[u.kind].air
const atPier = (u: Unit, pier: Side) => dist2(u, PIERS[pier]) < boardingRange ** 2
export const leaving = (q: Dispatch): Side => (q.x < MID.x ? 0 : 1)

// Only a party already assigned to the dock is reused. A distant guard
// or a player-controlled unit is never taken away from another mission.
export function crossingPlan<U extends Unit>(
  b: BasinView,
  s: Side,
  units: U[],
  pier: Side = s,
  busy: (u: U) => boolean = (u) => !!u.busy,
) {
  const team = b.teams[s],
    origin = PIERS[pier],
    landing = PIERS[foe(pier)]
  const existing = team.squads.findIndex(
    (q) => q && q.mission === 'guard' && q.site < 0 && q.post < 0 && dist2(q, origin) < 100 ** 2,
  )
  const slot = existing < 0 ? team.squads.indexOf(null) : existing
  const eligible = units.filter(
    (u, i) =>
      isGround(u) &&
      !busy(u) &&
      i !== team.assetSlot &&
      i !== team.crew &&
      i !== team.major &&
      (existing >= 0
        ? u.group === slot + 1
        : !u.group && !(team.pin && isSupport(u.kind!)) && u.x < MID.x === (pier === 0)),
  )
  const party = eligible
    .sort((a, c) => dist2(a, origin) - dist2(c, origin))
    .slice(0, existing >= 0 ? seats : Math.min(seats, Math.max(1, Math.round(0.15 * eligible.length))))
  const post = b.buildings.reduce(
    (best, p, i) =>
      p.owner === foe(s) &&
      !p.vacant &&
      online(p) &&
      producer(p.kind) &&
      p.x < MID.x === (pier === 1) &&
      (best < 0 || dist2(p, landing) < dist2(b.buildings[best], landing))
        ? i
        : best,
    -1,
  )
  const travel =
    party.length && party.every((u) => atPier(u, pier))
      ? 0
      : estimate(center(party, origin), origin, party, b, s)
  const site = b.sites[FERRY_SITE]
  const reason =
    site.owner !== s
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

export function startCrossing(b: Basin, s: Side, pier: Side) {
  const t = b.teams[s]
  const { slot, reason, party, post } = crossingPlan(b, s, b.units(s), pier, (u) => reserved(b, u))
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
  const whole = b.units(s).filter((u) => u.hp && u.group === id)
  const q: Dispatch = {
    ...PIERS[pier],
    mission: 'guard',
    site: -1,
    post: -1,
    landingTarget: post,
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

export function updateCrossing(b: Basin, s: Side) {
  const t = b.teams[s],
    id = t.sailing
  if (!id) return
  const q = t.squads[id - 1],
    ferry = b.sites[FERRY_SITE]
  if (
    !q ||
    q.mission !== 'guard' ||
    ferry.owner !== s ||
    ferry.contested ||
    b.game.tick - q.ordered > holdLimit
  ) {
    t.ferry = t.sailing = 0
    if (q) {
      q.mission = 'return'
      q.landingTarget = undefined
    }
    b.say(s, 'ferryStopped')
    return
  }
  const pier = leaving(q),
    landing = PIERS[foe(pier)]
  const party = b
    .units(s)
    .filter((u) => u.group === id && isGround(u) && atPier(u, pier) && !reserved(b, u))
    .slice(0, seats)
  if (!t.ferry) {
    if (party.length < Math.ceil(Math.min(seats, q.left) * 0.55)) return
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
  const index = q.landingTarget ?? -1,
    post = b.buildings[index]
  const attack = post && post.owner !== s && !post.vacant && online(post) && producer(post.kind)
  q.mission = attack ? 'raid' : 'guard'
  q.post = attack ? index : -1
  q.landingTarget = undefined
  q.changed = q.ordered = b.game.tick
  q.state = 'march'
  q.x = attack ? post.x : landing.x
  q.y = attack ? post.y : landing.y
  t.sailing = 0
  b.say(s, 'ferryLanded')
}
