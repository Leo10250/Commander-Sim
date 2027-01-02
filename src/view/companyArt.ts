import { TYPES, machine, type Kind, type Mob, type Owner } from '../game/content'
import type { Frame, Side } from '../game/model'
import { colors, darks, lights, rect, type Brush } from './art'
import { localSeat, partnerSeat, playerColor, townSeat } from './playerColors'

export type CompanyDye = Side | 'enemy' | 'neutral' | 'shared'

const otherCloth = {
  enemy: {base:colors[1], dark:darks[1], light:lights[1]},
  neutral: {base:'#978673', dark:'#564743', light:'#efdfbd'},
  shared: {base:playerColor(0).base, dark:playerColor(0).dark, light:playerColor(1).base},
}
export const companyPaint = (dye:CompanyDye) => typeof dye==='number' ? playerColor(dye) : otherCloth[dye]

// Free towns also muster to fight raiders. Friendly does not imply ownership.
export function garrisonDye(f:Frame,id:number,owner?:Owner):CompanyDye {
  const town=f.basin?.frontier?.towns[id], j=f.basin?.journey
  const side=owner??town?.owner
  if(side!==0)return side===1 ? 'enemy' : 'neutral'
  if(f.partner && !j?.realms)return 'shared'
  return townSeat(town,j)??'neutral'
}

export function militiaDye(f:Frame,guard:NonNullable<Mob['militia']>) {
  if (!guard.friendly) return f.partner ? 'enemy' : undefined
  return garrisonDye(f,guard.town)
}

// Expedition frames put both human armies in side 0. Each snapshot lists
// the *other* captain's slots relative to its recipient, even in a shared realm.
const companies = new WeakMap<readonly number[], ReadonlySet<number>>()
export function soldierDye(f: Frame, side: Side, slot: number): Side | 'enemy' | undefined {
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
function cloth(dye:CompanyDye) {
  const c = companyPaint(dye)
  return { [colors[0]]: c.base, [darks[0]]: c.dark, [lights[0]]: c.light }
}
export const companyCloth = {
  0:cloth(0), 1:cloth(1), shared:cloth('shared'), neutral:cloth('neutral'), enemy:cloth('enemy'),
}

// Only machines lack a readable coat. Use two small shapes here instead
// of drawing horizontal bars under every pair of boots.
export function companyMark(g: Brush, dye: CompanyDye, figure:string) {
  if(!Object.hasOwn(TYPES,figure)||!machine(figure as Kind)||dye==='neutral')return
  const x=0,y=0
  const c = companyPaint(dye)
  if(dye===1){
    for(let i=0;i<=4;i++)rect(g,'#17172c',x-4+i,y+1+i,9-2*i,i===4?3:2)
    for(let i=0;i<=3;i++)rect(g,c.base,x-3+i,y+2+i,7-2*i,i===3?2:1)
    rect(g,c.light,x-2,y+2,4,1)
    rect(g,c.dark,x+1,y+4,1,1)
    return
  }
  for(let i=0;i<=3;i++)rect(g,'#10172e',x-i,y+1+i,2*i+1,7-2*i)
  for(let i=0;i<=2;i++)rect(g,c.base,x-i,y+2+i,2*i+1,5-2*i)
  if(dye==='shared')rect(g,c.light,x,y+3,2,3)
  else rect(g,c.light,x-1,y+3,2,1)
}
