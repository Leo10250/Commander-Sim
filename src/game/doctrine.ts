import type { Infantry } from './army'
import type { Basin } from './basin'
import { LEGEND_TROOP, TYPES, type Family, type Kind, type Path, type TeamView } from './content'
import { workingTech } from './map'
import { settlementRank } from './kingdom'
import { activity } from './activity'
import type { Frame, Side } from './model'

// Fractions within a generation. Keeping the family and branch pools
// separate prevents one or two token specialists satisfying a late target.
type Mix = readonly (readonly [Kind, number])[]
export const households: Record<Family, Mix> = {
  industry: [
    ['knight', 0.54],
    ['rifle', 0.46],
  ],
  arcane: [
    ['mage', 0.72],
    ['healer', 0.28],
  ],
  savage: [
    ['orc', 0.47],
    ['thrower', 0.34],
    ['beast', 0.19],
  ],
}
export const formations: Record<Path, Mix> = {
  modern: [
    ['armored', 0.47],
    ['gunner', 0.22],
    ['outrider', 0.13],
    ['medic', 0.09],
    ['artillery', 0.09],
  ],
  alien: [
    ['alienGuard', 0.4],
    ['laser', 0.24],
    ['aegisDrone', 0.09],
    ['interceptor', 0.12],
    ['repairDrone', 0.07],
    ['plasma', 0.08],
  ],
  magic: [
    ['spellblade', 0.36],
    ['warder', 0.26],
    ['veilKnife', 0.16],
    ['tempest', 0.1],
    ['siegeMage', 0.12],
  ],
  mythic: [
    ['drakeGuard', 0.42],
    ['fireBow', 0.19],
    ['drakeKnight', 0.15],
    ['scout', 0.12],
    ['priest', 0.045],
    ['fireDrake', 0.075],
  ],
  horde: [
    ['furyAxe', 0.37],
    ['orcHunter', 0.31],
    ['wolfRider', 0.13],
    ['swarm', 0.045],
    ['shaman', 0.065],
    ['demolisher', 0.08],
  ],
  monster: [
    ['mutant', 0.33],
    ['spitter', 0.29],
    ['giant', 0.1],
    ['ravager', 0.11],
    ['regenerator', 0.09],
    ['behemoth', 0.08],
  ],
}
const familyKinds = new Set(
  Object.values(households)
    .flat()
    .map(([k]) => k),
)
const branchKinds = new Set(
  Object.values(formations)
    .flat()
    .map(([k]) => k),
)
export function generation(k: Kind) {
  return branchKinds.has(k) ? 2 : familyKinds.has(k) ? 1 : 0
}
export function service(team: TeamView, tech: number) {
  if (!tech || !team.primary) return 0
  // A branch scales up again in era IV, even before a technique is chosen.
  if (tech === 1 || !team.path) return 1
  return team.era >= 3 ? 3 : 2
}
export const modernization = [0, 0.35, 0.65, 0.85] as const
export const graduated = [0, 0, 0.42, 0.63] as const
export { seniority } from './merit'
export const protectedSlot = (t: TeamView, i: number) => t.assetSlot === i || t.major === i
export function census(f: Frame, s: Side) {
  const v = f.basin!,
    team = v.teams[s],
    hero = f.heroes[s]
  // Separate kingdoms share the binary roster, but each frame names
  // the living slots of the company controlled by its recipient.
  const company = s === 0 && v.journey?.realms ? v.journey.company : undefined
  const counts = new Map<Kind, number>()
  let total = 0,
    armed = 0,
    branch = 0,
    unavailable = 0,
    veterans = 0
  for (let n = 0; n < (company?.length ?? f.armies[s].length); n++) {
    const i = company ? company[n] : n
    const u = f.armies[s][i],
      controlled = hero.slot === i && hero.hp > 0
    if ((!u.hp && !controlled) || !u.kind || protectedSlot(team, i) || TYPES[u.kind].major) continue
    total++
    counts.set(u.kind, (counts.get(u.kind) ?? 0) + 1)
    const gen = generation(u.kind)
    if (gen) armed++
    if (gen === 2) branch++
    if (u.veteran) veterans++
    if (u.busy || u.group || controlled || i === team.crew || (team.pin && TYPES[u.kind].job === 'support'))
      unavailable++
  }
  const stage = service(team, workingTech(v, s))
  return {
    total,
    armed,
    branch,
    counts,
    veterans,
    unavailable,
    stage,
    goal: Math.round((total - (team.legend ? counts.get(LEGEND_TROOP[team.legend.id]) ?? 0 : 0)) * modernization[stage]),
  }
}

