import { SHARES, TYPES, type Assignment, type Destination, type Share } from './game/content'
import { CAMPS, FIELD, clamp, dist2, foe, type Frame, type Side, type Vec, type Unit } from './game/model'
import { center, destination, estimate, picks } from './game/squads'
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
  eta?: number
  op: Assignment['op']
  existing: boolean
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
  clear() {
    this.cancel()
    this.pending.clear()
    this.frame = undefined
  }
  sticky = false
  preview: TacticalPreview | null = null
  get active() {
    return this.point !== null
  }
  get available() {
    return !!this.frame?.basin
  }
  get hasSquads() {
    return !!this.pending.size || !!this.frame?.basin?.teams[this.side].squads.some(Boolean)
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
    else if (this.active) this.rebuild()
  }
  cancel() {
    this.preview = null
    this.point = null
    this.sticky = false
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
    this.op = 'send'
    this.size = 1
    this.id = id ?? (t.squads.findIndex((q, i) => !q && !this.pending.has(i + 1)) + 1 || 1)
    this.targets = [
      ...v.sites,
      ...v.buildings.filter((p) => p.hp && !p.vacant && (!p.span || p.kind === 'gate')),
      CAMPS[foe(s)],
      CAMPS[s],
    ]
      .sort((a, b) => dist2(a, h) - dist2(b, h))
      .map((p) => ({ x: p.x, y: p.y }))
    this.point = at ?? t.squads[this.id - 1] ?? this.targets[0] ?? h
    this.cursor = at ? -1 : 0
    this.rebuild()
  }
  change(point: Vec) {
    if (!this.active) return
    this.point = point
    this.cursor = -1
    this.rebuild()
  }
  slot(id: number) {
    if (!this.active) return
    this.id = id
    this.op = 'send'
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
        (this.targets.length + (this.cursor < 0 ? (dir < 0 ? 0 : -1) : this.cursor) + dir) % this.targets.length
      this.point = this.targets[this.cursor]
      this.op = 'send'
    } else if (['Minus', 'Equal', 'NumpadAdd', 'NumpadSubtract'].includes(code)) {
      this.adjust(code === 'Minus' || code === 'NumpadSubtract' ? -1 : 1)
      return true
    } else if (/^(Digit|Numpad)[123]$/.test(code)) {
      this.slot(Number(code.at(-1)))
      return true
    } else if (code === 'KeyB' || code === 'KeyC') {
      const next = code === 'KeyB' ? 'reinforce' : 'recall'
      if (this.preview?.existing && (next !== 'reinforce' || this.preview.goal.mission !== 'return'))
        this.op = this.op === next ? 'send' : next
    } else if (code === 'Digit4' || code === 'Numpad4') return true
    else return false
    this.rebuild()
    return true
  }
  private rebuild() {
    const f = this.frame,
      at = this.point,
      s = this.side,
      v = f?.basin
    if (!v || !at || !f) return
    const h = f.heroes[s],
      t = v.teams[s],
      old = t.squads[this.id - 1]
    let goal = destination(v, s, h, f.armies[foe(s)], at, !!old)
    if (old && old.mission === 'return' && this.op === 'reinforce') this.op = 'recall'
    if (old && this.op === 'reinforce') goal = old
    if (old && this.op === 'recall') goal = { mission: 'return', site: -1, post: -1, x: h.x, y: h.y }
    const existing = !!old
    const size = SHARES[this.size]
    const assigned = f.armies[s].filter((u) => u.hp && u.group === this.id)
    const soldier = f.armies[s][h.slot]
    if (h.hp && soldier?.group === this.id && !soldier.hp)
      assigned.push({ ...soldier, x: h.x, y: h.y, hp: h.hp })
    const units = !existing || this.op === 'reinforce' ? picks(f.armies[s], t, goal, size) : assigned
    const origin = center(units, h)
    const extra = this.op === 'reinforce' ? assigned : []
    const ground = [...units, ...extra].filter((u) => u.kind && !TYPES[u.kind].air).length
    const needed = goal.site >= 0 && goal.mission !== 'guard' ? captureNeeded(t.ground) : 0
    this.preview = {
      id: this.id,
      goal,
      units,
      origin,
      corner: waypoint(origin, goal, v.freeze),
      size,
      ground,
      needed,
      eta: estimate(origin, goal, units, v, s),
      op: this.op,
      existing,
    }
  }
  release() {
    if (!this.active || this.sticky) return
    if (performance.now() - this.start < 230) {
      this.sticky = true
      return
    }
    return this.commit()
  }
  commit(): Assignment | undefined {
    const preview = this.preview,
      at = this.point
    this.cancel()
    if (!preview || !at) return
    const { id, goal, size, op } = preview
    if (!preview.existing) this.pending.set(id, performance.now())
    const stamp = this.frame?.basin?.teams[this.side].squads[id - 1]?.ordered
    // Commit the unsnapped input. Snapping a second time near a flag or our hero
    // could turn the displayed attack into a capture or recall.
    return {
      slot: id,
      stamp,
      op:
        goal.mission === 'return' ? 'recall' : op === 'send' ? (preview.existing ? 'retarget' : 'create') : op,
      ...onField(at),
      share: size,
    }
  }
  click(at: Vec): Assignment | undefined {
    const squads = this.frame?.basin?.teams[this.side].squads
    if (!squads) return
    if (!this.active) {
      const same = squads.findIndex((q) => q && dist2(q, at) < 87 ** 2)
      if (same >= 0) return { ...onField(at), slot: same + 1, stamp: squads[same]!.ordered, op: 'recall' }
      // With all three occupied a map click previews retargeting. It never
      // reassigns an existing group silently.
      this.begin(at, true)
      if (squads.every((q, i) => q || this.pending.has(i + 1))) return
    } else this.change(at)
    return this.commit()
  }
}
const onField = (at: Vec) => ({
  x: clamp(at.x, 34, FIELD.width - 34),
  y: clamp(at.y, 34, FIELD.height - 34),
})
export const tactics = new Tactics()
