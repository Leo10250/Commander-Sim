import type { TeamView } from '../game/content'
import { specs } from '../game/estateRules'
import { CAMPS, dist2, type Frame, type Vec } from '../game/model'
import { visibility } from '../game/vision'
import type { RoadRecord } from '../game/roadRecord'
import type { FieldAction } from './fieldActions'

// Projection copies the moving bodies but shares the frame's team. Attach
// the HUD's choice to that snapshot only, without editing the worker state.
const targets = new WeakMap<TeamView, Vec>()

function announcement(f: Frame, event: RoadRecord): Vec | undefined {
  const b = f.basin!, j = b.journey!, opening = j.opening
  if (event.kind === 'siege') return CAMPS[1]
  if (event.kind === 'passSighted') return j.pass?.gate
  if (event.kind === 'citadel') return j.walking?.hp ? j.walking : undefined
  if (!('town' in event) || event.town === undefined) return
  const town = b.frontier?.towns[event.town]
  if (event.kind === 'front' && event.town === -1) return CAMPS[0]
  if (event.kind === 'build' || event.kind === 'works')
    return opening?.works.find(w => w.town === event.town && w.kind === event.project) ?? town
  if (event.kind === 'upgrade' || event.kind === 'farm') {
    const kind = event.kind === 'farm' ? 'farm' : specs[event.target].kind
    return (kind === 'farm' ? opening?.estate?.farms : opening?.works)?.find(w => w.town === event.town && w.kind === kind) ?? town
  }
  if (event.kind === 'steward' || (event.kind === 'settlement' && event.gift))
    return j.stewards?.find(s => s.town === event.town && s.gift === event.gift) ?? town
  if (event.kind === 'settlement') return town?.life?.projects.find(w => w.kind === event.work) ?? town
  return town
}

function interaction(f: Frame, a: FieldAction): Vec | undefined {
  if (a.spot) return a.spot
  const b = f.basin!, j = b.journey!, world = b.frontier!
  if (a.id === 'pledge' || a.id === 'council') return world.towns[j.town]
  if (a.id === 'service' && a.slot !== undefined) return b.buildings[a.slot]
  if (a.id === 'pass' && j.pass) {
    const { gate, forge } = j.pass, h = f.heroes[0]
    return forge && dist2(forge, h) < dist2(gate, h) ? forge : gate
  }
  if (a.id === 'forge') return j.pass?.road?.stall
  if (a.id === 'meet') return world.rescue
  if (a.id === 'ride') return j.dragon.ally
  if (a.id === 'citadel:board') return j.walking
  if (a.id === 'build' && a.town === undefined && j.opening) return world.towns[j.opening.town]
  if (a.id === 'captain' && a.town !== undefined) return j.stewards?.find(s => s.town === a.town) ?? world.towns[a.town]
  if (a.town !== undefined) return world.towns[a.town]
}

// Use only the F prompt and the notice actually being displayed. No new
// proximity search, map reveal, or second interaction queue on the draw path.
export function rememberTarget(f: Frame, action?: FieldAction, event?: RoadRecord) {
  const team = f.basin!.teams[0]
  const p = (action && interaction(f, action)) ?? (event && announcement(f, event))
  if (p && visibility(f, 0, p) === 2) targets.set(team, p)
  else targets.delete(team)
}

export const roadTarget = (f: Frame) => targets.get(f.basin!.teams[0])
