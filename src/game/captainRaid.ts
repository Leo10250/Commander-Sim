import type { Infantry } from './army'
import type { Basin } from './basin'
import { TYPES, type Kind } from './content'
import { onRoad, type IronConvoy } from './ironConvoy'
import { CAMPS, dist2, type Vec } from './model'
import type { RivalView } from './rivalEconomy'
import { freeForRoad, sendDetachment } from './roadVigil'

type Officer={slot:number;serial:number;name:string;kind:Kind}
type Detachment=ReturnType<typeof sendDetachment>
export type CaptainRaid=Officer&Detachment&{
  from:number;to:number;standing:boolean;sent:number;left:number;foes:number
  point:Vec;target:Vec;cover:Vec;home:number
  phase:'march'|'ambush'|'battle'|'watch'|'return'
  wagon?:number;passed?:number;skipped?:'missed'|'avoided';assisted?:boolean;losses?:number;crossing?:Vec;warned?:boolean
}
export type RaidOrders={
  captainTrial?:boolean
  stagedRaid?:Detachment
  raider?:Officer&{available:number;reason?:'busy'|'few'|'squad'}
  raid?:CaptainRaid
  raidHistory?:Officer&{victories:number;assists:number;iron:number;denied:number;losses:number}
}
export type RaidReport={
  kind:'captainRaid';name:string;role:Kind;town:number;sent:number;left:number;foes:number;standing:boolean
  relief?:string
  event:'sent'|'recalled'|'withdraw'|'fallen'|'missed'|'avoided'|'closed'|'defend'|'overridden'|'danger'
}
export const outmatched=(troops:number,guards:number)=>troops*5<guards*6
const xy=({x,y}:Vec)=>({x,y})
const distance=(a:Vec,b:Vec)=>Math.sqrt(dist2(a,b))
const limit=16

function command(b:Basin,d:Detachment){
  const q=b.teams[0].squads[d.group-1]
  if(q?.ordered===d.ordered&&q.mission==='guard'&&q.captain===d.ranks[0].slot)return q
}

function members(b:Basin,d:Detachment){
  const roster=b.units(0)
  return d.ranks.flatMap(({slot,serial})=>{
    const u=roster[slot]
    return u.serial===serial&&u.hp>0&&u.group===d.group?[u]:[]
  })
}

// The standard bearer takes nearby field troops. Never recruit from a
// town watch, override a held position or separate a companion from you.
function muster(b:Basin,v:RivalView){
  const j=b.journey!,army=j.banners!,flag=j.legion.view
  const leader=flag&&b.units(0)[flag.captain]
  if(!flag||!leader?.hp||v.trial&&!v.captainTrial){
    delete v.raider
    return []
  }
  const ready=(u:Infantry)=>{
    if(!freeForRoad(b,u)||u.guard||army.stationed(u)||b.frontier!.view.comrades?.[u.slot])return false
    const order=army.tactics.directive(u)
    return !order||order==='follow'
  }
  const staged=v.stagedRaid
  let troops:Infantry[]=[]
  if(staged&&command(b,staged))troops=members(b,staged)
  else if(ready(leader)){
    const nearby=b.units(0).filter(u=>u!==leader&&ready(u)&&dist2(u,leader)<900**2)
      .sort((a,c)=>dist2(a,leader)-dist2(c,leader))
    const medic=nearby.findIndex(u=>TYPES[u.kind].attack==='heal')
    if(medic>=limit-1)nearby.unshift(...nearby.splice(medic,1))
    troops=[leader,...nearby.slice(0,limit-1)]
  }
  v.raider={name:flag.name,slot:leader.slot,serial:leader.serial,kind:leader.kind,available:troops.length,
    reason:troops[0]!==leader?'busy':troops.length<6?'few':
      !staged&&!b.teams[0].squads.includes(null)?'squad':undefined}
  return troops
}

// Only the rehearsal starts with a vanguard already in the woods.
export function prepareCaptainRaid(b:Basin){
  const v=b.journey!.conquest!.rival!,troops=muster(b,v)
  if(!v.raider||v.raider.reason)return
  v.stagedRaid=sendDetachment(b,0,b.teams[0].squads.indexOf(null)+1,troops,troops[0],troops[0].slot)
  b.journey!.banners!.refresh()
}

