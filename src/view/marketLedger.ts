import { queuedUnits } from '../game/buildCosts'
import { incoming } from '../game/supplyCrews'
import { tribute } from '../game/charters'
import { materials, wares, type Ware } from '../game/estateRules'
import type { FrontierTown } from '../game/frontier'
import { dist2, type Frame } from '../game/model'
import { visibility } from '../game/vision'
import { localOutput, needs, stock, STORE_LIMIT, type Good } from '../game/wealth'
import { say } from '../i18n'
import { escortEstimate } from './deedText'
import { escortCue } from './escort'
import { otherTown, townName } from './frontierText'
import { heldByDead } from './lessonTowns'
import { roadStatus } from './mountainRoadText'
import { merchantTrail } from './supplyRoutes'
import { stormDelay } from './stormText'
import { guideMarkup } from './materialGuide'
import type { Plan } from './townDesk'
import { goodName } from './wealthNames'
import { siteProduction } from './siteYield'
import { siteName } from './insight'

// Owner 0 can represent two different rulers. Match the worker before
// offering a charter, and keep the other ruler's stocks out of our ledger.
export function tradeAccess(f:Frame,t:FrontierTown){
  const j=f.basin!.journey!,foreign=otherTown(t,j)
  if(!foreign&&t.owner===0&&!t.orcs&&!heldByDead(f,t))return 'owned'
  const sight=visibility(f,0,t)
  if(!sight)return 'unknown'
  return foreign||sight!==2?'charted':'visible'
}

export function reserved(f:Frame,id:number,good:Good){
  const gate=f.basin!.journey!.wealth!.crown.gate
  return gate?.town===id&&gate.lit===undefined&&tribute.some(g=>g===good)
}

// These are independent one-off choices. Do not add mutually exclusive
// projects together, or count the hero's pack as workshop equipment.
function townDemand(f:Frame,t:FrontierTown,g:Ware){
  const j=f.basin!.journey!,w=j.wealth!,o=j.opening!
  if(t.owner!==0||otherTown(t,j)||stock(w.stores[t.id],g))return
  if(reserved(f,t.id,g))return 'gate'
  const house=j.diaspora?.houses.find(q=>q.town===t.id)
  if(house?.established&&house.made>=2&&needs[house.unit]===g)return 'workshop'
  if(o.offers.some(q=>q.town===t.id&&q.reason==='stock'&&q.cost===g))return 'construction'
}

function demandName(key:ReturnType<typeof townDemand>){
  if(key==='gate')return say('Sun Gate','太阳之门')
  if(key==='workshop')return say('Workshop','工坊')
  if(key==='construction')return say('Construction','建造')
}

export function shortage(f:Frame,t:FrontierTown,g:Ware){
  return demandName(townDemand(f,t,g))
}

// Only committed jobs draw down one combined balance. They start from
// the town's own stores, even if a ruler with a loaded pack is in the square.
function onTheWay(f:Frame,t:FrontierTown,g:Ware){
  const b=f.basin!,j=b.journey!
  return t.owner===0&&!otherTown(t,j)?incoming(b.frontier!.wagons,j.opening!.estate,t.id,g,j.wealth!):0
}
export function queuedMaterials(f:Frame,t:FrontierTown,g:Ware){
  const j=f.basin!.journey!
  if(t.owner!==0||otherTown(t,j))return
  const jobs=j.opening!.queue?.towns[t.id]?.items
  const total=queuedUnits(jobs,g)
  if(!total)return
  const local=reserved(f,t.id,g)?0:stock(j.wealth!.stores[t.id],g)
  return {total,missing:Math.max(0,total-local-onTheWay(f,t,g))}
}

// A single carried unit can only be submitted once. Survey and combat
// requests have a good on their record too, but consume no pack items.
export function materialNeed(f:Frame,g:Ware,t?:FrontierTown,project=0){
  const j=f.basin!.journey!,held=j.opening?.estate?.pack[g]??0
  const requests=j.people?.family?.requests.filter(q=>q.stage===0&&q.good===g)??[]
  const total=requests.reduce((n,q)=>n+q.count,0),personal=Math.max(0,total-held)
  const key=t&&townDemand(f,t,g),demand=demandName(key)
  const queued=t&&queuedMaterials(f,t,g)?.missing
  const pending=t?onTheWay(f,t,g):0
  project=Math.max(0,project-pending)
  // The selected plan might already be queued. Only the queue is cumulative,
  // while the preview and the next hire are independent uses of that stock.
  const local=Math.max(project,queued??0,Number(!!demand&&!pending))
  const reasons:string[]=[]
  const need=(reason:string,n:number)=>reason+say(' · Need ×',' · 缺 ')+n
  if(queued&&queued>=project)reasons.push(need(say('Queue','队列'),queued))
  else if(project)reasons.push(need(say('Project','项目'),project))
  if(demand&&!pending&&(key!=='construction'||!queued&&!project))reasons.push(need(demand,1))
  if(personal)reasons.push(need(say('Requests','委托'),personal))
  if(pending)reasons.push(say('Incoming ×','在途 ×')+pending)
  const personalNote=total?say('Requests · Pack ','居民委托 · 行囊 ')+held+'/'+total+' · '+
    requests.map(q=>townName(f.basin!.frontier!.towns[q.town])+' ×'+q.count).join(' / '):''
  const preview=project&&queued?need(say('Selected project alone','仅所选项目'),project):''
  const note=[personalNote,preview].filter(Boolean).join('\n')
  return {local,demand,status:reasons.join(' / '),note,missing:!!(local||personal)}
}

