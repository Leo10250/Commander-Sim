import { tradeEmbargoed, type Dispute, type DisputeRecord, type RaidRecord } from '../game/highwayRules'
import type { Frame } from '../game/model'
import type { Merchant } from '../game/princes'
import { say } from '../i18n'
import { townName } from './frontierText'
import { itemName } from './treasureText'
import { goodName } from './wealthNames'
import type { Notice } from './roadReports'
import { independentCity } from '../game/cityStates'

export const roadCaptain=(f:Frame)=>f.basin?.journey?.realms?.captain??(f.visiting?1:0)
const disputes=(f:Frame)=>f.basin?.journey?.wealth?.princes.disputes

export function closedToYou(f:Frame,town:number){
  const t=f.basin?.frontier?.towns[town],j=f.basin?.journey
  return !!(t&&j?.wealth&&tradeEmbargoed(t,j.wealth.princes,f.tick,j.realms?.captain))
}
const embargoedTown=(f:Frame,w:Merchant)=>[w.from,w.to,w.origin??w.from].find(id=>closedToYou(f,id))
export const merchantEmbargo=(f:Frame,w:Merchant)=>embargoedTown(f,w)!==undefined
export function embargoAdvice(f:Frame,id:number|Merchant){
  const town=typeof id==='number'?id:embargoedTown(f,id)
  if(town===undefined||!closedToYou(f,town))return
  const t=f.basin!.frontier!.towns[town]
  return townName(t)+(independentCity(t)?say(' · Negotiate peace in P → W.',' · 按 P → W 与城邦议和。'):
    say(' · Defeat the pursuers or wait for a truce.',' · 击败追兵或等待停战。'))
}
export const pendingClaim=(f:Frame,id?:number)=>disputes(f)?.find(d=>
  d.state==='claim' && d.until>f.tick && (!f.basin?.journey?.realms||d.captain===roadCaptain(f)) && (id===undefined||d.id===id))
export const claimTime=(f:Frame,d:Dispute)=>Math.max(0,Math.ceil((d.until-f.tick)/60))+say('s',' 秒')
export const coins=(n:number)=>say(n+(n===1?' coin':' coins'),n+' 金币')

export function highwayNews(f:Frame,e:RaidRecord|DisputeRecord,town:string):Notice{
  const seconds=e.kind==='reprisal'&&e.until?Math.max(0,Math.ceil((e.until-f.tick)/60)):0
  if(e.kind==='reprisal'){
    const who=town+' · '+e.name
    switch(e.state){
      case 'claim':return {title:who+say(' demands compensation',' 要求赔偿'),tone:'danger',
        detail:coins(e.price)+say(' · F to respond',' · 按 F 答复')}
      case 'poor':return {title:say('Not enough coins','金币不足'),tone:'danger',
        detail:who+say(' demands ',' 索赔 ')+coins(e.price)}
      case 'paid':return {title:who+say(' · Settled',' · 已和解'),detail:'−'+coins(e.price),tone:'gold'}
      case 'war':return {title:who+say(' declared war',' 宣战'),tone:'danger',
        detail:say('Trade blocked · '+(e.count??0)+' soldiers sent','停止交易 · 派出 '+(e.count??0)+' 名追兵'),
        extra:seconds?say('Defeat them or wait '+seconds+'s.','击败追兵或等待 '+seconds+' 秒。'):undefined}
      case 'peace':return {title:town+say(' · Truce',' · 停战'),detail:say('Trade has resumed.','已恢复交易。'),tone:'gold'}
    }
  }
  switch(e.state){
    case 'attack':return {title:say('Caravan ambush · ','劫掠商队 · ')+e.name,tone:'danger',
      detail:(e.guards?say('Defeat the guards and stay by the wagon.','击败护卫，留在车旁。'):say('Stay by the wagon.','留在车旁。'))+
        (e.city===undefined?say(' Watch for witnesses.','留意报信人。'):say(' The city knows.','城邦已获悉袭击。'))}
    case 'escaped':return {title:say('A witness got away','报信人逃走了'),detail:town+say(' will hear of this.',' 将收到消息。'),tone:'danger'}
    case 'reported':return {title:say('The raid was seen','劫掠被目击'),detail:town,tone:'danger'}
    case 'aborted':return {title:say('Raid abandoned','劫掠中止'),detail:e.name+say(' kept the cargo.',' 保住了货物。')}
    case 'secret':return {title:say('No witnesses','无人报信'),detail:town+say(' has no evidence.',' 没有追查到你。')}
    case 'loot':{
      const storage=e.delivered!==undefined?f.basin?.frontier?.towns[e.delivered]:undefined
      return {title:say('Caravan loot · ','商队战利品 · ')+e.name,tone:'gold',
        detail:[e.good&&!e.sold?goodName(e.good)+' +1':'',e.coins?'+'+coins(e.coins):'',e.gift?itemName(e.gift):''].filter(Boolean).join(' · '),
        extra:e.sold?say('Cargo sold.','货物已折现。'):
          storage?say('Delivered to ','已存入')+townName(storage):undefined}
    }
  }
}
