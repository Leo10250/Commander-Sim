import { TYPES, type Kind, type Mob, type Owner } from './content'
import type { Order, Side, Vec } from './model'
import type { Drill } from './legion'
import type { CrownView } from './eternalCrown'

export type DeadRole='ghoul'|'revenant'|'knight'|'caller'|'king'|'giant'|'dragon'|'wagon'|'anchor'|'standard'
export const hearseCapacity=10
export type Memory={
  id:number; kind:Kind; gear:number; side:Owner; name?:string; drill?:Drill; town?:number
  color?:number; serial?:number; vesper?:boolean; captain?:Side
}
export type Grave=Memory & Vec & {at:number; claimed?:number}
export function graveRole(g:Grave):DeadRole {
  const k=g.kind
  if(g.vesper || k==='dragon' || k==='fireDrake')return 'dragon'
  if(k==='giant' || k==='titan' || k==='frostColossus')return 'giant'
  if(g.name || k==='graveKnight')return 'knight'
  return g.gear || TYPES[k].hp>=60 || TYPES[k].reach>90?'revenant':'ghoul'
}
export type DeadMark={
  role:DeadRole; home:number; ally:boolean; born:number; memory?:Memory; captain?:Side
  rank?:number; moving?:boolean; cast?:number; shattered?:number; cargo?:number; broken?:boolean
  leader?:number; pause?:number; escort?:number
  command?:{order:Order;post?:Vec}
}
export type Dead=Mob & {undead:DeadMark}
export type Bell=Vec & {
  id:number; town:number; state:'blight'|'black'|'free'|'bound'; at:number
  level:number; souls:number; bones:number; known:boolean; siege?:number; wild?:number; captain?:Side
  source?:number; reserve?:number; relief?:number; next?:number; rebuild?:number
  lastMarch?:{at:number;count:number;to:number}
}
export function boundCaller(m:Dead,bells:Bell[]){
  if(m.undead.role==='caller')return bells.find(t=>t.id===m.undead.home&&t.state==='bound')
}
export function mobileDead(m:Dead,bells:Bell[],seat:Side){
  return m.hp>0&&m.undead.ally&&(m.undead.captain??0)===seat&&!boundCaller(m,bells)
}
export type Rite='raise'|'burn'|'sever'|'recall'|'bite'|'bind'|'purify'|'return'|'claim'|'siphon'|'crush'|'beam'|'volley'|'call'|'sweep'|'grasp'|'build'|'fall'|'curse'|'ward'|'crown'|'shock'
export type RiteCue=Vec & {kind:Rite; at:number; tx:number; ty:number; wind:number; live:number; radius:number; ally:boolean; source?:number; captain?:Side}
export type UnlivingView={
  bells:Bell[]; graves:Grave[]; allies:Dead[]; cues:RiteCue[]; crown:CrownView
  /** Snapshot of actual army capacity, irrespective of first-life slots. */
  ranks?:{used:number;limit:number;summoned:number}
  capacity?:number
  king?:number; anchor?:number; anchorKnown:boolean; returns:number; rebirth?:number
  relic?:Vec; choice?:number; target?:number; hunt?:Vec
  moon?:import('./bloodMoon').MoonView
  discovered:boolean; procession?:number; blood?:number; last?:{kind:string;at:number;name?:string}
}
