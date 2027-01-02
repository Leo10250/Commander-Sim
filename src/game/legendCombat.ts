import type { Basin } from './basin'
import { hostileCreatures } from './cityWatch'
import { enemyHeroes, enemyKingdom, enemyTroops, kingdomOf, rivalBuilding } from './kingdomCombat'
import { LEGEND_COOLDOWN, TYPES, type Legacy, type Legend } from './content'
import { CRY_DURATION, CRY_RADIUS, ECHO_DELAY, SIEGE_DELAY } from './combinations'
import { contact, WALL_FACE } from './rampart'
import { buildingRadius } from './map'
import { SIDES, dist2, foe, type Side, type Vec } from './model'
import { healAmount, maxHealth } from './vitals'

export const LEGEND_RADIUS: Record<Legend, number> = { phoenix: 235, storm: 155, grave: 215, frost: 230 }
export const LEGEND_DURATION: Record<Legend, number> = { phoenix: 5, storm: 2, grave: 4, frost: 3 }
const DAMAGE = {
  phoenix: { soldier: 29, hero: 68, creature: 75 },
  storm: { soldier: 14, hero: 29, creature: 48 },
  grave: { soldier: 5, hero: 12, creature: 14 },
  frost: { soldier: 18, hero: 48, creature: 50 },
  barrage: { soldier: 19, hero: 42, creature: 70 },
}

// About-face orders and a retreat can move this aura with the commander.
// Expeditions elsewhere on the map don't receive a hidden army-wide buff.
function warCry(b: Basin, s: Side, first: boolean) {
  const h = b.game.heroes[s]
  if (!h.hp || h.back) return
  for (const u of b.units(s)) {
    if (b.realms && !s && !b.realms.mine(u)) continue
    if (!u.hp || u.recovering || u.duty || dist2(u, h) > CRY_RADIUS ** 2) continue
    u.inspiredUntil = Math.max(u.inspiredUntil ?? 0, b.game.tick + 30)
    if (u.wait > 0 && !b.fight.locked(u)) u.wait = first ? Math.min(u.wait, 0.12) : Math.max(0, u.wait - 0.24)
  }
}

// Keep the promised sanctuary even when artillery has filled every zone slot.
// Using the existing ward check also protects bitten troops before they turn.
export function dawnShield(b: Basin, side: Side, at: Vec) {
  const captain = kingdomOf(b, at)
  const l = (captain === undefined ? b.teams[side] : b.realms!.team(captain)).legend
  return (
    !!l &&
    l.id === 'phoenix' &&
    l.cast > 0 &&
    b.game.tick - l.cast < 60 * LEGEND_DURATION.phoenix &&
    dist2(l, at) <= LEGEND_RADIUS.phoenix ** 2
  )
}

// Choose a real hostile position once. Troops can leave the storm or be
// pulled into it after release. No aim packet or subsequent tracking is needed.
function stormCenter(b: Basin, s: Side) {
  const h = b.game.heroes[s]
  const radius = LEGEND_RADIUS.storm
  const targets = [...enemyTroops(b, h), ...enemyHeroes(b, h), ...hostileCreatures(b,s)].filter(
    (v) => v.hp > 0 && dist2(v, h) <= (330 + radius) ** 2,
  )
  let best = 0,
    center: Vec = h
  for (const p of targets) {
    const d = dist2(p, h)
    if (d > 330 ** 2) continue
    let score = -d / 330 ** 2
    for (const v of targets) if (dist2(v, p) <= radius ** 2) score += 2
    if (score > best) {
      best = score
      center = p
    }
  }
  return center
}

