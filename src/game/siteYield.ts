import type { Basin } from './basin'
import type { Site, SiteName, TeamView } from './content'
import { dist2, type Side } from './model'
import { stock, STORE_LIMIT, type Good } from './wealth'

type Output = { good: Good | 'coins'; period: number }
const outputs: Partial<Record<SiteName, Output>> = {
  smithy: { good: 'steel', period: 45 * 60 },
  mine: { good: 'glass', period: 45 * 60 },
  shrine: { good: 'storm', period: 45 * 60 },
  wagon: { good: 'coins', period: 45 * 60 },
  ruins: { good: 'scrap', period: 90 * 60 },
  den: { good: 'scale', period: 90 * 60 },
}

export const siteOutput = (name: SiteName) => outputs[name]

// Training is a historical receipt. Only the current ruler can see or
// advance the production clock, which also serves as a one-load buffer.
type Work = {
  raisedAt?: number
  updated: number
  worked: number
  town?: number
  full?: true
  last?: { town?: number; at: number }
}
export type SiteYield = {
  refit?: { at: number; count: number; already?: true }
  work?: Work
}

export function siteYield(team: TeamView, i: number): SiteYield {
  const records: NonNullable<TeamView['siteYields']> = team.siteYields ??= {}
  return records[i] ??= {}
}

function destination(b: Basin, site: Site, captain: Side, work: Work, good: Good) {
  const j = b.journey!
  delete work.town
  delete work.full
  let nearest = Infinity
  for (const t of b.frontier!.towns) {
    if (t.owner !== 0 || t.danger || t.orcs || (b.realms && b.realms.owner(t) !== captain)) continue
    // Check the flag itself too. A settled wilderness town has progress 1.
    const flag = b.sites[t.site], wild = b.wilderness[t.wild]
    if (flag ? flag.owner !== 0 || flag.contested || flag.progress : wild.owner !== 0 || wild.claim !== -1) continue
    if (j.unliving.occupied(t)) continue
    if (stock(j.nations.view.stores[t.id], good) >= STORE_LIMIT) {
      if (work.town === undefined) work.full = true
      continue
    }
    const d = dist2(site, t)
    if (d < nearest) {
      nearest = d
      work.town = t.id
      delete work.full
    }
  }
}

function clearWork(team: TeamView, i: number) {
  const record = team.siteYields?.[i]
  if (!record?.work) return
  delete record.work
  if (!record.refit) delete team.siteYields![i]
}

function start(site: Site, now: number): Work {
  return { raisedAt: site.raisedAt, updated: now, worked: 0 }
}

export function siteChangedHands(b: Basin, i: number, side: Side) {
  const site = b.sites[i], output = siteOutput(site.name)
  if (!b.journey || !output) return
  clearWork(b.teams[0], i)
  if (b.realms) clearWork(b.realms.team(b.game.seatId ? 0 : 1), i)
  if (side === 0) {
    const work = siteYield(b.teams[0], i).work = start(site, b.game.tick)
    if (b.journey.founded && output.good !== 'coins') destination(b, site, b.game.seatId, work, output.good)
  }
}

// One shared clock for both captains, including time in the mountain pass.
// An old save starts its first cycle on the next world step.
export function advanceSiteYields(b: Basin) {
  const j = b.journey
  if (!j) return
  const now = b.game.tick
  for (const [i, site] of b.sites.entries()) {
    const output = siteOutput(site.name)
    if (!output) continue
    const owner = site.owner === 0 ? (b.realms ? b.realms.siteOwner(i) : 0) : undefined
    if (owner !== 0) clearWork(b.realms?.team(0) ?? b.teams[0], i)
    if (b.realms && owner !== 1) clearWork(b.realms.team(1), i)
    if (owner === undefined) continue
    const record = siteYield(b.realms?.team(owner) ?? b.teams[0], i)
    if (!record.work || record.work.raisedAt !== site.raisedAt) record.work = start(site, now)
    const work = record.work
    const elapsed = Math.max(0, now - work.updated)
    work.updated = now
    if (site.contested || site.progress) continue
    const { good, period } = output
    work.worked = Math.min(period, work.worked + elapsed)
    if (!(b.realms ? b.realms.founded(owner) : j.founded)) continue
    if (good !== 'coins') destination(b, site, owner, work, good)
    if (work.worked < period) continue
    if (good === 'coins') {
      b.game.asCaptain(owner, () => j.nations.crown.view.coins++)
    } else {
      if (work.town === undefined) continue
      // Local output, not a shipment. No trade income or escort credit.
      // A second site sees this unit before choosing its own destination.
      const store = j.nations.view.stores[work.town]
      store.stock[good] = stock(store, good) + 1
    }
    work.last = { town: work.town, at: now }
    work.worked = 0
    if (good !== 'coins') destination(b, site, owner, work, good)
  }
}
