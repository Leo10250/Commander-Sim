import { HOLD_SECONDS, RAID_RADIUS, onRoad, type IronConvoy } from '../game/ironConvoy'
import type { Frame } from '../game/model'
import type { RivalView } from '../game/rivalEconomy'
import { say } from '../i18n'
import { townName } from './frontierText'
import { duration } from './memoryText'
import type { Tale } from './trails'
import { goodName } from './wealthNames'

export const convoyId=(c:IronConvoy)=>'rival/convoy/'+c.id
export const knights=(n:number)=>say(n+(n===1?' knight':' knights'),n+' 名骑士')
export const cargo=(c:IronConvoy)=>c.iron+say(' iron',' 铁')
export const escorts=(c:IronConvoy)=>say(c.guards+(c.guards===1?' guard':' guards'),c.guards+' 名护卫')

export function convoyRoad(f:Frame,c:IronConvoy){
  const towns=f.basin!.frontier!.towns
  return townName(towns[c.from])+' → '+(c.to<0?say('Rival camp','敌方主营'):townName(towns[c.to]))
}

export function convoyTime(c:IronConvoy){
  if(c.state==='contested')return say('Halted','已拦停')
  return say('Arrival in ','抵达还需 ')+duration(c.eta)
}

export function raidForecast(r:RivalView,c:IronConvoy){
  if(c.due>r.next)return say('Too late for the next draft','赶不上下轮征兵')
  if(!c.denied)return say('If seized · Next draft unchanged','截获后 · 下轮征兵不变')
  const after=Math.max(0,r.heavy-c.denied)
  return say(`Next draft if seized · ${r.heavy} → ${knights(after)}`,`截获后 · 下轮骑士 ${r.heavy} → ${after} 人`)
}

export function otherHolder(f:Frame,c:IronConvoy){
  const realms=f.basin?.journey?.realms
  return !!realms&&c.owner!==undefined&&realms.captain!==c.owner
}

function seizure(f:Frame,c:IronConvoy){
  if(otherHolder(f,c))return say('Other kingdom holding','另一王国正在拦截')+' · '+Math.floor(c.progress*100)+'%'
  if(c.state==='contested'&&c.near)
    return say(`Drive off ${c.near} ${c.near===1?'guard':'guards'}`,`击退车旁 ${c.near} 名护卫`)
  if(c.progress>0)return say('Seizing wagon','正在截获')+' · '+Math.floor(c.progress*100)+'%'
  if(!c.guards||c.state==='contested')
    return say(`Hold by the wagon for ${HOLD_SECONDS}s`,`在车旁守住 ${HOLD_SECONDS} 秒`)
  return say('Drive off guards, then hold the wagon','击退护卫，守住铁料车')
}

export const raidInstructions=()=>say(
  `Defeat or drive off the escort. You or your troops can seize the iron by staying beside the wagon for ${HOLD_SECONDS}s.`,
  `击败或引开护卫。你或你的士兵在车旁守住 ${HOLD_SECONDS} 秒即可自动截获铁料。`)

export function convoyTrail(f:Frame,c:IronConvoy):Tale{
  return {kind:'rival',target:convoyId(c),place:{x:c.x,y:c.y},radius:RAID_RADIUS,
    title:convoyRoad(f,c),mark:say('Iron convoy','铁料车队'),hint:seizure(f,c),
    story:cargo(c)+' · '+escorts(c)+' · '+convoyTime(c)+'\n'+raidInstructions()}
}

export function convoySpoils(f:Frame,c:Pick<IronConvoy,'reward'|'blocked'>){
  if(c.reward!==undefined)return ' · '+townName(f.basin!.frontier!.towns[c.reward])+' +1 '+goodName('steel')
  if(c.blocked==='full')return say(' · Warehouses full. Use some Sunsteel before the next raid.',' · 仓库已满，下次劫车前先消耗一些日钢。')
  if(c.blocked==='town')return say(' · Hold a town to store the next shipment.',' · 没有仓库，先占领一座城镇才能接收日钢。')
  return ''
}

export function convoyResult(f:Frame,c:IronConvoy){
  if(c.state==='delivered')return say(`${cargo(c)} delivered`,`已送达 ${cargo(c)}`)
  if(c.state==='lost')return say('Destination fell · Cargo lost','目的地失守 · 铁料遗失')
  if(otherHolder(f,c))return say('Other kingdom seized ','另一王国截获 ')+cargo(c)
  return say(`${cargo(c)} seized`,`截获 ${cargo(c)}`)+convoySpoils(f,c)
}

export function convoyCard(f:Frame,r:RivalView,c:IronConvoy){
  const active=onRoad(c),engaged=c.state==='contested'
  const header=active?say('Iron convoy','铁料车队')+' · '+convoyTime(c):
    c.state==='captured'?(otherHolder(f,c)?say('Other kingdom seized the wagon','另一王国已劫车'):say('Convoy seized','成功劫车')):c.state==='delivered'?say('Convoy arrived','车队已抵达'):say('Wagon lost','车队失陷')
  const title=engaged?seizure(f,c):convoyRoad(f,c)
  const detail=!active?convoyResult(f,c):otherHolder(f,c)?
    say(`Once they leave, hold for ${HOLD_SECONDS}s`,`等对方离开，再守住 ${HOLD_SECONDS} 秒`):engaged||!c.guards?
    say(`You or your troops · Hold by wagon ${HOLD_SECONDS}s`,`你或士兵在车旁守住 ${HOLD_SECONDS} 秒`):
    cargo(c)+' · '+escorts(c)+(f.tick<c.depart?say(' · Gathering',' · 集结中'):say(' · Intercept',' · 拦截车队'))
  const last=r.last
  const impact=last?.denied?say(` · ${last.denied} fewer`,` · 少征 ${last.denied} 人`):''
  const status=active?raidForecast(r,c):last&&last.at>=c.due?
    say(`Drafted ${last.count} · ${knights(last.armored)}`,`已征兵 ${last.count} 人 · ${knights(last.armored)}`)+impact:
    say(`Draft in ${duration((r.next-f.tick)/60)} · ${knights(r.heavy)}`,`${duration((r.next-f.tick)/60)}后征兵 · ${knights(r.heavy)}`)
  return `<span class="rival-head">${header}<kbd>P</kbd></span><strong>${title}</strong>
    <small>${detail}</small><small class="war-status">${status}</small>`
}
