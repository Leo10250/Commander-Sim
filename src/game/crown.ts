import type { Basin } from './basin'
import { hostileCreatures } from './cityWatch'
import { dist2, type Fighter, type Vec } from './model'
import { enemyHeroes, enemyTroops } from './kingdomCombat'
import { segment } from './weapons'
import { impact } from './contact'

export const BLADE_REACH = 396
export type Crown = Vec & {
  blades: number
  at: number
  volley?: Volley
}
type Volley = Vec & { dir: number; blades: number; heavy: boolean; at: number; hits: Vec[] }

// Combat and rendering use the same lanes. A held attack splits the
// swords into a much wider fan, with a bright central blade.
export function bladeFan(v: Volley) {
  const count = v.heavy ? v.blades * 2 + 1 : v.blades
  const step = v.heavy ? Math.min(.23, Math.PI / (count - 1)) : .095
  return Array.from({ length: count }, (_, i) => {
    const angle = v.dir + (i - (count - 1) / 2) * step
    return { x: v.x + Math.cos(angle) * BLADE_REACH, y: v.y + Math.sin(angle) * BLADE_REACH }
  })
}

export function bladeVolley(crown:Crown, h:Vec & {dir:number}, heavy:boolean, tick:number, blocked?:(p:Vec)=>boolean) {
  const { x, y, dir } = h
  const volley: Volley = { x, y, dir, blades: crown.blades, heavy, at: tick, hits: [] }
  crown.volley = volley
  const fan = bladeFan(volley)
  const power = (heavy ? 245 : 86) + (crown.blades - 3) * 12
  // A target crossed by several blades takes one hit. Troops, beasts
  // and the enemy commander keep their own armor and death rules.
  const hit = (p: Vec & { hp: number }) => {
    if (!p.hp || dist2(h, p) > BLADE_REACH ** 2 ||
        !fan.some(end => segment(p, h, end, heavy ? 46 : 21)) || blocked?.(p)) return false
    if (volley.hits.length < 10) volley.hits.push({ x: p.x, y: p.y })
    return true
  }
  return {hit,power}
}

export function releaseBlades(b: Basin, h: Fighter, heavy: boolean) {
  const s = h.side, crown = b.teams[s].crown
  if (!crown || !h.hp || h.back) return
  const {hit,power} = bladeVolley(crown,h,heavy,b.game.tick,p=>b.fight.blocked(h,p,s))
  for (const m of hostileCreatures(b,s,b.game.ownerOf(h))) if (hit(m)) {
    const before = m.hp
    if (b.wild.damage(m, power, s, heavy, true)) h.kills++
    impact(b,h,m,before,'blade')
  }
  for (const u of enemyTroops(b, h)) if (hit(u)) {
    const before = u.hp
    if (b.fight.hurt(u, power, h, true)) h.kills++
    impact(b,h,u,before,'blade')
  }
  for (const other of enemyHeroes(b, h)) if (hit(other)) {
    b.game.hitHero(other, h, power, heavy ? 36 : 8, 'projectile')
    if (!other.hp && !other.back) b.gain(s)
  }
}
