import { TILT, clamp, dist2, type Frame, type Side, type Vec } from '../game/model'
import { armedPost } from '../game/map'
import { edgeOf } from '../game/rampart'
import type { Family, Structure, Zone } from '../game/content'
import { colors, lights, oval, rect, type Brush } from './art'

const ink = '#201b33',
  gold = '#ffbd46',
  sun = '#fff8c2',
  cyan = '#75fff8',
  spark = '#ff6929'
const tau = Math.PI * 2

// Match deck elevations in scenery.ts. Convert texture pixels to world units.
export function deck(p: Structure, era: number) {
  return 1.53 * (p.kind === 'tower' ? 35 : p.kind === 'castle' ? 46 : p.kind === 'fort' ? 33 : era ? 29 : 20)
}
function stroke(g: Brush, x: number, y: number, X: number, Y: number, color: string, width = 1) {
  g.beginPath()
  g.moveTo(x, y)
  g.lineTo(X, Y)
  g.strokeStyle = color
  g.lineWidth = width
  g.stroke()
}
function gleam(g: Brush, x: number, y: number, c: string, size: number) {
  oval(g, c + '38', x, y, size, size)
  oval(g, c + '78', x, y, size * 0.56, size * 0.56)
  rect(g, sun, x - size * 0.62, y - 1, size * 1.24, 2)
  rect(g, sun, x - 1, y - size * 0.62, 2, size * 1.24)
}
function crown(
  g: Brush,
  side: Side,
  family: Family | null,
  era: number,
  facing: number,
  draw: number,
  clock: number,
) {
  const team = colors[side],
    shine = lights[side]
  const box = (x: number, y: number, w: number, h: number, c: string) => rect(g, c, x, y, w, h)
  const snap = draw > 0.21 ? Math.max(0, 1 - (draw - 0.21) * 5) : 0
  const wind = draw < 0.21 ? draw / 0.21 : 0
  if (family === 'arcane') {
    const y = Math.round(Math.sin(clock * 0.083) * 1.6 - 13)
    for (const d of [-1, 1]) {
      stroke(g, d * 6, -2, d * 12, -17, ink, 4)
      stroke(g, d * 6, -2, d * 12, -17, gold, 2)
      box(12 * d - 1, -19, 3, 4, sun)
    }
    for (let j = -9; j <= 9; j++) {
      const w = Math.floor((9 - Math.abs(j)) * 0.7)
      box(-w - 1, y + j, 2 * w + 3, 1, ink)
      box(-w, y + j, 2 * w + 1, 1, '#38a9e1')
      box(-w, y + j, w + 1, 1, cyan)
    }
    box(-1, y - 5, 1, 10, sun)
    g.beginPath()
    g.ellipse(0, y + 2, 14, 4, -0.2, clock * 0.06, clock * 0.06 + 5.1)
    g.lineWidth = 1.3
    g.strokeStyle = cyan
    g.stroke()
    gleam(g, 0, y, cyan, 6 + wind * 6 + snap * 12)
  } else if (family === 'industry') {
    oval(g, ink, 0, -6, 12, 10)
    oval(g, '#676778', 0, -6, 10, 8)
    box(-5, -14, 10, 2, '#e9c17a')
    box(-9, -9, 18, 5, team)
    box(-8, -8, 11, 2, shine)
    g.save()
    g.translate(0, -7)
    g.rotate(facing)
    const b = Math.round(15 - snap * 4)
    box(-3, -4, b + 4, 9, ink)
    box(-2, -3, b + 2, 7, '#856356')
    box(-1, -3, b + 1, 2, '#fdb75c')
    box(b - 4, -5, 8, 11, ink)
    box(b - 3, -4, 6, 9, '#8f8796')
    box(b, -3, 4, 7, ink)
    box(b + 1, -2, 2, 5, draw ? spark : '#372a35')
    if (snap) gleam(g, b + 4, 0, gold, 4 + snap * 12)
    g.restore()
  } else {
    const bone = family === 'savage',
      dual = era >= 1 && !bone
    g.scale(Math.cos(facing) < 0 ? -1 : 1, 1)
    for (let j = 0; j < (dual ? 2 : 1); j++) {
      const x = dual ? (j ? 5 : -7) : -2
      box(x - 4, -9, 9, 9, ink)
      box(x - 3, -8, 7, 7, bone ? '#a04831' : team)
      box(x - 5, -16, 10, 9, ink)
      box(x - 4, -14, 8, 5, '#faaf61')
      box(x - 4, -16, 8, 4, team)
      box(x - 3, -16, 5, 1, shine)
      box(x + 2, -12, 2, 2, ink)
      box(x - 1, -7, 8, 3, ink)
      box(x, -7, 7, 2, '#ffcc89')
      if (bone) for (let s of [-1, 1]) stroke(g, x + s * 3, -14, x + s * 7, -19, sun, 2)
      const a = x + 7 - Math.round(2 * snap)
      for (const s of [-1, 1]) {
        stroke(g, a - 2, -7 + s * 6, a + 1, -7 + s * 2, ink, 3)
        stroke(g, a - 2, -7 + s * 6, a + 1, -7 + s * 2, bone ? sun : gold, 1.5)
        stroke(g, a - 2, -7 + s * 6, a - 3 - 5 * wind, -7, sun, 0.8)
      }
      box(a, -9, 2, 5, ink)
      if (draw <= 0.21) {
        box(a - 5 - 4 * wind, -7, 12, 1, sun)
        box(a + 5 - 4 * wind, -8, 2, 3, ink)
      }
      if (snap) gleam(g, a + 3, -7, gold, 4 + snap * 5)
    }
  }
  box(-14, -2, 28, 4, ink)
  box(-13, -2, 26, 2, family === 'arcane' ? cyan : gold)
  box(-5, 0, 10, 5, team)
  box(-3, 1, 6, 2, shine)
}
function flight(g: Brush, z: Zone, height: number, family: Family | null, progress: number, quiet: boolean) {
  const x0 = z.x,
    y0 = z.y * TILT - height - (family === 'arcane' ? 20 : 11)
  const dx = z.tx - x0,
    dy = z.ty * TILT - y0
  const a = clamp((progress - 0.21) / 0.79, 0, 1)
  if (!a) return
  const hue = family === 'arcane' ? cyan : family === 'industry' ? spark : gold
  const arc = (k: number) =>
    y0 + dy * k - Math.sin(k * Math.PI) * (quiet ? 0 : Math.min(59, 17 + Math.hypot(dx, dy) * 0.27))
  const x = x0 + dx * a,
    y = arc(a)
  if (family === 'arcane') {
    g.beginPath()
    g.moveTo(x0, y0)
    for (let i = 1; i < 13; i++) {
      const s = (a * i) / 13,
        d = quiet ? 0 : Math.sin(i * 11 + Math.floor(a * 11)) * 6
      g.lineTo(x0 + dx * s + d, arc(s) - d)
    }
    g.lineTo(x, y)
    g.strokeStyle = '#482b78'
    g.lineWidth = 5
    g.stroke()
    g.strokeStyle = cyan
    g.lineWidth = 2.5
    g.stroke()
    gleam(g, x, y, cyan, 10)
    return
  }
  const prev = Math.max(0, a - 0.13)
  const cannon = family === 'industry',
    stone = family === 'savage'
  if (!quiet)
    for (let j = 1; j <= 8; j++) {
      const d = Math.max(0, a - j * 0.024)
      rect(g, j < 5 ? hue : hue + '95', x0 + dx * d, arc(d), cannon ? 5 : 3, cannon ? 5 : 3)
    }
  if (cannon || stone) {
    oval(g, ink, x, y, 8, 8)
    oval(g, cannon ? spark : '#be7b4e', x, y, 6, 6)
    oval(g, cannon ? gold : '#fae59d', x - 2, y - 2, 4, 3)
    if (cannon && !quiet) gleam(g, x, y, gold, 9)
  } else {
    g.save()
    g.translate(x, y)
    g.rotate(Math.atan2(y - arc(prev), dx * (a - prev)))
    rect(g, ink, -26, -2, 27, 5)
    rect(g, sun, -25, -1, 25, 2)
    for (const d of [-1, 1]) {
      stroke(g, 1, 0, -7, d * 5, ink, 4)
      stroke(g, 1, 0, -7, d * 5, sun, 2)
      stroke(g, -22, 0, -27, d * 4, gold, 3)
    }
    g.restore()
  }
}

