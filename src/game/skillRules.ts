import { CD, LIGHT_VS_ARMOR, type Fighter, type Strike } from './model'
import { TYPES, type TeamView, type Armor } from './content'
import { attackShape } from './weapons'
import { adventurePower, roadPower } from './roadCombat'
import { activeRank, weaponScale } from './talents'

/** Values shared by hit resolution, timers, animation and descriptions. */
export const RANKS = [32, 100, 240] as const
export const ADVENTURE_RANKS = [2, 4, 7, 10, 13, 16, 20, 24, 28, 33, 38] as const
export const maxDeeds = ADVENTURE_RANKS[ADVENTURE_RANKS.length - 1]
export function adventureRank(total: number) {
  let rank = 0
  while (rank < ADVENTURE_RANKS.length && total >= ADVENTURE_RANKS[rank]) rank++
  return rank
}
type Rank = Pick<TeamView, 'adventurer' | 'mastery'>
export const canEcho = (t: Rank) => t.mastery >= (t.adventurer ? 3 : 2)
export const canRallyStrike = (t: Rank) => t.mastery >= (t.adventurer ? 4 : 3)
export const canWhirlwind = canRallyStrike
export function earnedRank(renown: number) {
  let rank = 0
  while (rank < RANKS.length && renown >= RANKS[rank]) rank++
  return rank
}
export const SKILLS = {
  styleRest: 5,
  rallyScale: 1.25,
  rallyPower: 0.5,
  riposteTime: 1.5,
  ripostePush: 24,
  echoTicks: 60,
  slashReach: 63,
  slashPower: 27,
  whirlwindReach: 94,
  whirlwindPower: 42,
  dodgeTime: 0.18,
  evade: 0.22,
  parryLock: 0.45,
  counterGrace: 0.15,
  guardLimit: 20,
  guardWindow: 0.25,
  bashStun: 0.65,
  rushSteps: 15,
  rushStep: 12,
  hornDuration: 6,
  hornHeal: 11,
  hornRadius: 250,
  wardRadius: 85,
  wardTime: 1.9,
  wardHero: 0.62,
  wardTroop: 0.67,
  rageTime: 3,
  rageHeal: 38,
  ragePower: 1.2,
  trapRadius: 58,
  trapTime: 12,
  trapPower: 35,
  deviceRadius: 143,
  deviceTime: 8,
  emitterReach: 270,
  emitterWidth: 32,
  relicRadius: 114,
  stolenWind: 0.78,
  stolenPower: 78,
  trapStun: 1.6,
} as const
export function styleBlock(h: Fighter, t: TeamView, tick: number) {
  if (!h.hp || h.back > 0 || h.slot !== -1) return 'commander'
  if (!canEcho(t)) return 'rank'
  if (h.act !== 'idle') return 'busy'
  if ((t.styleAt ?? 0) > tick) return 'combat'
}

export type Skill = 'attack' | 'block' | keyof typeof CD
export function cooldown(id: Skill, h: Fighter, t?: Pick<TeamView,'plan'>) {
  const assassin = !h.back && t?.plan.specialty === 'assassin'
  switch (id) {
    case 'dash':
      return (assassin ? 0.24 : CD.dash) * (activeRank(h,'wind') >= 3 ? .7 : 1)
    case 'bash':
      return CD.bash * (assassin ? 0.76 : 1) * (activeRank(h,'guard') >= 2 ? .6 : 1)
    case 'rush':
      return CD.rush * (activeRank(h,'wind') >= 3 ? .55 : 1)
    case 'horn':
      return CD.horn * (activeRank(h,'banner') >= 4 ? .6 : 1)
    case 'block':
      return SKILLS.parryLock
    default:
      return 0
  }
}
export const hornInterval = (t: Pick<TeamView,'plan'>) => (t.plan.specialty === 'warlord' ? 0.56 : 0.68)
export const armoring = (armor?: Armor) => (armor === 'plate' ? 0.8 : armor === 'lightArmor' ? 1.13 : 1)
export const recoverRate = (armor?: Armor) => (armor === 'plate' ? 1.22 : armor === 'lightArmor' ? 0.82 : 1)
export function recovery(h: Fighter, move: Strike, t?: Pick<TeamView,'plan'>) {
  const swift = (move === 'light' || move === 'heavy') && activeRank(h,'blade') >= 2
  return attackShape(h, move).recovery * recoverRate(h.back ? undefined : t?.plan.armor) * (swift ? .78 : 1)
}
export function strikePower(h: Fighter, move: Strike, t: Pick<TeamView,'mastery'|'adventurer'|'plan'|'rageUntil'> | undefined, tick: number, opening = false) {
  const spec = attackShape(h, move)
  if (!t) return move === 'light' ? LIGHT_VS_ARMOR : spec.damage
  let power = spec.damage
  if (!h.back) {
    if (opening && h.side === 0) power *= t.adventurer ? adventurePower : roadPower(t.mastery)
    if (h.growth !== undefined) {
      power *= weaponScale(h.growth)
      const blade = activeRank(h,'blade')
      if ((move === 'light' || move === 'heavy') && blade >= 1) power *= 1.25
      if (move === 'heavy' && blade >= 4) power *= 1.6
      if (move === 'bash' && activeRank(h,'guard') >= 2) power *= 2
      if (h.buff > 0 && activeRank(h,'banner') >= 4) power *= 1.5
    }
    if (move === 'bash' && t.plan.specialty === 'guardian') power *= 1.6
    if (move === 'heavy' && t.rageUntil > tick) power *= SKILLS.ragePower
  }
  return Math.round(power)
}
export function dashStats(h: Fighter, spin: boolean) {
  const tempest = activeRank(h,'wind') >= 4
  const scale = !h.back && h.growth !== undefined ? weaponScale(h.growth) : 1
  return {
    reach: Math.round((spin ? SKILLS.whirlwindReach : SKILLS.slashReach) * (tempest ? 1.5 : 1)),
    power: Math.round((spin ? SKILLS.whirlwindPower : SKILLS.slashPower) * scale * (tempest ? 1.6 : 1)),
  }
}
/** Raw damage against each target before armor, cover and guard. */
export const duelPower = (power: number) => Math.round(power * 0.56)
export const splashTroop = (power: number) => power * 0.74
export const splashShellHero = (power: number) => Math.round(power * 2.4)
export const splashHero = (power: number) => Math.round(power * 1.77)
export const splashBuilding = (power: number) => power * 2
export function structureFactor(h: Fighter, shot: boolean) {
  return !h.back && h.weapon === 'hammer' ? 1.65 : shot ? 0.46 : 1
}
export function hitLimit(h: Fighter, move: Strike) {
  return move === 'light'
    ? attackShape(h, move).lane || (h.kind && TYPES[h.kind].attack === 'ram')
      ? 1
      : h.weapon === 'greatsword'
        ? 4
        : 2
    : move === 'heavy'
      ? 9
      : 6
}
