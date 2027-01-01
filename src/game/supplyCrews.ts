import { BANK, CROSSINGS } from './atlas'
import type { Basin } from './basin'
import { queuedUnits } from './buildCosts'
import { tribute } from './charters'
import { materials, priceAt, SQUARE_REACH, wares, type DispatchOrder, type Estate, type EstateNews, type Material, type SupplyCrew, type SupplyLoad, type SupplyPause, type Ware } from './estateRules'
import type { FrontierTown, FrontierWagon } from './frontier'
import { roadPoint } from './kingsRoad'
import { landmarks, original, type Landmark } from './landscape'
import { MID, dist2, facing, type Frame, type Vec } from './model'
import { isEmbargoed } from './reprisals'
import { supplyLocal } from './settlementService'
import { exploredCell, visibility } from './vision'
import { exportableUnits, stock, STORE_LIMIT, type WealthView } from './wealth'

export type SupplyQuote={
  order?:DispatchOrder
  seconds?:number
  blocked?:'town'|'busy'|'full'|SupplyPause
  price?:number
  crew?:SupplyCrew
  remaining?:number
}
type Source=Pick<SupplyCrew,'source'|'id'|'good'|'town'|'price'>
type Route=Pick<SupplyCrew,'from'|'to'|'bridge'>
const point=({x,y}:Vec)=>({x,y})
const distance=(p:Vec,q:Vec)=>Math.sqrt(dist2(p,q))

// Keep only the endpoints and the selected crossing in saves and snapshots.
// Both the map and the clock use the distance along the same two-way trip.
function path({from,to,bridge}:Route){
  if(bridge===undefined)return [from,to]
  const edge=Math.sign(from.x-MID.x)*(BANK+24)
  return [from,{x:MID.x+edge,y:bridge},{x:MID.x-edge,y:bridge},to]
}
const length=(p:Vec[])=>p.reduce((n,q,i)=>i?n+distance(p[i-1],q):0,0)
function trip(home:Vec,dest:Vec,breaches:readonly {y:number}[]){
  const route:Route={from:point(home),to:point(dest)}
  if((home.x-MID.x)*(dest.x-MID.x)<0){
    let best=Infinity
    for(const y of CROSSINGS){
      if(breaches.some(b=>b.y===y))continue
      const d=length(path({...route,bridge:y}))
      if(d<best){route.bridge=y;best=d}
    }
    if(route.bridge===undefined)return
  }
  // At most 220 world units per second. Each leg lasts at least 1.5s
  // and ends on a six-tick service interval.
  const leg=6*Math.max(15,Math.ceil(length(path(route))/22))
  return {route,ticks:2*leg}
}
export function crewSeconds(c:SupplyCrew,tick:number){
  return Math.max(0,Math.ceil((c.done-(c.paused??tick))/60))
}
export function crewPosition(c:SupplyCrew,tick:number):Vec{
  const fraction=((c.paused??tick)-c.start)/(c.done-c.start)
  const p=path(c)
  return point(roadPoint(p,length(p)*Math.max(0,1-Math.abs(2*fraction-1))))
}

// Rank once for this landscape, then read just enough of the chart to find
// the next available source. An empty search is cached until exploration changes.
type Search={ranked:Landmark[];known:Landmark[];data:string;next:number}
const charts=new WeakMap<readonly Landmark[],Map<string,Search>>()
function* nearby(home:FrontierTown,kind:Landmark['kind'],data:string){
  const terrain=landmarks()
  let towns=charts.get(terrain)
  if(!towns){towns=new Map();charts.set(terrain,towns)}
  const key=home.id+'/'+kind
  let search=towns.get(key)
  if(!search||search.data!==data){
    const ranked=search?.ranked??terrain.filter(p=>p.kind===kind).sort((a,b)=>dist2(a,home)-dist2(b,home))
    search={ranked,data,known:[],next:0}
    towns.set(key,search)
  }
  yield* search.known
  while(search.next<search.ranked.length){
    const p=search.ranked[search.next++]
    if(!exploredCell(data,p))continue
    search.known.push(p)
    yield p
  }
}

