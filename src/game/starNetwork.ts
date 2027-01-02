import type { Basin } from './basin'
import type { Vec } from './model'
import { dist2 } from './model'
import type { FrontierTown } from './frontier'
import type { StarAge } from './starAge'
import { type RoadTrip, advanceRoad, startRoad } from './starRoads'
import { stock, STORE_LIMIT } from './wealth'
import { routeEmbargoed } from './reprisals'
import { healHero, maxHealth } from './vitals'
import { TYPES } from './content'

export type LocalWork='garden'|'clinic'|'foundry'|'depot'
export type LocalTech='flow'|'graft'|'rivets'
export type Cargo='fruit'|'steel'|'kit'|'teacher'
export type NetworkOrder='net:auto'|'net:manual'|'net:trade'|'net:stop'|
  `net:work:${number}:${LocalWork}`|`net:ship:${number}:${number}:${Cargo|LocalTech}`
type Clock={start:number;end:number}
export type NetworkTown=Vec & {
  id:number;role:'seat'|'orchard'|'forge';owned:boolean
  built:LocalWork[];pending?:LocalWork;job?:Clock&{kind:LocalWork}
  tech:LocalTech[];lesson?:Clock&{tech:LocalTech;teacher:string;from:number}
  master:string;activeTeacher:boolean
  kit:number;population:number;fruit:number;steel:number;canExport:boolean
  nextKit:number;nextOutput:number;nextAid:number;nextShip:number
}
export type NetworkTrip=RoadTrip & {
  id:number;cargo:Cargo;teacher?:string;tech?:LocalTech
}
export type NetworkEvent={
  at:number;town:number;from?:number;work?:LocalWork;tech?:LocalTech;teacher?:string
  cargo?:Cargo;amount?:number;amountDew?:boolean;event:'built'|'delivered'|'teaching'|'learned'|'origin'|'recalled'|'sent'
}
export type StarNetwork={
  towns:NetworkTown[];trips:NetworkTrip[];routes:{from:number;to:number;ticks:number;via?:number;closed?:boolean}[]
  seq:number;auto:boolean;trade:boolean;log:NetworkEvent[];revision:number
  delivered:number;taught:number;built:number
}

export const localPlans:Record<NetworkTown['role'],LocalWork[]>={
  seat:[],orchard:['garden','clinic'],forge:['foundry','depot'],
}
export const worksSeconds:Record<LocalWork,number>={garden:12,clinic:15,foundry:14,depot:12}
export const localCost=(t:NetworkTown)=>t.tech.includes('rivets')?3:4
export const localInterval=(t:NetworkTown)=>t.tech.includes('flow')?6:12
export const specialty=(t:NetworkTown)=>t.role==='orchard'?'fruit':t.role==='forge'?'steel':'kit'
export const shipmentYield=(t:NetworkTown,c:Cargo)=>c==='teacher'?0:(c==='fruit'?2:3)+
  (t.built.includes('depot')&&c!=='kit'?1:0)
export const lessonTime=8
const second=60
const byId=(net:StarNetwork,id:number)=>net.towns.find(t=>t.id===id)!
function record(n:StarNetwork,e:NetworkEvent){
  n.log.unshift(e)
  if(n.log.length>24)n.log.pop()
  n.revision++
}

function inspect(b:Basin,v:StarAge,t:NetworkTown){
  const town=b.frontier!.towns[t.id],wealth=b.journey!.nations
  const store=wealth.view.stores[t.id]
  t.owned=town.owner===0&&!b.journey!.unliving.occupied(town)
  if(t.role==='seat')t.kit=v.works!.kit
  t.population=town.population
  t.fruit=stock(store,'fruit')
  t.steel=stock(store,'steel')
  const c=specialty(t)
  t.canExport=t.owned&&(c==='kit'?t.kit>=3:wealth.exportable(t.id,c))
}

