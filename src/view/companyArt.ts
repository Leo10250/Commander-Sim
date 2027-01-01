import type { Frame, Side } from '../game/model'
import { colors, darks, lights, rect, type Brush } from './art'
import { localSeat, partnerSeat, playerColor } from './playerColors'

export type CompanyDye = Side | 'enemy'

// Expedition frames put both human armies in side 0. Each snapshot lists
// the *other* captain's slots relative to its recipient, even in a shared realm.
const companies = new WeakMap<readonly number[], ReadonlySet<number>>()
export function soldierDye(f: Frame, side: Side, slot: number): CompanyDye | undefined {
  if (!f.partner) return
  if (side === 1) return 'enemy'
  const slots = f.basin?.journey?.partnerCompany
  if (!slots?.length) return localSeat(f)
  let others = companies.get(slots)
  if (!others) companies.set(slots, others = new Set(slots))
  return others.has(slot) ? partnerSeat(f) : localSeat(f)
}

// Substitute only the army cloth swatches. Skin, chosen clothing, metal
// and the original weapon colours stay independent of the captain.
export const companyCloth = ([0, 1] as const).map(seat => {
  const c = playerColor(seat)
  return { [colors[0]]: c.base, [darks[0]]: c.shade, [lights[0]]: c.light }
})

// The blue diamond and gold pennant keep the two seats distinguishable
// by shape. Horizontal swatches read like full bars on the next row.
export function companyMark(g: Brush, dye: CompanyDye, x=0, y=0) {
  const c = dye === 'enemy' ? undefined : playerColor(dye)
  if(c?.seat===1){
    for(let i=0;i<=4;i++)rect(g,c.edge,x-4+i,y+1+i,9-2*i,i===4?3:2)
    for(let i=0;i<=3;i++)rect(g,c.base,x-3+i,y+2+i,7-2*i,i===3?2:1)
    rect(g,c.light,x-2,y+2,4,1)
    rect(g,c.shade,x+1,y+4,1,1)
    return
  }
  for(let i=0;i<=3;i++)rect(g,'#10172e',x-i,y+1+i,2*i+1,7-2*i)
  for(let i=0;i<=2;i++)rect(g,c?.base??colors[1],x-i,y+2+i,2*i+1,5-2*i)
  rect(g,c?.light??lights[1],x-1,y+3,2,1)
}
