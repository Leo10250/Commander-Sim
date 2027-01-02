import { RELEASE_TICKS, TILT, clamp, type Fighter, type Frame, type Release, type Side } from '../game/model'
import type { Brush } from './art'
import { ReleaseCursor, shotStyle } from './releaseFeed'
import { empoweredCut, techniqueContacts } from './masteryArt'

const ink = '#12132e',
  white = '#fffde8',
  gold = '#ffcb42',
  mint = '#6affba'
const tau = Math.PI * 2

function shape(g: Brush, c: string, ...vertices: number[]) {
  g.beginPath()
  g.moveTo(vertices[0], vertices[1])
  for (let i = 2; i < vertices.length; i += 2) g.lineTo(vertices[i], vertices[i + 1])
  g.closePath()
  g.lineWidth = 3
  g.strokeStyle = ink
  g.stroke()
  g.fillStyle = c
  g.fill()
}

function outline(g: Brush, color: string, width: number) {
  g.lineWidth = width + 3
  g.strokeStyle = ink
  g.stroke()
  g.lineWidth = width
  g.strokeStyle = color
  g.stroke()
}

function plus(g: Brush) {
  g.fillStyle = ink
  g.fillRect(-8, -4, 16, 8)
  g.fillRect(-4, -8, 8, 16)
  g.fillStyle = mint
  g.fillRect(-7, -2.5, 14, 5)
  g.fillRect(-2.5, -7, 5, 14)
}

const spark = [
  -11, 1, -5, -2, -7, -8, -1, -5, 2, -12, 4, -5, 10, -7, 6, 0, 11, 4, 4, 5, 2, 11, -2, 5, -8, 8, -5, 2,
]
function burst(g: Brush, color: string) {
  shape(g, color, ...spark)
  g.fillStyle = white
  g.fillRect(-5, -2, 10, 4)
  g.fillRect(-2, -5, 4, 10)
}

// One silhouette per result. Kept upright even on vertical and left-facing
// shots. The health change, endpoint and trace all appear on the same paint.
function contact(g: Brush, e: Release, own: boolean, scale: number) {
  // Piercing damage may sum multiple victims. Never print its total on
  // a single blocker or duplicate a hero's normal damage number.
  if (e.amount > 0 && (e.outcome === 'heal' || (e.outcome === 'wall' && e.variant === 'ram'))) {
    const healing = e.outcome === 'heal'
    const label = (healing ? '+' : '−') + e.amount
    g.textAlign = 'center'
    g.lineWidth = 3
    g.strokeStyle = ink
    g.fillStyle = healing ? mint : white
    g.font = '800 15px Barlow, sans-serif'
    // Two patients can occupy the same narrow gap at minimum zoom.
    const y = own ? -15 : 28
    g.strokeText(label, 0, y)
    g.fillText(label, 0, y)
  }
  const size = e.outcome === 'wall' ? 1 : clamp(scale, 0.78, 1)
  g.scale(size, size)
  switch (e.outcome) {
    case 'heal':
      plus(g)
      break
    case 'hit':
      if (!own) g.globalAlpha *= 0.8
      burst(g, '#ff9c23')
      break
    case 'parry':
    case 'block':
      shape(g, '#5ab2ff', 0, -10, 9, -7, 8, 3, 5, 8, 0, 11, -5, 8, -8, 3, -9, -7)
      g.fillStyle = white
      g.fillRect(-5, -4, 10, 3)
      g.fillRect(-1, -6, 2, 12)
      if (e.outcome === 'parry') shape(g, white, 7, -7, 12, -18, 12, -12, 17, -11)
      break
    case 'wall':
      g.fillStyle = ink
      g.fillRect(-12, -10, 24, 20)
      g.fillStyle = '#fffbd6'
      g.fillRect(-9, -7, 8, 6)
      g.fillRect(1, -7, 8, 6)
      g.fillStyle = '#ffc061'
      g.fillRect(-9, 1, 4, 6)
      g.fillRect(-3, 1, 8, 6)
      g.fillRect(7, 1, 2, 6)
      break
    case 'evade':
      for (let i = 0; i < 2; i++) {
        g.beginPath()
        g.arc(i * 6 - 8, 0, 8, -1.3, 1.3)
        outline(g, '#bcfaff', 2)
      }
      break
    case 'miss':
      g.beginPath()
      g.arc(0, 0, 7, 0, tau)
      outline(g, white, 2)
      break
  }
}

