import type { Basin } from './basin'
import type { OpeningView } from './opening'
import type { Side, Vec } from './model'
import { crewBusy, estate, startQueuedWork } from './estates'
import { materials, options, specs, type BuildingKind, type DispatchOrder, type Estate, type Material,
  type Price, type SupplyPause, type Ware } from './estateRules'
import { buildSpec, projectMaterial, queuedUnits, type BuildItem } from './buildCosts'
import { dispatchCrew, incoming, projectQuote } from './supplyCrews'
import { stock, type Exchange } from './wealth'

export { buildSpec, buildSeconds, projectMaterial, type BuildItem } from './buildCosts'
type Preparation={captain:Side;budget:number;spent:number;blocked?:SupplyPause;retry?:number}
export type TownQueue = {revision:number;items:BuildItem[];noPlot?:boolean;supply?:Preparation}
export type BuildQueue = {towns:Record<number,TownQueue>}
export type QueueOrder = BuildItem & {town:number;revision:number;action:'add'|'up'|'down'|'cancel'|'gather'|'buy'|'stop';grant?:Vec;budget?:number}

// Four plots, at most three inputs each and two coins per input. Runtime
// authorization is narrower: only matching deficits of the first job.
const maxBudget=4*3*2
export function supplyLimit(items:readonly BuildItem[],store:Exchange,coins:number){
  const cost=buildSpec(items[0]).cost
  let count=0
  for(const g of materials){
    const have=stock(store,g)
    if((cost[g]??0)>have)count+=queuedUnits(items,g)-have
  }
  return Math.min(coins,2*count)
}
export function validQueueOrder(o:QueueOrder,size:number) {
  return !!o && typeof o==='object' && !Array.isArray(o) &&
    Number.isSafeInteger(o.town) && o.town>=0 && o.town<size &&
    Number.isSafeInteger(o.revision) && o.revision>=0 &&
    ['add','up','down','cancel','gather','buy','stop'].includes(o.action) &&
    (o.action==='buy'?Number.isSafeInteger(o.budget)&&o.budget!>0&&o.budget!<=maxBudget:o.budget===undefined) &&
    (o.kind==='farm'||typeof o.kind==='string'&&Object.hasOwn(projectMaterial,o.kind)) &&
    (o.grant===undefined||o.action==='add'&&o.kind!=='farm'&&o.target===undefined&&
      !!o.grant&&Number.isFinite(o.grant.x)&&Number.isFinite(o.grant.y)) &&
    (o.target===undefined||typeof o.target==='string'&&Object.hasOwn(specs,o.target)&&specs[o.target].kind===o.kind)
}
function existing(o:OpeningView,town:number,kind:BuildingKind) {
  return kind==='farm'?o.estate?.farms.find(p=>p.town===town):o.works.find(p=>p.town===town&&p.kind===kind)
}

// Each plot can have just one pending order. A branch choice always names
// the exact next upgrade. Reordering can never invalidate a prerequisite.
function available(o:OpeningView,town:number,item:BuildItem){
  const p=existing(o,town,item.kind)
  return item.target?!!p&&options(p).includes(item.target):!p
}

export function queueOrder(b:Basin,cmd:QueueOrder) {
  const j=b.journey,o=j?.opening
  if(!j||!o||j.pass?.expedition||b.game.outcome!==null||!validQueueOrder(cmd,b.frontier!.towns.length))return false
  const {town,kind,target,revision,action}=cmd,t=b.frontier!.towns[town]
  const q:TownQueue=o.queue?.towns[town]??{items:[],revision:0}
  if(!o.construction.held(t)||revision!==q.revision)return false
  const index=q.items.findIndex(i=>i.kind===kind)
  const first=q.items[0]
  if(cmd.grant){
    // The first grant starts now, even on the paused tick. Keep the desk
    // open so the player can arrange the rest before returning to the road.
    const site=cmd.grant
    if(o.project||kind==='farm'||!o.offers.some(a=>a.town===town&&a.kind===kind&&!a.reason&&
      !a.cost&&a.site.x===site.x&&a.site.y===site.y)||!o.build(kind,town))return false
  }else if(action==='add'){
    // Do not silently convert a stale paid order into a first grant.
    if(!o.project||index>=0||!available(o,town,cmd))return false
    q.items.push(target?{kind,target}:{kind})
  }else{
    if(index<0||q.items[index].target!==target)return false
    if(action==='gather'||action==='buy'){
      if(index||q.supply||!o.project||!available(o,town,first))return false
      const cost=buildSpec(first).cost,store=j.wealth.stores[town]
      if(!materials.some(g=>(cost[g]??0)>stock(store,g))||
        action==='buy'&&cmd.budget!>supplyLimit(q.items,store,j.nations.crown.view.coins))return false
      q.supply={captain:b.game.seatId,budget:cmd.budget??0,spent:0}
      prepare(b,estate(b),town,q)
    }else if(action==='stop'){
      if(index||!q.supply)return false
      stopPreparation(o.estate,town,q)
    }else if(action==='cancel')q.items.splice(index,1)
    else{
      const to=index+(action==='up'?-1:1)
      if(to<0||to>=q.items.length)return false
      ;[q.items[index],q.items[to]]=[q.items[to],q.items[index]]
    }
  }
  if(q.supply&&first!==q.items[0])stopPreparation(o.estate,town,q)
  q.revision++
  delete q.noPlot
  const queue:BuildQueue=o.queue??={towns:{}}
  queue.towns[town]=q
  return true
}

