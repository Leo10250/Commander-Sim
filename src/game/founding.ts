// Kinds describe the recruit who will stand for a tradition. The council
// uses deeds alone, even when a workshop teaches that very same recruit.
export const foundingDeeds = ['orcHunter', 'healer', 'wolfRider', 'fireDrake'] as const
export type Tradition = typeof foundingDeeds[number] | 'pike' | 'graveKnight'
export type Founding = {
  flag?: import('./flagDesign').FlagDesign
  /** The choice follows the realm, including an oath made before its first council. */
  undying?: true
  deeds: Partial<Record<Tradition, {at:number;town?:number}>>
  progress: number
  blocked?: 'danger' | 'occupied' | 'road'
  full: boolean
  fort?: number
}

export function traditions(v:Founding): Tradition[] {
  if (v.undying) return ['graveKnight']
  const available = foundingDeeds.filter(kind=>v.deeds[kind])
  return available.length ? available : ['pike']
}
