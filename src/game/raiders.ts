import type { Basin } from './basin'
import type { Mob } from './content'
import type { FrontierTown } from './frontier'
import { dist2, FIELD, MID, type Vec } from './model'
import type { WildGuard } from './wilderness'

export type Raider = { body: Mob; guard: WildGuard; refuge?: FrontierTown | null }

export function raiderCamp(b:Basin,t:FrontierTown) {
  return t.culture==='raider' && t.owner===-1 && b.wilderness[t.wild].owner===-1 &&
    !t.orcs && !b.journey!.unliving.occupied(t)
}

// After a camp falls, a survivor can carry the original load to a different
// garrison. With no refuge left, flee the valley.
export function withdraw(b:Basin,r:Raider,home:FrontierTown,move:(to:Vec)=>void,reach=65):FrontierTown|'moving'|'escaped' {
  const m=r.body
  if(r.refuge===undefined && raiderCamp(b,home))r.refuge=home
  if(r.refuge===undefined || r.refuge && !raiderCamp(b,r.refuge)){
    r.refuge=b.frontier!.towns.filter(t=>t.id>1 && t.wild!==r.guard.place &&
      raiderCamp(b,t) && b.wilderness[t.wild].guards>0 && !b.journey!.travelers.protects(t.id))
      .sort((a,c)=>dist2(m,a)-dist2(m,c))[0]??null
  }
  const dest=r.refuge??{x:m.x<MID.x?40:FIELD.width-40,y:m.y}
  if(dist2(m,dest)>reach**2){
    move(dest)
    return 'moving'
  }
  if(!r.refuge){
    b.wild.retireRoamer(m)
    return 'escaped'
  }
  return b.wild.returnGuard(m,r.guard,r.refuge.wild)?r.refuge:'moving'
}
