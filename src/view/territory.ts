import type { Site } from '../game/content'
import { atlas, BANK } from '../game/atlas'
import { FIELD, MID, type Vec } from '../game/model'

// World-space borders for both the road signs and the overview. Only
// the flag at sites[sector.site] confers ownership. These lines never
// participate in capture, movement, targeting or visibility.
export type Sector = {
  readonly site: number
  readonly outline: readonly Vec[]
  readonly posts: readonly Vec[]
}

// Clip a local polygon against the perpendicular bisector of each pair
// of discovered sites. Camp positions are intentionally never inputs.
function clip(poly: Vec[], a: Vec, b: Vec) {
  const dx = b.x - a.x, dy = b.y - a.y
  const d = (v: Vec) => (v.x - (a.x + b.x)/2)*dx + (v.y - (a.y + b.y)/2)*dy
  const next: Vec[] = []
  for (let i=0;i<poly.length;i++) {
    const p = poly[i], q = poly[(i+1)%poly.length]
    const u = d(p), v = d(q)
    if (u<=0) next.push(p)
    if ((u<0 && v>0)||(u>0 && v<0))
      next.push({x:p.x+(q.x-p.x)*u/(u-v), y:p.y+(q.y-p.y)*u/(u-v)})
  }
  return next
}
let surveyed = -1
let wagonCrossing = false
let zones: Sector[] = []
export function sectors(sites: readonly Site[]): readonly Sector[] {
  const trial=sites.some(p=>Math.abs(p.x-MID.x)===180)
  if (surveyed === atlas.seed && wagonCrossing===trial) return zones
  wagonCrossing=trial
  surveyed = atlas.seed
  zones = sites.map((a,site)=>{
    const bridge = site===2 || site===3
    const d = a.x < MID.x ? -1 : 1
    const bank = MID.x + d*BANK, edge = d < 0 ? 0 : FIELD.width
    const half = (i:number) => i===2 ? 371 : 502
    // The bank runs uninterrupted along the river, except at the keep
    // and ferry which each own both of their landings.
    const notch = (i:number) => {
      const y = sites[i].y, x=MID.x + d*half(i)
      return [{x:bank,y:y-103},{x,y:y-103},{x,y:y+103},{x:bank,y:y+103}]
    }
    let outline = bridge ? [
      {x:MID.x-half(site),y:a.y-103},{x:MID.x+half(site),y:a.y-103},
      {x:MID.x+half(site),y:a.y+103},{x:MID.x-half(site),y:a.y+103}
    ] : [
      {x:edge,y:0},{x:bank,y:0},...notch(2),...notch(3),
      {x:bank,y:FIELD.height},{x:edge,y:FIELD.height}
    ]
    if (!bridge) for (const b of sites)
      if (a!==b && (b.x-MID.x)*d>0) outline=clip(outline,a,b)
    const posts = bridge
      ? [{x:a.x-297,y:a.y-62},{x:a.x+297,y:a.y-62}]
      : [{x:a.x+(a.x<MID.x ? -1:1)*(site<6 ? 257:156), y:a.y-60}]
    return {site,outline,posts}
  })
  return zones
}
