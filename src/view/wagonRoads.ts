import type { Site } from '../game/content'
import { atlas } from '../game/atlas'
import { CAMPS, FIELD, MID, TILT, dist2, homeBank, type Pair, type Side, type Vec } from '../game/model'
import { householdDoor } from './homestead'

// Only the date and recipient are synchronized. The little memory of
// the journey follows the painted roads. It is never a route request.
type Stop = Vec & { distance: number }
type Print = Vec & { angle: number; opacity: number }
export type Journey = { stops: readonly Stop[]; distance: number }
type Road = { signs: Vec[]; ruts: Print[]; home: Pair<Journey> }
let generation = -1
const journeys = new Map<number, Road>()
function journey(points: Vec[]): Journey {
  let distance = 0
  const stops = points.map(({x,y},i)=>{
    if (i) distance += Math.sqrt(dist2(points[i-1],points[i]))
    return {x,y,distance}
  })
  return { stops, distance }
}

// The wagon returns over the same generated road graph printed on the map.
// Routes are pure presentation and only computed on the first relevant frame.
export function wagonRoad(site: Pick<Site, 'x' | 'y'>) {
  if (generation!==atlas.seed) {
    generation=atlas.seed
    journeys.clear()
  }
  const key = site.x + site.y*FIELD.width
  const prior = journeys.get(key)
  if (prior) return prior
  const bank = site.x<MID.x ? 0:1
  const link = (p: Vec, q: Vec) => {
    for (const {points} of atlas.trails) {
      const a = points[0], b = points[points.length-1]
      if (dist2(p,a)===0 && dist2(q,b)===0) return points.slice(1)
      if (dist2(p,b)===0 && dist2(q,a)===0) return points.slice(0,-1).reverse()
    }
    return [q]
  }
  // Each find links to its own village or, on an unsettled bank, to
  // the local post. A rescue can be completed by either army.
  const index = atlas.sites.findIndex(p => dist2(p,site) === 0)
  const village = (index & 1) as Side
  const post = atlas.sites[4+bank]
  const v = index >= 6 && homeBank(village) === bank ? atlas.sites[village] : post
  const outward = [site,...link(site,v)]
  const home = (i:Side) => {
    const leg = [...outward]
    if (v !== atlas.sites[i]) {
      const far = atlas.sites[4+homeBank(i)]
      if (v !== post) leg.push(...link(v,post))
      if (post !== far) leg.push(...link(post,MID), ...link(MID,far))
      leg.push(...link(far,atlas.sites[i]))
    }
    leg.push(...link(atlas.sites[i], CAMPS[i]), householdDoor(i))
    return journey(leg)
  }
  const ruts: Print[] = []
  for (let i=1;i<outward.length;i++) {
    const a=outward[i-1],b=outward[i], dx=b.x-a.x,dy=b.y-a.y
    const angle = Math.atan2(dy*TILT,dx)
    const n=Math.ceil(Math.hypot(dx,dy*TILT)/34)
    for (let j=0;j<n;j++) {
      const k=(j+.5)/n
      ruts.push({x:a.x+k*dx, y:a.y+k*dy, angle, opacity:.66+Math.cos(j*1.7)*.16})
    }
  }
  const signs = outward.slice(1,-1).filter((_,i)=>i%2===0).map(p=>({x:p.x+36,y:p.y-18}))
    .filter(p=>!CAMPS.some(c=>dist2(c,p)<725**2) && !atlas.sites.slice(0,6).some(c=>dist2(c,p)<402**2))
  if (!signs.length) signs.push({ x: site.x + (bank ? 86 : -86), y: site.y - 36 })
  const road: Road = { home: [home(0),home(1)], ruts, signs }
  journeys.set(key,road)
  return road
}

export type Trace = Vec & { left: boolean; angle: number }
export function travel(road: Journey, distance: number, at: Trace) {
  if (distance < 0 || distance > road.distance) return false
  const p = road.stops
  let i = 1
  while (i < p.length - 1 && p[i].distance < distance) i++
  const a = p[i - 1],
    b = p[i]
  const u = (distance - a.distance) / (b.distance - a.distance)
  at.x = a.x + (b.x - a.x) * u
  at.y = a.y + (b.y - a.y) * u
  at.left = b.x < a.x
  at.angle = Math.atan2((b.y - a.y) * TILT, b.x - a.x)
  return true
}
