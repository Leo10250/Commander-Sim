import type { Infantry } from './army'
import type { Basin } from './basin'
import type { Formation } from './formation'
import {
  CAMPS,
  CAMP_RADIUS,
  SIEGE_RADIUS,
  clamp,
  dist2,
  facing,
  foe,
  sign,
  type Fighter,
  type Side,
  type Vec,
} from './model'
import { TYPES, isSupport, type Mob, type Structure } from './content'
import { buildingRadius, fortification, waypoint } from './map'

type Target = Infantry | Fighter | Mob | Structure
const dt = 1 / 30
const marks = new WeakMap<Infantry, Target>()
function hurt(b: Basin, u: Infantry, mark: Target | undefined) {
  const s = u.side,
    e = foe(s),
    t = b.teams[s],
    spec = TYPES[u.kind],
    g = b.game
  const h = g.heroes[s],
    at = mark ?? CAMPS[e]
  const damage = spec.damage * (t.phase === 3 && t.plan.secondary === 'savage' && u.hp < spec.hp * 0.7 ? 1.28 : 1)
  const glow = t.phase === 3 && t.plan.secondary === 'arcane'
  const kind = spec.attack
  const big =
    kind === 'charge' ||
    kind === 'beam' ||
    kind === 'dive' ||
    kind === 'shell' ||
    kind === 'spell' ||
    kind === 'slam'
  const siege = mark && 'site' in mark
  u.swing = 0.24
  u.dir = facing(u, at)
  if (!mark) {
    if (spec.air) return
    g.campHit(e, kind === 'ram' ? 25 : big ? 15 : spec.reach > 100 ? 4 : 7, u)
  } else if (big) {
    const lane = kind === 'charge' || kind === 'beam'
    const to = lane
      ? { x: u.x + Math.cos(u.dir) * (spec.reach + 20), y: u.y + Math.sin(u.dir) * (spec.reach + 20) }
      : mark
    const radius = lane ? 26 : kind === 'shell' ? (glow ? 84 : 55) : u.kind === 'titan' ? 92 : 64
    if (
      !b.fight.warn(
        kind,
        s,
        u,
        to,
        radius,
        kind === 'shell' ? 1.37 : 1.11,
        Math.round(damage * (glow ? 1.15 : 1)),
        u,
      )
    ) {
      u.wait = 0.28
      return
    }
  } else {
    if (kind === 'arrow' || kind === 'shot') b.fight.tracer(kind, s, u, at)
    if (siege) {
      b.land.hit(mark, kind === 'ram' ? 172 : damage * (spec.reach >= 100 ? 0.33 : 0.8), s)
    } else if ('id' in mark) {
      if (b.wild.damage(mark, Math.round(damage), s, false, false, u)) u.merit += 2
    } else if ('formation' in mark) {
      const bonus = u.kind === 'pike' && TYPES[mark.kind].job === 'raid' ? 2 : 1
      if (b.fight.hurt(mark, damage * bonus * 0.34, u)) u.merit++
    } else {
      const hp = mark.hp
      g.hitHero(mark, u, Math.round(damage * 1.42), 3)
      if (hp > 0 && !mark.hp && !mark.back) b.gain(s, u)
    }
  }
  if (spec.job === 'raid' && u.kind !== 'hunter') u.retiring = 1.8
  u.wait =
    spec.period * (0.91 + b.random() * 0.2) * (h.buff > 0 ? (t.plan.specialty === 'warlord' ? 0.56 : 0.68) : 1)
}

function select(b: Basin, u: Infantry, home: Vec, direct: boolean, hold: boolean, back: boolean) {
  const s = u.side,
    e = foe(s),
    g = b.game,
    spec = TYPES[u.kind]
  const raider = spec.job === 'raid' && u.kind !== 'hunter'
  const siege = spec.attack === 'ram' || spec.attack === 'shell'
  const range = spec.reach
  const far = range >= 100
  const distance = u.duty ? 32 : far ? range + 19 : raider ? 172 : siege ? 231 : 111
  let mark: Target | undefined,
    best = Infinity
  const pick = (v: Target, d: number, bias = 1, radius = 0) => {
    if (!v.hp || d * bias >= best || d > (distance + radius) ** 2) return
    const onPath = (v.x - u.x) * (home.x - u.x) + (v.y - u.y) * (home.y - u.y) > 0
    const near = d < (range + radius) ** 2
    if (!near && !direct && ((back && !onPath) || (hold && dist2(home, v) > 125 ** 2))) return
    if (!near && back && d > 81 ** 2) return
    if (far && spec.attack !== 'shell' && !spec.air && b.blocked(u, v, s)) return
    best = d * bias
    mark = v
  }
  const enemy = g.heroes[e]
  pick(enemy, dist2(u, enemy), 0.86)
  g.army.nearby(u, distance, (v, d) => {
    if (v.side !== e || (TYPES[v.kind].air && !far && !spec.air && v.retiring <= 0)) return
    const priority = raider && (isSupport(v.kind) || v.duty) ? 0.22 : siege ? 1.45 : 1
    pick(v, d, priority)
  })
  for (const m of b.creatures) {
    const d = dist2(u, m)
    if (d < distance ** 2) pick(m, d, m.kind === 'guard' ? 1.2 : 0.94)
  }
  for (const p of b.buildings)
    if (p.owner === e && p.hp) {
      const bias = siege ? 0.06 : fortification(p.kind) ? 0.86 : 1.46
      pick(p, dist2(u, p), bias, buildingRadius(p.kind))
    }
  return mark
}

