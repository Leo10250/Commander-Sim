import { KINDS } from './content'
import type { RoadRecord } from './roadRecord'
import { armors, familiars, weapons } from './treasures'

// Saves and peer frames can contain arbitrary strings. Never serialize the
// original record, rendered copy, or an unrecognized identifier.
export const events = new Set<RoadRecord['kind']>([
  'victory','request','family','rescueTalent','caravanTrade','supplyCrew','forage','market','farm','upgrade',
  'defenseReward','mountainRoad','convoy','robbery','reprisal','passSighted','pass','townGrowth','memory',
  'settlement','steward','citadel','moon','territory','front','siege','guards','duel','ally','missed',
  'crown','firstRite','changed','specialist','horn','promotion','milestone','contract','ambush','escort',
  'failed','pledge','volunteer','levy','muster','reinforce','build','works','shipment','defense','hire',
  'lesson','piercing','gear','deed','councilChanged','envoy','founded','pursuit','recovery',
  'diplomacy','roadStorm','tide','offensive','memorial','occupation','company','enemyCompany','initiative',
  'captainSiege','marshalMarch','marshalBreak','marshalResult','captainRaid','ironConvoy','rivalDraft',
  'rivalSupply','vigil','immortal','sighting',
])
export const phases = new Set([
  'accepted','ready','paid','abandoned','visit','gift','dating','proposal','declined','married','expecting',
  'born','adult','govern','recall','retinue','relief','freed','settled','sent','loaded','failed','full','delivered',
  'opened','arrived','market','houses','blocked','resumed','ride','guard','raid','saved','lost','released','unpaid',
  'attack','loot','reported','escaped','secret','aborted','claim','war','peace','poor','won','retreat','forge',
  'apprentice','successor','independent','homes','orchard','sanctuary','return','started','served','lesson',
  'inherited','legacy','home','appointed','recalled','built','held','trained','boarded','left','patrol','crew',
  'fallen','warning','silent','withdrawn','incoming','sighted','breached','sealed','army','march','joined','clear',
  'supplied','paused','returned','reclaimed','safe','intercepted','waiting','marked','slain','expired',
  'declare','pay','refuse','truce','repeat','captured','changed','discovered','bridge','reserved','budget',
  'coins','unknown','embargo','rally','battle','retaken','broken','withdraw','post','follow','draft','scouted',
  'regroup','launch','redirect','spotted','repelled','flag','end','victory','partial','defeat','cancelled',
  'raised','remembered','secured','withdrew','cut','repaired','formed','contact','danger','overridden',
  'wounded','missing','succession','recognized','breach','capture','returning','taken','closed','succeeded','missed',
  'avoided','claimed','defend','cleared','delivery','trade','converted','mercy',
])
export const magic = [...Object.keys(weapons), ...Object.keys(armors), ...familiars]
export const number = (value: unknown) => typeof value === 'number' && Number.isFinite(value) ? Math.round(value) : undefined
export const allowed = (values: readonly string[], value?: string) => value && values.includes(value) ? value : undefined

export function journalEntry(e: RoadRecord) {
  const state = e.kind==='diplomacy'?e.action:e.kind==='immortal'?e.converted?'converted':'mercy':
    'state' in e ? e.state : 'event' in e ? e.event : 'result' in e ? e.result : 'phase' in e ? e.phase : undefined
  return {
    tick: number(e.at), kind: events.has(e.kind) ? e.kind : 'unknown',
    state: state && phases.has(state) ? state : undefined,
    town: 'town' in e ? number(e.town) : undefined, from: 'from' in e ? number(e.from) : undefined,
    foe: e.kind==='front' ? allowed(['orc','rival','dead'],e.foe) : undefined,
    count: 'count' in e ? number(e.count) : undefined, losses: 'losses' in e ? number(e.losses) : undefined,
    gain: 'gain' in e ? number(e.gain) : undefined, rank: 'rank' in e ? number(e.rank) : undefined,
    unit: 'role' in e ? allowed(KINDS,e.role) : undefined,
    items: e.kind === 'gear' && Array.isArray(e.items) ? e.items.slice(0,8).filter(item=>magic.includes(item)) : undefined,
  }
}
