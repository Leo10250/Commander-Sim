import {sendFieldOrder} from './fieldCommand'
import type {Basin} from './basin'
import {startLastCrossing} from './lastCrossing'
import {ground} from './raids'
import {MID} from './model'
import {trunk} from './kingsRoad'

export const worldStarts=['lost','iceRescue','wolfRescue','five','seeker','highway','bequest','patrol','sunbird','exileRoad','order','freeport','secondCrown','bones','echoes'] as const
export type WorldTrial=typeof worldStarts[number]
export const worldTrial=(id:string|null):id is WorldTrial=>worldStarts.some(k=>k===id)

export function startWorld(b:Basin,mode:WorldTrial){
  const j=b.journey!,h=b.game.heroes[0]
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
  else if(mode==='seeker')j.relics.seek(true)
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
      const f=b.frontier!,flight=f.view.escape!
      for(const m of b.creatures)if(flight.foes.includes(m.id)){
        f.roadsfolk!.aid(m,0)
        m.hp=0
      }
      const here={x:h.x,y:h.y}
      Object.assign(h,{x:flight.wagon.x,y:flight.wagon.y})
      f.roadsfolk!.advance()
      Object.assign(h,here)
      const slots=[1,2]
      for(const c of f.view.fellowship!){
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
