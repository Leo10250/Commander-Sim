import { TILT, clamp, dist2, type Frame, type Vec, type Side } from '../game/model'
import type { Zone } from '../game/content'
import { type Brush, rect, stamp } from './art'
import { say } from './insight'
import { GIANT_OPEN_TICKS } from '../game/giants'

const tau = 2 * Math.PI,
  ink = '#251329',
  ember = '#ff5c21',
  bone = '#ffe3a0',
  venom = '#bbff53'
const skull = ['..#####..', '.#######.', '#########', '##..#..##', '##..#..##', '.#######.', '..#.#.#..']

function ring(g: Brush, r: number, tone: string, w: number, start = 0, end = tau) {
  g.strokeStyle = tone
  g.lineWidth = w
  g.beginPath()
  g.arc(0, 0, r, start, end)
  g.stroke()
}

// This marker uses the exact projected footprint and deadline of the worker's slam.
// The bright inner sweep reaches the outer teeth at the last safe moment.
export function quakeTell(g: Brush, z: Zone, scale: number, quiet: boolean) {
  const r = z.radius,
    t = clamp(1 - z.left / z.total, 0, 1),
    edge = t > 0.73 ? '#ffea8b' : '#ff8638'
  g.save()
  g.translate(z.tx, z.ty * TILT)
  g.scale(1, TILT)
  ring(g, r, ink, 8 / scale)
  g.fillStyle = t > 0.73 ? '#ff321942' : '#8f181a36'
  g.fill()
  ring(g, r, ember, 4.7 / scale)
  ring(g, r, edge, 1.7 / scale)
  ring(g, r - 7, ink + '86', 3 / scale)
  ring(g, r - 7, bone, 3 / scale, -tau / 4, tau * (t - 0.25))
  const radius = Math.max(1, t * r)
  if (!quiet) {
    ring(g, radius, bone, 1.8 / scale)
    g.fillStyle = '#ff641c24'
    g.fill()
  }
  for (let j = 0; j < 16; j++) {
    g.rotate(tau / 16)
    g.beginPath()
    g.moveTo(r + 5, -7)
    g.lineTo(r - (j % 4 ? 10 : 17), 0)
    g.lineTo(r + 5, 7)
    g.closePath()
    g.lineWidth = 2 / scale
    g.strokeStyle = ink
    g.stroke()
    g.fillStyle = j / 16 < t ? bone : ember
    g.fill()
  }
  g.restore()
}

function fissures(g: Brush, r: number, t: number, quiet: boolean) {
  const step = quiet ? 1 : Math.min(1, t * 4 + 0.12)
  g.save()
  g.scale(1, TILT)
  for (let i = 0; i < 11; i++) {
    g.rotate(tau / 11)
    const d = r * (0.67 + 0.32 * Math.sin(i * 2.7) ** 2) * step
    g.beginPath()
    g.moveTo(d * 0.08, 1)
    g.lineTo(d * 0.26, -d * 0.06)
    g.lineTo(d * 0.34, d * 0.07)
    g.lineTo(d * 0.54, 0)
    g.lineTo(d * 0.61, d * 0.08)
    g.lineTo(d, 0.1 * d * Math.cos(i * 7))
    g.moveTo(d * 0.54, 0)
    g.lineTo(d * 0.61, -d * 0.08)
    g.lineTo(d * 0.79, -d * 0.12)
    g.strokeStyle = ink + 'db'
    g.lineWidth = 5
    g.stroke()
    g.strokeStyle = ember
    g.lineWidth = 2.6
    g.stroke()
    g.strokeStyle = bone
    g.lineWidth = 1.1
    g.stroke()
  }
  ring(g, r * step, ink + 'ba', 6)
  ring(g, r * step, bone, 3)
  g.restore()
  if (!quiet)
    for (let i = 0; i < 26; i++) {
      const angle = i * 2.4,
        dist = (0.48 + 0.51 * Math.sin(i * 19) ** 2) * r * Math.sqrt(t)
      const x = Math.cos(angle) * dist,
        y = Math.sin(angle) * dist * TILT - 4 * t * (1 - t) * (27 + (i % 5) * 10)
      const size = i % 3 ? 4 : 8
      rect(g, ink, x - size / 2, y - size / 2, size, size)
      rect(g, i % 3 ? bone : ember, x - size / 2, y - size / 2, size - 1, 2)
    }
}

type Mark = Vec & { at: number; radius: number; side?: Side }
type State = { f: Frame; marks: Mark[] }
const states = new WeakMap<Brush, State>()
const victim = (f: Frame, side: Side, slot: number) =>
  f.heroes[side].slot === slot ? f.heroes[side] : f.armies[side][slot]
