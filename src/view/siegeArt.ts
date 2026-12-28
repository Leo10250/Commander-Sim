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

// Match deck elevations in cityKit.ts. Convert texture pixels to world units.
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
const mountScale = 1.53
const releaseAt = 0.29
const ease = (v: number) => {
  const t = clamp(v, 0, 1)
  return t * t * (3 - 2 * t)
}

// Points in projected world coordinates. Offset the start along the launch
// tangent so a projectile always leaves the bow, muzzle or crystal face.
function aim(p: Structure, z: Zone | undefined, height: number, family: Family | null, quiet: boolean) {
  const magic = family === 'arcane'
  const x = p.x,
    y = p.y * TILT - height - (magic ? 13 : 8) * mountScale
  const neutral = p.owner ? -Math.PI + 0.2 : -0.2
  if (!z) return { x, y, dx: 0, dy: 0, rise: 0, bearing: neutral, neutral }
  const dx = z.tx - x,
    dy = z.ty * TILT - y
  const rise = quiet
    ? 0
    : Math.min(62, 16 + Math.hypot(dx, dy) * 0.19) * (magic ? 0.53 : family === 'industry' ? 0.64 : 1)
  const up = dy - 4 * rise
  const bearing = Math.atan2(up, dx)
  // Removing this much of the tangent from a parabola also reduces its
  // vertical acceleration by the same fraction.
  const length = magic ? 5 : family === 'industry' ? 19 : 15
  const f = Math.min(0.86, (length * mountScale) / Math.max(1, Math.hypot(dx, up)))
  return {
    x: x + dx * f,
    y: y + up * f,
    dx: dx * (1 - f),
    dy: dy - up * f,
    rise: rise * (1 - f),
    bearing,
    neutral,
  }
}

function flare(g: Brush, size: number, color: string) {
  g.beginPath()
  g.moveTo(0, -1)
  g.lineTo(size * 0.45, -size * 0.4)
  g.lineTo(size * 0.35, -size * 0.13)
  g.lineTo(size, 0)
  g.lineTo(size * 0.35, size * 0.13)
  g.lineTo(size * 0.45, size * 0.4)
  g.lineTo(0, 1)
  g.closePath()
  g.fillStyle = color
  g.fill()
}

function missile(g: Brush, bone: boolean) {
  rect(g, ink, -22, -2, 21, 4)
  rect(g, bone ? '#e98642' : gold, -21, -1, 19, 2)
  for (const s of [-1, 1]) {
    stroke(g, -18, 0, -23, s * 3, ink, 4)
    stroke(g, -18, 0, -23, s * 3, bone ? '#ff512b' : '#ffbc36', 2)
    if (bone) stroke(g, -9, 0, -15, s * 4, sun, 2.5)
  }
  const tip = bone ? 12 : 8
  g.save()
  g.translate(-tip, 0)
  flare(g, tip, ink)
  g.translate(0.4, 0)
  flare(g, tip * 0.79, sun)
  g.restore()
}