const occupied=(a:Estate|undefined,town:number,good:Ware)=>
  a?.crews?.find(c=>c.town===town&&(!c.full||c.good===good))
const reserved=(a:Estate|undefined,source:Source['source'],id:number,good:Ware)=>
  a?.crews?.some(c=>!c.loaded&&c.good===good&&(c.source===source&&c.id===id||
    c.extras?.some(p=>p.source===source&&p.id===id)))

// A trade wagon's load is its prosperity value. Its named cargo is one
// physical unit. A rejected wagon swaps its endpoints when it turns home.
// Count actual cargo, never a ruler's own pack or an unfilled work order.
export function incoming(wagons:readonly FrontierWagon[],a:Estate|undefined,town:number,good:Ware,w:WealthView,exclude?:SupplyCrew){
  let n=0
  for(const cart of wagons)if(cart.kind==='trade'&&cart.load>0&&cart.to===town&&cart.cargo===good)n++
  for(const field of w.riches.fields)if(field.town===town&&field.good===good&&field.load)n++
  const courier=w.crown.expedition
  if(courier?.load&&courier.town===town&&courier.good===good)n++
  for(const c of a?.crews??[])if(c!==exclude&&c.town===town&&c.good===good)n+=c.load?.count??1
  return n
}
export function validLoad(load:SupplyLoad){
  return !!load&&typeof load==='object'&&!Array.isArray(load)&&
    Object.keys(load).every(k=>k==='count'||k==='goal'||k==='queued')&&
    Number.isSafeInteger(load.goal)&&Number.isSafeInteger(load.count)&&
    load.count>0&&load.count<=load.goal&&load.goal<=STORE_LIMIT&&
    (load.queued===true||load.queued===undefined&&load.goal<=2)
}

export function supplyQuote(f:Frame,town:number,good:Ware,preview=0):SupplyQuote{
  const b=f.basin,j=b?.journey,o=j?.opening,w=j?.wealth,home=b?.frontier?.towns[town],a=o?.estate
  const crew=occupied(a,town,good)
  if(crew)return {blocked:crew.full?'full':'busy',crew,seconds:crewSeconds(crew,f.tick),price:crew.price*(crew.load?.count??1)}
  if(!home||!j||!w||!o||f.outcome!==null||j.pass?.expedition||home.owner!==0||home.danger||
    !o.offers.some(p=>p.town===town))return {blocked:'town'}
  const stored=stock(w.stores[town],good),pending=incoming(b.frontier!.wagons,a,town,good,w)
  if(stored>=STORE_LIMIT)return {blocked:'full'}
  const queued=queuedUnits(o.queue?.towns[town]?.items,good)
  const gate=w.crown.gate
  if((queued||preview)&&stored&&gate?.town===town&&gate.lit===undefined&&tribute.some(g=>g===good))return {blocked:'reserved'}
  // A selected upgrade may already be queued. Never add the two estimates.
  const goal=Math.min(STORE_LIMIT,Math.max(queued,stored+preview))
  if(pending&&(stored+pending>=STORE_LIMIT||goal>stored&&stored+pending>=goal))return {blocked:'incoming'}
  const request=goal>stored?{goal,count:goal-stored-pending,...(queued>=goal?{queued:true as const}:{})}:undefined
  const data=b.teams[0].explored??'',towns=b.frontier!.towns
  const captain=j.realms?.captain??(f.visiting?1:0)
  const closed=(id:number)=>w.crown.embargo===id||w.princes.disputes?.some(d=>
    d.town===id&&d.state==='war'&&d.until>f.tick&&d.captain===captain)
  const friendly=(t:FrontierTown)=>!t.danger&&!t.orcs&&t.owner!==1&&!closed(t.id)&&
    (t.owner===0?o.offers.some(p=>p.town===t.id):exploredCell(data,t))&&
    !j.afterlife?.bells.some(q=>q.state==='black'&&dist2(q,t)<4)
  return findSource(home,good,{a,towns,w,data,tick:f.tick,felled:j.road?.felled??[],breaches:j.walking?.breaches??[],
    request,friendly,market:t=>{
      const id=t.id
      if(closed(town)||t.owner===-1&&visibility(f,0,t)!==2||
        gate?.town===id&&gate.lit===undefined&&tribute.some(g=>g===good))return 0
      const protect=o.offers.some(p=>p.town===id&&p.cost===good&&!p.project)
      return exportableUnits(w.stores[id],good,j.diaspora?.houses.find(h=>h.town===id),protect)
    }})
}

