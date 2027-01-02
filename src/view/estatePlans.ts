import { dist2, type Frame } from '../game/model'
import type { FrontierTown } from '../game/frontier'
import { stock, exportable, STORE_LIMIT, type Good } from '../game/wealth'
import { bagUse, materialNeed, reserved, useOf, wareNotes } from './marketLedger'
import { visibility } from '../game/vision'
import { maxHealth } from '../game/vitals'
import {
  materials, farmCost, rank, volume, options, specs, worksite, priceAt,
  preferredCrop, hasHenhouse, wares, type Price, type EstateOrder, type FarmTask, type Improvement,
  type Upgrade, type Ware, type Pack,
} from '../game/estateRules'
import { say } from '../i18n'
import { heldByDead } from './lessonTowns'
import { goodName } from './wealthNames'
import { townName } from './frontierText'
import { projectArt,homeland } from './estateArt'
import { benefit,benefitLines,upgradeName } from './estateText'
import { materialGuide } from './materialGuide'
import { seller, supplyRoute } from './supplyRoutes'
import { closedToYou } from './highwayStatus'
import { icon } from './icons'
import { estateIcon } from './estateIcons'
import type { FieldAction } from './fieldActions'
import type { Plan } from './townDesk'

type Command<T=EstateOrder>=T extends EstateOrder?Omit<T,'serial'>:never
export function orderAction(f:Frame,label:string,cmd:Command):FieldAction{
  const serial=f.basin!.journey!.opening!.estate?.serial??0
  return {id:'estate/'+cmd.action,label,message:{type:'estate',round:f.round,order:{...cmd,serial}}}
}
export const seconds=(s:number)=>Math.ceil(s)+say('s',' 秒')
export const levelTag=(id?:Upgrade)=>['','I','II','III'][rank(id)]
export function bagAt(f:Frame,t:FrontierTown):Pack|undefined{
  const h=f.heroes[0],j=f.basin!.journey!,a=j.opening!.estate
  if(h.hp&&!h.back&&h.slot===-1&&!j.pass?.expedition&&!j.dragon.mounted&&!j.walking?.aboard&&j.harvest?.flight===undefined&&
    worksite(h,t,a?.farms.find(p=>p.town===t.id)))return a?.pack??{}
}
export function quote(f:Frame,t:FrontierTown,price:Price,skipJob=false){
  const j=f.basin!.journey!,o=j.opening!,q=j.wealth!.stores[t.id],pack=bagAt(f,t)
  const busy=[...o.works,...o.estate?.farms??[]].some(p=>p.town===t.id&&(p.job||p.paused!==undefined||p.done>f.tick))
  const missing:Ware[]=[],deficit:Pack={}
  const parts:string[]=[]
  const cost=materials.filter(g=>price[g]).map(g=>{
    const have=reserved(f,t.id,g)?0:stock(q,g)
    const used=Math.max(0,price[g]!-have)
    const short=used-(pack?.[g]??0)
    if(short>0){deficit[g]=short;missing.push(g);parts.push(goodName(g)+' ×'+short)}
    return goodName(g)+' ×'+price[g]
  }).join(' · ')
  const blocked=t.danger?say('Defend the town first','先守住城镇'):!o.project?say('Build a defense first','请先建造首座防御建筑'):
    busy&&!skipJob?say('Crew busy','工匠忙碌中'):missing.length?say('Missing ','还缺 ')+parts.join(' · '):undefined
  return {cost,blocked,missing,deficit}
}
export function improvement(f:Frame,t:FrontierTown,p:Improvement,pick?:Upgrade) {
  const culture=homeland(f)
  const upgrades=options(p)
  if(p.job){
    const job=p.job,remaining=seconds((job.done-(job.paused??f.tick))/60)
    return {html:'<div class="works-current">'+projectArt(p.kind,job.target,culture)+'<span><strong>'+upgradeName(job.target)+
      '</strong><small>'+(job.paused!==undefined?say('Paused','已暂停'):say('Upgrading','升级中'))+' · '+remaining+'</small></span></div>'}
  }
  if(!upgrades.length)return {html:'<div class="works-final">'+say('Fully upgraded','已达最高等级')+' · '+benefit(p.level!)+'</div>'}
  const id=upgrades.length===1?upgrades[0]:pick
  const rows=upgrades.map((key,i)=>{
    const spec=specs[key],{cost,blocked,missing,deficit}=quote(f,t,spec.cost)
    const body=projectArt(p.kind,key,culture)+'<span><strong>'+upgradeName(key)+' · '+levelTag(key)+'</strong><small>'+
      benefitLines(key).join('</small><small>')+'</small><em>'+cost+' · '+seconds(spec.seconds)+'</em>'+
      (blocked?'<small class="needs">'+blocked+'</small>':'')+'</span>'
    return {key,blocked,missing,deficit,card:upgrades.length===1?'<div class="works-current">'+body+'</div>':
      '<button data-branch="'+key+'" aria-pressed="'+(key===id)+'">'+body+'<kbd>'+(i?'X':'Z')+'</kbd></button>'}
  })
  const row=rows.find(r=>r.key===id)
  const html=(upgrades.length===2?'<div class="branch-label">'+say('Choose one · Permanent','选择升级方向 · 建成后不可更换')+(p.kind==='infirmary'?say(' · Radius from flag',' · 以城镇旗帜为中心'):'')+'</div>':'')+
    '<div class="works-choices">'+rows.map(r=>r.card).join('')+'</div>'
  const action=row&&!row.blocked?orderAction(f,say('Upgrade to ','升级为')+upgradeName(row.key),
    {action:'upgrade',town:t.id,target:row.key}):undefined
  return {html,action,missing:row?.missing[0],shortages:row?.missing,deficit:row?.deficit}
}

