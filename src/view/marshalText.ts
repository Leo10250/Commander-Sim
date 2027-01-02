import type { Marshal, MarshalMemory, MarshalPlan, MarshalReport } from '../game/marshal'
import type { Frame } from '../game/model'
import { invading, type InvasionReport } from '../game/rivalCampaign'
import { say } from '../i18n'
import { townName } from './frontierText'

export const marshalName=()=>say('Marshal Vaska','瓦斯卡元帅')
const town=(f:Frame,id:number)=>townName(f.basin!.frontier!.towns[id])

export function marshalPlan(plan:MarshalPlan){
  switch(plan){
    case 'advance':return say('Advance','直进')
    case 'brace':return say('Pike line','枪阵')
    case 'flank':return say('Flank','包抄')
    case 'volley':return say('Volley','齐射')
  }
}

function observation(h:MarshalMemory){
  switch(h.tactic){
    case 'charge':return say('You charged','我军冲锋')
    case 'bows':return say('You relied on archers','我军以弓箭为主')
    case 'hold':return say('You held the line','我军坚守阵地')
  }
}

function challenge(f:Frame,plan:MarshalPlan,h?:MarshalMemory){
  const at=h?town(f,h.town):''
  switch(plan){
    case 'brace':return say(`“Charge like you did at ${at}. My pikes are waiting.”`,`“还敢像在${at}那样冲锋吗？我的长枪兵等着你。”`)
    case 'flank':return say(`“Those bows at ${at} had their turn. Now we go around.”`,`“在${at}，你的弓手占尽了便宜。这次我们从侧翼杀进去。”`)
    case 'volley':return say(`“Stand fast like you did at ${at}. It helps us aim.”`,`“像在${at}那样站稳了。这样我们才好瞄准。”`)
    case 'advance':return say('“Straight for the flag. Let’s see who stands in our way.”','“直取城旗。让我看看，谁敢挡路。”')
  }
}

function parting(h:MarshalMemory){
  switch(h.tactic){
    case 'charge':return say('“I’ll remember the sound of that charge.”','“这阵冲锋的声势，我记住了。”')
    case 'bows':return say('“I counted every arrow. I know where to strike.”','“每一箭我都记得。我知道该从哪儿下手了。”')
    case 'hold':return say('“So you like to hold your ground. Good to know.”','“原来你喜欢坚守阵地。很好。”')
  }
}

function counter(plan:MarshalPlan){
  switch(plan){
    case 'brace':return say('Hold back until the pikes break ranks.','先别冲锋，等长枪兵散阵。')
    case 'flank':return say('Cover your archers’ flanks with infantry.','用步兵护住弓手两翼。')
    case 'volley':return say('Close the gap before the next volley.','趁齐射间隙冲到敌军面前。')
    case 'advance':return say('2 Hold or 3 Charge · She watches how you fight.','2 坚守或 3 冲锋 · 她会记住你的战术。')
  }
}

export const marshalOutcome=(h:MarshalMemory)=>h.result==='captured'?say('Town lost','城镇失守'):
  h.result==='repelled'?say('Repelled','击退敌军'):say('Withdrew','敌军撤退')

export function marshalRecord(h:MarshalMemory){
  const lost=say(`Vaska lost ${h.lost} of ${h.start}`,`敌军 ${h.start} 人，损失 ${h.lost} 人`)
  return [observation(h),h.broken?say('Vaska fled','瓦斯卡逃离'):'',lost].filter(Boolean).join(' · ')
}

export function marshalETA(m:Marshal,tick:number){
  const remaining=Math.ceil(((m.rematch??0)-tick)/60)
  return remaining>0?say(`Returns in ${remaining}s`,`${remaining} 秒后再战`):''
}

export const regroup=()=>say('1 Follow · Regroup before she returns','1 跟随 · 趁她回师前集合')
export const charging=(f:Frame)=>f.heroes[0].order==='charge'||
  Object.values(f.basin?.journey?.stances??{}).includes('charge')

const routed=()=>say('Her troops attack head-on.','敌军改为正面进攻。')
const disrupted=()=>say('“No time! All ranks, straight for the flag!”','“来不及了！全军直取城旗！”')

// The live banner and journal read the same orders. A completed battle
// without contact must never borrow the verdict from a different march.
export function marshalBrief(f:Frame,m:Marshal,a?:InvasionReport){
  const last=m.history.at(-1)
  if(invading(a)){
    if(m.broken)return {label:say('Fled','撤离'),quote:disrupted(),tip:routed()}
    const ended=m.deployed===false&&m.plan!=='advance'
    return {
      label:ended?say('Advance','直进'):marshalPlan(m.plan),
      quote:ended?say('“All ranks, take the square!”','“全军出击，夺下广场！”'):challenge(f,m.plan,last),
      tip:ended?say('Opening move over · Defend the square.','变阵结束 · 守住广场。'):counter(m.plan)
    }
  }
  const fought=last&&(!a||last.at===a.since)
  const eta=marshalETA(m,f.tick)
  const pullBack=!!eta&&charging(f)
  return {
    label:eta||say('Battle record','交战记录'),
    quote:fought?parting(last):'',
    tip:pullBack?regroup():fought?observation(last)+say(' · P → Rival',' · P → 敌情'):
      say('No clash recorded · P → Rival','未记录交战 · P → 敌情')
  }
}

// History reads the saved observation, even after Vaska changes her plan.
export function marshalNotice(f:Frame,e:MarshalReport){
  if(e.kind==='marshalMarch')return {title:marshalName()+' · '+town(f,e.town)+' · '+marshalPlan(e.plan),
    detail:challenge(f,e.plan,e.previous),extra:counter(e.plan),tone:'danger' as const}
  if(e.kind==='marshalBreak')return {title:town(f,e.town)+' · '+say('Vaska fled','瓦斯卡逃离'),
    detail:disrupted(),extra:routed(),tone:'gold' as const}
  const h=e.memory
  return {title:marshalName()+' · '+town(f,h.town)+' · '+marshalOutcome(h),
    detail:parting(h),extra:marshalRecord(h),tone:h.result==='captured'?'danger' as const:'gold' as const}
}