// The desk searches its last snapshot, while an authorized project searches
// the issuing captain's chart. Both must respect the same routes and prices.
type SearchArea={
  a?:Estate;towns:FrontierTown[];w:WealthView;data:string;tick:number
  felled:readonly {id:number}[];breaches:readonly {y:number}[];budget?:number
  request?:SupplyLoad
  friendly:(t:FrontierTown)=>boolean;market:(t:FrontierTown)=>number
}
type SourceQuote=Pick<SupplyQuote,'order'|'price'|'seconds'|'remaining'>&{blocked?:SupplyPause}

// Split a work team across a single gathering area. Each extra unit names
// a distinct explored, unreserved resource, never a second yield from the
// primary tree, mine or field. A different area needs a separate journey.
function nearbyLoads(home:FrontierTown,first:Source,at:Vec,want:number,area:SearchArea){
  const extras:NonNullable<SupplyCrew['extras']>=[]
  if(want<=1)return extras
  const {a,w,tick,felled,data,friendly,towns}=area,good=first.good
  const local=(p:Vec)=>dist2(p,at)<=SQUARE_REACH**2&&(p.x-MID.x)*(at.x-MID.x)>=0
  if(good==='timber'||good==='steel'){
    const kind=good==='timber'?'tree':'rock'
    const max=(distance(home,at)+SQUARE_REACH)**2
    for(const p of nearby(home,kind,data)){
      if(dist2(p,home)>max)break
      if(first.source===kind&&first.id===p.id||!local(p)||reserved(a,kind,p.id,good)||
        (kind==='rock'?(a?.rocks[p.id]??0)>tick:felled.some(t=>t.id===p.id)))continue
      extras.push({source:kind,id:p.id})
      if(extras.length===want-1)return extras
    }
  }
  for(const [id,p] of w.riches.fields.entries()){
    if(first.source==='field'&&first.id===id||p.good!==good||p.sealed!==undefined||(p.pickedUntil??0)>tick||
      !local(p)||!exploredCell(data,p)||!friendly(towns[p.town])||reserved(a,'field',id,good))continue
    extras.push({source:'field',id})
    if(extras.length===want-1)break
  }
  return extras
}
function findSource(home:FrontierTown,good:Ware,area:SearchArea):SourceQuote{
  const {a,towns,w,data,tick,felled,breaches,budget,friendly,market}=area,town=home.id
  let broken=false
  const reachable=(p:Vec)=>{
    if((p.x-MID.x)*(home.x-MID.x)>=0||CROSSINGS.some(y=>!breaches.some(b=>b.y===y)))return true
    broken=true
    return false
  }
  function offer(source:Source['source'],id:number,p:Vec,price=0):SourceQuote{
    const plan=trip(home,p,breaches)
    if(!plan)return {blocked:'bridge'}
    const order:DispatchOrder={action:'dispatch',town,good,source,id,price,serial:a?.serial??0}
    const request=area.request
    if(request){
      const count=source==='market'?Math.min(request.count,market(towns[id]),
        Math.floor(Math.min(w.crown.coins,budget??Infinity)/price)):
        1+nearbyLoads(home,order,p,request.count,area).length
      order.load={...request,count}
    }
    const remaining=request?request.count-order.load!.count:0
    return {order,price:price*(order.load?.count??1),seconds:Math.ceil(plan.ticks/60),remaining}
  }
  let closest=Infinity,field=-1
  for(const [id,p] of w.riches.fields.entries()){
    if(p.good!==good||p.sealed!==undefined||(p.pickedUntil??0)>tick||!exploredCell(data,p)||
      !friendly(towns[p.town])||reserved(a,'field',id,good)||!reachable(p))continue
    const d=dist2(home,p)
    if(d<closest){field=id;closest=d}
  }
  if(good==='timber'||good==='steel'){
    const kind=good==='timber'?'tree':'rock'
    for(const p of nearby(home,kind,data)){
      if(dist2(home,p)>=closest)break
      if(reserved(a,kind,p.id,good)||(kind==='rock'?(a?.rocks[p.id]??0)>tick:felled.some(t=>t.id===p.id))||!reachable(p))continue
      return offer(kind,p.id,p)
    }
  }
  if(field>=0)return offer('field',field,w.riches.fields[field])

  // A remembered field is a valid destination. Market stock is only quoted
  // under our own banner or while a discovered neutral square is in sight.
  let seller:FrontierTown|undefined,cheapest=Infinity,capacity=0
  for(const t of towns){
    const id=t.id
    if(id===town||!friendly(t)||reserved(a,'market',id,good))continue
    const available=market(t)
    if(!available||!reachable(t))continue
    const price=priceAt(good,w.stores[id].specialty)
    cheapest=Math.min(cheapest,price)
    if(price>w.crown.coins||budget!==undefined&&price>budget)continue
    // Prefer a market able to fill the order, then use price and duration.
    const canBuy=Math.min(area.request?.count??1,available,Math.floor(Math.min(w.crown.coins,budget??Infinity)/price))
    const difference=budget!==undefined&&seller?price-priceAt(good,w.stores[seller.id].specialty):0
    if(canBuy>capacity||canBuy===capacity&&(difference<0||!difference&&dist2(home,t)<closest)){
      capacity=canBuy;closest=dist2(home,t);seller=t
    }
  }
  if(seller)return offer('market',seller.id,seller,priceAt(good,w.stores[seller.id].specialty))
  if(cheapest<Infinity)return {blocked:budget!==undefined&&cheapest>budget?'budget':'coins',price:cheapest}
  return {blocked:broken?'bridge':'unknown'}
}

