import type { Infantry } from './army'
import type { Basin } from './basin'
import { machine, TYPES } from './content'
import { dist2, type Vec } from './model'

// Compact rows travel with the owner's opening-world snapshot. The first
// three values identify one life and its current merit, even before a deed.
export type ServiceRow = [
  slot:number, serial:number, merit:number, leaders?:number, rescues?:number,
  stands?:number, victories?:number, escorts?:number, tested?:true
]

const soldier = (u:Infantry) => !TYPES[u.kind].major && !TYPES[u.kind].air && !machine(u.kind) && u.kind !== 'graveKnight'

export function serviceRoll(b:Basin) {
  const rows:ServiceRow[] = []
  const g=b.game, h=g.heroes[0], companions=b.frontier?.view.comrades
  for (const u of b.units(0)) {
    if (g.partner && (u.captain??0)!==g.seatId) continue
    if (!u.serial || !soldier(u) || (!u.hp && !companions?.[u.slot] && h.slot!==u.slot)) continue
    const {slot,serial,merit,leaders,rescues,stands,victories=0,escorts=0}=u
    if(b.journey?.legion.tested(u)){
      rows.push([slot,serial,merit,leaders,rescues,stands,victories,escorts,true])
      continue
    }
    rows.push(leaders||rescues||stands||victories||escorts ?
      [slot,serial,merit,leaders,rescues,stands,victories,escorts] : [slot,serial,merit])
  }
  return rows
}

// Same radius and qualifying victories as a companion's field promotion.
// This counter records shared victories, never extra merit or rewards.
export function recordVictory(b:Basin, place:Vec) {
  const victor=b.game.kingdoms==='war'?b.game.nearestHero(0,place):undefined
  for (const u of b.units(0)) {
    if (!soldier(u) || u.captive || u.duty || u.recovering) continue
    const h=b.game.armyLeader(0,u), body=h.slot===u.slot?h:u
    if ((!victor||h===victor) && body.hp && dist2(body,place)<=425**2) u.victories=(u.victories??0)+1
  }
}
