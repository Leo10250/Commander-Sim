import type { Good } from './wealth'
import type { Owner } from './content'
import type { FrontierTown } from './frontier'
import type { StewardView } from './stewards'
import { dist2, type Vec } from './model'

export function nearResidents(h:Vec,t:FrontierTown,halls?:readonly StewardView[]){
  return !!t.life && (dist2(h,t)<=310**2 || t.life.projects.some(p=>dist2(p,h)<=145**2) ||
    !!halls?.some(v=>v.town===t.id&&v.line&&dist2(v,h)<=150**2))
}

export const callings=['watch','refuge','market','forge','harvest'] as const
export type Calling = typeof callings[number]
export const HIGHLAND_WORK_SECONDS=180
export type Resident={
  name:string; craft:Calling; from?:number
  highland?:{arrived:number;seconds:number;made:number}
}
export type Motive='defenses'|'refugees'|'settlers'|'trade'|'arms'|'peace'|'wounded'|'captain'|'service'|'supplies'
export type Reason={why:Motive; count:number; from?:number; helped?:true}
export type Succession={
  mentor:string; heir:Resident; reason:Reason; start:number; seconds:number; total:number
  inherited?:number; uses:number; last?:number; generation:number; previous?:string
}
export type LocalWork=Vec & {
  kind:Calling; lead:Resident; reason:Reason; start:number; seconds:number; total:number
  done?:number; uses:number; last?:number
  line?:Succession
}
export type LocalMoment={
  event:'settled'|'defended'|'trade'|'hosted'|'changed'|'started'|'opened'|'served'|'grew'|'taught'
    |'lesson'|'inherited'|'legacy'|'mountainSmith'|'passHeld'|'passBreach'|'passShelter'|'highlander'|'firstBatch'|'supplied'
  at:number; count?:number; good?:Good; from?:number; owner?:Owner; kind?:Calling; name?:string
  mentor?:string; craft?:Calling; gift?:StewardView['gift']; reason?:Reason
}
export type SettlementLife={
  residents:Resident[]; history:LocalMoment[]; projects:LocalWork[]
  backing?:Calling; active?:Calling; pause?:'danger'|'occupied'|'people'|'lodge'
  trade:number; defenses:number; refugees:number; peaceful:number; settlers:number
  visited?:number; returned?:number; trial?:true
  successionTrial?:true
}
// An active project keeps its crew. A resident may otherwise sponsor
// their own proposal for the next free plot. This is also the UI quote.
export type ProjectHelp={kind:Calling;seconds:number}
// Compare what the delivery will do, not the ticking construction clock.
// A crew can take up to 45s off the remaining work on the quoted project.
export type ProjectOffer='stock'|Calling|`advance/${Calling}`
export function projectOffer(help?:ProjectHelp):ProjectOffer{
  return !help?'stock':help.seconds?`advance/${help.kind}`:help.kind
}
export function projectHelp(t:FrontierTown,craft?:Calling):ProjectHelp|undefined{
  const l=t.life
  if(!l)return
  const active=l.projects.find(p=>p.done===undefined)
  if(active){
    if(l.pause)return
    const seconds=Math.min(45,active.total-active.seconds-1)
    if(seconds>0)return {kind:active.kind,seconds}
    return
  }
  if(craft&&!l.backing&&l.projects.length<2&&!l.projects.some(p=>p.kind===craft)&&
    l.residents.some(r=>r.craft===craft))return {kind:craft,seconds:0}
}
export type SettlementReport={
  kind:'settlement'; town:number; event:'started'|'opened'|'return'|'served'|'lesson'|'inherited'|'legacy'|'home'
  work:Calling; lead:Resident; reason:Reason; uses:number
  line?:Succession; gift?:StewardView['gift']
}

// A door picks its own resident. The square follows the most recent
// change, so the field prompt and the open conversation always agree.
export function residentFocus(t:FrontierTown,h:Vec,halls:readonly StewardView[]=[]):
  {resident:Resident;work?:LocalWork;hall?:StewardView}{
  const l=t.life!
  const places:(LocalWork|StewardView)[]=[...l.projects,...halls.filter(v=>v.town===t.id&&v.line)]
  const date=(p:LocalWork|StewardView)=>p.line?.inherited??p.line?.start??('lead' in p?p.done??p.start:0)
  const door=places.filter(p=>dist2(h,p)<=('lead' in p?145:150)**2).sort((a,b)=>dist2(h,a)-dist2(h,b))[0]
  const p=door??places.sort((a,b)=>date(b)-date(a))[0]
  const newcomer=l.residents.findLast(r=>r.highland)
  if(newcomer&&!door&&(!p||newcomer.highland!.arrived>date(p)))return {resident:newcomer}
  if(!p)return {resident:l.residents[0]}
  return 'lead' in p?{resident:p.line?.heir??p.lead,work:p}:{resident:p.line!.heir,hall:p}
}
