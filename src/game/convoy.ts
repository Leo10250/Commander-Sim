import type { Infantry } from './army'
import type { Basin } from './basin'
import { machine, TYPES, type Dispatch, type Kind } from './content'
import { ESCORT_FEE, ESCORT_SHARE, PASS_MEETING_RADIUS, escortPercent, recordEscort, type EscortProgress } from './escortPay'
import { linkRoad, roadPoint } from './kingsRoad'
import { CAMPS, dist2, foe, type Side, type Vec } from './model'
import { seniority } from './merit'
import { homeCart } from './mountainRoad'
import { center, reserved } from './selection'
import { MOUNTAIN_SOURCE, type Good } from './wealth'
import { stormStops } from './stormRules'

export type Protection='none'|'ride'|{slot:number;serial:number}
export type ConvoyOfficer={slot:number;serial:number;name:string;kind:Kind;count:number}
type Route={from:number;town:number;cargo:Good}
export type ConvoyReport=Route&{
  kind:'convoy';state:'ride'|'guard'|'raid'|'saved'|'lost'|'released'|'paid'|'unpaid'
  amount:number;count:number;name?:string;source?:number;coins?:number;share?:number
}
export type Convoy=Route&{
  id:number;owner:Side;ride?:true;name?:string;leaderSerial?:number
  wait?:number;regroup?:number;paused?:boolean;lost?:true;closed?:true;escort?:EscortProgress
  raid?:{source:number;start:number;contact:number;grab:number;ended?:true}
}
type Plan={ride?:true;name?:string;guards?:Infantry[]}
type Trip={c:Convoy;cart?:Vec;gate:Vec;path:Vec[]}
const RAIDER=2
const near=(p:Vec,q:Vec,r:number)=>dist2(p,q)<=r*r
const move=(q:Dispatch,p:Vec)=>{q.x=p.x;q.y=p.y}
const ready=(u:Infantry)=>u.hp&&!u.away&&!u.duty&&!u.captive&&!u.recovering&&!TYPES[u.kind].air&&
  !TYPES[u.kind].major&&!machine(u.kind)

// Companions, the standard bearer and elites entrusted with a weapon can
// lead. A town captain, a detached column and a co-op partner keep
// their orders. The worker computes the roster again before spending stock.
function companies(b:Basin) {
  const leaders=new Map<number,string>()
  if(!b.squadsFor({side:0,captain:b.game.seatId}).includes(null))return []
  const j=b.journey!,flag=j.legion.view
  if(flag&&flag.captain>=0)leaders.set(flag.captain,flag.name)
  for(const c of b.frontier!.view.fellowship??[])if(!c.down)leaders.set(c.index,c.name)
  const armed=j.relics?.armedCaptains()
  if(!leaders.size&&!armed?.size)return []
  const troops=b.units(0).filter(u=>ready(u)&&!u.group&&!reserved(b,u)&&
    (!b.game.partner||u.captain===b.game.seatId)&&!j.banners?.posted(u)&&
    (!j.banners?.tactics.directive(u)||j.banners.tactics.directive(u)==='follow'))
  return troops.flatMap(leader=>{
    // Armed elites can still serve under another leader. Never reserve
    // every available soldier just because they have earned a weapon.
    const name=leaders.get(leader.slot)??(seniority(leader)===2?armed?.get(leader.serial):undefined)
    if(!name)return []
    const ranks=troops.filter(u=>u!==leader&&!leaders.has(u.slot)&&near(u,leader,640))
      .sort((a,c)=>c.merit-a.merit||dist2(a,leader)-dist2(c,leader)).slice(0,5)
    return ranks.length?[{name,guards:[leader,...ranks]}]:[]
  })
}
export function convoyOfficers(b:Basin):ConvoyOfficer[]{
  return companies(b).map(({name,guards})=>{
    const {slot,serial,kind}=guards[0]
    return {slot,serial,kind,name,count:guards.length}
  })
}
export function planEscort(b:Basin,protection:Protection='none'):Plan|undefined{
  if(protection==='none')return {}
  if(protection==='ride'){
    const h=b.game.heroes[0]
    if(h.hp&&!h.back&&h.slot===-1)return {ride:true}
    return
  }
  return companies(b).find(({guards:[u]})=>u.slot===protection?.slot&&u.serial===protection.serial)
}

function news(b:Basin,c:Convoy,state:ConvoyReport['state'],count:number,fee?:{coins:number;share:number}){
  const {from,town,cargo,name,owner}=c
  b.game.asCaptain(owner,()=>b.journey!.report({kind:'convoy',from,town,cargo,state,count,amount:1,name,source:c.raid?.source,...fee}))
}
function deploy(b:Basin,c:Convoy,s:Side,id:number,troops:Infantry[],target:Vec){
  const now=b.game.tick
  for(const u of troops){
    u.guard=false
    u.rotation=undefined
    u.group=id
  }
  b.squadsFor({side:s,captain:c.owner})[id-1]={mission:'guard',site:-1,post:-1,x:target.x,y:target.y,convoy:c.id,
    captain:s?undefined:troops[0].slot,left:troops.length,start:troops.length,
    center:center(troops,target),state:'march',ordered:now,changed:now}
}

