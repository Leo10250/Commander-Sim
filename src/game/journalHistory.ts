import { BEASTS, EVENTS, KINDS, WEAPONS } from './content'
import { ORDERS } from './model'
import { SITES } from './passRegion'
import { events, journalEntry, magic, phases } from './journalFacts'
import type { RoadRecord } from './roadRecord'

// This history is independent of the short HUD feed and the simulation's
// object graph. No room information, dialogue, names or unfiltered events.
export type Fact = {tick:number; kind:string; [field:string]:number|string|undefined}
export type Minute = {tick:number; world?:Fact; players:Fact[]}
export const blockedBy = ['cooldown','occupied','alarm','exposed','operation','kingDown','exercise',
  'era','season','night','moon','capital','food','ranks','reserve','otherFront','noTarget'] as const
export type Block = typeof blockedBy[number]
const milestones = new Set(['victory','founded','pledge','pass','crown','immortal','company','enemyCompany',
  'promotion','marshalResult','memorial','offensive','tide','kingdoms','era','outcome','diplomacy'])
const tagged = new Set(['front','moon','territory','defense','muster','siege','hire','initiative','ironConvoy',
  'gear','occupation','captainSiege','captainRaid','marshalMarch','rivalSupply','reinforce','roadStorm',
  'mountainRoad','robbery','convoy','family','steward','guards','ally','vigil','recovery','changed','escort'])
const kinds = new Set<string>([...events,'world','player','kingdoms','era','invasion','scene',
  'disaster','order','strike','cast','enchanted','hurt','bossHit','draft','necromancy','unknown'])
const codes = new Set<string>([...phases,...blockedBy,...KINDS,...BEASTS,...EVENTS,...ORDERS,...WEAPONS,...magic,
  ...Object.keys(SITES),'ours','free','ally','orc','rival','dead','light','heavy','rush','bash','hero','unit',
  'world','pass','mine','gate','marshal','muster','watch','busy','late','outnumbered','orders','loaded','delivered','intercepted','raised','sortie','conquered','liberated','retreated','battlefront'])
const measures = new Set((
  'seat town from count losses gain rank id size flagIndex sent left foes damage healed start armorCount reserve '+
  'army available planned capacity wave food iron towns era held danger troops stationed assigned marching '+
  'joined party commanders companies hp maxHp downs kills merchants foreign loaded raidable rivalTowns wildGuards '+
  'targetHp hitCount reach radius distance counter active capital lastCombat longestQuiet attacks '+
  'damageTaken peakArmy mobilize availableRanks passArmy enemyLosses homeHp defender width height '+
  'troopDamage personalDamage hits firstContact regionTick bossHp rosterIn rosterOut peaceAt foundedAt '+
  'hostiles strongEnemies rivalSeconds threatSeconds nearRaidSeconds seconds gearDamage squad route denied '+
  'blackBells deathHosts raisedTroops hearseLoad orcTowns graves grave side waveLimit people slots firstRival wolfHuntSeconds drakeHuntSeconds'
).split(' '))
const labels = new Set(['state','foe','order','unit','gear','weapon','source','target','region','cause','event','armor','familiar','flag','item'])

// Rebuild records from scalar fields, including on local restore. A malformed
// optional log must never prevent a valid kingdom from loading.
export function readFact(raw:unknown,now:number): Fact|undefined {
  if(!raw||typeof raw!=='object')return
  const obj=raw as Fact
  if(!Number.isSafeInteger(obj.tick)||obj.tick<0||obj.tick>now||!kinds.has(obj.kind))return
  const row:Fact={tick:obj.tick,kind:obj.kind}
  for(const [key,value] of Object.entries(obj)){
    if(measures.has(key)&&typeof value==='number'&&Number.isFinite(value))row[key]=Math.round(value)
    if(labels.has(key)&&typeof value==='string'&&codes.has(value))row[key]=value
  }
  return row
}

export const limits={samples:480,milestones:512,events:1200,combat:96}
type Channel='milestones'|'events'|'combat'
export type History={
  version:1; startTick:number; intervalTicks:number; samples:Minute[]
  milestones:Fact[]; events:Fact[]; combat:Fact[]
  counts:Record<string,number>; blocked:Record<string,number>
  dropped:Record<Channel,number>
  checkpoint?:Fact[]
}
export type JournalDiagnostics=History & {scope:'solo'|'shared'|'host'|'guest'|'view'; current:Minute}
const natural=(x:unknown)=>typeof x==='number'&&Number.isSafeInteger(x)&&x>=0?x:0

