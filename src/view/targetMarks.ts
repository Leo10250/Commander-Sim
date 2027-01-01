import { TILT, clamp, type Vec } from '../game/model'
import type { Brush } from './art'

const ink = '#17172e', gold = '#ffca52', light = '#fff3b1'

// Signed rectangles mirror the same little brass corner without rotating
// the canvas or scaling its one-pixel highlights along with the camera.
export function targetCorners(g: Brush, x: number, y: number, rx: number, ry: number, color = gold) {
  g.save()
  const w = Math.round(rx), h = Math.round(ry)
  const length = Math.min(11, w - 3, h - 3)
  x = Math.round(x)
  y = Math.round(y)
  for (let i = 0; i < 4; i++) {
    const dx = i & 1 ? -1 : 1, dy = i & 2 ? -1 : 1
    const a = x - dx * w, b = y - dy * h
    g.fillStyle = ink
    g.fillRect(a + dx, b, dx * length, dy * 5)
    g.fillRect(a, b + dy, dx * 5, dy * length)
    g.fillStyle = color
    g.fillRect(a + dx * 2, b + dy, dx * (length - 2), dy * 3)
    g.fillRect(a + dx, b + dy * 2, dx * 3, dy * (length - 2))
    g.fillStyle = light
    g.fillRect(a + dx * 2, b + dy * 2, dx * 2, dy * 2)
  }
  g.restore()
}

// A short front rim leaves the figure, its feet and any attack tell exposed.
// The focus frame hugs the sprite even when its interaction radius is huge.
export function targetMark(g: Brush, x: number, y: number, size: number, tick: number, reduced: boolean, accent = gold) {
  const width = Math.round(clamp(size, 17, 74))
  const depth = Math.round(width * .34)
  const lift = Math.round(width * .58)
  x = Math.round(x)
  y = Math.round(y)
  g.save()
  if (!reduced) g.globalAlpha *= .91 + .09 * Math.sin(tick / 22)
  g.beginPath()
  g.ellipse(x, y, width - 3, depth, 0, .42, Math.PI - .42)
  g.strokeStyle = '#141830b0'
  g.lineWidth = 3
  g.stroke()
  g.strokeStyle = accent
  g.lineWidth = 1.5
  g.stroke()
  targetCorners(g, x, y - lift, width + 3, lift + depth + 4)
  g.restore()
}

export function worldTarget(g: Brush, p: Vec, scale: number, width: number, tick: number, reduced: boolean, accent?: string) {
  g.save()
  g.scale(1 / scale, 1 / scale)
  targetMark(g, p.x * scale, p.y * TILT * scale, width * scale, tick, reduced, accent)
  g.restore()
}

// For a real interaction perimeter, retain four short ticks exactly on
// the projected boundary. Their length stays bounded in screen pixels.
export function reachMarks(g: Brush, at: Vec, r: number, color: string) {
  const half = Math.min(.18, 10 / r)
  g.save()
  g.beginPath()
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2
    g.moveTo(at.x + r * Math.cos(a - half), at.y + r * TILT * Math.sin(a - half))
    g.ellipse(at.x, at.y, r, r * TILT, 0, a - half, a + half)
  }
  g.strokeStyle = '#111c3699'
  g.lineWidth = 3.5
  g.stroke()
  g.strokeStyle = color
  g.lineWidth = 1.5
  g.stroke()
  g.restore()
}