export function startConvoy(b:Basin,route:Route,start:Vec,plan:Plan){
  const f=b.frontier!,id=f.convoyNumber=(f.convoyNumber??0)+1
  const c:Convoy={...route,id,owner:b.game.seatId}
  if(plan.guards){
    c.name=plan.name
    c.leaderSerial=plan.guards[0].serial
    c.wait=30*60
    deploy(b,c,0,b.squadsFor(plan.guards[0]).indexOf(null)+1,plan.guards,start)
    news(b,c,'guard',plan.guards.length)
  }else if(plan.ride){
    c.ride=true
    c.escort={x:start.x,y:start.y,distance:0,guarded:0}
    c.wait=30*60
    news(b,c,'ride',1)
  }
  return c
}

function company(b:Basin,c:Convoy,s:Side){
  // The trade clock runs once, often while the other ruler is active.
  return b.squadsFor({side:s,captain:c.owner}).find(q=>q?.convoy===c.id&&q.mission==='guard')
}
function recall(b:Basin,c:Convoy,s:Side){
  const q=company(b,c,s)
  if(!q)return 0
  q.mission='return'
  q.state='returning'
  q.changed=b.game.tick
  move(q,s?b.game.heroes[1]:b.game.captain(c.owner))
  return q.left
}
function repelled(b:Basin,c:Convoy){
  if(!c.raid||c.raid.ended)return
  c.raid.ended=true
  recall(b,c,1)
  news(b,c,'saved',company(b,c,0)?.left??0)
}
function rider(b:Basin,c:Convoy,cart:Vec){
  const h=b.game.captain(c.owner)
  return h.hp>0&&!h.back&&h.slot===-1&&near(h,cart,155)&&!b.blocked(h,cart,0)
}
export function finishConvoy(b:Basin,c:Convoy,delivered:boolean,destination?:Vec){
  if(c.closed)return
  c.closed=true
  if(delivered&&!c.lost){
    const q=company(b,c,0)
    const leader=q?.captain===undefined?undefined:b.units(0)[q.captain]
    if(leader?.hp && leader.serial===c.leaderSerial && leader.group &&
      (!b.game.partner||leader.captain===c.owner)&&b.squadsFor(leader)[leader.group-1]===q)
      leader.escorts=(leader.escorts??0)+1
    repelled(b,c)
  }
  else recall(b,c,1)
  const left=recall(b,c,0)
  if(left)news(b,c,'released',left)
  if(!delivered||c.lost||!c.ride||!c.escort||!destination)return
  // A partner or soldiers can save the goods. Only the actual rider earns
  // the escort fee, in the treasury of the ruler who placed the order.
  const present=rider(b,c,destination)
  recordEscort(c.escort,destination,present)
  const share=escortPercent(c.escort)
  const paid=c.wait===undefined&&present&&share>=ESCORT_SHARE
  if(paid)b.game.asCaptain(c.owner,()=>{b.journey!.nations.crown.view.coins+=ESCORT_FEE})
  news(b,c,paid?'paid':'unpaid',1,{share,coins:paid?ESCORT_FEE:0})
}

// A public market order gives away its road, not the wagon's live position.
// Commit one real column to the best choke point. A scout may join the
// column, but no siege force, craftsmen or injured troops can be taken.
function raid(b:Basin,trips:Trip[]){
  const g=b.game,team=b.teams[1],f=b.frontier!,scout=team.squads[RAIDER-1]
  if(!g.camps[1]||g.exposed[1]||!g.heroes[1].hp||g.tick<(f.nextRaid??0)||
    scout&&(!scout.scout||scout.mission==='return'))return
  const score=(t:Trip)=>t.c.from===MOUNTAIN_SOURCE?4:
    t.c.cargo==='steel'&&b.journey!.pass?.forge?.town===t.c.town?3:
    b.journey!.nations.needsOutfit(t.c.town,t.c.cargo)?2:1
  const candidate=trips.filter(t=>!t.c.raid&&t.path.length>1&&
    (b.realms?b.realms.founded(t.c.owner):b.journey!.founded))
    .sort((a,d)=>score(d)-score(a))[0]
  if(!candidate)return
  const {c,path}=candidate
  const length=path.reduce((n,p,i)=>i?n+Math.sqrt(dist2(path[i-1],p)):0,0)
  const choke=roadPoint(path,length*.57)
  const free=b.units(1).filter(u=>ready(u)&&!u.group&&!u.swing&&u.stun<=0&&
    !b.fight.locked(u)&&u.slot!==team.crew&&u.slot!==team.assetSlot&&TYPES[u.kind].attack!=='heal')
  if(free.length<6)return
  const bases=[...f.towns.filter(t=>t.owner===1&&!t.orcs&&!t.danger),{...CAMPS[1],id:-1}]
  const source=bases.sort((a,d)=>dist2(a,choke)-dist2(d,choke)).find(t=>free.filter(u=>near(u,t,850)).length>=3)
  if(!source)return
  const ranks=free.filter(u=>near(u,source,850)).sort((a,d)=>dist2(a,source)-dist2(d,source))
    .slice(0,Math.min(7,Math.ceil(free.length/3)))
  if(scout){
    const scouts=b.units(1).filter(u=>u.group===RAIDER)
    if(!scouts.every(ready))return
    ranks.push(...scouts)
  }
  c.raid={source:source.id,start:ranks.length,contact:0,grab:0}
  f.nextRaid=g.tick+60*60
  deploy(b,c,1,RAIDER,ranks,choke)
  news(b,c,'raid',ranks.length)
}

