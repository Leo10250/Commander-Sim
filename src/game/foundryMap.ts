import { clamp, dist2, type Vec } from './model'

export const FORGE={
  entrance:{x:1800,y:2660}, hub:{x:1800,y:1760}, pump:{x:600,y:1760}, chain:{x:2750,y:1760},
  guardian:{x:1800,y:570}, lift:{x:1800,y:270}, gate:{x:1800,y:1250}
}
export const FLOOR=[
  {x:1370,y:2280,w:860,h:640},{x:1660,y:1960,w:280,h:390},
  {x:1320,y:1410,w:960,h:700},{x:810,y:1640,w:580,h:240},{x:2200,y:1640,w:560,h:240},
  {x:180,y:1320,w:800,h:880},{x:2440,y:1320,w:650,h:880},
  {x:1650,y:920,w:300,h:550},{x:1180,y:100,w:1240,h:1000}
]

// The painted platforms and collision share one footprint. Project a step
// onto the nearest edge so dashing diagonally slides along the rail.
export function onFloor(v:Vec){
  let x=v.x,y=v.y,best=Infinity
  for(const q of FLOOR){
    const a=clamp(v.x,q.x+15,q.x+q.w-15),b=clamp(v.y,q.y+15,q.y+q.h-15)
    const d=(a-v.x)**2+(b-v.y)**2
    if(!d)return
    if(d<best){x=a;y=b;best=d}
  }
  v.x=x;v.y=y
}

// The four bridges meet at the same hub. Follow the centerline until
// both feet and destination are in the same room or on the same bridge.
export function forgeWaypoint(u:Vec,goal:Vec){
  const v={x:goal.x,y:goal.y}
  onFloor(v)
  if(FLOOR.some(q=>[u,v].every(a=>a.x>=q.x&&a.x<=q.x+q.w&&a.y>=q.y&&a.y<=q.y+q.h)))return v
  const axis=(a:Vec)=>a.x<1180||a.x>2420?'y':a.y<1425||a.y>2095?'x':a.x<1335||a.x>2265?'y':undefined
  const from=axis(u),to=axis(v),hub=FORGE.hub
  if(from&&Math.abs(u[from]-hub[from])>48)return {...u,[from]:hub[from]}
  if(from&&from!==to)return hub
  if(to&&Math.abs(u[to]-hub[to])>48)return {...u,[to]:hub[to]}
  const straight=to?{...v,[to]:hub[to]}:v
  return dist2(u,straight)<36?v:straight
}
