import type { Infantry } from './army'
import type { Basin } from './basin'
import { holdsTown } from './captainFront'
import { inspectSiege, orderSiege } from './captainSiege'
import type { MilitaryCompany } from './companies'
import { dist2, type Vec } from './model'
import { ground } from './raids'
import { freeForRoad, sendDetachment } from './roadVigil'
import type { RivalView } from './rivalEconomy'
import { advanceRelief, interception, upstream, type Relief } from './offensiveRelief'

type Plan='screen'|'reinforce'
type Objectives={main:number;flank:number}
export type OffensiveOrder=Objectives&{action:'offensive';plan:Plan|'cancel'}
export type Offensive=Objectives&{
  trial?:boolean;phase:'ready'|'active'|'ended';plan?:Plan;started?:number;ended?:number
  lead:string;support:string;leadColor:number;supportColor:number
  mainCount:number;leadCount:number;supportCount:number;reason?:'busy'|'few'|'squad'
  wing?:'march'|'engaged'|'holding'|'return'|'lost'|'overridden';screening?:boolean
  detachment?:ReturnType<typeof sendDetachment>
  relief?:'spotted'|'blocked'|'arrived'|'repelled';reliefTown?:number
  interceptedBy?:string;engagedSeconds?:number;engaging?:boolean;joined?:number
  mainTaken?:boolean;flankTaken?:boolean;flankEnded?:boolean
  result?:'victory'|'partial'|'defeat'|'cancelled'
}
type Event='launch'|'redirect'|'spotted'|'blocked'|'arrived'|'repelled'|'joined'|'lost'|'flag'|'end'
export type OffensiveReport=Pick<Offensive,'main'|'flank'|'lead'|'support'|'plan'|'result'|'mainTaken'|'flankTaken'|'supportCount'|'supportColor'|'reliefTown'|'interceptedBy'|'engagedSeconds'|'joined'>&{
  kind:'offensive';event:Event;town:number
}
type Life={slot:number;serial:number}
// Private order identities belong to the save, not to the scouting overlay.
export type Operation={
  wing:ReturnType<typeof sendDetachment>;captain:Life;main:Life[];siege:number
  updated:number;elapsed:number;joined?:boolean;settled?:number;approach?:Vec
  screen:Vec;reserve?:Relief;observed?:Vec;contact?:number;left?:number;dismissed?:Offensive
  arrivals?:number[]
  north?:boolean;broken?:number
}

export function offensiveReport(b:Basin,o:Offensive,event:Event,town=o.main){
  const {main,flank,lead,support,plan,result,mainTaken,flankTaken,supportCount,supportColor,reliefTown}=o
  b.journey!.report({kind:'offensive',event,town,main,flank,lead,support,plan,result,mainTaken,flankTaken,supportCount,supportColor,reliefTown,
    interceptedBy:o.interceptedBy,engagedSeconds:o.engagedSeconds,joined:o.joined})
}

function mobile(b:Basin,u:Infantry){
  const army=b.journey!.banners!
  if(!freeForRoad(b,u,true)||u.guard||army.stationed(u)||u.slot===b.game.heroes[0].slot)return false
  const stance=army.tactics.directive(u)
  return !stance||stance==='follow'
}

export function readyWing(b:Basin,c:MilitaryCompany){
  const roster=b.units(0),head=c.captain
  if(!head)return []
  const leader=roster[head.slot]
  if(leader.serial!==head.serial||!mobile(b,leader))return []
  const row=c.members.map(m=>roster[m.slot]).filter((u,i)=>u.serial===c.members[i].serial&&
    u!==leader&&mobile(b,u)&&dist2(u,leader)<900**2)
  return [leader,...row]
}