export function farmPlans(f:Frame,t:FrontierTown):Plan[]{
  const j=f.basin!.journey!,o=j.opening!,town=t.id,farm=o.estate?.farms.find(p=>p.town===town)
  const art=projectArt('farm',farm?.level,homeland(f))
  if(!farm){
    const {blocked,cost,missing}=quote(f,t,farmCost)
    return [{art,label:say('Farm','农庄'),description:say('Residents grow and harvest crops.','建成后，居民自动种菜、收菜。'),
      info:say('Choose a crop or add a coop. Residents store moonfruit, feed hens and collect eggs.','可改种月果或加建鸡舍。居民会把月果送入仓库，用蔬菜喂鸡并收蛋。'),
      status:cost+' · '+seconds(6)+(blocked?' · '+blocked:''),missing:!!missing.length,
      need:missing[0],action:blocked?undefined:orderAction(f,say('Build farm','建造农庄'),{action:'place',town})}]
  }
  const name=farm.level?upgradeName(farm.level):say('Farm','农庄')
  const p:Plan={art,label:name+' · '+levelTag(farm.level),site:farm,info:'',status:'',
    description:say('Greens ','蔬菜 ')+farm.greens+say(' · Eggs ',' · 鸡蛋 ')+farm.eggs}
  if(farm.done>f.tick||farm.paused!==undefined&&farm.paused<farm.done){
    p.status=(t.danger?say('Paused','暂停'):say('Building','施工中'))+' · '+seconds((farm.done-(farm.paused??f.tick))/60)
    return [p]
  }
  p.status=farm.job?say('Upgrading','升级中'):rank(farm.level)===3?say('View benefits','查看效果'):say('Upgrade farm','升级农庄')
  p.upgrade=farm
  // Stable slots keep a live harvest from moving a different action under F.
  const rows=[p]
  const {crop,coop,eggs,greens}=farm,fruit=preferredCrop(farm)==='fruit'
  const waiting=t.danger||farm.paused!==undefined
  const action=(task:FarmTask,label:string,blocked=false)=>
    waiting||blocked?undefined:orderAction(f,label,{action:'work',town,task})
  const status=(text:string)=>waiting?say('Paused · Under attack','遇袭暂停'):text
  const full=stock(j.wealth!.stores[town],'fruit')>=STORE_LIMIT
  const priority=fruit?say('Favor moonfruit','优先种月果'):say('Favor greens','优先种蔬菜')
  const current=crop?.plant==='fruit'?say('Moonfruit','月果'):say('Greens','蔬菜')
  const next=fruit?say('Favor greens','优先种蔬菜'):say('Favor moonfruit','优先种月果')
  rows.push({art:estateIcon(crop?.plant??'greens'),label:say('Field','菜田'),description:priority,
    status:status(crop?current+' +'+crop.yield+' · '+seconds(crop.left/60):say('Sowing','播种中')),
    info:(farm.pendingFruit?say('Awaiting storage · Moonfruit ×','待入库 · 月果 ×')+farm.pendingFruit+' · ':'')+
      (fruit&&full?say('Stores full. Residents grow greens until space opens.','仓库已满，居民暂时改种蔬菜。'):
      say('Residents harvest and replant. A change starts next crop.','居民自动收种，调整后从下一茬生效。'))+
      (hasHenhouse(farm)?say(' A shortage of feed takes priority.','缺饲料时先种菜。'):''),
    action:action(fruit?'greens':'fruit',next)})
  const house=hasHenhouse(farm)
  rows.push({art:estateIcon('hen'),label:say('Coop','鸡舍'),
    description:house?say('Auto feed & collect','自动喂鸡、收蛋'):say('1 green per feeding','每次喂食消耗 1 份蔬菜'),
    status:status(!house?say('Build coop','建鸡舍'):coop?
      (farm.hen?say('Eggs +','鸡蛋 +')+coop.yield:say('Chick growing','小鸡成长中'))+' · '+seconds(coop.left/60):
      greens?say('Feeding','喂食中'):say('Waiting for greens','等待蔬菜')),
    info:say('Residents use one green per feeding and store the eggs for you.','居民每次用 1 份蔬菜喂鸡，鸡蛋自动存入农庄。'),
    action:house?undefined:action('henhouse',say('Build coop','建鸡舍'))})
  if(house||eggs){
    const closed=j.wealth!.crown.embargo===town,here=!!bagAt(f,t),hurt=f.heroes[0].hp<maxHealth(f.heroes[0])
    const empty=say('No eggs yet','暂无鸡蛋')
    const sell=say('Sell eggs','卖鸡蛋'),meal=say('Cook omelet','做蔬菜煎蛋')
    rows.push({art:estateIcon('coins'),label:sell,description:say('2 coins per egg','每枚 2 金币'),info:'',
      status:status(closed?say('Embargo','贸易封锁'):!eggs?empty:say('Coins +','金币 +')+eggs*2),
      action:action('sell',sell+' ×'+eggs,closed||!eggs)})
    rows.push({art:estateIcon('meal'),label:meal,description:say('1 egg + 1 green · Heal 45%','鸡蛋和蔬菜各 1 · 恢复 45% 生命'),info:'',
      status:status(!eggs?empty:!here?say('Return to town','回城食用'):!greens?say('Need greens','缺蔬菜'):!hurt?say('Full HP','生命已满'):say('Eat now','立即食用')),
      action:action('meal',meal,!eggs||!here||!greens||!hurt)})
  }
  return rows
}

