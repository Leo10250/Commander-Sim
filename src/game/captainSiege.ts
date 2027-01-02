import type { Basin } from './basin'
import { holdsTown } from './captainFront'
import { companyOf } from './companies'
import type { Infantry } from './army'
import { TYPES, type Kind } from './content'
import { dist2, type Vec } from './model'
import type { RivalView } from './rivalEconomy'
import { watchName } from './rivalRelief'
import { freeForRoad, sendDetachment } from './roadVigil'
import { takeCommand, type FieldLeadership } from './fieldSuccession'
import type { Lieutenant } from './legion'
import { beginOccupation, recallGuard, type Occupation } from './occupation'

export type SiegeOrder={action:'siege';town:number;wait:boolean}|{action:'recallSiege'}|{action:'recallGuard';at:number}
export type SiegePhase='waiting'|'march'|'breach'|'capture'|'retreat'
export type SiegeEvent=SiegePhase|'danger'|'returning'|'taken'|'withdraw'|'fallen'|'recalled'|'overridden'|'closed'|'rally'|'succeeded'
export type SiegeReport=Pick<FieldLeadership,'predecessor'|'decision'|'lieutenant'>&{
  kind:'captainSiege';event:SiegeEvent;at:number;town:number;name:string;role:Kind;sent:number;left:number
  wounded?:number;company?:number
  wait:boolean;rival?:string;diversion?:number;assisted?:boolean;defender?:string
}
export type SiegeSortie=FieldLeadership&{
  name:string;role:Kind;slot:number;serial:number;group:number;ordered:number
  ranks:{slot:number;serial:number}[];point:Vec;target:Vec;origin:Vec;town:number;wait:boolean
  phase:SiegePhase;sent:number;left:number;since:number;rival?:string;diversion?:number
  progress?:number;foes?:number;warned?:number;returning?:number;assisted?:boolean;defender?:string
  reliefOrder?:number
}
export type SiegeFront={
  trial?:boolean;target?:number;diversion?:number
  standardTrial?:boolean;brothers?:boolean;remembrance?:boolean;eyes?:boolean;price?:boolean;lieutenant?:Lieutenant
  name:string;role:Kind;available:number;engines:number;towns:number[];waitTowns:number[]
  staged?:ReturnType<typeof sendDetachment>
  reason?:'busy'|'few'|'squad'|'wounded'
  active?:SiegeSortie;last?:SiegeReport;updated?:number
  occupation?:Occupation
  stags?:boolean
}

const xy=({x,y}:Vec)=>({x,y})
const engine=(u:Infantry)=>TYPES[u.kind].attack==='ram'||TYPES[u.kind].attack==='shell'

