import type { FrontierTown } from '../game/frontier'
import type { JourneyView } from '../game/journey'
import { specialty } from '../game/frontierRule'
import { MID } from '../game/model'
import type { BasinView } from '../game/content'
import { say, t, zh } from '../i18n'
import { playerColor, siteSeat, townSeat } from './playerColors'
import { civicColor, cityStatus } from './citySigns'
import { independentCity } from '../game/cityStates'

export const ceremonyTicks=215

// A separate ruler's home follows the first pledged town before coronation.
// The starting ruin is still a distinct landmark in solo and shared games.
export function hasRuinedFort(j: JourneyView) {
  return !j.founded && (!j.realms || j.seat < 0)
}

// The council always meets at the seat of the realm. Journey.town only
// identifies a square where the adventurer can interact right now.
export function councilTown(v?: BasinView) {
  const j = v?.journey
  if (!j?.envoy || j.founded) return
  const seat = v?.frontier?.towns[j.seat]
  return seat?.owner === 0 ? seat : undefined
}

export function realmName(j:JourneyView) {
  const founder=j.heart?.coronation?.kind
  if(j.founding?.undying)return traditionName('graveKnight')
  if(j.opening)return founder?traditionName(founder):say('Your towns','你的城镇')
  return crownName(founder??j.schools[0])
}
export function traditionName(kind:JourneyView['schools'][number]) {
  switch (kind) {
    case 'graveKnight':return say('Undying Court','不死王庭')
    case 'orcHunter':return say('Iron Clans','铁血部落')
    case 'healer':return say('Orchard Crown','繁花王庭')
    case 'wolfRider':return say('Wolf Kingdom','狼骑王国')
    case 'fireDrake':return say('Ember Throne','烬翼龙庭')
    case 'pike':return say('Free Towns','自由城邦')
    default:return crownName(kind)
  }
}
export function districtName(kind:JourneyView['schools'][number]) {
  switch (kind) {
    case 'graveKnight':return say('Hall of Night','永夜之殿')
    case 'orcHunter':return say('Hunter Hall','猎人大厅')
    case 'healer':return say('Medicine Garden','医圃')
    case 'wolfRider':return say('Wolf Lodge','狼舍')
    case 'fireDrake':return say('Dragon Roost','龙巢')
    case 'pike':return say('Town Watch','城防所')
    default:return t(kind)
  }
}
export function crownName(kind:JourneyView['schools'][number]) {
  switch (kind) {
    case 'pike':return say('The Iron Covenant','铁誓王国')
    case 'healer':return say('The Orchard Crown','繁花王庭')
    case 'armored':return say('The Mountain Throne','山岳王庭')
    case 'fireBow':return say('The Sky Wardens','守翼王国')
    case 'spellblade':return say('The Court of Blades','万剑王庭')
    case 'fireDrake':return say('The Ember Throne','烬翼龙庭')
    case 'wolfRider':return say('The Wolf Kingdom','狼骑王国')
    case 'demolisher':return say('The Thunder Court','雷鸣王庭')
    case 'orcHunter':return say('The Iron Clans','铁血部落')
    default:return say('The Free Towns','自由城邦')
  }
}

const names=[
  ['Redwake','赤帆营'], ['Crow Hill','鸦丘'], ['Dunbar','岩堡'], ['Blackthorn','黑棘'],
  ['Goldhook','金钩'], ['High Crag','孤峰'], ['Sunder','断崖'], ['Longtooth','长牙'],
  ['Brass Hollow','黄铜谷'], ['Ravenrun','渡鸦溪'], ['Briar Gate','荆门'], ['Frostmarch','霜原'],
  ['Willowmere','柳泊'],['Cragfell','石岭'],['Cinderfall','烬瀑'],
]
export function townName(p:FrontierTown) {
  if(p.city)return p.city.kind==='harbor'?say('Whitesail','白帆城'):say('Coppergate','铜关城')
  if(p.royalCamp)return say("King's Keep",'王城')
  if(p.culture==='orchard')return t(p.site===0?'ashwick':'bramble')
  if(p.culture==='forge')return p.x<MID.x?say('Westforge','西炉城'):say('Eastforge','东炉城')
  return names[p.id][zh?1:0]
}

export const townRank=(p:FrontierTown)=>independentCity(p)?say('City-state','城邦'):[
  p.wild<0?say('Hamlet','聚落'):say('Camp','营地'),say('Village','村庄'),say('Town','城镇'),
  say('City','城市'),say('Citadel','要塞城')
][p.rank]
export const cultureName=(p:FrontierTown)=>({
  orchard:say('Orchard folk','果园人'),forge:say('Iron guild','铸铁公会'),
  raider:say('Raiders','掠袭者'),orc:say('Orc clan','兽人部族'),
})[p.culture]
export const townTrait=(p:FrontierTown)=>({
  orchard:say('Rescues wounded allies','救护伤兵'),forge:say('Locks shields and fires volleys','盾墙齐射'),
  raider:say('Rains arrows on invaders','箭雨阻敌'),orc:say('Smashes the ground','震地猛击'),
})[p.culture]
export const townRole=(p:FrontierTown)=>p.culture==='forge'?say('Iron Legion','钢铁军团'):
  p.culture==='orchard'?say('Guardians','荆棘卫队'):t(specialty[p.culture])
export const otherTown=(p:FrontierTown,j?:JourneyView)=>
  p.owner===0 && j?.realms?.otherTowns.includes(p.id) ? j.realms.mode : undefined
export function otherSiteColor(v:BasinView,site:number) {
  if(!v.journey?.company && !v.journey?.realms)return
  const seat=siteSeat(v,site)
  if(seat!==undefined)return playerColor(seat).base
}
export function townColor(p:FrontierTown,j?:JourneyView) {
  if(p.blackBell)return '#d4a0ff'
  if(independentCity(p))return civicColor(p,j)
  const seat=j?.company||j?.realms ? townSeat(p,j) : undefined
  return seat!==undefined?playerColor(seat).ink:p.orcs?'#ff9555':p.owner===-1?'#ffdb8a':p.owner===0?'#80ecff':'#ff947a'
}
export const townOwner=(p:FrontierTown,j?:JourneyView)=>p.blackBell?say('Black Bell','亡灵占领'):independentCity(p)?cityStatus(p,j):
  p.orcs?say('Orc horde','兽人部落'):p.owner===-1?p.city?say('Unclaimed','无主'):say('Independent','独立'):
  otherTown(p,j)?j?.realms?.mode==='war'?say('Rival player','敌对玩家'):say('Partner kingdom','友方王国'):
  p.owner===0?(j?realmName(j):say('Your kingdom','你的王国')):j?.heart?crownName(j.heart.rival):say('Rival empire','敌方帝国')