function friendlySource(b:Basin,t:FrontierTown){
  const j=b.journey!
  return !t.danger&&!t.orcs&&!j.nations.crown.closed(t.id)&&!isEmbargoed(b,t.id)&&
    !j.unliving.occupied(t)&&(t.owner===0?j.opening!.construction.held(t):
      t.owner===-1&&b.survey[0].known(t)&&(t.site>=0?b.sites[t.site]:b.wilderness[t.wild]).owner===-1)
}

function liveArea(b:Basin,a:Estate,home:FrontierTown,good:Ware,budget?:number):SearchArea{
  const j=b.journey!,n=j.nations,closed=n.crown.closed(home.id)||isEmbargoed(b,home.id)
  return {a,budget,towns:b.frontier!.towns,w:j.wealth,data:b.teams[0].explored??'',
    tick:b.game.tick,felled:j.road.felled,breaches:j.walking.breaches,friendly:t=>friendlySource(b,t),
    market:t=>!closed&&(t.owner===0||b.survey[0].live(t))&&n.exportable(t.id,good)?
      exportableUnits(n.view.stores[t.id],good,j.guilds.house(t.id),j.opening!.construction.needs(t.id,good)):0}
}
function outstanding(b:Basin,a:Estate,town:number,good:Ware,load:SupplyLoad,exclude?:SupplyCrew){
  const j=b.journey!
  const goal=load.queued?Math.min(load.goal,queuedUnits(j.opening!.queue?.towns[town]?.items,good)):load.goal
  return Math.max(0,goal-stock(j.wealth.stores[town],good)-incoming(b.frontier!.wagons,a,town,good,j.wealth,exclude))
}
export function projectQuote(b:Basin,a:Estate,home:FrontierTown,good:Material,budget:number):SourceQuote{
  const j=b.journey!,n=j.nations,closed=n.crown.closed(home.id)||isEmbargoed(b,home.id)
  const goal=Math.min(STORE_LIMIT,queuedUnits(j.opening!.queue?.towns[home.id]?.items,good))
  const request:SupplyLoad={goal,count:0,queued:true}
  request.count=outstanding(b,a,home.id,good,request)
  if(!request.count)return {blocked:'incoming'}
  const quote=findSource(home,good,{...liveArea(b,a,home,good,budget),request})
  if(budget&&quote.blocked==='unknown'&&(closed||b.frontier!.towns.some(t=>
    t.id!==home.id&&(t.owner===0&&j.opening!.construction.held(t)||t.owner===-1&&b.survey[0].live(t))&&
    (n.crown.closed(t.id)||isEmbargoed(b,t.id))&&stock(n.view.stores[t.id],good)>0)))quote.blocked='embargo'
  return quote
}

