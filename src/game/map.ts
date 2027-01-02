import type { Nearby } from './nearby'
import { GATE_BUILD, MAX_HALF_SPAN, WALL_BODY, attachment, edgeOf, entrance, pushFrom, solid } from './rampart'
import { CAMPS, FIELD, MID, SIDES, clamp, dist2, foe, homeBank, homeSign, sign, type Fighter, type Side, type Vec } from './model'
import {
  ECONOMY,
  WORKSHOPS,
  FINALS,
  LANDMARKS,
  TECHNIQUES,
  TYPES,
  type Kind,
  type BasinView,
  type Building,
  type Site,
  type Structure,
  type Plot,
  type WorksOrder,
  type EventName,
  type Project,
  isProject,
} from './content'

import { atlas, BANK, riverRoutes, crossingWidth, FROST, PIERS, configureWorld, worldKey } from './atlas'
import { obstaclesNear } from './landscape'
import { containStreet } from './starStreet'
import { onFootbridge } from './crossing'
import { targetSight } from './vision'
export { BANK, CROSSINGS, crossingWidth, FROST, PIERS } from './atlas'
export const SITE_RADIUS = 116
export const USE = 69
export const SITE_X = 905
export const AT_HOME = -1
// A pledge can put a settlement under the player's flag before coronation.
// Only a ruler can commission works there or at the future capital.
export const canBuild = (v: BasinView, s: Side) => s !== 0 || v.journey?.founded !== false

// The old starting square has no building until coronation. Independent
// rulers keep their capitals in towns and never occupy the shared square.
// The live simulation stores realms on the basin, snapshots on the journey.
type CampState = { journey?: { founded?: boolean; realms?: unknown; peaceAt?: number }; realms?: unknown }
export const hasCamp = (v: CampState | undefined, s: Side) =>
  s === 1 ? v?.journey?.peaceAt === undefined : v?.journey?.founded !== false && !v?.realms && !v?.journey?.realms

// Independent rulers recruit against their own town roster. The AI and
// a shared human kingdom still draw from the camp and its reserve pool.
export function townRecruitment(v: BasinView, s: Side) {
  return s === 0 && !!(v.journey?.realms || ('realms' in v && v.realms))
}

// Live orders and the two projected construction menus must agree even
// though both human rulers use the blue side of the battlefield.
export function foreignPlot(v: BasinView, s: Side, site: number, slot?: number) {
  return site === AT_HOME && !hasCamp(v,s) || foreignHolding(v,s,site,slot)
}