export function shotLine(e: Release, scale: number) {
  const dx = (e.endX - e.x) * scale,
    dy = (e.endY - e.y) * TILT * scale
  const distance = Math.hypot(dx, dy)
  // Leave a shaft behind the point of contact even on overlapping sprites.
  // Never draw beyond the resolved endpoint.
  const angle = distance < 1 ? Math.atan2(Math.sin(e.dir) * TILT, Math.cos(e.dir)) : Math.atan2(dy, dx)
  return { dx, dy, distance, angle }
}

function bolt(g: Brush, e: Release, d: number, own: boolean, offset: number) {
  const care = e.variant === 'heal',
    arrow = e.variant === 'arrow' || e.variant === 'pierce'
  const style = shotStyle(e),
    javelin = style === 'javelin'
  const rim = own ? gold : '#ff6355'
  const c = care
    ? mint
    : style === 'magic'
      ? '#dd99ff'
      : style === 'acid'
        ? '#c9ff5e'
        : style === 'laser'
          ? '#63fffe'
          : style === 'flame'
            ? '#ff923d'
            : rim
  const len = care ? d : Math.max(40, d),
    start = d - len,
    heavy = e.variant === 'pierce'
  const width = heavy ? 3 : own ? 2.5 : 2.1
  // Simultaneous opposing shots can have identical paths. Fan the two
  // *middles* a few CSS pixels apart, keeping both contacts anchored.
  g.beginPath()
  g.moveTo(start, 0)
  const padding = Math.min(len * 0.25, 14)
  g.lineTo(start + padding, offset)
  g.lineTo(d - padding, offset)
  g.lineTo(d, 0)
  // A fading track behind a short fletched shaft keeps bows distinct from
  // a muzzle flash or a continuous energy beam. Endpoints always stay put.
  if (arrow || care) {
    if (len > 93) g.setLineDash([6, 4])
    outline(g, c, care ? 2.2 : 1.6)
    g.setLineDash([])
  } else {
    outline(g, c, width + 0.8)
    g.strokeStyle = white
    g.lineWidth = width
    g.stroke()
  }
  g.translate(0, offset)
  if (care) {
    if (d < 90) return
    g.translate(start + len * 0.48, 0)
    g.scale(0.68, 0.68)
    plus(g)
  } else if (arrow) {
    const head = d - padding,
      tail = Math.max(start + 8, head - 59)
    const barb = heavy ? 18 : 13
    g.beginPath()
    g.moveTo(tail, 0)
    g.lineTo(head - 3, 0)
    outline(g, white, width)
    if (javelin) {
      shape(g, '#e9f7ff', head, 0, head - 13, -6, head - 21, 0, head - 13, 6)
      g.fillStyle = '#966139'
      for (let i = 0; i < 3; i++) g.fillRect(head - 20 - i * 4, -2, 2, 4)
    } else shape(g, c, head, 0, head - barb, -6, head - barb + 3, 0, head - barb, 6)
    g.fillStyle = white
    g.fillRect(head - barb + 4, -1, 6, 2)
    if (len >= 55 && !javelin) {
      g.translate(Math.max(tail, start + padding), 0)
      for (const dy of [-4, 4]) {
        g.beginPath()
        g.moveTo(0, dy)
        g.lineTo(6, 0)
        outline(g, rim, 2)
      }
    }
  } else if (style === 'magic' || style === 'laser') {
    g.translate(start + 14, 0)
    shape(g, c, 0, -8, 10, 0, 0, 8, -10, 0)
    g.fillStyle = white
    g.fillRect(-2, -3, 5, 6)
  } else if (style === 'acid') {
    for (let i = 0; i < 3; i++) {
      g.beginPath()
      g.arc(start + 8 + i * 10, i % 2 ? 3 : -2, 4, 0, tau)
      outline(g, c, 2)
    }
  } else {
    g.translate(start + Math.min(21, len * 0.29), 0)
    if (len < 70) g.scale(0.66, 0.66)
    shape(g, gold, -5, -2, 2, -8, 4, -3, 14, 0, 4, 3, 2, 8, -5, 2)
    g.fillStyle = white
    g.fillRect(-2, -2, 7, 4)
  }
}