function offer(b:Basin,v:RivalView,fixed?:Objectives){
  if(b.journey?.recovery)return
  const s=v.siege,companies=b.journey!.legion.view?.companies
  const lead=companies?.find(c=>c.primary),others=companies?.filter(c=>!c.primary&&c.members.length)
  if(!s||!lead?.captain||!others?.length||s.active||s.occupation&&!s.occupation.outcome)return
  const towns=b.frontier!.towns,hero=b.game.heroes[0],roster=b.units(0),captain=roster[lead.captain.slot]
  const known=v.sources.filter(t=>t.held&&t.known&&towns[t.town].owner===1).map(t=>towns[t.town])
  const flank=fixed?towns[fixed.flank]:known.filter(t=>s.towns.includes(t.id))
    .sort((p,q)=>dist2(p,captain)-dist2(q,captain))[0]
  const main=fixed?towns[fixed.main]:known.filter(t=>t!==flank).sort((p,q)=>dist2(p,hero)-dist2(q,hero))[0]
  if(!main||!flank||!known.includes(main)||!known.includes(flank)||!s.towns.includes(flank.id))return
  const {c,wing:company}=others.map(c=>({c,wing:readyWing(b,c)})).sort((p,q)=>q.wing.length-p.wing.length)[0]
  if(!c.captain)return
  // Budget all three columns together. A full siege may take 30, but
  // launching two attacks only requires 12 + 12 + 6 mobile soldiers.
  const total=roster.filter(u=>mobile(b,u)).length
  const wing=company.slice(0,Math.max(6,total-(s.staged?12:24)))
  const available=total-wing.length
  const leadCount=s.staged?s.available:Math.min(s.available,Math.max(12,available-12))
  const mainCount=Math.max(0,available-(s.staged?0:leadCount))
  const reason=s.reason==='squad'||b.teams[0].squads.filter(q=>!q).length<2?'squad':
    s.reason==='busy'||s.reason==='wounded'||!wing.length?'busy':
    leadCount<12||wing.length<6||mainCount<12?'few':undefined
  const view:Offensive={phase:'ready',trial:fixed?true:undefined,lead:lead.captain.name,support:c.captain.name,
    main:main.id,flank:flank.id,leadColor:lead.color,supportColor:c.color,mainCount,
    leadCount,supportCount:wing.length,reason}
  return {view,wing}
}

export function proposeOffensive(b:Basin,v:RivalView,trial?:Objectives){
  if(trial){
    v.siege!.eyes=true
    v.siege!.remembrance=true
  }
  const proposed=offer(b,v,trial)?.view
  if(proposed)v.offensive=proposed
  else delete v.offensive
}

const life=({slot,serial}:Life)=>({slot,serial})
function wingOrder(b:Basin,op:Operation){
  const q=b.teams[0].squads[op.wing.group-1]
  return q?.ordered===op.wing.ordered&&q.captain===op.captain.slot?q:undefined
}
function release(b:Basin,o:Offensive,op:Operation,status:Offensive['wing']){
  const q=wingOrder(b,op)
  if(q)b.journey!.banners!.resumeOrder(q)
  o.wing=status
  delete o.detachment
}
function finish(b:Basin,o:Offensive,op:Operation,cancel=false){
  if(wingOrder(b,op))release(b,o,op,'return')
  delete o.detachment
  o.phase='ended'
  o.ended=b.game.tick
  o.result=cancel?'cancelled':o.mainTaken&&o.flankTaken?'victory':o.mainTaken||o.flankTaken?'partial':'defeat'
  offensiveReport(b,o,'end')
  b.journey!.banners!.refresh()
}

export function recallOffensive(b:Basin){
  const j=b.journey!,v=j.conquest?.rival,o=v?.offensive,op=j.operation
  if(!v||o?.phase!=='active'||!op)return false
  if(v.siege?.active?.ordered===op.siege)orderSiege(b,{action:'recallSiege'})
  const g=v.siege?.occupation
  if(g&&g.town===o.flank&&g.at>=o.started!&&!g.outcome)orderSiege(b,{action:'recallGuard',at:g.at})
  finish(b,o,op,true)
  return true
}

