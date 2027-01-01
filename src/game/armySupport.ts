import type { Infantry } from './army'
import type { KingdomBanners } from './banners'
import type { BannerPost, Blockade, Company } from './bannerRules'
import type { Basin } from './basin'
import { machine, TYPES, type Dispatch, type Kind } from './content'
import { dist2, type Vec } from './model'
import { waypoint } from './map'
import { besideRider } from './mountedOrders'
import { center, disband } from './squads'
import { temporaryGoal } from './fieldCommand'
import { healHero } from './vitals'

// A shipment belongs to the people who left, never the next recruits
// assigned to their roster slots. Only the short summary goes on the wire.
type Member = { u:Infantry; serial:number }
type March = { view:Company; members:Member[]; arrived:Member[]; first?:number }
type Watch = { view:Blockade; order?:Dispatch; fighters?:Member[]; site?:Vec; quiet?:number }
export type SupportState = {
  trips:March[]
  roads:Watch[]
  packed:Record<number,number>
  trial?:boolean
}
const state=(a:KingdomBanners):SupportState=>a.supply??={trips:[],roads:[],packed:a.sharedPacking??{}}
const member=(u:Infantry):Member=>({u,serial:u.serial})
function composition(group:Infantry[]){
  const units:Partial<Record<Kind,number>>={}
  for(const u of group)units[u.kind]=(units[u.kind]??0)+1
  return units
}
function publish(a:KingdomBanners,s:SupportState){
  a.support={columns:s.trips.filter(t=>t.view.count).map(t=>t.view),blocks:s.roads.map(t=>t.view),trial:s.trial}
}
function locate(v:Company,group:Infantry[],goal:Vec){
  const p=center(group,goal)
  v.x=p.x
  v.y=p.y
  v.slots=group.map(u=>u.slot)
  v.units=composition(group)
  v.count=group.length
  const speed=Math.max(1,Math.min(...group.map(u=>u.speed)))
  v.eta=Math.max(1,Math.ceil((Math.sqrt(dist2(p,goal))-160)/speed))
}

// A town with a working healer or an orchard packs one set of dressings
// for the road. Standing down and re-calling the same troops can't farm it.
function provisions(b:Basin,s:SupportState,town:number){
  const j=b.journey!,home=b.frontier!.towns[town]
  if(!home)return {}
  const clinic=home.life?.projects.find(p=>p.kind==='refuge'&&p.done!==undefined)
  const hall=j.stewards?.find(p=>p.town===town&&p.stage>0&&
    (p.state==='working'||p.line?.inherited!==undefined||p.persisted))
  const lodge=hall?.gift==='oath'?hall:undefined
  const memory=j.memory?.town===town?j.memory.successor:undefined
  const teacher=memory??clinic?.lead.name??(hall?.line?.inherited!==undefined?hall.line.heir.name:hall?.name)
  if((home.culture==='orchard'||clinic||lodge||memory)&&b.game.tick>=(s.packed[town]??0)){
    s.packed[town]=b.game.tick+90*60
    return {teacher,medicine:true}
  }
  return {teacher}
}

// Expedition wagons draw from the same clinic and packing cooldown as a
// column on the home roads. Visiting the gate cannot refill the stores.
export function packForPass(b:Basin,town:number){
  return provisions(b,state(b.journey!.banners!),town)
}
function treat(b:Basin,at:Vec){
  const g=b.game,h=g.heroes[0]
  let healed=h.slot===-1&&dist2(h,at)<240**2?healHero(h,36):0
  g.army.nearby(at,240,u=>{
    if(!u.hp||u.away||u.recovering||u.captive||machine(u.kind)||b.game.kingdoms==='war'&&!b.realms!.mine(u))return
    const gain=Math.min(20,Math.max(0,TYPES[u.kind].hp-u.hp))
    u.hp+=gain
    healed+=gain
  },0)
  if(healed)b.journey!.stand.emit('mend',at,at,at,0,46,18,240,0)
  return Math.round(healed)
}

