import { buildSpec, type BuildItem, type QueueOrder } from '../game/buildQueue'
import { materials, type Material } from '../game/estateRules'
import { tribute } from '../game/charters'
import type { Frame, Vec } from '../game/model'
import type { FrontierTown } from '../game/frontier'
import { stock } from '../game/wealth'
import { say } from '../i18n'
import type { FieldAction } from './fieldActions'
import { building } from './roadReports'
import { goodName } from './wealthNames'
import { upgradeName } from './estateText'
import { seconds } from './estatePlans'
import { guideButton } from './materialGuide'

function name(item:BuildItem){
  return item.target?upgradeName(item.target):item.kind==='farm'?say('Farm','农庄'):building(item.kind)
}

export function queueAction(f:Frame,town:number,item:BuildItem,action:QueueOrder['action'],grant?:Vec):FieldAction{
  const revision=f.basin!.journey!.opening!.queue?.towns[town]?.revision??0
  const order:QueueOrder={town,revision,action,kind:item.kind,target:item.target}
  if(grant)order.grant={x:grant.x,y:grant.y}
  const label=grant?say('Build and keep planning','开工并继续安排'):say('Queue ','加入队列 · ')+name(item)
  return {id:'townQueue',label,message:{type:'townQueue',round:f.round,order}}
}

// Project the queue against today's stores, counting each item only once.
// A shortage anywhere invalidates all subsequent finish estimates.
export function buildSchedule(f:Frame,t:FrontierTown,expanded=false){
  const j=f.basin!.journey!,o=j.opening!,w=j.wealth!,q=o.queue?.towns[t.id]
  const active=[...o.works,...o.estate?.farms??[]].find(p=>p.town===t.id&&(p.job||p.done>(p.paused??f.tick)))
  const count=q?.items.length??0
  if(!active&&!count)return ''
  const job=active?.job??active
  const now=job?.paused??f.tick
  let eta=job?Math.max(0,job.done-now)/60:0
  let delayed=t.danger||job?.paused!==undefined
  const rows:string[]=[]
  let summary=''
  if(active&&job){
    const title=name({kind:active.kind,target:active.job?.target})
    const paused=job.paused!==undefined
    const label=paused?say('Paused','暂停'):active.job?say('Upgrading','升级中'):say('Building','施工中')
    summary=`<div class="crew-job"><strong>${title}</strong><progress aria-label="${title}" max="${job.done-job.start}" value="${Math.max(0,now-job.start)}"></progress>
      <small><span class="${paused?'queue-wait':'crew-action'}">${label} · </span>${say('','剩余 ')}${seconds(eta)}${say(' left','')}</small></div>`
    if(paused)rows.push('<small class="queue-wait">'+say('Defend the town to resume.','先守住城镇，再继续施工。')+'</small>')
  }
  const gate=w.crown.gate,held=(g:Material)=>gate?.town===t.id&&gate.lit===undefined&&tribute.some(k=>k===g)
  const available={timber:0,steel:0,fruit:0}
  for(const g of materials)available[g]=held(g)?0:stock(w.stores[t.id],g)
  q?.items.forEach((item,i)=>{
    const spec=buildSpec(item),title=name(item)
    const missing:string[]=[],cost:string[]=[]
    let needed:Material|undefined
    for(const g of materials){
      const n=spec.cost[g]
      if(!n)continue
      cost.push(goodName(g)+' ×'+n)
      const short=n-available[g]
      if(short>0){
        needed??=g
        missing.push(goodName(g)+' ×'+short+(held(g)?say(' reserved for Sun Gate','（太阳门预留）'):''))
      }
      available[g]=Math.max(0,-short)
    }
    eta+=spec.seconds
    const stop=i===0&&!o.project?say('Build the capital defense first','先在首城修建防御工事'):
      i===0&&t.danger?say('Under attack','城镇遇袭'):i===0&&q.noPlot&&!missing.length?say('No open plot','没有空地'):
      missing.length?say('Need ','还缺 ')+missing.join(' · '):''
    const state=stop?(!i&&!active?say('Paused · ','暂停 · '):'')+stop:delayed?say('Waiting','等候前项'):
      say('Done in ~','约 ')+seconds(eta)+say('','后完成')
    if(!i){
      const next=active?say('Next · ','下一项 · ')+title+(stop?' · '+stop:''):title+' · '+state
      summary+=`<small class="queue-next${stop?' queue-wait':''}">${next}</small>`
    }
    delayed||=!!stop
    const button=(op:string,label:string,mark:string)=>
      `<button data-queue="${op}" data-row="${i}" aria-label="${label} · ${title}" title="${label}">${mark}</button>`
    const supplies=say('Supplies','物资')
    const help=needed?`<button data-need="${needed}" aria-label="${supplies} · ${goodName(needed)}">${supplies}</button>${guideButton(f,needed,t.id)}`:''
    rows.push(`<div class="queue-row"><div><strong>${i+1}. ${title}</strong> <small>${cost.join(' · ')} · ${seconds(spec.seconds)}</small>
      <small class="${stop?'queue-wait':''}">${state}</small></div>
      ${help}
      ${i>0?button('up',say('Move up','上移'),'↑'):''}
      ${i+1<q.items.length?button('down',say('Move down','下移'),'↓'):''}
      ${button('cancel',say('Cancel','取消'),say('Cancel','取消'))}</div>`)
  })
  const id='town-queue-'+t.id
  return `<div class="build-schedule"><div class="queue-summary">${summary}
    <button data-queue="toggle" aria-expanded="${expanded}" aria-controls="${id}" aria-keyshortcuts="T">${say('Queue','队列')} ${count}<kbd>T</kbd></button></div>
    <div class="queue-details" id="${id}" aria-live="polite">${rows.join('')}
      <small>${say('One crew per town. Queued jobs use local stores at start and resume automatically.',
        '每城一队工匠。排队项目开工时扣本城库存，条件满足后自动接续。')}</small></div></div>`
}