// A standard bearer takes a single field company. Leave the player's
// companions, garrisons, workers and previously dispatched squads alone.
export function inspectSiege(b:Basin,v:RivalView){
  const j=b.journey!,army=j.banners!,flag=j.legion.view
  const roster=b.units(0),leader=flag&&roster[flag.captain]
  const prior=v.siege
  if(!prior&&(!leader?.hp||v.trial))return
  const s=v.siege??={name:flag!.name,role:leader!.kind,available:0,engines:0,towns:[],waitTowns:[]}
  const sources=v.sources.filter(m=>m.held&&m.known&&b.frontier!.towns[m.town].site>=0&&(!s.trial||s.target===m.town))
  s.towns=sources.map(m=>m.town)
  s.waitTowns=sources.filter(m=>m.iron||v.initiative?.history.some(e=>e.side&&e.home===m.town&&e.event==='sighted')).map(m=>m.town)
  const staged=s.staged
  if(s.brothers)s.waitTowns=[]
  if(staged){
    const q=b.teams[0].squads[staged.group-1]
    if(q?.ordered!==staged.ordered||q.captain!==staged.ranks[0].slot)delete s.staged
    else if(!leader?.hp||leader.slot!==q.captain||leader.serial!==staged.ranks[0].serial||!s.towns.length){
      army.resumeOrder(q)
      delete s.staged
    }
  }
  let troops:Infantry[]=[]
  if(leader?.hp&&flag){
    s.name=flag.name
    s.role=leader.kind
    if(s.staged){
      const d=s.staged
      troops=d.ranks.map(m=>roster[m.slot]).filter((u,i)=>u.hp&&u.serial===d.ranks[i].serial&&u.group===d.group)
    }else{
      const ready=(u:Infantry)=>{
        const company=companyOf(flag,u)
        if(company?!company.primary:s.brothers)return false
        if(!freeForRoad(b,u,engine(u)))return false
        if(u.guard||army.stationed(u)||b.frontier!.view.comrades?.[u.slot])return false
        const stance=army.tactics.directive(u)
        return !stance||stance==='follow'
      }
      if(ready(leader)){
        const near=roster.filter(u=>u!==leader&&dist2(u,leader)<900**2&&ready(u))
          .sort((a,z)=>Number(!!companyOf(flag,z))-Number(!!companyOf(flag,a))||dist2(a,leader)-dist2(z,leader))
        const train=near.filter(engine).slice(0,3)
        const medic=near.find(u=>TYPES[u.kind].attack==='heal')
        const deputy=near.find(u=>u.slot===flag.lieutenant?.slot&&u.serial===flag.lieutenant.serial)
        troops=Array.from(new Set([leader,...train,...(medic?[medic]:[]),...(deputy?[deputy]:[]),...near.filter(u=>!engine(u))])).slice(0,30)
      }
    }
  }
  s.available=troops.length
  s.lieutenant=j.legion.deputy(troops)
  s.engines=troops.filter(engine).length
  s.reason=!leader?.hp||troops[0]!==leader||v.raid?'busy':!s.price&&leader.hp<TYPES[leader.kind].hp*.25?'wounded':
    troops.length<12?'few':!s.staged&&!b.teams[0].squads.includes(null)?'squad':undefined
  return {s,troops}
}

export function stageSiege(b:Basin,target:number,diversion?:number,brothers=false){
  const v=b.journey!.conquest!.rival!,flag=b.journey!.legion.view!
  const leader=b.units(0)[flag.captain]
  v.siege={trial:true,target,diversion,brothers,name:flag.name,role:leader.kind,available:0,engines:0,towns:[],waitTowns:[]}
  const {s,troops}=inspectSiege(b,v)!
  if(!s.reason&&!brothers)s.staged=sendDetachment(b,0,b.teams[0].squads.indexOf(null)+1,troops,leader,leader.slot)
  b.journey!.banners!.refresh()
}

function report(b:Basin,s:SiegeFront,event:SiegeEvent){
  const {town,name,role,sent,left,wait,rival,diversion,assisted,defender,predecessor,decision,lieutenant}=s.active!
  const e:SiegeReport={kind:'captainSiege',event,at:b.game.tick,town,name,role,sent,left,wait,rival,diversion,assisted,defender,predecessor,decision,lieutenant}
  e.company=b.journey!.legion.view?.companies?.find(c=>c.primary)?.color
  if(event==='danger'){
    const captain=b.units(0)[s.active!.slot]
    if(captain.hp<TYPES[role].hp*.45)e.wounded=Math.ceil(captain.hp)
  }
  s.last=e
  b.journey!.report(e)
}

function company(b:Basin,d:SiegeSortie){
  const q=b.teams[0].squads[d.group-1]
  if(q?.ordered===d.ordered&&q.captain===d.slot)return q
}

function finish(b:Basin,v:RivalView,event:SiegeEvent){
  const s=v.siege!,d=s.active!,q=company(b,d)
  // A player may have reassigned some of the original force on the map.
  // Only count actual losses in the final report.
  const roster=b.units(0)
  d.left=d.ranks.filter(m=>roster[m.slot].serial===m.serial&&roster[m.slot].hp>0).length
  report(b,s,event)
  delete s.active
  if(q&&!(event==='taken'&&beginOccupation(b,v,d,q)))b.journey!.banners!.resumeOrder(q)
  b.journey!.banners!.refresh()
  inspectSiege(b,v)
  return true
}

function march(b:Basin,s:SiegeFront){
  const d=s.active!,q=company(b,d)!
  const town=b.frontier!.towns[d.town]
  // Use the same shared breach, navigation and flag rules as a manual
  // field order. The captain never applies damage or claims a site here.
  d.target=xy(b.sites[town.site])
  Object.assign(q,d.target,{mission:'attack',site:town.site,state:'march',changed:b.game.tick})
  d.phase='march'
  d.since=b.game.tick
  report(b,s,'march')
}

