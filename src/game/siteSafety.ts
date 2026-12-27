import { alarm } from './activity'
import type { Basin } from './basin'
import type { Site, Structure } from './content'
import { town, padId, buildingRadius, PRODUCER_SECONDS, producer, SAFE_SECONDS } from './map'
import { SIDES, CAMPS, dist2, foe, type Side, type Vec } from './model'
import { edgeOf, flatDistance, layout, nearest, WALL_FACE, type Section } from './rampart'
import { affected } from './skirmish'

const KEEP_CLEAR = 180
const area = (site: number, s: Side) => (site + 1) * 2 + s
const wing = (p: Structure) =>
  p.kind === 'wall' || p.kind === 'bastion' || p.kind === 'fort' || p.kind === 'castle'

// A circuit shares a single safe interval. A distant attacked section must
// stop a gate repair even if the attack is outside the flag circle. The
// fort and its two wings form a different group from a surveyed curtain.
function group(p: Structure) {
  const k = area(p.site, p.owner)
  if (p.span !== undefined) return k + 24
  if (wing(p) || p.kind === 'gate') return k + 48
  return -1
}
const remaining = (end: number, now: number) => (end > now ? Math.ceil((end - now) / 6) / 10 : undefined)

export class SiteSafety {
  private deadlines = new Int32Array(72)
  private individual = new WeakMap<Structure, number>()
  private disabled = new WeakMap<Structure, number>()
  private checked = new Uint8Array(72)
  private pads = [new Map<number, Structure>(), new Map<number, Structure>()]
  private rebuilt = new WeakSet<Structure>()
  // Demolition cannot wipe an attacker's safety clock. Keep only a
  // location to sample. It has no job, income, collision, HP, or target.
  removed(p: Structure) {
    const i = padId(p.site, p.kind)
    if (i < 0 || (p.span !== undefined && p.span > 0)) return
    const pad = { ...p, progress: 0 }
    const until = this.individual.get(p)
    if (until) this.individual.set(pad, until)
    this.pads[p.owner].set(i, pad)
    this.review(pad, i, true)
  }
  private review(p: Structure, i: number, exact = false) {
    if (exact) this.safe(p)
    else {
      this.center(p)
      this.check(p)
      this.publish(p)
    }
    const m = this.b.teams[p.owner].maintenance
    if (p.clear) (m.blocked ??= {})[i] = p.clear
    else if (m.blocked) delete m.blocked[i]
    return !p.clear
  }
  place(s: Side, site: number, kind: Structure['kind']) {
    const i = padId(site, kind),
      p = this.pads[s].get(i)
    return !p || this.review(p, i, true)
  }
  built(p: Structure) {
    const i = padId(p.site, p.kind)
    if (i < 0 || (p.span !== undefined && p.span > 0)) return
    if (this.pads[p.owner].delete(i)) {
      p.scar = true
      this.rebuilt.add(p)
    }
    const m = this.b.teams[p.owner].maintenance
    if (m.blocked) delete m.blocked[i]
  }
  reconstruction(p: Structure) {
    return this.rebuilt.has(p)
  }
  constructor(private b: Basin) {}

  private get until() {
    return this.b.game.tick + SAFE_SECONDS * 60
  }
  attacked(s: Side, site: number) {
    this.deadlines[area(site, s)] = this.until
    this.warn(s, site)
  }
  warn(s: Side, id: number) {
    const site = this.b.sites[id]
    if (id === -1 || (site?.owner === s && town(site))) alarm(site ?? this.b.teams[s], this.b.game.tick, true)
  }
  captured(site: number, s: Side) {
    // Occupation locks structural restoration. It is not a civilian raid.
    this.deadlines[area(site, s)] = this.until
    // Vacant village footprints survive occupation. Sample again for
    // the new side. Previous jobs and claims never cross the boundary.
    const old = foe(s)
    for (const [i, p] of this.pads[old])
      if (p.site === site) {
        this.pads[old].delete(i)
        const m = this.b.teams[old].maintenance
        if (m.blocked) delete m.blocked[i]
        const pad = { ...p, owner: s, upgrade: null, worker: -1, work: undefined }
        this.pads[s].set(i, pad)
        this.review(pad, i, true)
      }
  }
  hit(p: Structure) {
    p.scar = true
    this.hold(p)
    if (!p.hp && producer(p.kind) && p.progress === 1) {
      this.disabled.set(p, this.b.game.tick + PRODUCER_SECONDS * 60)
      p.outage = PRODUCER_SECONDS
    }
  }
  private hold(p: Structure) {
    const k = group(p)
    if (k >= 0) this.deadlines[k] = this.until
    else this.individual.set(p, this.until)
    p.clear = SAFE_SECONDS
  }

  // Heroes move twice for each construction step. Retain the intervening
  // pose so an about-face at 60 Hz cannot skip the danger zone.
  private between = [
    { x: 0, y: 0, tick: -2 },
    { x: 0, y: 0, tick: -2 },
  ]
  sampleHeroes() {
    const game = this.b.game
    for (const s of SIDES) {
      const h = game.heroes[s],
        p = this.between[s]
      p.x = h.x
      p.y = h.y
      p.tick = h.hp ? game.tick : -2
    }
  }