function advance(b:Basin,{c,cart,gate}:Trip){
  if(c.closed||c.lost)return
  const q=company(b,c,0),h=b.game.captain(c.owner),at=cart??gate
  if(q)move(q,at)
  c.paused=false
  if(cart&&c.wait){
    // A pass can face a cliff. Let the cart roll out to meet the rider
    // on the approach. Actual escort distance still needs clear ground.
    const reach=c.from===MOUNTAIN_SOURCE?PASS_MEETING_RADIUS:155
    const arrived=c.ride?h.hp>0&&!h.back&&h.slot===-1&&near(h,cart,reach):!q||near(q.center,cart,reach)
    if(arrived)delete c.wait
    else {c.wait-=6;c.paused=true}
  }
  // A fast wagon waits briefly for its actual guards instead of accelerating
  // the soldiers. A blocked or detached squad cannot strand the load forever.
  if(cart&&q&&c.wait===undefined&&!near(cart,b.frontier!.towns[c.town],100)){
    if(near(q.center,cart,85))delete c.regroup
    else if(!near(q.center,cart,130))c.regroup??=6*60
    if(c.regroup){c.regroup-=6;c.paused=true}
  }
  if(cart&&c.escort&&c.wait===undefined)recordEscort(c.escort,cart,rider(b,c,cart))
  const attack=c.raid
  if(!attack||attack.ended)return
  const enemy=company(b,c,1)
  if(!enemy||!b.game.camps[1]||b.game.exposed[1])return repelled(b,c)
  if(!cart)return
  const raiders=b.units(1).filter(u=>u.group===RAIDER&&ready(u))
  if(raiders.length<=attack.start*.25)return repelled(b,c)
  if(!raiders.some(u=>near(u,cart,415))){attack.grab=0;return}
  move(enemy,cart)
  // The normal combat simulation resolves casualties. The wagon stops
  // only for physical contact. The looters need 3 uninterrupted seconds
  // with no protector, or retreat after 10 seconds of being held off.
  if(!raiders.some(u=>u.stun<=0&&near(u,cart,96)&&!b.blocked(u,cart,1))){
    attack.grab=0
    return
  }
  const protects=(p:Vec)=>near(p,cart,155)&&!b.blocked(p,cart,0)
  const ally=!b.realms&&b.game.partner?b.game.captain(foe(c.owner)):undefined
  const covered=(h.hp&&!h.back&&protects(h))||(ally?.hp&&!ally.back&&protects(ally))||
    b.units(0).some(u=>ready(u)&&(!b.realms||u.captain===c.owner)&&protects(u))
  attack.contact+=6
  attack.grab=covered?0:attack.grab+6
  if(attack.grab>=180){
    c.lost=true
    news(b,c,'lost',raiders.length)
    finishConvoy(b,c,false)
  }else if(attack.contact>=600){
    repelled(b,c)
  }else c.paused=true
}

export function advanceConvoys(b:Basin){
  const f=b.frontier!,j=b.journey!,trips:Trip[]=[]
  for(const w of f.wagons){
    const c=w.convoy
    if(!c)continue
    if(!w.load||w.returning){
      finishConvoy(b,c,false)
      delete w.convoy
    }else if(!w.stopped&&!stormStops(b.event,w.from,w.to))
      trips.push({c,cart:w,gate:w,path:linkRoad(c.from,c.town,j.walking.breaches)})
  }
  // Both sovereign routes share the same raiding force. A local attack
  // pauses the escort in place until the square is safe again.
  const roads=[j.pass?.road,b.realms?.otherRoad]
  for(const r of roads)if(r?.convoy){
    if(r.phase==='home'&&stormStops(b.event,MOUNTAIN_SOURCE,r.town))continue
    if(r.stopped==='danger')continue
    if(r.stopped){
      finishConvoy(b,r.convoy,false)
      delete r.convoy
    }else trips.push({c:r.convoy,cart:homeCart(r),gate:r.path[0],path:r.path})
  }
  if(!trips.length)return
  if(b.game.tick%30===0)raid(b,trips)
  for(const t of trips)advance(b,t)
  for(const r of roads)if(r?.convoy?.lost){
    // No delivery, coins, passenger settlement or village construction
    // credit. The passenger travels again on the next fully loaded wagon.
    delete r.convoy
    r.phase='rest'
    r.progress=0
  }
}
