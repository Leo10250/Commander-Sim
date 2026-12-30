import { tribute } from '../game/charters'
import { dist2, type Frame } from '../game/model'
import { visibility } from '../game/vision'
import { exportable, goods, needs, stock, type Good } from '../game/wealth'
import { say } from '../i18n'
import { townName } from './frontierText'
import { heldByDead } from './lessonTowns'
import type { Tale } from './trails'
import { goodName } from './wealthNames'

export function supplyRoute(f:Frame, town:number, cargo:Good) {
  const b=f.basin!, j=b.journey!, w=j.wealth!, {towns,roads,wagons}=b.frontier!
  const t=towns[town], gate=w.crown.gate
  const target='supply/'+town+'/'+cargo
  const merchant=w.princes.merchants.find(m=>m.to===town && m.good===cargo && !m.wait && (m.known||m.contract!==undefined||visibility(f,0,m)===2))
  const wagon=wagons.find(m=>m.to===town && m.kind==='trade' && m.cargo===cargo && m.load>0 && !m.returning)
  const cart=wagon?.requested?wagon:merchant??wagon
  const title=goodName(cargo)+' → '+townName(t)
  const local=w.stores[town].specialty===cargo
  const connected=towns.filter(u=>u.id!==town && !u.orcs && u.owner!==1 && !heldByDead(f,u) &&
    (u.owner===0||visibility(f,0,u)) && roads.some(r=>r.includes(town)&&r.includes(u.id)))
    .sort((a,c)=>dist2(a,t)-dist2(c,t))
  const source=!cart&&!t.danger&&w.crown.embargo!==town?connected.find(u=>{
    const protectedWorks=j.opening!.offers.some(o=>o.town===u.id&&o.cost===cargo&&!o.project)
    const reserved=gate?.town===u.id && gate.lit===undefined && tribute.some(g=>g===cargo)
    return !u.danger&&!reserved&&w.crown.embargo!==u.id&&exportable(w.stores[u.id],cargo,
      j.diaspora?.houses.find(q=>q.town===u.id),protectedWorks)
  }):undefined
  const producer=connected.find(u=>w.stores[u.id].specialty===cargo)
  const trader=cart===merchant?merchant:undefined
  const mark=trader?.name??(wagon?say('Supply wagon','补给马车'):townName(source??(local?t:producer??t)))
  const story=cart?mark+say(' carrying ',' 运送')+goodName(cargo)+say(' to ',' 前往')+townName(t)+
    (trader?say('. F at the cart offers a paid escort.','。在商车旁按 F 可接护送任务。'):say('. Protect it until delivery.','。保护马车直至抵达。')):
    source?say('Request one load from ','请求一车货物 · ')+mark+say('. Arrives by wagon.','. 由马车送达。'):
    local?say('Produced here while the town is safe.','城镇安全时由本地生产。'):
    producer?mark+say(' produces this. No spare load yet.','出产此物，暂时没有多余库存。'):
      say('No known supplier on this road. Explore the trade routes.','沿路没有已知供应地。探索商路。')
  const path:Tale={kind:'supply',target,title,mark,story,radius:105,place:cart??source??(local?t:producer??t),
    action:trader?'barter:escort:'+trader.id:undefined,
    hint:cart?(trader?say('Meet ','找到')+trader.name:say('Guard the wagon','保护马车')):
      source?say('Tab → Towns · Request a load','Tab → 城镇 · 请求物资'):story}
  return {path,source,cart,available:!!(cart||source||producer||local)}
}

export function supplyTrail(f:Frame,target?:string){
  if(!target?.startsWith('supply/'))return
  const [,id,key]=target.split('/'), town=Number(id)
  const cargo=goods.find(g=>g===key),j=f.basin!.journey!
  const q=j.diaspora?.houses.find(q=>q.town===town)
  if(!cargo||!j.wealth||!j.opening||f.basin!.frontier!.towns[town]?.owner!==0||
      stock(j.wealth.stores[town],cargo)||(!j.opening.offers.some(o=>o.town===town&&o.cost===cargo&&!o.project)&&
      (!q||needs[q.unit]!==cargo)))return
  const route=supplyRoute(f,town,cargo)
  return route.available?route.path:undefined
}