export function outputLine(f:Frame,t:FrontierTown){
  const w=f.basin!.journey!.wealth!,q=w.stores[t.id],g=q.specialty
  const {units,period}=localOutput(w.crown.charter===t.id)
  const rate=t.danger||heldByDead(f,t)?say('Paused','暂停'):
    stock(q,g)>=STORE_LIMIT?say('Full','已满'):'+'+units+' / '+period/60+say('s',' 秒')
  return goodName(g)+' '+rate
}

export function townTradeSummary(f:Frame,t:FrontierTown){
  const missing=wares.flatMap(g=>{
    const count=queuedMaterials(f,t,g)?.missing||Number(!!shortage(f,t,g)&&!onTheWay(f,t,g))
    return count?[goodName(g)+' ×'+count]:[]
  })
  return outputLine(f,t)+(missing.length?say(' · Need ',' · 缺 ')+missing.join(' · '):'')
}

export function useOf(g:Ware){
  return {
    timber:say('Towers, farms, upgrades and recruits','箭塔、农庄、升级与募兵'),
    steel:say('Barracks, upgrades and recruits','兵营、升级与募兵'),
    fruit:say('Infirmaries, upgrades, healing and recruits','医馆、升级、战时救治与募兵'),
    glass:say('Recruitment and arrow making','募兵与制箭'),
    storm:say('Recruitment','募兵'),
    spores:say('Recruitment','募兵'),
    scale:say('Recruitment','募兵'),
    scrap:say('Recruitment','募兵'),
  }[g]
}

// Warehouse counts are live only at home and in sight. Remembered map
// cells never disclose a changing balance, a foreign workshop or a siege.
export function wareNotes(f:Frame,g:Ware,here?:FrontierTown){
  const b=f.basin!,j=b.journey!,w=j.wealth!,towns=b.frontier!.towns
  const known=towns.filter(t=>{
    const access=tradeAccess(f,t)
    return access==='owned'||access==='visible'&&!t.orcs&&t.owner===-1&&!heldByDead(f,t)
  }).sort((a,c)=>dist2(a,f.heroes[0])-dist2(c,f.heroes[0]))
  const producers=known.filter(t=>w.stores[t.id].specialty===g&&!t.danger&&stock(w.stores[t.id],g)<STORE_LIMIT)
  const stores=known.filter(t=>t.id!==here?.id&&stock(w.stores[t.id],g))
  const result:string[]=[]
  if(producers.length)result.push(say('Auto · ','自动生产 · ')+producers.map(t=>townName(t)).join(' / '))
  for(const [i, site] of b.sites.entries()){
    if(site.owner!==0 || !b.teams[0].siteYields?.[i]?.work)continue
    const output=siteProduction(f,0,i)
    if(output?.good===g && output.status)result.push(siteName(b,i)+' · '+output.status)
  }
  if(stores.length)result.push(say('In store · ','库存 · ')+stores.map(t=>townName(t)+' ×'+stock(w.stores[t.id],g)).join(' / '))
  const queue=here&&queuedMaterials(f,here,g)
  if(queue)result.push(say('Queue · ','队列共需 ')+goodName(g)+' ×'+queue.total+
    say(' · Uses local stock only.',' · 仅使用本城库存。'))
  const supply=w.riches.fields.filter(p=>p.town===here?.id&&p.good===g&&p.sealed===undefined&&visibility(f,0,p)===2)
  if(supply.length)result.push(here?.danger?say('Gatherers sheltering','采集队避难中'):
    supply.some(p=>p.load)?say('Gatherers returning with goods','采集队正运货回城'):say('Gatherers working','采集队工作中'))
  return result.join('\n')
}

export function tradeHeader(f:Frame,t?:FrontierTown){
  const j=f.basin!.journey!,w=j.wealth!
  const lines:string[]=[]
  if(!t||!j.opening!.offers.length)lines.push(say('Accept a town’s pledge at its flag to start building.','在旗帜旁接受城镇效忠，即可开始建设。'))
  if(t){
    lines.push(say('Auto · ','自动生产 · ')+outputLine(f,t))
    const charter=localOutput(true)
    if(j.founded&&t.owner===0&&w.crown.charter!==t.id)
      lines.push(say('With a charter','特许后')+' +'+charter.units+' / '+charter.period/60+say('s',' 秒'))
    if(w.crown.embargo===t.id)lines.push(say('Embargo','贸易封锁'))
  }
  return '<div class="trade-summary"><div><strong>'+lines.join(' · ')+'</strong><small>'+
    say('Each town stores up to '+STORE_LIMIT+' of each good. Gatherers and wagons move goods automatically.',
      '各城独立存货，每种最多 '+STORE_LIMIT+' 份。采集队和商车自动运货。')+'</small></div></div>'
}