// Weapon coordinates are in the same texture pixels as the parapet.
export function crown(
  g: Brush,
  side: Side,
  family: Family | null,
  era: number,
  facing: number,
  progress: number,
  clock: number,
  quiet: boolean,
) {
  const team = colors[side],
    shine = lights[side]
  const box = (x: number, y: number, w: number, h: number, c: string) => rect(g, c, x, y, w, h)
  const wind = progress < releaseAt ? ease(progress / releaseAt) : 0
  const life = (progress - releaseAt) / (1 - releaseAt)
  const recoil = life < 0 || quiet ? 0 : (1 - ease(life / 0.34)) * ease(life / 0.045)
  const flash = life < 0 || quiet ? 0 : 1 - ease(life / 0.21)
  if (family === 'arcane') {
    const y = -13 + Math.sin(clock * 0.075) * 1.5 * (1 - wind - flash)
    for (const d of [-1, 1]) {
      stroke(g, d * 6, -2, d * 12, -17, ink, 5)
      stroke(g, d * 6, -2, d * 12, -17, gold, 2.5)
      box(12 * d - 1, -19, 3, 4, sun)
      if (wind) stroke(g, 12 * d, -17, 0, y, cyan, wind * 2)
    }
    for (let j = -9; j <= 9; j++) {
      const w = Math.floor((9 - Math.abs(j)) * 0.69)
      box(-w - 1, y + j, 2 * w + 3, 1, ink)
      box(-w, y + j, 2 * w + 1, 1, '#4269dc')
      box(-w, y + j, w + 1, 1, cyan)
    }
    box(-1, y - 5, 1, 10, sun)
    g.beginPath()
    const spin = clock * 0.055
    g.ellipse(0, y + 2, 14, 4, -0.22, spin, spin + 5.1)
    g.lineWidth = 1.5
    g.strokeStyle = cyan
    g.stroke()
    if (!quiet && wind) {
      for (let n = 0; n < 5; n++) {
        const a = (n * tau) / 5 + wind * 1.8
        const r = 23 - 16 * wind
        box(r * Math.cos(a) - 1, y + r * Math.sin(a) - 1, 3, 3, cyan)
      }
    }
    gleam(g, 0, y, cyan, 4 + wind * 7 + flash * 10)
  } else if (family === 'industry') {
    oval(g, ink, 0, -6, 12, 10)
    oval(g, '#676778', 0, -6, 10, 8)
    box(-5, -14, 10, 2, '#e9c17a')
    box(-9, -9, 18, 5, team)
    box(-8, -8, 11, 2, shine)
    g.save()
    g.translate(0, -8)
    g.rotate(facing)
    const b = 15 - recoil * 5
    box(-3, -4, b + 4, 9, ink)
    box(-2, -3, b + 2, 7, '#856356')
    box(-1, -3, b + 1, 2, '#fdb75c')
    box(b - 4, -5, 8, 11, ink)
    box(b - 3, -4, 6, 9, '#8f8796')
    box(b, -3, 4, 7, ink)
    box(b + 1, -2, 2, 5, wind > 0.72 ? sun : wind ? spark : '#372a35')
    g.translate(b + 3, 0)
    if (wind && !quiet) gleam(g, 0, 0, gold, wind * 6)
    if (flash) {
      flare(g, 24 * flash, spark)
      flare(g, 17 * flash, sun)
    }
    g.restore()
    if (!quiet && life >= 0 && life < 0.68) {
      g.save()
      const opacity = g.globalAlpha
      for (let i = 0; i < 4; i++) {
        const t = (life - i * 0.045) * 1.9
        if (t < 0 || t >= 1) continue
        const d = 19 + 13 * t
        const x = Math.cos(facing) * d + Math.sin(i * 4) * 5 * t
        const y = Math.sin(facing) * d - 8 - 17 * t
        g.globalAlpha = opacity * 0.68 * (1 - t)
        oval(g, '#523a44', x, y, 3 + 5 * t, 3 + 4 * t)
        oval(g, '#ffeac3', x - 1, y - 1, 2 + 5 * t, 2 + 4 * t)
      }
      g.restore()
    }
  } else {
    const bone = family === 'savage'
    const sign = Math.cos(facing) < 0 ? -1 : 1
    // The lookout shoulders the bow, pulls the string to the nock, then
    // follows through. The heavier horn bow also has a mounted stock.
    g.save()
    g.scale(sign, 1)
    const x = -6 - Math.round(2 * wind + recoil)
    box(x - 4, -10, 10, 11, ink)
    box(x - 3, -9, 8, 8, bone ? '#a04831' : team)
    box(x - 5, -18, 11, 10, ink)
    box(x - 4, -15, 9, 6, '#faaf61')
    box(x - 4, -18, 9, 5, team)
    box(x - 3, -17, 6, 1, shine)
    box(x + 2, -13, 2, 2, ink)
    if (era || bone) box(x - 5, -15, 12, 2, gold)
    if (bone)
      for (const d of [-1, 1]) {
        stroke(g, x + 3 * d, -16, x + 7 * d, -21, ink, 4)
        stroke(g, x + 3 * d, -16, x + 7 * d, -21, sun, 2)
      }
    g.restore()
    g.save()
    g.translate(0, -8)
    g.rotate(facing)
    const a = 8 - recoil * 2,
      span = bone ? 12 : era ? 10 : 8
    box(-5, -2, 14, 5, ink)
    box(-4, -1, 13, 2, bone ? '#af512c' : '#ffcd8c')
    const nock = a - 4 - 8 * wind
    for (const d of [-1, 1]) {
      stroke(g, a - 4, d * span, nock, 0, sun, 1)
      stroke(g, a - 4, d * span, a + 1, d * 1.4, ink, 4)
      stroke(g, a - 4, d * span, a + 1, d * 1.4, bone ? sun : gold, 2)
      if (era) box(a - 5, d * span - 1, 3, 3, bone ? spark : shine)
    }
    if (life < 0) {
      g.translate(nock + 15, 0)
      g.scale(0.7, 0.7)
      missile(g, bone)
    } else if (flash) {
      gleam(g, a + 4, 0, gold, 4 + 5 * flash)
    }
    g.restore()
  }
  box(-14, -2, 28, 4, ink)
  box(-13, -2, 26, 2, family === 'arcane' ? cyan : gold)
  box(-5, 0, 10, 5, team)
  box(-3, 1, 6, 2, shine)
}