// Repairs can spend materials while the simulation clock is paused.
export function refreshSeat(b:Basin,v:StarAge){
  if(v.network)inspect(b,v,v.network.towns[0])
}

export function createNetwork(b:Basin,v:StarAge):StarNetwork{
  const f=b.frontier!, now=b.game.tick
  const home=f.towns[b.journey!.seat], orchard=f.towns.find(t=>t.site===0)!, forge=f.towns.find(t=>t.site===4)!
  // This checkpoint opens after the western forge joins the two oath towns.
  // Keep campaign ownership, local recruitment and the real store in sync.
  // The district's furnace uses the old forward post's plot.
  b.land.occupy(forge.site,0,false)
  forge.owner=0
  forge.orcs=false
  b.journey!.guilds.open(forge)
  function make(t:FrontierTown,role:NetworkTown['role'],name:string):NetworkTown{
    const master=t.life?.residents.find(r=>r.craft===(role==='forge'?'forge':role==='orchard'?'harvest':'market'))
    const item:NetworkTown={x:t.x,y:t.y,id:t.id,role,owned:true,built:[],tech:[],
      master:master?.name??name,activeTeacher:false,kit:4,population:t.population,
      fruit:0,steel:0,canExport:false,nextKit:now+12*second,nextOutput:now,nextAid:now,nextShip:now}
    inspect(b,v,item)
    return item
  }
  const towns=[make(home,'seat','Esen'),make(orchard,'orchard','Mira'),make(forge,'forge','Borin')]
  const net:StarNetwork={towns,trips:[],routes:[],seq:0,auto:false,trade:false,log:[],revision:0,delivered:0,taught:0,built:0}
  for(const from of towns)for(const to of towns)if(from!==to){
    const road=startRoad(b,v,from.id,to.id)
    if(road)net.routes.push({from:from.id,to:to.id,ticks:road.remaining,via:road.via})
  }
  checkRoutes(b,net)
  return net
}

function checkRoutes(b:Basin,n:StarNetwork){
  const {towns}=b.frontier!,{crown}=b.journey!.nations
  for(const r of n.routes){
    r.closed=crown.closed(r.from)||crown.closed(r.to)||routeEmbargoed(b,towns[r.from],towns[r.to])||
      (r.via!==undefined&&(!byId(n,r.via).owned||crown.closed(r.via)))
  }
}

export function canSend(n:StarNetwork,a:NetworkTown,z:NetworkTown,load:Cargo|LocalTech){
  if(!a.owned||!z.owned||a===z)return false
  const route=n.routes.find(r=>r.from===a.id&&r.to===z.id)
  if(!route||route.closed)return false
  if(n.trips.some(t=>t.from===a.id))return false
  if(load===specialty(a))return a.canExport
  if(load!=='flow'&&load!=='graft'&&load!=='rivets')return false
  return !a.activeTeacher&&a.tech.includes(load)&&!z.tech.includes(load)&&!z.lesson&&
    !n.trips.some(t=>t.to===z.id&&t.tech)
}

function dispatch(b:Basin,v:StarAge,a:NetworkTown,z:NetworkTown,load:Cargo|LocalTech){
  const n=v.network!,now=b.game.tick
  inspect(b,v,a)
  inspect(b,v,z)
  if(!canSend(n,a,z,load))return false
  const path=startRoad(b,v,a.id,z.id)
  if(!path)return false
  const trip:NetworkTrip={...path,id:n.seq+1,cargo:'teacher'}
  if(load==='flow'||load==='graft'||load==='rivets'){
    trip.tech=load
    trip.teacher=a.master
    a.activeTeacher=true
  }else if(load==='kit'){
    v.works!.kit-=3
    trip.cargo='kit'
  }else if(load==='fruit'||load==='steel'){
    // Use the same reserve rules and inventory as recruitment and merchants.
    if(!b.journey!.nations.take(a.id,z.id,load))return false
    trip.cargo=load
  }else return false
  n.seq=trip.id
  n.trips.push(trip)
  a.nextShip=now+22*second
  inspect(b,v,a)
  record(n,{event:'sent',at:now,town:z.id,from:a.id,cargo:trip.cargo,tech:trip.tech,teacher:trip.teacher})
  return true
}