function advance(g: Brush, f: Frame) {
  const old = states.get(g),
    v = f.basin!
  const prev = old?.f
  if (
    !old ||
    !prev?.basin ||
    f.round !== prev.round ||
    f.tick < prev.tick ||
    f.tick - prev.tick > 24 ||
    v.event?.serial !== prev.basin.event?.serial ||
    v.event?.name !== prev.basin.event?.name
  ) {
    states.set(g, { f, marks: [] })
    return []
  }
  if (prev.tick === f.tick) return old.marks
  old.f = f
  const marks = (old.marks = old.marks.filter((m) => f.tick - m.at < 48))
  if (v.event?.name === 'giants') {
    for (const z of prev.basin.zones) {
      if (
        z.owner !== -1 ||
        z.kind !== 'slam' ||
        z.radius < 130 ||
        z.left > (f.tick - prev.tick + 1) / 60 ||
        !(
          v.creatures.some(
            (m) => m.id === -z.source - 2 && (m.openUntil ?? 0) > prev.tick + GIANT_OPEN_TICKS,
          ) || f.fx.some((e) => e.kind === 'siege' && Math.abs(e.x - z.tx) < 2 && Math.abs(e.y - z.ty) < 2)
        )
      )
        continue
      marks.push({ x: z.tx, y: z.ty, radius: z.radius, at: f.tick })
    }
  } else if (v.event?.name === 'blood' && prev.basin.bites.length) {
    const seen = new Set(prev.basin.creatures.map((m) => m.id))
    const raised = v.creatures.filter((m) => m.kind === 'zombie' && !seen.has(m.id))
    for (const q of prev.basin.bites) {
      if (!raised.length) break
      const before = victim(prev, q.side, q.slot)
      if (!before?.hp || victim(f, q.side, q.slot)?.hp) continue
      const at = raised.findIndex((m) => dist2(m, before) < 39 ** 2)
      if (at < 0) continue
      const m = raised.splice(at, 1)[0]
      marks.push({ x: m.x, y: m.y, at: f.tick, radius: 30, side: q.side })
    }
  }
  return marks
}

type Label = (at: Vec, dy: number, what: string, color?: string, size?: number) => void
export function dreadFX(g: Brush, f: Frame, me: Side, scale: number, quiet: boolean, text: Label) {
  const v = f.basin!
  if (v.event?.name !== 'blood' && v.event?.name !== 'giants' && !v.bites.length) return
  const marks = advance(g, f)
  let labels = 0
  for (const m of marks) {
    const time = (f.tick - m.at) / 48
    g.save()
    g.translate(m.x, m.y * TILT)
    g.globalAlpha *= 1 - time * time
    if (m.side === undefined) fissures(g, m.radius, time, quiet)
    else {
      const r = quiet ? 27 : 10 + 22 * Math.sqrt(time)
      g.save()
      g.scale(1, TILT)
      ring(g, r, ink, 5)
      ring(g, r, venom, 2.8)
      g.fillStyle = '#86ff611c'
      g.fill()
      g.restore()
      const y = quiet ? -39 : -29 - time * 22
      g.save()
      g.translate(0, y)
      g.scale(1.7, 1.7)
      rect(g, ink, -5, -4, 11, 9)
      stamp(g, skull, -4, -3, { '#': venom })
      g.restore()
      if (!quiet)
        for (let j = 0; j < 9; j++)
          rect(g, venom, r * Math.cos(j * 2.4), Math.sin(j * 2.4) * 15 - time * 53, 3, 4)
    }
    g.restore()
    if (m.side === me && labels++ < 1) text(m, -76, say('Turned!', '尸变！'), venom, 15)
  }
  const shown: Vec[] = []
  for (const q of v.bites) {
    const u = victim(f, q.side, q.slot)
    if (!u?.hp) continue
    const danger = q.left <= 1.5,
      c = danger ? '#ff9964' : venom
    const lead = q.side === me && shown.length < 3 && !shown.some((p) => dist2(p, u) * scale ** 2 < 116 ** 2)
    if (lead) shown.push(u)
    const source = lead && v.creatures.find((m) => m.id === q.by && m.hp)
    g.save()
    if (source) {
      g.strokeStyle = venom + 'ab'
      g.lineWidth = 1.5 / scale
      g.setLineDash([4, 5])
      g.beginPath()
      g.moveTo(source.x, source.y * TILT - 8)
      g.lineTo(u.x, u.y * TILT - 7)
      g.stroke()
      g.setLineDash([])
    }
    g.translate(u.x, u.y * TILT)
    g.beginPath()
    g.ellipse(0, -1, 12, 8, 0, 0, tau)
    g.strokeStyle = ink
    g.lineWidth = 4
    g.stroke()
    g.strokeStyle = c
    g.lineWidth = 2
    g.stroke()
    g.translate(0, -28)
    g.scale(1 / scale, 1 / scale)
    if (!lead) g.scale(0.63, 0.63)
    ring(g, 8, ink, 3)
    g.fillStyle = ink
    g.fill()
    ring(g, 8, c, 2, -tau / 4, tau * (clamp(q.left / (q.bell===undefined?5:8), 0, 1) - 0.25))
    stamp(g, skull, -4, -3, { '#': c })
    g.restore()
    if (lead)
      text(u, -28 - 17 / scale, say('Infected ', '感染 ') + Math.ceil(q.left) + say('s', ' 秒'), c, 13)
  }
}