// Never redirect a paid trip to the new head. Cancel unladen trips at once,
// but let a crew carrying an existing purchase finish its delivery.
function stopPreparation(a:Estate|undefined,town:number,q:TownQueue){
  delete q.supply
  const crews=a?.crews
  if(!crews)return
  for(let i=crews.length-1;i>=0;i--){
    const c=crews[i]
    if(c.town!==town||!c.project)continue
    if(c.loaded){delete c.project;delete c.remainder}
    else crews.splice(i,1)
  }
}

function prepare(b:Basin,a:Estate,town:number,q:TownQueue){
  const j=b.journey!,o=j.opening!,t=b.frontier!.towns[town],now=b.game.tick
  const plan=q.supply!,item=q.items[0],cost=buildSpec(item).cost
  const needed=materials.filter(g=>(cost[g]??0)>stock(j.wealth.stores[town],g))
  const held=o.construction.held(t)
  if(!held||!o.project||!available(o,town,item)||!needed.length){
    if(!held)j.report({kind:'supplyCrew',town,good:materials.find(g=>cost[g])!,phase:'lost',paid:0})
    stopPreparation(a,town,q)
    q.revision++
    return
  }
  const pause=(phase:SupplyPause,good:Ware)=>{
    if(phase!==plan.blocked)j.report({kind:'supplyCrew',town,good,phase,paid:0})
    plan.blocked=phase
  }
  const crew=a.crews?.find(c=>c.town===town&&!c.full)
  const reserved=materials.find(g=>cost[g]&&j.nations.crown.needs(town,g))
  if(crew?.project&&!crew.loaded&&(reserved||!needed.some(g=>g===crew.good))){
    a.crews!.splice(a.crews!.indexOf(crew),1)
    return
  }
  if(t.danger)return
  if(reserved)return pause('reserved',reserved)
  if(crew){
    if(crew.bridge!==undefined&&j.walking.breaches.some(g=>g.y===crew.bridge))pause('bridge',crew.good)
    else delete plan.blocked
    return
  }
  if((plan.retry??0)>now)return
  // Search all shortages before buying anything. The estate shared by two
  // rulers still uses the authorizing captain's market and embargoes.
  b.game.asCaptain(plan.captain,()=>{
    let best:DispatchOrder|undefined,reason:SupplyPause='unknown',short:Material=needed[0]
    const remaining=plan.budget-plan.spent,headBill:Price={}
    for(const good of needed){
      const pending=incoming(b.frontier!.wagons,a,town,good,j.wealth)
      const head=cost[good]!-stock(j.wealth.stores[town],good)-pending
      if(head<=0){
        if(reason==='unknown'){reason='incoming';short=good}
        continue
      }
      const quote=projectQuote(b,a,t,good,remaining)
      if(quote.order)headBill[good]=head*quote.order.price
      if(quote.order&&(!best||quote.order.price<best.price))best=quote.order
      if(best?.price===0)break
      if(quote.blocked&&quote.blocked!=='unknown'){
        reason=quote.blocked
        short=good
      }
    }
    if(best?.price&&best.load){
      // Never pay for a later job at the expense of this one's other input.
      const other=needed.reduce((sum,g)=>sum+(g===best!.good?0:headBill[g]??0),0)
      const allowed=Math.max(headBill[best.good as Material]!,remaining-other)
      best.load.count=Math.min(best.load.count,Math.floor(allowed/best.price))
    }
    if(best&&dispatchCrew(b,a,t,best,true)){
      delete plan.retry
      delete plan.blocked
    }else{
      pause(reason,short)
      plan.retry=now+60
    }
  })
}

// Recheck the actual banner and stock *before* pickup. A caravan, partner
// or manual deposit can fill the deficit while the crew is still outbound.
export function advancePreparations(b:Basin,a:Estate,queue:BuildQueue){
  for(const key in queue.towns){
    const q=queue.towns[key]
    if(q.supply)prepare(b,a,Number(key),q)
  }
}

// One shared queue per town, even in cooperative play where packs are
// private. A queued job never takes goods from either player's pack.
export function advanceQueue(b:Basin,queue:BuildQueue) {
  const j=b.journey!,o=j.opening!,market=j.nations
  if(!o.project||j.pass?.expedition||b.game.outcome!==null)return
  for(const key in queue.towns){
    const town=Number(key),q=queue.towns[town],t=b.frontier!.towns[town]
    if(!q.items.length||!t||!o.construction.held(t)||t.danger||crewBusy(b,town))continue
    const item=q.items[0]
    if(available(o,town,item)){
      const {cost}=buildSpec(item)
      if(materials.some(g=>cost[g]&&(market.crown.needs(town,g)||stock(market.view.stores[town],g)<cost[g]!)))continue
      const started=item.target||item.kind==='farm' ?
        startQueuedWork(b,town,item.target) : o.construction.start(item.kind,town,true)
      if(!started){q.noPlot=true;continue}
    }
    // A recaptured plot may have already been built by another ruler.
    if(q.supply)stopPreparation(o.estate,town,q)
    q.items.shift()
    q.revision++
    delete q.noPlot
  }
}