// A legacy camp can still contribute an existing training building to its
// owner's forecast. Its footprint is unavailable for new military orders.
export function foreignHolding(v: BasinView, s: Side, site: number, slot?: number) {
  if (s) return false
  const realms = (v as import('./basin').Basin).realms
  if (realms) {
    const t = site >= 0 && v.frontier?.towns.find(t => t.site === site)
    if (t && !realms.held(t)) return true
    const owner = !t && site >= 0 ? realms.siteOwner(site) : undefined
    if (owner !== undefined && owner !== (v as import('./basin').Basin).game.seatId) return true
    const p = slot !== undefined && v.buildings[slot]
    return !!p && realms.buildingOwner(p) !== (v as import('./basin').Basin).game.seatId
  }
  const other = v.journey?.realms
  return !!other && ((site >= 0 && (other.otherSites?.includes(site) ||
    other.otherTowns.some(i => v.frontier?.towns[i]?.site === site))) ||
    (slot !== undefined && other.otherPosts.includes(slot)))
}
// Give the pledge and the council first refusal on F. A traveler may
// recover a physical drop without ever getting access to building plots.
export function roadFind(v:BasinView, h:Fighter) {
  if (!h.hp || h.back || v.journey?.ready) return
  const founded=canBuild(v,h.side)
  if (founded && !v.journey?.company) return
  return v.loot.filter(l=>l.owner===-1 && l.expires>0 && dist2(h,l)<USE**2 &&
    (!founded || l.kind==='relic' || l.kind==='emitter' || l.kind==='device'))
    .sort((a,b)=>dist2(h,a)-dist2(h,b))[0]
}
export const opposite = (x: number, s: Side) => (s ? FIELD.width - x : x)
// The warning and the actual encounter must always point to the same
// place. Broadcast coordinates are independent of either camp.
export function eventPoints(name: EventName, route: number): Vec[] {
  if (name === 'freeze') return [{ x: MID.x, y: FROST }]
  if (name === 'boss') return [{ ...MID }]
  if (name === 'giants') return SIDES.map(s => ({ x: MID.x - sign(s) * 110, y: MID.y - sign(s) * 50 }))
  if (name === 'invasion') return SIDES.map(s=>({x:opposite(78,s),y:route ? FIELD.height - 242 : 242}))
  if (name === 'storm' || name === 'eruption')
    return SIDES.map(s=>({x:MID.x - sign(s)*560, y:MID.y+(route ? 600 : -600)}))
  return SIDES.map((s) =>
    name === 'merchant'
      ? { x: MID.x - sign(s)*1200, y: MID.y + (route ? 460 : -460) }
      : { x: MID.x - sign(s)*960, y: route ? FIELD.height - 196 : 196 },
  )
}
export const stronghold = (s: Side, k: 'yard' | 'bastion') =>
  ({ x: CAMPS[s].x + homeSign(s)*248, y: CAMPS[s].y + (k === 'yard' ? 230 : -170) })
export const keyVillage = (s: Site) => s.name === 'ashwick' || s.name === 'bramble'
export const town = (s: Site) => keyVillage(s) || s.name === 'outpost' || s.name === 'keep'
export const fortification = (k: Building) =>
  k === 'bastion' || k === 'fort' || k === 'castle' || k === 'gate' || k === 'wall'
export const producer = (k: Building) => !fortification(k) && k !== 'tower'
export const buildingRadius = (k: Building) =>
  k === 'castle' ? 56 : k === 'fort' ? 45 : k === 'wall' || k === 'gate' ? 30 : 33
export const online = (b: Structure) => b.hp > 0 && b.progress >= 1 && b.down <= 0
export const standing = (b: Structure) => b.hp > 0 && b.progress >= 1
export const techLevel = (k: Building) =>
  LANDMARKS.some((l) => k === l) ? 1 : FINALS.some((l) => k === l) ? 2 : TECHNIQUES.some((l) => k === l) ? 3 : 0
export const captureNeeded = (ground: number) => Math.max(1, Math.min(6, Math.ceil(ground * .075)))
export const departurePier = (p: Vec, s: Side): Side => p.x === MID.x ? homeBank(s) : p.x < MID.x ? 0 : 1
export function landingTarget(b: BasinView, s: Side, pier: Side) {
  const landing = PIERS[foe(pier)]
  const visible = targetSight(b, s)
  return b.buildings.reduce(
    (best, p, i) =>
      p.owner === foe(s) &&
      !p.vacant &&
      online(p) &&
      producer(p.kind) &&
      p.x < MID.x === (pier === 1) &&
      (!visible || visible(p)) &&
      (best < 0 || dist2(p, landing) < dist2(b.buildings[best], landing))
        ? i
        : best,
    -1,
  )
}

export const armedPost=(p:Structure)=>online(p)&&['bastion','tower','fort','castle'].includes(p.kind)
export const shotRange = (kind: Building) => kind === 'castle' ? 300 : kind === 'bastion' ? 193 : 245
export const wallOffsets = [-63, 63] as const
export const buildTime = (k: Building) => (k === 'gate' ? GATE_BUILD : k === 'castle' ? 14 : techLevel(k) ? 9 : k === 'wall' ? 3 : 6)
export const isWater = (v: Vec, freeze: boolean) => {
  if (Math.abs(v.x - MID.x) >= BANK) return false
  if (freeze && Math.abs(v.y - FROST) < 65) return false
  return !riverRoutes().some((y) => Math.abs(y - v.y) < crossingWidth(y))
}

