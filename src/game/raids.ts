import type { Basin } from './basin'
import { TYPES, type Creature, type WorldEvent } from './content'
import { FIELD, MID, SIDES, dist2, sign, clamp, type Vec } from './model'
import { contain, eventPoints, isWater } from './map'
import { threatSize } from './threat'

const health: Record<Creature, number> = {
  guard: 71,
  wolf: 49,
  raider: 68,
  zombie: 144,
  caller: 1640,
  chief: 410,
  invader: 114,
  drake: 423,
  saucer: 378,
  colossus: 376,
  overlord: 1210,
}

// Both banks get the same total cost. Extra troops can concentrate
// substantially more ranged fire, but not in proportion to army size.
export const tier = (size: number) => (size < 100 ? 0 : size < 250 ? 1 : 2)
// Each bank can sustain four waves of infection, but only one wave of
// pending bites at a time. The rest of the snapshot belongs to the horde.
export const tide = (size: number) => [24, 50, 100][tier(size)]
export const curseCap = (size: number) => Math.ceil(size * 0.12)
export const BITE_SECONDS = 5
export const outbreakLimit = (size: number) => 4 * curseCap(size)
export function vitality(kind: Creature, size: number, stage: number, local: boolean) {
  const hp = health[kind]
  if (local) return hp
  const growth = Math.max(0, stage - 1)
  const scale =
    kind === 'wolf' || kind === 'raider' ? 0.08 : kind === 'zombie' || kind === 'invader' ? 0.16 : 0.27
  return Math.round(hp * (1 + tier(size) * scale + growth * scale))
}

export class Graveyards {
  private graves: { x: number; y: number; at: number }[] = []
  remember(u: Vec, tick: number) {
    this.graves.push({ x: u.x, y: u.y, at: tick })
    if (this.graves.length > 180) this.graves.shift()
  }
  entries(b: Basin, event: WorldEvent) {
    const points = eventPoints(event.name, event.route)
    if (event.name === 'eruption') {
      // A vent opens at each commander's last reported position. It is
      // fixed in the world for the entire warning and the eruption.
      return SIDES.map((s) => {
        const h = b.game.heroes[s]
        const p = h.hp ? h : (b.units(s).find((u) => u.hp) ?? h)
        return { x: p.x, y: p.y }
      })
    }
    if (event.name !== 'blood') return points
    // Pinch the central crossing from both banks. A recent battlefield
    // can pull the horde along its bank, but never into a starting camp.
    for (const s of SIDES) {
      points[s] = { x: MID.x - 192 * sign(s), y: MID.y + (event.route ? -154 : 154) }
      const rows = this.graves.filter((g) => b.game.tick - g.at < 90 * 60 && (MID.x - g.x) * sign(s) > -95)
      let best = 3
      for (const p of rows) {
        let count = 0
        for (const q of rows) if (dist2(p, q) < 180 ** 2) count++
        if (count <= best) continue
        const x = clamp((MID.x - p.x) * sign(s), 192, 550)
        const at = {
          x: MID.x - x * sign(s),
          y: clamp(p.y + (event.route ? 190 : -190), MID.y-314, MID.y+314),
        }
        if (b.buildings.some((post) => post.hp && dist2(at, post) < 149 ** 2)) continue
        points[s] = at
        best = count
      }
      // The opposite flank stays visible throughout the warning. A fight
      // near the south road can pull the main outbreak south even when
      // the calendar had originally selected the north.
      points.push({ x: MID.x - 385 * sign(s), y: MID.y + (points[s].y < MID.y ? 437 : -437) })
    }
    return points
  }
}

export function ground(b: Basin, p: Vec) {
  p.x = clamp(p.x, 35, FIELD.width - 35)
  p.y = clamp(p.y, 35, FIELD.height - 35)
  if (isWater(p, b.freeze)) p.x = MID.x + (p.x < MID.x ? -80 : 80)
  contain(p, b, -1)
  return p
}

// Aim once, then allow the player to leave the marker. An active boss
// projects energy on both banks even if nobody is crossing the bridge.
export function hazard(b: Basin, event: WorldEvent, beat: number) {
  const { name } = event
  const boss = name === 'boss'
  if (event.left < (name === 'eruption' ? 5.5 : 2)) return
  if (!boss && name !== 'storm' && name !== 'eruption') return
  const source = boss ? b.creatures.find((m) => m.kind === 'overlord' && m.hp) : undefined
  if (boss && !source) return
  const level = tier(threatSize(b.game, event))
  for (const s of SIDES) {
    const h = b.game.heroes[s]
    const army = b.units(s).filter((u) => u.hp && !TYPES[u.kind].air)
    const lava = name === 'eruption'
    const ring = event.points[s]
    const dx = sign(s) * Math.sin(beat * 2.41) * 76
    const dy = Math.cos(beat * 2.41) * 76
    const target = lava
      ? { x: ring.x + dx, y: ring.y + dy }
      : h.hp && beat % 2
        ? h
        : (army[(beat * 29) % army.length] ?? (h.hp ? h : null))
    if (!target) continue
    if (
      s &&
      b.zones.some((z) => z.owner === -1 && z.source === -1 && dist2({ x: z.tx, y: z.ty }, target) < 80 ** 2)
    )
      continue
    const r = 44 + level * 10
    b.fight.warn(
      lava ? 'dive' : 'spell',
      -1,
      source ?? target,
      target,
      r,
      lava ? 1.85 : 1.56,
      lava ? 24 : boss ? 25 : 22,
    )
  }
}
