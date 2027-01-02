import { cityChoices, cityRelation, type CityOrder, type CityRelation } from '../game/cityStates'
import type { FrontierTown } from '../game/frontier'
import type { Frame } from '../game/model'
import { cityHouses } from '../game/princes'
import { say } from '../i18n'
import type { FieldAction } from './fieldActions'
import { townName } from './frontierText'
import { coins } from './highwayStatus'
import { icon } from './icons'
import type { Tale } from './trails'

const terms=(f:Frame,t:FrontierTown)=>cityRelation(t,f.basin!.journey!.realms?.captain??0)
const target=(t:FrontierTown)=>'city/'+t.id
const choiceId=(order:CityOrder)=>['diplomacy',order.town,order.action,order.revision,order.price].join('/')
const timeLeft=(f:Frame,r:CityRelation)=>Math.max(0,Math.ceil((r.until-f.tick)/60))+say('s',' 秒')
const merchant=(t:FrontierTown)=>cityHouses[t.city!.kind]
const status=(f:Frame,r:CityRelation)=>r.state==='claim'?say('Claim · ','索赔 · ')+timeLeft(f,r):
  r.state==='war'?say('At war','交战中'):say('Neutral','中立')

// Knowing the city is a diplomatic fact of this realm. A shared terrain
// map or another kingdom's treaty alone cannot unlock negotiations.
function contacts(f:Frame){
  const rank={claim:0,war:1,neutral:2}
  return f.basin!.frontier!.towns.flatMap(t=>{
    const r=terms(f,t)
    return r?.known?[{t,r}]:[]
  }).sort((a,b)=>rank[a.r.state]-rank[b.r.state]||a.r.until-b.r.until||a.t.id-b.t.id)
}

export function cityClaim(f:Frame){
  return f.basin!.frontier!.towns.some(t=>{
    const r=terms(f,t)
    return r?.known&&r.state==='claim'
  })
}

function summary(f:Frame,t:FrontierTown,r:CityRelation){
  const j=f.basin!.journey!
  if(r.state==='claim')return say('Pay '+coins(r.price)+' before time runs out. Refusal, delay or another raid means war.',
    '限时赔付 '+coins(r.price)+'。拒赔、超时或再次劫掠都会引发战争。')
  if(r.state==='war')return say('Their guards are hostile. A treaty can reopen trade.',
    '守军已与你为敌。可签订和约，恢复通商。')
  if(!j.founded)return say('Trade is open. Found a kingdom before declaring war.','可通商。建立王国后才能主动宣战。')
  if(j.wealth?.crown.embargo===t.id)return say('Your embargo is in force. Use Reopen below to lift it.',
    '你已封锁商路。可在下方点「开放贸易」解除。')
  return say('Trade is open. Attacking this city or its merchants risks war.',
    '可通商。袭击城邦或劫掠其商人可能引发战争。')
}

export function cityRoutes(f:Frame):Tale[]{
  return contacts(f).map(({t,r})=>{
    const [first]=cityChoices(f,t)
    return {
      kind:'front',target:target(t),mark:townName(t),place:t,action:first&&choiceId(first),
      title:townName(t)+' · '+status(f,r),story:summary(f,t,r),
      hint:say('P → W · Negotiate','P → W · 商路交涉')
    }
  })
}

function obstacle(f:Frame,r:CityRelation,o:CityOrder){
  const j=f.basin!.journey!
  if(!f.heroes[0].hp||j.pass?.expedition)return say('Return to the field to negotiate.','回到大地图后再交涉。')
  if(r.state==='claim'&&r.until<=f.tick)return say('Deadline passed. Await the city’s reply.','已过期限，请等城邦答复。')
  const short=o.price-(j.wealth?.crown.coins??0)
  if(short>0)return say('Short by '+coins(short)+'. Sell supplies from your pack at a town.',
    '还差 '+coins(short)+'。可去城镇出售行囊中的物资。')
}