// Formation offsets are *not* new travel orders. Fold the dry land slots
// back onto the anchor's bank. On an actual bridge fit the ranks to the deck.
export function station(anchor:Vec,goal:Vec,freeze:boolean):Vec {
  const ax=anchor.x-MID.x, gx=goal.x-MID.x
  const face=ax<0?-1:1, inner=BANK+7
  if(Math.abs(ax)>=BANK&&gx*face>=inner)return goal
  const crossing=freeze&&Math.abs(anchor.y-FROST)<65?FROST:
    riverRoutes().find(y=>Math.abs(anchor.y-y)<crossingWidth(y))
  if(crossing!==undefined){
    if(Math.abs(gx)>=BANK)return goal
    const edge=(crossing===FROST?65:crossingWidth(crossing))-12
    return {x:goal.x,y:clamp(goal.y,crossing-edge,crossing+edge)}
  }
  return {x:MID.x+face*(inner+Math.abs(gx*face-inner)*.8),y:goal.y}
}

// Crossing selection considers both legs of the trip. A soldier on the bank
// keeps heading for the bridge until it actually reaches the far bank.
export function waypoint(pos: Vec, target: Vec, freeze: boolean, breaches?: readonly { y: number }[]): Vec {
  const x1 = pos.x - MID.x,
    x2 = target.x - MID.x
  if (x1 * x2 > 0 && Math.abs(x1) >= BANK && Math.abs(x2) >= BANK) return target
  // A destination on a crossing must be approached from that crossing.
  // Between islands first exit onto dry land, even on the river's centerline.
  const crossing=(y:number)=>freeze&&Math.abs(y-FROST)<65?FROST:
    riverRoutes().find(a=>Math.abs(a-y)<crossingWidth(a))
  const broken=(y:number)=>breaches?.some(g=>g.y===y)
  const current=Math.abs(x1)<BANK?crossing(pos.y):undefined
  const destination=Math.abs(x2)<BANK?crossing(target.y):undefined
  // A guard order on the remains of a bridge is still reachable from
  // that side. Orders in the gap itself stop at the lip.
  if(destination!==undefined && broken(destination) && x1*x2>=0)
    return Math.abs(x2)>=30?target:{x:MID.x+(Math.sign(x1)||-1)*30,y:target.y}
  // Someone standing on the remainder of the deck must first retreat to
  // their bank. Otherwise the usual commitment to this span traps them.
  if(current!==undefined && broken(current))return {x:MID.x+(Math.sign(x1)||-1)*(BANK+36),y:current}
  if(current!==undefined&&destination!==undefined){
    if(current===destination)return target
    return {x:MID.x+(Math.sign(x1)||Math.sign(x2)||-1)*(BANK+36), y:current}
  }
  let bridge = 0,
    best = Infinity
  const routes=riverRoutes()
  for (let i = 0; i < routes.length + Number(freeze); i++) {
    const y = routes[i] ?? FROST
    if(broken(y))continue
    const cost = Math.hypot(x1, y - pos.y) + Math.hypot(x2, y - target.y)
    if (cost < best) {
      best = cost
      bridge = y
    }
  }
  bridge=current??(destination!==undefined&&!broken(destination)?destination:bridge)
  const dir = x1 > 0 ? -1 : 1
  const edge = bridge === FROST ? 50 : crossingWidth(bridge) - 16
  if (Math.abs(pos.y - bridge) < edge || Math.abs(x1) < BANK) {
    if (destination===bridge || Math.abs(target.y - bridge) < edge) return target
    return { x: MID.x + Math.sign(x2) * (BANK + 32), y: bridge + clamp(pos.y - bridge, -edge, edge) }
  }
  return { x: MID.x - dir * (BANK + 19), y: bridge + clamp(pos.y - bridge, -edge + 14, edge - 14) }
}