function report(b:Basin,r:CaptainRaid,event:RaidReport['event'],rescue?:{relief:string;foes:number}){
  const {name,kind:role,from:town,sent,left,foes,standing}=r
  b.journey!.report({kind:'captainRaid',event,name,role,town,sent,left,foes,standing,...rescue})
}

function finish(b:Basin,v:RivalView,event?:RaidReport['event']){
  const d=v.raid??v.stagedRaid
  if(!d)return false
  const q=command(b,d)
  if(q)b.journey!.banners!.resumeOrder(q)
  if(v.raid&&event)report(b,v.raid,event)
  delete v.stagedRaid
  delete v.raid
  muster(b,v)
  return true
}

export function recallCaptainRaid(b:Basin){
  const v=b.journey?.conquest?.rival
  return !!v&&finish(b,v,'recalled')
}

// Cut across to the first reachable stretch ahead of the wagon. The
// detachment marches there through normal field navigation and combat.
function crossing(b:Basin,r:CaptainRaid,c:IronConvoy){
  let prior:Vec=c,travel=0
  let best:Vec|undefined
  const source=b.frontier!.towns[r.from]
  const wait=Math.max(0,c.depart-b.game.tick)/60
  for(let i=c.leg;i<c.path.length;i++){
    const p=c.path[i]
    travel+=distance(prior,p)
    prior=p
    if(travel<280||c.remaining-travel<280||dist2(p,source)<680**2)continue
    // A fresh load may still be gathering its guards at a hostile
    // fortress. Reuse the proven ambush site instead of storming it.
    if(distance(p,r.point)/132+1>travel/83+wait)continue
    if(!r.crossing)return xy(p)
    if(!best||dist2(p,r.crossing)<dist2(best,r.crossing))best=p
  }
  if(best)return xy(best)
}

function standDown(b:Basin,v:RivalView,why?:'avoided'|'missed'){
  const r=v.raid!
  if(!r.standing)return finish(b,v,why)
  if(why)report(b,r,why)
  r.skipped=why
  r.passed=r.wagon
  delete r.wagon
  r.phase='return'
  r.target=xy(r.cover)
  Object.assign(command(b,r)!,r.target)
}

function pursue(b:Basin,v:RivalView,c:IronConvoy){
  const r=v.raid!
  r.wagon=c.id
  delete r.skipped
  r.foes=c.guards
  r.assisted=false
  r.warned=false
  if(outmatched(r.left,c.guards))return standDown(b,v,'avoided')
  const nearby=dist2(c,r.point)<510**2
  const target=nearby?xy(c):crossing(b,r,c)
  if(!target)return standDown(b,v,'missed')
  r.phase='march'
  r.crossing=target
  r.target=target
  Object.assign(command(b,r)!,target)
}

export function orderCaptainRaid(b:Basin,wagon:number,standing:boolean){
  const v=b.journey?.conquest?.rival,c=v?.convoys?.find(q=>q.id===wagon&&q.known&&onRoad(q))
  if(!v||!c||v.raid)return false
  const troops=muster(b,v),officer=v.raider
  if(!officer||officer.reason||!standing&&outmatched(troops.length,c.guards))return false
  const leader=troops[0],point=xy(leader)
  const d=v.stagedRaid??sendDetachment(b,0,b.teams[0].squads.indexOf(null)+1,troops,point,leader.slot)
  if(!command(b,d))return false
  delete v.stagedRaid
  const towns=b.frontier!.towns.filter(t=>t.owner===0&&!t.orcs).sort((a,z)=>dist2(a,point)-dist2(z,point))
  const r:CaptainRaid={...officer,...d,point,from:c.from,to:c.to,standing,home:towns[0]?.id??-1,
    sent:troops.length,left:troops.length,foes:c.guards,phase:'watch',target:point,cover:point}
  if(v.raidHistory?.serial!==r.serial||v.raidHistory.slot!==r.slot)
    v.raidHistory={...officer,victories:0,assists:0,iron:0,denied:0,losses:0}
  v.raid=r
  delete v.raider
  pursue(b,v,c)
  if(r.wagon!==undefined)report(b,r,'sent')
  return true
}

