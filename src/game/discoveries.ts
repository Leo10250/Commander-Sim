import {
  DISCOVERIES,
  type Find,
  type Unearthed,
  type FindOrder,
  type Prize,
  type Kind,
  type TeamView,
  type BasinView,
  type Loot,
  type Opportunity,
  type Creature,
} from './content'
import { foe, type Side, type Vec } from './model'

// A discovery is an alternate use of a particular encounter, never another
// loot drop. The worker holds the only copy while processing that item.
export const FIND_WINDOW = 50
export const RITE_WINDOW = 10
export const tokens: Record<Unearthed, Prize> = {
  taming: 'egg',
  arsenal: 'emitter',
  warband: 'survivors',
  lostArts: 'device',
  earthbreak: 'device',
}
export const recruits: Partial<Record<Unearthed, Kind>> = {
  taming: 'fireDrake',
  warband: 'furyAxe',
  lostArts: 'repairDrone',
}
export function salvageRole(l: Loot, study: boolean = !!l.offer?.studying): Kind | undefined {
  if (study && l.offer) return recruits[l.offer.kind]
  if (l.kind === 'survivors') return 'orc'
  if (l.kind === 'salvage') return 'tank'
  if (l.kind === 'egg') return 'dragon'
}
export function recoveryCrew(t:TeamView,l:Loot,study=false){
  const flags=t.maintenance.recovery?.[l.id]
  if(flags!==undefined)return !!(flags&(study?2:1))
  return t.available&&(!t.onlyHelper||t.onlyHelper!==salvageRole(l,study))
}
export const champions: Partial<Record<Creature, Unearthed>> = {
  drake: 'taming',
  saucer: 'arsenal',
  chief: 'warband',
  overlord: 'earthbreak',
}
export const techniques = {
  arsenal: { length: 365, radius: 22, wind: 0.86, power: 72 },
  earthbreak: { radius: 137, wind: 1.06, power: 54 },
  bloodRite: { radius: 125, wind: 1, power: 42 },
} as const
export const findBit = (k: Find) => 1 << DISCOVERIES.indexOf(k)
export const spent = (team: TeamView, k: Find) => !!(team.research.used & findBit(k))
export const entitled = (offer: Opportunity, s: Side) => !!(offer.eligible & (1 << s))
export function markFound(team: TeamView, k: Find, tick: number) {
  const r = team.research
  r.used |= findBit(k)
  r.last = k
  r.when = tick
  if (k !== 'bloodRite') r.loaded = k
}
export function aggressor(from: Vec, s: Side): Side | undefined {
  const other = foe(s)
  return ('side' in from && from.side === other) || ('owner' in from && from.owner === other)
    ? other
    : undefined
}
export function found(kind: Unearthed, eligible: number, tick: number): Opportunity | undefined {
  if (eligible) return { kind, eligible, until: tick + 60 * FIND_WINDOW }
}
export function discoverable(v: BasinView, s: Side, tick: number, l: Loot) {
  const a = l.offer
  return (
    !!a &&
    l.owner === -1 &&
    l.expires > 0 &&
    a.until > tick &&
    tokens[a.kind] === l.kind &&
    entitled(a, s) &&
    !spent(v.teams[s], a.kind)
  )
}
export function riteOpen(t: TeamView, tick: number) {
  return t.ward > 0 && t.research.blood > 0 && t.research.until > tick && !spent(t, 'bloodRite')
}
export type Offer = FindOrder & { until: number; item?: Loot }
export function offers(v: BasinView, s: Side, tick: number) {
  const list: Offer[] = [],
    t = v.teams[s]
  if (riteOpen(t, tick)) list.push({ kind: 'bloodRite', id: -t.research.blood, until: t.research.until })
  for (const l of v.loot)
    if (discoverable(v, s, tick, l))
      list.push({ kind: l.offer!.kind, id: l.id, until: l.offer!.until, item: l })
  return list
}
export const reservedMajor = (l: Loot) => !l.offer?.studying && (l.kind === 'egg' || l.kind === 'salvage')