function flight(
  g: Brush,
  path: ReturnType<typeof aim>,
  family: Family | null,
  progress: number,
  quiet: boolean,
) {
  const a = (progress - releaseAt) / (1 - releaseAt)
  if (a < 0) return
  const magic = family === 'arcane',
    cannon = family === 'industry',
    bone = family === 'savage'
  const hue = magic ? cyan : cannon ? spark : bone ? '#ff9653' : gold
  const { x: x0, y: y0, dx, dy, rise } = path
  const at = (t: number) => y0 + dy * t - 4 * rise * t * (1 - t)
  const x = x0 + dx * a,
    y = at(a)
  const angle = Math.atan2(dy - 4 * rise * (1 - 2 * a), dx)
  g.save()
  if (!quiet) {
    // Fade in a short curved tail. A single lagging spark reads even against
    // the light road texture without drawing a line back through the town.
    const duration = magic ? 0.32 : cannon ? 0.23 : 0.215
    const tail = Math.min(a, duration)
    const back = a - tail
    const y1 = at(back)
    const mid = back + tail * 0.5
    const cy = 2 * at(mid) - (y + y1) * 0.5
    g.beginPath()
    g.moveTo(x0 + dx * back, y1)
    g.quadraticCurveTo(x0 + dx * mid, cy, x, y)
    g.strokeStyle = magic ? '#522b95bf' : ink + '80'
    g.lineWidth = magic ? 7 : cannon ? 6 : 4
    g.stroke()
    g.lineWidth = magic ? 4 : 2
    g.strokeStyle = hue
    g.stroke()
    if (magic || cannon) {
      for (let i = 1; i <= 7; i++) {
        const t = a - (i * duration) / 7
        if (t <= 0) break
        const d = Math.sin(29 * t + i * 0.9) * i
        const u = x0 + dx * t,
          v = at(t)
        if (magic) {
          rect(g, i % 2 ? sun : cyan, u + d, v - d, 3, 3)
          rect(g, '#e3a2ff', u - d, v + d, 2, 2)
        } else {
          rect(g, i % 2 ? gold : spark, u + d, v + d, 3, 2)
        }
      }
    }
  }
  g.translate(x, y)
  g.rotate(angle)
  if (magic) {
    oval(g, ink, 0, 0, 9, 7)
    oval(g, '#6443ce', 0, 0, 8, 6)
    gleam(g, 0, 0, cyan, quiet ? 8 : 12 + 2 * Math.sin(19 * a))
    oval(g, cyan, 0, 0, 6, 4)
    oval(g, '#ffffff', 1, -1, 3, 2)
  } else if (cannon) {
    if (!quiet) {
      g.save()
      g.rotate(Math.PI)
      flare(g, 22, spark)
      flare(g, 15, gold)
      g.restore()
    }
    oval(g, ink, 0, 0, 8, 8)
    oval(g, '#b43925', 0, 0, 6, 6)
    oval(g, spark, 1, 0, 5, 5)
    oval(g, sun, 2, -1, 3, 3)
  } else {
    const size = bone ? 1.35 : 1.12
    // The Savage volley splits at launch and lands as a single cluster.
    // All three arrowheads converge inside the marked blast circle.
    if (bone && !quiet) {
      const spread = Math.sin(a * Math.PI)
      for (const sign of [-1, 1]) {
        g.save()
        g.translate(-13 * spread, sign * 17 * spread)
        g.rotate(sign * (0.5 - a) * 0.56)
        missile(g, true)
        g.restore()
      }
    }
    g.scale(size, size)
    missile(g, bone)
  }
  g.restore()
}

