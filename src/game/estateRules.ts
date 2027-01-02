import type { ProjectKind } from './townWorks'
import type { Good } from './wealth'
import { dist2, type Side, type Vec } from './model'

export type BuildingKind = ProjectKind | 'farm'
export const materials = ['timber','steel','fruit'] as const
export type Material = typeof materials[number]
export type Price = Partial<Record<Material,number>>
export const wares = ['timber','steel','fruit','glass','storm','spores','scale','scrap'] as const
export type Ware = typeof wares[number]
export type Pack = Partial<Record<Ware,number>>
// A pack is eight material stacks. Only a town store limits units per stack.
export const FIELD_REACH = 134
export const TOOL_REACH = 78
export const SQUARE_REACH = 260
export const farmCost: Price = {timber:1}
export const volume = (pack:Pack={}) => wares.reduce((n,g) => n+(pack[g]??0),0)
export const priceAt = (g:Ware,specialty:Good) => g===specialty?1:g==='scale'||g==='scrap'?3:2
export const worksite = (h:Vec,t:Vec,field?:Vec) =>
  dist2(h,t)<=SQUARE_REACH**2 || !!field && dist2(h,field)<=FIELD_REACH**2

// A quote, worker command and saved job all name the exact improvement. Tier
// II keeps the two options open. A specialization is permanent for this plot.
export const specs = {
  tower:     {kind:'tower',     tier:2, seconds:8,  cost:{timber:1,steel:1}},
  marksman:  {kind:'tower',     tier:3, seconds:12, cost:{timber:1,steel:2}},
  volley:    {kind:'tower',     tier:3, seconds:12, cost:{timber:2,steel:1}},
  barracks:  {kind:'barracks',  tier:2, seconds:9,  cost:{steel:1,fruit:1}},
  bastion:   {kind:'barracks',  tier:3, seconds:12, cost:{timber:1,steel:2}},
  muster:    {kind:'barracks',  tier:3, seconds:12, cost:{timber:1,fruit:2}},
  infirmary: {kind:'infirmary', tier:2, seconds:7,  cost:{fruit:1,timber:1}},
  hospice:   {kind:'infirmary', tier:3, seconds:10, cost:{fruit:2,timber:1}},
  rescue:    {kind:'infirmary', tier:3, seconds:10, cost:{fruit:2,steel:1}},
  farm:      {kind:'farm',      tier:2, seconds:7,  cost:{timber:1,fruit:1}},
  orchard:   {kind:'farm',      tier:3, seconds:10, cost:{fruit:2,timber:1}},
  hatchery:  {kind:'farm',      tier:3, seconds:10, cost:{timber:2,steel:1}},
} as const satisfies Record<string,{kind:BuildingKind;tier:number;seconds:number;cost:Price}>
export type Upgrade=keyof typeof specs
export type Improvement={
  kind:BuildingKind
  town:number
  level?:Upgrade
  job?:{target:Upgrade;start:number;done:number;paused?:number}
}
export function options(p:Improvement):Upgrade[] {
  if(p.job)return []
  const tier=p.level?specs[p.level].tier:1
  return (Object.keys(specs) as Upgrade[]).filter(id=>specs[id].kind===p.kind && specs[id].tier===tier+1)
}
export const rank=(level?:Upgrade)=>level?specs[level].tier:1
export const towerStats = {
  base:     {range:356, damage:54,  radius:67, cooldown:84, delay:.43},
  tower:    {range:410, damage:68,  radius:72, cooldown:72, delay:.36},
  marksman: {range:590, damage:210, radius:45, cooldown:95, delay:.19},
  volley:   {range:415, damage:42,  radius:90, cooldown:70, delay:.35},
}
export const wardens = {
  base:     {count:2, hp:225, replace:30},
  barracks: {count:3, hp:250, replace:25},
  bastion:  {count:3, hp:430, replace:25},
  muster:   {count:5, hp:250, replace:15},
}
export const RESCUE_THRESHOLD=.4
export const routineCare=(amount:number)=>Math.min(amount,Math.ceil(amount*.4))
export const care = {
  base:      {radius:265, amount:24, hero:64,  period:180},
  infirmary: {radius:300, amount:32, hero:84,  period:150},
  hospice:   {radius:440, amount:42, hero:105, period:150},
  rescue:    {radius:300, amount:85, hero:180, period:120},
}

