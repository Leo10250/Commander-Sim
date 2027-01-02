import type { Infantry } from './army'
import type { Basin } from './basin'
import { holdsTown } from './captainFront'
import { TYPES } from './content'
import { fieldCompany, musterAtFlag } from './enemyCompanies'
import { rivalStation } from './initiativeTypes'
import { dist2 } from './model'
import { readyWing } from './offensive'
import { ground } from './raids'
import type { InvasionReport } from './rivalCampaign'
import type { RivalView } from './rivalEconomy'
import { freeForRoad, sendDetachment } from './roadVigil'
import { disband } from './squads'

type Column=ReturnType<typeof sendDetachment>
type Life=Column['ranks'][number]
type Result='held'|'retaken'|'broken'|'withdraw'
type Phase='rally'|'march'|'battle'|Result
export type Tide={
  trial?:boolean;phase:Phase;towns:[number,number];base:number;target?:number
  captain?:string;support?:string;supportColor?:number;supportCount:number;post?:number
  guards:[number,number];veterans:number;recruits:number;count:number;cost:number
  since:number;ended?:number;blocked?:'food'|'base'|'ranks';ordered?:boolean;detachment?:Column
  scouts:[number|null,number|null];regrouped?:number;standard?:number
}
export type TideReport=Pick<Tide,'base'|'captain'|'support'|'veterans'|'recruits'|'count'|'cost'|'blocked'>&{
  kind:'tide';town:number;event:Phase|'post'|'follow'|'draft'|'scouted'|'regroup'
}

// Only the muster totals reach the journal. The roll, scouts and squad
// identities stay in the save alongside the actual troops.
export type Recovery={
  updated:number;elapsed:number;column:Column;scouts:Column[];levy:Life[]
  ready:number;firstDraft?:boolean;probed?:boolean;heroSeen?:number
}
const life=({slot,serial}:Life)=>({slot,serial})
const same=(a:Life,b:Life)=>a.serial===b.serial&&a.slot===b.slot
const owns=(b:Basin,d:Column,side:0|1=1)=>{
  const q=b.teams[side].squads[d.group-1]
  return q?.ordered===d.ordered?q:undefined
}
function report(b:Basin,t:Tide,event:TideReport['event'],town=t.target??t.base){
  const {base,captain,support,veterans,recruits,count,cost,blocked}=t
  b.journey!.report({kind:'tide',event,town,base,captain,support,veterans,recruits,count,cost,blocked})
}

function support(b:Basin,t:Tide){
  const companies=b.journey!.legion.view?.companies??[]
  if(t.detachment){
    const d=t.detachment,q=owns(b,d,0),roster=b.units(0)
    const c=companies.find(c=>c.color===t.supportColor)
    const row=d.ranks.map(m=>roster[m.slot]).filter((u,i)=>same(d.ranks[i],u)&&u.hp&&u.group===d.group)
    if(q&&q.mission==='guard'&&q.captain!==undefined&&row.length){
      if(c?.captain&&row.some(u=>same(c.captain!,u))){
        q.captain=c.captain.slot
        t.support=c.captain.name
      }
      t.supportCount=row.length
      return row
    }
    // A direct map order belongs to the player even if it reused the slot.
    delete t.detachment
    delete t.post
  }
  const candidate=companies.filter(c=>!c.primary&&c.captain)
    .map(c=>({c,row:readyWing(b,c)})).sort((a,z)=>z.row.length-a.row.length)[0]
  const row=b.teams[0].squads.includes(null)?candidate?.row??[]:[]
  t.supportCount=row.length
  t.support=row.length?candidate.c.captain!.name:undefined
  t.supportColor=row.length?candidate.c.color:undefined
  return row
}

function recall(b:Basin,t:Tide){
  const q=t.detachment&&owns(b,t.detachment,0)
  if(q&&q.captain!==undefined)b.journey!.banners!.resumeOrder(q)
  delete t.detachment
  delete t.post
}

