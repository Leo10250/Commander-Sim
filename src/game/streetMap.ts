import type { Vec } from './model'

// Coordinates are on the ground plane in native pixels, measured at the feet.
// Rendering, collision and route finding share the same shore and bridge.
export const streetSize = { width:1120, height:700 }
export const bridge = { x:778, y:350, halfLength:62, halfWidth:26 }
export const plot = { x:662, y:301, w:27, d:24 }
export const homes = [
  { kind:'hall', x:493, y:299, w:83, d:40 },
  { kind:'home', x:301, y:301, w:36, d:28 },
  { kind:'herbs', x:373, y:479, w:36, d:28 },
] as const
export const field = { x:630, y:476, w:60, d:55 }
export const flag = { x:506, y:446, w:10, d:6 }
export const stall = { x:241, y:438, w:27, d:14 }
export const lamps = [[391,314],[595,314],[712,318],[846,318],[438,425],[214,313]]
type Tree = Vec & { kind:'cherry'|'oak'|'pine', scale:number }
export const trees:Tree[] = []
function plant(kind:Tree['kind'], x:number,y:number,scale=1) {
  trees.push({kind,x,y,scale})
}
// Gaps between trunks are walking routes. Tree crowns can hang over them.
plant('cherry',368,266,1.1)
plant('oak',242,265,.83)
plant('cherry',575,226,.9)
plant('oak',619,207,.86)
plant('oak',320,208,.85)
plant('pine',246,169,1.16)
plant('pine',273,162,.76)
plant('pine',696,201,1.1)
plant('pine',720,222,.72)
plant('oak',289,462,.91)
plant('cherry',309,491,.79)
plant('oak',212,526)
plant('oak',522,530,.8)
plant('cherry',559,547)
plant('pine',670,569)
plant('pine',865,268)
plant('pine',901,277,.74)
plant('cherry',881,465)
plant('oak',911,447,.84)
plant('oak',184,292,1.1)
plant('pine',178,396)
plant('pine',152,425,1.22)
plant('oak',988,286,1.2)
plant('pine',942,517)
for(let i=0;i<32;i++){
  const x=34+34*i
  if(x>688&&x<854 || x>376&&x<454)continue
  plant(i%3===0?'pine':'oak', x, 68+i*17%60, 1+i%5*.07)
  plant(i%4===1?'pine':'oak', x, 624+i*23%50, 1+i%4*.12)
}
for(let i=0;i<12;i++){
  if(i===5||i===6)continue
  plant('pine',55+i*13%51,100+i*45,1.1)
  plant('oak',1050+i*31%46,117+i*46)
}

export function river(y:number) {
  const t=y-bridge.y
  const center=bridge.x+Math.sin(t*.024)*19+Math.sin(t*.042)*6
  const half=39+4*Math.cos(t*.051)+2*Math.sin(t*.12)
  return { left:Math.round(center-half),right:Math.round(center+half) }
}

type Box = Vec & {w:number;d:number}
export const inside = (x:number,y:number,p:Box,r=0)=>
  Math.abs(x-p.x)<p.w+r && y>p.y-p.d-r && y<p.y+r
const blocks:Box[]=[
  ...homes,flag,stall,field,
  ...lamps.map(([x,y])=>({x,y,w:3,d:4})),
  ...trees.map(p=>({x:p.x,y:p.y,w:Math.round(p.scale*6),d:6})),
  ...[-1,1].map(side=>({x:bridge.x,y:bridge.y+side*bridge.halfWidth+1,w:bridge.halfLength,d:2})),
]