export class JournalHistory {
  readonly log:History
  constructor(now:number,raw?:Partial<History>){
    const data=this.log={
      version:1,startTick:now,intervalTicks:3600,samples:[],milestones:[],events:[],combat:[],
      counts:{},blocked:{},dropped:{milestones:0,events:0,combat:0}
    } as History
    if(raw?.version!==1||raw.startTick===undefined||natural(raw.startTick)!==raw.startTick||raw.startTick>now)return
    data.startTick=raw.startTick
    data.intervalTicks=Math.max(3600,Math.min(3600*65536,natural(raw.intervalTicks)))
    for(const k of ['milestones','events','combat'] as const){
      data.dropped[k]=natural(raw.dropped?.[k])
      if(Array.isArray(raw[k]))for(const obj of raw[k].slice(-limits[k])){
        const row=readFact(obj,now)
        if(row)data[k].push(row)
      }
    }
    if(Array.isArray(raw.samples))for(const sample of raw.samples.slice(0,limits.samples)){
      if(!sample||!Number.isSafeInteger(sample.tick)||sample.tick<data.startTick||sample.tick>now||
        sample.tick<=(data.samples.at(-1)?.tick??-1)||!Array.isArray(sample.players))continue
      const players=sample.players.slice(0,2).map(p=>readFact(p,sample.tick)).filter((p):p is Fact=>p?.kind==='player')
      if(players.length)data.samples.push({tick:sample.tick,world:readFact(sample.world,sample.tick),players})
    }
    if(Array.isArray(raw.checkpoint))data.checkpoint=raw.checkpoint.slice(0,2)
      .map(p=>readFact(p,now)).filter((p):p is Fact=>p?.kind==='player'&&p.tick===now)
    for(const key of kinds)if(natural(raw.counts?.[key]))data.counts[key]=raw.counts![key]
    for(const key of blockedBy)if(natural(raw.blocked?.[key]))data.blocked[key]=raw.blocked![key]
  }

  due(tick:number){
    return tick-(this.log.samples.at(-1)?.tick??-Infinity)>=this.log.intervalTicks
  }
  sample(value:Minute){
    const d=this.log
    if(!this.due(value.tick))return
    // Decimate the whole run instead of dropping the opening. Keep the
    // first sample and append the next one on the new clock.
    if(d.samples.length>=limits.samples){
      d.samples=d.samples.filter((_,i)=>i%2===0)
      d.intervalTicks*=2
    }
    d.samples.push(value)
  }
  add(channel:Channel,fact:Fact){
    const row=readFact(fact,fact.tick)
    if(!row)return
    const d=this.log,a=d[channel]
    if(a.length===limits[channel]){
      // Keep the earliest milestones as well as the latest. Victory and
      // coronation timestamps are also in the long-running world data.
      a.splice(channel==='milestones'?64:0,1)
      d.dropped[channel]++
    }
    a.push(row)
  }
  report(e:RoadRecord,seat:number){
    const kind=events.has(e.kind)?e.kind:'unknown'
    const counts=this.log.counts
    counts[kind]=(counts[kind]??0)+1
    const major=milestones.has(kind)||e.kind==='muster'&&e.state==='army'
    if(!major&&(!tagged.has(kind)||e.kind==='muster'&&e.state==='trained'||e.kind==='family'&&e.state!=='relief'))return
    const {items,...entry}=journalEntry(e)
    if(entry.tick===undefined)return
    const row:Fact={...entry,tick:entry.tick,seat,id:e.id,item:items?.[0]}
    if(e.kind==='front')Object.assign(row,{route:e.route,squad:e.squad})
    if(e.kind==='territory')Object.assign(row,{flag:e.flag,route:e.route})
    if(e.kind==='company')Object.assign(row,{size:e.size,flagIndex:e.color})
    if(e.kind==='initiative')Object.assign(row,{sent:e.sent,left:e.left,foes:e.foes,cause:e.reason,foe:e.side?'rival':'ours'})
    if(e.kind==='family'&&e.state==='relief')Object.assign(row,{damage:e.damage,healed:e.healed})
    if(e.kind==='immortal')row.troops=e.troops
    if(e.kind==='victory')row.count=e.freed
    if(e.kind==='rivalSupply')Object.assign(row,{held:Number(e.held),iron:e.iron,food:e.food})
    this.add(major?'milestones':'events',row)
  }
}
