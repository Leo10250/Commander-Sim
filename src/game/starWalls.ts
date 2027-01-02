import { dist2, type Vec } from './model'
import type { FortState, TownFort, FortPart } from './starFort'
import { intersects, portal, pushFrom, sideOf, WALL_BODY } from './rampart'

const intact=(p:FortPart)=>p.built&&p.hp>0
export function fortBetween(f:FortState,from:Vec,to:Vec){
  return f.towns.some(t=>t.parts.some(p=>intact(p)&&intersects(p,from,to)))
}

export function containForts(f:FortState,pos:Vec,hostile:boolean){
  for(const t of f.towns){
    if(Math.abs(pos.x-t.x)>820||Math.abs(pos.y-t.y)>600)continue
    for(const p of t.parts)if(intact(p)&&(hostile||!p.gate))pushFrom(p,pos)
  }
}

// Friendly walkers can take a live gate or any breach. Stop at the near
// lip first so that a diagonal approach doesn't stick to the gatepost.
export function fortWaypoint(t:TownFort,p:Vec,to:Vec):Vec{
  const obstacle=t.parts.find(s=>intact(s)&&!s.gate&&intersects(s,p,to,WALL_BODY-1))
  if(!obstacle)return to
  let best=Infinity,goal=to
  for(const s of t.parts){
    if(intact(s)&&!s.gate)continue
    const cost=Math.sqrt(dist2(p,s))+Math.sqrt(dist2(s,to))
    if(cost>=best)continue
    best=cost
    const dir=sideOf(s,p)<0?-1:1
    goal=portal(s,dist2(p,s)<39**2?-dir:dir,26)
  }
  return goal
}

// Each stretch is defined from the centre of one corner to the next. The
// two numbers in gap are the jambs. All lengths are native street pixels.
export const ramparts = [
  { name: 'south', vertical: false, line: 526, start: 184, end: 704, gap: [417,535] },
  { name: 'east',  vertical: true,  line: 704, start: 166, end: 526, gap: [309,391] },
  { name: 'west',  vertical: true,  line: 184, start: 166, end: 526, gap: [309,391] },
  { name: 'north', vertical: false, line: 166, start: 184, end: 704, gap: [356,426] },
] as const

export type Rampart = typeof ramparts[number]
export const wallProgress = (index: number, progress: number) =>
  Math.min(1, Math.max(0, progress * ramparts.length - index))

export function wallTree(p: Vec) {
  return ramparts.some(w => {
    const along = w.vertical ? p.y : p.x
    const across = w.vertical ? p.x : p.y
    return along > w.start - 27 && along < w.end + 27 && Math.abs(across - w.line) < 31
  })
}

// Include the pedestrian radius. Keep a strip of bank free between the
// eastern wall and the water, even at the river's narrowest bend.
const clearance = (w: Rampart) => w.vertical ? 9 : 11
const jamb = 6

// Apply after the ordinary masonry pass, to hostile feet only. A unit
// caught in the opening as its ward wakes stays on its side of the gate.
export function barGate(p: Vec, progress: number, eastOpen = false, westOpen = false) {
  for (let i = 0; i < ramparts.length && wallProgress(i, progress) === 1; i++) {
    const w = ramparts[i], r = clearance(w)
    if ((eastOpen && w.name === 'east') || (westOpen && w.name === 'west')) continue
    const across = w.vertical ? 'x' : 'y', along = w.vertical ? p.y : p.x
    if (along < w.gap[0] || along > w.gap[1]) continue
    const offset = p[across] - w.line
    if (Math.abs(offset) >= r) continue
    const outside = w.name === 'east' || w.name === 'south' ? 1 : -1
    p[across] = w.line + (Math.sign(offset) || outside) * r
  }
}

// Test the actual line of attack, including diagonals and shots with both
// ends outside. A broken ward opens only the space between the east jambs.
export function wallBetween(from: Vec, to: Vec, progress: number, eastOpen = false, westOpen = false) {
  for (let i = 0; i < ramparts.length && wallProgress(i, progress) === 1; i++) {
    const w = ramparts[i]
    const across = w.vertical ? 'x' : 'y', along = w.vertical ? 'y' : 'x'
    const a = from[across] - w.line, b = to[across] - w.line
    if (a === b || a * b > 0) continue
    const u = from[along] + (to[along] - from[along]) * (a / (a - b))
    if (u < w.start || u > w.end) continue
    if (((eastOpen && w.name === 'east') || (westOpen && w.name === 'west')) &&
        u >= w.gap[0] + jamb && u <= w.gap[1] - jamb) continue
    return true
  }
  return false
}

export function containWalls(p: Vec, progress: number) {
  for (let i = 0; i < ramparts.length && wallProgress(i, progress) === 1; i++) {
    const w = ramparts[i], r = clearance(w)
    const perpendicular = w.vertical ? 'x' : 'y', parallel = w.vertical ? 'y' : 'x'
    const d = p[perpendicular] - w.line, u = p[parallel]
    if (Math.abs(d) >= r || u <= w.start - r || u >= w.end + r) continue
    const first = w.gap[0] + jamb, last = w.gap[1] - jamb
    if (u >= first && u <= last) continue
    // Slide along a gatepost instead of pushing a passing unit backwards.
    if (u < first && first - u < r - Math.abs(d)) p[parallel] = first
    else if (u > last && u - last < r - Math.abs(d)) p[parallel] = last
    else p[perpendicular] = w.line + (d < 0 ? -r : r)
  }
}

// Pick the first wall actually crossed, including diagonal approaches
// which clip the near jamb. Approach the gate on this side of the wall.
// Once the entire stride clears the opening, resume the original order.
export function wallWaypoint(p: Vec, to: Vec, progress: number): Vec {
  let best = Infinity, goal = to
  for (let i = 0; i < ramparts.length && wallProgress(i, progress) === 1; i++) {
    const w = ramparts[i], r = clearance(w)
    const a = (w.vertical ? p.x : p.y) - w.line
    const b = (w.vertical ? to.x : to.y) - w.line
    if (a === b || Math.min(a,b) >= r || Math.max(a,b) <= -r) continue
    const side = Math.sign(a - b)
    const entry = Math.max(0, (r * side - a) / (b - a))
    const exit = Math.min(1, (-r * side - a) / (b - a))
    if (entry >= best || entry >= exit) continue
    const u = w.vertical ? p.y : p.x, du = (w.vertical ? to.y : to.x) - u
    const lo = u + Math.min(du * entry, du * exit), hi = u + Math.max(du * entry, du * exit)
    if (hi < w.start - r || lo > w.end + r || lo >= w.gap[0] + jamb && hi <= w.gap[1] - jamb) continue
    best = entry
    const mid = (w.gap[0] + w.gap[1]) / 2
    const aligned = Math.abs(u - mid) < 14 && Math.abs(a) <= r + 9
    const approach = w.line + side * (aligned ? -1 : 1) * (r + 3)
    goal = w.vertical ? { x: approach, y: mid } : { x: mid, y: approach }
  }
  return goal
}