export function advanceCaptainRaid(b:Basin,v:RivalView){
  const r=v.raid
  if(!r){
    if(v.stagedRaid&&(!command(b,v.stagedRaid)||!v.convoys?.some(onRoad)))finish(b,v)
    if(v.convoys?.some(c=>c.known&&onRoad(c))&&(!v.raider||b.game.tick%30===0))muster(b,v)
    return
  }
  const q=command(b,r),roster=b.units(0),head=roster[r.slot]
  const living=r.ranks.filter(s=>roster[s.slot].serial===s.serial&&roster[s.slot].hp>0)
  if(v.raidHistory){
    const lost=r.ranks.length-living.length
    v.raidHistory.losses+=Math.max(0,lost-(r.losses??0))
    r.losses=lost
  }
  const troops=members(b,r)
  r.left=troops.length
  if(!head.hp||head.serial!==r.serial){finish(b,v,'fallen');return}
  if(!q||head.group!==r.group){finish(b,v,'overridden');return}
  r.point=xy(head)
  // A wounded officer can finish securing an empty wagon.
  const threatened=head.hp<TYPES[head.kind].hp*.18&&b.game.army.closest(1,head,330)
  const cart=v.convoys?.find(c=>c.id===r.wagon)
  const securing=cart?.state==='contested'&&!cart.near&&cart.progress>0
  if(threatened||r.left<=Math.max(3,r.sent*.4)&&!securing){finish(b,v,'withdraw');return}
  const war=b.journey!.conquest!
  if(war.fronts.some(a=>a.town===r.home&&a.near&&b.game.tick-a.since>=120)){
    const town=b.frontier!.towns[r.home]
    if(!town||town.owner===0){
      Object.assign(q,xy(town??CAMPS[0]),{reliefTown:r.home})
      delete q.captain
      report(b,r,'defend')
      delete v.raid
      return
    }
  }
  if(r.wagon===undefined){
    const held=(id:number)=>v.sources.some(s=>s.town===id&&s.held)
    if(!held(r.from)||r.to>=0&&!held(r.to)){finish(b,v,'closed');return}
    if(dist2(head,r.cover)<165**2)r.phase='watch'
    const next=v.convoys?.find(c=>c.known&&onRoad(c)&&c.from===r.from&&c.id!==r.passed)
    if(next){
      if(next.to!==r.to){finish(b,v,'closed');return}
      pursue(b,v,next)
    }
    return
  }
  const c=cart
  if(!c||!onRoad(c)){
    if(c?.state==='lost'){finish(b,v,'closed');return}
    if(c?.raider)r.crossing=xy(c)
    standDown(b,v,c?.state==='captured'?undefined:'missed')
    return
  }
  r.foes=c.guards
  const close=troops.some(u=>dist2(u,c)<370**2)
  const hero=b.game.heroes[0]
  if(close&&hero.hp&&dist2(hero,c)<450**2)r.assisted=true
  if(b.survey[0].live(c)){
    const enemies=b.units(1).filter(u=>u.hp&&dist2(u,c)<370**2&&b.survey[0].live(u))
    if(enemies.length>r.left*1.5){finish(b,v,'withdraw');return}
    // Give the player time to intervene when reinforcements turn an
    // ambush around. Only report an officer our own scouts can see.
    const rescue=v.initiative?.active.find(a=>a.side&&a.wagon===c.id&&a.phase!=='return'&&
      a.seen!==undefined&&enemies.some(u=>u.slot===a.slot&&u.serial===a.serial))
    if(close&&!r.warned&&enemies.length>r.left&&rescue){
      r.warned=true
      report(b,r,'danger',{relief:rescue.name,foes:enemies.length})
    }
  }
  if(close||r.phase==='battle'){
    // Stay on the prize as the guard scatters. Ordinary fighters can
    // break formation here, and the same three-second hold still applies.
    r.phase='battle'
    r.target=xy(c)
    if(!r.warned&&c.near&&(r.left<=r.sent*.7||head.hp<TYPES[head.kind].hp*.4)){
      r.warned=true
      report(b,r,'danger')
    }
    if(distance(c,head)>720&&!close){standDown(b,v,'missed');return}
  }else if(dist2(head,r.target)<140**2)r.phase='ambush'
  Object.assign(q,r.target)
}
