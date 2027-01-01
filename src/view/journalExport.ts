import { BEASTS, KINDS, WARNINGS, WEAPONS, type Zone } from '../game/content'
import { ORDERS, type Frame } from '../game/model'
import type { RoadRecord } from '../game/roadRecord'
import { affected, flight } from '../game/skirmish'
import { armors, familiars, weapons } from '../game/treasures'
import { visibility } from '../game/vision'
import { maxHealth, maxStamina } from '../game/vitals'
import { alliedZone, localSeat, partnerSeat } from './playerColors'
import { gameRelease } from './release'

// Saves and peer frames can contain arbitrary strings. Never serialize the
// original record, rendered copy, or an unrecognized identifier.
const events = new Set<RoadRecord['kind']>([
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
const phases = new Set([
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
  'wounded','missing','succession','breach','capture','returning','taken','closed','succeeded','missed',
  'avoided','claimed','defend','cleared','delivery','trade','converted','mercy',
])
const actions = ['light','heavy','bash','rush','idle','dash','block','stagger','windup','dead']
const magic = [...Object.keys(weapons), ...Object.keys(armors), ...familiars]
const rites = ['curse','crush','shock','grasp','volley','bite','beam','sweep']
const number = (value: unknown) => typeof value === 'number' && Number.isFinite(value) ? Math.round(value) : undefined
const allowed = (values: readonly string[], value?: string) => value && values.includes(value) ? value : undefined

function journalEntry(e: RoadRecord) {
  const state = e.kind==='diplomacy'?e.action:e.kind==='immortal'?e.converted?'converted':'mercy':
    'state' in e ? e.state : 'event' in e ? e.event : 'result' in e ? e.result : 'phase' in e ? e.phase : undefined
  return {
    tick: number(e.at), kind: events.has(e.kind) ? e.kind : 'unknown',
    state: state && phases.has(state) ? state : undefined,
    town: 'town' in e ? number(e.town) : undefined, from: 'from' in e ? number(e.from) : undefined,
    count: 'count' in e ? number(e.count) : undefined, losses: 'losses' in e ? number(e.losses) : undefined,
    gain: 'gain' in e ? number(e.gain) : undefined, rank: 'rank' in e ? number(e.rank) : undefined,
    unit: 'role' in e ? allowed(KINDS,e.role) : undefined,
    items: e.kind === 'gear' && Array.isArray(e.items) ? e.items.slice(0,8).filter(item=>magic.includes(item)) : undefined,
  }
}

function zoneSource(f: Frame, z: Zone) {
  const j = f.basin!.journey!
  const creature = z.source <= -2 ? f.basin!.creatures.find(m=>m.id===-z.source-2) : undefined
  const caster = allowed(BEASTS,creature?.kind) ?? allowed(KINDS,z.trail) ??
    (z.owner !== -1 && z.source >= 0 ? allowed(KINDS,f.armies[z.owner][z.source]?.kind) : undefined)
  // Both humans belong to army zero, even at war. Prefer the original
  // caster's seat over a slot that might have changed hands mid-flight.
  let seat = z.owner===0 ? z.captain : undefined
  if (z.owner===0 && seat===undefined) {
    if (!f.partner || j.company?.includes(z.source)) seat=localSeat(f)
    else if (j.partnerCompany?.includes(z.source)) seat=partnerSeat(f)
  }
  const faction = z.owner === -1 ? (z.source <= -2 ? 'creature' : 'world') : z.owner === 1 ? 'ai' :
    !alliedZone(f,0,z) ? 'rival' : seat === localSeat(f) ? 'local' : 'allied'
  return { faction, caster, seat: seat === 0 || seat === 1 ? seat+1 : undefined }
}

type Signal = {
  tick:number; impactTick:number; source:'zone'|'undead'|'gear'; kind:string; faction:string
  x:number; y:number; radius:number; heroInRange:boolean; seat?:number; caster?:string
}
type PlaySample = { fps:number; updates:number }

// Keep only short-lived, projected combat facts. This cache is never saved
// or transmitted. One entry per cast, even across many worker snapshots.
export class JournalExport {
  private recent: Signal[] = []
  private last = -Infinity

  observe(f: Frame) {
    const v = f.basin, j = v?.journey, h = f.heroes[0], tick = f.tick
    if (!v || !j || tick-this.last < 4) return
    this.last = tick
    for (const z of v.zones) {
      if (flight(z.kind) || z.kind === 'ward' || !WARNINGS.includes(z.kind) || !affected(z,h,300)) continue
      this.record({tick, impactTick:tick+Math.round(60*z.left), source:'zone', kind:z.kind, ...zoneSource(f,z),
        x:z.tx, y:z.ty, radius:z.radius, heroInRange:affected(z,h)})
    }
    for (const q of j.afterlife?.cues ?? []) {
      if (!q.wind || !rites.includes(q.kind)) continue
      const d = (h.x-q.tx)**2 + (h.y-q.ty)**2
      if (d <= (q.radius+300)**2 && (visibility(f,0,q)===2 || visibility(f,0,{x:q.tx,y:q.ty})===2))
        this.record({tick, impactTick:q.at+q.wind, source:'undead', kind:q.kind, faction:q.ally?'allied':'hostile',
          x:q.tx, y:q.ty, radius:q.radius, heroInRange:d<=q.radius**2})
    }
    for (const c of j.hoard.casts) {
      if (!c.radius || !magic.includes(c.id)) continue
      const d = (h.x-c.from.x)**2 + (h.y-c.from.y)**2
      if (d <= (c.radius+300)**2 && visibility(f,0,c.from)===2)
        this.record({tick, impactTick:c.at, source:'gear', kind:c.id, faction:c.enemy?'hostile':'local',
          x:c.from.x, y:c.from.y, radius:c.radius, heroInRange:d<=c.radius**2})
    }
  }

  private record(s:Signal) {
    if (![s.tick,s.impactTick,s.x,s.y,s.radius].every(Number.isFinite)) return
    s.x=Math.round(s.x)
    s.y=Math.round(s.y)
    s.radius=Math.round(s.radius)
    // Zone countdowns advance every other tick. The same landing can be
    // reported a tick apart on consecutive snapshots.
    const previous=this.recent.findLast(e=>e.source===s.source && e.kind===s.kind && e.faction===s.faction &&
      e.caster===s.caster && e.seat===s.seat && e.x===s.x && e.y===s.y && Math.abs(e.impactTick-s.impactTick)<=2)
    if (previous) {
      previous.heroInRange ||= s.heroInRange
      return
    }
    if (this.recent.length >= 48) this.recent.shift()
    this.recent.push(s)
  }

  report(f: Frame, entries:readonly RoadRecord[], ping?:number, play?:PlaySample) {
    const j=f.basin!.journey!, h=f.heroes[0], worn=j.hoard.worn
    return {
      format:'commander-sim-journal-v1', ...gameRelease,
      mode: !f.partner ? 'solo' : j.realms?.mode==='war' ? 'rival' : j.realms?.mode==='peace' ? 'allied' : 'shared',
      seat: localSeat(f)===1 ? 2 : 1, worldSeed:number(f.basin!.worldSeed), tick:number(f.tick),
      hero: {
        x:number(h.x), y:number(h.y), hp:number(h.hp), maxHp:number(maxHealth(h)), stamina:number(h.stamina),
        maxStamina:number(maxStamina(h)), action:allowed(actions,h.act), rank:number(h.growth),
        weapon:allowed(WEAPONS,h.weapon), gear:allowed(magic,worn.weapon), armor:allowed(magic,worn.armor),
        familiar:allowed(familiars,worn.familiar), kills:number(h.kills), downs:number(h.downs),
      },
      company: { troops:number(j.company?.length ?? f.count[0]), order:allowed(ORDERS,h.order),
        founded:j.founded===true, towns:number(j.pledged.length), town:number(j.town), peaceAt:number(j.peaceAt) },
      multiplayer: f.partner ? { pingMs:number(ping), fps:number(play?.fps), updatesPerSecond:number(play?.updates) } : undefined,
      journal: entries.slice(-100).map(journalEntry),
      nearby: this.recent.filter(e=>f.tick-e.tick<=60*90),
    }
  }

  download(f: Frame, entries:readonly RoadRecord[], ping?:number, play?:PlaySample) {
    const report=this.report(f,entries,ping,play)
    const link=document.createElement('a')
    const url=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}))
    try {
      link.href=url
      link.download='commander-sim-journal-'+report.tick+'.json'
      document.body.append(link)
      link.click()
    } finally {
      link.remove()
      window.setTimeout(()=>URL.revokeObjectURL(url),1000)
    }
  }
}
