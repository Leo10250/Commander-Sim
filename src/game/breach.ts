import type { Infantry } from './army'
import type { Basin } from './basin'
import { TYPES, type BasinView, type Mob, type Structure } from './content'
import { isTraveller } from './contact'
import type { Traveller } from './frontier'
import { enemyKingdom, rivalBuilding } from './kingdomCombat'
import { hostileGuard } from './cityWatch'
import { armedPost, SITE_RADIUS, standing } from './map'
import { CAMPS, dist2, foe, SIEGE_RADIUS, type Fighter, type Side, type Vec } from './model'
import { CLAIM_RADIUS } from './wilderness'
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
  if ('formation' in v) return !v.away && (v.side !== h.side || rival !== undefined && v.captain === rival)
  if ('life' in v) return v.side !== h.side || rival !== undefined && b.game.ownerOf(v) === rival
  if (isTraveller(v)) return v.posted && (h.side || rival !== undefined && b.realms?.owner(b.frontier!.towns[v.home]) === rival)
  if (v.undead?.ally) return h.side === 1 || rival !== undefined && (v.undead.captain ?? 0) === rival
  if (v.cityGuard!==undefined) return hostileGuard(b,v,h.side,b.game.ownerOf(h))
  return b.creatures.includes(v) && !v.militia?.friendly && !('ally' in v && v.ally)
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
  const b = 'game' in v ? v as Basin : undefined
  const rival = b && enemyKingdom(b,h)
  const war = !s && v.journey?.realms?.mode === 'war' ? v.journey.realms : undefined
  for (const p of v.buildings) {
    if (p.vacant || p.span === undefined || p.progress < 1 || dist2(h, p) > 350 ** 2) continue
    if (p.owner === s && !(b ? rivalBuilding(b,p,rival) : war?.otherPosts.includes(v.buildings.indexOf(p)))) continue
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

type Assault = {site:number; defenses:FocusTarget[]; entry?:{ring:Circuit; face?:Structure; point:Vec}}

// A disabled camp fort can still shield the core until it actually falls.
function defense(p:Structure){
  return armedPost(p)||p.site<0&&standing(p)&&['yard','bastion','fort','castle'].includes(p.kind)
}

// A posted warden can contest a transfer from the edge of the square,
// outside a melee soldier's ordinary scan. Never chase through fog.
function flagTroops(b:Basin,flag:Vec,rival?:Side) {
  const defenses:FocusTarget[]=[],seen=b.survey[0]
  const add=(v:FocusTarget)=>{if(v.hp&&dist2(v,flag)<=225**2&&seen.live(v))defenses.push(v)}
  add(b.game.heroes[1])
  b.game.army.nearby(flag,225,u=>add(u),1)
  if(rival!==undefined){
    add(b.game.captain(rival))
    b.game.army.nearby(flag,225,u=>{if(u.captain===rival)add(u)},0)
    for(const m of b.journey!.unliving.enemiesOf(b.game.seatId))add(m)
    for(const v of b.frontier?.view.folk??[])if(v.posted&&b.realms?.owner(b.frontier!.towns[v.home])===rival)add(v)
  }
  return defenses
}

// Once the captain is standing at an enemy flag, the escort can reach
// defenders on the far side of the square. Leaving the flag cancels this
// permission. An explicit attack can also name a distant flag exactly.
export function flagDefenses(b:Basin,at:Vec,exact=false):Assault|undefined {
  if(!b.journey?.opening||b.kingsford)return
  const rival=enemyKingdom(b,b.game.heroes[0])
  const site=b.sites.findIndex(t=>dist2(t,at)<=(exact?1:SITE_RADIUS**2))
  const camp=site<0&&dist2(at,CAMPS[1])<=(exact?1:SIEGE_RADIUS**2)
  const wild=site<0&&!camp?b.frontier?.towns.find(t=>t.wild>=0&&dist2(t,at)<=(exact?1:CLAIM_RADIUS**2)):undefined
  const flag=camp?CAMPS[1]:wild??b.sites[site]
  if(!flag)return
  const owner=camp?1:wild?b.wilderness[wild.wild].owner:b.sites[site].owner
  if(owner<0||owner===0&&(rival===undefined||(wild?b.realms?.owner(wild):b.realms?.siteOwner(site))!==rival))return
  const defenses=flagTroops(b,flag,rival),seen=b.survey[0]
  if(!wild)for(const p of b.buildings){
    if(p.owner!==owner||p.site!==site||p.vacant||!p.hp||p.progress<1||!seen.live(p))continue
    if(defense(p))defenses.push(p)
  }
  return {site,defenses}
}

export function nearestDefense(b:Basin,targets:FocusTarget[],u:Vec,s:Side,unobstructed=false,melee=false){
  let nearest=420**2,mark:FocusTarget|undefined
  for(const v of targets){
    if(!v.hp||melee&&'formation' in v&&TYPES[v.kind].air&&v.retiring<=0)continue
    const d=dist2(u,v)
    if(d>=nearest||!unobstructed&&b.fight.blocked(u,v,s,'site' in v?v:undefined))continue
    nearest=d
    mark=v
  }
  return mark
}

// Read the battlefield once per objective, including when different squads
// and the commander are attacking it together. A fallen face becomes a
// waypoint on the next movement step, even for troops on another approach.
export function campaignAssaults(b:Basin,charge:boolean,near?:Structure,s:Side=0) {
  const team=b.teams[s],hero=b.game.heroes[s],seen=b.survey[s],enemy=foe(s)
  if(!charge&&!team.squads.some(q=>q?.mission==='attack'||q?.mission==='capture'||q?.mission==='siege'))return
  const rival=enemyKingdom(b,hero)
  const orders: (Assault|undefined)[]=[]
  const shared=new Map<number,Assault>()
  function plan(site:number,from:Vec,owner:Side=enemy){
    const key=site*2+owner
    const previous=shared.get(key)
    if(previous)return previous
    const assault:Assault={site,defenses:[]}
    shared.set(key,assault)
    if(!s)assault.defenses=flagTroops(b,site<0?CAMPS[owner]:b.sites[site],rival)
    else if(site>=0&&owner===0){
      const town=b.frontier?.towns.find(t=>t.site===site)
      if(town)for(const v of b.frontier?.view.folk??[])
        if(v.posted&&v.home===town.id&&v.hp&&dist2(v,town)<=225**2&&seen.live(v))assault.defenses.push(v)
    }
    const ring=layout(site,owner)
    let gap:Structure|undefined,target:Structure|undefined
    let distance=Infinity,best=Infinity
    for(const p of b.buildings){
      if(p.owner!==owner||p.site!==site||p.vacant||p.progress<1||
          (p.owner!==enemy&&!rivalBuilding(b,p,rival))||
          (p!==near&&!seen.live(p)))continue
      if(p.span===undefined){
        if(defense(p))assault.defenses.push(p)
        continue
      }
      if(!ring)continue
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
    if(!ring)return assault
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
  if(charge&&(near||camp&&team.sightedAt!==undefined))orders[0]=plan(near?.site??-1,hero,near?.owner)
  for(const [i,q] of team.squads.entries()){
    if(!q||q.scout||!(q.mission==='attack'||q.mission==='capture'||q.mission==='siege'))continue
    if(q.post>=0){
      // An exact wall order always wins. For a building behind a closed
      // wall, open a route first and then resume the original order.
      const p=b.buildings[q.post]
      if(!p?.hp||p.span!==undefined||(p.owner!==enemy&&!rivalBuilding(b,p,rival)))continue
      const ring=layout(p.site,p.owner)
      if(ring&&inside(ring,p))orders[i+1]=plan(p.site,q.center,p.owner)
    }else if(q.site>=0){
      const owner=b.sites[q.site]?.owner
      if(owner===enemy||owner===0&&rival!==undefined&&b.realms?.siteOwner(q.site)===rival)
        orders[i+1]=plan(q.site,q.center,owner)
    }else if(dist2(q,CAMPS[enemy])<1){
      if(camp)orders[i+1]=plan(-1,q.center)
    }else if(!s)orders[i+1]=flagDefenses(b,q,true)
  }
  return orders
}
