import type { FrontierTown } from '../game/frontier'
import { dist2, type Frame } from '../game/model'

export function heldByDead(f:Frame,t:FrontierTown){
  return !!f.basin!.journey!.afterlife?.bells.some(q=>q.state==='black'&&dist2(q,t)<4)
}