function melee(g: Brush, e: Release, d: number, own: boolean) {
  const c = own ? gold : '#ff8670'
  if (e.variant === 'thrust') {
    g.beginPath()
    g.moveTo(0, 0)
    g.lineTo(d, 0)
    outline(g, c, 3)
    shape(g, white, d, 0, d - 14, -5, d - 10, 0, d - 14, 5)
  } else if (e.variant === 'ram') {
    const l = Math.max(0, d - 25)
    shape(g, '#af6632', 0, -5, d, -5, d, 5, 0, 5)
    shape(g, '#adc8db', l, -8, d, -8, d, 8, l, 8, l + 4, 0)
    g.fillStyle = white
    g.fillRect(l + 3, -6, Math.max(0, d - l - 5), 3)
  } else {
    for (const x of [d - 11, d]) shape(g, c, x - 10, -9, x, -5, x, 5, x - 10, 9, x - 6, 0)
  }
}

function impact(g: Brush, e: Release, scale: number, u: number) {
  const r = (e.radius ?? 0) * scale
  if (e.kind === 'tank') {
    g.save()
    g.beginPath()
    g.moveTo((e.x - e.endX) * scale, (e.y - e.endY) * scale * TILT)
    g.lineTo(0, 0)
    g.setLineDash([8, 5])
    outline(g, gold, 4)
    g.restore()
  } else if (r > 0) {
    g.beginPath()
    g.ellipse(0, 0, r, r * TILT, 0, 0, tau)
    outline(g, white, 2)
  }
  for (let i = 0; i < 9; i++) {
    const a = (i * tau) / 9
    const d = (0.34 + 0.22 * Math.sin(i * 5) + 0.32 * u) * r
    const x = Math.cos(a) * d,
      y = Math.sin(a) * d * TILT - Math.sin(Math.PI * u) * 15
    g.fillStyle = ink
    g.fillRect(x - 3, y - 3, 7, 7)
    g.fillStyle = i % 2 ? gold : '#bc9a75'
    g.fillRect(x - 2, y - 2, 5, 4)
  }
  if (e.outcome === 'hit') burst(g, gold)
}

// The arrow hits on release. Draw its slipstream collapsing toward the
// point of contact and the shaft vibrating there, without a second hit.
function looseArrow(g: Brush, d: number, u: number, piercing: boolean) {
  const fade = g.globalAlpha
  const c = piercing ? '#88f7ff' : gold
  const tail = Math.max(0, d - (piercing ? 43 : 31))
  if (d > 34) {
    const start = 17 + (d - 17) * (1 - (1-u)**2)
    g.globalAlpha = fade * (1-u)
    g.beginPath()
    g.moveTo(start, 0)
    g.lineTo(d, 0)
    outline(g, c, piercing ? 3 : 1.5)
    for (let i = 0; i < (piercing ? 10 : 5); i++) {
      const t = ((i * .74) % 1 + u) * .66
      if (t >= 1) continue
      const x = 16 + t * (d-16)
      const y = (i%2 ? -1 : 1) * (4 + (i%3) * 2 + u * 7)
      g.fillStyle = i%3 ? white : c
      g.fillRect(x, y, Math.min(12 * (1-u), d-x), piercing ? 2 : 1)
    }
    g.globalAlpha = fade
  }
  g.translate(d, 0)
  g.rotate(.16 * Math.sin(31*u) * (1-u)**3)
  g.beginPath()
  g.moveTo(tail-d, 0)
  g.lineTo(-3, 0)
  outline(g, white, 2)
  shape(g, c, 0, 0, -10, -4, -8, 0, -10, 4)
  if (d > 25) for (const sign of [-1,1]) {
    g.beginPath()
    g.moveTo(tail-d, sign*3)
    g.lineTo(tail-d+6, 0)
    outline(g, c, 2)
  }
}

