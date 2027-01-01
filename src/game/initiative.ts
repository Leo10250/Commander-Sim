import type { Basin } from './basin'
import type { BannerOrder } from './bannerRules'
import { advanceSupport } from './armySupport'
import { TYPES } from './content'
import type { RivalView } from './rivalEconomy'
import type { Initiative, InitiativeReport, Response, ResponseEvent, ResponseOption, ResponseReason } from './initiativeTypes'
import { dist2, type Side, type Vec } from './model'
import { waypoint } from './map'
import { freeForRoad, sendDetachment } from './roadVigil'
import { disband } from './squads'
import { rivalOptions } from './rivalRelief'

const xy=({x,y}:Vec)=>({x,y})
const distance=(a:Vec,b:Vec)=>Math.sqrt(dist2(a,b))
const key=(r:Pick<Response,'side'|'crisis'|'town'|'wagon'>)=>[r.side,r.crisis,r.wagon??r.town].join('/')
const departure=(side:Side,home:number)=>side+'/post/'+home

export function enableInitiative(b:Basin,trial=false):Initiative{
  const v=b.journey!.conquest!.rival!
  const a:Initiative=v.initiative??={active:[],orders:{},history:[],cooldown:{}}
  if(trial)a.trial=true
  return a
}

// Journal entries are independent snapshots. Never publish a rival's real
// strength, destination changes or casualties beyond a scout's sight.
function record(b:Basin,a:Initiative,r:Omit<InitiativeReport,'kind'|'event'|'at'>,event:ResponseEvent,reason?:ResponseReason){
  const {side,home,town,name,role,crisis,sent,left,eta,foes,assisted}=r
  const e:InitiativeReport={kind:'initiative',event,at:b.game.tick,side,home,town,name,role,crisis,
    ...(side?{sent:0,left:0}:{sent,left,eta,foes,reason,assisted})}
  if(event==='missing')e.lastSeenAt=r.lastSeenAt
  if(!side&&r.reassigned)e.reassigned=r.reassigned
  a.history.push(e)
  if(a.history.length>36)a.history.shift()
  b.journey!.report(e)
}

function opposition(b:Basin,side:Side,p:Vec,range:number){
  const seen=b.survey[side],square=range**2
  const opponent=side?0:1
  const near=(u:Vec)=>dist2(u,p)<square&&seen.live(u)
  const hero=b.game.heroes[opponent]
  let n=Number(!!hero.hp&&!hero.back&&near(hero))
  for(const u of b.units(opponent))if(u.hp&&!u.captive&&!u.recovering&&near(u))n++
  for(const m of b.creatures)if(m.hp&&!m.militia?.friendly&&!m.hardware&&!m.divinity&&!m.citadel&&
    (m.kind==='invader'||m.kind==='chief'||m.kind==='raider'||m.kind==='zombie')&&near(m))n++
  return n
}

function localOptions(b:Basin,a:Initiative){
  const j=b.journey!,army=j.banners!,f=b.frontier!,towns=f.towns
  const options:ResponseOption[]=[]
  if(army.all||a.active.some(r=>!r.side))return options
  const roster=b.units(0),group=b.teams[0].squads.indexOf(null)+1
  const alarms=new Set(j.conquest!.fronts.map(c=>c.town))
  for(const p of f.horde?.packs??[])if(p.count)alarms.add(p.to)
  for(const post of army.posts){
    const home=post.town,t=towns[home],slot=post.captainSlot,name=post.captain
    if(!t||slot===undefined||!name||t.owner!==0)continue
    const order=a.orders[home]??'protect',captain=roster[slot]
    const block=order==='initiative'&&army.support?.blocks.find(q=>q.town===home&&!q.patrol)
    if(!alarms.size&&!block)continue
    const spare=army.surplus(post).map(i=>roster[i]).filter(u=>freeForRoad(b,u)&&!u.swing&&u.stun<=0&&dist2(u,t)<480**2)
    // The captain counts as one of the usual sentries. Leave a volunteer in
    // their place, even if some of the other soldiers are still walking home.
    const n=Math.min(16,post.stationed-(post.returning?.count??0)-post.guards,spare.length)
    const units=[captain,...spare.slice(0,Math.max(0,n-1))]
    const reason=order==='hold'?'orders':post.reason==='danger'||alarms.has(home)||t.danger?'home':
      !group||!freeForRoad(b,captain)||!army.stationed(captain)||dist2(t,captain)>480**2?'busy':n<4?'watch':undefined
    const offer=(town:number,target:Vec,crisis:'road'|'town')=>{
      const allies=roster.filter(u=>u.hp&&!u.captive&&!u.recovering&&!units.includes(u)&&dist2(u,target)<300**2).length
      options.push({side:0,name,home,town,crisis,units,order,target:xy(target),group,
        foes:opposition(b,0,target,450),allies,reason})
    }
    for(const id of alarms)if(id!==home&&towns[id]?.owner===0)offer(id,towns[id],'town')
    if(block)offer(home,block,'road')
  }
  return options
}

