import type { Basin } from './basin'
import { activateWatch, stageForgeWatch } from './initiativeTrial'
import { linkRoad, roadPoint } from './kingsRoad'
import { dist2, type Vec } from './model'
import { ground } from './raids'
import { rivalOptions } from './rivalRelief'
import { seedRivalry } from './rivalry'

const oldBend=1550

// Join the surveyed roads at the fork, skipping the spur to the wolf
// camp. Noll starts east of both sites, clear of the old ruin's guard.
export function rematchRoad(b:Basin,forgeId:number,road:Vec[]){
  const approach=linkRoad(forgeId,4)
  const fork=approach.reduce((n,p,i)=>dist2(p,road[0])<dist2(approach[n],road[0])?i:n,0)
  const path=[...approach.slice(0,fork+1),...road]
  const bend=roadPoint(path,oldBend)
  const clearing=ground(b,{x:bend.x+535,y:bend.y+500})
  return {path,clearing}
}

export function startRurik(b:Basin,forgeId:number){
  const watch=stageForgeWatch(b,forgeId)
  activateWatch(b,forgeId,watch)
  const rival=b.journey!.conquest!.rival!
  rivalOptions(b,rival)
  seedRivalry(b,roadPoint(rival.convoys![0].path,oldBend))
}