function paint(g: Brush, e: Release, scale: number, own: boolean, u: number, crossing: boolean, localBow: boolean) {
  const { dx, dy, distance, angle } = shotLine(e, scale)
  const ground = e.variant === 'impact'
  g.save()
  g.translate(e.x, e.y * TILT - (ground ? 0 : 8))
  g.scale(1 / scale, 1 / scale)
  g.lineCap = 'round'
  g.lineJoin = 'round'
  if (e.secondary && !e.technique) {
    g.save()
    g.translate((e.secondary.x-e.x)*scale,(e.secondary.y-e.y)*scale*TILT)
    g.scale(.6,.6)
    burst(g,gold)
    g.restore()
  }
  if (ground) {
    g.translate(dx, dy)
    impact(g, e, scale, u)
  } else if (e.variant === 'slash' && e.technique) {
    empoweredCut(g, e, scale, own, scale < .7 ? .5 : u)
  } else if (e.variant === 'slash') {
    const a = (e.arc ?? 2) / 2,
      r = (e.radius ?? 0) * scale
    g.scale(1, TILT)
    g.rotate(e.dir)
    g.beginPath()
    g.arc(0, 0, r, -a + u * a, a)
    outline(g, own ? '#fff0a1' : '#ff8d80', 3)
  } else if (e.outcome === 'launch') {
    // A launch flash only. The live zone owns flight, not this brief event.
    g.rotate(angle)
    g.translate(10 * scale, 0)
    if (e.variant === 'shell') {
      const c = e.kind === 'plasma' ? mint : e.kind === 'siegeMage' ? '#ddb2ff' : gold
      shape(g, c, -4, 4, -8, -6, 1, -4, 7, -14, 9, -4, 16, -3, 7, 4)
    } else {
      shape(g, white, 0, -6, 9, 0, 0, 6, 3, 0)
    }
  } else {
    g.save()
    g.rotate(angle)
    if (e.variant === 'ram' || e.variant === 'shove' || e.variant === 'thrust') melee(g, e, distance, own)
    else if (localBow) looseArrow(g, distance, u, e.variant === 'pierce')
    else bolt(g, e, distance, own, crossing ? -5 : 0)
    g.restore()
    if (e.through && !localBow)
      for (const p of e.through) {
        g.save()
        g.translate((p.x - e.x) * scale, (p.y - e.y) * TILT * scale)
        g.scale(0.64, 0.64)
        burst(g, gold)
        g.restore()
      }
    g.save()
    g.translate(dx, dy)
    if (!localBow || (e.outcome !== 'hit' && e.outcome !== 'miss')) contact(g, e, own, scale)
    g.restore()
  }
  if (e.technique) techniqueContacts(g, e, scale)
  g.restore()
}

type Active = { event: Release; start: number; localBow: boolean }
const lifespan = (RELEASE_TICKS * 1000) / 60

type Screen = { scale: number; ox: number; oy: number; width: number; height: number; sidebar: boolean }

