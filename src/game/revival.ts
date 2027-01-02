import type { Basin } from './basin'
import { TYPES } from './content'
import { enemyHeroes, enemyKingdom, enemyTroops, rivalBuilding } from './kingdomCombat'
import { terrainBlocked } from './landscape'
import { armedPost, hasCamp, shotRange, waypoint } from './map'
import { bounds, CAMPS, CAMP_RADIUS, dist2, type Fighter, type Vec } from './model'
import { CAMP_BOW_RANGE } from './perimeter'
import { ground } from './raids'
import { affected, flight } from './skirmish'
import { WILD_AGGRO, wildPlaces } from './wilderness'

// Keep a short walk back to the anchor. Test the same water, broken bridge
// and building constraints as a hero on foot, not just the two endpoints.
function connected(b: Basin, from: Vec, to: Vec) {
  if (b.navigation.cuts(from, to, 0) || terrainBlocked(from, to, 5)) return false
  const steps = Math.ceil(Math.sqrt(dist2(from, to)) / 12)
  for (let i = 1; i < steps; i++) {
    const x = from.x + (to.x - from.x) * i / steps
    const y = from.y + (to.y - from.y) * i / steps
    const step = {x, y}
    b.constrain(step, 0)
    if (step.x !== x || step.y !== y) return false
  }
  return true
}

