import { HERO_HP, type Fighter } from './model'

export const healthCap = (mastery: number) => 320 + 40 * mastery
export const staminaCap = (mastery: number) => 100 + 25 * Math.floor((mastery + 1) / 3)

export const maxHealth = (h: Fighter) => h.growth === undefined ? HERO_HP : healthCap(h.growth)
export const maxStamina = (h: Fighter) => h.growth === undefined || h.slot >= 0 ? 100 : staminaCap(h.growth)
export const fieldHealth = (h: Fighter) => maxHealth(h) / 2

// Healing values were tuned against the original hero pool. Keep the same
// fraction of a bar per aid or second, and leave non-hero healing untouched.
export const healAmount = (h: Fighter, base: number) =>
  h.growth === undefined ? base : Math.round(base * maxHealth(h) / HERO_HP)

/** Apply one heal and return what the player actually received. */
export function healHero(h: Fighter, base: number, cap = maxHealth(h)) {
  if (!h.hp || h.back || h.hp >= cap) return 0
  const gain = Math.min(healAmount(h, base), cap - h.hp)
  h.hp += gain
  return gain
}
