import type { MoonReport } from '../game/bloodMoon'
import type { Frame } from '../game/model'
import { REWARDS } from '../game/content'
import { say, t } from '../i18n'
import { townName } from './frontierText'
import { icon } from './icons'

const danger='danger' as const
const moon=()=>t('blood')
const hold=()=>say('Hold the square or send a squad with Tab.','守住广场，或按 Tab 派遣小队。')
const warning=(town:string)=>({
  title:moon()+' · '+town,detail:hold(),tone:danger,art:icon('hold')
})

export function moonNotice(e:MoonReport,town:string){
  switch(e.state){
    case 'warning':return warning(town)
    case 'silent':return {title:moon()+say(' · The bells are silent',' · 丧钟已沉寂'),tone:'gold' as const,
      detail:say('No Black Bells remain to raise the dead.','所有丧钟已被夺回，亡军无法再集结。')}
    case 'held':return {title:moon()+' · '+town+say(' held','守住了'),tone:'gold' as const,
      detail:say(`+${REWARDS.survived} civilization progress · 15s ward`,`+${REWARDS.survived} 文明进度 · 15 秒结界`)}
    case 'fallen':return {title:town+say(' fell to the dead','沦陷于亡军之手'),tone:danger,
      detail:say('Clear the square. Press F to reclaim the Black Bell.','清除广场上的敌人，按 F 夺回丧钟。')}
    case 'withdrawn':return {title:moon()+say(' · Siege called off',' · 围攻取消'),
      detail:say(`The threat to ${town} passed. No ward earned.`,`${town}的亡军威胁已解除。未获得结界。`)}
  }
}

export function moonAlert(f:Frame){
  const q=f.basin?.journey?.afterlife?.moon
  if(!q)return
  const town=townName(f.basin!.frontier!.towns[q.town])
  if(q.siege>0)return {title:town+say(' is falling','即将沦陷'),tone:danger,art:icon('hold'),
    detail:say('Get a defender into the square now!','立刻派兵进入广场！')}
  if(f.tick-q.at<360 && f.tick<q.rises)return warning(town)
  if(f.tick>=q.rises&&f.tick-q.rises<360&&q.remaining>0)
    return {...warning(town),detail:say('The dead have risen. Hold the square until dawn.','亡军已复生，守住广场直到黎明。')}
}

export function moonPanel(f:Frame,direction:string){
  const q=f.basin!.journey!.afterlife!.moon!,town=townName(f.basin!.frontier!.towns[q.town])
  const soon=f.tick<q.rises,seconds=Math.ceil(((soon?q.rises:q.ends)-f.tick)/60)+t('sec')
  const atRisk=q.siege>0
  return {
    when:moon()+' · '+(soon?say('In ','还有 ')+seconds:say(`${q.remaining} undead`,`亡军 ${q.remaining}`)),
    title:town+' '+direction,
    hint:soon?say('A Bone Giant will rise in the square. Tab · Send a squad.','骸骨巨人将在广场复生。按 Tab 派遣小队。'):atRisk?say('Get into the square now!','立刻进入广场！'):
      say('Kill the dead or hold until dawn.','歼灭亡军，或坚守至黎明。'),
    meter:soon?undefined:{
      label:atRisk?say('Falling','沦陷中'):say('Dawn in','黎明倒计时'),
      value:atRisk?Math.floor(q.siege*100)+'%':seconds,
      urgent:false,
      fraction:atRisk?q.siege:(q.ends-f.tick)/(q.ends-q.rises),
    },
  }
}
