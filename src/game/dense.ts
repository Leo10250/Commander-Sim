import type { BasinView, Structure, Mob, Zone, Bite, Loot } from './content'
import { RELEASE_LIMIT, type Summary, type Effect, type Release } from './model.ts'

// Repeated records dominate busy siege frames. Use positional rows above
// a density threshold. The schema stays local, never read field names or
// limits from a peer. Required numbers, booleans etc still pass through
// the same full validator after expansion.
const buildings = [
  'x',
  'y',
  'kind',
  'owner',
  'site',
  'hp',
  'max',
  'progress',
  'down',
  'worker',
  'upgrade',
  'serial',
  'span',
  'tier',
  'work',
  'beds',
  'stalled',
  'vacant',
] as const satisfies readonly (keyof Structure)[]
const mobs = [
  'x',
  'y',
  'id',
  'kind',
  'hp',
  'max',
  'dir',
  'hit',
  'mark',
] as const satisfies readonly (keyof Mob)[]
const zones = [
  'x',
  'y',
  'tx',
  'ty',
  'kind',
  'owner',
  'source',
  'radius',
  'left',
  'total',
  'brake',
  'trail',
  'player',
] as const satisfies readonly (keyof Zone)[]
const bites = ['side', 'slot', 'by', 'left'] as const satisfies readonly (keyof Bite)[]
const loot = [
  'x',
  'y',
  'kind',
  'owner',
  'progress',
  'worker',
  'id',
  'expires',
  'offer',
] as const satisfies readonly (keyof Loot)[]
const fx = ['x', 'y', 'dir', 'side', 'amount', 'kind'] as const satisfies readonly (keyof Effect)[]
const releases = ['x', 'y', 'dir', 'endX', 'endY', 'side', 'slot', 'serial', 'round', 'tick', 'seq', 'variant', 'outcome', 'amount', 'kind', 'radius', 'arc', 'through','secondary'] as const satisfies readonly (keyof Release)[]
const dict = { buildings, mobs, zones, bites, loot, fx, releases }
type AssertComplete<T extends true> = T
type AccountedFor<T, K extends keyof typeof dict> =
  Exclude<keyof T, (typeof dict)[K][number]> extends never ? true : false
export type SchemaComplete = AssertComplete<
  | AccountedFor<Structure, 'buildings'>
  | AccountedFor<Mob, 'mobs'>
  | AccountedFor<Zone, 'zones'>
  | AccountedFor<Bite, 'bites'>
  | AccountedFor<Loot, 'loot'>
  | AccountedFor<Release, 'releases'>
  | AccountedFor<Effect, 'fx'>
>

function rows<T>(items: T[], keys: readonly (keyof T)[]) {
  return items.map((item) => {
    const row = keys.map((k) => item[k])
    while (row.length && row[row.length - 1] === undefined) row.pop()
    return row
  })
}
function read<T>(items: unknown, keys: readonly (keyof T)[], max: number, required = keys.length) {
  if (!Array.isArray(items) || items.length > max) throw new Error('Bad frame')
  return items.map((cells) => {
    if (!Array.isArray(cells) || cells.length < required || cells.length > keys.length)
      throw new Error('Bad frame')
    const obj = {} as T
    for (let j = 0; j < cells.length; j++) if (j < required || cells[j] !== null) obj[keys[j]] = cells[j]
    return obj
  })
}
export function compact(s: Summary) {
  const b = s.basin
  if (
    !b ||
    b.creatures.length * 112 +
      b.buildings.length * 158 +
      b.zones.length * 141 +
      b.bites.length * 44 +
      b.loot.length * 102 +
      s.releases.length * 246 +
      s.fx.length * 83 <
      22500
  )
    return s
  return {
    ...s,
    rows: 1,
    fx: rows(s.fx, fx),
    releases: rows(s.releases, releases),
    basin: {
      ...b,
      buildings: rows(b.buildings, buildings),
      creatures: rows(b.creatures, mobs),
      zones: rows(b.zones, zones),
      bites: rows(b.bites, bites),
      loot: rows(b.loot, loot),
    },
  }
}
export function expand<T extends Summary>(s: T & { rows?: number }): T {
  if (s?.rows === undefined) return s
  const b: BasinView | undefined = s.basin
  if (s.rows !== 1 || !b) throw new Error('Bad frame')
  s.releases = read<Release>(s.releases, releases, RELEASE_LIMIT, 14)
  s.fx = read<Effect>(s.fx, fx, 96)
  b.buildings = read<Structure>(b.buildings, buildings, 160, 11)
  b.creatures = read<Mob>(b.creatures, mobs, 300)
  b.zones = read<Zone>(b.zones, zones, 64, 10)
  b.bites = read<Bite>(b.bites, bites, 120)
  b.loot = read<Loot>(b.loot, loot, 50, 8)
  delete s.rows
  return s
}