// Recheck only the named source, both when leaving and when collecting.
// A missing tree must never turn into a purchase, even for a wealthy ruler.
function sourceAt(b:Basin,a:Estate,q:Source,pickup=false):Vec|undefined{
  const {source,id,good,price,town}=q,j=b.journey!,n=j.nations,survey=b.survey[0],now=b.game.tick
  if(source==='market'){
    const t=b.frontier!.towns[id]
    if(!t||id===town||!friendlySource(b,t)||n.crown.closed(town)||isEmbargoed(b,town)||
      !pickup&&t.owner===-1&&!survey.live(t)||price!==priceAt(good,n.view.stores[id].specialty)||
      price>n.crown.view.coins||!n.exportable(id,good))return
    return t
  }
  if(price!==0)return
  if(source==='field'){
    const p=n.riches.view.fields[id]
    if(p&&p.good===good&&p.sealed===undefined&&(p.pickedUntil??0)<=now&&survey.known(p)&&
      friendlySource(b,b.frontier!.towns[p.town]))return p
    return
  }
  const p=original(id)
  if(!p||p.kind!==source||!survey.known(p))return
  if(source==='tree'&&good==='timber'&&!j.road.felled.some(t=>t.id===id))return p
  if(source==='rock'&&good==='steel'&&(a.rocks[id]??0)<=now)return p
}

type Phase=Extract<EstateNews,{kind:'supplyCrew'}>['phase']
function report(b:Basin,c:SupplyCrew,phase:Phase,remaining=0){
  const count=(c.load?.count??1)+(phase==='delivered'?c.unloaded??0:0)
  b.journey!.report({kind:'supplyCrew',town:c.town,good:c.good,phase,paid:phase==='loaded'?count*c.price:0,
    ...(count>1?{count}:{}),...(remaining?{remaining}:{})})
}
export function dispatchCrew(b:Basin,a:Estate,t:FrontierTown,q:DispatchOrder,project=false){
  const {town,good,source,id,price,load}=q,j=b.journey!,start=b.game.tick
  if(!wares.includes(good)||!Number.isSafeInteger(id)||occupied(a,town,good)||reserved(a,source,id,good)||
    stock(j.wealth.stores[town],good)>=STORE_LIMIT)return false
  const dest=sourceAt(b,a,q),plan=dest&&trip(t,dest,j.walking.breaches)
  if(!plan||!dest)return false
  const c:SupplyCrew={town,good,source,id,price,captain:b.game.seatId,...plan.route,start,done:start+plan.ticks}
  if(load!==undefined){
    if(!validLoad(load)||!materials.some(g=>g===good)||
      load.queued&&load.goal>queuedUnits(j.opening!.queue?.towns[town]?.items,good))return false
    const want=outstanding(b,a,town,good,load)
    if(load.count>want||price*load.count>j.nations.crown.view.coins)return false
    const area=liveArea(b,a,t,good)
    if(source==='market'){
      if(load.count>area.market(area.towns[id]))return false
    }else if(load.count>1){
      const extras=nearbyLoads(t,q,dest,load.count,area)
      if(extras.length+1!==load.count)return false
      c.extras=extras
    }
    c.load={...load}
    if(want>load.count)c.remainder=want-load.count
  }
  if(project)c.project=true
  const crews=a.crews??=[]
  crews.push(c)
  report(b,c,'sent',c.remainder)
  return true
}