export function sendCompany(b:Basin,a:KingdomBanners,town:number,slots:number[]){
  if(!slots.length||!a.standingOrders)return
  const s=state(a),group=slots.map(i=>b.units(0)[i]),goal=a.rally??b.game.heroes[0]
  // A quick stand-down and new call can both happen on the same paused tick.
  for(const t of s.trips)t.members=t.members.filter(m=>!slots.includes(m.u.slot))
  s.trips=s.trips.filter(t=>t.members.length||t.arrived.length)
  const cargo=provisions(b,s,town)
  const view:Company={town,x:0,y:0,slots:[],count:0,eta:0,units:{},...cargo}
  locate(view,group,goal)
  s.trips.push({members:group.map(member),view,arrived:[]})
  publish(a,s)
  b.journey!.report({kind:'reinforce',state:'march',town,count:view.count,units:view.units,flag:!!a.rally,...cargo})
}
function advanceMarch(b:Basin,a:KingdomBanners,t:March){
  const now=b.game.tick,v=t.view,goal=a.rally??b.game.heroes[0]
  const post=a.commandPosts.find(p=>p.town===v.town)
  if(!post)return false
  let fallen=0
  const pending:Member[]=[]
  for(const m of t.members){
    const u=m.u
    if(!u.hp||m.serial!==u.serial){fallen++;continue}
    if(!a.posted(u)||a.stationed(u)||u.duty||u.captive||u.recovering||a.tactics.directive(u))continue
    const diversion=b.squadsFor(u)[u.group-1]
    if(diversion){
      // A diverted reinforcement is still carrying its town's supplies.
      if(temporaryGoal(diversion,b))pending.push(m)
      continue
    }
    if(a.arrived(u)){
      t.arrived.push(m)
      t.first??=now
    }else if(post.slots.includes(u.slot))pending.push(m)
  }
  // The patrol can precede its reserves by several seconds. If another
  // soldier is within one second of joining at their own pace, give them
  // that last second. A stalled or diverted tail never resets the clock.
  const reached=t.arrived.filter(m=>m.u.hp&&m.u.serial===m.serial).map(m=>m.u)
  const elapsed=now-(t.first??now)
  const close=({u}:Member)=>!u.group&&(a.rally?
    dist2(u,a.target(u)??a.rally)<(105+u.speed)**2:
    besideRider(u,goal,b.freeze,206+u.speed,b.journey?.citadel?.view.breaches))
  if(reached.length&&(!pending.length||elapsed>=6*60||elapsed>=5*60&&!pending.some(close))){
    const healed=v.medicine?treat(b,center(reached,goal)):undefined
    if(v.town===0&&a.supply?.trial)delete a.supply.trial
    b.journey!.report({kind:'reinforce',state:'joined',town:v.town,count:reached.length,
      units:composition(reached),teacher:v.teacher,medicine:v.medicine,flag:!!a.rally,healed})
    return false
  }
  if(!pending.length){
    if(fallen&&fallen===t.members.length)
      b.journey!.report({kind:'reinforce',state:'lost',town:v.town,count:fallen,units:v.units})
    return false
  }
  t.members=pending
  // A soldier on a detour still owes a delivery, but the map should
  // show them with the response squad until they resume the march.
  locate(v,pending.filter(m=>!m.u.group).map(m=>m.u),goal)
  return true
}

// The first stretch between home and the chosen rendezvous is scouted.
// Nearby town assaults use the stronger garrison rule instead. No abstract
// dice roll, extra enemy spawn or ambush timer can close a road.
function obstacle(b:Basin,from:Vec,goal:Vec,site?:Vec){
  const to=waypoint(from,goal,b.freeze,b.journey?.walking?.breaches)
  const dx=to.x-from.x,dy=to.y-from.y,distance=Math.hypot(dx,dy)
  let closest=site?205:Math.min(distance-160,1350)
  if(!site&&closest<380)return
  let point:Vec|undefined
  function check(p:Vec){
    // A dispatched patrol finishes the fight it accepted even if its
    // commander turns off the road or flies over the next ridge.
    if(site){
      const d=Math.sqrt(dist2(site,p))
      if(d<closest){point=p;closest=d}
      return
    }
    const x=p.x-from.x,y=p.y-from.y,along=(x*dx+y*dy)/distance
    if(along<370||along>closest||Math.abs(x*dy-y*dx)>115*distance)return
    closest=along
    point=p
  }
  for(const u of b.units(1))if(u.hp&&!u.captive&&!u.recovering&&!TYPES[u.kind].air)check(u)
  for(const m of b.creatures)if(m.hp&&!m.militia?.friendly&&!m.divinity&&!m.citadel&&!m.hardware&&
    (m.kind==='raider'||m.kind==='invader'||m.kind==='zombie'))check(m)
  return point
}
export function supplyBlocked(a:KingdomBanners,town:number){
  return !!a.supply?.roads.some(r=>r.view.town===town)
}

function volunteers(b:Basin,a:KingdomBanners,p:BannerPost){
  const spare=p.stationed-p.guards
  if(spare<=0||p.reason==='danger'||!b.teams[0].squads.includes(null))return []
  return a.surplus(p).map(i=>b.units(0)[i]).filter(u=>
    !machine(u.kind)&&!TYPES[u.kind].major&&TYPES[u.kind].attack!=='heal')
    .sort((u,v)=>v.speed-u.speed).slice(0,Math.min(5,spare))
}

function roadCaptain(b:Basin,town:number){
  return b.journey?.conquest?.rival?.initiative?.active.find(r=>!r.side&&r.crisis==='road'&&r.home===town)
}