// The wide selection area and the direct route are sibling buttons so
// selecting a good can never inadvertently close the desk or place an order.
export function supplyRows(plans:Plan[]){
  const deposit=plans[0]?.ware?undefined:plans[0]
  const count=plans.filter(p=>p.missing).length
  const summary=count?say(count+(count===1?' shortage':' shortages'),'缺 '+count+' 种物资'):say('No shortages','暂无缺口')
  const tools='<div class="supply-tools"><strong data-short="'+!!count+'">'+summary+'</strong><div class="ledger-trip"></div>'+(deposit?
    '<button data-plan="0"><kbd>1</kbd>'+deposit.label+' · '+deposit.status+'</button>':'')+
    '<button data-desk="trade">'+say('Trade routes','商路与商队')+'<kbd>W</kbd></button></div>'
  const head='<div class="supply-head"><span>'+say('Material','物资')+'</span><span>'+say('Pack','行囊')+
    '</span><span>'+say('Store','库存')+'</span><span>'+say('Need / price','缺口或售价')+'</span><span>'+say('Source','获取途径')+'</span></div>'
  const rows=plans.map((p,i)=>{
    if(!p.ware||!p.supply)return ''
    const {held,stored,guide}=p.supply
    const quantity=(name:string,n?:number)=>'<span class="ware-count"><i>'+name+' </i>'+(n??'—')+'</span>'
    return '<div class="supply-row"><button data-plan="'+i+'" data-ware="'+p.ware+'" data-missing="'+!!p.missing+'">'+
      '<span class="ware-name"><kbd>'+(i+1)+'</kbd>'+p.art+p.label+'</span>'+
      quantity(say('Pack','行囊'),held)+quantity(say('Store','库存'),stored)+'<em>'+p.status+'</em></button>'+
      guideMarkup(p.ware,guide,true)+'</div>'
  })
  return tools+'<div class="supply-ledger">'+head+rows.join('')+'</div>'
}

export function tradeTraffic(f:Frame,t?:FrontierTown){
  const b=f.basin!,j=b.journey!,w=j.wealth!,{towns,wagons}=b.frontier!
  const visibleName=(id:number)=>towns[id]&&visibility(f,0,towns[id])?townName(towns[id]):say('Unknown town','未知城镇')
  const rows:string[]=[]
  let key=true
  const entry=(title:string,note:string,target?:string)=>{
    const button=target?'<button data-trail="'+target+'">'+say('Track','追踪')+(key?'<kbd>E</kbd>':'')+'</button>':''
    if(target)key=false
    rows.push('<div><span>'+title+'<small>'+note+'</small></span>'+button+'</div>')
  }
  const merchants=[...w.princes.merchants].sort((a,c)=>dist2(a,f.heroes[0])-dist2(c,f.heroes[0]))
  const delayed=stormDelay()
  for(const m of merchants){
    const target='supply/merchant/'+m.id+'/'+m.to+'/'+m.good
    const offer=merchantTrail(f,target)
    if(offer)entry(offer.title,m.storm?delayed:m.quote?say('Escort · ','护送 · ')+escortEstimate(m.quote):offer.hint,target)
    else if(m.contract!==undefined&&visibility(f,0,m)===2)entry(m.name+' → '+visibleName(m.to),escortCue(m,b.creatures).action)
  }
  if(t){
    for(const a of wagons){
      if(a.kind!=='trade'||!a.load||!a.cargo||(a.from!==t.id&&a.to!==t.id)||visibility(f,0,a)!==2)continue
      const status=a.storm?delayed:a.returning?say('Returning','返程'):a.stopped||a.convoy?.paused?say('Waiting','等候中'):say('In transit','运输中')
      entry(visibleName(a.from)+' → '+visibleName(a.to),goodName(a.cargo)+' ×1 · '+status,
        a.convoy&&!a.returning?'supply/'+a.to+'/'+a.cargo:undefined)
    }
    const road=j.pass?.road
    if(road?.town===t.id)entry(say('Frosthaven','霜港村')+' ↔ '+townName(t),roadStatus(road),road.convoy?'supply/mountain':undefined)
    const shop=w.stores[t.id]
    const last=shop.last
    const flows=[last?say('Last delivery · ','上次送达 · ')+goodName(last.good)+' ×1':'',shop.exports?say('Exported ','累计出货 ')+shop.exports:'',
      shop.craft?say('Last crafting input · ','上次制作消耗 · ')+goodName(shop.craft==='quiver'?'glass':shop.craft)+' ×1':'']
    if(flows.some(Boolean))entry(townName(t),flows.filter(Boolean).join(' · '))
  }
  return rows.length?'<div class="trade-traffic">'+rows.join('')+'</div>':''
}

export function bagUse(g:Ware){
  return materials.some(m=>m===g)?
    say('Build with your pack on foot near the square or farm.','步行到广场或农庄附近，行囊可补足建设用料。'):
    say('Recruitment uses town stock. Deposit pack goods in that town.','募兵使用本城库存，行囊物资需到该城存入。')
}
