import { dayNumber, townSeconds } from '../game/campaignTime'
import type { FrontierTown } from '../game/frontier'
import { SETTLEMENTS } from '../game/kingdom'
import { MEMORY_SECONDS, type TownMemory } from '../game/townMemory'
import { say } from '../i18n'
import { townRank } from './frontierText'
import { districtPortrait } from './memoryArt'
import { completed, districtName, districtOrder, duration, milestone, waitingFor } from './memoryText'
import { stewardPortrait } from './stewardArt'

// The rank clock and the residents’ project are independent. Keep the
// permanent town record in sight while comparing possible captains.
export function townRecord(t:FrontierTown,m?:TownMemory){
  const rank=townRank(t),next=SETTLEMENTS[t.rank+1],seconds=townSeconds(t)
  const logs=m?.history.filter(r=>r.event!=='return'&&r.event!=='sent').slice(-3)??[]
  return `<div class="town-record">
    <strong>${rank}${next?' → '+townRank({...t,rank:t.rank+1}):''}</strong>
    ${next?`<small>${say('Prosperity','繁荣度')} <b>${Math.floor(t.prosperity)}${t.prosperity>=next?' ✓':' / '+next}</b></small>
      <small>${t.danger?say('Growth paused under attack','受袭期间暂停增长'):seconds?say('Needs ','还需安全时间 ')+'<b>'+duration(seconds)+'</b>'+say(' of peace',''):say('Safe time met ✓','安全时间已满足 ✓')}</small>`:''}
    ${logs.length?`<strong>${say('Town history','城镇大事记')}</strong>${logs.map(r=>
      '<small><b>'+say('Day ','第 ')+dayNumber(r.at)+say('',' 天')+'</b> · '+milestone(r.event,r.name)+'</small>').join('')}`:''}
  </div>`
}

// A local successor is a resident. This view never offers an army order.
export function successorPreview(m:TownMemory,consequence?:string){
  const name=m.successor!,founder=m.founder!
  const notes={
    homes:say('+4 residents','+4 居民'),
    orchard:completed(m,'orchard')?say('+2 fruit per harvest','每次收获 +2 水果'):say('Needs 1 spare fruit','需要 1 份富余水果'),
    sanctuary:say('Medicine carts','药车援助'),
  }
  const next=districtOrder.find(kind=>!completed(m,kind))
  const pause=waitingFor(m)
  const speech=(!consequence||m.independent!==undefined)?
    next==='homes'?say('The families here want to build by the lodge.','这里的居民准备在疗愈所旁建新房。'):
    next==='orchard'?say('Our next harvest will make medicine.','下一茬果实可以用来制药了。'):
    next==='sanctuary'?say('We’re preparing to treat the whole region.','我们正筹备为周边居民看病。'):
      say('Our medicines can reach other towns now.','现在我们的药可以送到邻镇了。'):
    say('I can look after the patients. Take '+founder+' with you.','伤员交给我。让'+founder+'跟你一起出发吧。')
  const current=next&&m.districts.find(d=>d.kind===next)
  const status=pause||(!next?say('Regional care','地区医疗'):(current?say('Building ','建造中 · '):say('Next · ','下一步 · '))+districtName(next))
  const record=[m.treated&&m.treated+say(' HP restored',' 生命已恢复'),m.delivered&&m.delivered+say(m.delivered===1?' delivery':' deliveries',' 次送药'),m.cart&&say('Medicine en route','药车在途')].filter(Boolean).join(' · ')
  return `<div class="captain-hall">
    ${stewardPortrait('oath',3)}
    <div><strong>${name} · ${say('Physician','医师')}</strong>
    <b>${say('Healing Lodge · Trained by ','疗愈所 · 师从')+founder}</b>
    <div>“${speech}”</div></div>
  </div>
  <div class="captain-milestones resident-projects">${districtOrder.map(kind=>{
    const done=completed(m,kind),wait=MEMORY_SECONDS[kind]-m.seconds
    const label=done?say('Done ✓','已完成 ✓'):kind===next&&pause?say('Waiting','等待中'):wait>0?duration(wait):say('Ready','就绪')
    return `<div class="${done?'finished':kind===next?'next':''}">${districtPortrait(kind)}
      <span>${districtName(kind)}</span><small>${notes[kind]}</small><b>${label}</b></div>`
  }).join('')}</div>
  <div class="captain-results">${status}<b>${record||(next?say('Times assume peace and supplies','预计时间需治安稳定、物资充足'):'')}</b></div>
  <div class="captain-effect">${consequence||say('Residents manage these projects. A captain can start a separate building.','居民独立管理疗愈所并安排建设。任命队长可开展其他项目。')}</div>`
}
