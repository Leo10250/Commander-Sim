import type {Basin} from './basin'
import {trunk} from './kingsRoad'
import {MID,reserveSize} from './model'

export type LastCrossing='lost'|'iceRescue'|'wolfRescue'

// Three starts, one battlefield. The cart and the hospital must both
// travel to Rowan, claim the same casualty and make it back alive.
export function startLastCrossing(b:Basin,mode:LastCrossing){
  const j=b.journey!,world=b.frontier!,game=b.game,hero=game.heroes[0]
  const road=trunk()
  if(!road)return
  const town=world.towns[road.from],x=MID.x,y=road.bridge
  const side=Math.sign(town.x-x)
  const offset=(dx:number,dy:number)=>({x:x+side*dx,y:y+dy})
  b.land.occupy(town.site,0)
  town.owner=0
  j.founded=j.escort=true
  j.foundedAt=-600
  j.seat=town.id
  j.schools.push('healer')
  b.raiseCamp(0)
  b.teams[0].available=true
  b.teams[0].horn=100
  game.army.reserves[0]=reserveSize(game.size)
  const flight=world.view.escape
  if(flight){
    const ash=world.towns[road.to]
    for(const m of b.creatures)if(flight.foes.includes(m.id))m.hp=0
    Object.assign(flight.wagon,{x:ash.x,y:ash.y})
  }
  const ward=j.civilization.build(town,'healer',true,2,undefined,offset(306,144))
  j.wealth.stores[town.id].stock.fruit=5
  if(mode!=='lost')j.nations.deliver(town.id,'quiver',road.to)
  if(mode==='wolfRescue'){
    j.schools.push('wolfRider')
    ward.lantern={at:-600,teacher:ward.name}
  }
  j.civilization.gardens.advance([ward])
  j.walking.breaches.push({y,at:0,until:60*48})
  j.road.timber=true
  Object.assign(hero,offset(106,73))
  b.constrain(hero,0)

  const unit=b.teams[0].muster!.entered
  j.join(offset(-129,102),'archer')
  j.join(offset(95,104),'shield')
  const rowan=b.units(0)[unit]
  j.legion.feat(rowan,'sky')
  const standard=j.legion.view!
  standard.name=standard.story[0].name='Rowan'
  j.relics.entrust(rowan,'Rowan')
  // The last volley of the ambush is already in flight. The wounded
  // captain can be saved from the hearse even if the defenders scatter.
  rowan.hp=16
  const raider=b.wild.roamer('invader',offset(-349,99),76)
  raider.dir=side>0?0:Math.PI
  b.fight.warn('volley',-1,raider,offset(-170,23),95,1.62,74)
  const bell=j.unliving.parish.bell(offset(-280,-62),-1)
  bell.state='black'
  const cart=j.unliving.spawn('wagon',offset(-204,-534),bell.id)
  j.unliving.remember(cart,'shield')
  j.unliving.remember(cart,'pike')
  j.unliving.remember(cart,'archer')
  b.survey[0].refresh(b,0)
}