function proposal(f:Frame,t:FrontierTown,r:CityRelation,order:CityOrder){
  const j=f.basin!.journey!,city=townName(t),{price,action}=order
  const war=action==='declare'||action==='refuse'
  const label=action==='pay'?say('Pay ','赔付 ')+coins(price):
    action==='truce'?say('Peace · ','议和 · ')+coins(price):
    action==='declare'?say('Declare war','宣战'):say('Refuse and fight','拒赔开战')
  const effect=war?say('War starts immediately. Trade stops and the city guards become hostile.',
    '立即开战，商路中断，城邦守军将与你为敌。'):
    action==='pay'?say('The claim ends. Another raid may still trigger immediate war.',
      '本次索赔结清。短期内再次劫掠仍可能直接开战。'):
    j.wealth?.crown.embargo===t.id?say('War ends. Lift your embargo separately to resume trade.',
      '战争结束。另须解除己方的封锁才能恢复贸易。'):
    say('War ends and trade can resume.','战争结束，恢复通商。')
  const scope=f.partner?(j.realms?say('Only your kingdom is affected.','只影响你的王国。'):
    say('This binds both co-rulers.','此决定对两位共治者都生效。')):''
  const balance=j.wealth?.crown.coins??0
  const blocked=obstacle(f,r,order)
  const money=price&&!blocked?say('Treasury ','国库 ')+balance+' → '+coins(balance-price):''
  const detail=[blocked??money,r.state==='claim'?status(f,r):''].filter(Boolean).join(' · ')||effect
  const offer:FieldAction={
    id:choiceId(order),town:t.id,spot:t,
    label:city+' · '+label,detail,
    context:[detail===effect?'':effect,scope].filter(Boolean).join(' '),
    warning:war,unavailable:!!blocked,confirm:label,
    message:blocked?undefined:{type:'diplomacy',round:f.round,order}
  }
  return {offer,order,label,blocked,effect,scope,money}
}

export function cityActions(f:Frame,t:FrontierTown):FieldAction[]{
  const r=terms(f,t)
  return r?.known?cityChoices(f,t).map(o=>proposal(f,t,r,o).offer):[]
}

// Never reuse a displayed price or change one decision into a different
// one after a co-ruler responds. Rebuild the exact offer from this frame.
export function cityQuote(f:Frame,id:string){
  const t=f.basin!.frontier!.towns[Number(id.split('/')[1])]
  const r=t&&terms(f,t)
  if(!r?.known)return
  return cityChoices(f,t).map(o=>proposal(f,t,r,o)).find(a=>a.offer.id===id)
}

export function cityBook(f:Frame,pinned?:string,review?:string){
  const towns=contacts(f)
  if(!towns.length)return ''
  let key=0
  const cards=towns.map(({t,r})=>{
    const city=townName(t),track=target(t),active=track===pinned
    const offers=cityChoices(f,t).map(o=>proposal(f,t,r,o))
    const selected=offers.find(a=>a.offer.id===review)
    const message=offers.find(a=>a.blocked)?.blocked
    const choice=({offer,label,blocked}:typeof offers[number])=>{
      const k=++key
      return `<button type="button" data-city-choice="${offer.id}" ${review?'':'aria-keyshortcuts="'+k+'"'}
        ${offer.warning?'class="hostile"':''} ${blocked?'disabled':''}>${review?'':'<kbd>'+k+'</kbd>'}${label}</button>`
    }
    const decision=selected?`<div class="city-review" role="group" aria-label="${selected.offer.label}">
      <b>${selected.offer.label}</b>
      ${selected.money?'<small>'+selected.money+'</small>':''}
      <p>${selected.effect} ${selected.scope}</p>
      <div class="city-buttons">
        <button type="button" data-city-confirm="${selected.offer.id}" class="${selected.offer.warning?'hostile':'settle'}" aria-keyshortcuts="Enter F">
          <kbd>F</kbd>${say('Confirm','确认')}</button>
        <button type="button" data-city-back aria-keyshortcuts="Escape"><kbd>Esc</kbd>${say('Back','返回')}</button>
      </div>
    </div>`:offers.length?`<div class="city-buttons">${offers.map(choice).join('')}</div>
      ${message?'<small class="city-short">'+message+'</small>':''}`:''
    return `<div class="city-talk ${r.state}" data-city="${t.id}" role="group" aria-label="${city}">
      <div class="city-head">${icon(t.city!.kind==='harbor'?'globe':'create')}
        <div><b>${city}</b><small>${say('Merchant ','商人 ')+merchant(t)}</small></div>
        <strong>${status(f,r)}</strong>
      </div>
      <p>${summary(f,t,r)}</p>
      ${decision}
      <button type="button" data-city-track="${track}" aria-pressed="${active}">${icon('follow')}
        ${(active?say('Untrack ','取消追踪 · '):say('Track ','追踪 · '))+city}</button>
    </div>`
  }).join('')
  return `<div class="city-desk"><div class="city-heading"><b>${say('City diplomacy','城邦外交')}</b>
    <small>${say('Treasury · ','国库 · ')+coins(f.basin!.journey!.wealth!.crown.coins)}</small></div>${cards}</div>`
}
