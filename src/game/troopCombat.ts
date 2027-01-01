import { FIELD_HEAL_WINDOW, TYPES, machine, isSupport, type Kind, type Ability } from './content'
import { servicePower } from './merit'
import { dist2, type Vec } from './model'

// Combat rules use seconds for attack cadence and simulation ticks for
// timed conditions. Map-specific geometry, orders and damage stay outside.
type Arm={kind:Kind}
type Mark=Arm & {hp:number;max?:number;duty?:Vec;retiring?:number}
export type TroopCondition={
  struckAt?:number; tendedAt?:number; inspiredUntil?:number; coveredUntil?:number; slowedUntil?:number
}
type Patient=Mark & TroopCondition

export const raider=(k:Kind)=>TYPES[k].job==='raid'&&k!=='hunter'
export const siegeAttack=(k:Ability)=>k==='ram'||k==='shell'
export const aimedAttack=(k:Ability)=>
  k==='charge'||k==='beam'||k==='dive'||k==='shell'||k==='spell'||k==='slam'
export const windupSeconds=(k:Ability)=>k==='shell'?1.37:1.11
export const pursuitRange=(k:Kind)=>{
  const spec=TYPES[k]
  return spec.reach>=100?spec.reach+19:raider(k)?172:siegeAttack(spec.attack)?231:111
}
export function canEngage(k:Kind,v:Mark){
  const s=TYPES[k]
  return s.reach>=100||s.air||!TYPES[v.kind].air||(v.retiring??0)>0
}
export function targetWeight(u:Arm,v:Mark){
  const weight=raider(u.kind)&&(isSupport(v.kind)||v.duty)?.22:siegeAttack(TYPES[u.kind].attack)?1.45:1
  return weight*prey(u,v)
}
export function attackSeconds(u:Mark & TroopCondition,now:number,roll:number,horn=1){
  const spec=TYPES[u.kind]
  return spec.period*((u.inspiredUntil??0)>now?.85:1)*
    (u.kind==='furyAxe'&&u.hp<spec.hp*.65?.70:1)*(.91+roll*.2)*horn
}

export const shellFalloff=(d:number,r:number)=>Math.max(.19,1-.8*d/Math.max(1,r))

export function treatmentScore(u:Arm,v:Patient,now:number,distanceSq:number,sameGroup=true,positioning=false){
  const spec=TYPES[v.kind],max=v.max??spec.hp
  if(v===u||!v.hp||v.hp>=max||spec.major||
    now-(v.struckAt??-1000)>FIELD_HEAL_WINDOW*60||!positioning&&now-(v.tendedAt??-1000)<62)return 0
  const mechanical=machine(v.kind)
  if(mechanical&&u.kind!=='repairDrone')return 0
  return (sameGroup?1:.6)*(mechanical?1.9:1)*(1-v.hp/max)-distanceSq/(TYPES[u.kind].reach**2*7)
}
export function applyTreatment(u:Arm & {merit?:number},v:Patient,now:number){
  const before=v.hp
  v.hp=Math.min(v.max??TYPES[v.kind].hp,v.hp+Math.round(TYPES[u.kind].damage*servicePower(u)))
  v.tendedAt=now
  if(u.kind==='shaman')v.inspiredUntil=now+102
  if(u.kind==='priest')v.slowedUntil=0
  if(u.kind==='regenerator')v.coveredUntil=Math.max(v.coveredUntil??0,now+55)
  return v.hp-before
}

export function prey(u: Arm, v: Mark) {
  const k = u.kind
  if (k === 'laser' && TYPES[v.kind].air) return 0.35
  if (k === 'veilKnife' && (isSupport(v.kind) || TYPES[v.kind].attack === 'heal')) return 0.16
  if (k === 'orcHunter' || k === 'swarm' || k === 'ravager') return v.hp / (v.max??TYPES[v.kind].hp) < 0.5 ? 0.45 : 1
  if (k === 'thrower' && TYPES[v.kind].job === 'raid') return 0.41
  if (k === 'interceptor') return TYPES[v.kind].air ? 0.28 : 1
  if (k === 'gunner' && TYPES[v.kind].job === 'raid') return 0.59
  if (k === 'fireBow' || k === 'siegeMage') return TYPES[v.kind].job === 'line' ? 0.77 : 1
  return 1
}
export function contactPower(u: Arm, v: Mark) {
  if (u.kind === 'pike' && TYPES[v.kind].job === 'raid') return 2
  if (u.kind === 'laser' && TYPES[v.kind].air) return 1.42
  if (u.kind === 'thrower' && (TYPES[v.kind].job === 'raid' || TYPES[v.kind].air)) return 1.41
  if (u.kind === 'orcHunter' && v.hp < (v.max??TYPES[v.kind].hp) * 0.5) return 1.22
  if (u.kind === 'furyAxe' && (v.kind === 'armored' || v.kind === 'shield' || v.kind === 'drakeGuard'))
    return 1.34
  if (u.kind === 'alienGuard' && machine(v.kind)) return 1.25
  if (u.kind === 'veilKnife' && isSupport(v.kind)) return 1.53
  if ((u.kind === 'wolfRider' || u.kind === 'outrider') && v.duty) return 1.52
  if (u.kind === 'ravager' && v.hp < (v.max??TYPES[v.kind].hp) * 0.44) return 1.44
  return 1
}

export function contactEffects(u:Patient,v:Patient,now:number,hp=u.hp){
  if(u.kind==='spitter'&&v.hp&&!TYPES[v.kind].major)v.slowedUntil=now+56
  if(u.kind==='frostColossus'&&v.hp)v.slowedUntil=now+144
  if(u.kind==='mutant'&&hp<TYPES[u.kind].hp*.5)u.coveredUntil=now+29
}
export function arcReach(k:Kind){
  if (
    k !== 'demolisher' &&
    k !== 'spitter' &&
    k !== 'furyAxe' &&
    k !== 'behemoth' &&
    k !== 'tempest' &&
    k !== 'stormRay' &&
    k !== 'spellblade' &&
    k !== 'fireBow' &&
    k !== 'giant' &&
    k !== 'drakeKnight' &&
    k !== 'scout' &&
    k !== 'gunner'
  )
    return 0
  return k==='stormRay'?90:k==='scout'?48:k==='tempest'||k==='spellblade'?43:k==='giant'?38:30
}
export const arcPower=(k:Kind)=>k==='furyAxe'||k==='behemoth'?.68:k==='spitter'?.60:
  k==='tempest'||k==='stormRay'?.75:k==='gunner'?.41:.48
export function arcHits(u:Arm&Vec,v:Vec,a:Arm&Vec){
  const k=u.kind
  const far=k==='spitter'||k==='tempest'||k==='stormRay'||k==='fireBow'||k==='gunner'
  if(far)return true
  if(TYPES[a.kind].air)return false
  if(k!=='scout')return dist2(u,a)<=(TYPES[k].reach+23)**2
  // A wyvern lance only continues straight through the first rank.
  const dx=v.x-u.x,dy=v.y-u.y,x=a.x-v.x,y=a.y-v.y
  return dx*x+dy*y>0&&(dx*y-dy*x)**2<=12**2*(dx*dx+dy*dy)
}
