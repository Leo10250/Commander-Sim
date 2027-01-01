import { TYPES, type Kind } from './content'
import { fieldRoster } from './fieldCommand'
import { mobileDead } from './afterlife'
import type { Frame, Side } from './model'
import type { RivalView } from './rivalEconomy'

export const FIELD_ROLES = ['infantry', 'cavalry', 'ranged', 'siege', 'support'] as const
export type FieldRole = typeof FIELD_ROLES[number]

// Group by what the player can ask a formation to do. Combat jobs put
// archers in "support" and some mounted knights in the front line.
export function fieldRole(k: Kind): FieldRole {
  const { attack, job, air } = TYPES[k]
  if (attack === 'heal' || k === 'builder' || k === 'aegisDrone' || k === 'warder') return 'support'
  // Flying bombers bypass walls. Keep them out of the gate-breaking group.
  if (attack === 'shell') return air ? 'ranged' : 'siege'
  if (attack === 'ram' || k === 'tank') return 'siege'
  if (k === 'drakeKnight' || k === 'graveKnight') return 'cavalry'
  if (job === 'raid' && k !== 'hunter' && k !== 'veilKnife') return 'cavalry'
  return job === 'support' ? 'ranged' : 'infantry'
}

// The field selection and the order handler must agree even when a
// captain has just left or the player is still reading the briefing.
export function independentCompanies(rival?:RivalView,seat?:Side){
  const guard=rival?.siege?.occupation
  return [rival?.raid??rival?.stagedRaid,rival?.siege?.active??rival?.siege?.staged,
    rival?.offensive?.detachment,rival?.tide?.detachment,
    guard?.outcome||guard?.recalled?undefined:guard,guard?.relief,
    ...rival?.initiative?.active.filter(r=>!r.side&&(seat===undefined||r.commander===undefined||r.commander===seat))??[]]
}

// A banner marching to the commander or a rally flag is already in the
// field. A homeward column belongs to its town even before it gets there.
export function fieldForce(f: Frame, includeRaid=false): number[] {
  if (!f.basin) return []
  const journey = f.basin.journey, banners = journey?.banners
  const seat=journey?.realms?.captain??(f.visiting?1:0)
  const excluded = new Set(banners?.homeSlots ?? banners?.detached)
  // Follow, Hold and Charge apply to the main front. Direct selection
  // of the captain's own squad can still replace the standing order.
  if(!includeRaid)for(const order of independentCompanies(journey?.conquest?.rival,seat))
    if(order&&f.basin.teams[0].squads[order.group-1]?.ordered===order.ordered)
      for(const {slot,serial} of order.ranks)
        if(f.armies[0][slot]?.group===order.group&&(!f.friendlyLives||f.friendlyLives[slot]===serial))excluded.add(slot)
  // The wire's busy bit also covers a stun or a strike in progress. A
  // soldier can finish either while accepting the next order.
  const unavailable = journey?.unavailable
  if (unavailable) for (const i of unavailable) excluded.add(i)
  return fieldRoster(f, 0).filter(i => {
    const u = f.armies[0][i]
    return !excluded.has(i) && !u.guard && !u.recovering && (unavailable !== undefined || !u.busy)
  })
}

// Summons have stable mob IDs, never infantry slots. The two players see
// the same allies, but only a summoner's own field troops can be selected.
export function fieldDead(f:Frame){
  const j=f.basin?.journey,dead=j?.afterlife
  if(!dead||j?.banners?.summons?.home)return []
  const seat=j?.realms?.captain??(f.visiting?1:0)
  return dead.allies.filter(m=>mobileDead(m,dead.bells,seat))
}