// Only autonomous movement consults these detours. Compute a short route
// around adjoining friendly collision circles when the direct path is blocked.
// Follow it until a corner is reached instead of changing sides at each tick.
export const detours = new WeakMap<Vec, { to: Vec; corner: Vec; remaining: number; obstacle: Structure }>()
function cuts(a: Vec, b: Vec, wall: Structure) {
  const x=b.x-a.x, y=b.y-a.y, u=wall.x-a.x, v=wall.y-a.y
  const d=u*x+v*y
  if (d<=0) return false // Even if squeezed against a wall, allow movement away.
  const t=Math.min(1,d/(x*x+y*y))
  return (u-t*x)**2+(v-t*y)**2 < (buildingRadius(wall.kind)+7)**2
}

function detour(start:Vec,end:Vec,walls:Structure[],freeze:boolean) {
  const points:Vec[]=[start,end]
  for (const wall of walls) {
    const r=buildingRadius(wall.kind)+17
    for(let i=0;i<8;i++) {
      const a=i*Math.PI/4
      const p={x:wall.x+Math.cos(a)*r,y:wall.y+Math.sin(a)*r}
      if(dist2(p,start)>7**2 && !isWater(p,freeze) && !walls.some(w=>dist2(p,w)<(buildingRadius(w.kind)+8)**2)) points.push(p)
    }
  }
  // Dijkstra over a local visibility graph. Passing through the middle of a
  // friendly gate is legal. Its actual two wings remain solid.
  const n=points.length
  const cost=new Array<number>(n).fill(Infinity)
  const first=new Uint16Array(n)
  const done=new Uint8Array(n)
  cost[0]=0
  for(let i=0;i<n;i++) {
    let k=-1, best=Infinity
    for (let j=0;j<n;j++) if(!done[j] && cost[j]<best) {k=j;best=cost[j]}
    if(k<0) break
    if(k===1) return points[first[k]]
    done[k]=1
    for(let j=1;j<n;j++) {
      if(done[j]) continue
      const p=points[k],q=points[j]
      const c=cost[k]+Math.sqrt(dist2(p,q))
      if(c>=cost[j] || walls.some(w=>cuts(p,q,w))) continue
      cost[j]=c
      first[j]=k===0?j:first[k]
    }
  }
  // A formation target can be inside a wall. Let containment clip it.
  return end
}

type Battlefield = BasinView & { plots?: Nearby<Structure> }
export function aroundAllies(pos: Vec, end: Vec, view: Battlefield, s: Side, work?: Vec) {
  if (dist2(pos,end)<36) return end
  const path=detours.get(pos)
  if(path) {
    if (solid(path.obstacle) && path.obstacle.owner===s && path.remaining-- > 0 &&
        dist2(path.to,end)<38**2 && dist2(path.corner,pos)>6**2) return path.corner
    detours.delete(pos)
  }
  for(const p of view.plots?.at(pos,165,view.buildings) ?? view.buildings) {
    if(p.span!==undefined || !solid(p) || p.owner!==s || p===work || !fortification(p.kind) || p.kind==='gate' ||
       dist2(pos,p)>165**2 || !cuts(pos,end,p)) continue
    if (dist2(p,end)<(buildingRadius(p.kind)+8)**2) return end
    const walls=view.buildings.filter(w=>w.span===undefined && solid(w) && w.owner===s && w!==work && fortification(w.kind) &&
      w.kind!=='gate' && dist2(p,w)<165**2)
    const corner=detour(pos,end,walls,view.freeze)
    if(corner!==end) detours.set(pos,{obstacle:p,to:{x:end.x,y:end.y},corner,remaining:80})
    return corner
  }
  return end
}

