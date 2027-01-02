import type { BannerOrder, RaidBend } from '../game/bannerRules'
import { outmatched, raidSites } from '../game/captainRaid'
import { onRoad, type IronConvoy } from '../game/ironConvoy'
import type { Frame } from '../game/model'
import type { RivalView } from '../game/rivalEconomy'
import { say } from '../i18n'
import { companyFigure } from './basinArt'
import { cargo, convoyResult, otherHolder, raidForecast } from './convoyIntel'
import { localSeat } from './playerColors'
import { postedLeader } from './reinforcementText'
import { townName } from './frontierText'
import { icon } from './icons'

type Surface='army'|'journal'
type Raid=NonNullable<RivalView['raid']>

export function raidOrder(button:HTMLButtonElement):BannerOrder{
  const mode=button.dataset.raid
  if(mode==='recall')return {action:'recallRaid'}
  const bend=mode==='crossing'||mode==='downstream'?mode:undefined
  return {action:'raid',wagon:Number(button.dataset.wagon),standing:mode==='standing',...bend&&{bend}}
}

export const bendName=(bend:RaidBend)=>bend==='crossing'?say('Old bend','旧弯道'):say('Downstream','下游')

function heading(role:Raid['kind'],title:string,detail:string,f?:Frame){
  return `<div class="raid-lead">${companyFigure(role,f?.partner?localSeat(f):undefined)}<span><strong>${title}</strong><small>${detail}</small></span></div>`
}

export function raidOffer(r:RivalView,c:IronConvoy,surface:Surface,f?:Frame){
  const a=r.raider
  if(!a||r.raid)return ''
  const title=say('Captain '+a.name,'队长 '+a.name)
  const reason=a.reason==='busy'?(f&&postedLeader(f,a.slot,a.name))??say('Already on duty. Free the captain first.','另有任务，请先让队长归队。'):
    a.reason==='wounded'?say('Wounded under fire. Drive the enemy back or heal the captain.','负伤遇袭，先击退敌军或治疗队长。'):
    a.reason==='few'?say('Needs 5 free soldiers nearby. Guards stay home.','需有 5 名空闲士兵在附近，守军留守。'):
    a.reason==='squad'?say('Recall a squad to free a slot.','需先召回一支小队。'):''
  if(reason)return heading(a.kind,title,reason,f)
  const avoid=outmatched(a.available,c.guards)
  const strength=a.lieutenant?say(a.available+' troops · Lt. '+a.lieutenant.name,'共 '+a.available+' 人 · 副队长 '+a.lieutenant.name):
    say(a.available+' troops including captain','共 '+a.available+' 人，含队长')
  const plan=raidSites(r,c),trial=r.initiative?.rematchTrial
  const chooseSite=trial&&plan?.downstream
  // The journal binds the highlighted wagon. Army displays all roads at
  // once, so it can only offer shortcuts for an unambiguous shipment.
  const armyKeys=surface==='army'&&(trial||plan)&&!r.convoys?.some(q=>q.id!==c.id&&q.known&&onRoad(q))
  const hint=avoid?(chooseSite?say('Too many guards. Thin the escort first.','护卫过多，先削弱敌军。'):
    say('Outmatched. Will wait for a lighter escort.','敌强我弱，队长将等待护卫较少的车队。')):
    plan?.lesson==='escort'?say(plan.name+' may ride with the wagon. Expect guards at any bend.',plan.name+' 可能随车护送，换个伏击点也难避开。'):
    plan?.crossing&&plan.downstream&&surface==='journal'?say('Choose where to strike.','请选择伏击点。'):
    plan?.crossing?say(plan.name+' may be waiting at the old bend. Choose where to strike.',plan.name+' 可能在旧弯道设防。请选择伏击点。'):
    plan?.downstream?say('The wagon passed the old bend. There’s still time to try downstream.','车队已过旧弯道，仍可尝试在下游伏击。'):
    say('Troops can fall. Survivors resume their duties.','出击有伤亡风险，幸存者会返回原岗位。')
  function option(mode:'standing'|'once'|RaidBend,key:number){
    const name=mode==='standing'?say('Raid this route','持续伏击'):mode==='once'?say('Intercept once','单次拦截'):bendName(mode)
    const detail=mode==='standing'?say('Hunt future wagons too','继续拦截后续车队'):
      mode==='crossing'?(trial?say('Strike early · Risk a patrol','抢先出击 · 小心巡逻队'):say('One wagon · Risk a patrol','单次伏击 · 小心巡逻队')):
      mode==='downstream'?(trial?say('Wait beyond the bend','绕过弯道 · 等车队经过'):say('One wagon · Wait farther on','单次伏击 · 绕过弯道')):
      say('This wagon only','仅拦截这辆车')
    const shortcut=surface==='journal'||armyKeys?`<kbd>${key}</kbd>`:''
    const disabled=avoid&&mode!=='standing'
    return `<button type="button" data-raid="${mode}" data-wagon="${c.id}" data-raid-key="${key}"
      ${surface==='army'?'data-banner="raid"':''} ${armyKeys&&!disabled?'aria-keyshortcuts="'+key+'"':''}
      ${disabled?'disabled':''}>${shortcut}<span>${name}<small>${detail}</small></span></button>`
  }
  const single=plan?.crossing?'crossing':'once'
  const actions=chooseSite?option(single,1)+option('downstream',2):
    option('standing',1)+option(single,2)+(plan?.downstream?option('downstream',4):'')
  const forecast=surface==='army'?`<small>${cargo(c)} · ${raidForecast(r,c)}</small>`:''
  return heading(a.kind,title+' · '+strength,hint,f)+
    forecast+`<div class="raid-actions">${actions}</div>`
}