// The rim always shows the actual damage radius. Inwards ticks count down
// to impact, while the center remains open for the targeted units.
export function towerMark(g: Brush, z: Zone, own: boolean, scale: number, quiet: boolean) {
  const c = own ? '#ffdf78' : '#ff422c'
  const t = clamp(1 - z.left / z.total, 0, 1)
  const r = z.radius
  g.save()
  g.translate(z.tx, z.ty)
  g.beginPath()
  g.arc(0, 0, r, 0, tau)
  g.fillStyle = own ? '#ffe49a13' : '#ff322637'
  g.fill()
  g.lineWidth = (own ? 2.5 : 4.5) / scale
  if (own) g.setLineDash([6, 6])
  g.strokeStyle = ink + 'a6'
  g.stroke()
  g.strokeStyle = c
  g.lineWidth = (own ? 1.35 : 2.8) / scale
  g.stroke()
  g.setLineDash([])
  g.beginPath()
  g.arc(0, 0, r - 3 / scale, -Math.PI / 2, t * tau - Math.PI / 2)
  g.strokeStyle = own ? '#fff5b6' : '#fff1da'
  g.lineWidth = 2 / scale
  g.stroke()
  const tick = quiet ? r - 5 : Math.max(7, r * (0.95 - 0.82 * t))
  for (let i = 0; i < 4; i++) {
    g.rotate(Math.PI / 2)
    for (const width of [4, 2]) {
      g.beginPath()
      g.moveTo(tick + 4, -4)
      g.lineTo(tick, 0)
      g.lineTo(tick + 4, 4)
      g.lineWidth = width / scale
      g.strokeStyle = width === 4 ? ink + 'c0' : c
      g.stroke()
    }
  }
  g.restore()
}

function impact(g: Brush, b: Burst, t: number, quiet: boolean) {
  const r = b.radius * (quiet ? 1 : 1 - (1 - Math.min(1, t * 1.55)) ** 3)
  const arcane = b.family === 'arcane',
    cannon = b.family === 'industry'
  g.beginPath()
  g.ellipse(0, 0, Math.max(1, r), Math.max(1, r * TILT), 0, 0, tau)
  g.lineWidth = 5
  g.strokeStyle = ink + 'ad'
  g.stroke()
  g.lineWidth = 2.8
  g.strokeStyle = b.color
  g.stroke()
  g.fillStyle = b.color + '22'
  g.fill()
  if (quiet) return
  const flash = 1 - ease(t / 0.61)
  if (flash) gleam(g, 0, -5, b.color, (cannon ? 30 : 24) * flash)
  // A traveling crest breaks into pieces as it meets the edge of the blast.
  // Keep the solid ring thin so a defender can still read the melee.
  if (t < 0.65) {
    g.save()
    g.scale(1, TILT)
    for (let n = 0; n < 6; n++) {
      g.rotate(tau / 6)
      g.beginPath()
      g.arc(0, 0, Math.max(1, r - 4), -0.39 + t * 0.46, 0.39 - t * 0.46)
      g.strokeStyle = arcane ? '#d0ffff' : sun
      g.lineWidth = (cannon ? 5 : 3.5) * (1 - t)
      g.stroke()
    }
    g.restore()
  }
  const rays = arcane ? 6 : cannon ? 10 : 8
  g.save()
  g.scale(1, TILT)
  for (let j = 0; j < rays; j++) {
    g.rotate(tau / rays)
    const end = r * (0.68 + 0.13 * Math.sin(j * 7.4))
    if (arcane) {
      g.save()
      g.translate(r, 0)
      const size = 6 * (1 - t)
      g.beginPath()
      g.moveTo(-size, 0)
      g.lineTo(0, -size * 0.72)
      g.lineTo(size, 0)
      g.lineTo(0, size * 0.72)
      g.closePath()
      g.fillStyle = ink
      g.fill()
      g.strokeStyle = cyan
      g.lineWidth = 1.8
      g.stroke()
      g.restore()
    }
    stroke(g, end * (0.2 + 0.7 * t), 0, end, 0, j % 2 ? b.color : sun, 2.4 * (1 - t))
  }
  g.restore()
  for (let i = 0; i < (cannon ? 12 : 8); i++) {
    const angle = i * 2.4
    const d = b.radius * (0.42 + 0.39 * Math.sin(i * 9.3) ** 2) * Math.sqrt(t)
    const x = d * Math.cos(angle),
      y = d * Math.sin(angle) * TILT - 4 * t * (1 - t) * (cannon ? 42 : 24)
    if (cannon && i % 3 === 0) {
      g.save()
      g.globalAlpha *= 0.85 * (1 - t)
      oval(g, '#5e4643', x, y, 8 + 9 * t, 8 + 7 * t)
      oval(g, '#ffae56', x - 1, y - 2, 7 + 5 * t, 7 + 4 * t)
      oval(g, sun, x - 2, y - 3, 6 * (1 - t), 6 * (1 - t))
      g.restore()
    } else {
      rect(g, ink, x - 1, y - 1, 5, 5)
      rect(g, i % 3 ? b.color : sun, x, y, 3, 3)
    }
  }
}

