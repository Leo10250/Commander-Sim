import type { Legacy } from '../game/content'
import { LEGEND_DURATION, LEGEND_RADIUS } from '../game/legendCombat'
import { TILT, dist2, foe, type Frame, type Side } from '../game/model'
import { colors, rect, type Brush } from './art'
import { materials } from './legendArt'

const tau = 2 * Math.PI

// The spell geometry is tied to the actual cast event in the snapshot.
// A moving caster cannot drag a ward across the river. Rejoining a match
// mid-cast resumes its remaining pulses without replaying the opening.
export function invoke(g: Brush, f: Frame, side: Side, l: Legacy, scale: number, quiet: boolean) {
  if (!l.cast) return
  const age = (f.tick - l.cast) / 60
  const duration = LEGEND_DURATION[l.id],
    r = LEGEND_RADIUS[l.id]
  const storm = l.id === 'storm',
    dawn = l.id === 'phoenix',
    frost = l.id === 'frost'
  // Last storm pulse lands at the end of the interval.
  const remaining = duration + (storm ? 0.36 : 0) - age
  if (age < 0 || remaining <= 0) return
  const p = materials[l.id],
    fade = Math.min(1, remaining * 3)
  const time = quiet ? 0 : age
  g.save()
  g.translate(l.x, l.y * TILT)
  const ring = (size: number, color: string, width: number, opacity: number) => {
    g.beginPath()
    g.ellipse(0, 0, size, size * TILT, 0, 0, tau)
    g.globalAlpha = fade * opacity
    g.strokeStyle = color
    g.lineWidth = width / scale
    g.stroke()
  }
  const radiusColor = dawn ? '#ffbc32' : storm ? '#50ffe4' : frost ? '#c4f6ff' : '#d88fff'
  ring(r, p.d, 7, 0.72)
  g.globalAlpha = 0.13 * fade
  g.fillStyle = p.m
  g.fill()
  ring(r, radiusColor, 3, 0.95)
  // Color the compass marks for the owner. This stays static even for
  // the storm, as eligibility is always measured from the initial point.
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4,
      x = r * Math.cos(a),
      y = r * Math.sin(a) * TILT
    rect(g, p.d, x - 5, y - 5, 11, 11)
    rect(g, p.a, x - 4, y - 4, 9, 9)
    rect(g, colors[side], x - 3, y - 3, 7, 7)
  }
  if (quiet) {
    g.restore()
    return
  }
  const flash = 1 - Math.min(1, time * 1.5)
  if (flash > 0) {
    ring(r * (1 - flash ** 3), p.h, 13, flash * 0.6)
    ring(r * (1 - flash ** 3), p.a, 3, flash)
  }
  if (storm) {
    const pulse = Math.floor(time * 2),
      strength = Math.max(0, 1 - (time * 2 - pulse) * 1.5)
    g.globalAlpha = strength * fade
    g.beginPath()
    for (let i = 0; i < 4; i++) {
      const a = i * 2.1 + pulse * 2.3
      const x = i ? Math.cos(a) * r * 0.71 : 0,
        y = i ? Math.sin(a) * r * 0.71 * TILT : 0
      g.moveTo(x, y)
      for (let j = 1; j <= 15; j++) {
        const bend = Math.sin(j * 137 + i * 13 + pulse * 53) * 22
        g.lineTo(x + bend + j * 2, y - j * 22)
      }
    }
    for (const [width, color] of [
      [14, '#448aff6b'],
      [6, p.a],
      [2, '#ffffff'],
    ] as const) {
      g.lineWidth = width
      g.strokeStyle = color
      g.stroke()
    }
    ring(r * (1 - strength * 0.8), p.a, 4, strength)
  } else if (dawn) {
    const phase = time % 1
    ring(r * (0.88 + phase * 0.12), p.a, 3, 0.85 - phase * 0.8)
    for (let i = 0; i < 40; i++) {
      const a = (tau * i) / 40 + 0.12 * time,
        h = (time * 0.68 + i * 0.47) % 1
      const x = (r - 6) * Math.cos(a),
        y = (r - 6) * TILT * Math.sin(a) - 58 * h
      g.globalAlpha = fade * (1 - h)
      rect(g, p.m, x - 4, y, 8, 15)
      rect(g, p.h, x - 2, y - 4, 5, 13)
      rect(g, p.a, x - 1, y, 2, 8)
    }
  } else if (frost) {
    // Six radial crystalline fractures and short facets form a snowflake.
    g.globalAlpha = 0.43 * fade
    g.lineWidth = 2
    g.strokeStyle = p.a
    g.beginPath()
    for (let i = 0; i < 6; i++) {
      const a = (tau * i) / 6,
        x = (r - 7) * Math.cos(a),
        y = (r - 7) * TILT * Math.sin(a)
      g.moveTo(0, 0)
      g.lineTo(x, y)
      for (const t of [0.35, 0.67])
        for (const sign of [-1, 1]) {
          g.moveTo(x * t, y * t)
          g.lineTo(x * t + Math.cos(a + sign * 0.9) * 47, y * t + Math.sin(a + sign * 0.9) * 38)
        }
    }
    g.stroke()
    for (let i = 0; i < 32; i++) {
      const a = i * 2.4,
        d = 24 + ((i * 41) % (r - 24))
      const x = Math.cos(a) * d,
        y = Math.sin(a) * d * TILT - 85 + ((time * 70 + i * 41) % 100)
      rect(g, p.a, x - 1, y - 4, 2, 8)
      rect(g, p.a, x - 4, y - 1, 8, 2)
    }
  } else {
    const pulse = (time * 2) % 1
    ring(r * (1 - pulse), p.h, 4, 0.57 * (1 - pulse))
    for (let i = 0; i < 17; i++) {
      const t = (i * 0.32 + time * 0.69) % 1
      const a = i * 2.4 + time * (1 + t)
      const x = Math.cos(a) * r * (1 - t),
        y = Math.sin(a) * r * TILT * (1 - t) - Math.sin(t * 3.14) * 40
      g.globalAlpha = 0.8 * fade
      rect(g, p.m, x - 4, y - 4, 8, 8)
      rect(g, p.a, x - 2, y - 3, 4, 6)
    }
  }
  // Limit secondary effects in a full battle. Keep recruitment slots
  // readable by drawing fragments beneath feet and motes above helmets.
  const units = f.armies[dawn ? side : foe(side)]
  let drawn = 0
  for (let i = 0; i < units.length && drawn < 30; i++) {
    const u = units[i]
    if (!u.hp || dist2(u, l) > r * r) continue
    const x = u.x - l.x,
      y = (u.y - l.y) * TILT
    drawn++
    if (frost) {
      if (u.moving) continue
      g.globalAlpha = 0.82 * fade
      for (const sign of [-1, 1]) {
        rect(g, p.m, x + sign * 7 - 3, y - 11, 6, 11)
        rect(g, p.h, x + sign * 7 - 2, y - 14, 4, 12)
        rect(g, p.a, x + sign * 7 - 1, y - 15, 2, 6)
      }
    } else if (dawn) {
      const t = (time + i * 0.1) % 1
      g.globalAlpha = fade * (1 - t)
      rect(g, p.a, x - 1, y - 26 - t * 17, 3, 9)
      rect(g, p.a, x - 4, y - 23 - t * 17, 9, 3)
    } else if (!storm) {
      const t = (time * 2) % 1
      g.globalAlpha = 0.9 * fade * (1 - t)
      const dx = x * (1 - t),
        dy = y * (1 - t) - 35 * Math.sin(t * Math.PI) - 15
      rect(g, p.h, dx - 4, dy - 4, 8, 8)
      rect(g, p.a, dx - 2, dy - 3, 4, 5)
    }
  }
  g.restore()
}
