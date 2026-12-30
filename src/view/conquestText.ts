import { CAMPS, CAMP_HP, SIEGE_RADIUS, type Frame, type Vec } from '../game/model'
import { station, type Flag, type WarReport } from '../game/conquest'
import { visibility } from '../game/vision'
import { say } from '../i18n'
import { townName } from './frontierText'
import { company } from './standards'
import type { Tale } from './trails'
import { icon } from './icons'
import { invasionCard, invasionGoal } from './invasion'

const name=(f:Frame,id:number)=>id<0?say('Home camp','我方主营'):townName(f.basin!.frontier!.towns[id])
const flagName=(flag:Flag)=>({
  orc:say('Orcs','兽人'),rival:say('Rival army','敌国军队'),dead:say('Undead','亡者'),
  ours:say('Your kingdom','我方王国'),free:say('Independent','独立城镇'),
})[flag]
const next=(flag:Flag)=>flag==='dead'?say('Clear the dead, then F at the bell.','击败亡者，靠近黑钟按 F。'):
  say('Defeat the guards and hold the square.','击败守军并占领广场。')
const danger='danger' as const
const gold='gold' as const
const breach=()=>say('Move a ground soldier inside the ring or destroy the camp’s last stronghold.',
  '让地面士兵进入圆环，或摧毁主营最后一座据点。')

export function warNotice(f:Frame,e:WarReport){
  if(e.kind==='siege'){
    if(e.state==='sighted')return {title:say('Rival camp sighted','发现敌方主营'),tone:gold,
      detail:say('Marked on your map · Tab to send troops','地图已标记 · 按 Tab 派兵')}
    return e.state==='breached'?{title:say('Rival camp exposed','敌方主营已暴露'),tone:gold,
      detail:say('Strike the camp while the ring is open','趁防线失守时攻击主营')}:
      {title:say('Rival defenses restored','敌营防线恢复'),detail:breach()}
  }
  const title=name(f,e.town)
  if(e.kind==='territory'){
    if(e.flag==='ours')return {title:title+say(' · Your flag is flying',' · 已升起我方旗帜'),tone:gold,
      detail:say('The square is yours. Tab to station a squad.','广场已归我方。按 Tab 派兵驻守。')}
    const road=e.route!==undefined?say('Supply road cut · ','补给道路中断 · ')+name(f,e.route)+' ↔ '+title:undefined
    return {title:(e.home?say('Lost ','失守 · '):say('New flag · ','易帜 · '))+title+' · '+flagName(e.flag),
      tone:danger,detail:road??next(e.flag),extra:road?next(e.flag):undefined}
  }
  if(e.state==='held')return {title:title+say(' held',' · 守住了'),tone:gold,
    detail:(e.squad?company(e.squad)+' · ':'')+flagName(e.foe)+(e.town<0?say(' driven from camp.','已撤离主营。'):say(' driven from the square.','已撤离广场。'))}
  return {title:flagName(e.foe)+' → '+title,tone:danger,
    detail:e.from!==undefined?say('Marching from ','出兵地点 · ')+name(f,e.from):say('Defend the flag or send a squad with Tab','保卫旗帜或按 Tab 派兵'),
    extra:e.route!==undefined?say('Supply road at risk · ','补给道路告急 · ')+name(f,e.route)+' ↔ '+title:undefined}
}

export function campaignGoal(f:Frame):Tale{
  const v=f.basin!,known=v.teams[0].sightedAt!==undefined
  const win=say('Destroy the rival camp to win. Lose your home camp and the kingdom falls.',
    '摧毁敌方主营即可获胜。若我方主营被毁，王国就会灭亡。')
  const base={kind:'kingdom' as const,target:'conquest',status:say('War for the kingdom','王国战争')}
  if(!known){
    const market=!!visibility(f,0,v.sites[1])
    const squad=v.teams[0].squads.findIndex(q=>q?.searching&&q.mission!=='return')
    return {...base,place:v.journey!.conquest!.search??v.sites[1],title:say('Find the rival camp','寻找敌方主营'),
      mark:market?say('Search area','搜索区域'):say('Market road','集市之路'),
      hint:squad>=0?company(squad+1)+say(' scouting · Tab for orders','正在侦察 · Tab 下令'):
        market?say('Scout beyond the market','侦察集市周边'):say('Market road · Tab to send scouts','沿商路前进 · Tab 派兵侦察'),
      story:win+' '+say('Traders put the rival camp near the far market. Explore the marked area or send a squad with Tab.','商人说敌营就在远方集市附近。亲自探索标记区域或按 Tab 派遣小队侦察。')}
  }
  const place=CAMPS[1],live=visibility(f,0,place)===2
  const exposed=live&&f.exposed[1]
  const mark=say('Rival camp','敌方主营')
  return {...base,place,radius:SIEGE_RADIUS,mark,
    title:!live?say('March on the rival camp','进军敌方主营'):exposed?say('Destroy the camp','摧毁敌营'):say('Break the camp shield','攻破敌营护盾'),
    hint:!live?say('Last sighting · Tab to attack','上次目击处 · 按 Tab 进攻'):exposed?
      mark+' · '+f.camps[1]+' / '+CAMP_HP:say('3 Charge · Soldiers in the inner ring','3 冲锋 · 派地面士兵进入内圈'),
    story:win+' '+(!live?say('Return to check the defenses.','返回查看防线。'):exposed?
      say('Keep ground troops inside the ring while you strike the camp.','让地面部队在圆环里坚守，趁机攻击主营。'):
      say('The rival still has ground troops and a stronghold. ','敌人仍有地面士兵和据点。')+breach())}
}

