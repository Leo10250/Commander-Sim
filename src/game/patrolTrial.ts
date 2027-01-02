import type {Basin} from './basin'
import type {FrontierWagon} from './frontier'
import {placeWagon,trunk} from './kingsRoad'
import {MID,dist2,reserveSize} from './model'
import {ground} from './raids'
import {rescueEscort} from './worldTrial'
import {sendFieldOrder} from './fieldCommand'

// Three starting situations, one captain. No actions, hits, or outcomes are
// scripted after dispatch. The unescorted wagon is also a real trade run.
export function startPatrol(b:Basin,mode:'away'|'pursuit'|'bell'){
  const road=trunk()
  if(!road)return
  const j=b.journey!,f=b.frontier!,h=b.game.heroes[0],party=rescueEscort(b)
  const forge=f.towns[road.from],orchard=f.towns[road.to]
  const sign=Math.sign(forge.x-MID.x),at=(x:number,y:number)=>ground(b,{x:MID.x+sign*x,y:road.bridge+y})
  const caravan=f.wagons.find(w=>w.from===forge.id&&w.to===orchard.id&&w.kind==='trade')!
  placeWagon(caravan,0)
  caravan.stopped=true
  b.land.occupy(forge.site,0)
  forge.owner=0
  j.seat=forge.id
  j.founded=true
  j.foundedAt=-600
  j.schools.push('pike')
  b.raiseCamp(0)
  b.teams[0].policy=0
  b.teams[0].available=true
  b.game.army.reserves[0]=reserveSize(b.game.size)
  Object.assign(h,at(406,-122),{dir:Math.PI})
  for(const c of party){
    c.rank=2
    Object.assign(b.units(0)[c.index],c.name==='Mara'?at(358,-35):at(502,-128))
  }
  const regulars=['shield','pike','archer','shield',mode==='bell'?'pike':'healer'] as const
  regulars.forEach((k,i)=>j.join(at(415+Math.floor(i/3)*51,i%3*48-45),k))
  if(mode==='bell'){
    // This shortcut opens the morning after the first settlers and
    // merchant have arrived. No staged response or scripted rescue.
    j.crossing.bells.delivery(road.bridge)
    j.crossing.bells.settle(road.bridge,4,false)
    j.crossing.bells.houses[0].trial=true
    Object.assign(h,at(-173,11),{hp:215})
    b.teams[0].horn=100
    for(const c of party){
      const u=b.units(0)[c.index]
      if(c.name==='Mara')Object.assign(u,at(163,36),{hp:Math.ceil(u.hp*.5)})
      else{
        // Aldric is tending the forge garrison on this start.
        Object.assign(u,{x:forge.x,y:forge.y})
        sendFieldOrder(b,0,[u.slot],{x:forge.x,y:forge.y,mission:'guard',site:-1,post:-1})
      }
    }
    for(const u of b.units(0))if(u.hp&&!f.view.comrades?.[u.slot]){
      Object.assign(u,at(112+u.slot*22,u.slot%3*36-36),{hp:Math.ceil(u.hp*.5)})
    }
    placeWagon(caravan,road.mid-698)
    caravan.stopped=false
    b.survey[0].refresh(b,0)
    return
  }
  b.survey[0].refresh(b,0)
  j.patrol.stage(mode,()=>{
    if(mode!=='away')return
    const clan=f.towns.filter(a=>a.orcs&&a.culture==='orc').sort((a,c)=>dist2(a,forge)-dist2(c,forge))[0]
    if(!clan)return
    const band=f.horde!.send(b,clan,orchard)
    const hunters=band.filter(a=>a.kind!=='chief').slice(0,1)
    hunters.forEach(m=>Object.assign(m,at(380,148)))
    const cart:FrontierWagon={...at(228,0),from:orchard.id,to:forge.id,kind:'refugees',load:4,dir:0,stopped:true}
    placeWagon(cart,road.length-road.mid+228)
    orchard.population-=cart.load
    cart.escort={at:b.game.tick,leg:{x:cart.x,y:cart.y},close:0,integrity:100,hit:-80,hunters:hunters.map(m=>m.id)}
    f.wagons.push(cart)
  })
}
