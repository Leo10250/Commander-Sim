import { TYPES, type Kind } from './content'
import type { Dead } from './afterlife'
import { travelFactor } from './atlas'
import type { Basin } from './basin'
import { MARCH_SPEED, RUN_SPEED, type Fighter, type Vec } from './model'

// A roll belongs to the roster slot. Training changes its multiplier once,
// and a traveler carries that final speed even when the home army is paused.
export const basePace = (roll: number) => 66 + roll * 16
export const trainedPace = (base: number, kind: Kind) => base * TYPES[kind].speed
export const slotFraction = (slot: number) => (Math.abs(slot) * .61803398875 + .5) % 1
type Walker = { slot: number; kind: Kind; speed?: number }
export function troopSpeed(u: Walker) {
  // Older expedition saves and local militia have no home roll. This is
  // deterministic across clients and never draws from the campaign RNG.
  return u.speed ?? trainedPace(basePace(slotFraction(u.slot)), u.kind)
}

export function summonSpeed(m: Dead) {
  const d = m.undead, role = d.role
  return role === 'dragon' ? 167 : role === 'ghoul' ? 68 + Math.abs(m.id % 11) : role === 'giant' ? 62 :
    role === 'knight' ? 114 : role === 'king' ? 94 : trainedPace(82, d.memory?.kind ?? 'warrior')
}

// Steering is expressed in world units per second. Only the caller knows
// whether to integrate it at 30 Hz (overworld) or 60 Hz (pass and foundry).
export function approachRate(distance: number, speed: number, tick: number, slowedUntil?: number, duty = false) {
  return speed * ((slowedUntil ?? 0) > tick ? .82 : 1) * (distance < 3 ? 0 : 1 / Math.max(duty ? 8 : 26, distance))
}
export function movementLimit(dx: number, dy: number, limit: number) {
  return limit > 0 ? limit / Math.max(limit, Math.hypot(dx, dy)) : 0
}
export const commanderClearance = 28
export const rearGuard = (kind: Kind) => TYPES[kind].job === 'support' || TYPES[kind].attack === 'heal' || kind === 'builder'

// Shift reduces the input vector before it is sent over the wire. Leave
// enough headroom for the slowest follower to turn around obstacles.
export const marching = (input: number) => input > 0 && input * RUN_SPEED <= MARCH_SPEED + .1
export const matchPace = (pace: number, input: number, followerSpeed: number) =>
  input ? Math.min(pace, followerSpeed * .9 / input) : pace

// A shared roster may contain a partner's army, distant town watches and a
// party still below ground. Only this captain's actual followers set Shift.
export function fieldMarch(b: Basin, h: Fighter, input: number, pace: number, terrain: number) {
  const j = b.journey!, banners = j.banners, g = b.game, vigil = j.pass?.vigil
  for (const u of b.units(0)) {
    if (!u.hp || u.away || u.captive || u.group || u.duty || u.guard || u.recovering || u.rotation ||
        (g.partner && u.captain !== g.seatId)) continue
    const order = banners?.tactics.directive(u)
    if ((order ?? h.order) !== 'follow' || (!order && (banners?.stationed(u) || banners?.rally))) continue
    if (!order && vigil?.phase === 'offer' && vigil.meeting && vigil.slot === u.slot && vigil.serial === u.serial) continue
    const spec = TYPES[u.kind]
    if (spec.job === 'support' && b.teams[0].pin && !banners?.target(u)) continue
    pace = matchPace(pace, input, troopSpeed(u) * (spec.air ? 1 : travelFactor(u)) / terrain)
  }
  if (!banners?.summonPost()) for (const m of j.unliving.view.allies) {
    if (!j.unliving.mobile(m)) continue
    const command = m.undead.command
    if (command ? command.order !== 'follow' : banners?.rally || h.order !== 'follow') continue
    pace = matchPace(pace, input, summonSpeed(m) / terrain)
  }
  return pace
}

// Stable world-space offsets prevent the wings trading places on each turn.
// Return fresh positions for every persistent Formation in the save graph.
export function rankOffsets(n: number) {
  const points: Vec[] = []
  const span = Math.ceil(Math.sqrt(n)) + 1
  for (let i = -span; i <= span; i++)
    for (let j = -span; j <= span; j++) {
      const x = (j + (i & 1) * 0.5) * 25.5,
        y = i * 22.5
      if (x * x + y * y > 31 ** 2) points.push({ x, y })
    }
  return points.sort((a, b) => a.x * a.x + a.y * a.y - b.x * b.x - b.y * b.y).slice(0, n)
}
export function columnCenter(anchor: Vec, heading: Vec, radius: number, follow: boolean) {
  const trail = follow ? (radius - 54) * .43 : 0
  return { x: anchor.x - heading.x * trail, y: anchor.y - heading.y * trail }
}
// A support soldier keeps a staggered post behind the direction of travel,
// independently of where the player is aiming or swinging their weapon.
export function rearStation(anchor: Vec, heading: Vec, radius: number, follow: boolean, slot: number, side = 1) {
  const angle = (slotFraction(slot) - .5) * 2.54
  const distance = (radius - (follow ? 21 : 32)) * Math.sqrt(.12 + .88 * ((Math.abs(slot) * .41421356237 + .35) % 1))
  const behind = distance * Math.cos(angle), across = side * distance * Math.sin(angle)
  return { x: anchor.x - heading.x * behind - heading.y * across, y: anchor.y - heading.y * behind + heading.x * across }
}
