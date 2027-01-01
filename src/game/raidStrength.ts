import type { Basin } from './basin'
import type { FrontierTown } from './frontier'
import { fortification } from './map'
import { dist2 } from './model'
import { countWardens } from './townDefense'

// A conspicuous new tower or wall can be reported before an expedition.
// Troops, by contrast, have to be seen by a party that actually gets there.
export function publicDefenses(b:Basin,t:FrontierTown){
  const works=()=>b.journey?.opening?.works.filter(p=>p.town===t.id&&p.done<=b.game.tick&&p.paused===undefined)
    .reduce((sum,p)=>sum+(p.kind==='tower'?3:p.kind==='barracks'?2:1),0)??0
  const owner=b.realms?.owner(t)
  const estate=owner===undefined?works():b.game.asCaptain(owner,works)
  const walls=t.site<0?0:b.buildings.filter(p=>p.site===t.site&&p.hp&&!p.vacant&&fortification(p.kind)).length
  return estate+walls*2+Math.max(0,t.rank-1)
}

export function spottedGuard(b:Basin,t:FrontierTown){
  const nearby=(u:{x:number;y:number;hp:number})=>u.hp&&dist2(u,t)<240**2
  return countWardens(b,t,240)+(b.journey?.stand.defenders(t.id).filter(nearby).length??0)+
    b.units(0).filter(nearby).length+b.units(1).filter(nearby).length
}

export type Scouting={at:number;guards:number;owner:number}
export function musterSize(now:number,t:FrontierTown,works:number,last?:Scouting){
  const seen=last&&now-last.at<180*60&&last.owner===t.owner?last.guards:0
  // Leave room for an escort and losses on the road. Late arrivals can
  // still outnumber the force after it commits.
  return 7+works+Math.ceil(seen*1.25)
}