export function networkOrder(b:Basin,v:StarAge,cmd:NetworkOrder){
  const n=v.network
  if(!n)return
  if(cmd==='net:auto'||cmd==='net:manual')n.auto=cmd==='net:auto'
  else if(cmd==='net:trade'||cmd==='net:stop')n.trade=cmd==='net:trade'
  else{
    const [,verb,from,to,load]=cmd.split(':')
    const a=byId(n,Number(from))
    if(!a||!a.owned)return
    if(verb==='work'){
      const kind=localPlans[a.role].find(k=>k===to)
      if(!kind||a.built.includes(kind)||a.job?.kind===kind)return
      a.pending=a.pending===kind?undefined:kind
    }else if(verb==='ship'){
      const z=byId(n,Number(to))
      if(z)dispatch(b,v,a,z,load as Cargo|LocalTech)
    }
  }
  n.revision++
}

function study(n:StarNetwork,t:NetworkTown,tech:LocalTech,now:number){
  if(t.tech.includes(tech))return
  t.tech.push(tech)
  const teacher=t.lesson?.teacher
  record(n,{event:teacher?'learned':'origin',at:now,town:t.id,from:t.lesson?.from,tech,teacher:teacher??t.master})
  if(teacher)n.taught++
}

function localWork(b:Basin,v:StarAge,t:NetworkTown,now:number){
  const n=v.network!,town=b.frontier!.towns[t.id]
  if(now>=t.nextKit){
    if(t.kit<12)t.kit++
    t.nextKit=now+localInterval(t)*second
  }
  if(t.job&&now>=t.job.end){
    const kind=t.job.kind
    t.built.push(kind)
    delete t.job
    n.built++
    town.population+=2
    t.population=town.population
    record(n,{event:'built',at:now,town:t.id,work:kind})
    if(kind==='garden'||kind==='foundry')study(n,t,kind==='garden'?'graft':'rivets',now)
  }
  const plan=t.pending??(n.auto?localPlans[t.role].find(k=>!t.built.includes(k)):undefined)
  if(!t.job&&plan&&t.kit>=localCost(t)){
    t.kit-=localCost(t)
    t.job={kind:plan,start:now,end:now+worksSeconds[plan]*second}
    delete t.pending
  }
  const store=b.journey!.nations.view.stores[t.id]
  if(now>=t.nextOutput&&(t.built.includes('garden')||t.built.includes('foundry'))){
    const good=t.role==='orchard'?'fruit':'steel'
    store.stock[good]=Math.min(STORE_LIMIT,stock(store,good)+1)
    inspect(b,v,t)
    t.nextOutput=now+(t.tech.includes('flow')?8:16)*second
  }
  if(t.built.includes('clinic')&&now>=t.nextAid){
    const hero=b.game.heroes[0]
    if(hero.hp&&hero.hp<maxHealth(hero)&&dist2(t,hero)<300**2)healHero(hero,80)
    for(const u of b.units(0))if(u.hp&&!u.away&&!u.captive&&!u.recovering&&dist2(t,u)<300**2){
      u.hp=Math.min(TYPES[u.kind].hp,u.hp+25)
    }
    t.nextAid=now+5*second
  }
}

