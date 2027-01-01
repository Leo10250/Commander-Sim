import { say, t } from '../i18n'
import type { WorldEvent } from '../game/content'
import type { Frame } from '../game/model'
import { SEAL_CREDIT_SECONDS, SEAL_SECONDS, SEAL_STEPS, type StormReport, type StormRoad } from '../game/stormRules'
import { townName } from './frontierText'
import { localSeat } from './playerColors'

export const stormDelay=()=>say('Storm delay · M → lightning','风暴暂缓运输 · 按 M 点闪电')

export function stormLink(f:Frame,r:Pick<StormRoad,'from'|'town'>){
  const towns=f.basin!.frontier!.towns
  const from=r.from<0?say('Mountain pass','山隘'):townName(towns[r.from])
  return from+' ↔ '+townName(towns[r.town])
}

export function stormTime(e:WorldEvent){
  if(e.remaining===0)return say('Roads open','商路已通')
  const left=Math.ceil(e.left)+t('sec')
  return e.active?say('Clears in '+left,left+'后消散'):say('Closes in '+left,left+'后封路')
}

export function stormReward(f:Frame){
  if(f.basin!.journey?.realms)return say('On sealing, each kingdom with 1s earns 1 Stormstone.','封印成功后，出力满 1 秒的国家各得 1 雷石。')
  if(f.partner)return say('One shared Stormstone per seal.','每处封印共得 1 雷石。')
  return say('Earn 1 Stormstone per seal.','每处封印获得 1 雷石。')
}

export function stormNotice(f:Frame,e:WorldEvent,i:number,direction:string){
  const r=e.storm![i],fraction=e.hold?.[i]??0
  const n=e.points.length
  const title=t('storm')+(n?' · '+n:'')
  const when='M '+direction+' · '+stormTime(e)
  if(!r)return {title,when,hint:say('Trade resumes.','商车恢复通行。'),meter:undefined}
  return {title,when,hint:say('Hold the ring for 4s or send troops on M. ','进蓝圈驻守 4 秒，或按 M 点闪电派兵。')+stormReward(f),
    meter:{label:stormLink(f,r),value:e.active?Math.floor(fraction*100)+'%':say('Open','通行中'),fraction,urgent:false}}
}

export function stormOrder(f:Frame,e:WorldEvent,i:number){
  const r=e.storm![i]
  const done=e.hold?.[i]??0
  const hold=Math.floor(done*SEAL_SECONDS*10+1e-6)/10
  const reached=r.worked[localSeat(f)]>=SEAL_STEPS*SEAL_CREDIT_SECONDS
  const label=(e.active?say('Wagons waiting','沿线商车暂缓'):say('Wagons moving','商车正常通行'))+' · '+stormTime(e)
  const benefit=say('Stand inside the blue ring or send ground troops. Hold for 4s after closure to reopen this road early.',
    '封路后，亲自进入蓝圈或派地面兵，累计驻守 4 秒即可提前放行这条商路。')
  const progress=say('Seal ','封印进度 ')+hold+' / 4 '+t('sec')
  const credit=f.basin!.journey?.realms&&reached?say(' · Your contribution counts',' · 本国已达奖励条件'):''
  const note=progress+credit+' · '+stormReward(f)+say(' Full store? It goes to the pack. Troops return when the road opens.',
    '仓满转入行囊。通路后小队自动返回。')
  return {label,benefit,note}
}

export function stormReport(f:Frame,r:StormReport){
  const title=r.expired?say('Storm passed','风暴消散'):say('Storm sealed','风暴已封印')
  const detail=stormLink(f,r)+say(' · Storm delay lifted',' · 风暴阻碍解除')
  const extra=r.expired?say('Wagons can continue. No Stormstone.','商车可继续通行。未获得雷石。'):
    r.reward===undefined?say('Your kingdom needed 1s on the seal. No Stormstone.','本国驻守未满 1 秒，未获得雷石。'):
    say('Stormstone +1 · ','雷石 +1 · ')+(r.reward<0?(f.partner?(r.captain!+1)+'P ':'')+say('Pack','行囊'):
      townName(f.basin!.frontier!.towns[r.reward])+say(' store','仓库'))
  return {title,detail,extra}
}