export function maneuver(b: Basin, s: Side, group: Formation) {
  const g = b.game,
    hero = g.heroes[s],
    e = foe(s),
    enemy = g.heroes[e],
    camp = CAMPS[e],
    team = b.teams[s]
  const dir = sign(s),
    push = hero.order === 'charge',
    follow = hero.order === 'follow'
  const retreat = b.retreat(s)
  const post = team.rally >= 0 ? b.sites[team.rally] : null
  const safe = post && post.owner === s && !post.contested ? post : CAMPS[s]
  const attackCamp = (push && !retreat) || (follow && dist2(hero, camp) <= SIEGE_RADIUS ** 2)
  const width = Math.sqrt(g.size)
  const smith = b.has(s, 'smith')
  const front = b.units(s).find((v) => v.hp && TYPES[v.kind].job === 'line' && !v.duty && !v.detached)
  for (const u of b.units(s)) {
    if (!u.hp) continue
    u.hurt = Math.max(0, u.hurt - dt)
    u.swing = Math.max(0, u.swing - dt)
    u.wait -= dt
    u.stun -= dt
    u.retiring -= dt
    u.vx = u.vy = 0
    u.moving = false
    if (u.stun > 0 || g.army.chops[s]?.slot === u.slot || b.fight.locked(u)) continue
    const k = u.kind,
      spec = TYPES[k]
    const raid = spec.job === 'raid' && k !== 'hunter'
    const support = spec.job === 'support' || k === 'healer'
    const segment = u.detached ? team.squad : null
    const pin = !segment && isSupport(k) ? team.pin : null
    const focus = u.duty ?? segment ?? pin
    const advance =
      (!focus && attackCamp) ||
      !!(segment && (segment.order === 'charge' || (!segment.order && dist2(segment, camp) < SIEGE_RADIUS ** 2)))
    const original = hero.post ?? hero
    const active = focus ?? (retreat ? safe : advance ? camp : original)
    let tx = active.x,
      ty = active.y
    if (!focus) {
      if (advance) {
        const d = Math.abs(u.x - camp.x)
        const widening = clamp((d - 140) / 560, 0, 1)
        ty += u.row * 22 * widening
        if (raid && d > 390) ty += (u.row > 0 ? 1 : -1) * 85
      } else if (!retreat) {
        tx = group.center.x + u.formation.x
        ty = group.center.y + u.formation.y
        if (support || u.kind === 'builder') {
          const behind = 58 + width * 5 + (u.slot % 3) * 22,
            across = dir * Math.sin(u.slot * 2.63) * width * 13
          const heading = follow ? group.direction : { x: dir, y: 0 }
          tx = original.x - heading.x * behind - heading.y * across
          ty = original.y - heading.y * behind + heading.x * across
        }
      }
    } else if (!u.duty) {
      const a = u.slot * 2.4,
        r = pin ? Math.sqrt(u.slot % 38) * 14 : 18 + (u.slot % 4) * 14
      tx += dir * Math.cos(a) * r
      ty += Math.sin(a) * r
    }
    const closeToLine = dist2(u, active) < (focus ? 112 : group.radius + 24) ** 2
    const recall = (!advance && !closeToLine) || (!segment && retreat) || !!u.duty
    const defend = !!focus || hero.order === 'hold'
    let mark: Target | undefined
    // Spend the wide search only when a ranged unit is about to shoot. A
    // pinned crew remains on its own anchor even as the main army charges.
    if (!u.duty && k === 'healer' && u.wait <= 0) {
      let saved: Infantry | undefined
      g.army.nearby(u, spec.reach, (v) => {
        if (v.side === s && v !== u && v.hp < TYPES[v.kind].hp && (!saved || v.hp < saved.hp)) saved = v
      })
      if (saved) {
        saved.hp = Math.min(TYPES[saved.kind].hp, saved.hp + spec.damage)
        u.wait = spec.period
        u.merit++
        b.fight.tracer('shot', s, u, saved)
      }
    }
    if (k !== 'healer' && (!raid || u.retiring <= 0)) {
      // Stagger idle scans over three simulation steps. Recheck the target
      // just before attacking, and react immediately to a changed order.
      const cached = marks.get(u)
      if ((cached && u.wait <= 0) || (g.tick / 2 + u.slot) % 3 === 0 || hero.orderTick + 2 >= g.tick) {
        mark = select(b, u, active, advance, defend, recall)
        if (mark) marks.set(u, mark)
        else marks.delete(u)
      } else if (cached?.hp) mark = cached
    }
    const radius = mark && 'site' in mark ? buildingRadius(mark.kind) : 0
    // An unsupported archer must enter the siege ring before shooting.
    // Otherwise the last ground unit can stand at maximum range forever.
    const siegeReach = Math.min(CAMP_RADIUS + spec.reach - 5, g.exposed[e] ? Infinity : SIEGE_RADIUS - 5)
    const close = mark
      ? dist2(u, mark) <= (spec.reach + radius) ** 2
      : advance &&
        !spec.air &&
        k !== 'healer' &&
        dist2(u, camp) < siegeReach ** 2 &&
        (spec.attack === 'shell' || !b.blocked(u, camp, s))
    if (mark && !close && !pin && !u.duty) {
      const may =
        advance ||
        (segment && dist2(mark, segment) < 132 ** 2) ||
        (!segment && !retreat && group.canPursue(mark, follow))
      if (may) {
        tx = mark.x
        ty = mark.y
      }
    }
    if (close) {
      const offset = facing(u, mark ?? camp) - u.dir
      const delta = Math.atan2(Math.sin(offset), Math.cos(offset))
      const turning = k === 'tank' && Math.abs(delta) > 0.115
      if (turning)
        u.dir = Math.atan2(Math.sin(u.dir + Math.sign(delta) * 0.073), Math.cos(u.dir + Math.sign(delta) * 0.073))
      if (u.wait <= 0 && !turning) {
        hurt(b, u, mark)
        if (smith) u.wait *= 0.9
      }
      const blocked = mark && (mark.x - u.x) * (tx - u.x) + (mark.y - u.y) * (ty - u.y) > 0
      if ((!recall || (blocked && !retreat)) && !pin && !u.duty) {
        tx = u.x
        ty = u.y
      }
    }
    if (u.pass > 0 && !pin && !u.duty && !segment && !retreat) {
      u.pass -= dt
      tx = u.x - dir * 86
      ty = u.y + Math.sign(u.row) * 25
    }
    if (raid && u.retiring > 0) {
      tx = u.x - dir * 115
      ty = u.y + Math.sign(u.row) * 65
    }
    if (k === 'healer' && advance) {
      if (front) {
        tx = front.x - dir * 84
        ty = front.y + u.row * 3
      }
    }
    if (pin && closeToLine && dist2(u, { x: tx, y: ty }) < 12 ** 2) {
      tx = u.x
      ty = u.y
    }
    const goal = spec.air ? { x: tx, y: ty } : waypoint(u, { x: tx, y: ty }, b.freeze)
    let dx = goal.x - u.x,
      dy = goal.y - u.y
    if (!close && !spec.air)
      for (const p of b.buildings) {
        if (!p.hp || !fortification(p.kind) || p.owner !== s || dist2(u, p) > 112 ** 2 || u.duty === p) continue
        if ((p.x - u.x) * dx + (p.y - u.y) * dy <= 0 || p.kind === 'gate') continue
        // Go around friendly walls, including the two wings of a fort.
        if (Math.abs(p.x - u.x) < 73 && Math.abs(p.y - u.y) < buildingRadius(p.kind) + 25) {
          dy += (u.y >= p.y ? 1 : -1) * Math.max(Math.abs(dx) * 1.45, 65)
        }
      }
    const d = Math.hypot(dx, dy)
    const pace = u.speed * (d < 3 ? 0 : 1 / Math.max(26, d))
    let vx = dx * pace,
      vy = dy * pace
    g.army.nearby(u, 26, (v, q) => {
      if (v === u || q < 0.01 || TYPES[v.kind].air !== spec.air) return
      const f = (26 / Math.sqrt(q) - 1) * 7
      vx += (u.x - v.x) * f
      vy += (u.y - v.y) * f
    })
    for (const h of [hero, enemy])
      if (h.hp && !spec.air) {
        const q = dist2(h, u),
          r = h === hero ? 28 : 17
        if (q < r * r && q > 0) {
          const f = (r / Math.sqrt(q) - 1) * 10
          vx += (u.x - h.x) * f
          vy += (u.y - h.y) * f
        }
      }
    const scale = u.speed / Math.max(u.speed, Math.hypot(vx, vy))
    u.vx = vx * scale
    u.vy = vy * scale
    u.moving = u.vx * u.vx + u.vy * u.vy > 145
    if (!close && u.moving) u.dir = Math.atan2(dy, dx)
  }
}