export function orderSiege(b:Basin,o:SiegeOrder,limit=30){
  const v=b.journey?.conquest?.rival
  if(!v?.siege)return false
  const d=v.siege.active
  if(o.action==='recallGuard')return recallGuard(b,v,o.at)
  if(o.action==='recallSiege')return !!d&&finish(b,v,'recalled')
  if(d){
    if(d.town!==o.town||d.phase!=='waiting'||o.wait||!company(b,d))return false
    d.wait=false
    march(b,v.siege)
    return true
  }
  const defense=v.siege.occupation
  if(defense&&!defense.outcome)return false
  const {s,troops}=inspectSiege(b,v)!
  if(s.reason||!(o.wait?s.waitTowns:s.towns).includes(o.town)||limit<12)return false
  // A two-front attack keeps a separate main column. Never strip a
  // previously dispatched group or count its deputy in two columns.
  if(!s.staged&&troops.length>limit){
    troops.length=limit
    s.lieutenant=b.journey!.legion.deputy(troops)
  }
  const leader=troops[0],point=xy(leader)
  const group=s.staged??sendDetachment(b,0,b.teams[0].squads.indexOf(null)+1,troops,point,leader.slot)
  delete s.staged
  delete v.raider
  s.active={...group,point,target:point,origin:point,town:o.town,wait:o.wait,phase:'waiting',since:b.game.tick,
    sent:troops.length,left:troops.length,name:s.name,role:leader.kind,slot:leader.slot,serial:leader.serial,lieutenant:s.lieutenant}
  if(o.wait)report(b,s,'waiting')
  else march(b,s)
  return true
}