  // The spatial grid is current on the 30 Hz construction step. On a
  // command or completion sample actual positions, including newly moved
  // troops, rather than relying on the previous grid insertion cell.
  private threat(s: Side, at: Vec, radius: number, edge?: Section, exact = false) {
    const e = foe(s),
      b = this.b,
      hero = b.game.heroes[e]
    const close = (v: Vec) => (edge ? flatDistance(edge, v) : dist2(at, v)) <= KEEP_CLEAR ** 2
    if (hero.hp && close(hero)) return true
    const previous = this.between[e]
    if (previous.tick === b.game.tick - 1 && close(previous)) return true
    if (exact) {
      for (const u of b.units(e)) if (u.hp && close(u)) return true
    } else {
      let found = false
      b.game.army.nearby(at, KEEP_CLEAR + (edge ? edge.len * 0.5 : 0), (u) => {
        if (u.side === e && (!edge || close(u))) found = true
      })
      if (found) return true
    }
    for (const m of b.creatures) if (m.hp && close(m)) return true
    for (const z of b.zones) {
      if (
        z.owner === s ||
        z.kind === 'ward' ||
        z.kind === 'arrow' ||
        z.kind === 'shot' ||
        z.kind === 'towerShot'
      )
        continue
      const point = edge ? nearest(edge, { x: z.tx, y: z.ty }) : at
      if (affected(z, point, radius)) return true
    }
    return false
  }

  // Waves run before the spatial grid is rebuilt. A qualifying contact
  // on that exact beat must suspend staging before the first placement.
  checkRally(site: Site, s: Side) {
    if (
      site.owner === s &&
      (site.contested || site.raising === foe(s) || this.threat(s, site, 30, undefined, true))
    )
      alarm(site, this.b.game.tick, true)
  }

  private center(p: Structure, exact = false) {
    this.centerAt(p.site, p.owner, exact)
  }
  private centerAt(i: number, s: Side, exact = false) {
    const at = area(i, s)
    if (!exact && this.checked[at]) return
    this.checked[at] = 1
    const site = this.b.sites[i]
    const danger =
      site?.contested ||
      site?.raising === foe(s) ||
      this.threat(s, site ?? CAMPS[s], site ? 30 : 65, undefined, exact)
    if (danger) this.deadlines[at] = this.until
    // Update once on the host's ordinary simulation step. An inspection,
    // replacement preview or rejected input must never advance a workday.
    if (!exact && (i === -1 || (site?.owner === s && town(site))))
      alarm(site ?? this.b.teams[s], this.b.game.tick, danger)
  }
  private check(p: Structure, exact = false) {
    const k = group(p)
    if (!exact && k >= 0 && this.checked[k]) return
    const edge = edgeOf(p)
    // Until an original perimeter finishes, its far edges have no rows
    // in buildings. A restart must still inspect the future breach.
    const unfinished = p.span === 0 && p.progress < 1 && layout(p.site, p.owner)
    if (
      (unfinished && unfinished.edges.some((e) => this.threat(p.owner, e, WALL_FACE, e, exact))) ||
      this.threat(p.owner, p, edge ? WALL_FACE : buildingRadius(p.kind), edge, exact) ||
      (p.kind === 'bastion' &&
        (this.threat(p.owner, { x: p.x, y: p.y - 63 }, WALL_FACE, undefined, exact) ||
          this.threat(p.owner, { x: p.x, y: p.y + 63 }, WALL_FACE, undefined, exact)))
    ) {
      this.hold(p)
      if (k >= 0) this.checked[k] = 1
    }
  }
  private publish(p: Structure) {
    const k = group(p)
    const until = Math.max(
      this.deadlines[area(p.site, p.owner)],
      k >= 0 ? this.deadlines[k] : (this.individual.get(p) ?? 0),
    )
    p.clear = remaining(until, this.b.game.tick)
    if (p.outage) p.outage = remaining(this.disabled.get(p) ?? 0, this.b.game.tick)
  }
  update() {
    this.checked.fill(0)
    for (const side of SIDES) this.centerAt(-1, side)
    for (const [i, site] of this.b.sites.entries())
      if (site.owner !== -1 && town(site)) this.centerAt(i, site.owner)
    for (const p of this.b.buildings) {
      if (p.vacant) continue
      this.center(p)
      if (p.hp < p.max || p.upgrade || group(p) >= 0) this.check(p)
    }
    for (const s of SIDES)
      for (const [i, p] of this.pads[s]) {
        if (p.site >= 0 && this.b.sites[p.site]?.owner !== s) {
          this.pads[s].delete(i)
          const m = this.b.teams[s].maintenance
          if (m.blocked) delete m.blocked[i]
        } else this.review(p, i)
      }
    for (const p of this.b.buildings) if (!p.vacant) this.publish(p)
  }
  safe(p: Structure) {
    this.center(p, true)
    const k = group(p)
    this.check(p, true)
    if (k >= 0)
      for (const other of this.b.buildings)
        if (other !== p && !other.vacant && group(other) === k) this.check(other, true)
    this.publish(p)
    return !p.clear
  }
}