const obstacleExtent = Math.max(MAX_HALF_SPAN + WALL_BODY, buildingRadius('castle') + 6)
// Ground cover cannot shelter a target from a diving drake, or hide a
// flying target from the archers below it.
export function airborne(p:Vec) {
  return 'kind' in p && (p.kind==='drake' || p.kind==='saucer' || TYPES[p.kind as Kind]?.air)
}
// Project onto the trunk or cliff foot, never onto its painted canopy.
// Several stones may overlap where a ridge bends. Iterate only on contact.
function skirtTerrain(pos: Vec) {
  for(let pass=0;pass<5;pass++){
    let moved=false
    for(const p of obstaclesNear(pos,6)){
      const x=pos.x-p.x,y=pos.y-p.y,r=p.r+5
      if(x*x+y*y>=r*r)continue
      const d=Math.hypot(x,y)
      pos.x=p.x+(d?x/d:1)*(r+.05)
      pos.y=p.y+(d?y/d:0)*(r+.05)
      moved=true
    }
    if(!moved)break
  }
}
export function contain(pos: Vec, world: Battlefield, side: number) {
  const street = world.starAge?.street && !airborne(pos) && containStreet(world.starAge, pos, side !== 0)
  if(!street && world.journey && !airborne(pos))skirtTerrain(pos)
  if (!street && isWater(pos, world.freeze) && !onFootbridge(pos,world.journey?.road)) pos.x = MID.x + (pos.x < MID.x ? -BANK : BANK)
  // A short-lived break stops ground traffic at the lip of a timber bridge.
  if (Math.abs(pos.x - MID.x) < 30 && world.journey?.walking?.breaches.some(g=>Math.abs(g.y-pos.y)<64))
    pos.x=MID.x+(pos.x<MID.x?-30:30)
  const x0 = pos.x, y0 = pos.y
  let candidates = world.plots?.at(pos,obstacleExtent,world.buildings) ?? world.buildings
  for (let i = 0; i < candidates.length; i++) {
    const b = candidates[i]
    if (Math.abs(pos.x - b.x) > obstacleExtent || Math.abs(pos.y - b.y) > obstacleExtent) continue
    if (!solid(b) || !fortification(b.kind) || (side === b.owner && b.kind === 'gate')) continue
    const edge=edgeOf(b)
    if (edge) pushFrom(edge,pos)
    else {
      const radius = buildingRadius(b.kind) + 6
      const x = pos.x - b.x,
        y = pos.y - b.y
      if (Math.abs(x) > radius || Math.abs(y) > radius) continue
      const d = Math.hypot(x, y)
      if (d < radius) {
        pos.x = b.x + (d ? x / d : 1) * radius
        pos.y = b.y + (d ? y / d : 0) * radius
      }
    }
    // A push can move us into a neighboring tile. Check the whole suffix
    // from this point to preserve the ordered corner response.
    if (candidates !== world.buildings && (x0 !== pos.x || y0 !== pos.y)) {
      candidates = world.buildings
      i = candidates.indexOf(b)
    }
  }
}

export function makeSites(seed: number, intro = false, crossing = false, borderlands = false): Site[] {
  configureWorld(seed, atlas.key === worldKey(seed, borderlands) && atlas.expandedTowns, borderlands)
  const sites = atlas.sites.map(p => ({ ...p }))
  if (intro && !sites.some(site => site.name === 'wagon')) {
    for (const s of SIDES) {
      const i = sites[8+s].name === 'shrine' || sites[8+s].name === 'ruins' ? 6 + s : 8 + s
      sites[i].name = 'wagon'
    }
  }
  if (crossing) {
    for (const p of sites) if (p.name === 'wagon') {
      p.x = MID.x + (p.x > MID.x ? 180 : -180)
      p.y = MID.y + (p.y > MID.y ? 112 : -112)
    }
  }
  return sites
}

