import { dist2, type Frame } from '../game/model'
import { independentSupplier, raidCoins, raidGift } from '../game/princes'
import { cityRelation } from '../game/cityStates'
import { say } from '../i18n'
import type { FieldAction } from './fieldActions'
import { townName } from './frontierText'
import { itemName } from './treasureText'
import { goodName } from './wealthNames'
import { claimTime, coins, pendingClaim } from './highwayStatus'
import { raidTarget } from './caravanStatus'

export function highwayChoices(f:Frame,actions:FieldAction[]){
  const b=f.basin!, j=b.journey!, v=j.wealth?.princes, towns=b.frontier!.towns
  if(!j.opening||!v)return
  const claim=pendingClaim(f)
  if(claim)actions.push({id:'claim/'+claim.id,town:claim.town,
    label:townName(towns[claim.town])+say(' · Compensation',' · 处理索赔'),
    detail:coins(claim.price)+' · '+claimTime(f,claim)})
  const h=f.heroes[0]
  for(const w of v.merchants){
    if(!w.good||dist2(h,w)>=156**2||!raidTarget(f,w))continue
    const gift=raidGift(w), guards=w.guards.filter(hp=>hp>0).length
    const loot=[goodName(w.good)+' ×1',coins(raidCoins(w)),gift?itemName(gift):''].filter(Boolean).join(' · ')
    const city=independentSupplier(w,towns),terms=cityRelation(city,j.realms?.captain??0)
    const origin=townName(city??towns[w.from])
    const escalation=terms&&(terms.state==='claim'||terms.lastRaid!==undefined&&f.tick-terms.lastRaid<120*60)
    const kingdom=f.partner&&!j.realms?say('your shared kingdom','你们共治的王国'):say('your kingdom','本国')
    const warning=terms?terms.state==='war'?say('Already at war. The embargo remains in force.','已与本国交战，禁商仍然有效。'):
      escalation?say('Another attack means immediate war and an embargo against '+kingdom+'.',
        '再次袭击，城邦将立即与'+kingdom+'开战并停止贸易。'):
      say('Attacking makes '+kingdom+' liable for 8 coins, even if you flee. Pay within 60s. Refusal, delay or another attack within 120s means war and an embargo.',
        '袭击即向'+kingdom+'索赔 8 金币，撤退也要赔。拒赔、60 秒内未赔或 120 秒内再犯，都会开战并禁商。'):
      say('A witness or patrol can bring a claim or war against '+kingdom+'.',
        '报信人逃走或被巡逻队看见，可能向'+kingdom+'索赔或宣战。')
    const quote=city&&terms?{city:city.id,revision:terms.revision}:undefined
    actions.push({id:'raid/'+w.id+'/'+(w.voyage??0)+(quote?'/'+quote.revision:''),spot:w,item:gift,warning:true,
      label:say('Raid ','劫掠 ')+w.name+say(' · '+guards+' guards',' · 护卫 '+guards+' 人'),
      detail:loot,context:origin+' · '+warning+say(' Stay by the wagon to take the cargo.','留在车旁才能拿到货物。'),
      confirm:terms&&terms.state!=='war'&&escalation?say('Attack and declare war','袭击并开战'):say('Attack caravan','袭击商队'),
      message:{type:'highway',round:f.round,order:{action:'raid',merchant:w.id,voyage:w.voyage??0,from:w.from,town:w.to,cargo:w.good,...quote}}})
  }
}

export function claimChoices(f:Frame,id:number){
  const d=pendingClaim(f,id)
  if(!d)return
  const due=d.price,have=f.basin!.journey!.wealth!.crown.coins
  const town=townName(f.basin!.frontier!.towns[d.town])
  const pay:FieldAction=have>=due?{id:'pay/'+id,label:say('Pay ','赔偿 ')+coins(due),
    detail:say('Settle now · You have ','立即和解 · 持有 ')+coins(have),
    confirm:say('Pay ','赔偿 ')+coins(due),message:{type:'highway',round:f.round,order:{action:'pay',id,price:due}}}:
    {id:'wait/'+id,label:say('Decide later','稍后处理'),detail:say('Need ','还缺 ')+coins(due-have),confirm:say('Back','返回')}
  const refuse:FieldAction={id:'refuse/'+id,label:say('Refuse','拒赔'),warning:true,
    detail:say('War · Trade blocked · Soldiers sent','开战 · 停止交易并派出追兵'),
    context:town+say(' will send troops after you. Defeat them or wait for a truce.',' 将派兵追讨。击败追兵或等到停战后才能恢复交易。'),
    confirm:say('Refuse and fight','拒赔并开战'),message:{type:'highway',round:f.round,order:{action:'refuse',id,price:due}}}
  return {title:town+say(' · Compensation',' · 索赔'),text:say('Pay within ','剩余 ')+claimTime(f,d)+
    say(' or face war. A repeat raid can trigger war immediately.','。逾期将开战，再犯可能直接开战。')+
    (f.partner&&!f.basin!.journey!.realms?say(' Either co-ruler can pay. Both face the embargo.','两人均可从国库赔付，开战后共同承担禁商。'):''),options:[pay,refuse]}
}