export function orderOffensive(b:Basin,order:OffensiveOrder){
  const j=b.journey!,v=j.conquest?.rival,o=v?.offensive,plan=order.plan
  if(!v||!o||o.main!==order.main||o.flank!==order.flank)return false
  if(plan==='cancel'){
    if(o.phase==='ended'&&!o.trial){
      // A dismissed report must vanish even if the enemy is still marching.
      if(j.operation?.reserve)j.operation.dismissed=o
      delete v.offensive
      return true
    }
    return recallOffensive(b)
  }
  if(plan!=='screen'&&plan!=='reinforce')return false
  if(o.phase==='active'){
    const op=j.operation
    if(!op||!wingOrder(b,op)||plan===o.plan||o.relief==='arrived'||o.relief==='repelled')return false
    o.plan=plan
    op.joined=false
    if(o.trial&&plan==='reinforce'&&op.elapsed<6*60)op.approach=upstream(b,o.main)
    offensiveReport(b,o,'redirect')
    steerWing(b,o,op)
    return true
  }
  if(o.phase!=='ready'||j.operation?.reserve)return false
  // Deaths, recalls and new duties can change the selection between
  // the periodic preview and the click. Recheck before moving either wing.
  if(v.siege?.active)return false
  inspectSiege(b,v)
  const ready=offer(b,v,o.trial?o:undefined)
  if(!ready||ready.view.reason||ready.view.main!==o.main||ready.view.flank!==o.flank||
    ready.view.supportColor!==o.supportColor)return false
  if(!orderSiege(b,{action:'siege',town:o.flank,wait:false},ready.view.leadCount))return false
  // Siege inspection excludes every soldier belonging to another company.
  const head=ready.wing[0],group=b.teams[0].squads.indexOf(null)+1
  const screen=interception(b,o)
  const wing=sendDetachment(b,0,group,ready.wing,screen,head.slot)
  const main=b.units(0).filter(u=>mobile(b,u)).map(life)
  const op:Operation=j.operation={wing,main,screen,captain:life(head),siege:v.siege!.active!.ordered,
    updated:b.game.tick,elapsed:0}
  Object.assign(o,ready.view,{phase:'active',started:b.game.tick,plan,wing:'march',mainCount:main.length,detachment:wing})
  // Iris can cross upstream and hit the defenders from the north
  // instead of meeting relief head-on.
  if(o.trial)op.approach=upstream(b,o.main)
  steerWing(b,o,op)
  offensiveReport(b,o,'launch')
  j.banners!.refresh()
  return true
}

function steerWing(b:Basin,o:Offensive,op:Operation){
  const q=wingOrder(b,op),now=b.game.tick,roster=b.units(0)
  const ranks=op.wing.ranks.map(m=>roster[m.slot]).filter((u,i)=>u.hp&&u.serial===op.wing.ranks[i].serial&&u.group===op.wing.group)
  o.supportCount=ranks.length
  if(!q||!ranks.length){
    if(!ranks.length&&!op.wing.ranks.some(m=>roster[m.slot].serial===m.serial&&roster[m.slot].hp)){
      o.wing='lost'
      offensiveReport(b,o,'lost')
    }else o.wing='overridden'
    delete o.detachment
    if(q)release(b,o,op,o.wing)
    return
  }
  const captain=roster[op.captain.slot]
  if(!captain.hp||captain.serial!==op.captain.serial){
    // Let the ordinary banner recovery decide who, if anyone, inherits.
    const company=b.journey!.legion.view?.companies?.find(c=>c.color===o.supportColor)
    const heir=company?.captain
    if(heir&&ranks.some(u=>u.serial===heir.serial&&u.slot===heir.slot)){
      op.captain=life(heir)
      q.captain=heir.slot
      o.support=heir.name
    }else if(company?.fallen&&now-company.fallen.at<5*60)return
    else{release(b,o,op,'return');return}
  }else if(captain.group!==op.wing.group){release(b,o,op,'overridden');return}
  const town=b.frontier!.towns[o.main]
  const hero=b.game.heroes[0]
  // When the siege train reaches its wall first, screen the road to the
  // exposed captain. This decision uses only friendly positions.
  if(!op.north&&o.plan==='screen'&&!op.observed&&op.elapsed>6*60&&
    dist2(hero,town)>900**2&&b.journey!.conquest!.rival!.siege?.active?.phase!=='waiting'){
    op.screen=interception(b,o,o.flank)
    op.north=true
  }
  const screening=o.plan==='screen'&&o.relief!=='arrived'&&o.relief!=='repelled'&&
    (op.elapsed<32*60||op.observed&&op.elapsed-(op.contact??0)<6*60)
  o.screening=!!screening
  if(op.approach&&(screening||dist2(q.center,op.approach)<260**2||op.elapsed>15*60))delete op.approach
  // If the main army is still approaching, meet it on the near side.
  // A small reinforcement company should not storm a full garrison alone.
  const waiting=!op.joined&&hero.hp&&dist2(hero,town)>270**2
  const rally=waiting?ground(b,{x:hero.x+(town.x-hero.x)*.1,y:hero.y+(town.y-hero.y)*.1}):town
  const target=screening?op.observed??op.screen:op.approach??rally
  const site=screening||op.approach||waiting?-1:town.site
  const mission=site>=0&&town.owner!==0?'attack':'guard'
  if(dist2(q,target)>48**2||q.site!==site||q.mission!==mission){
    Object.assign(q,{x:target.x,y:target.y,site,mission,changed:now,state:'march'})
  }
  const near=ranks.filter(u=>dist2(u,target)<260**2)
  o.wing=q.state==='combat'?'engaged':near.length>=ranks.length/2?'holding':'march'
  if(!screening&&!op.approach&&dist2(hero,town)<500**2){
    // Count each original soldier once as the column arrives in waves.
    const arrivals=op.arrivals??=[]
    for(const u of near)if(!arrivals.includes(u.slot))arrivals.push(u.slot)
    if(op.joined||near.length>=Math.min(4,ranks.length)){
      o.joined=arrivals.length
      if(!op.joined)offensiveReport(b,o,'joined')
      op.joined=true
    }
  }
}