export function dispatchPatrol(b:Basin,a:KingdomBanners,town:number){
  const p=a.commandPosts.find(p=>p.town===town)
  const watch=a.supply?.roads.find(w=>w.view.town===town)
  if(!p||!watch||watch.order||watch.quiet!==undefined||!a.reinforcing(town)||roadCaptain(b,town))return false
  const group=volunteers(b,a,p)
  if(!group.length)return false
  const v=watch.view,team=b.teams[0],index=team.squads.indexOf(null)
  // Use a real squad slot. Never steal a standing order or create a
  // magical player banner just because a few locals took to the road.
  const order:Dispatch={mission:'guard',roadPatrol:town,x:v.x,y:v.y,site:-1,post:-1,
    left:group.length,start:group.length,center:center(group,v),state:'march',
    changed:b.game.tick,ordered:b.game.tick}
  for(const u of group){
    u.group=index+1
    u.guard=false
    u.rotation=undefined
  }
  team.squads[index]=watch.order=order
  watch.fighters=group.map(member)
  watch.site={x:v.x,y:v.y}
  v.canPatrol=false
  v.patrolSize=0
  v.patrol=group.length
  v.count=Math.max(0,v.count-v.patrol)
  b.journey!.report({kind:'reinforce',state:'patrol',town,count:group.length,units:composition(group)})
  return true
}

function release(b:Basin,w:Watch){
  if(!w.order)return
  // Re-tasking replaces the dispatch. The new order belongs to the player.
  const id=b.teams[0].squads.indexOf(w.order)
  if(id>=0)disband(b,0,id+1)
  delete w.order
  delete w.fighters
  delete w.site
  w.view.patrol=0
}
export function dropSupport(b:Basin,a:KingdomBanners,town:number){
  const s=a.supply
  if(!s)return
  for(const w of s.roads)if(w.view.town===town)release(b,w)
  s.roads=s.roads.filter(w=>w.view.town!==town)
  s.trips=s.trips.filter(t=>t.view.town!==town)
  publish(a,s)
}
function checkRoad(b:Basin,a:KingdomBanners,p:BannerPost,s:SupportState){
  const town=p.town,t=b.frontier!.towns[town]
  const spare=p.stationed-p.guards
  const captain=roadCaptain(b,town)
  let w=s.roads.find(r=>r.view.town===town)
  if(!t||(!spare&&!w?.order&&!captain)||!a.reinforcing(town)||p.reason==='danger'||t.danger){
    if(w)release(b,w)
    return
  }
  const point=obstacle(b,t,a.rally??b.game.heroes[0],w?.site??captain?.target)
  if(!w){
    if(!point)return
    w={view:{town,x:point.x,y:point.y,count:spare,patrol:0,canPatrol:false}}
    b.journey!.report({kind:'reinforce',state:'blocked',town,count:spare,units:{}})
  }
  const v=w.view
  if(!w.order)v.patrol=captain?.left??0
  if(w.order){
    const squad=b.teams[0].squads.indexOf(w.order)+1
    const alive=w.fighters!.filter(m=>m.u.serial===m.serial&&m.u.hp)
    v.patrol=squad?alive.filter(m=>m.u.group===squad).length:0
    if(!alive.length)b.journey!.report({kind:'reinforce',state:'lost',town,count:w.fighters!.length,units:{},patrol:true})
    if(!v.patrol||b.game.tick-w.order.ordered>60*60)release(b,w)
  }
  if(!point){
    w.quiet??=b.game.tick
    if(b.game.tick-w.quiet>=2*60){
      const losses=w.fighters?.filter(m=>!m.u.hp||m.u.serial!==m.serial).length
      b.journey!.report({kind:'reinforce',state:'clear',town,count:spare+v.patrol,units:{},losses,patrol:!!v.patrol})
      if(w.order){
        const id=b.teams[0].squads.indexOf(w.order)+1
        if(id)for(const {u,serial} of w.fighters??[])if(u.hp&&u.group===id&&u.serial===serial)a.stagePatrol(u)
      }
      release(b,w)
      return
    }
  }else{
    delete w.quiet
    v.x=point.x
    v.y=point.y
    if(w.order){w.order.x=point.x;w.order.y=point.y}
  }
  v.count=spare
  v.patrolSize=!w.order&&!captain&&point?volunteers(b,a,p).length:0
  v.canPatrol=v.patrolSize>0
  return w
}

export function advanceColumns(b:Basin,a:KingdomBanners){
  const s=a.supply
  if(!s?.trips.length)return
  s.trips=s.trips.filter(t=>advanceMarch(b,a,t))
  publish(a,s)
}

export function advanceSupport(b:Basin,a:KingdomBanners,paused=false){
  const posts=a.commandPosts
  if(!posts.length&&!a.supply)return
  const s=state(a)
  if(s.trial&&!a.reinforcing(0))delete s.trial
  if(paused)s.trips=s.trips.filter(t=>{
    const moving=t.members.filter(m=>m.u.hp&&m.serial===m.u.serial&&a.posted(m.u)&&!a.stationed(m.u))
    if(!moving.length)return false
    locate(t.view,moving.filter(m=>!m.u.group).map(m=>m.u),a.rally??b.game.heroes[0])
    return true
  })
  for(const w of s.roads)if(!posts.some(p=>p.town===w.view.town))release(b,w)
  const roads:Watch[]=[]
  for(const p of posts){
    const w=checkRoad(b,a,p,s)
    if(w)roads.push(w)
  }
  s.roads=roads
  publish(a,s)
}
