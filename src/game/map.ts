import { CAMPS, FIELD, MID, SIDES, clamp, dist2, sign, type Side, type Vec } from './model'
import {
  ECONOMY,
  FAMILIES,
  FINALS,
  LANDMARKS,
  PATHS,
  TECHNIQUES,
  family,
  type BasinView,
  type Building,
  type Site,
  type SiteName,
  type Structure,
  type Plot,
  type EventName,
  type TeamView,
} from './content'

export const BANK = 57
export const FROST = 1240
export const CROSSINGS = [76, 285, MID.y, 1550, FIELD.height - 76]
export const crossingWidth = (y: number) => (y === MID.y ? 146 : y === 285 || y === 1550 ? 97 : 59)
export const PIERS = [
  { x: 1240, y: 1550 },
  { x: FIELD.width - 1240, y: 1550 },
]
export const SITE_RADIUS = 116
export const USE = 69
export const SITE_X = 905
export const AT_HOME = -1
export const opposite = (x: number, s: Side) => (s ? FIELD.width - x : x)
// The warning and the actual encounter must always point to the same
// place. Storms and eruptions track players and have no fixed entry road.
export function eventPoints(name: EventName, route: number): Vec[] {
  if (name === 'freeze') return [{ x: MID.x, y: FROST }]
  if (name === 'boss') return [{ ...MID }]
  if (name === 'storm' || name === 'eruption') return []
  return SIDES.map((s) =>
    name === 'merchant' ? { x: opposite(697, s), y: MID.y - 95 } : { x: opposite(974, s), y: route ? 1660 : 174 },
  )
}
export const stronghold = (s: Side, k: 'yard' | 'bastion') =>
  k === 'yard' ? { x: opposite(458, s), y: 1160 } : { x: opposite(458, s), y: 760 }
export const keyVillage = (s: Site) => s.name === 'ashwick' || s.name === 'bramble'
export const town = (s: Site) => keyVillage(s) || s.name === 'outpost' || s.name === 'keep'
export const fortification = (k: Building) =>
  k === 'bastion' || k === 'fort' || k === 'castle' || k === 'gate' || k === 'wall'
export const producer = (k: Building) => !fortification(k) && k !== 'tower'
export const buildingRadius = (k: Building) =>
  k === 'castle' ? 56 : k === 'fort' ? 45 : k === 'wall' || k === 'gate' ? 30 : 33
export const online = (b: Structure) => b.hp > 0 && b.progress >= 1 && b.down <= 0
export const standing = (b: Structure) => b.hp > 0 && b.progress >= 1
export const techLevel = (k: Building) =>
  LANDMARKS.some((l) => k === l) ? 1 : FINALS.some((l) => k === l) ? 2 : TECHNIQUES.some((l) => k === l) ? 3 : 0
export const buildTime = (k: Building) => (k === 'castle' ? 14 : techLevel(k) ? 9 : k === 'wall' ? 3 : 6)
export const isWater = (v: Vec, freeze: boolean) => {
  if (Math.abs(v.x - MID.x) >= BANK) return false
  if (freeze && Math.abs(v.y - FROST) < 65) return false
  return !CROSSINGS.some((y) => Math.abs(y - v.y) < crossingWidth(y))
}

// Crossing selection considers both legs of the trip. A soldier on the bank
// keeps heading for the bridge until it actually reaches the far bank.
export function waypoint(pos: Vec, target: Vec, freeze: boolean): Vec {
  const x1 = pos.x - MID.x,
    x2 = target.x - MID.x
  if (x1 * x2 > 0 && Math.abs(x1) >= BANK && Math.abs(x2) >= BANK) return target
  if (Math.abs(x1) < BANK && Math.abs(x2) < BANK && Math.abs(pos.y - target.y) < 90) return target
  let bridge = 0,
    best = Infinity
  for (let i = 0; i < CROSSINGS.length + Number(freeze); i++) {
    const y = CROSSINGS[i] ?? FROST
    const cost = Math.hypot(x1, y - pos.y) + Math.hypot(x2, y - target.y)
    if (cost < best) {
      best = cost
      bridge = y
    }
  }
  const dir = x1 > 0 ? -1 : 1
  const edge = bridge === FROST ? 50 : crossingWidth(bridge) - 16
  if (Math.abs(pos.y - bridge) < edge || Math.abs(x1) < BANK) {
    if (Math.abs(target.y - bridge) < edge) return target
    return { x: MID.x + Math.sign(x2) * (BANK + 32), y: bridge + clamp(pos.y - bridge, -edge, edge) }
  }
  return { x: MID.x - dir * (BANK + 19), y: bridge + clamp(pos.y - bridge, -edge + 14, edge - 14) }
}

