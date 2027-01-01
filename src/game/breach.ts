import type { Infantry } from './army'
import type { Basin } from './basin'
import type { BasinView, Mob, Structure } from './content'
import { isTraveller } from './contact'
import type { Traveller } from './frontier'
import { enemyKingdom, rivalBuilding } from './kingdomCombat'
import { CAMPS, dist2, foe, type Fighter, type Side, type Vec } from './model'
import { contact, edgeOf, flatDistance, inside, layout, portal, sideOf, type Circuit } from './rampart'

export type FocusTarget = Infantry | Fighter | Mob | Traveller | Structure
export type FocusCall = { target: FocusTarget; serial?: number; life: number; at: number }
const identity = (v: FocusTarget) => 'formation' in v || 'site' in v ? v.serial : 'life' in v ? v.life : v.id

// Only a deliberate, direct hit gives the escort a target. Keep the call on
// the actual captain, since both human companies can share side zero.
export function callTarget(b: Basin, h: Fighter, target: FocusTarget) {
  if (!b.game.growth || b.kingsford || h.back || h.slot >= 0 || h.side && b.game.soloGrowth) return
  const calls = b.fight.calls ??= new WeakMap()
  calls.set(h, { target, serial: identity(target), life: h.life, at: b.game.tick })
}

function hostile(b: Basin, h: Fighter, v: FocusTarget) {
  const rival = enemyKingdom(b, h)
  if ('site' in v) return !v.vacant && b.buildings.includes(v) && (v.owner !== h.side || rivalBuilding(b, v, rival))
  if ('formation' in v) return v.side !== h.side || rival !== undefined && v.captain === rival
  if ('life' in v) return v.side !== h.side || rival !== undefined && b.game.ownerOf(v) === rival
  if (isTraveller(v)) return v.posted && (h.side || rival !== undefined && b.realms?.owner(b.frontier!.towns[v.home]) === rival)
  return b.creatures.includes(v) && !v.undead?.ally && !v.militia?.friendly && !('ally' in v && v.ally)
}

export function captainFocus(b: Basin, h: Fighter) {
  const calls = b.fight.calls
  const call = calls?.get(h)
  if (!call) return
  const { target, at } = call
  if (h.hp && h.life === call.life && h.orderTick <= at && b.game.tick - at < 120 &&
      target.hp && identity(target) === call.serial && hostile(b, h, target) &&
      dist2(h, 'site' in target ? contact(target, h) : target) <= 400 ** 2) return target
  calls?.delete(h)
}

// Follow continues to rally on the captain, including when the captain
// has already crossed the perimeter and is out of range of a Charge.
export function openBreach(b: Basin, h: Fighter) {
  if (!h.hp || !b.game.growth || b.kingsford) return
  const rival = enemyKingdom(b, h)
  let gap: Structure | undefined, best = Infinity
  for (const p of b.buildings) {
    if (p.hp || p.vacant || p.span === undefined || p.progress < 1 ||
        p.owner === h.side && !rivalBuilding(b, p, rival)) continue
    const edge = edgeOf(p)
    if (!edge) continue
    const d = flatDistance(edge, h)
    if (d >= best || d > 245 ** 2 && !b.survey[h.side].live(p)) continue
    if (d > 400 ** 2 && !inside(layout(p.site, p.owner)!, h)) continue
    best = d
    gap = p
  }
  return gap
}

