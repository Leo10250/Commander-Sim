import type { Infantry } from './army'
import type { Basin } from './basin'
import type { BasinView, Rescue, Site, TeamView } from './content'
import { generation, seniority } from './doctrine'
import { SITE_RADIUS, keyVillage } from './map'
import { siteYield } from './siteYield'
import { dist2, foe, type Side } from './model'

export const riderLimit = (cohort: number) => Math.min(6, Math.ceil(cohort * 0.05))

export function rescuedBy(v: BasinView, s: Side, r: Rescue) {
  const realms = v.journey?.realms
  return r.side === s && (s === 1 || !realms || r.captain === realms.captain)
}

// A wagon's rescue is public and happens only once. Candidates stay private.
// The recipient survives occupation. Do not use a capture count or rescue
// total as a receipt (the latter includes saves from the infected).
export class Expeditions {
  private fought = new Uint8Array(10)
  constructor(private b: Basin) {}

  private guardBit(s: Side) {
    // The guest needs a third bit only when ruling a separate kingdom.
    return 1 << (!s && this.b.realms && this.b.game.seatId ? 2 : s)
  }

  guardHit(site: number, s: Side) {
    if (site >= 0 && this.b.sites[site]?.name === 'wagon') this.fought[site] |= this.guardBit(s)
  }

  private volunteers(s: Side) {
    return this.b
      .units(s)
      .filter(
        (u) =>
          !u.swing &&
          u.kind !== 'builder' &&
          !generation(u.kind) &&
          this.b.land.available(u, undefined, true),
      )
  }

  private select(s: Side, site: Site, eligible: Infantry[]) {
    const kind = site.name === 'wagon' ? 'cavalry' : 'shield'
    const group = eligible
      .filter((u) => u.kind !== kind)
      .sort((a, b) => dist2(a, site) - dist2(b, site) || a.slot - b.slot)
      .slice(0, riderLimit(this.b.cohort(s)))
    const veteran = group.find((u) => seniority(u))?.serial
    const nearby = group.filter((u) => dist2(u, site) < SITE_RADIUS ** 2).length
    return { group, kind, nearby, veteran } as const
  }

  preview(s: Side) {
    let candidates: TeamView['candidates']
    let eligible: Infantry[] | undefined
    for (const [i, site] of this.b.sites.entries()) {
      if (site.spent || (site.name !== 'wagon' && site.name !== 'smithy')) continue
      const { group, nearby, veteran } = this.select(s, site, (eligible ??= this.volunteers(s)))
      candidates ??= {}
      candidates[i] = { ready: group.length, nearby, veteran }
    }
    this.b.teams[s].candidates = candidates
  }

  village(site: Site, s: Side) {
    const t = this.b.teams[s]
    if (!keyVillage(site) || t.household || this.b.sites.some((v) => v.name === 'wagon')) return
    t.household = 'market'
    t.marketAt = this.b.game.tick
  }

  // Re-evaluate, never use preview slots. The capture transaction has
  // already marked the site spent. No escort, spawn, heal or second reward.
  convert(i: number, s: Side) {
    const site = this.b.sites[i],
      t = this.b.teams[s]
    if (!site.spent || site.rescue || site.owner !== s || (site.name !== 'wagon' && site.name !== 'smithy'))
      return
    const other = this.b.realms?.team(foe(this.b.game.seatId))
    if (site.name === 'smithy' && (this.b.teams.some(team => team.siteYields?.[i]?.refit) ||
        other?.siteYields?.[i]?.refit)) return
    const eligible = this.volunteers(s)
    const { group, kind, nearby, veteran } = this.select(s, site, eligible)
    for (const u of group) this.b.train(u, kind)
    for (const team of this.b.teams) if (team.candidates) delete team.candidates[i]
    if (other?.candidates) delete other.candidates[i]
    if (site.name === 'smithy') {
      siteYield(t, i).refit = {
        at: this.b.game.tick,
        count: group.length,
        already: !group.length && eligible.length && eligible.every(u => u.kind === 'shield') ? true : undefined,
      }
      return
    }
    site.rescue = {
      side: s,
      captain: !s && this.b.realms ? this.b.game.seatId : undefined,
      at: this.b.game.tick,
      riders: group.map((u) => u.serial),
      nearby,
      veteran,
      fought: !!(this.fought[i] & this.guardBit(s)),
    }
    t.household = 'wagon'
    t.rescues += group.length
  }
}
