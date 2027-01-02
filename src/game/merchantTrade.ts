import type { Basin } from './basin'
import { materials, priceAt, type Estate, type MerchantTradeOrder } from './estateRules'
import { dist2, type Frame, type Side } from './model'
import { tradingWagon, type Merchant } from './princes'
import { tradeEmbargoed } from './highwayRules'
import { isEmbargoed } from './reprisals'
import { visibility } from './vision'
import type { WealthView } from './wealth'

export type MerchantOffer={order:MerchantTradeOrder;blocked?:'coins'}

// Both seats see the same load and purse but bring their own pack, treasury
// and embargoes. Quoting never takes anything off the cart.
function offers(w:Merchant,v:WealthView,a:Estate|undefined,blocked:(town:number)=>boolean,captain:Side,bow?:number):MerchantOffer[]{
  const {good:cargo,voyage,from,to:town}=w,p=v.princes
  if(!cargo||cargo==='quiver'||!voyage||!tradingWagon(p,w,bow)||p.raids?.some(r=>r.captain===captain))return []
  const closed=(id:number)=>!v.stores[id]||v.crown.embargo===id||blocked(id)
  if(closed(from)||closed(town)||closed(w.origin??from))return []
  const base={merchant:w.id,voyage,from,town,cargo,serial:a?.serial??0}
  const parcel=w.spares?.[cargo],pack=a?.pack
  const result:MerchantOffer[]=[]
  if(parcel!==undefined&&!w.traded?.bought&&!closed(parcel)){
    const price=priceAt(cargo,v.stores[parcel].specialty)+1
    const blocked=price>v.crown.coins?'coins':undefined
    result.push({order:{...base,action:'caravanBuy',good:cargo,price},blocked})
  }
  // One provision for the road. Offer the most plentiful basic material
  // and never buy back the same cargo or bid above the lowest town price.
  if(pack&&!w.traded?.sold&&w.purse>=1){
    const good=materials.filter(g=>g!==cargo&&(pack[g]??0)>0).sort((a,b)=>pack[b]!-pack[a]!)[0]
    if(good)result.push({order:{...base,action:'caravanSell',good,price:1}})
  }
  return result
}

export function merchantOffers(f:Frame,w:Merchant):MerchantOffer[]{
  const j=f.basin?.journey,h=f.heroes[0]
  if(!j?.opening||!j.wealth||f.outcome!==null||j.pass?.expedition||j.pass?.panel||
    !h.hp||h.back||h.slot!==-1||j.dragon.mounted||j.walking?.aboard||j.harvest?.flight!==undefined||
    dist2(h,w)>=156**2||visibility(f,0,w)!==2)return []
  const closed=(id:number)=>tradeEmbargoed(f.basin!.frontier!.towns[id],j.wealth!.princes,f.tick,j.realms?.captain)
  return offers(w,j.wealth,j.opening.estate,closed,j.realms?.captain??(f.visiting?1:0),j.relic?.bow.merchant)
}

// estateOrder checks the active estate serial and on-foot state. Re-read
// the exact offer under that captain before changing either inventory.
export function tradeWithMerchant(b:Basin,a:Estate,cmd:MerchantTradeOrder){
  const g=b.game,j=b.journey!,h=g.heroes[0],v=j.wealth,w=v.princes.merchants[cmd.merchant]
  if(!w||w.id!==cmd.merchant||w.voyage!==cmd.voyage||w.from!==cmd.from||w.to!==cmd.town||w.good!==cmd.cargo||
    j.pass?.panel||j.war.held(h)||j.sky.held(h)||dist2(h,w)>=156**2||!b.survey[0].live(w)||b.wild.sheltered(h,w))return false
  const {good,price}=cmd,sold=cmd.action==='caravanSell'
  const live=offers(w,v,a,id=>isEmbargoed(b,id),g.seatId,j.relics.view.bow.merchant)
  if(!live.some(({order,blocked})=>!blocked&&order.action===cmd.action&&order.good===good&&order.price===price))return false
  w.traded??={}
  if(sold){
    if(!--a.pack[good]!)delete a.pack[good]
    w.purse-=price
    v.crown.coins+=price
    w.traded.sold=true
  }else{
    delete w.spares![good]
    v.crown.coins-=price
    w.purse+=price
    a.pack[good]=(a.pack[good]??0)+1
    w.traded.bought=true
  }
  j.report({kind:'caravanTrade',name:w.name,town:w.from,good,price,sold})
  return true
}
