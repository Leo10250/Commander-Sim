import { farmCost, materials, specs, type BuildingKind, type Price, type Upgrade, type Ware } from './estateRules'

export const projectMaterial = {tower:'timber',barracks:'steel',infirmary:'fruit'} as const
export const buildSeconds = {tower:7,barracks:9,infirmary:6,farm:6}
export type BuildItem = {kind:BuildingKind;target?:Upgrade}

export function buildSpec(item:BuildItem):{seconds:number;cost:Price} {
  if(item.target)return specs[item.target]
  return {seconds:buildSeconds[item.kind],cost:item.kind==='farm'?farmCost:{[projectMaterial[item.kind]]:1}}
}

export function queuedUnits(items:readonly BuildItem[]|undefined,good:Ware){
  const material=materials.find(k=>k===good)
  return material&&items?items.reduce((n,item)=>n+(buildSpec(item).cost[material]??0),0):0
}
