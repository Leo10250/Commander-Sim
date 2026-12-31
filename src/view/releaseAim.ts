import { TYPES, type Zone } from '../game/content'
import { TILT, clamp, type Fighter, type Frame, type Side } from '../game/model'
import type { Brush } from './art'

const ink = '#141832',
  gold = '#ffda57',
  mint = '#8effc8',
  white = '#fffad5'
const tau = Math.PI * 2

function keyline(g: Brush, color: string, width: number) {
  g.lineWidth = width + 2.6
  g.strokeStyle = ink
  g.stroke()
  g.lineWidth = width
  g.strokeStyle = color
  g.stroke()
}

function role(h: Fighter) {
  if (h.back && h.kind) return TYPES[h.kind].attack
  return h.weapon === 'bow' ? 'arrow' : 'melee'
}

export type BodyLock = { state: 'preparing' | 'exposed' | 'disabled'; dir: number } | undefined

// An actor-bound tell can last past the brief J animation or start before
// the hand-off. Shell crews are free to walk while a stone is in flight.
export function commitment(f: Frame, side: Side): Zone | undefined {
  const h = f.heroes[side]
  if (!h.kind || h.hp <= 0 || h.slot < 0) return
  return f.basin?.zones.find(
    (z) =>
      z.owner === side &&
      z.source === h.slot &&
      (z.kind === 'volley' || (z.player && (z.kind === 'charge' || z.kind === 'spell' || z.kind === 'slam'))),
  )
}

export function boundPose(f: Frame, side: Side): BodyLock {
  const h = f.heroes[side],
    v = f.basin
  if (!v || !h.kind || h.hp <= 0 || h.slot < 0) return
  const z = commitment(f, side)
  if (z) return { state: 'preparing', dir: Math.atan2(z.ty - z.y, z.tx - z.x) }
  const t = v.teams[side]
  if (t.major === h.slot && t.majorState.openUntil > f.tick) return { state: 'exposed', dir: h.dir }
  if (h.stun && h.stun > 0) return { state: 'disabled', dir: h.dir }
}

// Aim is an aid until a command is committed. Only the shooter sees it.
// Never infer the locked landing point from current pointer motion.
export function targeting(g: Brush, h: Fighter, zones: Zone[], scale: number) {
  const p = h.guide
  if (!p || h.hp <= 0 || h.act === 'stagger' || h.act === 'dash' || h.act === 'block' || h.act === 'bash')
    return
  const k = role(h)
  if (p.radius > 0 && zones.some((z) => z.player && z.owner === h.side && z.source === h.slot)) return
  const x = p.x - h.x,
    y = p.y - h.y
  const c = k === 'heal' ? mint : p.target ? gold : white
  g.save()
  g.translate(h.x, h.y * TILT)
  g.scale(1, TILT)
  g.globalAlpha = h.reload && h.reload > 0.3 ? 0.53 : 0.92
  g.lineCap = 'round'
  if (p.radius > 0) {
    g.save()
    g.setLineDash([1 / scale, 6 / scale])
    g.beginPath()
    if (k === 'charge') {
      const length = Math.hypot(x, y)
      g.rotate(Math.atan2(y, x))
      g.moveTo(0, -p.radius)
      g.arc(length, 0, p.radius, -Math.PI / 2, Math.PI / 2)
      g.lineTo(0, p.radius)
      g.closePath()
    } else {
      g.arc(x, y, p.radius, 0, tau)
    }
    g.fillStyle = '#ffe36e19'
    g.fill()
    keyline(g, c, 2.1 / scale)
    if (k !== 'charge') {
      g.setLineDash([2 / scale, 9 / scale])
      g.beginPath()
      g.moveTo(0, 0)
      g.lineTo(x, y)
      keyline(g, c, 1.4 / scale)
    }
    g.restore()
  }
  if (p.target || p.radius > 0) {
    g.translate(x, y)
    g.scale(1 / scale, 1 / scale)
    g.beginPath()
    for (let i = 0; i < 4; i++) {
      g.rotate(tau / 4)
      g.moveTo(10, -4)
      g.lineTo(13, 0)
      g.lineTo(10, 4)
    }
    keyline(g, c, 2.1)
    if (p.radius > 0) {
      g.fillStyle = ink
      g.fillRect(-4, -4, 8, 8)
      g.fillStyle = c
      g.fillRect(-2, -2, 4, 4)
    }
  }
  g.restore()
}