// Both kingdoms choose a single reachable incident and spend a real squad.
// Route via the same crossing used by marching troops, even in winter.
function choose(b:Basin,a:Initiative,options:ResponseOption[]){
  const now=b.game.tick
  if(!options.length||a.active.some(r=>r.side===options[0].side))return
  const choices=options.flatMap(o=>{
    const captain=o.units[0]
    if(!captain||a.cooldown[key(o)]>now||a.cooldown[departure(o.side,o.home)]>now)return []
    const via=waypoint(captain,o.target,b.freeze,b.journey?.walking?.breaches)
    const length=distance(captain,via)+distance(via,o.target)
    if(length>3000)return []
    const speed=o.units.reduce((sum,u)=>sum+u.speed,0)/o.units.length
    // A banner can sprint on open ground. Allow for gathering and slowing
    // down on approach, before combat breaks the formation.
    const eta=Math.ceil(1+length/Math.max(1,speed*1.8))
    const strength=o.units.length+o.allies
    const reason:ResponseReason|undefined=o.reason??(!o.group?'busy':o.units.length<4?'watch':
      eta>38?'late':o.foes>strength*1.8?'outnumbered':undefined)
    const priority=(o.crisis==='road'?60:0)+eta-Math.min(10,o.foes-o.allies)
    return [{o,reason,priority,eta}]
  }).sort((x,y)=>Number(!!x.reason)-Number(!!y.reason)||x.priority-y.priority)
  if(!choices.length)return
  const {o,reason,eta}=choices[0]
  const {side,home,town,crisis,name,target,units,group,wagon,foes}=o
  const captain=units[0],role=captain.kind
  if(reason){
    const reasonKey='decline/'+key(o)
    if(!side&&!(a.cooldown[reasonKey]>now)){
      record(b,a,{side,home,town,crisis,name,role,sent:0,left:0},'declined',reason)
      a.cooldown[reasonKey]=now+60*60
    }
    return
  }
  const squad=sendDetachment(b,side,group,units,target,captain.slot)
  const r:Response={side,home,town,crisis,name,role,slot:captain.slot,serial:captain.serial,...squad,
    phase:'march',point:xy(captain),target:xy(target),wagon,foes:foes||undefined,eta,sent:units.length,left:units.length}
  a.active.push(r)
  if(!side){
    record(b,a,r,'sent')
    const army=b.journey!.banners!
    army.refresh()
    if(crisis==='road')advanceSupport(b,army,true)
  }
}

function command(b:Basin,r:Response){
  const q=b.teams[r.side].squads[r.group-1]
  if(q?.ordered===r.ordered&&q.captain===r.slot&&q.mission==='guard')return q
}
function remove(a:Initiative,r:Response){
  const index=a.active.indexOf(r)
  if(index>=0)a.active.splice(index,1)
}

function finish(b:Basin,a:Initiative,r:Response,event:ResponseEvent,reason?:ResponseReason){
  const now=b.game.tick,q=command(b,r)
  if(!r.side){
    const roster=b.units(0)
    const alive=r.ranks.filter(m=>roster[m.slot].serial===m.serial&&roster[m.slot].hp>0&&!roster[m.slot].captive)
    r.left=alive.length
    r.reassigned=alive.filter(m=>!q||roster[m.slot].group!==r.group).length
  }
  if(!r.side||r.seen===now)record(b,a,r,event,reason)
  else if(r.seen!==undefined&&!r.missing){
    r.missing=true
    record(b,a,{...r,lastSeenAt:r.seen},'missing')
  }
  a.cooldown[key(r)]=now+30*60
  a.cooldown[departure(r.side,r.home)]=now+12*60
  if(q&&r.side){
    const t=b.frontier!.towns[r.home]
    if(t.owner===1&&r.left){
      r.phase='return'
      r.returning=now
      r.target=xy(t)
      Object.assign(q,r.target)
      return
    }
    disband(b,1,r.group)
  }
  remove(a,r)
  if(!r.side){
    const army=b.journey!.banners!
    if(q)army.resumeOrder(q)
    army.refresh()
    if(r.crisis==='road')advanceSupport(b,army,true)
  }
}

export function recallRelief(b:Basin,home?:number){
  const a=b.journey?.conquest?.rival?.initiative
  const r=a?.active.find(r=>!r.side&&(home===undefined||r.home===home))
  if(!a||!r)return false
  finish(b,a,r,command(b,r)?'recalled':'overridden')
  return true
}

export function orderInitiative(b:Basin,o:Extract<BannerOrder,{action:'stance'|'recallRelief'}>){
  const j=b.journey!,a=j.conquest?.rival?.initiative
  if(!a)return false
  if(o.action==='recallRelief')return recallRelief(b,o.town)
  if(!j.banners!.posts.some(p=>p.town===o.town&&p.captainSlot!==undefined))return false
  a.orders[o.town]=o.order
  if(o.order==='hold')recallRelief(b,o.town)
  a.next=b.game.tick
  j.banners!.refresh()
  return true
}

