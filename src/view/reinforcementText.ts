import type { Kind } from '../game/content'
import type { Frame } from '../game/model'
import { say, t } from '../i18n'
import { townName } from './frontierText'

export const postName=(f:Frame,town:number)=>town<0?say('Royal camp','王营'):townName(f.basin!.frontier!.towns[town])

export function supplyNote({medicine,teacher}:{medicine?:boolean;teacher?:string}){
  if(medicine)return teacher?say('Medicine from '+teacher,teacher+' 捎来药品'):say('Carrying medicine','携带药品')
  return teacher?say('Sent by '+teacher,'由 '+teacher+' 派出'):''
}

// Show the largest groups first. The remainder counts people, not roles.
export function unitSummary(units:Partial<Record<Kind,number>>,limit=3){
  const ranks=Object.entries(units).filter(([,n])=>n>0).sort((a,b)=>b[1]-a[1])
  const names=ranks.slice(0,limit).map(([k,n])=>t(k as Kind)+(n>1?' ×'+n:''))
  const others=ranks.slice(limit).reduce((n,[,count])=>n+count,0)
  if(others)names.push('+'+others)
  return names.join(' · ')
}