// A zoomed-in arrow can land beyond the canvas, under the score strip,
// inspector or minimap. Keep its world-space contact intact and repeat the
// result at the shooter's marker. No DOM measurement on the render path.
export function coveredEndpoint(e: Release, camera: Screen) {
  const { scale, ox, oy, width: w, height: h, sidebar } = camera
  const x = ox + e.endX * scale,
    y = oy + (e.endY * TILT - (e.variant === 'impact' ? 0 : 8)) * scale
  const left = clamp(w * 0.22, 238, 325) + 24
  const right = w - clamp(w * 0.194, 210, 310) - 24
  if (x < 15 || x > w - 15 || y < 15 || y > h - 15) return true
  if (sidebar && x < clamp(w * 0.295, 335, 446) + 22) return true
  if (x < left && y < 196) return true
  if (x > right && (y < 85 || y > h - 208)) return true
  return Math.abs(x - w / 2) < 300 && (y < 138 || y > h - 150)
}

export class ReleaseLayer {
  private feed = new ReleaseCursor()
  private events: Active[] = []
  clear() {
    this.feed.clear()
    this.events.length = 0
  }

  accept(f: Pick<Frame, 'round' | 'tick' | 'releases' | 'basin' | 'soloGrowth'>, now: number) {
    const live = this.feed.accept(f, (e) => {
      // The Crown animates the blades leaving their orbit, including on
      // a technique strike. Keep the soldier and projectile passes intact.
      if(e.slot === -1 && e.variant === 'slash' && f.basin?.teams[e.side].crown) return
      const localBow = !!f.soloGrowth && !e.side && e.slot === -1 && (e.variant === 'arrow' || e.variant === 'pierce')
      this.events.push({ event: e, start: now - ((f.tick - e.tick) * 1000) / 60, localBow })
    })
    // Keep this list bounded even when the browser stops painting.
    if (this.events.length)
      this.events = this.events.filter(
        ({ event: e, start }) =>
          e.round === f.round && f.tick - e.tick < RELEASE_TICKS && now - start < lifespan,
      )
    return live
  }

  badge(g: Brush, h: Fighter, camera: Screen, now: number) {
    for (let i = this.events.length - 1; i >= 0; i--) {
      const { event: e, start } = this.events[i]
      if (
        e.side !== h.side ||
        e.slot !== h.slot ||
        now - start >= lifespan ||
        !(e.variant === 'arrow' || e.variant === 'shot' || e.variant === 'pierce' || e.variant === 'impact')
      )
        continue
      if (!coveredEndpoint(e, camera)) return
      const { scale, ox, oy } = camera
      const angle = shotLine(e, scale).angle
      // An outlined plaque anchored below the marker cannot be mistaken
      // for a second contact along the route. Keep the shot itself clear.
      const x = ox + h.x * scale + (Math.cos(angle) > 0 ? -32 : 32),
        y = oy + h.y * TILT * scale + 25
      g.save()
      g.translate(Math.round(x), Math.round(y))
      g.fillStyle = ink
      g.fillRect(-22, -13, 44, 26)
      g.fillStyle = gold
      g.fillRect(-21, -12, 42, 2)
      g.translate(-10, 1)
      g.rotate(angle)
      shape(g, gold, -4, -6, 7, 0, -4, 6, -2, 0)
      g.rotate(-angle)
      g.translate(19, 0)
      g.scale(0.8, 0.8)
      contact(g, e, true, 1)
      g.restore()
      return
    }
  }

  draw(g: Brush, me: Side, scale: number, now: number, reduced: boolean) {
    if (!this.events.length) return
    for (const own of [false, true])
      for (const { event: e, start, localBow } of this.events) {
        if ((e.side === me) !== own || now - start >= lifespan) continue
        const u = clamp((now - start) / lifespan, 0, 1)
        g.globalAlpha = reduced || scale < 0.7 ? 1 : 1 - Math.max(0, u - 0.57) * 1.6
        const crossing = this.events.some(
          ({ event: other }) =>
            e.side !== other.side &&
            Math.cos(e.dir - other.dir) < -0.96 &&
            Math.abs((other.y - e.y) * Math.cos(e.dir) - (other.x - e.x) * Math.sin(e.dir)) * scale < 7,
        )
        paint(g, e, scale, own, reduced ? 0.5 : u, crossing, localBow)
      }
    g.globalAlpha = 1
  }
}
