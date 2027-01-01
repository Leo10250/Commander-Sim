import type { Frame } from '../game/model'
import { merchantOffers } from '../game/merchantTrade'
import { independentSupplier } from '../game/princes'
import { townName } from './frontierText'
import { say } from '../i18n'
import { goodName } from './wealthNames'
import { coins } from './highwayStatus'
import { foreignCaravan, raidTarget } from './caravanStatus'
import type { FieldAction } from './fieldActions'

export function merchantChoices(f:Frame,actions:FieldAction[]){
  const j=f.basin?.journey,w=j?.wealth
  if(!j?.opening||!w)return
  for(const m of w.princes.merchants){
    const offers=merchantOffers(f,m)
    if(!offers.length)continue
    const city=independentSupplier(m,f.basin!.frontier!.towns)
    const origin=(city?townName(city):foreignCaravan(f,m)?say('Foreign caravan','外国商车'):say('Guild caravan','商会马车'))+' · '+m.name
    const warning=raidTarget(f,m)?say('Trading protects this wagon for this trip.','成交后，本趟不可劫掠。'):''
    for(const {order,blocked} of offers){
      const {good,price}=order,sale=order.action==='caravanSell',name=goodName(good)
      const value=coins(price),held=j.opening.estate?.pack[good]??0
      if(blocked){
        const shortage=say('Need ','还缺 ')+coins(price-w.crown.coins)
        actions.push({id:'caravanQuote/'+order.merchant+'/'+order.voyage+'/'+good,spot:m,
          label:say('Buy ','买')+name+' ×1 · '+value,detail:origin+' · '+shortage,
          context:say('Earn coins by escorting a caravan.','护送商车可以赚取金币。'),
          unavailable:true,confirm:shortage})
        continue
      }
      const label=(sale?say('Sell ','卖'):say('Buy ','买'))+name+' ×1 · '+(sale?say('Earn ','得 '):'')+value
      const resources=say('Pack ','行囊 ')+name+' ×'+held+' · '+say('Coins ','金币 ')+w.crown.coins
      actions.push({spot:m,id:order.action+'/'+order.merchant+'/'+order.voyage+'/'+good,label,
        detail:origin,context:resources+(warning?'\n'+warning:''),
        confirm:sale?say('Sell for ','卖出 · 得 ')+value:say('Buy for ','买入 · ')+value,
        message:{type:'estate',round:f.round,order}})
    }
  }
}

// Only advertise actions actually available on this particular wagon.
// A nearby crate or quest retains priority over passing traffic.
export function caravanPrompt(local:FieldAction[]){
  const first=local[0]
  if(!first?.spot||!isCaravan(first.id))return
  const items=local.filter(a=>a.spot===first.spot)
  const offers=items.filter(a=>a.id.startsWith('caravan'))
  const raid=items.find(a=>a.id.startsWith('raid/'))
  if(!raid&&!offers.length)return
  const escort=items.some(a=>a.id.startsWith('barter:escort:'))
  const verbs=[offers.length?say('Trade','买卖'):'',escort?say('Escort','护送'):'',raid?say('Raid','劫掠'):''].filter(Boolean)
  return {label:verbs.join(' / '),detail:offers[0]?.label??raid?.label}
}
function isCaravan(id:string){
  return id.startsWith('caravan')||id.startsWith('raid/')||id.startsWith('barter:escort:')
}