export function contain(pos: Vec, world: BasinView, side: number) {
  if (isWater(pos, world.freeze)) pos.x = MID.x + (pos.x < MID.x ? -BANK : BANK)
  for (const b of world.buildings) {
    if (!b.hp || !fortification(b.kind) || (side === b.owner && b.kind === 'gate')) continue
    const radius = buildingRadius(b.kind) + 6
    const x = pos.x - b.x,
      y = pos.y - b.y
    if (Math.abs(x) > radius || Math.abs(y) > radius) continue
    const d = Math.hypot(x, y)
    if (d < radius) {
      pos.x = b.x + (d ? x / d : 1) * radius
      pos.y = b.y + (d ? y / d : 0) * radius
    }
  }
}

export function makeSites(seed: number): Site[] {
  const sites: Site[] = []
  const put = (name: SiteName, x: number, y: number) =>
    sites.push({ x, y, name, owner: -1, raising: -1, progress: 0, contested: false, spent: false })
  put('ashwick', SITE_X, 780)
  put('bramble', FIELD.width - SITE_X, 780)
  put('keep', MID.x, 285)
  put('ferry', MID.x, 1550)
  const choices: SiteName[] = ['mine', 'smithy', 'shrine', 'wagon', 'ruins', 'den']
  for (const s of SIDES) put('outpost', opposite(1200, s), 1150)
  for (const s of SIDES) put(choices[seed % 6], opposite(820, s), 1460)
  for (const s of SIDES) put(choices[(seed + 2 + (Math.floor(seed / 6) % 3)) % 6], opposite(1070, s), 285)
  return sites
}

export function snap(
  pos: Vec,
  aim: number | null,
  sites: Site[],
  requested: Vec | true,
): { x: number; y: number; site: number } {
  let best = requested === true ? Infinity : 103 ** 2
  let site = -1
  for (const [i, p] of sites.entries()) {
    const a = Math.atan2(p.y - pos.y, p.x - pos.x)
    const dot = Math.cos(a - (aim ?? 0))
    if (requested === true && (dot < 0.48 || dist2(pos, p) < 58 ** 2)) continue
    const d = requested === true ? dist2(p, pos) * (1 + (1 - dot) * 5) : dist2(p, requested)
    if (d < best) {
      best = d
      site = i
    }
  }
  const p =
    sites[site] ??
    (requested === true ? { x: pos.x + Math.cos(aim ?? 0) * 340, y: pos.y + Math.sin(aim ?? 0) * 340 } : requested)
  return { site, x: clamp(p.x, 50, FIELD.width - 50), y: clamp(p.y, 50, FIELD.height - 50) }
}

export function landmarkPoint(anchor: Vec, s: Side, home: boolean, index: number) {
  const col = (index % 3) - 1,
    row = Math.floor(index / 3)
  return { x: anchor.x + sign(s) * col * (home ? 97 : 92), y: anchor.y - (home ? 328 : 146) - row * 98 }
}

export function economicPoint(anchor: Vec, index: number, home: boolean, s: Side) {
  const row = Math.floor(index / 3),
    col = index % 3
  // Leave room for the flanking walls. With tower and gate sharing
  // a column a wing could otherwise hide a repair point under the tower.
  if (ECONOMY[index] === 'gate')
    return home ? { x: opposite(460, s), y: 1356 } : { x: anchor.x + sign(s) * 196, y: anchor.y + 206 }
  return home
    ? { x: opposite(150 + col * 100, s), y: 1250 + row * 106 }
    : { x: anchor.x + sign(s) * (col - 1) * 94, y: anchor.y + 112 + row * 94 }
}