// Largest remainders preserve the actual living headcount at all sizes.
// A range transfers seven percent of the roster from melee roles into bows
// or their successors. It cannot turn an archer into a rifle before the forge.
export function doctrine(t: TeamView, tech: number, n: number, range: boolean) {
  const goal = new Map<Kind, number>()
  const stage = service(t, tech)
  const trained = Math.round(n * modernization[stage])
  const advanced = Math.round(n * graduated[stage])
  const family = trained - advanced
  const add = (pool: Mix, count: number) => {
    if (!count) return
    let left = count
    const rows = pool.map(([k, w]) => {
      const c = Math.floor(count * w)
      goal.set(k, c)
      left -= c
      return { k, remainder: count * w - c }
    })
    rows.sort((a, b) => b.remainder - a.remainder)
    for (let i = 0; i < left; i++) {
      const k = rows[i % rows.length].k
      goal.set(k, goal.get(k)! + 1)
    }
  }
  if (t.path) add(formations[t.path], advanced)
  if (t.primary) add(households[t.primary], family)
  const universal = n - trained
  const remaining: Mix =
    t.era >= 2
      ? [
          ['archer', 0.25],
          ['builder', 0.075],
          ['pike', 0.13],
          ['shield', 0.13],
          ['ram', 0.055],
          ['catapult', 0.035],
          ['cavalry', 0.105],
          ['horseBow', 0.075],
          ['warrior', 0.145],
        ]
      : [
          ['archer', 0.2],
          ['builder', 0.045],
          ['pike', 0.12],
          ['shield', 0.15],
          ['warrior', 0.485],
        ]
  const common = remaining.map(([k, w]) => [k, w] as [Kind, number])
  if (t.era === 1 && trained) {
    // Preserve the early 20% archery forecast through the first choice.
    const diff = Math.min(common.at(-1)![1], (0.2 * n) / Math.max(1, universal) - common[0][1])
    common[0][1] += diff
    common.at(-1)![1] -= diff
  }
  add(common, universal)
  if (range) {
    const shift = Math.round(n * 0.07)
    for (let i = 0; i < shift; i++) {
      const pairs = [...goal].filter(([k, c]) => TYPES[k].job === 'line' && c > 0).sort((a, b) => b[1] - a[1])
      const from = pairs[0]
      if (!from) break
      const gen = generation(from[0])
      // Some families get their first ranged line at the branch. Prefer a
      // switch within the same generation, so a range never dilutes identity.
      const target = (g: number) =>
        [...goal.keys()].find(
          (k) =>
            generation(k) === g && TYPES[k].job === 'support' && TYPES[k].attack !== 'shell' && !TYPES[k].air,
        )
      const src =
        t.era === 1 && goal.get('warrior')
          ? 'warrior'
          : target(gen)
            ? from[0]
            : pairs.find(([k]) => target(generation(k)))?.[0]
      if (!src) break
      const dst = target(generation(src))!
      goal.set(src, goal.get(src)! - 1)
      goal.set(dst, goal.get(dst)! + 1)
    }
  }
  // The untrained pool contains warriors, hunters and axe fighters.
  goal.delete('warrior')
  return goal
}

function affinity(a: Kind, b: Kind) {
  const x = TYPES[a],
    y = TYPES[b]
  return (
    (x.attack === y.attack ? 6 : 0) +
    (x.job === y.job ? 5 : 0) +
    (x.reach >= 100 === y.reach >= 100 ? 3 : 0) +
    (x.air === y.air ? 1 : 0)
  )
}

