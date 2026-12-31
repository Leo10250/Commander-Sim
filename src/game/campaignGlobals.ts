import { flights } from './aerie'
import { company, tricks } from './ambush'
import { iceFord, setIceFord } from './atlas'
import { pursuit } from './fieldCommand'
import { calls, hunts, tugged } from './hunt'
import { trips } from './kingsRoad'
import { fallenTrees, restoreTrees } from './landscape'
import { maneuvers } from './majors'
import { marks } from './maneuver'
import { detours } from './map'
import { rejoined } from './squads'
import { airborne, bands, orders } from './warband'

// Each simulation worker owns these private associations. Include their
// live entries in the same graph as the wagons, troops and dispatches that
// key them. Visibility, route projections and input review are disposable
// caches. Permanent roads and terrain are regenerated from the world seed.
export function campaignGlobals(){
  return {
    trips, pursuit, rejoined, detours, maneuvers, marks, flights,
    tricks, company, calls, hunts, tugged, airborne, bands, orders,
    iceFord, fallen:fallenTrees(),
  }
}

// Weak collection entries have already been restored onto these exact
// collections by the graph reader. Rebuild mutable parts of the map last.
export function restoreCampaignGlobals(data:ReturnType<typeof campaignGlobals>){
  if(data.iceFord!==undefined&&!Number.isFinite(data.iceFord))throw new Error('Invalid temporary crossing')
  restoreTrees(data.fallen)
  setIceFord(data.iceFord)
}