// Intersect the open rectangle swept by a character's feet. Even a fraction
// of a pixel across a corner must make the route keep its intermediate node.
function crosses(a:Vec,b:Vec,p:Box){
  const w=p.w+5,l=p.x-w,r=p.x+w,t=p.y-p.d-5,bottom=p.y+5
  if(Math.max(a.x,b.x)<=l||Math.min(a.x,b.x)>=r||
     Math.max(a.y,b.y)<=t||Math.min(a.y,b.y)>=bottom)return false
  const dx=b.x-a.x,dy=b.y-a.y
  if(!dx||!dy)return true
  const x1=(l-a.x)/dx,x2=(r-a.x)/dx,y1=(t-a.y)/dy,y2=(bottom-a.y)/dy
  return Math.max(Math.min(x1,x2),Math.min(y1,y2))<Math.min(Math.max(x1,x2),Math.max(y1,y2))
}

export function canWalk(x:number,y:number,built:boolean) {
  if(x<103||x>1017||y<108||y>597)return false
  if(Math.abs(y-bridge.y)>bridge.halfWidth-6) {
    const bank=river(y)
    if(x>bank.left-5 && x<bank.right+5)return false
  }
  if(built&&inside(x,y,plot,5))return false
  for(const p of blocks)if(inside(x,y,p,5))return false
  return true
}

// Grid for long paths only. Check segments against the actual footprints, so
// a diagonal shortcut never cuts a corner or skips over a river bank.
export function clearWalk(a:Vec,b:Vec,built:boolean) {
  if(!canWalk(b.x,b.y,built))return false
  if(built&&crosses(a,b,plot))return false
  for(const p of blocks)if(crosses(a,b,p))return false
  if(Math.max(a.x,b.x)<bridge.x-86||Math.min(a.x,b.x)>bridge.x+86)return true
  const dx=b.x-a.x,dy=b.y-a.y
  const steps=Math.ceil(Math.hypot(dx,dy))
  for(let i=1;i<steps;i++){
    const y=a.y+i*dy/steps
    if(Math.abs(y-bridge.y)<=bridge.halfWidth-6)continue
    const {left,right}=river(y),x=a.x+i*dx/steps
    if(x>left-6&&x<right+6)return false
  }
  return true
}
const cell=8,cols=streetSize.width/cell,rows=Math.ceil(streetSize.height/cell)
const point=(i:number)=>({x:(i%cols)*cell,y:Math.floor(i/cols)*cell})
const grids=new Map<boolean,Uint8Array>()
function walkGrid(built:boolean){
  let grid=grids.get(built)
  if(!grid){
    grid=Uint8Array.from({length:cols*rows},(_,i)=>{
      const p=point(i)
      return Number(canWalk(p.x,p.y,built))
    })
    grids.set(built,grid)
  }
  return grid
}
export function streetPath(from:Vec,to:Vec,built:boolean):Vec[]{
  if(clearWalk(from,to,built))return [to]
  const grid=walkGrid(built),prev=new Int32Array(grid.length),queue=new Int32Array(grid.length)
  const start=Math.round(from.y/cell)*cols+Math.round(from.x/cell)
  let head=0,tail=0,best=-1,distance=Infinity
  for(const i of [start,start-1,start+1,start-cols,start+cols,start-cols-1,start-cols+1,start+cols-1,start+cols+1]){
    if(!grid[i]||!clearWalk(from,point(i),built))continue
    queue[tail++]=i
    prev[i]=-1
  }
  while(head<tail){
    const i=queue[head++],p=point(i)
    const d=(p.x-to.x)**2+(p.y-to.y)**2
    if(d<distance){distance=d;best=i}
    if(d<=32)break
    for(const j of [i-1,i+1,i-cols,i+cols]){
      if(!grid[j]||prev[j])continue
      prev[j]=i
      queue[tail++]=j
    }
  }
  const reversed:Vec[]=[]
  if(best>0&&clearWalk(point(best),to,built))reversed.push(to)
  for(let i=best;i>0;i=prev[i])reversed.push(point(i))
  const result:Vec[]=[]
  let pos=from
  while(reversed.length){
    let i=reversed.length-1
    while(i>0&&clearWalk(pos,reversed[i-1],built))i--
    pos=reversed[i]
    result.push(pos)
    reversed.length=i
  }
  return result
}
