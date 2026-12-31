import type { Companion } from './fellowship'
import { dist2, type Vec } from './model'

export function giftDelay(c:Companion, opening:boolean) {
  return c.gift === 'oath' ? opening ? 480 : 300 : 210
}

export function wardPower(c:Companion, opening:boolean) {
  return {
    radius: c.rank ? 220 : 164,
    hero: opening ? c.rank ? 60 : 36 : c.rank ? 104 : 64,
    allies: c.rank ? 38 : 24,
  }
}

export const giftRange = (c:Companion) => c.gift === 'storm' ? 405 : 305

// Volleys choose the nearest enemies to the archer. Lightning jumps from
// one victim to the next, with the first arc allowed to travel farther.
export function giftPath<T extends Vec>(c:Companion, caster:Vec, targets:T[], hit:(v:T,power:number)=>void) {
  const chain = c.gift === 'storm'
  const path: Vec[] = []
  const count = c.rank ? 6 : 3
  for (let i = 0; i < count && targets.length; i++) {
    const from = chain && path.length ? path.at(-1)! : caster
    targets.sort((a, d) => dist2(a, from) - dist2(d, from))
    const mark = targets.shift()!
    if (chain && dist2(mark, from) > (i ? 158 : 260) ** 2) break
    path.push({x:mark.x, y:mark.y})
    hit(mark,(c.rank ? 54 : 36) + (chain ? 12 : 0))
  }
  return path
}
