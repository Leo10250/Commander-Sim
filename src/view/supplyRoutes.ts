import { PASS_MEETING_RADIUS } from '../game/escortPay'
import { homeCart } from '../game/mountainRoad'
import { FIELD_REACH, TOOL_REACH, priceAt, wares, type Ware } from '../game/estateRules'
import { landmarks, original } from '../game/landscape'
import { tribute } from '../game/charters'
import { dist2, type Frame } from '../game/model'
import { visibility } from '../game/vision'
import { exportable, goods, needs, stock, STORE_LIMIT, type Good } from '../game/wealth'
import { say } from '../i18n'
import { escortHint } from './convoyText'
import { stormDelay } from './stormText'
import { closedToYou, coins, embargoAdvice, merchantEmbargo } from './highwayStatus'
import { otherTown, townName } from './frontierText'
import { heldByDead } from './lessonTowns'
import type { Tale } from './trails'
import { goodName } from './wealthNames'

export function supplyRoute(f:Frame, town:number, cargo:Good) {
  const b=f.basin!, j=b.journey!, w=j.wealth!, {towns,roads,wagons}=b.frontier!
  const t=towns[town], gate=w.crown.gate
  const target='supply/'+town+'/'+cargo
  const merchant=w.princes.merchants.find(m=>m.to===town && m.good===cargo && !m.wait && !m.returning && (m.contract!==undefined||visibility(f,0,m)===2))
  const wagon=wagons.find(m=>m.to===town && m.kind==='trade' && m.cargo===cargo && m.load>0 && !m.returning)
  const cart=wagon?.requested?wagon:merchant??wagon
  const title=goodName(cargo)+' → '+townName(t)
  const local=w.stores[town].specialty===cargo
  const connected=towns.filter(u=>u.id!==town && !otherTown(u,j) && !u.orcs && u.owner!==1 && !heldByDead(f,u) &&
    (u.owner===0||visibility(f,0,u)) && roads.some(r=>r.includes(town)&&r.includes(u.id)))
    .sort((a,c)=>dist2(a,t)-dist2(c,t))
  const source=!cart&&!t.danger&&w.crown.embargo!==town&&!closedToYou(f,town)?connected.find(u=>{
    const protectedWorks=j.opening!.offers.some(o=>o.town===u.id&&o.cost===cargo&&!o.project)
    const reserved=gate?.town===u.id && gate.lit===undefined && tribute.some(g=>g===cargo)
    return !u.danger&&!reserved&&w.crown.embargo!==u.id&&!closedToYou(f,u.id)&&exportable(w.stores[u.id],cargo,
      j.diaspora?.houses.find(q=>q.town===u.id),protectedWorks)
  }):undefined
  const producers=connected.filter(u=>w.stores[u.id].specialty===cargo)
  const producer=producers.find(u=>!closedToYou(f,u.id))??producers[0]
  const trader=cart===merchant?merchant:undefined
  const canEscort=trader&&!merchantEmbargo(f,trader)&&!w.princes.merchants.some(m=>m.contract!==undefined)
  const mark=trader?.name??(wagon?say('Supply wagon','补给马车'):townName(source??(local?t:producer??t)))
  const story=cart?mark+say(' carrying ',' 运送')+goodName(cargo)+say(' to ',' 前往')+townName(t)+
    (canEscort?say('. F at the cart offers a paid escort.','。在商车旁按 F 可接护送任务。'):say('. Protect it until delivery.','。保护马车直至抵达。')):
    source?say('Request one load from ','请求一车货物 · ')+mark+say('. Arrives by wagon.','，由马车送达。'):
    local?say('Produced here while the town is safe.','城镇安全时由本地生产。'):
    producer?embargoAdvice(f,producer.id)??mark+say(' produces this. No spare load yet.','出产此物，暂时没有多余库存。'):
      say('No known supplier on this road. Explore the trade routes.','沿路没有已知供应地。探索商路。')
  const path:Tale={kind:'supply',target,title,mark,story,radius:105,place:cart??source??(local?t:producer??t),
    action:canEscort?'barter:escort:'+trader.id:undefined,
    hint:cart?.storm?stormDelay():cart?(trader?say('Meet ','找到')+trader.name:say('Guard the wagon','保护马车')):
      source?say('B → Supplies & trade · Request a load','B → 物资与贸易 · 请求一车'):story}
  return {path,source,cart,available:!!(cart||source||producer||local)}
}

