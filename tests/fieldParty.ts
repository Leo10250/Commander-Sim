import type { Battle } from '../src/game/battle'
import { SIDES } from '../src/game/model'

// For scenarios which begin after both captains have recruited their first
// pair. Use the regular joining path so issued slots and ownership stay real.
export function withEscorts(g:Battle):Battle {
  const b=g.basin!, j=b.journey!
  if(!g.partner||b.units(0).some(u=>u.hp))throw new Error('Expected two captains with no recruits')
  for(const id of SIDES)g.asCaptain(id,()=>{
    const h=g.heroes[0],y=h.y+(id?32:-32)
    if(!j.join({x:h.x+40,y},'shield')||!j.join({x:h.x-40,y},'archer'))
      throw new Error('Failed to recruit the test party')
  })
  b.survey[0].refresh(b,0)
  return g
}
