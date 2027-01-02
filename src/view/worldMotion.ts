import { BURST_SPEED } from '../game/dragonRider'
import { clamp, dist2, STEP, TILT, type Fighter, type Frame, type Side, type Vec } from '../game/model'
import { sampleTime } from './frontierMotion'

const MS = STEP * 1000

// Keep one simulation timeline for the camera, feet, wing beats and effects.
// The worker normally publishes every other tick, the visitor every fourth.
// A lost or bunched update must not redefine the interpolation delay.
export class WorldClock {
  private anchor = 0
  private sample = 0
  private interval = 0
  private cadence = 0
  private slower = 0
  private rate = 1
  private cursor = 0
  private last?: number

  accept(f: Frame, previous: Frame | undefined, now: number) {
    const trial = f.basin?.onslaught
    const rate = trial?.frozen || f.outcome !== null || f.basin?.journey?.pass?.panel ? 0 : trial?.slow ? .25 : 1
    const ticks = previous ? f.tick - previous.tick : 0
    this.sample = f.tick * MS
    this.interval = ticks * MS
    // The host can promote the guest to 30 updates/sec. A fixed four-tick
    // delay against a two-tick pair pins every intermediate draw to the old
    // position. Follow the actual stream, ignoring an isolated skipped frame.
    if(!f.visiting||!previous||!previous.visiting||ticks<0||ticks>18){
      this.cadence=(f.visiting?4:2)*MS
      this.slower=0
    }else if(ticks>0&&ticks<=2){
      this.cadence=2*MS
      this.slower=0
    }else if(ticks>=4&&++this.slower>=2)this.cadence=4*MS
    if (!previous || ticks < 0 || ticks > 18 || rate !== this.rate || !rate) {
      this.last = undefined
      this.anchor = now
    } else if (ticks || now - this.anchor > 250) {
      this.anchor = sampleTime(this.anchor * rate, ticks, now * rate) / rate
    }
    this.rate = rate
    return this.sample
  }

  read(now: number) {
    // RAF reports the start of a frame, which can precede packet delivery.
    // Follow that steady clock, correcting delivery jitter gradually. Freeze
    // after a bounded gap instead of running a stale world indefinitely.
    const horizon = this.rate ? clamp(Math.max(this.cadence, this.interval) + 2 * MS, 4 * MS, 250) : 0
    const age = (now - this.anchor) * this.rate
    const target = this.sample + clamp(age, -MS, horizon)
    const elapsed = this.last === undefined ? 0 : Math.max(0, now - this.last)
    const next = this.cursor + elapsed * this.rate
    if (this.last === undefined || elapsed > 250 || Math.abs(target - next) > 180) {
      this.cursor = Math.max(0, target)
    } else {
      const correction = (target - next) * -Math.expm1(-elapsed / 110)
      this.cursor = Math.max(this.cursor, Math.min(this.sample + horizon, next + clamp(correction, -elapsed*.12, elapsed*.12)))
    }
    this.last = now
    const offset = this.cursor - this.sample
    const alpha = this.interval > 0 && this.rate ? clamp(1 + (offset - this.cadence) / this.interval, 0, 1) : 1
    return { time: this.cursor, offset, alpha, rate: this.rate, remaining: clamp(horizon - age + elapsed*this.rate, 0, elapsed*this.rate) }
  }
}

// A new body or map is a cut, even if it has the same round and tick.
// Re-anchor the camera too, so the player never flies across the old map.
export function continuousView(f: Frame, prior: Frame | undefined, side: Side) {
  if (!prior || prior.round !== f.round || prior.basin?.worldSeed !== f.basin?.worldSeed ||
      prior.basin?.borderlands !== f.basin?.borderlands ||
      f.tick < prior.tick || f.tick - prior.tick > 18) return false
  const h = f.heroes[side], before = prior.heroes[side]
  const pass = f.basin?.journey?.pass, last = prior.basin?.journey?.pass
  if (h.life !== before.life || h.slot !== before.slot || !!pass?.expedition !== !!last?.expedition ||
      !!pass?.forge !== !!last?.forge) return false
  const maximum = Math.max(145, (f.tick - prior.tick + 1) * STEP * BURST_SPEED)
  return dist2(h, before) <= maximum ** 2
}

// Nearest-neighbour textures must translate on a single raster. Otherwise
// the terrain is resampled under each road and building as the camera moves.
// Carry the fractional remainder into moving bodies only, so their final
// screen position is rounded once, even when moving with the camera.
export function projectOrigin(x: number, y: number, scale: number) {
  const ox = Math.round(x), oy = Math.round(y)
  return { ox, oy, residual: { x: (x-ox)/scale, y: (y-oy)/(TILT*scale) } }
}

export type Surge = { vx: number; vy: number; remaining: number }

// The final boosted simulation step is boost-1. A breath can change the
// facing without changing the flight path, even with the stick released.
export function flightSurge(f: Frame, before?: Fighter): Surge | undefined {
  const wing = f.basin?.journey?.dragon
  if (!wing?.mounted || !wing.boost || wing.boost <= f.tick) return
  const h = f.heroes[0]
  const angle = wing.jet && before && dist2(before,h) > 0 ? Math.atan2(h.y-before.y,h.x-before.x) : h.dir
  return { vx: Math.cos(angle)*BURST_SPEED, vy: Math.sin(angle)*BURST_SPEED, remaining: (wing.boost-f.tick-1)*STEP }
}

export function advanceWalk(p: Vec, h: Vec, dt: number, lead: number, vx: number, vy: number, surge?: Surge) {
  const boosted = surge ? Math.min(lead, surge.remaining) : 0
  const fast = surge ? clamp(surge.remaining - (lead-dt), 0, dt) : 0
  const extraX = surge ? surge.vx-vx : 0, extraY = surge ? surge.vy-vy : 0
  p.x += vx*dt + extraX*fast
  p.y += vy*dt + extraY*fast
  const dx = h.x + vx*lead + extraX*boosted - p.x, dy = h.y + vy*lead + extraY*boosted - p.y
  const error = Math.hypot(dx,dy)
  // Ignore sub-pixel clock noise while running, but converge exactly on
  // the authoritative position at rest, after collisions or on landing.
  const tolerance = vx || vy || fast ? .5 : 0
  if (error > tolerance) {
    const ease = -Math.expm1(-dt * (error > 24 ? 22 : 15)) * (1 - tolerance/error)
    p.x += dx*ease
    p.y += dy*ease
  }
}