// Only human adventurers use this search. The active seat owns the survey,
// capital and troops. A borrowed soldier may have marched far from the death.
export function adventureReturn(b: Basin, h: Fighter, bells: readonly Vec[] = []): Vec | undefined {
  const g = b.game, j = b.journey!, f = b.frontier!, realms = b.realms
  const origin = h.lastDeath ?? h, edge = bounds(false)
  const rival = enemyKingdom(b, h)
  const heroes = enemyHeroes(b, h), troops = enemyTroops(b, h)
  const major = b.units(0)[b.teams[0].major]
  const unsafe: {at: Vec; radius: number}[] = []
  const owned: Vec[] = [], neutral: Vec[] = []
  for (const t of f.towns) {
    const site = b.sites[t.site], wild = b.wilderness[t.wild]
    const owner = (site ?? wild).owner
    if (owner === 1 || t.owner === 1 || (rival !== undefined && realms!.owner(t) === rival)) {
      // Towns fire independently of the army. Upgraded watchtowers reach 590.
      unsafe.push({at:t, radius:620})
      continue
    }
    if (t.danger || t.orcs || j.unliving.occupied(t) || j.guilds.guarded(t) || f.horde?.guarded(t.id) ||
        (site ? site.contested || site.progress || b.wild.guarded(t.site) : wild.guards || wild.claim !== -1)) {
      unsafe.push({at:t, radius:240})
      continue
    }
    if (owner === 0 && t.owner === 0 && (!realms || realms.held(t))) owned.push(t)
    else if (owner === -1 && t.owner === -1 && b.survey[0].known(t)) neutral.push(t)
  }
  // A disputed town must never be reconsidered as a generic flag.
  for (const [i, site] of b.sites.entries()) {
    if (f.towns.some(t => t.site === i)) continue
    if (site.contested || site.progress || site.owner === 1 || b.wild.guarded(i) ||
        (rival !== undefined && site.owner === 0 && realms!.siteOwner(i) === rival))
      unsafe.push({at:site, radius:240})
    else if (site.owner === 0 && (!realms || realms.siteOwner(i) === g.seatId)) owned.push(site)
  }
  for (const [i, place] of wildPlaces().entries()) {
    if (place.kind === 'cache' || f.towns.some(t => t.wild === i)) continue
    const state = b.wilderness[i]
    if (state.guards || state.claim !== -1 || state.owner === 1 ||
        (rival !== undefined && state.owner === 0 && realms!.wildOwner(i) === rival))
      unsafe.push({at:place, radius:state.guards ? WILD_AGGRO : 240})
    else if (state.owner === 0 && (!realms || realms.wildOwner(i) === g.seatId)) owned.push(place)
    else if (place.kind === 'spring' && state.owner === -1 && b.survey[0].known(place)) neutral.push(place)
  }

  const safe = (p: Vec) => {
    if (p.x < edge.x || p.x > edge.right || p.y < edge.y || p.y > edge.bottom ||
        dist2(origin, p) <= 60 ** 2 || dist2(p, CAMPS[0]) < (CAMP_RADIUS + 7) ** 2 ||
        (hasCamp(b,1) && dist2(p, CAMPS[1]) < CAMP_BOW_RANGE ** 2) || b.navigation.separated(CAMPS[0], p, 0) ||
        (major?.hp && dist2(major, p) < 34 ** 2) || unsafe.some(q => dist2(p, q.at) < q.radius ** 2)) return false
    if (heroes.some(u => u.hp && dist2(u, p) < 200 ** 2) ||
        troops.some(u => u.hp && dist2(u, p) < Math.max(200, TYPES[u.kind].reach + 20) ** 2) ||
        b.creatures.some(m => m.hp && dist2(m, p) < 226 ** 2)) return false
    // Both human kingdoms are blue to the ordinary reinforcement checks.
    if (rival !== undefined && (
      b.buildings.some(q => rivalBuilding(b, q, rival) && armedPost(q) && dist2(p, q) < shotRange(q.kind) ** 2) ||
      f.view.folk?.some(u => u.posted && u.hp && realms!.owner(f.towns[u.home]) === rival && dist2(p, u) < 200 ** 2) ||
      b.zones.some(z => !z.owner && z.left > 0 && !flight(z.kind) && z.kind !== 'ward' && affected(z, p, 12))
    )) return false
    return b.supply.clear(0, p)
  }
  const beside = (at: Vec, radii: number[]) => {
    for (const r of radii) for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4
      const p = { x: at.x + Math.sin(a) * r, y: at.y + Math.cos(a) * r }
      if (safe(p) && connected(b, at, p)) return p
    }
  }
  // A sovereign tries their sanctuary first, then other held bells. If all
  // are besieged, the same search below still grants the immediate return.
  for (const bell of bells) {
    const original = ground(b, {x:bell.x, y:bell.y + 72})
    if (safe(original) && connected(b, bell, original)) return original
    const landing = beside(bell, [72,96,144])
    if (landing) return landing
  }
  // Measure via the nearest usable crossing so a village just across the
  // river cannot outrank one a shorter walk away on the same bank.
  const distance = (at: Vec) => {
    const via = waypoint(origin, at, b.freeze, j.walking.breaches)
    return Math.sqrt(dist2(origin, via)) + Math.sqrt(dist2(via, at))
  }
  const ally = !realms && g.partner?.hp ? g.partner : undefined
  const regroup = ally && !j.walking.partnerAboard && !j.sky.held(ally) && !j.war.held(ally) &&
      (!g.visitingPartner || (!j.roost.view.mounted && j.harvesters.view.flight === undefined))
    ? beside(ally, [34,96]) : undefined
  if (regroup && distance(regroup) <= 1500) return regroup

  const nearest = (a: Vec, c: Vec) => distance(a) - distance(c)
  const distant: Vec[] = []
  for (const at of owned.sort(nearest)) {
    if (distance(at) > 1500) distant.push(at)
    else {
      const landing = beside(at, [96,144])
      if (landing) return landing
    }
  }
  // Stay outside the capture radius of an unclaimed flag.
  for (const at of neutral.sort(nearest)) {
    if (distance(at) > 800) break
    const landing = beside(at, [160])
    if (landing) return landing
  }
  // A scattered company can regroup by a surviving ground escort. A rival
  // human company also uses blue slots, even in a peaceful federation.
  const escorts = b.units(0).filter(u => u.hp && !u.captive && !u.swing && !u.hurt && !TYPES[u.kind].air &&
    (!realms || realms.mine(u)) && dist2(u, origin) <= 600 ** 2)
  for (const escort of escorts.sort(nearest)) {
    if (distance(escort) > 600) break
    const landing = beside(escort, [96])
    if (landing) return landing
  }
  const retreat = j.respite(origin, p => safe(p) && connected(b, origin, p))
  if (retreat || regroup) return retreat ?? regroup
  for (const at of distant) {
    const landing = beside(at, [96,144])
    if (landing) return landing
  }
  const base = realms?.returnPoint()
  return (base && beside(base, [96,175,300,480,720])) ?? beside(CAMPS[0], [96,175,300,480,720])
}
