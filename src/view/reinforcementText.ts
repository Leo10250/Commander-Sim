import type { BannerPost } from '../game/bannerRules'
import type { Kind } from '../game/content'
import type { Frame } from '../game/model'
import { say, t } from '../i18n'
import { townName } from './frontierText'

export const postName=(f:Frame,town:number)=>town<0?say('Royal camp','王营'):townName(f.basin!.frontier!.towns[town])

export function callBlocked(reason:NonNullable<BannerPost['calls']>[number]['blocked']){
  switch(reason){
    case 'danger':return say('Defend this post before calling the company.','先解除本地威胁，再召集战团。')
    case 'road':return say('Clear the supply road first.','先派兵打通补给线。')
    case 'watch':return say('Wait for more guards or lower the garrison target.','等待补员，或调低驻守目标。')
    case 'busy':return say('Wait for the captain to finish the current order.','等队长完成当前任务。')
  }
}

// Use the actual posting, which can be different from the company's home.
export function postedLeader(f:Frame,slot:number|undefined,name:string){
  const army=f.basin?.journey?.banners
  if(slot===undefined||!army?.homeSlots?.includes(slot))return
  const p=army.posts.find(p=>p.slots.includes(slot))
  if(!p)return
  const place=postName(f,p.town)
  const c=p.calls?.find(c=>c.name===name)
  const hint=c?callBlocked(c.blocked)??say('Tab → Army → '+place+' → Call company.','Tab → 军队 → '+place+' → 召集战团。'):
    say('Tab → Army → Bring everyone also calls up your guards.','Tab → 军队 → 全军随我也会调走各地守军。')
  return say(name+' is guarding '+place+'. ',name+' 正驻守'+place+'。')+hint
}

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
