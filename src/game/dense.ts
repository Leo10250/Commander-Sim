import { BEASTS } from './content.ts'
import type { BasinView, Structure, Mob, Zone, Bite, Loot, Site } from './content'
import { RELEASE_LIMIT, type Summary, type Effect, type Release } from './model.ts'

// Repeated records dominate busy siege frames. Use positional rows above
// a density threshold. The schema stays local, never read field names or
// limits from a peer. Required numbers, booleans etc still pass through
// the same full validator after expansion.
type ConditionKeys = 'scar' | 'clear' | 'outage' | 'stalled' | 'vacant'
type PackedPost = Omit<Structure, ConditionKeys> & { status?: number }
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
  'status',
  'work',
  'beds',
  'districtRepair',
] as const satisfies readonly (keyof PackedPost)[]

// Only present conditions consume bytes on ordinary dense rows. Lock
// timers are broadcast in tenths, exactly as displayed on a sparse frame.
// The original values and validators remain the same at both clients.
function status(p: Structure) {
  const clear = Math.round(10 * (p.clear ?? 0)),
    outage = Math.round(10 * (p.outage ?? 0))
  const flags = Number(!!p.scar) + 2 * Number(!!p.vacant) + (p.stalled === undefined ? 0 : p.stalled ? 4 : 8)
  if (clear > 120 || outage > 200 || clear < 0 || outage < 0) throw new Error('Bad frame')
  return flags | (clear << 4) | (outage << 11) || undefined
}
function packPosts(items: Structure[]) {
  return items.map((p) => {
    const cells = [
      p.x,
      p.y,
      p.kind,
      p.owner,
      p.site,
      p.hp,
      p.max,
      p.progress,
      p.down,
      p.worker,
      p.upgrade,
      p.serial,
      p.span,
      p.tier,
      status(p),
      p.work,
      p.beds,
      p.districtRepair,
    ]
    while (cells.length && cells[cells.length - 1] === undefined) cells.pop()
    return cells
  })
}
function unpackPosts(items: unknown): Structure[] {
  return read<PackedPost>(items, buildings, 160, 11).map((cell) => {
    const bits = cell.status
    const p: Structure = cell
    if (bits === undefined) return p
    if (!Number.isInteger(bits) || bits < 1 || bits >= 1 << 19 || (bits & 12) === 12)
      throw new Error('Bad frame')
    delete cell.status
    if (bits & 1) p.scar = true
    if (bits & 2) p.vacant = true
    if (bits & 12) p.stalled = !!(bits & 4)
    const clear = (bits >> 4) & 127,
      outage = bits >> 11
    if (clear) p.clear = clear / 10
    if (outage) p.outage = outage / 10
    return p
  })
}
// The same ten flags occur in every army snapshot. Keep their complete
// receipts and alarms even when the rest of the frame is small.
const sites = [
  'x',
  'y',
  'name',
  'owner',
  'raising',
  'progress',
  'contested',
  'spent',
  'guarded',
  'inside',
  'raisedAt',
  'evacuation',
  'rescue',
  'prosperity',
] as const satisfies readonly (keyof Site)[]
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
  'openUntil',
  'jointUntil',
  'militia', 'undead', 'citadel', 'hardware', 'divinity', 'hybrid',
  'cityGuard', 'cityRaid', 'citySwing', 'cityPatrol',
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
  'captain',
] as const satisfies readonly (keyof Zone)[]
const bites = ['side', 'slot', 'by', 'left', 'bell'] as const satisfies readonly (keyof Bite)[]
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
  'personal',
] as const satisfies readonly (keyof Loot)[]
const fx = ['x', 'y', 'dir', 'side', 'amount', 'kind', 'moment'] as const satisfies readonly (keyof Effect)[]
const releases = [
  'x',
  'y',
  'dir',
  'endX',
  'endY',
  'side',
  'slot',
  'serial',
  'round',
  'tick',
  'seq',
  'variant',
  'outcome',
  'amount',
  'kind',
  'radius',
  'arc',
  'through',
  'secondary',
  'technique',
  'riposte',
] as const satisfies readonly (keyof Release)[]
type WildState = NonNullable<BasinView['wilderness']>[number]
const wilderness = ['guards','owner','progress','claim','at','trained'] as const satisfies readonly (keyof WildState)[]
const dict = { sites, buildings, mobs, zones, bites, loot, fx, releases, wilderness }
type AssertComplete<T extends true> = T
type AccountedFor<T, K extends keyof typeof dict> =
  Exclude<keyof T, (typeof dict)[K][number]> extends never ? true : false
export type SchemaComplete = AssertComplete<
  | AccountedFor<WildState, 'wilderness'>
  | AccountedFor<Site, 'sites'>
  | AccountedFor<PackedPost, 'buildings'>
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
// Repeated full creature names cost up to 2.7 KiB in the siege fixture.
// Keep all coordinates and health values intact. Use the same fixed, local
// content table on each side and reject out-of-range indices on receipt.
const creatureColumn = mobs.indexOf('kind')
function packCreatures(items: Mob[]) {
  const table = rows(items, mobs)
  for (let i = 0; i < table.length; i++) table[i][creatureColumn] = BEASTS.indexOf(items[i].kind)
  return table
}

function unpackCreatures(items: unknown) {
  const list = read<Mob>(items, mobs, 400, 9)
  for (const m of list) {
    const id: unknown = m.kind
    if (typeof id !== 'number' || !Number.isInteger(id) || !BEASTS[id]) throw new Error('Bad frame')
    m.kind = BEASTS[id]
  }
  return list
}

export function compact(s: Summary) {
  const b = s.basin
  if (!b) return s
  const flags = rows(b.sites, sites)
  const wild = b.wilderness && rows(b.wilderness, wilderness)
  if (
    b.buildings.length < 36 &&
    b.creatures.length * 112 +
      b.buildings.length * 158 +
      b.zones.length * 141 +
      b.bites.length * 44 +
      b.loot.length * 102 +
      s.releases.length * 246 +
      s.fx.length * 83 <
      22500
  )
    return { ...s, rows: 1, basin: { ...b, sites: flags, wilderness:wild } }
  return {
    ...s,
    rows: 2,
    fx: rows(s.fx, fx),
    releases: rows(s.releases, releases),
    basin: {
      ...b,
      sites: flags,
      wilderness:wild,
      buildings: packPosts(b.buildings),
      creatures: packCreatures(b.creatures),
      zones: rows(b.zones, zones),
      bites: rows(b.bites, bites),
      loot: rows(b.loot, loot),
    },
  }
}
export function expand<T extends Summary>(s: T & { rows?: number }): T {
  if (s?.rows === undefined) return s
  const b: BasinView | undefined = s.basin
  if (!b || (s.rows !== 1 && s.rows !== 2)) throw new Error('Bad frame')
  b.sites = read<Site>(b.sites, sites, 10, 8)
  if (b.wilderness !== undefined) b.wilderness = read<WildState>(b.wilderness, wilderness, 50)
  if (s.rows === 1) {
    delete s.rows
    return s
  }
  s.releases = read<Release>(s.releases, releases, RELEASE_LIMIT, 14)
  s.fx = read<Effect>(s.fx, fx, 96, 6)
  b.buildings = unpackPosts(b.buildings)
  b.creatures = unpackCreatures(b.creatures)
  b.zones = read<Zone>(b.zones, zones, 64, 10)
  b.bites = read<Bite>(b.bites, bites, 120, 4)
  b.loot = read<Loot>(b.loot, loot, 50, 8)
  delete s.rows
  return s
}