export function orderTide(b:Basin,town:number){
  const t=b.journey?.conquest?.rival?.tide
  if(!t||t.ended!==undefined||town!==-1&&!t.towns.includes(town))return false
  const row=support(b,t)
  if(town===-1){
    recall(b,t)
    if(t.ordered&&t.support)report(b,t,'follow')
  }else{
    const target=b.frontier!.towns[town]
    if(!row.length||!holdsTown(b,target)||t.post===town)return false
    const q=t.detachment&&owns(b,t.detachment,0)
    if(q)Object.assign(q,{x:target.x,y:target.y,changed:b.game.tick,state:'march'})
    else t.detachment=sendDetachment(b,0,b.teams[0].squads.indexOf(null)+1,row,target,row[0].slot)
    t.post=town
    report(b,t,'post',town)
  }
  t.ordered=true
  b.journey!.banners!.refresh()
  return true
}

// After losing a flag the player can use the same rally order as on
// the campaign map. Existing sentries and other missions keep their posts.
export function regroupAtFlag(b:Basin,id:number){
  const j=b.journey!,army=j.banners!,t=j.conquest?.rival?.tide,flag=b.frontier!.towns[id]
  if(t?.phase!=='retaken'||t.regrouped!==undefined||!t.towns.includes(id)||id===t.target||
    !holdsTown(b,flag)||flag.orcs||j.unliving.occupied(flag)||b.frontier!.towns[t.target!].owner!==1)return false
  if(!army.order({action:'rally',point:flag}))return false
  const row=b.units(0).filter(u=>freeForRoad(b,u,true)&&!u.guard&&!army.stationed(u)&&
    !b.frontier!.view.comrades?.[u.slot]&&u.slot!==b.game.heroes[0].slot)
  const width=Math.ceil(Math.sqrt(row.length))
  for(const [i,u] of row.entries())army.tactics.holdAt(u,ground(b,{
    x:flag.x+(i%width-(width-1)/2)*31,y:flag.y+(Math.floor(i/width)-(width-1)/2)*31}))
  t.regrouped=id
  report(b,t,'regroup',id)
  return true
}

function observe(b:Basin,t:Tide){
  const friendly=b.units(0),hero=b.game.heroes[0],sight=b.survey[1]
  for(const i of [0,1] as const){
    const flag=b.frontier!.towns[t.towns[i]]
    const men=friendly.filter(u=>u.hp&&!u.captive&&dist2(u,flag)<470**2)
    t.guards[i]=men.length
    if(t.phase!=='rally'||!sight.live(flag))continue
    const first=t.scouts[i]===null
    t.scouts[i]=men.filter(u=>sight.live(u)).length
    const op=b.journey!.recovery!
    if(hero.hp&&sight.live(hero)&&dist2(hero,flag)<470**2)op.heroSeen=flag.id
    else if(op.heroSeen===flag.id)delete op.heroSeen
    if(first)report(b,t,'scouted',flag.id)
  }
}