export function advanceSiege(b:Basin,v:RivalView){
  if(!b.journey?.banners||!b.frontier||v.trial&&!v.siege?.trial)return
  const now=b.game.tick,s=v.siege,d=s?.active
  if(!s||!d){
    if(!s||now%30===0)inspectSiege(b,v)
    return
  }
  // Overworld orders pause during mountain expeditions.
  if(s.updated!==undefined&&now-s.updated>60)d.since+=now-Math.max(d.since,s.updated)
  s.updated=now
  const town=b.frontier.towns[d.town],site=b.sites[town.site]
  const q=company(b,d),roster=b.units(0),head=roster[d.slot]
  const troops=d.ranks.map(m=>roster[m.slot]).filter((u,i)=>u.hp&&u.serial===d.ranks[i].serial&&u.group===d.group)
  d.left=troops.length
  if(!q)return finish(b,v,head.hp?'overridden':'fallen')
  if(!head.hp||head.serial!==d.serial){
    if(d.phase==='waiting')return finish(b,v,'fallen')
    if(site.raising===0)d.progress=site.progress
    const heir=takeCommand(b,d,q,troops,d.town,d.phase==='retreat')
    if(heir==='lost')return finish(b,v,'fallen')
    if(heir==='rally')report(b,s,'rally')
    if(typeof heir==='string')return
    s.name=d.name
    s.role=d.role=heir.kind
    delete s.lieutenant
    delete d.warned
    report(b,s,'succeeded')
    if(d.decision==='withdraw')return fallBack(b,s,heir)
    d.regroupUntil??=now
    return
  }
  if(head.group!==d.group)return finish(b,v,'overridden')
  if(!d.predecessor&&!d.handoff){
    const next=d.lieutenant
    if(!next||!troops.some(u=>u.slot===next.slot&&u.serial===next.serial))
      s.lieutenant=d.lieutenant=b.journey.legion.deputy(troops)
  }
  if(d.handoff!==undefined){
    // The original captain was rescued before the lieutenant reached the flag.
    delete d.handoff
    d.regroupUntil=now
  }
  d.point=xy(head)
  if(d.regroupUntil!==undefined){
    if(now<d.regroupUntil&&site.owner===1)return
    delete d.regroupUntil
    const retreat=d.phase==='retreat'
    Object.assign(q,d.target,{mission:retreat?'guard':'attack',site:retreat?-1:town.site,state:'march',changed:now})
  }
  if(now%30===0)d.foes=b.units(1).filter(u=>u.hp&&dist2(d.point,u)<400**2&&b.survey[0].live(u)).length
  if(d.phase==='retreat'){
    if(dist2(head,q)<130**2&&troops.filter(u=>dist2(u,q)<320**2).length>=troops.length*.8||now-d.since>12*60)
      return finish(b,v,'withdraw')
    return
  }
  if(site.owner===0)return finish(b,v,!holdsTown(b,town)||d.phase==='waiting'||!troops.some(u=>dist2(u,site)<280**2)?'closed':'taken')
  if(site.owner!==1||town.orcs||b.journey.unliving.occupied(town))return finish(b,v,'closed')
  const patrol=v.initiative?.active.find(r=>r.side===1&&r.home===town.id&&r.seen!==undefined)
  const sight=patrol&&patrol.lastSeen&&now-patrol.seen!<60?patrol.lastSeen:undefined
  if(d.phase==='waiting'){
    if(patrol&&sight&&patrol.phase!=='return'&&dist2(sight,town)>800**2){
      d.rival=patrol.name
      d.reliefOrder=patrol.ordered
      if(patrol.crisis==='town')d.diversion=patrol.town
      march(b,s)
    }
  }else{
    const near=troops.some(u=>dist2(u,site)<350**2)
    // An unsupported assault can reveal who was still defending the
    // square. Only identify them when our own soldiers see the officer.
    const officer=v.initiative?.officer
    if(near&&!d.defender&&!d.rival&&officer&&v.initiative?.watch?.[officer.slot]?.town===town.id){
      const guard=b.units(1)[officer.slot]
      if(guard.hp&&guard.serial===officer.serial&&dist2(guard,site)<400**2&&b.survey[0].live(guard))
        d.defender=watchName(officer.index)
    }
    if(near&&b.game.heroes[0].hp&&dist2(b.game.heroes[0],site)<420**2)d.assisted=true
    const progress=site.raising===0?site.progress:0
    d.progress=progress
    if(near&&d.phase==='march'){
      d.phase='breach'
      report(b,s,'breach')
    }
    if(progress>0&&near&&d.phase!=='capture'){
      d.phase='capture'
      report(b,s,'capture')
    }
    if(d.rival&&!d.returning&&patrol&&(d.reliefOrder===undefined?patrol.name===d.rival:patrol.ordered===d.reliefOrder)&&sight&&dist2(sight,site)<650**2){
      d.rival=patrol.name
      d.returning=now
      report(b,s,'returning')
    }
  }
  const trapped=d.phase==='breach'&&!d.assisted&&(d.foes??0)>=d.left*(d.defender ? .7 : 1.25)
  const health=head.hp/TYPES[head.kind].hp
  const stalled=d.phase!=='waiting'&&now-d.since>120*60&&!d.progress&&q.state!=='combat'
  const supported=d.lieutenant&&troops.some(u=>u.slot===d.lieutenant!.slot&&dist2(u,head)<320**2)&&
    (d.phase==='capture'||d.phase==='breach')&&d.left>2*(d.foes??0)
  if(d.left<=d.sent*.3||health<.35&&d.foes&&!supported||trapped||stalled){
    fallBack(b,s,head)
  }else if(!d.warned&&(d.left<d.sent*.65&&(d.progress??0)<.8||health<.45&&d.foes)&&
    !(s.last?.event==='succeeded'&&now-s.last.at<180)){
    d.warned=now
    report(b,s,'danger')
  }
}

function fallBack(b:Basin,s:SiegeFront,head:Infantry){
  // Keep the survivors together until they get clear of the breach.
  const d=s.active!,q=company(b,d)!,now=b.game.tick
  const scale=Math.min(1,800/Math.max(1,Math.sqrt(dist2(head,d.origin))))
  d.target={x:head.x+(d.origin.x-head.x)*scale,y:head.y+(d.origin.y-head.y)*scale}
  Object.assign(q,d.target,{mission:'guard',site:-1,post:-1,state:'march',changed:now})
  d.phase='retreat'
  d.since=now
  report(b,s,'retreat')
}
