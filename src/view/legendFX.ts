import type { Legacy } from '../game/content'
import { CRY_DURATION, CRY_RADIUS, ECHO_DELAY, SIEGE_DELAY } from '../game/combinations'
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
  if (age < 0) return
  relic(g, f, side, l, scale, quiet, age)
  // The firing family is captured when H is pressed. A culture adopted
  // mid-cast must not display a second pulse that won't actually happen.
  if (l.family === 'savage') {
    const h = f.heroes[side]
    if (h.hp && !h.back && age < CRY_DURATION / 60) warCry(g, f, side, scale, quiet, age)
  } else if (l.family) {
    const shell = l.family === 'industry'
    const delay = (shell ? SIEGE_DELAY : ECHO_DELAY) / 60
    if (age > delay + 0.6) return
    g.save()
    g.translate(l.x, l.y * TILT)
    const r = LEGEND_RADIUS[l.id]
    if (shell) bombard(g, r, age - delay, quiet, scale)
    else echo(g, r, age - delay, quiet, scale)
    g.restore()
  }
}

function relic(g: Brush, f: Frame, side: Side, l: Legacy, scale: number, quiet: boolean, age: number) {
  const duration = LEGEND_DURATION[l.id] + (l.family === 'arcane' && l.id === 'frost' ? ECHO_DELAY / 60 : 0),
    r = LEGEND_RADIUS[l.id]
  const storm = l.id === 'storm',
    dawn = l.id === 'phoenix',
    frost = l.id === 'frost'
  // Last storm pulse lands at the end of the interval.
  const remaining = duration + (storm ? 0.36 : 0) - age
  if (remaining <= 0) return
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

// Industrial shells land on the original cast circle even if the caster
// has ridden away. The brackets show the outside of the demolition area.
function bombard(g: Brush, r: number, t: number, quiet: boolean, scale: number) {
  const hot = '#ff732e',
    core = '#fff4a4'
  const after = Math.max(0, t / 0.6)
  g.globalAlpha = 1 - after
  g.save()
  g.scale(1, TILT)
  g.lineWidth = 4 / scale
  g.strokeStyle = t < 0 ? '#ffac4f' : core
  for (let i = 0; i < 8; i++) {
    g.rotate(tau / 8)
    g.beginPath()
    g.arc(0, 0, r + 7, -0.19, 0.19)
    g.stroke()
    rect(g, core, r - 10, -2, 19, 4)
  }
  if (t >= 0) {
    g.beginPath()
    g.arc(0, 0, r * (quiet ? 1 : 1 - (1 - after) ** 4), 0, tau)
    g.fillStyle = '#ff5a332e'
    g.fill()
    g.lineWidth = 10 * (1 - after)
    g.strokeStyle = hot
    g.stroke()
  }
  g.restore()
  if (quiet) return
  // Curved fuses converge on a staggered ring of impacts.
  for (let i = 0; i < 7; i++) {
    const x = i ? r * 0.62 * Math.cos((i * tau) / 6) : 0
    const y = i ? TILT * r * 0.62 * Math.sin((i * tau) / 6) : 0
    if (t < 0) {
      const flight = -t * (1.5 + (i % 3) * 0.4)
      if (flight > 1) continue
      const X = x + 83 * flight,
        Y = y - 345 * flight
      g.save()
      g.translate(X, Y)
      g.rotate(0.24)
      rect(g, '#692136', -6, -14, 12, 21)
      rect(g, hot, -4, -48, 8, 50)
      rect(g, core, -2, -24, 4, 28)
      g.restore()
    } else {
      for (let j = 0; j < 7; j++) {
        const d = Math.sqrt(after) * (30 + 7 * (j % 3))
        const X = x + Math.cos(j * 2.4 + i) * d
        const Y = y + Math.sin(j * 2.4 + i) * d * TILT - 106 * after * (1 - after)
        const size = (1 - after) * (j === 0 ? 15 : 7)
        rect(g, j % 2 ? hot : core, X - size, Y - size, 2 * size, 2 * size)
      }
    }
  }
}

// Arcane echoes wind inward, then discharge where the first pulse landed.
function echo(g: Brush, r: number, t: number, quiet: boolean, scale: number) {
  const a = t < 0 ? (-t * 60) / ECHO_DELAY : t / 0.6
  const extent = quiet ? 0.8 : t < 0 ? 0.22 + 0.78 * a : 0.22 + 0.78 * (1 - (1 - a) ** 3)
  g.scale(1, TILT)
  g.globalAlpha = t < 0 ? 0.75 : 1 - a
  g.rotate(quiet ? 0 : t * 1.6)
  g.strokeStyle = '#87ffff'
  g.lineWidth = (t < 0 ? 2 : 7) / scale
  g.beginPath()
  g.arc(0, 0, r * extent, 0, tau)
  g.stroke()
  for (let j = 0; j < 8; j++) {
    g.rotate(tau / 8)
    g.save()
    g.translate(r * extent, 0)
    g.rotate(Math.PI / 4)
    rect(g, '#5a309b', -9, -9, 18, 18)
    rect(g, '#86ffff', -7, -7, 14, 14)
    rect(g, '#783bd1', -5, -5, 10, 10)
    rect(g, '#f9fdff', -2, -2, 4, 4)
    g.restore()
  }
  if (quiet || t < 0) return
  g.lineWidth = 4 * (1 - a)
  g.beginPath()
  g.arc(0, 0, r * extent * 0.73, 0, tau)
  g.strokeStyle = '#ec91ff'
  g.stroke()
}

function warCry(g: Brush, f: Frame, side: Side, scale: number, quiet: boolean, age: number) {
  const h = f.heroes[side],
    r = CRY_RADIUS
  const beat = quiet ? 0 : (age * 2) % 1
  g.save()
  g.translate(h.x, h.y * TILT)
  g.lineWidth = 3 / scale
  g.strokeStyle = '#ff9354'
  g.setLineDash([12, 9])
  g.beginPath()
  g.ellipse(0, 0, r, r * TILT, 0, 0, tau)
  g.stroke()
  g.setLineDash([])
  if (!quiet) {
    g.globalAlpha = 0.7 * (1 - beat)
    g.beginPath()
    g.ellipse(0, 0, r * (0.7 + 0.3 * beat), r * TILT * (0.7 + 0.3 * beat), 0, 0, tau)
    g.stroke()
  }
  let shown = 0
  for (const u of f.armies[side]) {
    if (!u.hp || u.recovering || u.busy || dist2(h, u) > r * r) continue
    const x = u.x - h.x,
      y = (u.y - h.y) * TILT - 25 - 11 * beat
    g.globalAlpha = quiet ? 0.8 : 1 - beat
    for (let i = 0; i < 3; i++) {
      rect(g, '#6c2035', x - 6 + i * 2, y - 2 * i, 12 - i * 4, 3)
      rect(g, i ? '#ff8849' : '#fff287', x - 6 + i * 2, y - 2 * i - 1, 12 - i * 4, 2)
    }
    if (++shown >= 24) break
  }
  g.restore()
}