export function supplyTrail(f:Frame,target?:string){
  if(!target?.startsWith('supply/'))return
  if(target.startsWith('supply/gather/'))return gatheringTrail(f,target)
  if(target.startsWith('supply/shop/'))return shopTrail(f,target)
  if(target.startsWith('supply/return/')){
    const [,,id,key]=target.split('/'),ware=wares.find(g=>g===key)
    const b=f.basin!,t=b.frontier!.towns[+id],j=b.journey!,o=j.opening
    if(!ware||!t||!o?.estate?.pack[ware]||t.owner!==0||otherTown(t,j)||t.danger||t.orcs||heldByDead(f,t)||
      !o.offers.some(p=>p.town===t.id)||stock(j.wealth!.stores[t.id],ware)>=STORE_LIMIT)return
    const mark=townName(t),hint=say('F · Deposit supplies','F · 存入仓库')
    return {kind:'supply' as const,target,title:goodName(ware)+' → '+mark,place:t,mark,radius:125,action:'supplies',hint,story:hint}
  }
  if(target.startsWith('supply/merchant/'))return merchantTrail(f,target)
  if(target==='supply/mountain'){
    const road=f.basin!.journey!.pass?.road
    if(!road?.convoy)return
    const place=homeCart(road)??road.path[0],mark=say('Sunsteel wagon','日钢商车')
    const hint=road.storm?stormDelay():road.phase==='toGate'?say('Meet the wagon at the pass.','到山口接车。'):escortHint(road.convoy)
    return {kind:'supply' as const,target,title:mark,place,mark,radius:road.convoy.wait?PASS_MEETING_RADIUS:120,hint,story:hint}
  }
  const [,id,key]=target.split('/'), town=Number(id)
  const cargo=goods.find(g=>g===key),j=f.basin!.journey!
  const cart=f.basin!.frontier!.wagons.find(w=>w.convoy&&w.to===town&&w.cargo===cargo&&w.load)
  if(cart&&cargo){
    const mark=goodName(cargo)+' ×1'
    const hint=cart.storm?stormDelay():escortHint(cart.convoy!)
    return {kind:'supply' as const,target,title:mark+' → '+townName(f.basin!.frontier!.towns[town]),place:cart,mark,radius:120,hint,story:hint}
  }
  const q=j.diaspora?.houses.find(q=>q.town===town)
  if(!cargo||!j.wealth||!j.opening||f.basin!.frontier!.towns[town]?.owner!==0||
      stock(j.wealth.stores[town],cargo)||(!j.opening.offers.some(o=>o.town===town&&o.cost===cargo&&!o.project)&&
      (!q||needs[q.unit]!==cargo)))return
  const route=supplyRoute(f,town,cargo)
  return route.available?route.path:undefined
}

// Search when choosing a source. Pinned routes resolve one stable
// object ID per frame, even after other trees fall or a delivery arrives.
export function gatherRoute(f:Frame,good:Ware){
  const j=f.basin!.journey!,h=f.heroes[0]
  let closest=Infinity,target:string|undefined
  j.wealth!.riches.fields.forEach((p,i)=>{
    if(p.good!==good||p.sealed!==undefined||(p.pickedUntil??0)>f.tick||!visibility(f,0,p))return
    const d=dist2(p,h)
    if(d<closest){closest=d;target='supply/gather/field/'+i}
  })
  if(good==='timber'||good==='steel'){
    const kind=good==='steel'?'rock':'tree'
    for(const p of landmarks()){
      if(p.kind!==kind||kind==='rock'&&(j.opening?.estate?.rocks[p.id]??0)>f.tick)continue
      const d=dist2(p,h)
      if(d<closest&&visibility(f,0,p)&&!(kind==='tree'&&j.road?.felled.some(t=>t.id===p.id))){
        closest=d;target='supply/gather/'+kind+'/'+p.id
      }
    }
  }
  return target
}
function gatheringTrail(f:Frame,target:string,expected?:Ware):Tale|undefined{
  const [,,type,id]=target.split('/'),j=f.basin!.journey!
  if(type==='field'){
    const field=j.wealth?.riches.fields[+id]
    if(!field||expected&&field.good!==expected||field.sealed!==undefined||(field.pickedUntil??0)>f.tick||!visibility(f,0,field))return
    const title=goodName(field.good),hint=say('F · Gather','F · 采集')
    return {kind:'supply',target,title,mark:title,hint,story:hint,place:field,radius:FIELD_REACH,action:'gather/'+id}
  }
  const p=original(+id)
  if(!p||type!==p.kind||!visibility(f,0,p)||type==='rock'&&(j.opening?.estate?.rocks[p.id]??0)>f.tick||
    type==='tree'&&j.road?.felled.some(t=>t.id===p.id))return
  const good=type==='tree'?'timber':'steel'
  if(expected&&expected!==good)return
  const title=goodName(good)
  const hint=type==='tree'?say('F · Chop heartwood','F · 伐木'):say('F · Mine Sunsteel','F · 采矿')
  return {kind:'supply',target,title,mark:title,hint,story:hint,place:p,radius:p.r+TOOL_REACH,action:'extract/'+p.id}
}
// A meeting is for one advertised journey. Never redirect a pin to
// a merchant's next buyer or keep a trail after another escort signs.
export function merchantTrail(f:Frame,target:string):Tale|undefined{
  const b=f.basin!,merchants=b.journey?.wealth?.princes.merchants
  const [,,id,to,cargo]=target.split('/')
  const m=merchants?.find(w=>w.id===+id)
  if(!m||!m.good||m.wait||m.returning||m.challenged||m.to!==+to||m.good!==cargo||merchants?.some(w=>w.contract!==undefined)||
    visibility(f,0,m)!==2||merchantEmbargo(f,m))return
  const dest=b.frontier!.towns[m.to]
  const title=m.name+' · '+goodName(m.good)+(dest&&visibility(f,0,dest)?' → '+townName(dest):'')
  const hint=m.storm?stormDelay():say('F beside the merchant · Review escort pay','到商车旁按 F 查看护送报酬')
  return {kind:'supply',target,title,mark:m.name,hint,story:hint,place:m,radius:156,action:'barter:escort:'+id}
}
function sells(f:Frame,id:number,g:Ware){
  const b=f.basin!,j=b.journey!,w=j.wealth!,gate=w.crown.gate,t=b.frontier!.towns[id]
  if(!t||otherTown(t,j)||t.orcs||t.owner===1||t.danger||heldByDead(f,t)||w.crown.embargo===id||closedToYou(f,id)||
    t.owner!==0&&visibility(f,0,t)!==2||gate?.town===id&&gate.lit===undefined&&tribute.some(k=>k===g))return false
  return exportable(w.stores[id],g,j.diaspora?.houses.find(q=>q.town===id),
    j.opening!.offers.some(o=>o.town===id&&o.cost===g&&!o.project))
}
export function seller(f:Frame,g:Ware,except:number){
  const h=f.heroes[0]
  return f.basin!.frontier!.towns.filter(t=>t.id!==except&&sells(f,t.id,g))
    .sort((a,b)=>dist2(a,h)-dist2(b,h))[0]
}
function shopTrail(f:Frame,target:string):Tale|undefined{
  const [,,id,key]=target.split('/'),cargo=wares.find(g=>g===key)
  if(!cargo||!sells(f,+id,cargo))return
  const t=f.basin!.frontier!.towns[+id],mark=townName(t)
  const hint=say('F · Supplies at the square','在广场按 F 查看物资')
  return {kind:'supply',target,title:goodName(cargo)+' · '+mark,mark,hint,story:hint,place:t,radius:125,action:'supplies'}
}

