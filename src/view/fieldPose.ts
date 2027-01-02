import { TYPES, type Creature, type Kind, type Zone } from '../game/content'
import { clamp, TILT, type Fighter, type Frame, type Vec } from '../game/model'
import { diveLanding } from '../game/skirmish'
import type { Pose } from './art'

// The same field of view and walk cycle travel across campaign maps.
export function campaignScale(width:number,height:number,zoom=.95) {
  return Math.max(width/1220,height/790)*zoom
}

// Five projected attack angles, mirrored with the sprite. Keep continuous
// pointer coordinates out of the texture cache and out of hit detection.
export function weaponPitch(pose:Pose,dir:number,tilt=TILT){
  if(pose!=='lift'&&pose!=='cut'&&pose!=='follow')return 0
  const angle=Math.atan2(Math.sin(dir)*tilt,Math.abs(Math.cos(dir)))
  const step=Math.PI/4
  return Math.round(angle/step)*step
}

export function commanderPose(h: Fighter, now: number): Pose {
  switch (h.act) {
    case 'stagger':
      return 'recoil'
    case 'block':
      return 'guard'
    case 'bash':
      return h.back && h.kind && TYPES[h.kind].attack !== 'melee' ? 'guard' : 'bash'
    case 'windup':
      return 'lift'
    case 'dash':
      return 'sprint'
    case 'heavy':
      return h.time < (h.wind ?? 0.47) ? 'lift' : h.weapon!=='bow' && h.time<(h.wind??.47)+.12?'cut':'follow'
    case 'light':
      if(h.time < (h.wind ?? .1))return 'lift'
      if(h.weapon==='bow'||(h.kind&&TYPES[h.kind].attack!=='melee'))return 'follow'
      return h.time < (h.wind ?? .1) + .13 ? 'cut' : 'follow'
    case 'rush':
      return h.time < 0.68 ? 'guard' : 'cut'
    default:
      return !h.moving ? 'idle' : now % 260 < 130 ? 'walk' : 'stride'
  }
}

export function troopPose(swingSeconds:number,moving:boolean,frame:number):Pose {
  return swingSeconds>0 ? swingSeconds>.11?'cut':'follow' : moving ? frame<4?'walk':'stride' : 'idle'
}

// One eight-frame clock per actor. Spread out the downstrokes even when
// a whole flight takes off together. Durations are for one complete cycle.
const cadence: Partial<Record<Kind | Creature, number>> = {
  dragon: 860, drake: 740, fireDrake: 574, scout: 472, sunwing: 645,
  stormRay: 810, swarm: 335, wolf: 360, ravager: 344, wolfRider: 392,
  cavalry: 440, horseBow: 450, graveKnight: 517, drakeKnight: 405,
  beast: 578, titan: 685, giant: 645, troll: 612, behemoth: 620,
  zombie: 775, colossus: 820, frostColossus: 640, tank: 552,
  ram: 556, interceptor: 315, outrider: 304, builder: 495,
}

export function gait(id: Kind | Creature | undefined, index: number, time: number, moving: boolean, reduced: boolean) {
  if (!id || reduced) return 0
  const air = id === 'drake' || id === 'saucer' || (id in TYPES && TYPES[id as Kind].air)
  const rest = !moving && !air
  const duration = (cadence[id] ?? 424) * (rest ? 3.6 : 1)
  const step = (time + index * 113) / duration
  return rest ? (Math.floor(step*4) & 3)*2 : Math.floor(step*8) & 7
}

export function castPose(z: Zone): Pose | undefined {
  if (z.kind === 'shell') {
    const elapsed = z.total - z.left
    return elapsed < .19 ? 'cut' : elapsed < .34 ? 'follow' : undefined
  }
  if (z.kind === 'dive' && z.left < .34) return z.left < .13 ? 'cut' : 'sprint'
  return z.left > .16 ? 'lift' : z.left > .065 ? 'cut' : 'follow'
}

// Keep the marker and game position authoritative. In the last third
// of the tell, fly the visible body to the actual (possibly braked) stop.
function swoop(at: Vec, zone: Zone): Vec {
  const to = diveLanding(zone)
  const t = clamp(1-zone.left/.37,0,1)
  const glide = t*t*(3-2*t)
  const lift = 13*clamp((zone.total-zone.left)*3,0,1)*(1-t) + Math.sin(t*Math.PI)*22
  return { x: at.x+(to.x-at.x)*glide, y: at.y+(to.y-at.y)*glide-lift/TILT }
}

// Copy only the diving actors. Both the renderer and its overlays consume
// these same coordinates, including health bars and the major's name.
export function divingFigures(f: Frame): Frame {
  const b = f.basin
  if (!b?.zones.some(z=>z.kind==='dive')) return f
  const armies: Frame['armies'] = [f.armies[0], f.armies[1]]
  let creatures = b.creatures
  for (const z of b.zones) {
    if (z.kind !== 'dive') continue
    if (z.owner === -1) {
      const i = creatures.findIndex(m=>-m.id-2===z.source)
      if (i<0 || b.journey?.dragon.mother===creatures[i].id) continue
      if (creatures===b.creatures) creatures = creatures.slice()
      const drake = creatures[i]
      creatures[i] = { ...drake, ...swoop(drake,z) }
    } else {
      const side = z.owner
      const u = armies[side][z.source]
      if (!u?.hp) continue
      if (armies[side]===f.armies[side]) armies[side] = armies[side].slice()
      armies[side][z.source] = { ...u, ...swoop(u,z) }
    }
  }
  return { ...f, armies, basin:{ ...b, creatures } }
}