export function snap(
  pos: Vec,
  aim: number | null,
  sites: Site[],
  requested: Vec | true,
): { x: number; y: number; site: number } {
  let best = requested === true ? Infinity : 103 ** 2
  let site = -1
  for (const [i, p] of sites.entries()) {
    const a = Math.atan2(p.y - pos.y, p.x - pos.x)
    const dot = Math.cos(a - (aim ?? 0))
    if (requested === true && (dot < 0.48 || dist2(pos, p) < 58 ** 2)) continue
    const d = requested === true ? dist2(p, pos) * (1 + (1 - dot) * 5) : dist2(p, requested)
    if (d < best) {
      best = d
      site = i
    }
  }
  const p =
    sites[site] ??
    (requested === true ? { x: pos.x + Math.cos(aim ?? 0) * 340, y: pos.y + Math.sin(aim ?? 0) * 340 } : requested)
  return { site, x: clamp(p.x, 50, FIELD.width - 50), y: clamp(p.y, 50, FIELD.height - 50) }
}

export function landmarkPoint(anchor: Vec, s: Side, home: boolean, index: number) {
  const col = (index % 3) - 1,
    row = Math.floor(index / 3)
  return { x: anchor.x + (home ? homeSign(s) : sign(s)) * col * (home ? 97 : 92), y: anchor.y - (home ? 328 : 146) - row * 98 }
}

export function economicPoint(anchor: Vec, index: number, home: boolean, s: Side) {
  // Keep physical footprints on the same bank when a settlement changes hands.
  const direction = anchor.x <= MID.x ? 1 : -1
  const row = Math.floor(index / 3),
    col = index % 3
  if (ECONOMY[index] === 'gate') return entrance(anchor,home,s)
  if (!home && anchor.x===MID.x && index===2) return {x:anchor.x+94,y:anchor.y+36}
  return home
    ? { x: anchor.x + homeSign(s) * (col * 100 - 60), y: anchor.y + 320 + row * 106 }
    : { x: anchor.x + direction * (col - 1) * 94, y: anchor.y + 112 + row * 94 }
}

// Progress is owned by the commander, independent of any settlement.
export function activeTechnique(view: BasinView, s: Side) {
  const team = view.teams[s]
  return team.phase === 3 ? team.secondary : null
}

export function workingTech(view: BasinView, s: Side) {
  return view.teams[s].phase
}

/** A ruin still occupies its ordinary plot until it is repaired or removed.
 * Attached walls never consume an extra slot. */
export const plotLimit=(site:number,era:number)=> site<0?3:era>=2?2:1
export function structuresAt(view:BasinView,s:Side,site:number) {
  return view.buildings.filter(b=>!attachment(b) && !b.vacant && b.owner===s && b.site===site && WORKSHOPS.some(k=>k===b.kind))
}
export function editable(view:BasinView,s:Side,i:number) {
  const b=view.buildings[i]
  return canBuild(view,s) && !!b && !foreignPlot(view,s,b.site,i) && !attachment(b) && b.owner===s && !b.vacant && b.down<=0 &&
    WORKSHOPS.some(k=>k===b.kind) && (b.site<0 || (view.sites[b.site].owner===s && !view.sites[b.site].contested))
}
export function nearEdit(view:BasinView,s:Side,p:Vec) {
  let nearest=-1,range=(USE+9)**2
  view.buildings.forEach((b,i)=>{
    const d=dist2(p,b)
    if(d<range && editable(view,s,i)) { nearest=i;range=d }
  })
  return nearest
}
export function mayEdit(view:BasinView,s:Side,h:Vec,i:number) {
  if (!editable(view,s,i)) return false
  const b=view.buildings[i]
  // Keep review open across the whole settlement, including the outer
  // gate and the opposite pad. F still checks the chosen plot at arm's reach.
  return dist2(b.site===-1 ? CAMPS[s] : view.sites[b.site],h) < (b.site===-1 ? 656 : 360)**2
}