function track(b:Basin,a:Initiative,r:Response){
  const now=b.game.tick,roster=b.units(r.side),captain=roster[r.slot],q=command(b,r)
  const alive=r.ranks.filter(m=>roster[m.slot].serial===m.serial&&roster[m.slot].hp>0&&!roster[m.slot].captive)
  r.left=alive.length
  if(r.phase==='return'){
    if(!q||!r.left||dist2(q.center,r.target)<190**2||now-r.returning!>45*60||b.frontier!.towns[r.home].owner!==1){
      if(q)disband(b,1,r.group)
      remove(a,r)
    }
    return
  }
  const up=captain.serial===r.serial&&captain.hp>0&&!captain.captive&&!captain.recovering
  if(up)r.point=xy(captain)
  if(r.side){
    if(b.survey[0].live(r.point)){
      if(r.seen===undefined||r.missing)record(b,a,r,'sighted')
      r.seen=now
      r.lastSeen=xy(r.point)
      r.missing=false
    }else if(r.seen!==undefined&&!r.missing&&(now-r.seen>=60||!up||!q)){
      r.missing=true
      record(b,a,{...r,lastSeenAt:r.seen},'missing')
    }
  }
  if(!up)return finish(b,a,r,'wounded')
  if(!q||captain.group!==r.group)return finish(b,a,r,'overridden')
  const j=b.journey!,v=j.conquest!.rival!,f=b.frontier!,town=f.towns[r.town],home=f.towns[r.home]
  const wagon=r.wagon!==undefined?v.convoys?.find(c=>c.id===r.wagon):undefined
  if(town.owner!==r.side||r.crisis==='convoy'&&(!wagon||wagon.state==='lost'||wagon.state==='captured'))
    return finish(b,a,r,'lost')
  if(home.owner!==r.side||home.danger||!r.side&&j.conquest!.fronts.some(t=>t.town===r.home))
    return finish(b,a,r,'withdraw','home')
  if(wagon){
    r.target=xy(wagon)
    Object.assign(q,r.target)
  }
  const near=dist2(r.point,r.target)<400**2||dist2(q.center,r.target)<320**2
  const foes=opposition(b,r.side,r.target,420)
  r.foes=foes||undefined
  if(near&&(q.state==='combat'||foes>0&&dist2(r.point,r.target)<275**2)){
    r.lastContact=now
    if(r.contact===undefined){
      r.phase='battle'
      r.contact=now
      if(!r.side)record(b,a,r,'contact')
    }
    if(!r.side&&b.game.heroes[0].hp&&dist2(b.game.heroes[0],r.target)<425**2)r.assisted=true
  }
  const alarm=r.crisis==='town'&&(town.danger||!r.side&&j.conquest!.fronts.some(t=>t.town===r.town)||
    f.horde?.packs.some(p=>p.to===r.town&&p.count>0&&(!r.side||b.survey[1].live(p))))
  const safe=!alarm&&!foes&&(!wagon||wagon.state!=='contested')&&(near||r.crisis==='town')
  if(wagon?.state==='delivered'||safe&&now-(r.lastContact??r.ordered)>2*60)
    return finish(b,a,r,r.contact!==undefined||wagon?.state==='delivered'?'held':'withdraw','safe')
  if(near&&foes){
    const strength=roster.filter(u=>u.hp&&!u.recovering&&!u.captive&&dist2(u,r.target)<420**2).length
    if(r.warned===undefined&&r.contact!==undefined&&
       (r.left<r.sent*.65||foes>strength*1.4||captain.hp<TYPES[captain.kind].hp*.4)){
      r.warned=now
      if(!r.side)record(b,a,r,'danger')
    }
    if(r.warned!==undefined&&now-r.warned>3*60&&(r.left<=r.sent*.3||foes>strength*2))
      return finish(b,a,r,'withdraw','outnumbered')
  }
  if(now-r.ordered-(r.paused??0)>90*60)return finish(b,a,r,'withdraw','late')
}

export function advanceInitiative(b:Basin,v:RivalView){
  if(v.trial&&!v.initiative?.trial||!b.journey?.banners||!b.frontier)return
  const a=enableInitiative(b),now=b.game.tick
  // The pass advances the kingdom clock while overworld combat is suspended.
  // Preserve the squad order stamp and the remaining time on the march.
  if(a.updated!==undefined&&now-a.updated>60){
    const gap=now-a.updated
    for(const r of a.active){
      r.paused=(r.paused??0)+gap
      if(r.lastContact!==undefined)r.lastContact+=gap
      if(r.returning!==undefined)r.returning+=gap
    }
  }
  a.updated=now
  for(const r of [...a.active])track(b,a,r)
  if(a.next!==undefined&&now<a.next)return
  a.next=now+60
  for(const k in a.cooldown)if(a.cooldown[k]<=now)delete a.cooldown[k]
  choose(b,a,localOptions(b,a))
  choose(b,a,rivalOptions(b,v))
}
