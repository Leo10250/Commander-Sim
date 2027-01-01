import type { Weapon } from '../game/content'
import type { Summary } from '../game/model'
import { bladeBonus, weapons, type Blade } from '../game/treasures'
import type { WeaponOffer } from '../game/weaponChoice'
import { detail, say, t } from '../i18n'
import { gearStats } from './gearComparison'
import { itemName } from './treasureText'

// Winterglass and Sunfall are the two story weapons with their own
// world events. Rarity describes provenance, never a damage multiplier.
export const quality=(id?:Blade)=>!id?say('Common','普通'):
  id==='glacier'||id==='sunfall'?say('Legendary','传奇'):say('Rare','稀有')

export function weaponStyle(weapon:Weapon,id?:Blade){
  return [quality(id),id?t(weapon):'',detail(weapon)].filter(Boolean).join(' · ')
}

const traits:Record<Blade,[string,string]>={
  sunfall:['Piercing wave','贯穿光刃'], glacier:['Freezing arrows','冰冻箭'],
  conduit:['Chain lightning','连锁闪电'], vein:['Amber spikes','琥珀尖峰'],
  harvest:['Heavy heals','蓄力吸血'], vortex:['Pull foes in','牵引敌人'],
  caldera:['Eruption','熔岩喷发'],
}

type Icon=(weapon:Weapon,rank:number,id?:Blade)=>string

export function weaponOffer(f:Summary,offer:WeaponOffer,icon:Icon){
  const b=f.basin!,team=b.teams[0],v=b.journey!.hoard,h=f.heroes[0]
  const weapon=(id?:Blade)=>id?weapons[id]:v.original.weapon
  const stats=(id?:Blade)=>gearStats(h,team,!!b.journey?.opening,weapon(id),team.plan.armor)
  const current=v.worn.weapon, next=offer.id
  const old=stats(current), candidate=stats(next)
  const heading=(id?:Blade)=>{
    const gear=weapon(id)
    return icon(gear,team.mastery,id)+`<b>${id?itemName(id):t(gear)}</b><small>${quality(id)}${id?' · '+t(gear):''}</small>`
  }
  const row=(label:string,left:number,right:number)=>{
    const change=left===right?'':right>left?'<b class="better"> ↑</b>':'<b class="worse"> ↓</b>'
    return `<tr><th scope="row">${label}</th><td>${left}</td><td>${right}${change}</td></tr>`
  }
  const magic=(id?:Blade)=>id?[false,true].map(held=>bladeBonus(id,held,h.growth!==undefined,h.growth)).join(' / '):'—'
  const trait=(id?:Blade)=>id?say(...traits[id]):say('None','无')
  const key=offer.id+'-'+offer.at
  return `<header><b>${say('New weapon','新武器')}</b>
    <button class="ui-button" data-kit="compare">${say('Details','详情')} · U → 1</button></header>
    <div class="offer-stats"><table>
      <thead><tr><th scope="col">Lv. ${team.mastery+1}</th><th scope="col">${say('Current','当前')}</th><th scope="col">${say('New','新获得')}</th></tr></thead>
      <tbody>
        <tr class="gear-names"><th scope="row">${say('Weapon','武器')}</th><td>${heading(current)}</td><td>${heading(next)}</td></tr>
        ${row(say('Tap hit','轻击伤害'),old.tap,candidate.tap)}
        ${row(say('Hold hit','蓄力伤害'),old.hold,candidate.hold)}
        ${row(say('Taps/s','轻击/秒'),old.rate,candidate.rate)}
        ${row(say('Tap reach','轻击距离'),old.reach,candidate.reach)}
        <tr><th scope="row">${say('Effect','特效')}</th><td>${trait(current)}</td><td>${trait(next)}</td></tr>
        <tr><th scope="row">${say('Magic','法伤')}<small>${say('Tap / hold','轻击 / 蓄力')}</small></th><td>${magic(current)}</td><td>${magic(next)}</td></tr>
      </tbody>
    </table></div>
    <small>${say('Unselected weapons stay in your bag.','未选择时自动存入背包。')}</small>
    <footer>
      <button class="ui-button primary" data-kit="pick-equip-${key}">${say('Equip','立即装备')}</button>
      <button class="ui-button" data-kit="pick-keep-${key}">${say('Keep current','保留当前')}</button>
      <button class="ui-button" data-kit="pick-later-${key}">${say('Pack for later','存入背包')}</button>
    </footer>`
}