// Centralized site and project identity. Coordinates never cross the command boundary.
export const SAFE_SECONDS = 12
export const PRODUCER_SECONDS = 20
export function padId(site:number,kind:Building){
  const index=ECONOMY.findIndex(k=>k===kind)
  return index<0?-1:(site+1)*ECONOMY.length+index
}
export function queueAt(v:BasinView,s:Side,slot:number){
  return v.teams[s].maintenance.queue[slot]
}
export function serviceDelay(p:Structure, automatic=false){
  return Math.max(p.clear ?? 0,p.down,automatic ? p.outage??0 : 0)
}
export function serviceAction(k:unknown): k is 'restart'|'mend'|'fort'|'castle' {
  return k==='restart'||k==='mend'||k==='fort'||k==='castle'
}
export function projectOrder(v:BasinView,site:number,action:Project) {
  return {action,target:site,raised:v.sites[site]?.raisedAt??0}
}
export function expectPlot(v:BasinView,p:Plot) {
  const service=serviceAction(p.action)
  const slot=service?p.target:p.replaces
  const building=slot===undefined?undefined:v.buildings[slot]
  const place=building?.site??(isProject(p.action)||ECONOMY.some(k=>k===p.action)||p.action==='sail'||p.action==='rally'?p.target:-1)
  const owner = v.sites[place]?.owner
  const pier = p.action === 'sail' && (owner === 0 || owner === 1) ? departurePier(p, owner) : undefined
  const landing = pier !== undefined && (owner === 0 || owner === 1) ? landingTarget(v, owner, pier) : undefined
  const target = landing === undefined ? building : v.buildings[landing]
  return {
    action: p.action, target: p.target, replaces: p.replaces, raised: v.sites[place]?.raisedAt ?? 0,
    serial: target?.serial ?? 0, ...(pier === undefined ? {} : { pier, landing }),
  }
}
export function nextTier(p:Structure) {
  return p.kind==='bastion'?'fort':p.kind==='fort'?'castle':undefined
}
export function canRestore(p:Structure){
  return !p.districtRepair && !p.vacant && p.progress===1 && p.hp<p.max
}
export function serviceBlock(v:BasinView,s:Side,b:Structure,action:'restart'|'mend'|'fort'|'castle',automatic=false):Plot['blocked'] {
  const site=v.sites[b.site]
  if(b.owner!==s||b.vacant||b.upgrade||(b.site>=0&&site?.owner!==s))return 'occupied'
  if(action==='restart'?(b.hp>0||b.progress>=1||automatic):
    action==='mend'?!canRestore(b):
    (nextTier(b)!==action || b.progress<1 || v.teams[s].era<(action==='fort'?1:2)))return 'occupied'
  if((action==='fort'||action==='castle')&&b.hp<b.max)return 'repairFirst'
  if(site?.contested||serviceDelay(b,automatic)>0)return 'unsafe'
}

