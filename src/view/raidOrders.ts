import type { BannerOrder } from '../game/bannerRules'
import { outmatched } from '../game/captainRaid'
import type { IronConvoy } from '../game/ironConvoy'
import type { Frame } from '../game/model'
import type { RivalView } from '../game/rivalEconomy'
import { say } from '../i18n'
import { miniFigure } from './basinArt'
import { townName } from './frontierText'
import { icon } from './icons'

type Surface='army'|'journal'
type Raid=NonNullable<RivalView['raid']>

export function raidOrder(button:HTMLButtonElement):BannerOrder{
  if(button.dataset.raid==='recall')return {action:'recallRaid'}
  return {action:'raid',wagon:Number(button.dataset.wagon),standing:button.dataset.raid==='standing'}
}

function heading(role:Raid['kind'],title:string,detail:string){
  return `<div class="raid-lead">${miniFigure(role)}<span><strong>${title}</strong><small>${detail}</small></span></div>`
}

export function raidOffer(r:RivalView,c:IronConvoy,surface:Surface){
  const a=r.raider
  if(!a||r.raid)return ''
  const title=say('Captain '+a.name,'队长 '+a.name)
  const reason=a.reason==='busy'?say('Already on duty. Free the captain first.','另有任务，请先让队长归队。'):
    a.reason==='few'?say('Needs 5 free soldiers nearby. Guards stay home.','需有 5 名空闲士兵在附近，守军留守。'):
    a.reason==='squad'?say('Recall a squad to free a slot.','需先召回一支小队。'):''
  if(reason)return heading(a.kind,title,reason)
  const avoid=outmatched(a.available,c.guards)
  const strength=say(a.available+' troops including captain','共 '+a.available+' 人，含队长')
  const hint=avoid?say('Outmatched. Will wait for a lighter escort.','敌强我弱，队长将等待护卫较少的车队。'):
    say('Troops can fall. Survivors resume their duties.','出击有伤亡风险，幸存者会返回原岗位。')
  function option(standing:boolean){
    const mode=standing?'standing':'once'
    const key=standing?1:2
    const name=standing?say('Raid this route','持续伏击'):say('Intercept once','单次拦截')
    const detail=standing?say('Hunt future wagons too','继续拦截后续车队'):say('This wagon only','仅拦截这辆车')
    const shortcut=surface==='journal'?`<kbd>${key}</kbd>`:''
    return `<button type="button" data-raid="${mode}" data-wagon="${c.id}" ${surface==='army'?'data-banner="raid"':''}
      ${avoid&&!standing?'disabled':''}>${shortcut}<span>${name}<small>${detail}</small></span></button>`
  }
  return heading(a.kind,title+' · '+strength,hint)+
    `<div class="raid-actions">${option(true)}${option(false)}</div>`
}

export function raidAssignment(f:Frame,a:Raid,surface:Surface){
  const towns=f.basin!.frontier!.towns
  const route=townName(towns[a.from])+' → '+(a.to<0?say('Rival camp','敌方主营'):townName(towns[a.to]))
  const task=a.standing?say('Raid this route','持续伏击'):say('Intercept once','单次拦截')
  const phase={
    march:say('Moving to intercept','前往拦截'),
    ambush:say('Lying in wait','设伏中'),
    battle:say('In battle','交战中'),
    watch:say('Watching for wagons','等待车队'),
    return:say('Regrouping on the road','回到路边集结')
  }[a.phase]
  const strength=say(a.left+'/'+a.sent+' troops left',a.sent+' 人出征，剩 '+a.left+' 人')
  const guards=a.wagon!==undefined?say(' · '+a.foes+(a.foes===1?' guard':' guards'),' · 护卫 '+a.foes+' 人'):
    a.skipped==='avoided'?say(' · Let '+a.foes+' guards pass to avoid losses',' · 避战，放过 '+a.foes+' 名护卫'):
    a.skipped==='missed'?say(' · Last wagon out of reach',' · 未能赶上上一辆车'):''
  const recall=`<button type="button" data-raid="recall"
    ${surface==='army'?'data-banner="recallRaid"':'aria-keyshortcuts="3"'}>${surface==='journal'?'<kbd>3</kbd>':''}
    ${say('Recall '+a.name,'召回 '+a.name)}</button>`
  const locate=surface==='army'?`<button type="button" data-banner="raidMap">${icon('globe')}${say('Show on map','查看地图')}</button>`:''
  return heading(a.kind,say('Captain ','队长 ')+a.name+' · '+phase,strength+guards)+
    `<div class="raid-destination">${task} · ${route}</div>
      <div class="raid-actions">${locate}${recall}</div>`
}
