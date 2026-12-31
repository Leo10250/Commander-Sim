import type { Basin } from './basin'
import type { Infantry } from './army'
import { RAID_RETURN, TYPES, type Assignment, type Dispatch, type SquadNews } from './content'
import { followContact, pursuit, stormBanner } from './fieldCommand'
import { startCrossing } from './ferry'
import { captureNeeded, snap, isWater, BANK } from './map'
import { retreatAt, verifyMission } from './mission'
import { MID, CAMPS, dist2, foe, type Fighter, type Side } from './model'
import { intercepted } from './perimeter'
import { contact } from './rampart'
import { center, destination, living, membersOf, picks, reserved, reviewGoal, sameGoal, scoutParty } from './selection'

export { center, destination, estimate, membersOf, picks, reserved, reviewGoal } from './selection'

function report(b: Basin, s: Side, id: number, event: SquadNews['event']) {
  const team = b.teams[s],
    tick = b.game.tick
  const last = team.squadNews
  // A group already beside the commander may rejoin on the next step.
  // Keep the reason for its automatic return long enough to read.
  if (event === 'returned' && last?.id === id) {
    const age = tick - last.at
    if ((last.event === 'raided' || last.event === 'sacked') && age <= 290) return
    if (['cleared', 'overrun', 'displaced'].includes(last.event) && age <= 195) return
  }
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
  const checked = order.plan && verifyMission(b, s, order)
  if (order.plan && !checked) {
    b.say(s, 'changedMission')
    return
  }
  const goal = order.scout ? {
    x: isWater(order, b.freeze) ? MID.x + (order.x < MID.x ? -1 : 1) * (BANK + 56) : order.x,
    y: order.y, site: -1, post: -1, mission: 'guard' as const,
  } : checked?.goal ?? (
    op === 'recall'
      ? { x: h.x, y: h.y, site: -1, post: -1, mission: 'return' as const }
      : destination(b, s, h, b.units(foe(s)), order, !!q && op === 'send'))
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
  if (checked?.pier !== undefined) {
    startCrossing(b, s, checked.pier, checked.distance)
    return
  }
  const additions = order.scout ? scoutParty(units, t, order, u => reserved(b, u)) : checked?.additions ?? (
    !q || op === 'reinforce'
      ? picks(units, t, op === 'reinforce' ? q! : goal, order.share ?? 15, (u) => reserved(b, u))
      : [])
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
    // Turning a patrol into a garrison costs its recon speed and sight.
    // A large reinforcement cannot inherit the sprint by joining a scout.
    delete q.scout
    q.left = q.start = members.length
    q.center = center(members, h)
  } else {
    t.squads[id - 1] = {
      ...goal,
      ...(order.scout && {scout:true}),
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

// A wounded party can still be wiped out during the retreat. Report a
// successful return only after a survivor reaches the commander.
export const rejoined = new WeakSet<Dispatch>()

export function updateSquads(b: Basin, s: Side) {
  const t = b.teams[s],
    h = b.game.heroes[s],
    tick = b.game.tick
  for (let i = 0; i < 3; i++) {
    const q = t.squads[i]
    if (!q) continue
    const id = i + 1
    const defeated=q.banner&&followContact(b,s,q)
    let bearer: Infantry | undefined
    let n = 0,
      x = 0,
      y = 0,
      near = 0,
      ground = 0,
      repelled = false,
      fighting = false
    for (const u of b.units(s)) {
      if (u.group !== id) continue
      const body = living(u, h)
      if (!body) {
        u.group = 0
        continue
      }
      if (q.mission === 'return' && dist2(body, h) < 95 ** 2) {
        if (q.scout) rejoined.add(q)
        u.group = 0
        continue
      }
      if (q.scout && q.mission !== 'return' && !repelled)
        repelled = body.hurt > 0 || intercepted(b, s, body)
      if (!TYPES[u.kind].air) ground++
      if (dist2(body, q) < 112 ** 2) {
        near++
        if (q.banner && !bearer && u.hp && !b.navigation.cuts(u, q, s)) bearer = u
      }
      if (body.hurt > 0 || u.swing > 0) fighting = true
      x += body.x
      y += body.y
      n++
    }
    if (!n) {
      const returned = q.mission === 'return' && (!q.scout || rejoined.has(q))
      report(b, s, id, returned ? 'returned' : 'lostSquad')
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
    if (q.mission === 'raid' && q.left <= retreatAt(q) && tick - q.ordered > RAID_RETURN.after) {
      q.mission = 'return'
      q.post = -1
      q.postSerial = undefined
      report(b, s, id, 'overrun')
    }
    if (q.scout && q.mission !== 'return') {
      if (repelled || n < q.start) {
        q.mission = 'return'
        report(b, s, id, 'overrun')
      } else if (tick - q.ordered > 65 * 60 ||
        (q.state === 'garrison' && tick - q.changed > 4 * 60) || (fighting && near)) q.mission = 'return'
    }
    if (q.mission === 'return') {
      q.x = h.x
      q.y = h.y
      phase(q, 'returning', tick)
      continue
    }
    if (q.banner && q.captain===undefined) {
      stormBanner(b, s, q, bearer)
      if (q.banner.strike?.at === tick) fighting = true
    }
    if (fighting && q.state !== 'combat') report(b, s, id, 'engaged')
    if (fighting) q.changed = tick
    const active = fighting || (q.state === 'combat' && tick - q.changed < 96)
    const army=!s&&q.banner?b.journey?.banners:undefined
    if ((army?.mode&&defeated)||(
      q.mission === 'attack' &&
      q.site < 0 &&
      q.post < 0 &&
      (!army?.mode||!pursuit.has(q)) &&
      dist2(q, CAMPS[foe(s)]) > (army?.mode?1:140 ** 2) &&
      near >= n / 2 &&
      !active &&
      !b.game.army.closest(foe(s), q, 143) &&
      (army?.mode&&!b.game.heroes[foe(s)].hp||dist2(b.game.heroes[foe(s)], q) > 143 ** 2)
    )) {
      report(b, s, id, 'secured')
      if(army?.mode){
        army.resumeOrder(q)
        continue
      }
      q.mission = 'guard'
    }
    const regrouping =
      (q.mission === 'capture' || q.mission === 'siege' || q.mission === 'attack') &&
      b.units(s).some((u) => u.hp && u.group === id && b.cohesion.shock(u))
    const short = site && site.owner !== s && near && ground < (q.banner ? 1 : captureNeeded(t.ground))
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