export function choices(view: BasinView, s: Side, editing=true, replace=editing?view.teams[s].editing:-1): Plot[] {
  // Road finds and pledges have their own interaction before coronation.
  if (!canBuild(view, s)) return []
  const team = view.teams[s],
    result: Plot[] = []
  const here = (action: Plot['action'], p: Vec, target: number, blocked?: Plot['blocked']) =>
    result.push({ action, x: p.x, y: p.y, target, blocked })
  for (const [id, b] of view.buildings.entries()) {
    if(b.owner!==s || b.vacant || b.upgrade || (b.site>=0&&view.sites[b.site]?.owner!==s))continue
    if (foreignPlot(view,s,b.site,id)) continue
    if(canRestore(b)) here('mend',b,id,serviceBlock(view,s,b,'mend'))
    if(!b.hp && b.progress<1) here('restart',b,id,serviceBlock(view,s,b,'restart'))
    const tier=nextTier(b)
    if(tier && b.progress===1 && team.era>=(tier==='fort'?1:2)) here(tier,b,id,serviceBlock(view,s,b,tier))
  }
  for (let i = -1; i < view.sites.length; i++) {
    const home = i < 0
    const site = view.sites[i]
    if (!home && (site.owner !== s || site.contested)) continue
    if (foreignPlot(view,s,i)) continue
    if (!home && site.name === 'ferry') {
      // The captured flag also launches a raid from our home bank. Players
      // can still walk to either pier to choose a specific direction.
      for (const pier of [...PIERS, site]) here('sail', pier, i, team.sailing ? 'occupied' : undefined)
      continue
    }
    if (!home && !town(site)) continue
    const center = home ? CAMPS[s] : site
    if (!home && (keyVillage(site) || site.name === 'outpost') && team.rally !== i && !townRecruitment(view,s))
      here('rally', center, i)
    const used = structuresAt(view,s,i)
    const before = replace>=0 && editable(view,s,replace) ? view.buildings[replace] : undefined
    const changing = before?.site===i
    if (before && changing) result.push({action:'removePlot', x:before.x,y:before.y,target:i,replaces:replace})
    if (changing || used.length < plotLimit(i,team.era)) {
      for (const action of WORKSHOPS) {
        const k = ECONOMY.indexOf(action)
        if (used.some((b) => b.kind === action)) continue
        if (!home && site.name === 'keep' && action !== 'tower') continue
        const p = economicPoint(center, k, home, s)
        const blocked=team.maintenance.blocked?.[padId(i,action)]?'unsafe':undefined
        if (!isWater(p, view.freeze)) result.push({action,...p,target:i,...(blocked?{blocked}:{}),...(changing?{replaces:replace}:{})})
      }
    }
  }
  const land = (view as import('./basin').Basin).land
  const recovering = view.loot.some(l => land ? land.recovering(l, s) : l.owner === s)
  for (const l of view.loot) {
    if (l.owner !== -1) {
      if (l.owner !== s) here('cancelClaim', l, l.id)
      continue
    }
    const large = l.kind === 'egg' || l.kind === 'salvage'
    here(
      l.kind,
      l,
      l.id,
      team.asset || recovering || (large && team.major >= 0) ? 'full' : undefined,
    )
  }
  return replace>=0 ? result.filter(p=>p.replaces===replace) : result
}
// Kept as an empty list for older practice harnesses. Civilization choices
// are never assigned to a physical site, even if the commander is at home.
export function remotePlots(_view: BasinView, _s: Side, _from: Vec): (Plot & { action: Project })[] {
  return []
}

// Freeze the reviewed footprint on click. Replacing the same kind at
// the same array index still gets a different construction serial.
export function worksOrder(v:BasinView, site:number,action:WorksOrder['action'],slot=-1):WorksOrder{
  // For the remote ferry the slot identifies the reviewed enemy producer.
  // -1 explicitly means guard the landing, even if a producer opens later.
  if (action === 'sail') {
    const s = v.sites[site]?.owner
    if (s === 0 || s === 1) slot = landingTarget(v, s, homeBank(s))
  }
  const p=v.buildings[slot]
  const purpose:WorksOrder['purpose']=p && (action==='prioritize'||action==='skipWork')
    ? canRestore(p)?'mend':nextTier(p) : undefined
  return {site,action,slot,raised:v.sites[site]?.raisedAt??0,serial:p?.serial??0,...(purpose?{purpose}:{})}
}
export function cancelProjectOrder(v:BasinView,s:Side):WorksOrder{
  return {...worksOrder(v,-1,'cancelProject'),serial:v.teams[s].commitAt}
}
export const structureHealth = (kind: Building) =>
  (
    ({
      yard: 1480,
      bastion: 1620,
      fort: 2120,
      castle: 2740,
      gate: 1040,
      wall: 1800,
      tower: 2020,
      training: 1120,
      barracks: 1110,
      range: 975,
      smith: 1000,
    }) as Partial<Record<Building, number>>
  )[kind] ?? 1360
