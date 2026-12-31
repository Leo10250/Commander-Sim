import { CD, LIGHT_VS_ARMOR, type Fighter, type Strike } from './model'
import { TYPES, type TeamView, type Armor } from './content'
import { attackShape } from './weapons'
import { adventurePower, roadPower } from './roadCombat'

/** Values shared by hit resolution, timers, animation and descriptions. */
export const RANKS = [32, 100, 240] as const
export const ADVENTURE_RANKS = [2, 4, 7, 10] as const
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
      return assassin ? 0.24 : CD.dash
    case 'bash':
      return CD.bash * (assassin ? 0.76 : 1)
    case 'rush':
      return CD.rush
    case 'horn':
      return CD.horn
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
  return attackShape(h, move).recovery * recoverRate(h.back ? undefined : t?.plan.armor)
}
export function strikePower(h: Fighter, move: Strike, t: Pick<TeamView,'mastery'|'adventurer'|'plan'|'rageUntil'> | undefined, tick: number, opening = false) {
  const spec = attackShape(h, move)
  if (!t) return move === 'light' ? LIGHT_VS_ARMOR : spec.damage
  let power = spec.damage
  if (!h.back) {
    if (opening && h.side === 0) power *= t.adventurer ? adventurePower : roadPower(t.mastery)
    if (move === 'bash' && t.plan.specialty === 'guardian') power *= 1.6
    if (move === 'heavy' && t.rageUntil > tick) power *= SKILLS.ragePower
  }
  return Math.round(power)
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