type Burst = Vec & { at: number; radius: number; color: string; debris: boolean; family?: Family | null }
type History = {
  round: number
  tick: number
  received: number
  posts: Structure[]
  shots: Zone[]
  bursts: Burst[]
}
// Record only observed hits. A canceled warning never creates an explosion.
const history = new WeakMap<Brush, History>()
function update(g: Brush, f: Frame, now: number) {
  let h = history.get(g)
  if (!h || h.round !== f.round || f.tick < h.tick || f.tick - h.tick > 16) {
    h = { round: f.round, tick: -1, received: now, posts: [], shots: [], bursts: [] }
    history.set(g, h)
  }
  if (h.tick === f.tick) return h
  h.received = now
  const v = f.basin!
  h.bursts = h.bursts.filter((b) => f.tick - b.at < 24)
  for (const z of h.shots) {
    if (
      z.owner === -1 ||
      z.left > (f.tick - h.tick + 1) / 60 ||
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
    h.bursts.push({
      x: z.tx,
      y: z.ty,
      at: f.tick,
      radius: z.radius,
      color: c,
      debris: false,
      family: team.phase ? team.primary : null,
    })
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
  return h
}
export function siegeArt(
  g: Brush,
  f: Frame,
  quiet: boolean,
  visible: (p: Vec, margin: number) => boolean,
  now = (f.tick * 1000) / 60,
) {
  const v = f.basin!
  const h = update(g, f, now)
  // Smooth the space between simulation snapshots. Bound interpolation to
  // two ticks so pausing or a delayed packet cannot show a future impact.
  const sub = quiet ? 0 : clamp((now - h.received) * 0.06, 0, 2)
  for (const p of v.buildings) {
    if (p.vacant || !armedPost(p)) continue
    const team = v.teams[p.owner],
      height = deck(p, team.era)
    const z = h.shots.find((z) => p.owner === z.owner && dist2(z, p) < 4)
    if (!visible(p, z ? 430 : 140)) continue
    const family = team.phase ? team.primary : null
    const a = z ? clamp(1 - (z.left - sub / 60) / z.total, 0, 0.999) : 0
    const path = aim(p, z, height, family, quiet)
    const d = path.bearing - path.neutral
    const follow = quiet ? 1 : ease(a / 0.21) * (1 - ease((a - 0.65) / 0.35))
    const facing = path.neutral + Math.atan2(Math.sin(d), Math.cos(d)) * follow
    g.save()
    g.translate(p.x, p.y * TILT - height)
    if (f.heroes.some((h) => h.hp && Math.abs(h.x - p.x) < 37 && Math.abs((h.y - p.y) * TILT + height) < 37))
      g.globalAlpha *= 0.4
    g.scale(mountScale, mountScale)
    crown(g, p.owner, family, team.era, facing, a, quiet ? 0 : f.tick + sub, quiet)
    g.restore()
    if (z) flight(g, path, family, a, quiet)
  }
  for (const b of h.bursts) {
    if (!visible(b, 110)) continue
    const a = clamp((f.tick + sub - b.at) / 24, 0, 1)
    if (a >= 1) continue
    g.save()
    g.translate(b.x, b.y * TILT)
    g.globalAlpha *= 1 - a * a
    if (b.debris) {
      g.translate(0, -13)
      if (a < 0.32) gleam(g, 0, 0, b.color, b.radius * 0.64)
      if (!quiet)
        for (let j = 0; j < 7; j++) {
          const d = b.radius * (0.56 + 0.44 * Math.sin(j * 11) ** 2) * Math.sqrt(a)
          const x = Math.cos(j * 2.4) * d
          const y = Math.sin(j * 2.4) * d * TILT - a * (1 - a) * b.radius * 1.5
          rect(g, ink, x - 1, y - 1, 5, 5)
          rect(g, j % 3 ? b.color : sun, x, y, 3, 3)
        }
    } else {
      impact(g, b, a, quiet)
      if (b.family === 'arcane' && !quiet) {
        // A short halo above the impact, visible over the silhouettes.
        for (let i = 0; i < 5; i++) {
          const angle = i * tau / 5 + a * Math.PI
          const x = Math.cos(angle) * b.radius * .6
          const y = Math.sin(angle) * b.radius * .6 * TILT - 25 - a * 13
          gleam(g, x, y, cyan, 10)
        }
      }
    }
    g.restore()
  }
}
