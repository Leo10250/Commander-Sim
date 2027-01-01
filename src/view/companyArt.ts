import type { Mob, Owner } from '../game/content'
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

// A short pip at the boots remains visible even on beasts and machines
// with very little fabric. Bake it once per pose, without another sprite.
export function companyMark(g: Brush, dye: CompanyDye) {
  const c = companyPaint(dye)
  rect(g, '#10172e', -6, 2, 12, 5)
  rect(g, c.base, -5, 3, 10, 3)
  if (dye==='shared') rect(g, c.light, 0, 3, 5, 3)
  else rect(g, c.light, -4, 3, 8, 1)
}
