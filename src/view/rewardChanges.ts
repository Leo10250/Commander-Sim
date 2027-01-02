import type { Frame, Side } from '../game/model'
import type { RoadRecord } from '../game/roadRecord'
import type { MountainPass } from '../game/mountainPass'
import type { TeamView } from '../game/content'
import type { Good } from '../game/wealth'
import { siteOutput } from '../game/siteYield'
import { adults, specialists } from '../game/peopleRules'
import { royalGifts } from '../game/royalGifts'
import { healthCap, staminaCap } from '../game/vitals'
import { say, t } from '../i18n'
import { sourceName } from './combatCard'
import { townName, traditionName } from './frontierText'
import { goodName } from './wealthNames'
import { itemName } from './treasureText'
import { relicName } from './godNames'
import { upgradeName } from './estateText'

export type RewardChange = { source:string; label:string; amount:number; ambient?:true }
type Add = (source:string,label:string,amount:number)=>void

const place=(f:Frame,id:number)=>{
  const town=f.basin?.frontier?.towns[id]
  return town?townName(town):say('Camp','营地')
}

// Use receipts for one-time outcomes that aren't inventory balances. Never
// count a quoted price, the size of a travelling column, or the total in a pack as a gain.
export function roadReward(e:RoadRecord,f:Frame,add:Add) {
  const town='town' in e && e.town!==undefined?place(f,e.town):''
  switch(e.kind){
    case 'farm':
      if(e.task==='meal')add(town,say('HP','生命'),e.amount)
      if(e.task==='ready'&&!e.amount)add(town,say('Farm','农庄'),1)
      break
    case 'upgrade':
      if(e.ready)add(town,upgradeName(e.target),1)
      break
    case 'works':
      if(e.state==='ready')add(town,({tower:say('Watchtower','箭塔'),barracks:say('Barracks','兵营'),infirmary:say('Infirmary','医馆')})[e.project],1)
      break
    case 'pass':
      if(e.result==='forge'){
        add(town,say('Ancient forge','远古锻炉'),1)
        add(town,say('Refitted','换装重甲'),e.count)
      }else if(e.result==='post')add(town,say('Trading post','商站'),1)
      else if(e.result==='won')add(say('Frosthaven','霜港村'),say('Forgeheart','熔炉之心'),1)
      break
    case 'victory':
      if(e.town===undefined&&e.freed)add(say('Victory','战胜敌国'),say('Independent towns','独立城镇'),e.freed)
      break
    case 'convoy':
      if(e.state==='lost')add(say('Wagon lost','货车被劫'),goodName(e.cargo),-e.amount)
      break
    case 'family':
      if(e.state==='born'||e.state==='married')add(say('Family','家庭'),e.name,1)
      break
    case 'rescueTalent':
      if(e.state==='freed')add(say('Rescued','营救'),specialists[e.specialist].name,1)
      if(e.state==='settled')add(town,say('Residents','居民'),1)
      break
    case 'deed':add(say('Tradition','传统'),traditionName(e.oath),1);break
    case 'founded':add(say('Kingdom founded','建国'),traditionName(e.oath),1);break
    case 'townGrowth':add(town,say('Town level','城镇等级'),1);break
    case 'shipment':
      if(e.state==='lost')add(say('Wagon lost','货车被劫'),goodName(e.cargo),-1)
      break
    case 'duel':
      if(e.relic!=='blades'&&e.healed)add(say('Duel','决斗'),say('HP','生命'),e.healed)
      break
    case 'recovery':
      add(say('Recovery','救治'),say('HP','生命'),e.healed)
      add(say('Recovery','救治'),say('Shields','护盾'),e.shields)
      break
    case 'reinforce':
      if(e.healed)add(town,say('HP','生命'),e.healed)
      break
  }
}

