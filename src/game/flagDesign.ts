import type { Side } from './model'

// Only indices travel with the founding oath. Colour and ownership are
// derived from the kingdom, so a coat of arms can't impersonate a rival.
export type FlagDesign = { shape:number; pattern:number; emblem:number }
export const flagChoices = { shape:3, pattern:4, emblem:6 } as const
export function defaultFlag(seat:Side,shared:boolean):FlagDesign {
  return {shape:shared?0:seat?2:1,pattern:shared?0:3,emblem:0}
}
export function validFlag(value:unknown):value is FlagDesign {
  if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).length!==3)return false
  const v=value as FlagDesign
  for(const key of ['shape','pattern','emblem'] as const){
    if(!Object.hasOwn(v,key)||!Number.isInteger(v[key])||v[key]<0||v[key]>=flagChoices[key])return false
  }
  return true
}
