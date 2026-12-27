import { SHARES, TYPES, type Assignment, type Destination, type Share } from './game/content'
import { CAMPS, FIELD, clamp, dist2, foe, type Frame, type Side, type Vec, type Unit } from './game/model'
import { center, destination, estimate, picks, reviewGoal } from './game/squads'
import { waypoint, captureNeeded } from './game/map'

export type TacticalPreview = {
  id: number
  goal: Destination
  units: Unit[]
  origin: Vec
  corner: Vec
  size: Share
  ground: number
  needed: number
  remaining: number
  eta?: number
  op: Assignment['op']
  existing: boolean
  order: Assignment
}
const onField = (at: Vec) => ({
  x: clamp(at.x, 34, FIELD.width - 34),
  y: clamp(at.y, 34, FIELD.height - 34),
})

// B and T preview the same soldiers, travel and authority. Only the reviewed
// objective travels with the command. The host selects its own eligible units.
export function previewOrder(
  f: Frame,
  s: Side,
  at: Vec,
  id: number,
  size: Share = 15,
  op: Assignment['op'] = 'send',
): TacticalPreview {
  const v = f.basin!,
    h = f.heroes[s],
    team = v.teams[s],
    old = team.squads[id - 1]
  const goal =
    old && op === 'recall'
      ? { mission: 'return' as const, site: -1, post: -1, x: h.x, y: h.y }
      : old && op === 'reinforce'
        ? old
        : destination(v, s, h, f.armies[foe(s)], at, !!old)
  const recall = goal.mission === 'return'
  const adding = !old || op === 'reinforce'
  const assigned = old ? f.armies[s].filter((u) => u.hp && u.group === id) : []
  const soldier = f.armies[s][h.slot]
  if (old && h.hp && soldier?.group === id && !soldier.hp)
    assigned.push({ ...soldier, x: h.x, y: h.y, hp: h.hp })
  const units = adding ? picks(f.armies[s], team, goal, size) : assigned
  const origin = center(units, h)
  const ground = (op === 'reinforce' ? [...units, ...assigned] : units).filter(
    (u) => u.kind && !TYPES[u.kind].air,
  ).length
  const remaining = Math.max(
    0,
    f.count[s] - team.squads.reduce((n, q) => n + (q?.left ?? 0), 0) - (adding ? units.length : 0),
  )
  const order: Assignment = {
    slot: id,
    ...(old ? { stamp: old.ordered } : {}),
    op: recall ? 'recall' : op === 'send' ? (old ? 'retarget' : 'create') : op,
    // Keep the original point. A second snap to an entity's center can
    // incorrectly hit a different flag or the commander at the same spot.
    ...onField(at),
    share: size,
    ...(recall ? {} : { review: reviewGoal(v, goal) }),
  }
  return {
    id,
    goal,
    units,
    origin,
    corner: waypoint(origin, goal, v.freeze),
    size,
    ground,
    needed: goal.site >= 0 && goal.mission !== 'guard' ? captureNeeded(team.ground) : 0,
    remaining,
    eta: estimate(origin, goal, units, v, s),
    op,
    existing: !!old,
    order,
  }
}

export function sameObjective(a: Assignment, b: Assignment) {
  const l = a.review,
    r = b.review
  return (
    a.slot === b.slot &&
    a.stamp === b.stamp &&
    a.op === b.op &&
    l?.mission === r?.mission &&
    l?.site === r?.site &&
    l?.post === r?.post &&
    l?.raised === r?.raised &&
    l?.serial === r?.serial
  )
}

// Only used without an aimed point. A short press previews one relevant
// objective without sacrificing the direct hold, aim and release gesture.
export function suggestedTarget(f: Frame, s: Side): Vec {
  const v = f.basin!,
    team = v.teams[s],
    a = team.signals,
    h = f.heroes[s]
  const home = Math.max(a.attack, a.warned, a.critical)
  if (home > 0 && f.tick - home < 360) return CAMPS[s]
  const risk = v.buildings[a.risk]
  if (risk && !risk.vacant && risk.owner === s) return v.sites[risk.site] ?? CAMPS[s]
  const threatened = v.sites.find((site) => site.owner === s && (site.contested || site.evacuation))
  if (threatened) return threatened
  const closest = (name: 'wagon' | 'outpost') =>
    v.sites
      .filter((site) => site.name === name && site.owner !== s && !site.spent)
      .sort((a, b) => dist2(a, h) - dist2(b, h))[0]
  return (
    closest('wagon') ??
    (v.sites[s]?.owner !== s ? v.sites[s] : undefined) ??
    closest('outpost') ??
    v.sites[2] ??
    CAMPS[s]
  )
}

