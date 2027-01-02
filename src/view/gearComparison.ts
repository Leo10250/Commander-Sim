import type { Armor, Weapon } from '../game/content'
import type { CombatTeam } from '../game/heroControl'
import { STEP, type Fighter, type Summary } from '../game/model'
import { armoring, recovery, strikePower } from '../game/skillRules'
import { attackShape } from '../game/weapons'
import { say } from '../i18n'

// Compare the commander's ordinary attacks, even when controlling a soldier.
// The next automatic tap starts on the first simulation step after recovery.
export function gearStats(hero:Fighter,team:CombatTeam,opening:boolean,weapon:Weapon,armor:Armor) {
  const h={...hero,weapon,kind:undefined,back:0,buff:0}
  const kit={...team,plan:{...team.plan,armor,weapon}}
  const light=attackShape(h,'light')
  const steps=Math.ceil((light.wind+recovery(h,'light',kit))/STEP)
  return {
    tap:strikePower(h,'light',kit,Infinity,opening),
    hold:strikePower(h,'heavy',kit,Infinity,opening),
    rate:Number((1/(steps*STEP)).toFixed(1)),
    reach:light.reach,
    taken:armoring(armor),
  }
}

function stat(label:string,value:number,current:number,unit='',lowerBetter=false) {
  const diff=Math.round((value-current)*100)/100
  const tone=(diff<0)===lowerBetter?'better':'worse'
  const change=diff?` <b class="${tone}">(${diff>0?'+':''}${diff})</b>`:''
  return `<span>${label} <strong>${value}${unit}${change}</strong></span>`
}

export function gearComparison(f:Summary,piece:{weapon:Weapon}|{armor:Armor}) {
  const b=f.basin!, team=b.teams[0], plan=team.plan
  const stats=(w:Weapon,a:Armor)=>gearStats(f.heroes[0],team,!!b.journey?.opening,w,a)
  const current=stats(plan.weapon,plan.armor)
  const candidate={...plan,...piece}
  const item=stats(candidate.weapon,candidate.armor)
  const rate=stat(say('Tap rate','轻击攻速'),item.rate,current.rate,say('/s','次/秒'))
  const weapon='weapon' in piece
  const values=weapon?
    stat(say('Tap damage','轻击伤害'),item.tap,current.tap)+
    stat(say('Hold damage','蓄力伤害'),item.hold,current.hold)+
    rate+stat(say('Tap reach','轻击距离'),item.reach,current.reach):
    stat(say('Damage taken','承伤倍率'),item.taken,current.taken,'×',true)+rate
  return `<span class="kit-comparison">${values}</span>`
}
