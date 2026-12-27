import type { Basin } from './basin'
import type { Infantry } from './army'
import {
  TYPES,
  isSupport,
  type Assignment,
  type BasinView,
  type Destination,
  type GoalReview,
  type Dispatch,
  type Kind,
  type Mission,
  type Share,
  type TeamView,
  type SquadNews,
} from './content'
import { CAMPS, FIELD, MID, clamp, dist2, foe, type Fighter, type Side, type Unit, type Vec } from './model'
import { captureNeeded, fortification, producer, snap, waypoint, isWater, BANK } from './map'
import { contact, edgeOf, intersects, solid } from './rampart'

// A point can resolve to an entirely different order after a flag changes
// hands. Preserve the player's reviewed objective, never the chosen units.
export function reviewGoal(v: BasinView, goal: Destination): GoalReview {
  const { mission, site, post } = goal
  const target = v.buildings[post]
  return {
    mission, site, post,
    raised: v.sites[site >= 0 ? site : target?.site ?? -1]?.raisedAt ?? 0,
    serial: target?.serial ?? 0,
  }
}

function sameGoal(expected: GoalReview, actual: GoalReview) {
  return expected.site === actual.site && expected.post === actual.post &&
    expected.serial === actual.serial && expected.mission === actual.mission && expected.raised === actual.raised
}
export function destination(
  v: BasinView,
  s: Side,
  h: Fighter,
  enemies: Unit[],
  pointer: Vec,
  canReturn = false,
): Destination {
  pointer = { x: clamp(pointer.x, 34, FIELD.width - 34), y: clamp(pointer.y, 34, FIELD.height - 34) }
  let best = Infinity
  let target: Destination | undefined
  const consider = (p: Vec, mission: Mission, radius: number, site = -1, post = -1) => {
    const d = dist2(p, pointer)
    if (d >= best || d > radius ** 2) return
    best = d
    target = { mission, site, post, x: p.x, y: p.y }
  }
  for (const [i, p] of v.sites.entries())
    consider(p, p.owner === s ? 'guard' : p.owner < 0 ? 'capture' : 'attack', 97, i)
  for (const [i, p] of v.buildings.entries()) {
    if (!p.hp || p.vacant) continue
    const defend = p.owner === s
    consider(
      contact(p, pointer),
      defend ? 'guard' : fortification(p.kind) ? 'siege' : producer(p.kind) ? 'raid' : 'attack',
      55,
      -1,
      i,
    )
  }
  consider(CAMPS[foe(s)], 'attack', 133)
  consider(CAMPS[s], 'guard', 103)
  if (canReturn && h.hp && dist2(h, pointer) < 33 ** 2 && best > 14 ** 2) consider(h, 'return', 33)
  if (target) return target
  let nearest: Unit | undefined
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
  const t = b.teams[u.side]
  return !!(
    u.duty ||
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

export function picks<U extends Unit>(
  units: U[],
  team: TeamView,
  goal: Destination,
  share: Share,
  busy: (u: U) => boolean = (u) => !!u.busy,
) {
  const roster = units.filter(
    (u, i) =>
      u.hp &&
      u.kind &&
      !u.group &&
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
  const order = (a: U, b: U) => score(a) - score(b) || dist2(a, goal) - dist2(b, goal)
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

export function estimate(from: Vec, to: Vec, units: Unit[], v: BasinView, s: Side) {
  if (!units.length) return
  const p = waypoint(from, to, v.freeze)
  if (
    v.buildings.some((w) => {
      const e = edgeOf(w)
      return (
        e && solid(w) && !(e.gate && w.owner === s) && (intersects(e, from, p, 10) || intersects(e, p, to, 10))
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
function living(u: Infantry, h: Fighter): Infantry | Fighter | undefined {
  return u.hp ? u : h.slot === u.slot && h.hp ? h : undefined
}
export function membersOf(b: Basin, s: Side, id: number) {
  const members: Vec[] = []
  for (const u of b.units(s)) {
    if (u.group !== id) continue
    const member = living(u, b.game.heroes[s])
    if (member) members.push(member)
  }
  return members
}

function report(b: Basin, s: Side, id: number, event: SquadNews['event']) {
  const team = b.teams[s],
    tick = b.game.tick
  const last=team.squadNews
  if(event==='returned' && last?.id===id && (last.event==='raided'||last.event==='sacked') && tick-last.at<=290)return
  if (event === 'engaged' && team.squadNews && tick - team.squadNews.at < 300) return
  team.squadNews = { id, event, at: tick }
}

export function disband(b: Basin, s: Side, id: number) {
  const team = b.teams[s]
  if (team.sailing === id) team.ferry = team.sailing = 0
  team.squads[id - 1] = null
  for (const u of b.units(s)) if (u.group === id) u.group = 0
}

export function sendSquad(b: Basin, h: Fighter, cmd: Assignment | true, angle: number) {
  const s = h.side,
    t = b.teams[s],
    units = b.units(s)
  const order: Assignment = cmd === true ? snap(h, angle, b.sites, true) : cmd
  const id = order.slot ?? 1
  if (id < 1 || id > 3) return
  const q = t.squads[id - 1],
    op = order.op ?? 'send'
  if (order.stamp !== undefined && q?.ordered !== order.stamp) {
    b.say(s, 'noSquad')
    return
  }
  const goal =
    op === 'recall'
      ? { x: h.x, y: h.y, site: -1, post: -1, mission: 'return' as const }
      : destination(b, s, h, b.units(foe(s)), order, !!q && op === 'send')
  if ((q && op === 'create') || (!q && ((op !== 'send' && op !== 'create') || goal.mission === 'return'))) {
    b.say(s, 'noSquad')
    return
  }
  if (op === 'reinforce' && q?.mission === 'return') {
    b.say(s, 'noSquad')
    return
  }
  if (order.review && op !== 'recall') {
    const target = op === 'reinforce' ? q! : goal
    const post = b.buildings[target.post]
    if (!sameGoal(order.review, reviewGoal(b, target)) ||
        (op === 'reinforce' && q && q.post >= 0 &&
          (!post?.hp || post.vacant || post.serial !== q.postSerial))) {
      b.say(s, 'changedSite')
      return
    }
  }
  const additions =
    !q || op === 'reinforce'
      ? picks(units, t, op === 'reinforce' ? q! : goal, order.share ?? 15, (u) => reserved(b, u))
      : []
  if (!additions.length && (!q || op === 'reinforce')) {
    b.say(s, 'noSquad')
    return
  }
  if (op !== 'reinforce' && t.sailing === id) t.sailing = t.ferry = 0
  for (const u of additions) {
    u.group = id
    u.rotation = undefined
  }
  const members = membersOf(b, s, id)
  if (op === 'reinforce' && q) {
    q.left = q.start = members.length
    q.center = center(members, h)
  } else {
    t.squads[id - 1] = {
      ...goal,
      postSerial: b.buildings[goal.post]?.serial,
      left: members.length,
      start: members.length,
      ordered: b.game.tick,
      center: center(members, h),
      changed: b.game.tick,
      state: goal.mission === 'return' ? 'returning' : 'march',
    }
  }
  report(b, s, id, 'ordered')
}

function phase(q: Dispatch, state: Dispatch['state'], tick: number) {
  if (q.state !== state) {
    q.changed = tick
    q.state = state
  }
}

export function updateSquads(b: Basin, s: Side) {
  const t = b.teams[s],
    h = b.game.heroes[s],
    tick = b.game.tick
  for (let i = 0; i < 3; i++) {
    const q = t.squads[i]
    if (!q) continue
    const id = i + 1
    let n = 0,
      x = 0,
      y = 0,
      near = 0,
      ground = 0,
      fighting = false
    for (const u of b.units(s)) {
      if (u.group !== id) continue
      const body = living(u, h)
      if (!body) {
        u.group = 0
        continue
      }
      if (q.mission === 'return' && dist2(body, h) < 95 ** 2) {
        u.group = 0
        continue
      }
      if (!TYPES[u.kind].air) ground++
      if (dist2(body, q) < 112 ** 2) near++
      if (body.hurt > 0 || u.swing > 0) fighting = true
      x += body.x
      y += body.y
      n++
    }
    if (!n) {
      report(b, s, id, q.mission === 'return' ? 'returned' : 'lostSquad')
      disband(b, s, id)
      continue
    }
    q.left = n
    q.center.x = x / n
    q.center.y = y / n
    const site = b.sites[q.site],
      p = b.buildings[q.post]
    if (
      q.post >= 0 &&
      (!p?.hp ||
        p.vacant ||
        (q.postSerial !== undefined && q.postSerial !== p.serial) ||
        dist2(q, contact(p, q)) > 4 ** 2 ||
        (p.owner === s && q.mission !== 'guard') ||
        (p.owner !== s && q.mission === 'guard'))
    ) {
      const raid = q.mission === 'raid'
      const done = !p?.hp && (raid || q.mission === 'siege')
      q.post = -1
      q.postSerial = undefined
      q.mission = raid ? 'return' : 'guard'
      if (t.squadNews?.id !== id || !['raided','sacked'].includes(t.squadNews.event) || tick - t.squadNews.at > 60)
        report(b, s, id, done ? 'cleared' : 'displaced')
    }
    if (site && site.owner === s && q.mission !== 'guard') {
      q.mission = 'guard'
      report(b, s, id, 'secured')
    } else if (site && site.owner !== s && q.mission === 'guard') {
      q.mission = site.owner === -1 ? 'capture' : 'attack'
      report(b, s, id, 'displaced')
    }
    if (q.mission === 'raid' && q.left <= q.start * 0.28 && tick - q.ordered > 180) {
      q.mission = 'return'
      q.post = -1
      q.postSerial = undefined
      report(b, s, id, 'overrun')
    }
    if (q.mission === 'return') {
      q.x = h.x
      q.y = h.y
      phase(q, 'returning', tick)
      continue
    }
    if (fighting && q.state !== 'combat') report(b, s, id, 'engaged')
    if (fighting) q.changed = tick
    const active = fighting || (q.state === 'combat' && tick - q.changed < 96)
    if (
      q.mission === 'attack' &&
      q.site < 0 &&
      q.post < 0 &&
      dist2(q, CAMPS[foe(s)]) > 140 ** 2 &&
      near >= n / 2 &&
      !active &&
      !b.game.army.closest(foe(s), q, 143) &&
      dist2(b.game.heroes[foe(s)], q) > 143 ** 2
    ) {
      q.mission = 'guard'
      report(b, s, id, 'secured')
    }
    const regrouping =
      (q.mission === 'capture' || q.mission === 'siege' || q.mission === 'attack') &&
      b.units(s).some((u) => u.hp && u.group === id && b.cohesion.shock(u))
    const short = site && site.owner !== s && near && ground < captureNeeded(t.ground)
    phase(
      q,
      site?.raising === s && near
        ? 'capturing'
        : regrouping
          ? 'regroup'
          : active
            ? 'combat'
            : short
              ? 'short'
              : near >= n * 0.45 && q.mission === 'guard'
                ? 'garrison'
                : 'march',
      tick,
    )
  }
}
