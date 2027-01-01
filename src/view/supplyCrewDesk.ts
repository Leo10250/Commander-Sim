import { type Frame } from '../game/model'
import { type DispatchOrder, type SupplyCrew, type Ware, wares } from '../game/estateRules'
import { crewSeconds, supplyQuote } from '../game/supplyCrews'
import { say } from '../i18n'
import { townName } from './frontierText'
import { goodName } from './wealthNames'
import type { FieldAction } from './fieldActions'

const priceText=(n:number)=>say(n+(n===1?' coin':' coins'),n+' 金币')
const seconds=(n:number)=>n+say('s',' 秒')
const stamp=(o:DispatchOrder)=>[o.town,o.good,o.source,o.id,o.price,o.serial].join('/')

function progress(c:SupplyCrew,tick:number){
  const status=c.full?say('Waiting for space','等仓库腾位'):c.paused!==undefined?say('Paused','暂停'):
    c.loaded?say('Returning','运回中'):say('Fetching','采集中')
  return goodName(c.good)+' · '+status+(c.full?'':' · '+seconds(crewSeconds(c,tick)))
}

export function crewSummary(f:Frame,town:number){
  return f.basin?.journey?.opening?.estate?.crews?.filter(c=>c.town===town)
    .map(c=>'<span>'+progress(c,f.tick)+'</span>').join('')??''
}

export function crewButton(f:Frame,good:Ware,town:number,inline=false){
  if(f.basin?.frontier?.towns[town]?.owner!==0)return ''
  const q=supplyQuote(f,town,good),o=q.order
  if(!o){
    if(q.crew&&!inline)return ''
    const reason=q.crew?progress(q.crew,f.tick):q.blocked==='full'?say('Stores full','库存已满'):
      q.blocked==='coins'?say('Need ','需要 ')+priceText(q.price!):
      q.blocked==='town'?say('Defend first','先守城'):say('No known source','未发现产地')
    return '<span class="crew-wait">'+reason+'</span>'
  }
  const source=o.source==='market'?townName(f.basin!.frontier!.towns[o.id]):
    o.source==='tree'?say('Forest','树林'):o.source==='rock'?say('Rocks','矿石'):say('Gathering site','采集点')
  const label=o.price?say('Send buyer','派人买'):say('Send crew','派人取')
  const terms=label+' · '+(o.price?priceText(o.price):seconds(q.seconds!))
  const detail=[label,goodName(good)+' ×1',source,o.price?priceText(o.price):say('Free','免费'),seconds(q.seconds!)].join(' · ')
  return '<button data-dispatch="'+good+'" data-destination="'+town+'" data-quote="'+stamp(o)+
    '" aria-label="'+detail+'" title="'+detail+'">'+terms+'</button>'
}

// Never change the displayed destination or price at click time. The host
// also validates the serial and the exact source before paying on pickup.
export function dispatchAction(f:Frame,button:HTMLButtonElement):FieldAction|undefined{
  const {dispatch,destination,quote}=button.dataset
  const good=wares.find(g=>g===dispatch)
  if(!good||destination===undefined)return
  const {order}=supplyQuote(f,Number(destination),good)
  if(!order||quote!==stamp(order))return
  return {id:'estate/dispatch',label:button.textContent??'',message:{type:'estate',round:f.round,order}}
}