type Burst = Vec & { at: number; radius: number; color: string; debris: boolean }
type History = {
  round: number
  tick: number
  posts: Structure[]
  shots: Zone[]
  bursts: Burst[]
}
// Record only observed hits. A canceled warning never creates an explosion.
const history = new WeakMap<Brush, History>()
function update(g: Brush, f: Frame) {
  let h = history.get(g)
  if (!h || h.round !== f.round || f.tick < h.tick || f.tick - h.tick > 16) {
    h = { round: f.round, tick: -1, posts: [], shots: [], bursts: [] }
    history.set(g, h)
  }
  if (h.tick === f.tick) return h.bursts
  const v = f.basin!
  h.bursts = h.bursts.filter((b) => f.tick - b.at < 24)
  for (const z of h.shots) {
    if (
      z.owner === -1 ||
      !f.fx.some(
        (fx) =>
          fx.kind === 'siege' &&
          fx.side === z.owner &&
          Math.abs(fx.x - z.tx) < 2 &&
          Math.abs(fx.y - z.ty) < 2,
      )
    )
      continue
    const team = v.teams[z.owner]
    const c =
      team.phase && team.primary === 'arcane'
        ? cyan
        : team.phase && team.primary === 'industry'
          ? spark
          : gold
    h.bursts.push({ x: z.tx, y: z.ty, at: f.tick, radius: z.radius, color: c, debris: false })
  }
  for (let i = 0; i < v.buildings.length; i++) {
    const p = v.buildings[i],
      old = h.posts[i]
    if (
      !old ||
      old.serial !== p.serial ||
      p.vacant ||
      old.owner !== p.owner ||
      p.hp >= old.hp ||
      p.progress < 1
    )
      continue
    const edge = edgeOf(p)
    // A wall can be much longer than a troop. Spread chips across the actual section.
    const n = edge ? (p.hp ? 1 : 4) : 1
    for (let j = 0; j < n; j++) {
      const offset = edge ? ((j + (f.tick % 17) / 17) / n - 0.5) * edge.len : 0
      h.bursts.push({
        x: p.x + (edge?.dx ?? 0) * offset,
        y: p.y + (edge?.dy ?? 0) * offset,
        at: f.tick,
        radius: p.hp ? 14 : 37,
        color: p.hp ? '#ff9940' : '#ffd495',
        debris: true,
      })
    }
  }
  if (h.bursts.length > 42) h.bursts.splice(0, h.bursts.length - 42)
  h.posts = v.buildings
  h.shots = v.zones.filter((z) => z.kind === 'towerShot')
  h.tick = f.tick
  return h.bursts
}
export function siegeArt(g: Brush, f: Frame, quiet: boolean, visible: (p: Vec, margin: number) => boolean) {
  const v = f.basin!
  for (const p of v.buildings) {
    if (p.vacant || !armedPost(p)) continue
    const team = v.teams[p.owner],
      height = deck(p, team.era)
    const z = v.zones.find((z) => z.kind === 'towerShot' && p.owner === z.owner && dist2(z, p) < 4)
    if (!visible(p, z ? 430 : 140)) continue
    const family = team.phase ? team.primary : null
    const a = z ? clamp(1 - z.left / z.total, 0, 1) : 0
    const facing = z ? Math.atan2((z.ty - p.y) * TILT, z.tx - p.x) : p.owner ? Math.PI - 0.28 : 0.28
    g.save()
    g.translate(p.x, p.y * TILT - height)
    if (f.heroes.some((h) => h.hp && Math.abs(h.x - p.x) < 37 && Math.abs((h.y - p.y) * TILT + height) < 37))
      g.globalAlpha *= 0.4
    g.scale(1.53, 1.53)
    crown(g, p.owner, family, team.era, facing, a, quiet ? 0 : f.tick)
    g.restore()
    if (z) flight(g, z, height, family, a, quiet)
  }
  for (const b of update(g, f)) {
    if (!visible(b, 110)) continue
    const a = (f.tick - b.at) / 24,
      reach = b.radius
    g.save()
    g.translate(b.x, b.y * TILT)
    g.globalAlpha *= 1 - a * a
    if (b.debris) {
      g.translate(0, -13)
      if (a < 0.32) gleam(g, 0, 0, b.color, reach * 0.64)
    } else {
      const r = quiet ? reach : reach * Math.min(1, Math.sqrt(a * 1.6 + 0.02))
      g.beginPath()
      g.ellipse(0, 0, r, r * TILT, 0, 0, tau)
      g.lineWidth = 5
      g.strokeStyle = ink + 'b8'
      g.stroke()
      g.lineWidth = 3
      g.strokeStyle = b.color
      g.stroke()
      g.fillStyle = b.color + '39'
      g.fill()
      if (!quiet) gleam(g, 0, 0, b.color, 25 * (1 - a))
    }
    if (!quiet)
      for (let j = 0; j < (b.debris ? 7 : 18); j++) {
        const u = j * 2.4,
          d = reach * (0.56 + 0.44 * Math.sin(j * 11) ** 2) * Math.sqrt(a)
        const x = Math.cos(u) * d,
          y = Math.sin(u) * d * TILT - a * (1 - a) * reach * 1.5
        rect(g, b.debris ? ink : b.color, x - 1, y - 1, 5, 5)
        rect(g, j % 3 ? b.color : sun, x, y, 3, 3)
      }
    g.restore()
  }
}
