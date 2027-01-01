import type { Dispatch } from './content'
import type { Craft, Hybrid, Workshop } from './diaspora'
import type { FrontierTown } from './frontier'
import type { Deposit } from './riches'
import { CAMPS, TILT, dist2, type Vec } from './model'
import { wildPlaces } from './wilderness'

export const WORKSHOP_TICKS=390

// Independent settlements and old training records still use local recipes.
export function invention(t:FrontierTown,crafts:Craft[]):Hybrid{
  const has=(k:Craft)=>crafts.includes(k),c=t.culture
  // A forge already supplies the metalwork.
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

// Local tools determine the default equipment, not the captain's knowledge.
export const localCraft={forge:'wolf',orchard:'spirit',orc:'stone',raider:'storm'} as const
const traditions={
  skyaxe:'dragon',ironwolf:'wolf',mercy:'spirit',blink:'alien',ironwing:'dragon',
  steam:'giant',relic:'spirit',warden:'stone',garden:'stone',thunder:'storm',
  glass:'mirror',bolt:'machine'
} as const satisfies Record<Hybrid,Craft>
const roles=Object.keys(traditions) as Hybrid[]

export function trainingOptions(t:FrontierTown,q:Workshop,observed?:readonly Hybrid[]){
  if(t.owner!==0||t.id!==q.town)return []
  return roles.filter(role=>role!==q.unit&&(!observed||observed.includes(role)))
}

// Every specialty has a permanent route in its native habitat, even if
// the last rival company of its kind dies before the player arrives.
// Geography alone determines the routes. No soldier, encounter, RNG or
// campaign-graph slots are consumed by an unarmed travelling patrol.
export type Habitat='roost'|'lair'|'spring'|'camp'|'caldera'|'stockade'|'bell'|'fruit'|'steel'|'storm'|'glass'|'timber'|'cache'
export type PatrolPost=Vec & {role:Hybrid;habitat:Habitat;phase:number}
export type Patrol=Vec & {role:Hybrid;face:number}
const habitats:Record<Hybrid,Habitat>={
  skyaxe:'roost',ironwolf:'lair',mercy:'spring',blink:'camp',ironwing:'caldera',steam:'stockade',
  relic:'bell',warden:'timber',garden:'fruit',thunder:'storm',glass:'glass',bolt:'steel'
}
const posts=new WeakMap<Deposit[],PatrolPost[]>()
export function patrolPosts(fields:Deposit[],bells:readonly Vec[]){
  const cached=posts.get(fields)
  if(cached)return cached
  const places=wildPlaces()
  const result:PatrolPost[]=[]
  for(const [i,role] of roles.entries()){
    let habitat=habitats[role]
    let choices:readonly Vec[]=habitat==='bell'?bells:
      [...places.filter(p=>p.kind===habitat),...fields.filter(p=>p.good===habitat)]
    if(!choices.length){
      habitat='cache'
      choices=places.filter(p=>p.kind==='cache')
    }
    // Prefer a clear stretch outside the starting camp. Spread encounters
    // out so two adjacent deposits do not reveal a whole line-up at once.
    const ranked=[...choices].sort((p,q)=>dist2(p,CAMPS[0])-dist2(q,CAMPS[0]))
    const dest=ranked.find(p=>dist2(p,CAMPS[0])>750**2&&result.every(a=>dist2(a,p)>910**2))??
      ranked.find(p=>result.every(a=>dist2(a,p)>260**2))??ranked[0]
    result.push({role,habitat,x:dest.x,y:dest.y,phase:i*2.4})
  }
  posts.set(fields,result)
  return result
}
export function patrolAt(p:PatrolPost,tick:number):Patrol{
  const angle=p.phase+tick/92
  return {role:p.role,x:p.x+56*Math.cos(angle),y:p.y+56*Math.sin(angle),face:angle+Math.PI/2}
}

export function originalCraft(t:FrontierTown,q:Workshop,role:Hybrid){
  const known=q.origins?.[role]
  if(known)return known
  // A new town has one tradition. Recover earlier instructors in old
  // campaigns by checking the original recipes in chronological order.
  if(q.crafts.length===1)return invention(t,q.crafts)===role?q.crafts[0]:traditions[role]
  for(let i=q.crafts.length-1;i>=0;i--){
    if(invention(t,q.crafts.slice(i))===role)return q.crafts[i]
  }
  return traditions[role]
}

// A switch can be ordered from Towns. Bind it to the exact school, current
// production and hire quote so a stale co-op screen cannot retarget it.
export const trainingTarget=(q:Workshop,role:Hybrid)=>
  ['guilds','train',q.town,q.established,q.unit,q.made,role].join(':')

export const hireTarget=(q:Workshop,squad:number)=>['guilds','recruit',q.town,q.unit,q.made,squad].join(':')

export function receivingSquad(t:FrontierTown,squads:(Dispatch|null)[]){
  return 1+squads.findIndex(q=>q && !q.scout && !q.convoy && q.mission!=='return' &&
    dist2(q,t)<118**2 && dist2(q.center,t)<175**2)
}

// The south-west road belongs to the refugee quarter. Keep the hall and
// the door its recruits walk out of together, even while a town grows.
export function workshopYard(t:FrontierTown){
  return {x:t.x+[73,87,107,125,138][t.rank],y:t.y+[53,65,72,82,89][t.rank]/TILT}
}
