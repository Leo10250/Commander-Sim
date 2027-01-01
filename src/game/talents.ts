import { STAMINA, type Fighter } from './model'
import { maxHealth } from './vitals'

export const branches = ['blade','guard','wind','banner'] as const
export type Branch = typeof branches[number]
export type Learn = { type:'talent'; round:number; branch:Branch; from:number }
export const branchLimit = 4
export const killsPerDeed = 4
export const levelPower = 18
export const weaponScale = (rank: number) => 1 + rank * levelPower / 100

// Each digit is a path depth from 0 to 4. A skipped prerequisite cannot
// be represented. The fighter keeps the allocation through a body swap.
const unit = { blade:1, guard:5, wind:25, banner:125 }
type Build = Pick<Fighter,'talents'|'growth'>
export function talentRank(h: Build, branch: Branch) {
  return h.growth === undefined || !h.talents ? 0 : Math.floor(h.talents / unit[branch]) % 5
}
export const pointsLeft = (h: Build) =>
  (h.growth ?? 0) - branches.reduce((n, branch) => n + talentRank(h, branch), 0)

export function validBuild(h: Build) {
  return h.talents === undefined || h.growth !== undefined &&
    Number.isInteger(h.talents) && h.talents > 0 && h.talents < 625 && pointsLeft(h) >= 0
}

export function canLearn(h: Fighter, order: Learn) {
  return order.type === 'talent' && branches.includes(order.branch) && order.from === (h.talents ?? 0) &&
    h.growth !== undefined && h.hp > 0 && !h.back && h.slot === -1 && validBuild(h) &&
    pointsLeft(h) > 0 && talentRank(h, order.branch) < branchLimit
}

export function learn(h: Fighter, order: Learn) {
  // A double click, delayed packet or replay belongs to the previous build.
  if (!canLearn(h, order)) return false
  h.talents = order.from + unit[order.branch]
  return true
}

// A borrowed soldier never inherits commander perks, even with points spent.
export const activeRank = (h: Build & Pick<Fighter,'back'>, b: Branch) => h.back ? 0 : talentRank(h, b)
export const dashCost = (h: Fighter) => activeRank(h,'wind') >= 2 ? 15 : STAMINA.dash
export const hornCharge = (h: Fighter) => activeRank(h,'banner') >= 1 ? 11 : 7
export const hornAid = (h: Fighter) => activeRank(h,'banner') >= 3 ? 24 : 0
export const hornHeal = (h: Fighter) => activeRank(h,'banner') >= 2 ? Math.round(maxHealth(h) * .2) : 0
export const parryHeal = (h: Fighter) => activeRank(h,'guard') >= 3 ? Math.round(maxHealth(h) * .1) : 0
export function protection(h: Fighter, hp = h.hp) {
  const depth = activeRank(h,'guard')
  return depth >= 4 && hp <= maxHealth(h) * .4 ? .5 : depth >= 1 ? .82 : 1
}
