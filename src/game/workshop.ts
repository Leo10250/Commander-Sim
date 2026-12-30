import type { Dispatch } from './content'
import type { Caravan, Craft, Hybrid, Workshop } from './diaspora'
import type { FrontierTown } from './frontier'
import { MID, TILT, dist2 } from './model'

export const WORKSHOP_TICKS=390

// The destination preview and the actual intake must run the same recipe.
export function invention(t:FrontierTown,crafts:Craft[]):Hybrid{
  const has=(k:Craft)=>crafts.includes(k),c=t.culture
  // A forge already supplies the metalwork. A cargo of storm crystals
  // arriving during the journey must not turn the promised dragon into a wolf.
  if(has('dragon') && (c==='forge'||has('machine')))return 'ironwing'
  if(has('machine') && has('spirit'))return 'relic'
  if(has('wolf') && has('storm'))return 'thunder'
  const first=crafts[0]
  if(first==='dragon')return 'skyaxe'
  if(first==='giant')return c==='orchard'?'garden':'steam'
  if(first==='spirit')return c==='orc'?'relic':'mercy'
  if(first==='storm')return 'thunder'
  if(first==='wolf')return 'ironwolf'
  if(first==='mirror')return 'glass'
  if(first==='alien')return c==='forge'?'bolt':'blink'
  if(first==='stone')return c==='orchard'?'garden':'warden'
  return c==='orc'?'steam':c==='raider'?'blink':'bolt'
}

export function previewLesson(t:FrontierTown,craft:Craft,q?:Workshop){
  const known=q?.crafts.includes(craft)??false
  const role=known?q!.unit:invention(t,[craft,...(q?.crafts??[])])
  return {role,previous:q?.unit,known,hostile:!!t.orcs||t.owner===1}
}

// An escort can change the destination at any square. Keep the original
// road available even if the hero happens to be beside another workshop.
function destination(dest:FrontierTown,craft:Craft,q?:Workshop){
  const {role,previous,known,hostile}=previewLesson(dest,craft,q)
  return [dest.id,dest.owner,+hostile,role,previous,+known].join(':')
}

export function teacherTarget(w:Caravan,dest:FrontierTown,q?:Workshop){
  return ['guilds','send',w.id,destination(dest,w.craft,q)].join(':')
}

export function coachTarget(q:Workshop,to:FrontierTown,school?:Workshop){
  const craft=q.crafts[0]
  return ['guilds','master',q.town,q.unit,q.made,craft,destination(to,craft,school)].join(':')
}

export const hireTarget=(q:Workshop,squad:number)=>['guilds','recruit',q.town,q.unit,q.made,squad].join(':')

export function receivingSquad(t:FrontierTown,squads:(Dispatch|null)[]){
  return 1+squads.findIndex(q=>q && !q.scout && q.mission!=='return' &&
    dist2(q,t)<118**2 && dist2(q.center,t)<175**2)
}

// A civilian sent from home prefers a peaceful destination on this bank
// where bringing a new craft actually changes the class being trained.
export function teacherRoute(towns:FrontierTown[], houses:Workshop[], from:FrontierTown,
  craft:Craft, occupied:(t:FrontierTown)=>boolean){
  const score=(t:FrontierTown)=>{
    const {role,previous,known,hostile}=previewLesson(t,craft,houses.find(q=>q.town===t.id))
    return (dist2(t,from)+840**2)*(t.owner===0?.54:1)*
      ((t.x<MID.x)===(from.x<MID.x)?1:2.8)*(known?32:role===previous?6:1)*
      (hostile?1000:t.danger?5:1)
  }
  return towns.filter(t=>t.id!==from.id&&!occupied(t)).sort((a,b)=>score(a)-score(b))[0]
}

// The south-west road belongs to the refugee quarter. Keep the hall and
// the door its recruits walk out of together, even while a town grows.
export function workshopYard(t:FrontierTown){
  return {x:t.x+[73,87,107,125,138][t.rank],y:t.y+[53,65,72,82,89][t.rank]/TILT}
}
