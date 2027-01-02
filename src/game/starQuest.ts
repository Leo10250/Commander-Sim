import type { Infantry } from './army'
import type { Basin } from './basin'
import { ranged, TYPES } from './content'
import { sendFieldOrder } from './fieldCommand'
import { rankName } from './memorial'
import { dist2, type Vec } from './model'
import { ground } from './raids'
import { reserved } from './selection'

type Goal = 'mentor' | 'core'
type Party = Vec & {
  name: string
  slots: number[]
  serials: number[]
  id: number
  ordered: number
}

export type StarQuest = {
  mentor: Vec
  ruin: Vec
  guardian?: number
  group?: Party
  drop?: Vec
  carrier?: 'hero' | 'group'
  stone: Vec
  cast: number
  slam: number
}

const point = ({ x, y }: Vec): Vec => ({ x, y })
const close = (a: Vec, b: Vec) => dist2(a, b) <= 108 ** 2

export function makeStarQuest(b: Basin): StarQuest {
  const ruin = ground(b, { x: 3180, y: 2660 })
  return {
    mentor: ground(b, { x: 2870, y: 2110 }),
    ruin, stone: point(ruin), cast: 0, slam: 0,
  }
}

export function getQuestHint(q: StarQuest, goal: Goal) {
  return goal === 'mentor' ? 'find' : q.carrier ? 'return' : q.drop ? 'retrieve' : 'fight'
}

// Orders can be superseded on the map, and a fallen soldier's slot can be
// reused. Neither the new order nor the replacement belongs to this errand.
function party(b: Basin, q: StarQuest) {
  const p = q.group
  if (!p) return []
  const order = b.teams[0].squads[p.id - 1]
  const units = b.units(0)
  const ranks = order?.ordered === p.ordered ? p.slots.map(i => units[i]).filter((u, i) =>
    u.group === p.id && u.hp && !u.away && u.serial === p.serials[i]) : []
  // The leader carries the crystal. A successor must reach the place it fell.
  if (q.carrier === 'group' && ranks[0]?.serial !== p.serials[0]) {
    q.drop = point(q.stone)
    delete q.carrier
  }
  if (!ranks.length) delete q.group
  else if (ranks.length !== p.slots.length) track(b, q, p.id, ranks)
  else {
    p.x = ranks[0].x
    p.y = ranks[0].y
  }
  return ranks
}

function track(b: Basin, q: StarQuest, id: number, ranks: Infantry[]) {
  const leader = ranks[0]
  q.group = {
    ...point(leader), id, ordered: b.teams[0].squads[id - 1]!.ordered,
    name: b.frontier?.view.comrades?.[leader.slot] ?? rankName(leader.serial),
    slots: ranks.map(u => u.slot), serials: ranks.map(u => u.serial),
  }
}

function dispatch(b: Basin, q: StarQuest, ranks: Infantry[], goal?: Vec) {
  if (!goal) {
    if (q.group) sendFieldOrder(b, 0, q.group.slots, { ...point(q.group), mission: 'return', site: -1, post: -1 })
    delete q.group
    return
  }
  if (q.group && dist2(b.teams[0].squads[q.group.id - 1]!, goal) < 64 ** 2) return
  if (!ranks.length) {
    // Keep posted captains, workers and other field orders in place.
    const volunteers = b.units(0).filter(u => u.hp && !u.group && !u.captive &&
      !TYPES[u.kind].major && !reserved(b, u) && !b.journey?.banners?.captainHome(u))
    volunteers.sort((a, b) => b.slot - a.slot)
    const lead = volunteers.find(u => u.kind === 'knight') ?? volunteers[0]
    if (!lead) return
    const rest = volunteers.filter(u => u !== lead)
    const bow = rest.find(u => ranged(u.kind))
    ranks = [lead, ...(bow ? [bow] : []), ...rest.filter(u => u !== bow)].slice(0, 3)
  }
  const id = sendFieldOrder(b, 0, ranks.map(u => u.slot), {
    ...point(goal), mission: 'guard', site: -1, post: -1,
  })
  if (typeof id === 'number' && id) track(b, q, id, ranks.filter(u => u.group === id))
}

// The hermit's clearing borders an active wolf den. His magic protects
// visitors fighting on the trail without clearing the den in their absence.
function protectTrail(b: Basin, q: StarQuest, ranks: Infantry[]) {
  const h = b.game.heroes[0]
  if (b.game.tick < q.cast) return
  const wolf = b.creatures.find(m => m.hp && m.kind === 'wolf' && dist2(m, q.mentor) < 420 ** 2 &&
    (h.hp && dist2(m, h) < 250 ** 2 || ranks.some(u => dist2(m, u) < 250 ** 2)))
  if (wolf && b.fight.warn('spell', 0, q.mentor, wolf, 150, .56, 130)) q.cast = b.game.tick + 60
}

function guardRuin(b: Basin, q: StarQuest) {
  q.guardian ??= b.wild.roamer('colossus', q.ruin, 1650).id
  const giant = b.creatures.find(m => m.id === q.guardian)
  if (!giant?.hp) {
    q.drop = point(q.stone)
    return
  }
  q.stone = point(giant)
  const h = b.game.heroes[0]
  if (b.game.tick < q.slam) return
  const target = h.hp && dist2(h, giant) < 308 ** 2 ? h :
    b.units(0).find(u => u.hp && !u.away && dist2(u, giant) < 275 ** 2)
  if (target && b.fight.warn('slam', -1, giant, target, 92, 1.35, 14, giant))
    q.slam = b.game.tick + (giant.hp < giant.max / 2 ? 136 : 212)
}

/** Called once per world tick, with the current chapter and the king's standing order. */
export function questStep(b: Basin, q: StarQuest, goal: Goal, delegate: boolean): 'hero' | 'group' | undefined {
  const h = b.game.heroes[0], home = b.frontier!.towns[b.journey!.seat]
  const ranks = party(b, q)
  protectTrail(b, q, ranks)
  if (goal === 'mentor') {
    const taught = h.hp && close(h, q.mentor) ? 'hero' : ranks.some(u => close(u, q.mentor)) ? 'group' : undefined
    if (taught) b.game.emit('return', 0, q.mentor)
    dispatch(b, q, ranks, delegate ? q.mentor : undefined)
    return taught
  }

  if (!q.carrier && !q.drop) guardRuin(b, q)
  if (q.carrier === 'hero' && !h.hp) {
    q.drop = point(q.stone)
    delete q.carrier
  }
  if (q.drop) {
    if (h.hp && close(h, q.drop)) q.carrier = 'hero'
    else if (q.group && close(q.group, q.drop)) q.carrier = 'group'
    if (q.carrier) {
      b.game.emit('return', 0, q.drop)
      delete q.drop
    }
  }
  if (q.carrier) {
    // Take over a convoy on the road, or hand it off to the field party.
    if (q.group && h.hp && close(h, q.group)) q.carrier = delegate ? 'group' : 'hero'
    q.stone = point(q.carrier === 'hero' ? h : q.group!)
    if (dist2(q.stone, home) <= 220 ** 2) {
      const deliveredBy = q.carrier
      dispatch(b, q, ranks)
      b.game.emit('return', 0, home)
      delete q.carrier
      return deliveredBy
    }
  }
  const target = q.carrier === 'group' ? home : delegate ? q.drop ?? q.stone : undefined
  dispatch(b, q, ranks, target)
}