function collectUnit(b:Basin,a:Estate,c:SupplyCrew,extra?:NonNullable<SupplyCrew['extras']>[number]){
  const q=extra?{...c,...extra}:c
  const {source,id,good,price}=q,j=b.journey!,now=b.game.tick
  const dest=sourceAt(b,a,q,true)
  if(!dest||dist2(c.to,dest)>(extra?SQUARE_REACH**2:0))return false
  switch(source){
    case 'tree':return j.crossing.collect(original(id),facing(c.from,dest),true)
    case 'rock':a.rocks[id]=now+24*60;break
    case 'field':j.nations.riches.view.fields[id].pickedUntil=now+18*60;break
    case 'market':
      if(!j.nations.take(id,undefined,good))return false
      j.nations.crown.view.coins-=price
  }
  return true
}

function collect(b:Basin,a:Estate,c:SupplyCrew,max:number){
  if(c.source==='market'){
    let bought=0
    while(bought<max&&collectUnit(b,a,c))bought++
    return bought
  }
  let count=Number(collectUnit(b,a,c))
  for(const p of c.extras??[]){
    if(count>=max)break
    if(collectUnit(b,a,c,p))count++
  }
  return count
}

// A manual trip may exhaust a patch. Continue at another known *free*
// patch only for the unfilled balance, never for a new or larger project.
function finishTrip(b:Basin,a:Estate,t:FrontierTown,c:SupplyCrew,phase:'delivered'|'failed'){
  const remaining=c.remainder&&c.load?Math.min(c.remainder,outstanding(b,a,c.town,c.good,c.load)):0
  report(b,c,phase,remaining)
  if(!remaining||!c.load||c.project||c.price||b.journey!.opening!.queue?.towns[c.town]?.supply)return
  const w=b.journey!.wealth
  const goal=stock(w.stores[c.town],c.good)+incoming(b.frontier!.wagons,a,c.town,c.good,w)+remaining
  const request={...c.load,goal,count:remaining}
  b.game.asCaptain(c.captain,()=>{
    const {order}=findSource(t,c.good,{...liveArea(b,a,t,c.good,0),request})
    if(order&&!order.price)dispatchCrew(b,a,t,order)
  })
}

export function advanceCrews(b:Basin,a:Estate){
  const j=b.journey!,now=b.game.tick,crews=a.crews!
  for(let i=crews.length-1;i>=0;i--){
    const c=crews[i],t=b.frontier!.towns[c.town]
    if(t.danger||!j.opening!.construction.held(t)||
      !c.full&&c.bridge!==undefined&&j.walking.breaches.some(g=>g.y===c.bridge)){
      c.paused??=now
      continue
    }
    if(c.paused!==undefined){
      c.start+=now-c.paused
      c.done+=now-c.paused
      delete c.paused
    }
    if(!c.loaded){
      if(now<(c.start+c.done)/2)continue
      const plan=j.opening!.queue?.towns[c.town]?.supply
      const want=c.load?Math.min(c.load.count+(c.remainder??0),outstanding(b,a,c.town,c.good,c.load,c)):1
      const max=Math.min(want,c.load?.count??1)
      if(!max){
        crews.splice(i,1)
        continue
      }
      const authorized=!c.project||!!plan&&plan.captain===c.captain&&plan.spent+max*c.price<=plan.budget
      const count=authorized?b.game.asCaptain(c.captain,()=>collect(b,a,c,max)):0
      delete c.extras
      if(want>count&&c.load)c.remainder=want-count
      else delete c.remainder
      if(!count){
        crews.splice(i,1)
        finishTrip(b,a,t,c,'failed')
        continue
      }
      if(c.load)c.load.count=count
      if(c.project&&plan)plan.spent+=count*c.price
      c.loaded=true
      report(b,c,'loaded',c.remainder)
    }
    if(now<c.done)continue
    // Unload at the gate if all shelves filled in transit. That parcel
    // waits for space without tying up the crew for unrelated orders.
    let left=c.load?.count??1
    while(left&&supplyLocal(b,t,c.good))left--
    if(left){
      if(c.load&&left<c.load.count){
        c.unloaded=(c.unloaded??0)+c.load.count-left
        c.load.count=left
      }
      if(!c.full)report(b,c,'full')
      c.full=true
      continue
    }
    crews.splice(i,1)
    finishTrip(b,a,t,c,'delivered')
  }
}