type Income = {source:string; count:Partial<Record<Good|'coins'|'points',number>>}
function royalIncome(before:Frame,f:Frame):Income|undefined {
  const grant=f.basin?.journey?.people?.family?.spouse?.grant
  if(!grant)return
  const old=before.basin?.journey?.people?.family?.spouse?.grant
  const n=grant.deliveries-(old?.deliveries??0)
  if(n<=0)return
  const source=old?.deliveries?say('Royal gift','王室赠礼'):say('Wedding gift','新婚贺礼')
  const gift=royalGifts[grant.kind]
  if('goods' in gift)return {source,count:Object.fromEntries(gift.goods.map(([key,value])=>[key,n*value]))}
  return {source,count:'coins' in gift?{coins:n*gift.coins}:{points:n*gift.points}}
}
// Attribute a spouse's work only when the actual service counter advanced.
// A full warehouse or a missed payday must never issue a receipt.
function spouseIncome(before:Frame,f:Frame,add:Add):Income & {town?:number}|undefined {
  const spouse=f.basin?.journey?.people?.family?.spouse
  const prior=before.basin?.journey?.people?.family?.spouse
  if(!spouse||!prior||spouse.person.id!==prior.person.id||spouse.person.troop)return
  const n=spouse.service-prior.service
  if(n<=0)return
  const {name:source,craft}=spouse.person
  if(craft==='refuge'){
    add(source,say('HP restored','恢复生命'),n)
    return
  }
  if(craft==='market')return {source,count:{coins:n}}
  if(craft==='watch')return {source,count:{points:n}}
  return {source,town:spouse.serviceTown,count:craft==='forge'?{steel:n}:{fruit:n}}
}
function stockChanges(a:Partial<Record<Good,number>>,b:Partial<Record<Good,number>>,source:string,add:Add,income?:Income,spouse?:Income) {
  const change=(good:Good,amount:number)=>{
    const personal=spouse?.count[good]===amount?spouse:income
    add(personal?.count[good]===amount?personal.source+' → '+source:source,goodName(good),amount)
  }
  for(const key in a){
    const good=key as Good
    if(a[good]!==b[good])change(good,(b[good]??0)-(a[good]??0))
  }
  for(const key in b){
    const good=key as Good
    if(!(good in a))change(good,b[good]!)
  }
}

// Company slots arrive sorted by roster index. The common case is identical.
function removedSlots(before:number[],after:number[]) {
  let cursor=0,lost=0
  for(const slot of before){
    while(cursor<after.length&&after[cursor]<slot)cursor++
    if(after[cursor]!==slot)lost++
  }
  return lost
}

function spoils(t:TeamView) {
  // The first co-op prize is mirrored in asset for the combat controls.
  return t.spoils?.length?t.spoils:t.asset?[t.asset]:[]
}

function passTroops(p:MountainPass) {
  const troops=p.expedition!.troops
  return p.depth?.away?troops.concat(p.depth.room.troops):troops
}

// The magpie's points are banked on the active map until the army gets
// home. Include that balance now, so its transfer back is not another gain.
function banked(pass?:MountainPass) {
  const leader=pass?.depth?.away?pass.depth.room.hero:pass?.expedition?.hero
  return leader?.gear?.coins??0
}

function passChanges(a:MountainPass,b:MountainPass,add:Add) {
  const source=say('Mountain pass','山隘')
  const left=passTroops(a),right=passTroops(b)
  // A party sent below the mine is still alive. Count the two maps together.
  const live=(rows:typeof left)=>rows.reduce((n,u)=>n+Number(u.hp>0),0)
  add(source,say('Expedition','远征军'),live(right)-live(left))
  const support=b.expedition!.support
  if(support?.phase==='arrived'&&support.medicine){
    const medicine=say('Medicine','药品')
    if(a.expedition!.support?.phase!=='arrived')add(source,medicine,1)
    if(support.usedAt!==undefined&&a.expedition!.support?.usedAt===undefined){
      add(source,medicine,-1)
      add(source,say('Party HP','全队生命'),support.treated??0)
    }
  }
  const old=a.expedition!.siege, next=b.expedition!.siege
  if(old&&next){
    add(source,say('Forgeheart','熔炉之心'),next.heart-old.heart)
    if(next.built&&!old.built)add(source,next.built==='ram'?say('Ram','攻城锤'):say('Mortar','迫击炮'),1)
    if(old.engine?.hp&&!next.engine?.hp)add(source,old.engine.kind==='ram'?say('Ram','攻城锤'):say('Mortar','迫击炮'),-1)
    if(!old.ember&&next.ember)add(source,say('Ancient ember','远古余烬'),1)
  }
}

export function discontinuity(before:Frame,f:Frame) {
  return before.round!==f.round || f.tick<before.tick || f.tick-before.tick>=90 ||
    before.visiting!==f.visiting || before.basin?.worldSeed!==f.basin?.worldSeed ||
    before.basin?.borderlands!==f.basin?.borderlands ||
    before.basin?.journey?.realms?.captain!==f.basin?.journey?.realms?.captain
}