// One pulse uses normal armor, life/death and encounter credit. Its origin
// stays fixed even if the commander moves, dies or takes over a soldier.
function strike(b: Basin, s: Side, l: Legacy, barrage = false) {
  const enemy = foe(s),
    caster = b.game.heroes[s]
  const power = DAMAGE[barrage ? 'barrage' : l.id]
  const origin = { x: l.x, y: l.y, side: s }
  const inside = (v: Vec) => dist2(l, v) <= LEGEND_RADIUS[l.id] ** 2
  let drained = 0
  for (const defender of enemyHeroes(b, caster)) if (defender.hp && inside(defender)) {
    const before = defender.hp
    b.game.hitHero(defender, origin, power.hero, !barrage && l.id === 'phoenix' ? 26 : 0, 'special')
    drained += before - defender.hp
    if (!defender.hp && !defender.back) b.gain(s)
  }
  for (const u of enemyTroops(b, caster)) {
    if (!u.hp || !inside(u)) continue
    const before = u.hp
    if (b.fight.hurt(u, power.soldier, origin)) {
      if (caster.hp && !caster.back) caster.kills++
    } else if (!barrage && l.id === 'frost') {
      b.fight.stop(u)
      u.stun = Math.max(u.stun, LEGEND_DURATION.frost)
    }
    drained += before - u.hp
  }
  for (const m of hostileCreatures(b,s)) {
    if (!m.hp || !inside(m)) continue
    const before = m.hp
    if (b.wild.damage(m, power.creature, s, !barrage && l.id === 'frost', true) && caster.hp && !caster.back)
      caster.kills++
    drained += before - m.hp
  }
  if (barrage) {
    // Resolve a delayed shell on the original marked ground. Hit walls at
    // their nearest segment and leave camp vulnerability to the siege rules.
    const rival = enemyKingdom(b, caster)
    for (const post of b.buildings) {
      if (!post.hp || post.vacant || (post.owner !== enemy && !rivalBuilding(b, post, rival))) continue
      const half = post.span === undefined ? buildingRadius(post.kind) : WALL_FACE
      if (dist2(l, contact(post, l)) <= (LEGEND_RADIUS[l.id] + half) ** 2) b.land.hit(post, 185, s, origin, rival)
    }
  }
  return Math.floor(drained)
}

function pulse(b: Basin, s: Side, l: Legacy, first: boolean) {
  const dawn = l.id === 'phoenix'
  let budget = dawn && !first ? 0 : strike(b, s, l)
  if (!dawn && l.id !== 'grave') return
  if (dawn) budget = Infinity
  const h = b.game.heroes[s],
    range = LEGEND_RADIUS[l.id] ** 2
  if (h.hp && !h.back && h.hp < maxHealth(h) && dist2(h, l) <= range) {
    const gain = Math.min(maxHealth(h) - h.hp, budget, healAmount(h, dawn ? (first ? 72 : 12) : 15))
    h.hp += gain
    budget -= gain
  }
  // Preserve casualties and recruitment limits. A drain has to draw actual
  // health from enemies to restore any friendly fighter.
  for (const u of b.units(s)) {
    if (budget < 1) break
    if (b.realms && !s && !b.realms.mine(u)) continue
    if (!u.hp || u.hp >= TYPES[u.kind].hp || dist2(u, l) > range) continue
    const gain = Math.min(TYPES[u.kind].hp - u.hp, Math.floor(budget), dawn ? (first ? 22 : 5) : 7)
    u.hp += gain
    budget -= gain
  }
}

export function castLegend(b: Basin, s: Side): boolean {
  const l = b.teams[s].legend,
    h = b.game.heroes[s],
    now = b.game.tick
  if (!l || !now || l.ready > now || !h.hp || h.back || h.slot !== -1 || b.game.outcome !== null) return false
  const at = l.id === 'storm' ? stormCenter(b, s) : h
  l.x = at.x
  l.y = at.y
  l.cast = now
  // Choosing a civilization in the middle of an ongoing relic effect
  // cannot retroactively grant a second opening or change its shape.
  const family = b.teams[s].primary
  if (family) l.family = family
  else delete l.family
  l.ready = now + LEGEND_COOLDOWN
  b.game.emit('siege', s, l)
  pulse(b, s, l, true)
  if (l.family === 'savage') warCry(b, s, true)
  return true
}

export function tickLegend(b: Basin) {
  for (const s of SIDES) tickSide(b, s)
  const guestCast = b.realms?.team(1).legend?.cast
  // War Cry outlasts even the longest spell. Skip switching the entire
  // kingdom back in once the guest has no lingering effects.
  if (guestCast && b.game.tick - guestCast < CRY_DURATION)
    b.game.asCaptain(1, () => tickSide(b, 0))
}

function tickSide(b: Basin, s: Side) {
  // The controller can cast on odd frames. Basin updates on even frames, so
  // round elapsed time down to a complete 30 Hz simulation step.
  const l = b.teams[s].legend
  if (!l?.cast) return
  const elapsed = (b.game.tick - l.cast) & ~1
  if (elapsed <= 0) return
  if (l.family === 'industry' && elapsed === SIEGE_DELAY) {
    b.game.emit('siege', s, l)
    strike(b, s, l, true)
  }
  if (l.family === 'arcane' && elapsed === ECHO_DELAY) {
    b.game.emit('siege', s, l)
    pulse(b, s, l, true)
  }
  if (l.family === 'savage' && elapsed < CRY_DURATION && elapsed % 30 === 0) warCry(b, s, false)
  if (l.id === 'frost') return
  const interval = l.id === 'phoenix' ? 60 : 30
  if (elapsed <= 60 * LEGEND_DURATION[l.id] && elapsed % interval === 0) pulse(b, s, l, false)
}
