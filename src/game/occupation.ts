import type { Basin } from './basin'
import { holdsTown } from './captainFront'
import type { SiegeSortie } from './captainSiege'
import { companyOf, companyVictory, enlist, type MilitaryCompany } from './companies'
import { machine, TYPES, type Dispatch } from './content'
import { advanceCounter, beginCounter, endCounter, type Counterattack } from './counterattack'
import { volunteer } from './frontierRule'
import { battleRecord } from './enemyCompanies'
import { dist2 } from './model'
import type { RivalView } from './rivalEconomy'
import { sendDetachment } from './roadVigil'

type Column=ReturnType<typeof sendDetachment>
type Outcome='held'|'lost'|'secured'|'withdrew'
type Event=Outcome|'post'|'sent'|'cut'|'arrived'|'repaired'|'warning'|'attack'|'recall'
export type OccupationReport={
  kind:'occupation';event:Event;town:number;home:number;name:string;color:number
  survivors:number;sent:number;joined:number;left:number;resident?:string;rival?:string;firstSeen?:string;recalled?:boolean
}
export type Occupation=Column&Omit<OccupationReport,'kind'|'event'>&{
  at:number;updated:number;elapsed:number;relief?:Column;counter?:Counterattack
  next:number;delivered?:number;cut?:boolean
  fort?:number;work:number;repaired?:boolean;engaged?:boolean;outcome?:Outcome;ended?:number
}

function report(b:Basin,o:Occupation,event:Event){
  const {town,home,name,color,survivors,sent,joined,left,resident,rival,firstSeen,recalled}=o
  b.journey!.report({kind:'occupation',event,town,home,name,color,survivors,sent,joined,left,resident,rival,firstSeen,recalled})
}

function command(b:Basin,d:Column){
  const q=b.teams[0].squads[d.group-1]
  if(q?.ordered===d.ordered&&q.mission==='guard')return q
}

function ranks(b:Basin,d:Column){
  const row=b.units(0)
  return d.ranks.map(m=>row[m.slot]).filter((u,i)=>u.hp&&u.serial===d.ranks[i].serial&&u.group===d.group)
}

export function beginOccupation(b:Basin,v:RivalView,d:SiegeSortie,q:Dispatch){
  const s=v.siege!,j=b.journey!,c=j.legion.view?.companies?.find(c=>c.primary)
  if(v.trial&&!s.price&&!v.offensive?.trial||!c?.captain||c.captain.slot!==d.slot||c.captain.serial!==d.serial)return false
  const town=b.frontier!.towns[d.town],now=b.game.tick
  const survivors=ranks(b,d).filter(u=>!machine(u.kind)).length
  const fort=b.buildings.find(p=>p.site===town.site&&p.owner===0&&!p.vacant&&p.hp<p.max&&
    ['bastion','fort','castle','gate'].includes(p.kind))
  // Keep the original squad and its suspended orders. A fresh order ID
  // separates losses in the defense from the roll of the first assault.
  Object.assign(q,{x:town.x,y:town.y,mission:'guard',site:-1,post:-1,state:'march',ordered:now,changed:now})
  // The same reserve cannot march in two different counterattacks.
  const counter=v.offensive?.phase==='active'?undefined:beginCounter(b,v,d.town)
  const watch=j.enemyCompanies?.find(c=>c.color===0)
  const known=counter?.standard===undefined||v.companies?.some(f=>f.captain?.serial===counter.serial)
  if(watch&&watch.home===d.town)battleRecord(b,watch,d.town,false,true)
  s.occupation={town:d.town,home:c.home,color:c.color,name:d.name,at:now,updated:now,elapsed:0,group:d.group,
    ordered:now,ranks:d.ranks,survivors,left:survivors,joined:0,sent:0,next:9*60,work:0,fort:fort?.serial,
    resident:town.life?.residents[0]?.name,counter,rival:known?counter?.name:undefined}
  return true
}

function release(b:Basin,o:Occupation){
  for(const d of [o,o.relief]){
    const q=d&&command(b,d)
    if(q)b.journey!.banners!.resumeOrder(q)
  }
  delete o.relief
}

// Recalling the company does not cancel an enemy order.
export function recallGuard(b:Basin,v:RivalView,at:number){
  const o=v.siege?.occupation
  if(!o||o.at!==at||o.outcome||o.recalled)return false
  release(b,o)
  o.recalled=true
  report(b,o,'recall')
  return true
}

function dispatch(b:Basin,o:Occupation){
  const j=b.journey!,towns=b.frontier!.towns,t=towns[o.home],group=b.teams[0].squads.indexOf(null)+1
  if(!group||!t||t.danger||!j.opening!.construction.held(t))return
  const row=[]
  // One emergency class, paid out of the home population and ordinary
  // enlistment capacity. Home guards and earlier orders are untouched.
  const roles=['shield','archer','healer','pike','archer','knight','archer','shield'] as const
  for(const kind of roles.slice(0,Math.max(0,24-o.survivors))){
    if(t.population<=8)break
    const u=volunteer(b,t,0,true)
    if(!u)break
    b.train(u,kind)
    u.trained=true
    j.legion.enlist(u,t)
    j.banners!.post(u,t.id)
    t.population--
    t.recruits++
    t.enlisted=b.game.tick
    row.push(u)
  }
  if(!row.length)return
  o.relief=sendDetachment(b,0,group,row,towns[o.town])
  o.sent=row.length
  report(b,o,'sent')
}