export function raidAssignment(f:Frame,a:Raid,surface:Surface){
  const towns=f.basin!.frontier!.towns
  const route=townName(towns[a.from])+' → '+(a.to<0?say('Rival camp','敌方主营'):townName(towns[a.to]))
  const task=a.standing?say('Raid this route','持续伏击'):a.bend?bendName(a.bend):say('Intercept once','单次拦截')
  const down=a.handoff!==undefined
  const phase=down?say('Banner down','军旗倒下'):a.regroupUntil?say('Regrouping','集结中'):{
    march:say('Moving to intercept','前往拦截'),
    ambush:say('Lying in wait','设伏中'),
    battle:say('In battle','交战中'),
    watch:say('Watching for wagons','等待车队'),
    return:say('Regrouping on the road','回到路边集结')
  }[a.phase]
  const strength=say(a.left+'/'+a.sent+' troops left',a.sent+' 人出征，剩 '+a.left+' 人')
  const guards=a.phase==='battle'&&a.remainingAtBend!==undefined?say(' · Patrol of '+a.foes,' · 巡逻队 '+a.foes+' 人'):
    a.wagon!==undefined?say(' · '+a.foes+(a.foes===1?' guard':' guards'),' · 护卫 '+a.foes+' 人'):
    a.skipped==='avoided'?say(' · Let '+a.foes+' guards pass to avoid losses',' · 避战，放过 '+a.foes+' 名护卫'):
    a.skipped==='missed'?say(' · Last wagon out of reach',' · 未能赶上上一辆车'):''
  const shortcut=surface==='journal'||a.bend||f.basin!.journey!.conquest?.rival?.initiative?.rematchTrial
  const recall=`<button type="button" data-raid="recall"
    ${surface==='army'?'data-banner="recallRaid"':''} ${shortcut?'aria-keyshortcuts="3"':''}>${shortcut?'<kbd>3</kbd>':''}
    ${down?say('Recall troops','召回部队'):say('Recall '+a.name,'召回 '+a.name)}</button>`
  const locate=surface==='army'?`<button type="button" data-banner="raidMap">${icon('globe')}${say('Show on map','查看地图')}</button>`:''
  const deputy=a.lieutenant?say(' · Lt. '+a.lieutenant.name,' · 副队长 '+a.lieutenant.name):''
  const wagon=f.basin!.journey!.conquest?.rival?.convoys?.find(c=>c.id===(a.wagon??a.passed))
  const detail=wagon?.state==='captured'&&!a.skipped?convoyResult(f,wagon):
    wagon?.state==='contested'&&a.wagon!==undefined&&wagon.progress>0?
      (otherHolder(f,wagon)?say('Other kingdom holding','另一王国正在拦截'):say('Seizing wagon','正在截获'))+
        ' · '+Math.floor(wagon.progress*100)+'%':''
  return heading(a.kind,say('Captain ','队长 ')+a.name+' · '+phase,strength+guards+deputy,f)+
    `<div class="raid-destination">${task} · ${route}</div>
      ${detail?'<small class="raid-outcome">'+detail+'</small>':''}
      <div class="raid-actions">${locate}${recall}</div>`
}