export function advanceOffensive(b:Basin,v:RivalView){
  const j=b.journey!,op=j.operation,o=v.offensive??op?.dismissed,now=b.game.tick
  if(op&&o&&(o.phase==='active'||op.reserve)){
    op.elapsed+=Math.min(6,now-op.updated)
    op.updated=now
    advanceRelief(b,v,o,op)
    if(o.phase!=='active'){
      if(!op.reserve)delete j.operation
      return
    }
    if(o.wing!=='overridden'&&o.wing!=='lost'&&o.wing!=='return')steerWing(b,o,op)
    const s=v.siege!,d=s.active?.ordered===op.siege?s.active:undefined
    const occupation=s.occupation?.town===o.flank&&s.occupation.at>=o.started!?s.occupation:undefined
    if(d){o.lead=d.name;o.leadCount=d.left}
    else{
      o.flankEnded=true
      if(occupation)o.leadCount=occupation.left
      else if(s.last?.town===o.flank)o.leadCount=s.last.left
    }
    const main=b.frontier!.towns[o.main],flank=b.frontier!.towns[o.flank],roster=b.units(0)
    o.mainCount=op.main.filter(m=>roster[m.slot].hp&&roster[m.slot].serial===m.serial).length
    o.flankTaken=holdsTown(b,flank)
    if(holdsTown(b,main)&&!o.mainTaken)offensiveReport(b,o,'flag')
    o.mainTaken=holdsTown(b,main)
    const fighting=(op.reserve&&!op.reserve.arrived)||op.elapsed-(op.reserve?.lastBattle??-Infinity)<2*60||
      b.units(1).some(u=>u.hp&&!u.captive&&((o.mainTaken&&dist2(main,u)<300**2)||(o.flankTaken&&dist2(flank,u)<300**2)))
    if(fighting)op.settled=undefined
    else op.settled??=op.elapsed
    const quiet=op.elapsed-(op.settled??op.elapsed)
    if(o.mainCount<=op.main.length*.2&&!o.mainTaken)op.broken??=op.elapsed
    else delete op.broken
    const routed=op.broken!==undefined&&op.elapsed-op.broken>10*60&&dist2(b.game.heroes[0],main)>540**2
    if(o.flankEnded&&(o.mainTaken&&quiet>=4*60||routed||!o.mainCount&&!b.game.heroes[0].hp||op.elapsed>=180*60&&quiet>=10*60))
      finish(b,o,op)
    return
  }
  if(op&&!op.reserve)delete j.operation
  if(!v.trial&&(!o||o.phase==='ready')&&now%60===0)proposeOffensive(b,v)
}
