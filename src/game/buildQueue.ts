import type { Basin } from './basin'
import type { OpeningView } from './opening'
import type { Vec } from './model'
import { crewBusy, startQueuedWork } from './estates'
import { farmCost, materials, options, specs, type BuildingKind, type Price, type Upgrade } from './estateRules'
import { stock } from './wealth'

export const projectMaterial = {tower:'timber',barracks:'steel',infirmary:'fruit'} as const
export const buildSeconds = {tower:7,barracks:9,infirmary:6,farm:6}
export type BuildItem = {kind:BuildingKind;target?:Upgrade}
export type TownQueue = {revision:number;items:BuildItem[];noPlot?:boolean}
export type BuildQueue = {towns:Record<number,TownQueue>}
export type QueueOrder = BuildItem & {town:number;revision:number;action:'add'|'up'|'down'|'cancel';grant?:Vec}

export function buildSpec(item:BuildItem):{seconds:number;cost:Price} {
  if(item.target)return specs[item.target]
  return {seconds:buildSeconds[item.kind],cost:item.kind==='farm'?farmCost:{[projectMaterial[item.kind]]:1}}
}
export function validQueueOrder(o:QueueOrder,size:number) {
  return !!o && typeof o==='object' && !Array.isArray(o) &&
    Number.isSafeInteger(o.town) && o.town>=0 && o.town<size &&
    Number.isSafeInteger(o.revision) && o.revision>=0 &&
    ['add','up','down','cancel'].includes(o.action) &&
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
    if(action==='cancel')q.items.splice(index,1)
    else{
      const to=index+(action==='up'?-1:1)
      if(to<0||to>=q.items.length)return false
      ;[q.items[index],q.items[to]]=[q.items[to],q.items[index]]
    }
  }
  q.revision++
  delete q.noPlot
  const queue:BuildQueue=o.queue??={towns:{}}
  queue.towns[town]=q
  return true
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
    q.items.shift()
    q.revision++
    delete q.noPlot
  }
}
