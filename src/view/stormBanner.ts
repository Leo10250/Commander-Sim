import { TILT, type Frame, type Side } from '../game/model'

// Project the actual chain recorded by the squad, including impact points
// of enemies already gone from this frame. All motion stops on pause.
export function drawStorm(
  g: CanvasRenderingContext2D, f: Frame, s: Side,
  ox: number, oy: number, z: number, reduced: boolean,
) {
  if (!f.basin) return
  for (const q of f.basin.teams[s].squads) {
    const banner = q?.banner
    if (!q || banner?.planted === undefined) continue
    const { planted, strike } = banner
    const event = strike && strike.at >= planted ? strike : undefined
    const age = (f.tick - (event?.at ?? planted)) / 60
    if (age < 0 || age > .95) continue

    g.save()
    g.translate(ox + q.x * z, oy + q.y * z * TILT)
    g.lineJoin = 'round'
    g.lineCap = 'round'
    const radius = reduced ? 78 : 28 + 106 * (1 - (1 - age) ** 3)
    g.globalAlpha = Math.max(0, 1 - age * 1.1)
    g.beginPath()
    g.ellipse(0, 0, radius * z, radius * z * TILT, 0, 0, Math.PI * 2)
    g.strokeStyle = '#ffd57485'
    g.lineWidth = 6
    g.stroke()
    g.strokeStyle = '#fffbd5'
    g.lineWidth = 2
    g.stroke()

    // Broad forks feed the standard from above. The discharge below
    // changes direction at each target, leaving bright embers in its wake.
    const scale = Math.max(.6, z)
    const phase = reduced ? 0 : Math.floor(Math.min(age, .25) * 13)
    const knot = (x: number, y: number, spread: number) => {
      g.moveTo(x, y - spread)
      g.lineTo(x, y + spread)
      g.moveTo(x - spread * .6, y)
      g.lineTo(x + spread * .6, y)
    }
    const bolt = (ax: number, ay: number, bx: number, by: number) => {
      const dx = bx - ax, dy = by - ay
      const steps = Math.max(3, Math.ceil(Math.hypot(dx, dy) / (16 * scale)))
      g.moveTo(ax, ay)
      for (let j = 1; j < steps; j++) {
        const bend = Math.sin(phase * 317 + j * 153 + j * j) * .65 / steps
        g.lineTo(ax + dx * j / steps - dy * bend, ay + dy * j / steps + dx * bend)
      }
      g.lineTo(bx, by)
    }
    g.beginPath()
    let x = q.site >= 0 ? 54 * z : 0, y = -55
    if (!reduced) {
      bolt(x + 61 * scale, -365 * scale, x, y)
      bolt(x + 27 * scale, -184 * scale, x - 52 * scale, -100 * scale)
      bolt(x + 12 * scale, -126 * scale, x + 72 * scale, -70 * scale)
    }
    knot(x, y, 23 * scale)
    for (const p of event?.chain ?? []) {
      const tx = (p.x - q.x) * z, ty = ((p.y - q.y) * TILT - 14) * z
      bolt(x, y, tx, ty)
      knot(tx, ty, 18 * scale)
      x = tx
      y = ty
    }
    g.globalAlpha = Math.max(0, 1 - age * 1.65)
    for (const [width, ink] of [[19, '#ffad3829'], [9, '#ffbe4b9c'], [5, '#9cecff'], [2, '#fffef5']] as const) {
      g.lineWidth = width * scale
      g.strokeStyle = ink
      g.stroke()
    }
    if (!reduced) {
      g.globalAlpha = Math.max(0, 1 - age)
      for (let i = 0; i < 25; i++) {
        const a = i * 2.4, d = radius * (.38 + (i % 6) * .16)
        const lift = Math.sin(age * Math.PI) * (19 + i % 7 * 9)
        g.fillStyle = i % 3 ? '#ffe594' : '#c8fbff'
        g.fillRect(Math.cos(a) * d * z, (Math.sin(a) * d * TILT - lift) * z, 3 * scale, 5 * scale)
      }
    }
    g.restore()
  }
}
