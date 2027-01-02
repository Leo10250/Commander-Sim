import { WORKSHOPS } from '../game/content'
import { FIELD_REACH, TOOL_REACH, volume, type HarvestOrder } from '../game/estateRules'
import { obstaclesNear } from '../game/landscape'
import { canBuild, expectPlot, nearEdit } from '../game/map'
import { dist2, type Frame } from '../game/model'
import { visibility } from '../game/vision'
import { say, t } from '../i18n'
import { marketTown, orderAction } from './estatePlans'
import type { FieldAction } from './fieldActions'
import { townName } from './frontierText'
import { preview } from './insight'
import { goodName } from './wealthNames'

export function combineNearbyHarvest(f:Frame,actions:FieldAction[]){
  if(actions.length<2)return actions
  const sources:HarvestOrder[]=[]
  for(const a of actions){
    const order=a.message?.type==='estate'?a.message.order:undefined
    if(order?.action==='extract')sources.push({action:order.action,kind:order.kind,id:order.id})
    else if(order?.action==='gather')sources.push({action:order.action,field:order.field,good:order.good})
    else return actions
  }
  const action=orderAction(f,say('Gather nearby resources','采集附近物资'),{action:'harvestNearby',sources})
  const goods=sources.map(s=>goodName(s.action==='gather'?s.good:s.kind==='tree'?'timber':'steel'))
  return [{...action,spot:actions[0].spot,detail:goods.join(' · ')}]
}

// Always name the target in the order. A tracked source wins over a closer
// one of the same kind. A rock and a tree count as distinct sources.
export function nearbyWork(f:Frame, local:FieldAction[], lead?:string) {
  const h=f.heroes[0],b=f.basin!,j=b.journey!,o=j.opening!,estate=o.estate
  if(!j.wealth)return
  const count=volume(estate?.pack),towns=b.frontier!.towns
  const detail=say('Pack ','行囊 ')+count
  const sources:FieldAction[]=[]
  const fields=j.wealth.riches.fields
  const seen=new Set<string>()
  const ready:number[]=[]
  fields.forEach((p,i)=>{
    if(p.sealed===undefined&&(p.pickedUntil??0)<=f.tick&&dist2(p,h)<=FIELD_REACH**2&&visibility(f,0,p)===2)ready.push(i)
  })
  ready.sort((a,c)=>Number('gather/'+c===lead)-Number('gather/'+a===lead)||dist2(fields[a],h)-dist2(fields[c],h))
  for(const field of ready){
    const good=fields[field].good
    if(seen.has(good))continue
    seen.add(good)
    sources.push({...orderAction(f,say('Gather ','采集')+goodName(good),{action:'gather',field,good}),id:'gather/'+field,spot:fields[field],detail})
  }
  const near=obstaclesNear(h,TOOL_REACH)
    .filter(p=>(p.kind==='tree'||(estate?.rocks[p.id]??0)<=f.tick)&&visibility(f,0,p)===2)
    .sort((a,c)=>Number('extract/'+c.id===lead)-Number('extract/'+a.id===lead)||dist2(h,a)-dist2(h,c))
  for(const spot of near){
    const {id,kind}=spot
    if(seen.has(kind))continue
    seen.add(kind)
    const label=kind==='tree'?say('Chop heartwood','伐木 · 心木'):say('Mine Sunsteel','采矿 · 日钢')
    sources.push({...orderAction(f,label,{action:'extract',kind,id}),id:'extract/'+id,spot,detail})
  }
  // The departure gate is built directly into a rocky ridge. Its stone
  // backdrop must not add a second menu to every departure.
  const pass=local.some(a=>a.id==='pass')
  const gather=pass?sources.filter(a=>a.id===lead||!a.id.startsWith('extract/')):sources
  local.push(...gather)

  const held=(id:number)=>o.offers.some(p=>p.town===id)
  const farm=estate?.farms.find(p=>dist2(p,h)<=FIELD_REACH**2&&held(p.town))
  if(farm)local.push({id:'farm',spot:farm,town:farm.town,label:say('Manage farm','管理农庄'),detail:townName(towns[farm.town])})
  const shop=marketTown(f)
  if(shop)local.push({id:'supplies',town:shop.id,label:say('Buy supplies','购买物资'),detail:townName(shop)})
  // A captain, resident or farm already opens this same town desk. Keep
  // those visits one press away, even when they stand in the square.
  const town=towns.find(t=>t.owner===0&&!t.danger&&held(t.id)&&
    (dist2(h,t)<FIELD_REACH**2||o.works.some(p=>p.town===t.id&&dist2(h,p)<108**2)))
  if(town&&o.project&&(o.result==='saved'||j.founded)&&!j.ready&&(!local.some(a=>a.town===town.id&&a.id!=='stock')||lead==='supplies')){
    if(count||lead==='supplies')local.push({id:'supplies',town:town.id,label:say('Town supplies','城镇物资'),detail:townName(town)+' · '+detail})
    else local.push({id:'build',town:town.id,label:say('Manage town','管理城镇'),detail:townName(town)})
  }
}

// The normal standalone plot prompt keeps its release-to-confirm behavior.
// When it would be hidden by the road prompt, include that same quote in F.
export function includePlot(f:Frame,local:FieldAction[]) {
  const b=f.basin!,team=b.teams[0],h=f.heroes[0]
  if(!canBuild(b,0)||team.editing>=0)return
  const slot=nearEdit(b,0,h)
  if(slot>=0){
    const p=b.buildings[slot]
    local.push({id:'service',town:p.site,slot,label:say('Manage ','管理')+t(p.kind)})
  }
  const p=team.focus
  if(!local.length||!p||local.some(a=>a.pickup?.action===p.action&&a.pickup.target===p.target))return
  // A town desk already links to Royal works for this exact square.
  // Omit the redundant shortcut, keeping visits to a captain one press.
  if(WORKSHOPS.some(k=>p.action===k)&&local.some(a=>a.town!==undefined&&
    ['build','residents','captain','farm','supplies'].includes(a.id)&&b.frontier!.towns[a.town]?.site===p.target))return
  const hint=preview(f,0,p)
  if(!hint.blocked)local.push({id:'plot',label:hint.main,detail:hint.result,context:hint.note,pickup:expectPlot(b,p)})
}
