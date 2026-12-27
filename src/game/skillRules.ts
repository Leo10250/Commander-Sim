import {CD, LIGHT_VS_ARMOR, type Fighter,type Strike} from './model'
import type {TeamView} from './content'
import {attackShape} from './weapons'

/** Values shared by hit resolution, timers, animation and descriptions. */
export const SKILLS = {
  dodgeTime:.18, evade:.22, parryLock:.45, counterGrace:.15, guardLimit:20, guardWindow:.25,
  bashStun:.65, rushSteps:15, rushStep:12, hornDuration:6, hornHeal:11, hornRadius:250,
  wardRadius:85, wardTime:1.9, wardHero:.62, wardTroop:.67,
  rageTime:3, rageHeal:38, ragePower:1.2, trapRadius:58, trapTime:12, trapPower:35,
  deviceRadius:143,deviceTime:8, emitterReach:270,emitterWidth:32,relicRadius:114,
  stolenWind:.78,stolenPower:78,
} as const
export type Skill='attack'|'block'|keyof typeof CD
export function cooldown(id:Skill,h:Fighter,t?:TeamView) {
  const assassin=!h.back && t?.plan.specialty==='assassin'
  const elite=!h.back && t?.mastery===3
  switch(id){
    case 'dash':return assassin?.24:CD.dash
    case 'bash':return (elite?2.3:CD.bash)*(assassin?.76:1)
    case 'rush':return elite?4.8:CD.rush
    case 'horn':return CD.horn
    case 'block':return SKILLS.parryLock
    default:return 0
  }
}
export const hornInterval=(t:TeamView)=>t.plan.specialty==='warlord'?.56:.68
export function recovery(h:Fighter,move:Strike,t?:TeamView) {
  const armor=h.back?undefined:t?.plan.armor
  return attackShape(h,move).recovery*(armor==='plate'?1.22:armor==='lightArmor'?.82:1)
}
export function strikePower(h:Fighter,move:Strike,t:TeamView|undefined,tick:number) {
  const spec=attackShape(h,move)
  if(!t)return move==='light'?LIGHT_VS_ARMOR:spec.damage
  let power=spec.damage
  if(!h.back){
    if(t.mastery>=1)power*=1.1
    if(move==='bash' && t.plan.specialty==='guardian')power*=t.mastery===3?2.25:1.6
    if(move==='heavy'&&t.rageUntil>tick)power*=SKILLS.ragePower
  }
  return Math.round(power)
}
export function structureFactor(h:Fighter,shot:boolean) {
  return !h.back && h.weapon==='hammer'?1.65:shot?.46:1
}
export function hitLimit(h:Fighter,move:Strike) {
  return move==='light'?(attackShape(h,move).lane?1:h.weapon==='greatsword'?4:2):move==='heavy'?9:6
}