function unload(b:Basin,v:StarAge,trip:NetworkTrip){
  const n=v.network!,z=byId(n,trip.to),now=b.game.tick
  const e={town:z.id,from:trip.from,at:now,teacher:trip.teacher,tech:trip.tech,cargo:trip.cargo}
  if(trip.tech){
    z.lesson={tech:trip.tech,teacher:trip.teacher!,from:trip.from,start:now,end:now+lessonTime*second}
    record(n,{...e,event:'teaching'})
  }else{
    // Fruit feeds the builders. Steel is worked into kits. No second copy of
    // the goods is added to the destination's ordinary merchant warehouse.
    const amount=shipmentYield(z,trip.cargo)
    const amountDew=z.role==='seat'&&trip.cargo==='fruit'&&v.nectar<3
    if(z.role==='seat'){
      v.works!.kit+=amount
      if(trip.cargo==='fruit')v.nectar=Math.min(3,v.nectar+1)
    }else z.kit+=amount
    n.delivered++
    record(n,{...e,event:'delivered',amount,amountDew})
    inspect(b,v,z)
  }
}

function automatic(b:Basin,v:StarAge,now:number){
  const n=v.network!,home=n.towns[0]
  for(const t of n.towns){
    if(!t.owned||n.trips.some(p=>p.from===t.id))continue
    // Send a teacher first. A newly taught pupil can pass on the same craft.
    const targets=n.towns.filter(z=>z!==t&&z.owned)
    const pupil=targets.find(z=>t.tech.some(k=>canSend(n,t,z,k)))
    if(pupil){
      const tech=t.tech.find(k=>canSend(n,t,pupil,k))!
      if(dispatch(b,v,t,pupil,tech))continue
    }
    // The transport switch never spends the ruler's building materials.
    if(t.nextShip>now||t===home)continue
    const other=targets.find(z=>z!==home&&z.kit<localCost(z)&&(z.pending||n.auto&&z.built.length<2)&&
      !n.trips.some(q=>q.to===z.id&&!q.tech))
    const c=specialty(t)
    if(t.canExport&&(c==='fruit'?t.fruit:t.steel)>1)dispatch(b,v,t,other??home,c)
  }
}

export function advanceNetwork(b:Basin,v:StarAge){
  const n=v.network!,now=b.game.tick
  for(const t of n.towns)inspect(b,v,t)
  checkRoutes(b,n)
  for(const t of n.towns){
    if(!t.owned){
      if(t.job){t.job.start++;t.job.end++}
      t.nextKit++
      t.nextOutput++
    }else if(t.role!=='seat')localWork(b,v,t,now)
    else if(v.tech.includes('flow'))study(n,t,'flow',now)
    const lesson=t.lesson
    if(lesson){
      const origin=byId(n,lesson.from)
      if(!origin.owned||!t.owned){
        origin.activeTeacher=false
        delete t.lesson
        record(n,{event:'recalled',at:now,town:t.id,from:lesson.from,tech:lesson.tech})
      }else if(now>=lesson.end){
        study(n,t,lesson.tech,now)
        if(lesson.tech==='rivets'&&t.role==='seat')v.works!.rivets=true
        if(lesson.tech==='flow'){
          t.nextKit=now+Math.ceil((t.nextKit-now)/2)
          t.nextOutput=now+Math.ceil((t.nextOutput-now)/2)
        }
        origin.activeTeacher=false
        delete t.lesson
      }
    }
    if(t.owned&&t.tech.includes('graft')&&now>=t.nextAid&&t.role!=='orchard'){
      if(t.role==='seat')v.nectar=Math.min(3,v.nectar+1)
      else t.kit++
      t.nextAid=now+20*second
    }
  }
  for(let i=n.trips.length-1;i>=0;i--){
    const trip=n.trips[i],origin=byId(n,trip.from)
    if(!origin.owned||!byId(n,trip.to).owned||trip.via!==undefined&&!byId(n,trip.via).owned){
      if(trip.tech)origin.activeTeacher=false
      record(n,{event:'recalled',at:now,town:trip.to,from:trip.from,tech:trip.tech,cargo:trip.cargo})
    }else{
      if(!advanceRoad(b,v,trip))continue
      unload(b,v,trip)
    }
    n.trips.splice(i,1)
  }
  if(n.trade&&now%60===0)automatic(b,v,now)
}