// Frames already contain this seat's own journal, pack and crown. In a split
// kingdom the other captain's towns still exist in the shared stores array.
export function rewardChanges(before:Frame,f:Frame,me:Side):RewardChange[] {
  const changes:RewardChange[]=[]
  if(discontinuity(before,f))return changes
  const add:Add=(source,label,amount)=>{
    if(amount&&Number.isFinite(amount))changes.push({source,label,amount})
  }
  const background:Add=(source,label,amount)=>{
    if(amount&&Number.isFinite(amount))changes.push({source,label,amount,ambient:true})
  }
  const old=before.basin?.teams[me],team=f.basin?.teams[me]
  const a=me?undefined:before.basin?.journey,b=me?undefined:f.basin?.journey
  const first=a?.reports?.at(-1)?.id??0
  const events=b?.reports?.filter(e=>e.id>first&&e.at>=before.tick)??[]
  const payment=events.find(e=>e.kind==='request'&&e.state==='paid'||e.kind==='rescueTalent'&&e.state==='settled')
  const patron=payment?.kind==='request'?payment.name:payment?.kind==='rescueTalent'?specialists[payment.specialist].name:undefined
  const field=say('Battle','战场')
  const escort=events.some(e=>e.kind==='escort')?say('Escort','护送'):undefined
  const training=events.find(e=>e.kind==='levy'||e.kind==='volunteer'||e.kind==='hire'||e.kind==='muster')
  const army=say('Troops','兵力')
  const delta=(b?.company?.length??f.count[me])-(a?.company?.length??before.count[me])
  // Homecoming settles regulars who were already counted on the expedition.
  const returning=a?.pass?.expedition&&!b?.pass?.expedition
  const settled=returning?passTroops(a.pass!).filter(u=>!u.local&&!u.name&&!u.hp).length:0
  // Split realms already project the correct private muster. In a shared
  // realm, compare personal slots instead of the joint casualty counter.
  const losses=b?.company&&a?.company&&!b.realms?
    removedSlots(a.company,b.company):
    team?.muster&&old?.muster?Math.max(0,team.muster.losses-old.muster.losses-settled):0
  const joined=delta+losses+settled
  const invitation=events.find(e=>e.kind==='guards'||e.kind==='ally')
  const retinue=events.find(e=>e.kind==='family'&&e.state==='retinue')
  const recruits=invitation?.kind==='guards'?invitation.names.join(' · '):invitation?.name??
    (retinue?.kind==='family'?retinue.name:undefined)
  add(field,army,-losses)
  add(joined>0?(recruits??(training?place(f,training.town):say('Recruits','招募'))):field,army,joined)
  if(!old||!team)return changes
  // A refit changes roles, not headcount. Output receipts only identify
  // the source of an actual balance change. Never count the load twice.
  const income:Record<number,Income>={}
  if(team.siteYields)for(const key in team.siteYields){
    const i=+key, row=team.siteYields[i], prev=old.siteYields?.[i]
    const refit=row?.refit
    if(refit && !prev?.refit && refit.at>=before.tick){
      const label=refit.count?say('Auto-trained shield guards','自动转训盾兵'):
        refit.already?say('Free troops already carry shields','空闲基础兵已是盾兵'):
        say('No free troops to retrain as guards','无空闲基础兵可转训为盾兵')
      changes.push({source:t('smithy'),label,amount:refit.count})
    }
    const last=row?.work?.last
    if(!last||last.at<before.tick||last.at===prev?.work?.last?.at)continue
    const name=f.basin!.sites[i].name,output=siteOutput(name)
    if(!output)continue
    const origin=name==='wagon'?say('Wagon camp','马车营地'):t(name)
    const delivery:Income=income[last.town??-1]??={source:origin,count:{}}
    // Deliveries headed to one store can share a single ticker row.
    if(delivery.source!==origin)delivery.source=say('Field sites','野外据点')
    delivery.count[output.good]=(delivery.count[output.good]??0)+1
  }
  const mine=f.armies[me],former=before.armies[me]
  let veteran=0,elite=0
  for(let i=0;i<mine.length;i++){
    const u=mine[i]
    if(!u.hp||!u.veteran||!former[i]?.hp||u.veteran<=(former[i].veteran??0))continue
    if(b?.company&&!b.company.includes(i))continue
    if(u.veteran===2)elite++
    else veteran++
  }
  add(say('Promoted','晋升'),t('veteran'),veteran)
  add(say('Promoted','晋升'),t('elite'),elite)
  const promotion=events.find(e=>e.kind==='promotion'||e.kind==='milestone')
  const reason=patron??(promotion?sourceName(promotion.source):escort??(team.adventurer?say('Journey','旅途'):field))
  const gain=team.gain&&team.gainAt!==old.gainAt?t(team.gain).split(' · ')[0]:undefined
  const gift=b?.supplies?.at!==a?.supplies?.at?b?.supplies:undefined
  const cache=say('Chest','宝箱')
  const carried=banked(b?.pass)-banked(a?.pass)
  const royal=royalIncome(before,f),spouse=me?undefined:spouseIncome(before,f,add)
  const familyIncome=royal??spouse
  const civil=team.points-old.points+carried
  const giftPoints=familyIncome?.count.points===civil?familyIncome.source:undefined
  const source=giftPoints??(gift?cache:carried>0?say('Mountain pass','山隘'):patron??escort??gain??say('Realm','领地'))
  const points=giftPoints||gift||carried||patron||escort||gain||events.some(e=>e.kind==='defenseReward')?add:background
  points(source,say('Civilization points','文明点'),civil)
  if(gift){
    add(cache,say('HP','生命'),gift.hp)
    add(cache,say('Horn','号角'),gift.horn)
  }else if(team.horn===100&&old.horn<100&&events.some(e=>e.kind==='horn'||e.kind==='duel'||e.kind==='founded')){
    add(field,say('Horn','号角'),100-old.horn)
  }
  add(reason,team.adventurer?say('Deeds','功绩'):say('Renown','声望'),team.renown-old.renown)
  add(reason,say('Rank','等级'),team.mastery-old.mastery)
  if(team.adventurer&&team.mastery!==old.mastery){
    add(reason,say('Max HP','生命上限'),healthCap(team.mastery)-healthCap(old.mastery))
    add(reason,say('Max stamina','体力上限'),staminaCap(team.mastery)-staminaCap(old.mastery))
  }
  add(say('Realm','领地'),say('Era','时代'),team.era-old.era)
  add(field,say('Reserves','预备兵'),f.reserves[me]-before.reserves[me])
  add(field,say('Crown of Blades','万剑王冠'),Number(!!team.crown)-Number(!!old.crown))
  const left=spoils(old),right=spoils(team)
  if(left.length||right.length){
    for(const id of new Set([...left,...right]))
      add(say('Spoils','战利品'),t(id),right.filter(q=>q===id).length-left.filter(q=>q===id).length)
  }
  if(!a||!b)return changes
  for(const e of events)roadReward(e,f,add)
  const family=b.people?.family,prior=a.people?.family
  if(family&&family.serial!==prior?.serial){
    for(const key in family.bonds){
      const id=Number(key),favor=family.bonds[id].favor-(prior?.bonds[id]?.favor??0)
      const town=f.basin?.frontier?.towns[Math.floor(id/100)]
      if(!favor||!town)continue
      const name=adults(town,b.people!.specialists).find(p=>p.id===id)?.name
      if(name)add(name,say('Affection','好感'),favor)
    }
  }
  if(payment?.kind==='request'){
    const id=payment.town
    const prev=before.basin?.frontier?.towns[id],next=f.basin?.frontier?.towns[id]
    if(prev&&next)add(place(f,id),say('Prosperity','繁荣'),next.prosperity-prev.prosperity)
  }
  const market=events.find(e=>e.kind==='market')
  const trade=events.find(e=>e.kind==='caravanTrade')
  const crew=events.find(e=>e.kind==='supplyCrew'&&e.phase==='loaded'&&e.paid)
  const trader=trade?say('Caravan','商会马车'):crew?say('Supply crew','取货队'):undefined
  const road=events.find(e=>e.kind==='robbery'&&e.state==='loot'||e.kind==='reprisal'&&e.state==='paid')
  const highway=road?.kind==='robbery'?say('Caravan loot','商队战利品'):road?say('Compensation','赔偿'):undefined
  const sale=events.find(e=>e.kind==='farm'&&e.task==='sell')
  const pack=trade?trader!:market?(market.good?say('Market','购买'):say('Pack','行囊')):
    events.some(e=>e.kind==='forage')?say('Gathered','采集'):highway??patron??say('Pack','行囊')
  const start=a.opening?.estate,end=b.opening?.estate
  if(end){
    stockChanges(start?.pack??{},end.pack,pack,add,royal)
    for(const farm of end.farms){
      const prev=start?.farms.find(p=>p.town===farm.town)
      if(!prev||!b.pledged.includes(farm.town))continue
      const name=place(f,farm.town)
      add(name,say('Greens','蔬菜'),farm.greens-prev.greens)
      add(name,say('Eggs','鸡蛋'),farm.eggs-prev.eggs)
      add(name,say('Hens','母鸡'),Number(!!farm.hen)-Number(!!prev.hen))
    }
  }
  if(a.wealth&&b.wealth){
    const balance=b.wealth.crown.coins-a.wealth.crown.coins, camp=income[-1]
    const giftCoins=familyIncome?.count.coins===balance?familyIncome.source:undefined
    const coins=giftCoins||trader||market||sale||patron||highway?add:background
    const treasury=giftCoins??(camp?.count.coins===balance?camp.source:say('Treasury','国库'))
    coins(trader??(market?pack:sale?say('Farm','农庄'):highway??patron??treasury),say('Coins','金币'),balance)
    for(const id of b.pledged){
      if(!a.pledged.includes(id))continue
      const prev=a.wealth.stores[id],next=b.wealth.stores[id]
      const delivery=spouse?.town===id?spouse:undefined
      if(prev&&next)stockChanges(prev.stock,next.stock,place(f,id)+say(' stores','仓库'),
        delivery||events.some(e=>'town' in e&&e.town===id)?add:background,income[id],delivery)
    }
  }
  for(const id of a.pledged)if(!b.pledged.includes(id))add(say('Territory','领地'),place(before,id),-1)
  // The victory banner already names the captured keep and freed towns.
  const victory=a.peaceAt===undefined&&b.peaceAt!==undefined
  for(const id of b.pledged)if(!a.pledged.includes(id)){
    if(victory&&f.basin?.frontier?.towns[id]?.royalCamp)continue
    add(say('Territory','领地'),place(f,id),1)
  }
  const equipment=say('Gear','装备')
  for(const id of b.hoard.found)if(!a.hoard.found.includes(id))add(gift?cache:escort??equipment,itemName(id),1)
  for(const id of a.hoard.found)if(!b.hoard.found.includes(id))add(equipment,itemName(id),-1)
  // Relics remain in the collection when entrusted, dropped or stolen.
  // Their current bearer determines whether the player can actually use one.
  for(const key of ['bow','sword','plate'] as const){
    const prev=a.relic?.[key],next=b.relic?.[key]
    if(!prev||!next||prev.holder===next.holder||!a.hoard.found.includes(next.id)||!b.hoard.found.includes(next.id))continue
    if(prev.holder==='you')add(next.holder==='captain'?say('Entrusted','交给部下'):equipment,itemName(next.id),-1)
    if(next.holder==='you')add(say('Recovered','取回'),itemName(next.id),1)
  }
  if(a.walking&&b.walking){
    const owns=(v:typeof a.walking)=>Number(v.ally&&!v.partnerOwned&&v.hp>0)
    add(field,say('Walking Citadel','行走巨城'),owns(b.walking)-owns(a.walking))
  }
  for(const s of b.forgotten?.shrines??[]){
    if(s.earned!==undefined&&!s.partnerOwned&&a.forgotten?.shrines.find(q=>q.kind===s.kind)?.earned===undefined)
      add(say('Relic','神器'),relicName(s.kind),1)
  }
  add(say('Eternal Crown','永恒王冠'),say('Level','等级'),(b.afterlife?.crown.stage??0)-(a.afterlife?.crown.stage??0))
  const drum=(frame:Frame)=>Number(!!frame.basin?.frontier?.horde?.stolen&&!frame.basin?.journey?.partnerDrum)
  add(field,say('War drum','战鼓'),drum(f)-drum(before))
  if(!b.dragon.partnerOwned&&a.dragon.stage!==b.dragon.stage){
    if(b.dragon.stage==='carried'||b.dragon.stage==='lost')add(field,t('egg'),b.dragon.stage==='lost'?-1:1)
    if(b.dragon.stage==='hatched')add(say('Hatched','孵化'),say('Hatchling','幼龙'),1)
    if(b.dragon.stage==='grown')add(say('Growth','成长'),say('Dragon','巨龙'),1)
  }
  if(a.pass?.expedition&&b.pass?.expedition)passChanges(a.pass,b.pass,add)
  return changes
}