export type Crop='greens'|'fruit'
export type Season={left:number;total:number}
export type Farm=Vec & Improvement & {
  kind:'farm'; start:number;done:number;paused?:number
  crop?:Season & {plant:Crop;yield:number}
  coop?:Season & {yield:number}
  // Missing in earlier saves. Preserve a crop or a hen the player already paid for.
  preferred?:Crop
  henhouse?:boolean
  pendingFruit?:number
  hen?:boolean
  greens:number
  eggs:number
}
// Orders predating project loads still mean one unit, even after a reload.
export type SupplyLoad={count:number;goal:number;queued?:true}
export type DispatchOrder={
  action:'dispatch';serial:number;town:number;good:Ware
  source:'tree'|'rock'|'field'|'market';id:number;price:number
  load?:SupplyLoad
}
export type MerchantTradeOrder={
  action:'caravanBuy'|'caravanSell';serial:number;merchant:number;voyage:number
  from:number;town:number;cargo:Ware;good:Ware;price:number
}
export type SupplyCrew=Omit<DispatchOrder,'action'|'serial'> & {
  captain:Side;from:Vec;to:Vec;bridge?:number
  start:number;done:number;paused?:number;loaded?:true;full?:true
  project?:true
  extras?:{source:'tree'|'rock'|'field';id:number}[]
  remainder?:number
  unloaded?:number
}
export type SupplyPause='bridge'|'reserved'|'budget'|'coins'|'unknown'|'embargo'|'incoming'
export type Estate={
  pack:Pack
  farms:Farm[]
  rocks:Record<number,number>
  crews?:SupplyCrew[]
  serial:number
}
export const farmTasks=['greens','fruit','henhouse','sell','meal'] as const
export type FarmTask=typeof farmTasks[number]
export const preferredCrop=(p:Farm):Crop=>p.preferred??p.crop?.plant??'greens'
export const hasHenhouse=(p:Farm)=>!!(p.henhouse||p.hen||p.coop||p.level==='hatchery')
export type HarvestOrder =
  | {action:'gather';field:number;good:Ware}
  | {action:'extract';kind:'tree'|'rock';id:number}
export const harvestKind=(source:HarvestOrder)=>source.action==='gather'?'field/'+source.good:source.kind
export const MAX_HARVEST_SOURCES=wares.length+2
export type EstateOrder=(
  | DispatchOrder
  | MerchantTradeOrder
  | HarvestOrder
  | {action:'harvestNearby';sources:HarvestOrder[]}
  | {action:'buy';town:number;good:Ware;price:number}
  | {action:'deposit';town:number}
  | {action:'place';town:number}
  | {action:'work';town:number;task:FarmTask}
  | {action:'upgrade';town:number;target:Upgrade}
) & {serial:number}
export type EstateNews=
  | {kind:'caravanTrade';name:string;town:number;good:Ware;price:number;sold:boolean}
  | {kind:'supplyCrew';town:number;good:Ware;phase:'sent'|'loaded'|'failed'|'full'|'delivered'|'lost'|SupplyPause;paid:number;count?:number;remaining?:number}
  | {kind:'forage';good:Ware;count:number;full?:boolean}
  | {kind:'market';town:number;good?:Ware;count:number;paid:number}
  | {kind:'farm';town:number;task:FarmTask|'place'|'ready'|'pick'|'raise'|'feed'|'eggs';amount:number;crop?:Crop}
  | {kind:'upgrade';town:number;target:Upgrade;ready:boolean}
  | {kind:'defenseReward';town:number;points:number}

export const growSeconds=(plant:Crop,level?:Upgrade)=>
  (plant==='greens'?20:36)*(level==='orchard'?.5:level?.75:1)
export const eggSeconds=(chick:boolean,level?:Upgrade)=>
  (chick?30:20)*(level==='hatchery'?.5:level?.8:1)
export const yieldCount=(boosted:boolean)=>boosted?2:1
