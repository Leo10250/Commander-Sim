import {visibility} from './vision'
// Read-only client notebook. Save stable content keys, never a snapshot,
// a loadout, another player's intentions, or anything used by the host.
import { BEASTS, DEFENSES, ECONOMY, DISCOVERIES, FAMILIES, KINDS, LEGENDS, PATHS, SITE_NAMES, TECHNIQUES, isProject } from './content'
import { spent } from './discoveries'
import { SIDES, TILT, type Frame, type Side, type Vec } from './model'

export const shelves = {
  troops: KINDS,
  buildings: [...DEFENSES, ...ECONOMY],
  places: ['camp', ...SITE_NAMES],
  cultures: [...FAMILIES, ...PATHS, ...TECHNIQUES],
  creatures: BEASTS,
  discoveries: [...DISCOVERIES, ...LEGENDS],
} as const
export type Shelf = keyof typeof shelves
export type Topic = (typeof shelves)[Shelf][number]
export const volumes = Object.keys(shelves) as Shelf[]
export const topics = volumes.flatMap<Topic>((k) => shelves[k])
const valid = new Set<string>(topics)
export const section = (id: Topic) => volumes.find((k) => (shelves[k] as readonly Topic[]).includes(id))!
export type Lens = { ox: number; oy: number; z: number; width: number; height: number }

export class Memory {
  readonly known = new Set<Topic>()
  // Session history is useful to pick an entry when opening the live panel.
  // It never controls simulation, visibility or production.
  recent: Topic | undefined
  acquired = 0
  constructor(data = '') {
    this.merge(data)
  }
  merge(data: string) {
    for (const key of data.slice(0, 4096).split(',')) if (valid.has(key)) this.known.add(key as Topic)
  }
  pack() {
    return [...this.known].join(',')
  }
  begin() {
    this.recent = undefined
    this.acquired = 0
  }
  private add(k?: Topic) {
    if (!k || this.known.has(k) || !valid.has(k)) return
    this.known.add(k)
    this.recent = k
    this.acquired++
  }
  record(f: Frame, side: Side, lens: Lens) {
    const v = f.basin
    if (!v) return false
    const before = this.known.size
    const { ox, oy, z, width, height } = lens
    // A public minimap dot, silhouette, queued order or scaffold isn't
    // a first encounter. Require the center to enter the actual camera.
    const shown = (p: Vec) => {
      const x = ox + p.x * z,
        y = oy + p.y * TILT * z
      return x >= 0 && x < width && y >= 0 && y < height && visibility(f,side,p)===2
    }
    this.add('camp')
    for (const p of v.sites) if (p.owner === side || shown(p)) this.add(p.name)
    for (const p of v.buildings)
      if (!p.vacant && !isProject(p.kind) && p.hp > 0 && p.progress >= 1 && (p.owner === side || shown(p))) this.add(p.kind)
    for (const s of SIDES) {
      const h = f.heroes[s],
        t = v.teams[s]
      if (h.hp && h.slot >= 0 && (s === side || shown(h))) this.add(h.kind ?? f.armies[s][h.slot]?.kind)
      for (const u of f.armies[s])
        if (u.hp && u.kind && !this.known.has(u.kind) && (s === side || shown(u))) this.add(u.kind)
      if (
        s === side ||
        (h.hp && h.slot < 0 && shown(h)) ||
        v.buildings.some((b) => b.owner === s && b.hp && !b.vacant && b.progress >= 1 && shown(b))
      ) {
        if (t.phase >= 1 && t.primary) this.add(t.primary)
        if (t.phase >= 2 && t.path) this.add(t.path)
        if (t.phase === 3 && t.secondary) this.add(TECHNIQUES[FAMILIES.indexOf(t.secondary)])
        if (t.legend) this.add(t.legend.id)
      }
    }
    for (const m of v.creatures) if (m.hp && shown(m)) this.add(m.kind)
    for (const k of DISCOVERIES) if (spent(v.teams[side], k)) this.add(k)
    return this.known.size !== before
  }
}
