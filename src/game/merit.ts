import { TYPES, type Kind } from './content'

// One bounded, lifetime tier, shared by the simulation and both roster views.
// No changes to maximum HP: promotion and retraining cannot heal a wound.
export const meritTiers = [
  { merit: 0, power: 0, protection: 0 },
  { merit: 4, power: 10, protection: 5 },
  { merit: 10, power: 20, protection: 10 },
] as const
export const seniority = ({merit=0}:{merit?:number}) =>
  merit >= meritTiers[2].merit ? 2 : merit >= meritTiers[1].merit ? 1 : 0

type Soldier = {kind:Kind; merit?:number}
const tier = (u:Soldier) => meritTiers[TYPES[u.kind].major ? 0 : seniority(u)]
export const servicePower = (u:Soldier) => 1 + tier(u).power / 100
export const serviceDefense = (u:Soldier) => 1 - tier(u).protection / 100