function reinforce(b:Basin,o:Occupation,c:MilitaryCompany,q:Dispatch){
  const town=b.frontier!.towns[o.town],d=o.relief!,convoy=command(b,d)
  const row=convoy?ranks(b,d):[]
  for(const u of row){
    if(dist2(u,town)>190**2)continue
    const prior=companyOf(b.journey!.legion.view,u)
    if(prior&&prior!==c)continue
    if(!prior)enlist(b,c,u)
    u.group=o.group
    q.start++
    o.ranks.push({slot:u.slot,serial:u.serial})
    o.joined++
    o.left++
    if(o.delivered!==undefined)continue
    o.delivered=o.elapsed
    // The first pack through the gate treats living wounded on the spot.
    for(const a of ranks(b,o))if(!machine(a.kind)&&dist2(a,town)<260**2)
      a.hp+=Math.min(Math.max(0,TYPES[a.kind].hp-a.hp),TYPES[a.kind].hp*.5)
  }
  if(row.some(u=>u.group===d.group)&&o.elapsed<60*60)return
  if(convoy)b.journey!.banners!.resumeOrder(convoy)
  delete o.relief
  if(!o.joined)o.cut=true
  report(b,o,o.cut?'cut':'arrived')
}

function rebuild(b:Basin,o:Occupation,dt:number){
  if(o.fort===undefined||o.repaired||!o.delivered)return
  const fort=b.buildings.find(p=>p.serial===o.fort&&p.owner===0)
  if(!fort||fort.hp===fort.max){delete o.fort;return}
  // Timber can be cut in the village during an alarm. The crew still
  // needs a safe opening to install it at the actual breach.
  if(o.work<12*60)o.work+=dt
  if(o.work>=12*60&&!fort.clear&&b.land.restoreStrongpoint(fort)){
    o.repaired=true
    report(b,o,'repaired')
  }
}

function finish(b:Basin,v:RivalView,o:Occupation,result:Outcome){
  o.outcome=result
  o.ended=b.game.tick
  if(o.counter){
    const company=b.journey!.enemyCompanies?.find(c=>c.line.some(p=>p.serial===o.counter!.serial))
    if(company&&o.engaged)battleRecord(b,company,o.town,result==='lost',true)
    endCounter(b,v,o.counter)
  }
  if(result==='held'&&o.engaged)companyVictory(b,'defense',o.town,b.frontier!.towns[o.town])
  release(b,o)
  report(b,o,result)
  b.journey!.banners!.refresh()
}

export function advanceOccupation(b:Basin,v:RivalView,o:Occupation){
  const town=b.frontier!.towns[o.town],site=b.sites[town.site],r=o.counter
  // The levy updates periodically. Time spent in the pass freezes field orders.
  const dt=Math.min(6,b.game.tick-o.updated)
  o.updated=b.game.tick
  o.elapsed+=dt
  const q=command(b,o),c=b.journey!.legion.view?.companies?.find(c=>c.color===o.color)
  if(!o.recalled&&q)o.left=ranks(b,o).filter(u=>!machine(u.kind)).length
  if(site.owner!==0||!holdsTown(b,town)||town.orcs||b.journey!.unliving.occupied(town))return finish(b,v,o,'lost')
  if(!o.recalled&&(!q||!c))recallGuard(b,v,o.at)
  if(!o.recalled&&q&&c){
    if(o.elapsed>=5*60&&o.elapsed-dt<5*60)report(b,o,'post')
    if(!o.sent&&o.elapsed>=o.next&&o.elapsed<=30*60){
      o.next+=3*60
      dispatch(b,o)
    }
    if(o.relief)reinforce(b,o,c,q)
  }
  rebuild(b,o,dt)
  if(!r){
    // A fresh garrison stays until the siege it was warned about ends.
    const tide=v.tide
    if(!o.recalled&&tide&&!tide.ended&&tide.towns.includes(o.town)&&
      (tide.target===undefined||tide.target===o.town))return
    if(o.recalled||o.elapsed>=65*60)finish(b,v,o,'secured')
    return
  }
  const phase=r.phase
  advanceCounter(b,v,r,o.elapsed)
  if(r.seen!==undefined){
    o.firstSeen??=r.name
    o.rival=r.name
  }else if(r.predecessor)delete o.rival
  if(r.phase==='march'&&phase==='muster')report(b,o,'warning')
  if(r.phase==='battle'&&phase!==r.phase){
    o.engaged=true
    report(b,o,'attack')
  }
  if(r.phase==='repelled'||r.phase==='withdraw'||r.phase==='taken')
    finish(b,v,o,r.phase==='taken'?'lost':r.phase==='repelled'?'held':'withdrew')
}