// A resident needs an item in the player's pack. Shipments and producers
// without spare stock cannot fill that request. Keep the chosen source until
// it becomes unavailable, even when the walk takes us past another one.
export function requestSupply(f:Frame,g:Ware,source?:string,except?:number):{path?:Tale;label:string;unknown?:true}{
  const b=f.basin!,j=b.journey!,w=j.wealth!,name=goodName(g)
  const price=(id:number)=>priceAt(g,w.stores[id].specialty)
  const canVisit=(id:number)=>id!==except&&(b.frontier!.towns[id]?.owner===-1||j.opening!.offers.some(o=>o.town===id))
  const shop=(id:number)=>{
    const path=shopTrail(f,'supply/shop/'+id+'/'+g)
    if(!path||!canVisit(id)||price(id)>w.crown.coins)return
    const cost=coins(price(id))
    path.hint=say('F · Buy ','F · 购买')+name+' · '+cost
    return {path,label:say('Go to ','前往')+path.mark+' · '+cost}
  }
  if(source?.startsWith('supply/shop/')){
    const current=shop(+source.split('/')[2])
    if(current)return current
  }
  let path=source?.startsWith('supply/gather/')?gatheringTrail(f,source,g):undefined
  if(!path){
    const target=gatherRoute(f,g)
    path=target?gatheringTrail(f,target):undefined
  }
  if(path){
    const label=path.target!.includes('/tree/')?say('Chop heartwood','去伐木'):
      path.target!.includes('/rock/')?say('Mine Sunsteel','去采矿'):say('Gather ','去采集')+name
    return {path,label}
  }
  const sellers=b.frontier!.towns.filter(t=>canVisit(t.id)&&sells(f,t.id,g))
    .sort((a,c)=>dist2(a,f.heroes[0])-dist2(c,f.heroes[0]))
  const affordable=sellers.find(t=>price(t.id)<=w.crown.coins)
  if(affordable){
    const visit=shop(affordable.id)
    if(visit)return visit
  }
  const waits=w.riches.fields.filter(p=>p.good===g&&p.sealed===undefined&&visibility(f,0,p)&&(p.pickedUntil??0)>f.tick)
  if(waits.length){
    const seconds=Math.ceil((Math.min(...waits.map(p=>p.pickedUntil!))-f.tick)/60)
    return {label:say('Gather again in '+seconds+'s',seconds+' 秒后可再采集')}
  }
  if(sellers.length){
    const short=coins(Math.min(...sellers.map(t=>price(t.id)))-w.crown.coins)
    return {label:say('Need '+short+' more to buy','购买还缺 '+short)}
  }
  return {unknown:true,label:say('No known source · Explore further','暂无已知来源 · 探索周边')}
}