export function marketTown(f:Frame){
  const b=f.basin!,h=f.heroes[0]
  return b.frontier!.towns.find(t=>t.owner===-1&&!t.orcs&&!t.danger&&dist2(t,h)<240**2&&
    visibility(f,0,t)===2&&!heldByDead(f,t)&&!!bagAt(f,t))
}
export function supplyPlans(f:Frame,t?:FrontierTown,_focus?:Ware,project?:Price):Plan[]{
  const j=f.basin!.journey!,w=j.wealth!,o=j.opening!,pack=o.estate?.pack??{},size=volume(pack)
  const rows:Plan[]=[],town=t?.id??-1,q=w.stores[town],here=!!t&&!!bagAt(f,t),closed=w.crown.embargo===town||closedToYou(f,town)
  const deficit:Pack=t&&project?quote(f,t,project).deficit:{}
  const contents=wares.filter(g=>pack[g]).map(g=>goodName(g)+' ×'+pack[g]).join(' · ')
  const fit=!!q&&wares.some(g=>!!pack[g]&&stock(q,g)<STORE_LIMIT)
  if(t?.owner===0&&size){
    const can=here&&fit&&!t.danger
    rows.push({label:say('Deposit supplies','存入仓库'),description:contents,art:icon('hold'),
      info:say('Deposit everything that fits. Overflow stays in your pack.','装不下的物资会留在行囊里。'),
      status:!here?say('Return to ','回到')+townName(t):!fit?say('Stores full','仓库已满'):t.danger?say('Under attack','城镇遇袭'):say(size+' items',size+' 件'),
      action:can?orderAction(f,say('Deposit','存入仓库'),{action:'deposit',town}):undefined})
  }
  for(const g of wares){
    const inStore=q?stock(q,g):0,held=pack[g]??0
    const need=materialNeed(f,g,t,deficit[g]),missing=need.missing
    const guide=materialGuide(f,g,need.local?t?.id:undefined),shop=seller(f,g,town)
    const supply={held,stored:t?inStore:undefined,guide,preview:deficit[g]}
    const actions:FieldAction[]=guide.action?[guide.action]:[]
    const packUse=t&&need.local&&held?say('Deposit your pack at ','把行囊里的物资存入')+townName(t)+
      say(' to replenish the store.','的仓库。'):bagUse(g)
    const info=[need.note,useOf(g)+' · '+fieldTip(g),wareNotes(f,g,t),packUse]
    if(shop&&(shop.owner===-1||o.offers.some(a=>a.town===shop.id))){
      const price=priceAt(g,w.stores[shop.id].specialty)
      info.push(townName(shop)+' · '+say(price===1?'1 coin':price+' coins',price+' 金币'))
      const track='supply/shop/'+shop.id+'/'+g
      if(price<=w.crown.coins&&guide.action?.track!==track)
        actions.push({id:'track',track,label:say('Visit ','前往')+townName(shop)})
    }
    if(!t){
      rows.push({art:estateIcon(g),label:goodName(g),ware:g,info:info.filter(Boolean).join('\n'),
        description:say('Pack ','行囊 ')+held,status:need.status||'—',missing,supply,action:actions.shift(),links:actions})
      continue
    }
    const price=priceAt(g,q.specialty)
    const spare=exportable(q,g,j.diaspora?.houses.find(a=>a.town===town),o.offers.some(a=>a.town===town&&a.cost===g&&!a.project))
    const coins=price-w.crown.coins
    const stop=t.danger?say('Under attack','城镇遇袭'):closed?say('Embargo','贸易封锁'):
      reserved(f,town,g)||!spare?(inStore?say('Reserved','已预留'):say('Sold out','售罄')):
      coins>0?say('Need '+coins+' more '+(coins===1?'coin':'coins'),'还缺 '+coins+' 金币'):undefined
    const canBuy=here&&!stop
    const buy=orderAction(f,say('Buy 1 · '+price+(price===1?' coin':' coins'),'买 1 份 · '+price+' 金币'),{action:'buy',town,good:g,price})
    const storeTrack='supply/shop/'+town+'/'+g
    if(!here&&!stop&&!need.local&&guide.action?.track!==storeTrack)
      actions.push({id:'track',track:storeTrack,label:say('Go to ','前往')+townName(t)})
    if(need.demand&&!t.danger&&!closed&&!reserved(f,town,g)){
      const {source,cart,path}=supplyRoute(f,town,g)
      if(source){
        actions.push({id:'shipment',label:say('Request ×1','请求一车'),message:{type:'shipment',round:f.round,from:source.id,town,cargo:g}})
        info.push(path.story)
      }else if(cart){
        actions.push({id:'track',track:path.target,label:say('Track supply','追踪补给')})
        info.push(path.story)
      }
    }
    if(coins>0&&spare&&!closed&&!t.danger&&o.project&&!missing)info.push(say('Sell eggs at a farm for 2 coins each.','在农庄出售鸡蛋，每枚得 2 金币。'))
    // Buying from this same warehouse cannot fill its own shortage.
    // Keep the purchase available as a deliberate secondary transfer.
    const primary=canBuy&&!need.local?buy:actions.shift()
    if(canBuy&&need.local){
      actions.push(buy)
      info.push(say('Buying here moves one from these stores to your pack.','在此购买会从本城库存转 1 份到行囊。'))
    }
    const status=need.status||(!inStore?'—':stop||say(price===1?'1 coin':price+' coins',price+' 金币'))
    if(missing&&reserved(f,town,g))info.push(say('Local stock reserved for the Sun Gate.','本城物资预留给太阳门。'))
    rows.push({art:estateIcon(g),label:goodName(g),ware:g,info:info.filter(Boolean).join('\n'),missing,
      description:say('Store ','库存 ')+inStore+say(' · Pack ',' · 行囊 ')+held,
      status,supply,action:primary,links:actions.filter(a=>a.id!=='findSupply')})
  }
  return rows
}
export function fieldTip(g:Good){
  if(g==='timber')return say('Face a tree and press F to chop.','靠近树木，按 F 伐木。')
  if(g==='steel')return say('Press F near a rock to mine.','靠近岩石，按 F 采矿。')
  if(g==='fruit')return say('Set a farm to favor moonfruit, or press F at a grove.','让农庄优先种月果，或到果林按 F 采集。')
  if(g==='scrap')return say('Salvagers bring metal from wrecks. Buy surplus in town.','回收队从残骸运回星铁，可到有余货的城镇购买。')
  if(g==='scale')return say('Crews recover scales from fallen drakes. Buy surplus in town.','采集队从阵亡的龙身上回收龙鳞，可到有余货的城镇购买。')
  if(g==='glass')return say('Press F at a Frostfell mine.','到霜雪岭的矿点按 F 采集。')
  if(g==='storm')return say('Press F at a Foxfire Hills deposit.','到狐火丘的矿点按 F 采集。')
  if(g==='spores')return say('Press F at a Glowcap Fen patch.','到荧菇泽的采集点按 F 采集。')
  return say('Press F at a resource site to gather.','到产地按 F 采集。')
}