// CSS-pixel cues survive minimum zoom without scaling up a combatant.
export function weaponCue(g: Brush, h: Fighter, scale: number) {
  const k = role(h)
  const a = Math.atan2(Math.sin(h.dir) * TILT, Math.cos(h.dir))
  const ready = !h.reload || h.reload <= 0.05
  const c = ready ? (k === 'heal' ? mint : white) : '#c0c8dc'
  g.save()
  g.translate(h.x, h.y * TILT - 7 * scale)
  g.rotate(a)
  g.translate(Math.max(17, 22 * scale), 0)
  g.lineJoin = 'round'
  g.lineCap = 'round'
  g.beginPath()
  if (k === 'arrow') {
    g.moveTo(-4, 0)
    g.lineTo(7, 0)
    g.moveTo(1, -4)
    g.lineTo(7, 0)
    g.lineTo(1, 4)
  } else if (k === 'shot') {
    g.arc(0, 0, 4, 0, tau)
    g.moveTo(3, 0)
    g.lineTo(9, 0)
  } else if (k === 'heal') {
    g.rotate(-a)
    g.moveTo(-5, 0)
    g.lineTo(5, 0)
    g.moveTo(0, -5)
    g.lineTo(0, 5)
  } else if (k === 'shell' || k === 'spell' || k === 'slam') {
    g.moveTo(-3, -5)
    g.lineTo(3, 0)
    g.lineTo(-3, 5)
    g.moveTo(4, -5)
    g.lineTo(10, 0)
    g.lineTo(4, 5)
  } else {
    g.moveTo(-2, -4)
    g.lineTo(5, 0)
    g.lineTo(-2, 4)
    g.lineTo(0, 0)
    g.closePath()
  }
  keyline(g, c, 2)
  g.restore()
}

// A solid moving shell and its shadow share the warning's exact clock. The
// bright outside edge stays fixed as the inner countdown ring contracts.
export function lob(g: Brush, z: Zone, scale: number, reduced: boolean, own=false) {
  const a = clamp(1 - z.left / z.total, 0, 1)
  const x = z.x + (z.tx - z.x) * a,
    y = z.y + (z.ty - z.y) * a
  const height = (reduced ? 25 : 72) * 4 * a * (1 - a) + 12 * (1 - a)
  const color = own ? '#83d9ff' : z.trail === 'plasma' ? mint : z.trail === 'siegeMage' ? '#ecabff' : white
  g.save()
  g.translate(x, y)
  const size = clamp(scale, 0.94, 1.5)
  g.scale(size / scale, size / (scale * TILT))
  g.fillStyle = '#10132d9e'
  g.beginPath()
  g.ellipse(0, 0, 7, 3.5, 0, 0, tau)
  g.fill()
  g.translate(0, (-height * scale) / size)
  g.fillStyle = ink
  g.fillRect(-6, -4, 12, 8)
  g.fillRect(-4, -6, 8, 12)
  g.fillStyle = color
  g.fillRect(-5, -3, 10, 6)
  g.fillRect(-3, -5, 6, 10)
  g.fillStyle = own ? '#2144ac' : z.trail === 'catapult' || z.trail === 'artillery' ? '#575063' : '#6757a5'
  g.fillRect(-3, -2, 7, 5)
  g.fillStyle = white
  g.fillRect(-3, -3, 3, 3)
  g.restore()
}
