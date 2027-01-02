import { FAMILIES, PATHS, TECHNIQUES, family, type Family, type Lineage, type Path, type TeamView } from './content'

const keys: readonly Lineage[] = [...FAMILIES, ...PATHS, ...TECHNIQUES]
export const isLineage = (k: unknown): k is Lineage => keys.includes(k as Lineage)

// A choice belongs to the whole army. A late player can fill in the
// previous eras in order. The three sets of keys are disjoint, so replaying
// one confirmed choice cannot spend a later decision.
export function lineageOptions(t: TeamView): readonly Lineage[] {
  if (t.phase >= t.era) return []
  if (t.phase === 0 && !t.primary) return FAMILIES
  if (!t.primary) return []
  if (t.phase === 1 && !t.path) return PATHS.filter(p => family(p) === t.primary)
  if (t.phase === 2 && t.path && !t.secondary) return TECHNIQUES.filter((_, i) => FAMILIES[i] !== t.primary)
  return []
}

export function adopt(t: TeamView, choice: Lineage, tick: number) {
  if (!lineageOptions(t).includes(choice)) return false
  if (t.phase === 0) t.primary = choice as Family
  else if (t.phase === 1) t.path = choice as Path
  else t.secondary = FAMILIES[TECHNIQUES.findIndex(k => k === choice)]
  t.phase++
  t.chosenAt = tick
  return true
}
