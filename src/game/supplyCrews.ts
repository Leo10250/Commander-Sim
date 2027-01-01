import { BANK, CROSSINGS } from './atlas'
import type { Basin } from './basin'
import { tribute } from './charters'
import { priceAt, wares, type DispatchOrder, type Estate, type EstateNews, type SupplyCrew, type Ware } from './estateRules'
import type { FrontierTown } from './frontier'
import { roadPoint } from './kingsRoad'
import { landmarks, original, type Landmark } from './landscape'
import { MID, dist2, facing, type Frame, type Vec } from './model'
import { isEmbargoed } from './reprisals'
import { supplyLocal } from './settlementService'
import { exploredCell, visibility } from './vision'
import { exportable, stock, STORE_LIMIT } from './wealth'

export type SupplyQuote={
  order?:DispatchOrder
  seconds?:number
  blocked?:'town'|'busy'|'full'|'unknown'|'coins'
  price?:number
  crew?:SupplyCrew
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
  a?.crews?.some(c=>!c.loaded&&c.source===source&&c.id===id&&c.good===good)

export function supplyQuote(f:Frame,town:number,good:Ware):SupplyQuote{
  const b=f.basin,j=b?.journey,o=j?.opening,w=j?.wealth,home=b?.frontier?.towns[town],a=o?.estate
  const crew=occupied(a,town,good)
  if(crew)return {blocked:crew.full?'full':'busy',crew,seconds:crewSeconds(crew,f.tick),price:crew.price}
  if(!home||!j||!w||!o||f.outcome!==null||j.pass?.expedition||home.owner!==0||home.danger||
    !o.offers.some(p=>p.town===town))return {blocked:'town'}
  if(stock(w.stores[town],good)>=STORE_LIMIT)return {blocked:'full'}
  const data=b.teams[0].explored??'',towns=b.frontier!.towns
  const captain=j.realms?.captain??(f.visiting?1:0)
  const closed=(id:number)=>w.crown.embargo===id||w.princes.disputes?.some(d=>
    d.town===id&&d.state==='war'&&d.until>f.tick&&d.captain===captain)
  const friendly=(t:FrontierTown)=>!t.danger&&!t.orcs&&t.owner!==1&&!closed(t.id)&&
    (t.owner===0?o.offers.some(p=>p.town===t.id):exploredCell(data,t))&&
    !j.afterlife?.bells.some(q=>q.state==='black'&&dist2(q,t)<4)
  function offer(source:Source['source'],id:number,p:Vec,price=0):SupplyQuote{
    const plan=trip(home!,p,j!.walking?.breaches??[])
    if(!plan)return {blocked:'unknown'}
    const order:DispatchOrder={action:'dispatch',town,good,source,id,price,serial:a?.serial??0}
    return {order,price,seconds:Math.ceil(plan.ticks/60)}
  }
  let closest=Infinity,field=-1
  for(const [id,p] of w.riches.fields.entries()){
    if(p.good!==good||p.sealed!==undefined||(p.pickedUntil??0)>f.tick||!exploredCell(data,p)||
      !friendly(towns[p.town])||reserved(a,'field',id,good))continue
    const d=dist2(home,p)
    if(d<closest){field=id;closest=d}
  }
  if(good==='timber'||good==='steel'){
    const kind=good==='timber'?'tree':'rock'
    for(const p of nearby(home,kind,data)){
      if(dist2(home,p)>=closest)break
      if(reserved(a,kind,p.id,good)||(kind==='rock'?(a?.rocks[p.id]??0)>f.tick:j.road?.felled.some(t=>t.id===p.id)))continue
      return offer(kind,p.id,p)
    }
  }
  if(field>=0)return offer('field',field,w.riches.fields[field])

  // A remembered field is a valid destination. Market stock is only quoted
  // under our own banner or while a discovered neutral square is in sight.
  let seller:FrontierTown|undefined,cheapest=Infinity
  const gate=w.crown.gate
  if(!closed(town))for(const t of towns){
    const id=t.id
    if(id===town||!friendly(t)||t.owner===-1&&visibility(f,0,t)!==2||reserved(a,'market',id,good)||
      gate?.town===id&&gate.lit===undefined&&tribute.some(g=>g===good))continue
    const protect=o.offers.some(p=>p.town===id&&p.cost===good&&!p.project)
    if(!exportable(w.stores[id],good,j.diaspora?.houses.find(h=>h.town===id),protect))continue
    const price=priceAt(good,w.stores[id].specialty)
    cheapest=Math.min(cheapest,price)
    if(price<=w.crown.coins&&dist2(home,t)<closest){closest=dist2(home,t);seller=t}
  }
  if(seller)return offer('market',seller.id,seller,priceAt(good,w.stores[seller.id].specialty))
  return cheapest<Infinity?{blocked:'coins',price:cheapest}:{blocked:'unknown'}
}

// Recheck only the named source, both when leaving and when collecting.
// A missing tree must never turn into a purchase, even for a wealthy ruler.
function sourceAt(b:Basin,a:Estate,q:Source,pickup=false):Vec|undefined{
  const {source,id,good,price,town}=q,j=b.journey!,n=j.nations,survey=b.survey[0],now=b.game.tick
  const friendly=(t:FrontierTown)=>!t.danger&&!t.orcs&&!n.crown.closed(t.id)&&!isEmbargoed(b,t.id)&&
    !j.unliving.occupied(t)&&(t.owner===0?j.opening!.construction.held(t):
      t.owner===-1&&survey.known(t)&&(t.site>=0?b.sites[t.site]:b.wilderness[t.wild]).owner===-1)
  if(source==='market'){
    const t=b.frontier!.towns[id]
    if(!t||id===town||!friendly(t)||n.crown.closed(town)||isEmbargoed(b,town)||
      !pickup&&t.owner===-1&&!survey.live(t)||price!==priceAt(good,n.view.stores[id].specialty)||
      price>n.crown.view.coins||!n.exportable(id,good))return
    return t
  }
  if(price!==0)return
  if(source==='field'){
    const p=n.riches.view.fields[id]
    if(p&&p.good===good&&p.sealed===undefined&&(p.pickedUntil??0)<=now&&survey.known(p)&&
      friendly(b.frontier!.towns[p.town]))return p
    return
  }
  const p=original(id)
  if(!p||p.kind!==source||!survey.known(p))return
  if(source==='tree'&&good==='timber'&&!j.road.felled.some(t=>t.id===id))return p
  if(source==='rock'&&good==='steel'&&(a.rocks[id]??0)<=now)return p
}

type Phase=Extract<EstateNews,{kind:'supplyCrew'}>['phase']
function report(b:Basin,c:SupplyCrew,phase:Phase){
  b.journey!.report({kind:'supplyCrew',town:c.town,good:c.good,phase,paid:phase==='loaded'?c.price:0})
}
export function dispatchCrew(b:Basin,a:Estate,t:FrontierTown,q:DispatchOrder){
  const {town,good,source,id,price}=q,j=b.journey!,start=b.game.tick
  if(!wares.includes(good)||!Number.isSafeInteger(id)||occupied(a,town,good)||reserved(a,source,id,good)||
    stock(j.wealth.stores[town],good)>=STORE_LIMIT)return false
  const dest=sourceAt(b,a,q),plan=dest&&trip(t,dest,j.walking.breaches)
  if(!plan)return false
  const c:SupplyCrew={town,good,source,id,price,captain:b.game.seatId,...plan.route,start,done:start+plan.ticks}
  const crews=a.crews??=[]
  crews.push(c)
  report(b,c,'sent')
  return true
}

function collect(b:Basin,a:Estate,c:SupplyCrew){
  const {source,id,good,price}=c,j=b.journey!,now=b.game.tick
  const dest=sourceAt(b,a,c,true)
  if(!dest||dist2(c.to,dest)>0)return false
  switch(source){
    case 'tree':return j.crossing.collect(original(id),facing(c.from,c.to),true)
    case 'rock':a.rocks[id]=now+24*60;break
    case 'field':j.nations.riches.view.fields[id].pickedUntil=now+18*60;break
    case 'market':
      if(!j.nations.take(id,undefined,good))return false
      j.nations.crown.view.coins-=price
  }
  return true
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
      if(!b.game.asCaptain(c.captain,()=>collect(b,a,c))){
        report(b,c,'failed')
        crews.splice(i,1)
        continue
      }
      c.loaded=true
      report(b,c,'loaded')
    }
    if(now<c.done)continue
    // Unload at the gate if all shelves filled in transit. That parcel
    // waits for space without tying up the crew for unrelated orders.
    if(!supplyLocal(b,t,c.good)){
      if(!c.full)report(b,c,'full')
      c.full=true
      continue
    }
    report(b,c,'delivered')
    crews.splice(i,1)
  }
}
