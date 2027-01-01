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

// A short pip at the boots remains visible even on beasts and machines
// with very little fabric. Bake it once per pose, without another sprite.
export function companyMark(g: Brush, dye: CompanyDye) {
  const c = dye === 'enemy' ? undefined : playerColor(dye)
  rect(g, '#10172e', -6, 2, 12, 5)
  rect(g, c?.base ?? colors[1], -5, 3, 10, 3)
  rect(g, c?.light ?? lights[1], -4, 3, 8, 1)
}