export function choices(view: BasinView, s: Side): Plot[] {
  const team = view.teams[s],
    result: Plot[] = []
  const here = (action: Plot['action'], p: Vec, target: number, blocked?: Plot['blocked']) =>
    result.push({ action, x: p.x, y: p.y, target, blocked })
  const own = view.buildings.filter((b) => b.owner === s)
  for (const [id, b] of view.buildings.entries()) {
    if (b.owner !== s) continue
    if (!b.hp) {
      if (b.down <= 0 && (b.site < 0 || view.sites[b.site].owner === s)) here('mend', b, id)
      continue
    }
    if (!online(b) || b.upgrade) continue
    if (b.kind === 'bastion' && team.era >= 1) here('fort', b, id)
    else if (b.kind === 'fort' && team.era >= 2) here('castle', b, id)
    else if (b.hp < b.max) here('mend', b, id)
  }
  for (let i = -1; i < view.sites.length; i++) {
    const home = i < 0
    const site = view.sites[i]
    if (!home && (site.owner !== s || site.contested)) continue
    if (!home && site.name === 'ferry') {
      for (const pier of PIERS) here('sail', pier, i, team.squad ? undefined : 'noCrew')
      continue
    }
    if (!home && !town(site)) continue
    const center = home ? CAMPS[s] : site
    if (!home && keyVillage(site) && team.rally !== i) here('rally', center, i)
    const used = own.filter((b) => b.site === i && ECONOMY.some((k) => k === b.kind))
    if (used.length < (home ? 3 : team.era >= 2 ? 2 : 1)) {
      for (const [k, action] of ECONOMY.entries()) {
        if (used.some((b) => b.kind === action) || (k >= 3 && team.era < 1)) continue
        if (!home && site.name === 'keep' && action !== 'tower' && action !== 'gate') continue
        const p = economicPoint(center, k, home, s)
        if (!isWater(p, view.freeze)) here(action, p, i)
      }
    }
    if (!home && !keyVillage(site) && site.name !== 'outpost') continue
    if (own.some((b) => techLevel(b.kind) > team.phase)) continue
    if (team.phase >= 3) continue
    const idx = FAMILIES.indexOf(family(team.plan.path))
    const opts =
      team.phase === 0
        ? LANDMARKS
        : team.phase === 1
          ? FINALS.slice(2 * idx, 2 * idx + 2)
          : TECHNIQUES.filter((_, n) => n !== idx)
    for (const [k, action] of opts.entries()) {
      const opt = team.phase === 0 ? k : k * 2
      const p = openFoundation(view, center, s, home, opt)
      here(action, p, i)
    }
  }
  for (const l of view.loot) {
    if (l.owner !== -1) {
      if (l.owner !== s) here('cancelClaim', l, l.id)
      continue
    }
    const large = l.kind === 'egg' || l.kind === 'salvage'
    here(
      l.kind,
      l,
      l.id,
      team.asset || view.loot.some((b) => b.owner === s) || (large && team.major >= 0) ? 'full' : undefined,
    )
  }
  return result
}
// Later branch choices use the two outside pads. Keep the work close to
// the camp by reusing the middle pad for the first occupied column.
export function openFoundation(view: BasinView, center: Vec, s: Side, home: boolean, column: number) {
  const at = (n: number) => landmarkPoint(center, s, home, n)
  const open = (p: Vec) => !view.buildings.some((b) => dist2(b, p) < 62 ** 2)
  if (open(at(column))) return at(column)
  if (view.teams[s].phase > 0 && open(at(1)) && (column === 0 || open(at(0)))) return at(1)
  for (let row = 1; row <= 2; row++) {
    const p = at(column + row * 3)
    if (open(p)) return p
  }
  return at(column + 9)
}
export function plannedBuilding(t: TeamView) {
  const path = t.plan.path
  return t.phase === 0
    ? LANDMARKS[FAMILIES.indexOf(family(path))]
    : t.phase === 1
      ? FINALS[PATHS.indexOf(path)]
      : TECHNIQUES[FAMILIES.indexOf(t.plan.secondary)]
}
export function stepChoice(action: Building, path: (typeof PATHS)[number]) {
  if (LANDMARKS.some((k) => k === action)) return LANDMARKS.findIndex((k) => k === action)
  if (FINALS.some((k) => k === action)) return (FINALS.findIndex((k) => k === action) % 2) * 2
  return TECHNIQUES.filter((_, i) => i !== FAMILIES.indexOf(family(path))).findIndex((k) => k === action) * 2
}