export function graduate(b: Basin, s: Side, candidates: Infantry[], onChoice = false) {
  const t = b.teams[s],
    h = b.game.heroes[s],
    existing = new Map<Kind, number>()
  const tech = b.tech[s], realms = s ? undefined : b.realms
  let total = 0,
    armed = 0
  for (const u of b.units(s)) {
    if (realms && !realms.mine(u)) continue
    if ((!t.legend || u.kind !== LEGEND_TROOP[t.legend.id]) &&
        (u.hp || (h.slot === u.slot && h.hp)) && !protectedSlot(t, u.slot) && !TYPES[u.kind].major) {
      existing.set(u.kind, (existing.get(u.kind) ?? 0) + 1)
      total++
      if (generation(u.kind)) armed++
    }
  }
  // Avoid changing the last field soldier's body simply to hit a percentage.
  if (total < 3) return
  const plan = doctrine(t, tech, total, b.has(s, 'training'))
  // Siege tools arrive alongside walls. A secure town can maintain a
  // second ram. Convert available infantry, never conjure extra soldiers.
  const fieldRams = b.game.growth && t.era >= 1 && total >= 8
  if (fieldRams) {
    const town = b.sites.some((site, i) => site.owner === s && !site.contested && settlementRank(site) >= 2 &&
      (!realms || realms.siteOwner(i) === b.game.seatId) && activity(site.evacuation, b.game.tick) === 'productive')
    const needed = (town ? 2 : 1) - (plan.get('ram') ?? 0)
    let spare = total - [...plan.values()].reduce((sum, n) => sum + n, 0)
    for (let i = 0; i < needed; i++) {
      if (spare > 0) spare--
      else {
        const basic = (['builder', 'pike', 'shield', 'cavalry'] as const).find(k => plan.get(k))
        if (!basic) break
        plan.set(basic, plan.get(basic)! - 1)
      }
      plan.set('ram', (plan.get('ram') ?? 0) + 1)
    }
  }
  const target = Math.round(total * modernization[service(t, tech)])
  // Equipment goals use actual survivors. The training budget follows first
  // arrivals even after losses or a training ground outage.
  const count = onChoice ? candidates.length : Math.max(1, Math.ceil(b.cohort(s) / 80))
  // The foundries pay for the rival's heavy infantry on draft day. A
  // routine drill must preserve those knights and cannot mint free ones.
  const foundries = s === 1 && b.journey?.conquest?.rival
  const forged = (kind:Kind) => foundries && (kind==='knight'||kind==='armored')
  const available = candidates.filter((u) => !forged(u.kind) && !u.swing && (onChoice || u.wait < 0.6) && u.slot !== t.crew && u.retiring <= 0)
  for (let n = 0; n < count; n++) {
    const deficit = Array.from(plan, ([role, want]) => ({
      role,
      want,
      missing: want - (existing.get(role) ?? 0),
    }))
      .filter((d) => !forged(d.role) && d.missing > 0 && (!onChoice || generation(d.role) > 0))
      .sort((a, c) => {
        const score = (d: typeof a) =>
          (fieldRams && d.role === 'ram' ? 8 : 0) +
          (d.role === 'archer' && !t.firstBow ? 10 : 0) +
          generation(d.role) +
          d.missing / d.want +
          0.005 * d.missing
        return score(c) - score(a)
      })
    let chosen = false
    for (const { role } of deficit) {
      let index = -1,
        best = -Infinity
      for (const [i, u] of available.entries()) {
        if (u.kind === role || generation(u.kind) > generation(role) || TYPES[u.kind].major) continue
        if (fieldRams && role === 'ram' && u.guard) continue
        if (generation(u.kind) && !plan.has(u.kind)) continue
        if (armed >= target && !generation(u.kind) && generation(role)) continue
        if ((existing.get(u.kind) ?? 0) <= (plan.get(u.kind) ?? 0)) continue
        const value =
          affinity(u.kind, role) +
          (u.trained ? 0 : 1) +
          (generation(u.kind) === 1 && generation(role) === 2 ? 19 : 0)
        if (value > best) {
          index = i
          best = value
        }
      }
      if (index < 0) continue
      const [u] = available.splice(index, 1)
      existing.set(u.kind, existing.get(u.kind)! - 1)
      if (!generation(u.kind) && generation(role)) armed++
      b.train(u, role)
      existing.set(role, (existing.get(role) ?? 0) + 1)
      chosen = true
      break
    }
    if (!chosen) break
  }
}