export function beginTide(b:Basin,v:RivalView,towns:[number,number],trial=false){
  const j=b.journey!,all=b.frontier!.towns,team=b.teams[1],now=b.game.tick
  if(team.squads[2]||v.launching||j.recovery)return
  const distance=(u:Infantry)=>Math.min(...towns.map(id=>dist2(u,all[id])))
  const base=v.sources.filter(s=>s.held&&s.known).map(s=>all[s.town])
    .filter(p=>p.owner===1&&!p.orcs&&!p.danger&&!j.unliving.occupied(p))
    .sort((p,z)=>dist2(p,all[towns[0]])-dist2(z,all[towns[0]]))[0]
  if(!base)return
  const available=b.units(1).filter(u=>freeForRoad(b,u,true)&&!rivalStation(b,u)&&u.slot!==b.game.heroes[1].slot)
  const limit=Math.max(0,Math.min(100,available.length-v.reserve))
  const row=available.filter(u=>!u.guard).sort((u,w)=>distance(u)-distance(w)).slice(0,limit)
  if(!row.length)return
  const company=fieldCompany(b,v,base.id,row)
  const officer=company?.captain&&row.find(u=>same(company.captain!,u))
  const column=sendDetachment(b,1,3,row,base,officer?.slot)
  const t:Tide=v.tide={trial,phase:'rally',towns,base:base.id,since:now,guards:[0,0],scouts:[null,null],
    standard:company?.color,captain:officer?company?.captain?.name:undefined,supportCount:0,veterans:0,recruits:0,count:0,cost:0}
  const op:Recovery=j.recovery={column,updated:now,elapsed:0,scouts:[],levy:[],
    ready:trial?28*60:Math.max(42*60,v.next-now+5*60)}
  v.launching=true
  support(b,t)
  if(b.game.partner)b.game.withPartner(()=>support(b,t))
  observe(b,t)
  gathered(b,t,op)
  report(b,t,'rally')
}

// Only volunteers actually paid for and raised at this rally town may
// join the survivors. A replacement in a dead veteran's slot is a recruit.
export function reinforceTide(b:Basin,u:Infantry,town:number){
  const t=b.journey?.conquest?.rival?.tide,op=b.journey?.recovery
  if(!op||t?.phase!=='rally'||t.base!==town||!freeForRoad(b,u,true))return
  const q=owns(b,op.column)
  if(!q)return
  u.group=3
  op.levy.push(life(u))
  q.start++
}

function gathered(b:Basin,t:Tide,op:Recovery){
  const town=b.frontier!.towns[t.base],roster=b.units(1)
  const present=(m:Life)=>{
    const u=roster[m.slot]
    return same(m,u)&&u.hp&&u.group===3&&dist2(u,town)<425**2
  }
  const veterans=op.column.ranks.filter(present),levy=op.levy.filter(present)
  t.veterans=veterans.length
  t.recruits=levy.length
  t.count=t.veterans+t.recruits
  t.cost=Math.ceil(t.count/8)
  return [...veterans,...levy].map(m=>roster[m.slot])
}

// Scout after the retreat so a feint, a new posting or an ambush can
// change the picture. Only the last visible strength informs the choice.
function recon(b:Basin,t:Tide,op:Recovery,row:Infantry[]){
  op.probed=true
  const team=b.teams[1],j=b.journey!,all=b.frontier!.towns
  for(const id of t.towns){
    const group=team.squads.indexOf(null)+1
    if(group<1||group>2||row.length<16)break
    const riders=row.filter(u=>TYPES[u.kind].job==='raid'&&!j.enemyCompanies?.some(c=>c.captain&&same(c.captain,u)))
      .sort((u,w)=>dist2(u,all[id])-dist2(w,all[id])).slice(0,2)
    if(!riders.length)break
    for(const u of riders)row.splice(row.indexOf(u),1)
    // Stop on the approaches. Riding onto an undefended flag would
    // capture it before the commander could even act on the report.
    const town=all[id],base=all[t.base],fraction=330/Math.max(330,Math.sqrt(dist2(town,base)))
    const lookout=ground(b,{x:town.x+(base.x-town.x)*fraction,y:town.y+(base.y-town.y)*fraction})
    const d=sendDetachment(b,1,group,riders,lookout)
    team.squads[group-1]!.scout=true
    op.scouts.push(d)
  }
}

function recallScouts(b:Basin,op:Recovery){
  for(const d of op.scouts)if(owns(b,d))disband(b,1,d.group)
}

export function finishTide(b:Basin,v:RivalView,result:Result){
  const j=b.journey!,t=v.tide!,op=j.recovery!
  if(t.phase==='rally'){
    recallScouts(b,op)
    if(owns(b,op.column))disband(b,1,3)
  }
  t.phase=result
  t.ended=t.since=b.game.tick
  v.launching=false
  recall(b,t)
  if(b.game.partner)b.game.withPartner(()=>recall(b,t))
  observe(b,t)
  report(b,t,result)
  delete j.recovery
}

