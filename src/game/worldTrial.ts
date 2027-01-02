import {sendFieldOrder} from './fieldCommand'
import type {Basin} from './basin'
import {startLastCrossing} from './lastCrossing'
import {ground} from './raids'
import {MID} from './model'
import {trunk} from './kingsRoad'
import {wildPlaces} from './wilderness'

export const worldStarts=['lost','iceRescue','wolfRescue','five','seeker','highway','bequest','patrol','sunbird','exileRoad','order','freeport','secondCrown','bones','echoes'] as const
const passStarts=['pass','frosthaven','letters','frozen','explore','beneath','skadi','frontier','history'] as const
export const startsPass=(trial:string):trial is typeof passStarts[number]=>passStarts.some(t=>t===trial)
const rivalStarts=['westforge','convoy','captains','marshal','initiative','rurik','diversion','standard','brothers','remembrance','eyes','price','stags','offensive','tide'] as const
export type RivalStart=typeof rivalStarts[number]
export const startsRival=(trial:string):trial is RivalStart=>rivalStarts.some(t=>t===trial)
export const townStarts=['aldric','ashwick','homecoming','settlements','apprentices','connected',...passStarts,...rivalStarts] as const
export type TownStart=typeof townStarts[number]
export const startsTown=(trial?:string):trial is TownStart=>townStarts.some(t=>t===trial)
export const campaignStarts=['starAge','firstAge','invasion','assault','titans','titanSiege','titanRelief','banners','fronts','bloodMoon','longNight','rescue','veyr','breach','skyguard','gauntlet','allies','onslaught',...townStarts] as const
export const campaignTrial=(id:string|null):id is typeof campaignStarts[number]=>campaignStarts.some(k=>k===id)
export type WorldTrial=typeof worldStarts[number]|'courier'|'succession'|typeof campaignStarts[number]
export const worldTrial=(id:string|null):id is WorldTrial=>campaignTrial(id)||id==='courier'||id==='succession'||worldStarts.some(k=>k===id)

export function rescueEscort(b:Basin){
  const f=b.frontier!,flight=f.view.escape!,h=b.game.heroes[0]
  for(const m of b.creatures)if(flight.foes.includes(m.id)){
    f.roadsfolk!.aid(m,0)
    m.hp=0
  }
  const here={x:h.x,y:h.y}
  Object.assign(h,{x:flight.wagon.x,y:flight.wagon.y})
  f.roadsfolk!.advance()
  Object.assign(h,here)
  return f.view.fellowship!
}

export function startWorld(b:Basin,mode:WorldTrial){
  const j=b.journey!,h=b.game.heroes[0]
  // Look in on the normal seed 903 adventure. Only the player's starting
  // position changes. The succession and coronation still have to happen.
  if(mode==='succession'){
    const town=b.frontier!.towns[j.wanderers.parties[0].home]
    Object.assign(h,ground(b,{x:town.x-112,y:town.y-146}))
    b.survey[0].refresh(b,0)
    return
  }
  j.relic.trial=mode
  // Staged loans start with the same collection record as a handoff in U.
  if(['lost','iceRescue','wolfRescue','five','patrol'].includes(mode))j.treasures.award('glacier',h)
  if(mode==='patrol')j.treasures.award('phoenix',h)
  if(mode==='sunbird'){
    j.treasures.award('sunfall',h)
    j.treasures.award('phoenix',h)
  }
  if(mode==='lost'||mode==='iceRescue'||mode==='wolfRescue')startLastCrossing(b,mode)
  else if(mode==='exileRoad'||mode==='order'||mode==='freeport'||mode==='secondCrown')j.travelers.trial(mode)
  else if(mode==='echoes'||mode==='bones')j.chronicle.trial(mode)
  else if(mode==='courier'){
    const chest=wildPlaces().find((p,i)=>p.kind==='cache'&&j.treasures.cache(i).includes('glacier'))!
    const party=rescueEscort(b)
    Object.assign(h,ground(b,{x:chest.x-498,y:chest.y+125}),{dir:0})
    for(const c of party)Object.assign(b.units(0)[c.index],
      ground(b,{x:h.x+(c.name==='Mara'?94:34),y:h.y-42-c.index*42}))
    sendFieldOrder(b,0,party.map(c=>c.index),{x:chest.x,y:chest.y,mission:'guard',site:-1,post:-1})
  }else if(mode==='seeker')j.relics.seek(true)
  else if(mode==='highway'){
    j.nations.princes.trial('prince')
    j.relics.shipment(j.wealth.princes.merchants[0])
  }else{
    const at=(x:number,y:number)=>ground(b,{x:MID.x+495+x,y:(trunk()?.bridge??MID.y)+y})
    Object.assign(h,at(0,0),{dir:0})
    b.teams[0].horn=100
    j.join(at(91,20),'archer')
    j.join(at(-50,-51),'shield')
    j.join(at(37,-74),'shield')
    const rowan=b.units(0)[0]
    j.legion.feat(rowan,'sky')
    const l=j.legion.view!
    l.story[0].name=l.name='Rowan'
    const raiseRowan=(x:number)=>{
      const p=at(x,0)
      Object.assign(rowan,p,{hp:0})
      b.game.fallen(rowan)
      const u=j.unliving,grave=u.view.graves.find(q=>q.serial===rowan.serial&&q.side===0)!
      const risen=u.raise(grave,p,false,0)!
      const flag=u.hostiles.find(m=>m.undead.leader===risen.id)!
      Object.assign(flag,at(x-141,54))
      u.view.discovered=true
    }
    if(mode==='patrol'){
      // The escort has already joined. They take this same posting if
      // the player selects them with Tab in an ordinary expedition.
      const slots=[1,2]
      for(const c of rescueEscort(b)){
        const u=b.units(0)[c.index]
        Object.assign(u,at(137,c.index*32-105))
        slots.push(u.slot)
        c.rank=2
        if(c.name==='Mara'){
          j.relics.entrust(u,c.name)
          j.relics.entrust(u,c.name,j.relic.plate)
        }
      }
      for(let i=0;i<4;i++){
        slots.push(b.teams[0].muster!.entered)
        j.join(at(145,44*i-88),i%2?'archer':'shield')
      }
      sendFieldOrder(b,0,slots,{...at(403,0),mission:'guard',site:-1,post:-1})
      j.relics.entrust(rowan,'Rowan',j.relic.sword)
      raiseRowan(489)
      for(let i=0;i<12;i++)j.unliving.spawn(i%5?'ghoul':'revenant',at(545+i%3*41,i*33-198),0)
    }else if(mode==='five'){
      j.relics.entrust(rowan,'Rowan')
      raiseRowan(267)
      for(const d of [-1,1])j.unliving.spawn('revenant',at(320,87*d),0)
    }else{
      const sun=mode==='sunbird'
      if(sun){
        b.train(rowan,'knight')
        j.relics.entrust(rowan,'Rowan',j.relic.sword)
        j.relics.entrust(rowan,'Rowan',j.relic.plate)
        rowan.hp=13
        b.fight.warn('volley',-1,at(350,0),rowan,105,1.45,82)
      }else{
        j.treasures.award('glacier',h)
        j.relics.advance()
      }
      for(let i=0;i<10;i++)j.unliving.spawn(i===3?'giant':'revenant',at((sun?265:508)+21*(i%4),(i-5)*39),0)
    }
  }
  b.survey[0].refresh(b,0)
}