export function posted(f:Frame,at:Vec){
  const squads=f.basin!.teams[0].squads
  const i=squads.findIndex(q=>q&&q.left>0&&q.mission!=='return'&&station(q,at))
  return i>=0?i+1:0
}

export function campaignCard(f:Frame,path?:Tale){
  const v=f.basin!,j=v.journey!
  if(j.conquest?.invasion)return invasionCard(f,j.conquest.invasion)
  if(!path)return ''
  const stage=v.teams[0].sightedAt===undefined?0:visibility(f,0,CAMPS[1])===2&&f.exposed[1]?2:1
  const steps=[say('Scout','侦察'),say('Breach','破防'),say('Destroy','摧毁')]
  const markers=steps.map((n,i)=>`<i class="${i===stage?'now':i<stage?'done':''}">${n}</i>`).join(icon('arrow'))
  const front=warFronts(f)[0],total=j.conquest!.fronts.length+j.conquest!.lost.length
  const note=front?front.title+(total>1?' +'+(total-1):'')+' · '+(posted(f,front.place!)?company(posted(f,front.place!)):'Tab'):
    say('Home camp','我方主营')+' · '+f.camps[0]+' / '+CAMP_HP
  return `<span class="road-steps">${markers}</span><strong>${path.title}</strong><small>${path.hint||path.mark}</small>`+
    `<small class="war-status ${front?'alarm':''}">${note}</small>`
}

export function battleAlert(f:Frame){
  const v=f.basin!,j=v.journey!,war=j.conquest
  if(!war)return
  if(f.exposed[0])return {title:say('Home camp exposed','我方主营已暴露'),tone:danger,
    art:icon('hold'),detail:f.camps[0]+' / '+CAMP_HP+say(' HP · Drive them out of the ring!',' 生命 · 把敌人赶出圆环！')}
  const pack=v.frontier!.horde?.packs.find(p=>p.progress>0&&j.pledged.includes(p.to))
  if(pack&&pack.progress>=(j.afterlife?.moon?.siege??0))return {tone:danger,art:icon('hold'),
    title:name(f,pack.to)+say(' is falling','即将沦陷')+' · '+Math.floor(pack.progress*100)+'%',
    detail:say('Stop the orcs · Get into the square!','阻止兽人 · 进入广场！')}
  if(j.afterlife?.moon?.siege)return
  // The invasion has its own live banner. Never repeat it as a timed alert.
  if(war.invasion?.stage==='battle')return
  const a=war.fronts.find(q=>q.foe!=='dead'&&!(q.foe==='rival'&&q.town===war.invasion?.town)&&
    (f.tick-q.since<360||q.engaged!==undefined&&f.tick-q.engaged<300))
  if(!a)return
  const place=v.frontier!.towns[a.town]??CAMPS[0],id=posted(f,place)
  const title=flagName(a.foe)+(a.from===undefined?'':say(' from ','来自')+name(f,a.from))+' → '+name(f,a.town)
  const detail=id?company(id)+say(' assigned · Tab to reinforce','已派出 · 按 Tab 增援'):
    a.town<0?say('Protect your camp or send a squad with Tab','保卫主营或按 Tab 派兵'):
    say('Hold the square or send a squad with Tab','守住广场或按 Tab 派兵')
  return {title,detail,art:icon('hold'),tone:danger,
    extra:a.route!==undefined?say('Road at risk · ','道路告急 · ')+name(f,a.route)+' ↔ '+name(f,a.town):undefined}
}
export function warFronts(f:Frame):Tale[]{
  const v=f.basin!,j=v.journey!,war=j.conquest
  if(!war)return []
  const defense=invasionGoal(f)
  const list:Tale[]=defense?[defense]:[]
  for(const a of war.fronts){
    if(defense&&a.foe==='rival'&&a.town===war.invasion!.town)continue
    const place=v.frontier!.towns[a.town]??CAMPS[0],mark=name(f,a.town)
    const id=posted(f,place),foe=flagName(a.foe)
    const reason=a.town<0?say('If this camp falls, you lose.','主营若失守，王国将灭亡。'):
      a.route!==undefined?say('Supply road at risk · ','补给道路告急 · ')+name(f,a.route)+' ↔ '+mark:say('Hold the square to keep the town.','守住广场，保住城镇。')
    const origin=a.from===undefined?foe:foe+say(' from ','来自')+name(f,a.from)
    const order=id?company(id)+say(' assigned','已派出'):say('Tab · Send a squad','Tab · 派出小队')
    list.push({kind:'front',target:'defend/'+a.town+'/'+a.foe,mark,place,radius:a.town<0?SIEGE_RADIUS:145,
      title:say('Defend ','保卫')+mark,hint:foe+' · '+order,
      story:origin+' → '+mark+'\n'+reason+'\n'+order})
  }
  for(const t of war.lost){
    const mark=name(f,t.town)
    list.push({kind:'front',target:'reclaim/'+t.town,mark,place:v.frontier!.towns[t.town],radius:145,
      title:say('Reclaim ','收复')+mark,hint:next(t.flag),
      story:say('Last banner · ','上次目击的旗帜 · ')+flagName(t.flag)+'\n'+next(t.flag)})
  }
  return list
}