// A pair of real losses is the trigger in Solo. Older rehearsals keep
// their own stopping points. A reconquest must precede another rally.
export function advanceTide(b:Basin,v:RivalView,invasion?:InvasionReport){
  const j=b.journey!,now=b.game.tick,all=b.frontier!.towns
  if(!j.recovery){
    if(v.trial||invasion||v.offensive?.phase==='active'||j.operation?.reserve||now%60||j.partnerCommitted||v.siege?.occupation?.counter&&!v.siege.occupation.outcome)return
    const lost=v.sources.filter(s=>s.lostAt!==undefined&&s.lostAt>(v.tide?.ended??-1)&&now-s.lostAt<180*60&&all[s.town].owner===0)
      .sort((a,z)=>z.lostAt!-a.lostAt!)
    if(lost.length>=2)beginTide(b,v,[lost[0].town,lost[1].town])
    return
  }
  const op=j.recovery,t=v.tide!
  op.elapsed+=Math.min(6,now-op.updated)
  op.updated=now
  if(now%30===0){
    support(b,t)
    if(b.game.partner)b.game.withPartner(()=>support(b,t))
    observe(b,t)
  }
  const c=j.enemyCompanies?.find(c=>c.color===t.standard)
  const leader=c?.captain&&b.units(1)[c.captain.slot]
  const q=owns(b,op.column)
  if(q&&c?.captain&&leader?.hp&&same(leader,c.captain)&&leader.group===3){
    t.captain=c.captain.name
    q.captain=leader.slot
  }
  if(t.phase!=='rally'){
    if(!invasion?.counter)return
    t.count=invasion.count
    if(t.phase==='march'&&invasion.stage==='battle'){
      t.phase='battle'
      t.since=now
      report(b,t,'battle')
    }
    return
  }
  const base=all[t.base]
  if(base.owner!==1||base.orcs||j.unliving.occupied(base)||b.game.exposed[1]){
    t.blocked='base'
    return finishTide(b,v,'broken')
  }
  const row=gathered(b,t,op)
  if(!op.probed&&op.elapsed>=op.ready-20*60)recon(b,t,op,row)
  if(t.recruits&&!op.firstDraft){
    op.firstDraft=true
    report(b,t,'draft')
  }
  const source=v.sources.find(s=>s.town===t.base)
  t.blocked=base.danger||!source?.held||source.alert==='settling'?'base':t.count<12?'ranks':v.food<t.cost?'food':undefined
  if(!q||op.elapsed>op.ready+75*60)return finishTide(b,v,'broken')
  if(op.elapsed<op.ready||t.blocked||j.afterlife.moon)return
  const score=(id:number)=>{
    const index=t.towns.indexOf(id)
    // When a scout never arrived, estimate a small occupation force.
    return (t.scouts[index]??20)+(op.heroSeen===id?8:0)+Math.sqrt(dist2(base,all[id]))/850
  }
  const target=t.towns.filter(id=>all[id].owner===0&&!all[id].orcs&&!j.unliving.occupied(all[id]))
    .sort((a,z)=>score(a)-score(z))[0]
  if(target===undefined)return finishTide(b,v,'withdraw')
  recallScouts(b,op)
  for(const u of b.units(1))if(u.group===3&&!row.includes(u))u.group=0
  if(leader&&row.includes(leader))musterAtFlag(b,3,leader,row)
  else {delete q.captain;delete t.captain}
  if(c)c.assignment={id:now,town:target}
  const flag=all[target]
  Object.assign(q,{x:flag.x,y:flag.y,site:flag.site,mission:flag.site>=0?'attack':'guard',changed:now,
    state:'march',start:row.length,left:row.length})
  v.food-=t.cost
  t.phase='march'
  t.since=now
  t.target=target
  report(b,t,'march')
  return {q,row,flag}
}
