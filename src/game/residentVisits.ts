import type { Basin } from './basin'
import type { BasinView } from './content'
import type { FrontierTown } from './frontier'
import { dist2, foe } from './model'

export function foreignResidence(b:BasinView,t:FrontierTown){
  const host='game' in b?b as Basin:undefined
  return host?.realms?host.realms.owner(t)===foe(host.game.seatId):!!b.journey?.realms?.otherTowns.includes(t.id)
}

// A visit is personal. Never add a foreign town to the ruler's pledged
// towns or construction offers. Check the actual flag between town updates.
export function visitBlock(b:BasinView,t:FrontierTown){
  const host='game' in b?b as Basin:undefined,j=b.journey!,other=foreignResidence(b,t)
  if(other&&(host?.game.kingdoms??j.realms?.mode)!=='peace')return 'rival'
  const flag=t.site>=0?b.sites[t.site]:b.wilderness?.[t.wild]
  if(!t.life||!flag||t.owner!==flag.owner||t.owner===1||t.orcs||
    t.owner===0&&!other&&!j.pledged.includes(t.id)||
    j.afterlife?.bells.some(p=>p.state==='black'&&dist2(p,t)<4))return 'occupied'
  const disputed='contested' in flag?flag.contested||flag.raising!==-1||flag.progress>0:flag.claim!==-1
  if(t.danger||disputed||other&&(host?!host.safe(t,0):j.localFlag?.town===t.id&&j.localFlag.unsafe))return 'danger'
}
