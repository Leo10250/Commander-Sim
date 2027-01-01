import type { Infantry } from './army'
import type { Basin } from './basin'
import { enableInitiative } from './initiative'
import { ground } from './raids'
import { RivalLevy } from './rivalLevy'
import { postRivalWatch } from './rivalRelief'
import { freeForRoad } from './roadVigil'

export function stageForgeWatch(b:Basin,forgeId:number){
  const forge=b.frontier!.towns[forgeId]
  // Bramble holds the field army slot. Keep the escort in its own
  // squad and the forge watch free to intervene on the southern road.
  const squads=b.teams[1].squads
  squads[2]=squads[0]
  squads[0]=null
  for(const u of b.units(1))if(u.group===1)u.group=3
  new RivalLevy(b).seed(93)
  const watch=b.units(1).filter(u=>freeForRoad(b,u)&&!u.guard).slice(-24)
  for(const [i,u] of watch.entries()){
    const at={x:forge.x+96+i%6*30,y:forge.y+250+Math.floor(i/6)*27}
    Object.assign(u,ground(b,at),{dir:Math.PI/2})
  }
  return watch
}

export function activateWatch(b:Basin,forgeId:number,watch:Infantry[]){
  b.game.army.refreshRoster(b)
  b.survey[0].refresh(b,0)
  b.survey[1].refresh(b,1)
  enableInitiative(b,true)
  postRivalWatch(b,forgeId,watch)
}

// The siege and ambush are already under way. Both captains still have
// to notice a threat and choose whether to leave their own town.
export function startInitiative(b:Basin,forgeId:number){
  const j=b.journey!,army=j.banners!,f=b.frontier!,rival=j.conquest!.rival!
  const red=f.towns[0],ash=f.towns[1],north=f.towns[5]
  const aldric=f.view.fellowship!.find(k=>k.name==='Aldric')!
  army.order({action:'raid',standing:true,wagon:rival.convoys![0].id})
  army.order({action:'captain',town:ash.id,slot:aldric.index})
  for(const i of army.posts.find(p=>p.town===red.id)!.slots.slice(6))army.post(b.units(0)[i],-1)
  army.refresh()
  for(const u of b.units(0))if(u.hp){
    const post=army.target(u)
    if(post)Object.assign(u,post)
  }
  const watch=stageForgeWatch(b,forgeId)

  // A second column joined the stockade's regular band on the march.
  // Charge its ranks against the same village population as the band.
  const column=Array.from({length:13},(_,i)=>i%6===5?
    b.wild.roamer('chief',north,420+north.rank*45):b.wild.roamer('invader',north,140+north.rank*22))
  north.population-=column.length
  const raiders=f.horde!.send(b,north,red,false,column)
  for(const [i,u] of raiders.entries()){
    const at={x:red.x+1610+Math.floor(i/5)*95,y:red.y-180+(i%5-2)*60}
    Object.assign(u,ground(b,at),{dir:Math.PI})
  }
  f.horde!.advance(b)
  activateWatch(b,forgeId,watch)
}