// Pick the same face on the worker and on the HUD. Even the midpoint of
// the longest eligible section lies inside the commander's own sight.
export function breachTarget(v: BasinView, s: Side, h: Vec) {
  let target: Structure | undefined, best = Infinity
  for (const p of v.buildings) {
    if (p.owner === s || p.vacant || p.span === undefined || p.progress < 1 || dist2(h, p) > 350 ** 2) continue
    const face = edgeOf(p)
    if (!face) continue
    const d = flatDistance(face, h)
    if (d > 245 ** 2 || sideOf(face, h) > 0 && (p.hp > 0 || d > 90 ** 2)) continue
    if (p.hp && inside(layout(p.site, p.owner)!, h)) continue
    // A clear opening wins. Otherwise prefer a reachable gate and avoid
    // switching every time the commander dodges along a damaged wall.
    const score = !p.hp ? d - 245 ** 2 : (Math.sqrt(d) + 58) * (p.kind === 'gate' ? .48 : 1) * (.35 + .65 * p.hp / p.max)
    if (score < best) {
      best = score
      target = p
    }
  }
  return target
}

export function breachGoal(v: BasinView, s: Side, p: Structure, beyond = false) {
  const edge = edgeOf(p)!
  if (p.hp && !beyond) return portal(edge, -1, 22)
  if (p.site >= 0) return v.sites[p.site]
  // North and south gates are beyond sight of the camp. Send the column
  // through the opening, then let ordinary sight identify the objective.
  return v.teams[s].sightedAt === undefined ? portal(edge, 1, 315) : CAMPS[p.owner]
}

type Assault = {site:number; entry?:{ring:Circuit; face?:Structure; point:Vec}}

// Read the battlefield once per objective, including when different squads
// and the commander are attacking it together. A fallen face becomes a
// waypoint on the next movement step, even for troops on another approach.
export function campaignAssaults(b:Basin,charge:boolean,near?:Structure,s:Side=0) {
  const team=b.teams[s],hero=b.game.heroes[s],seen=b.survey[s],enemy=foe(s)
  if(!charge&&!team.squads.some(q=>q?.mission==='attack'))return
  const orders: (Assault|undefined)[]=[]
  const shared=new Map<number,Assault>()
  function plan(site:number,from:Vec){
    const previous=shared.get(site)
    if(previous)return previous
    const assault:Assault={site}
    shared.set(site,assault)
    const ring=layout(site,enemy)
    if(!ring)return assault
    let gap:Structure|undefined,target:Structure|undefined
    let distance=Infinity,best=Infinity
    for(const p of b.buildings){
      if(p.owner!==enemy||p.site!==site||p.span===undefined||p.vacant||p.progress<1||
          (p!==near&&!seen.live(p)))continue
      const edge=ring.edges[p.span]
      const d=Math.sqrt(flatDistance(edge,from))
      // Prefer a visible opening anywhere on this perimeter. Without one,
      // honor a local Charge, then favor gates and already damaged sections.
      if(!p.hp){
        if(d<distance){gap=p;distance=d}
      }else{
        const score=p===near?-1:(d+58)*(edge.gate?.48:1)*(.35+.65*p.hp/p.max)
        if(score<best){target=p;best=score}
      }
    }
    const face=gap??target
    if(face)assault.entry={ring,face,point:portal(edgeOf(face)!,gap?1:-1,gap?48:26)}
    else if(!inside(ring,from)&&b.navigation.separated(from,ring.center,s)){
      // The objective is known but its perimeter is out of sight. A route
      // to the sealed center has no solution. Approach the nearest road
      // entrance until scouts can see which section to break or cross.
      const approach=ring.gates.reduce((a,c)=>dist2(a,from)<dist2(c,from)?a:c)
      assault.entry={ring,point:portal(approach,-1,54)}
    }
    return assault
  }
  const camp=b.game.camps[enemy]>0
  if(charge&&(near||camp&&team.sightedAt!==undefined))orders[0]=plan(near?.site??-1,hero)
  for(const [i,q] of team.squads.entries()){
    // Orders to demolish a specific wall, chase a unit or defend a flag
    // retain their own target and completion rules.
    if(q?.mission!=='attack'||q.post>=0||q.scout)continue
    if(q.site>=0||camp&&dist2(q,CAMPS[enemy])<1)orders[i+1]=plan(q.site,q.center)
  }
  return orders
}