class Tactics {
  private frame?: Frame
  private side: Side = 0
  private point: Vec | null = null
  private cursor = -1
  private targets: Vec[] = []
  private id = 1
  private size = 1
  private op: Assignment['op'] = 'send'
  private start = 0
  private pending = new Map<number, number>()
  private locked = false
  private changed = false
  private needsSlot = false
  more = false
  sticky = false
  preview: TacticalPreview | null = null
  clear() {
    this.cancel()
    this.pending.clear()
    this.frame = undefined
  }
  get active() {
    return this.point !== null
  }
  get available() {
    return !!this.frame?.basin
  }
  get hasSquads() {
    return !!this.pending.size || !!this.frame?.basin?.teams[this.side].squads.some(Boolean)
  }
  get releaseReady() {
    return !this.sticky && performance.now() - this.start >= 230 && !this.blocked
  }
  get blocked() {
    if (this.needsSlot) return 'slot'
    if (this.changed) return 'changed'
    if (this.pending.has(this.id)) return 'pending'
    if (!this.preview?.units.length) return 'empty'
  }
  refresh(f: Frame, s: Side) {
    if (this.frame?.round !== f.round || this.side !== s) this.clear()
    this.frame = f
    this.side = s
    const slots = f.basin?.teams[s].squads
    for (const [i, time] of this.pending)
      if (slots?.[i - 1] || performance.now() - time > 1600) this.pending.delete(i)
    if (this.preview?.existing && !slots?.[this.id - 1]) this.cancel()
    if (!f.basin || f.outcome !== null) this.cancel()
    else if (this.active) this.rebuild(true)
  }
  cancel() {
    this.preview = null
    this.point = null
    this.sticky = this.locked = this.changed = this.needsSlot = this.more = false
    this.cursor = -1
    this.targets = []
  }
  begin(at?: Vec, sticky = false, id?: number) {
    const f = this.frame,
      s = this.side,
      v = f?.basin
    if (!f || !v) return
    this.cancel()
    this.start = performance.now()
    this.sticky = sticky
    const h = f.heroes[s],
      t = v.teams[s]
    this.size = 1
    const free = t.squads.findIndex((q, i) => !q && !this.pending.has(i + 1))
    this.id = id ?? (free < 0 ? 1 : free + 1)
    this.needsSlot = !id && free < 0
    this.more = this.needsSlot || !!id
    const existing = t.squads[this.id - 1]
    this.op = existing && id && !at ? 'recall' : 'send'
    this.targets = [
      ...v.sites,
      ...v.buildings.filter((p) => p.hp && !p.vacant && (!p.span || p.kind === 'gate')),
      CAMPS[foe(s)],
      CAMPS[s],
    ]
      .sort((a, b) => dist2(a, h) - dist2(b, h))
      .map(onField)
    this.point = onField(at ?? (id ? existing : undefined) ?? suggestedTarget(f, s))
    this.cursor = this.targets.findIndex((p) => dist2(p, this.point!) < 1)
    this.locked = sticky
    this.rebuild()
  }
  // B's More button opens the advanced controls without issuing an order.
  // Keep the reviewed point fixed while the player moves to those controls.
  inspect(at: Vec, id?: number) {
    this.begin(at, true, id)
    if (!this.active) return
    this.more = true
    if (id && this.preview?.existing) this.key('KeyB')
  }
  change(point: Vec) {
    if (!this.active || this.locked) return
    this.retarget(point)
  }
  private retarget(point: Vec) {
    this.point = onField(point)
    this.cursor = -1
    this.changed = false
    this.rebuild()
  }
  slot(id: number) {
    if (!this.active || id < 1 || id > 3) return
    this.id = id
    this.op = 'send'
    this.needsSlot = this.changed = false
    this.more = true
    this.rebuild()
  }
  adjust(d: number) {
    this.size = Math.max(0, Math.min(SHARES.length - 1, this.size + Math.sign(d)))
    this.rebuild()
  }
  key(code: string) {
    if (!this.active) return false
    if (/^Arrow/.test(code)) {
      const dir = code === 'ArrowLeft' || code === 'ArrowUp' ? -1 : 1
      this.cursor =
        (this.targets.length + (this.cursor < 0 ? (dir < 0 ? 0 : -1) : this.cursor) + dir) %
        this.targets.length
      this.point = this.targets[this.cursor]
      this.op = 'send'
      this.changed = false
      this.locked = this.sticky
    } else if (code === 'Tab') {
      this.more = !this.more
      this.locked = this.sticky
      return true
    } else if (['Minus', 'Equal', 'NumpadAdd', 'NumpadSubtract'].includes(code)) {
      this.adjust(code === 'Minus' || code === 'NumpadSubtract' ? -1 : 1)
      return true
    } else if (/^(Digit|Numpad)[123]$/.test(code)) {
      this.slot(Number(code.at(-1)))
      return true
    } else if (code === 'KeyB' || code === 'KeyC') {
      const next = code === 'KeyB' ? 'reinforce' : 'recall'
      if (
        !this.needsSlot &&
        this.preview?.existing &&
        (next !== 'reinforce' ||
          this.frame?.basin?.teams[this.side].squads[this.id - 1]?.mission !== 'return')
      ) {
        this.op = this.op === next ? 'send' : next
        this.changed = false
        this.more = true
      }
    } else if (code === 'Digit4' || code === 'Numpad4') return true
    else return false
    this.rebuild()
    return true
  }
  private rebuild(live = false) {
    const f = this.frame,
      at = this.point
    if (!f?.basin || !at) return
    const p = previewOrder(f, this.side, at, this.id, SHARES[this.size], this.op)
    if (live && this.preview && !sameObjective(this.preview.order, p.order)) {
      // A capture or reused slot is a new decision. A held release cannot
      // authorize it. Arrows, a deliberate slot choice or fresh aim can.
      this.changed = this.sticky = true
    }
    this.preview = p
  }
  release() {
    if (!this.active || this.sticky) return
    if (!this.releaseReady) {
      this.sticky = true
      return
    }
    return this.commit()
  }
  commit(): Assignment | undefined {
    if (!this.preview || this.blocked) return
    const { id, order, existing } = this.preview
    this.cancel()
    if (!existing) this.pending.set(id, performance.now())
    return order
  }
  click(at: Vec): Assignment | undefined {
    const squads = this.frame?.basin?.teams[this.side].squads
    if (!squads) return
    if (!this.active) {
      const same = squads.findIndex((q) => q && dist2(q, at) < 87 ** 2)
      if (same >= 0) return { ...onField(at), slot: same + 1, stamp: squads[same]!.ordered, op: 'recall' }
      this.begin(at, true)
    } else this.retarget(at)
    return this.commit()
  }
}
export const tactics = new Tactics()
