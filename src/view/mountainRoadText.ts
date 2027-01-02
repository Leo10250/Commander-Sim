import { say } from '../i18n'
import { layover, type MountainRoad, type MountainReport } from '../game/mountainRoad'
import { goodName } from './wealthNames'

export const frosthaven=()=>say('Frosthaven','霜港村')
export const deliveryCount=(n:number)=>n+say(n===1?' delivery':' deliveries',' 次送达')
export function roadStatus(r:MountainRoad){
  if(r.storm)return say('Storm delay · M → lightning to reopen the road','风暴暂缓运输 · 按 M 点闪电，派兵封印')
  if(r.stopped==='raid')return say('Sunsteel waiting at the gate · Drive off the raiders','日钢商车在隘口等候 · 击退劫掠者')
  if(r.stopped==='occupied')return say('Trade paused · Reclaim the destination town','商路暂停 · 夺回收货城镇')
  if(r.stopped==='danger')return say('Trade paused · Defend the destination town','商路暂停 · 保卫收货城镇')
  if(r.stopped==='closed')return say('Trade paused · Waiting for markets to reopen','商路暂停 · 等待市场重开')
  const guest=r.guest&&r.settled===undefined?r.guest+' · ':''
  switch(r.phase){
    case 'waiting':return say('Meet Liv · Open the trade route','找莉芙开通商路')
    case 'toGate':return guest+say('Sunsteel crossing the pass','日钢正在运下山')
    case 'home':return guest+say('Sunsteel nearing town','日钢即将送达城镇')
    case 'return':case 'climb':return (r.cargo?goodName(r.cargo):say('Builders','工匠'))+say(' bound for Frosthaven','正在前往霜港村')
    case 'rest':return say('Loading Sunsteel · Next trip in ','正在装载日钢 · 距发车 ')+Math.ceil((layover-r.progress)/60)+'s'
  }
}
export function roadDetails(r:MountainRoad,town:string){
  const stage=!r.trips?say('First round trip opens the market.','第一趟往返后开市。'):r.trips===1?
    say('Market open. Next round trip builds homes.','市集开放。下一趟往返后建造新居。'):say('Market and new homes built.','集市和新居已建成。')
  const person=r.guest&&r.settled!==undefined?r.guest+say(' lives in ',' 定居于 ')+town+' · ':''
  const goods=r.marketGood?'<br>'+say('On sale in the square · ','广场上出售 · ')+goodName(r.marketGood)+say(' from ',' 来自 ')+town:''
  return '<p><b>'+frosthaven()+' ↔ '+town+'</b>　'+roadStatus(r)+'<br>'+person+deliveryCount(r.deliveries)+' · '+stage+goods+'</p>'+
    (r.veteran?'<p class="pass-caption">'+say(r.leader+' mapped a shortcut after the siege. Wagons travel 25% faster.',r.leader+' 在攻城后标出了近道，商车速度提升 25%。')+'</p>':'')
}

export function roadNews(e:MountainReport,town:string){
  const cargo=e.cargo?goodName(e.cargo):say('Builders','工匠')
  switch(e.event){
    case 'opened':return {title:e.name?e.name+say(' left for ',' 出发前往 ')+town:say('Trade route opened','商路开通'),
      detail:say('The Sunsteel wagon travels on its own.','日钢商车会自行往返。')}
    case 'loaded':return {title:say('Wagon through the pass','商车已越过山隘'),detail:(e.name?e.name+' · ':'')+goodName('steel')+' → '+town}
    case 'arrived':return {title:e.name?e.name+say(' settled in ',' 定居于 ')+town:town+say(' · First delivery',' · 首次到货'),
      detail:(e.name?say('+1 resident · ','居民 +1 · '):'')+(e.sold?say('Stores full · +1 coin','库存已满 · 金币 +1'):say('+1 Sunsteel','日钢 +1')),
      extra:cargo+' → '+frosthaven()}
    case 'market':return {title:say('Frosthaven market opened','霜港市集开张'),detail:cargo+say(' arrived. The next trip builds homes.','抵达。下次往返后将建造新居。')}
    case 'houses':return {title:say('New homes in Frosthaven','霜港村增添新居'),detail:say('Visit the village from town or the mountain pass.','从城镇或山隘重返村庄。')}
    case 'blocked':return {title:say('Mountain trade paused','山地贸易暂停'),detail:town+say(' · Wagons wait for safe, open markets.',' · 商车等候市场安全重开。')}
    case 'resumed':return {title:say('Mountain trade resumed','山地贸易恢复'),detail:frosthaven()+' ↔ '+town}
  }
}
