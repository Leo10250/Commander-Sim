import { atlas, BANK, inWoods, PIERS, stream, travelFactor } from './atlas'
import { CAMPS, FIELD, MID, dist2, type Vec } from './model'
import { wildPlaces } from './wilderness'

export type Landmark = Vec & { id:number; r:number; kind:'rock'|'tree' }
export type Clearing = Vec & {r:number}

// Like atlas, this index is local to the battle worker (or to the renderer).
// Reproduce the land from the seed and initial clearings, send only fallen IDs.
const size=168
const cells = new Map<number,Landmark[]>()
const objects:Landmark[]=[]
const fallen=new Set<number>()
let version=0
let standing:Landmark[]=[]
let ready=false
export const landscapeVersion=()=>version
export const landmarks=():readonly Landmark[]=>standing
export const hasLandscape=()=>ready
export const original=(id:number)=>objects[id]
export const fallenTrees=()=>Array.from(fallen)

// The seed and initial clearings rebuild all rocks, trees and cell lists.
// Apply the campaign's cuts in a single pass before rebuilding pathfinding.
export function restoreTrees(ids:readonly number[]){
  for(const id of ids)if(!Number.isInteger(id)||objects[id]?.kind!=='tree')throw new Error('Unknown campaign tree')
  fallen.clear()
  for(const id of ids)fallen.add(id)
  standing=objects.filter(o=>!fallen.has(o.id))
  version++
}

export function resetLandscape(){
  cells.clear()
  objects.length=0
  fallen.clear()
  standing=[]
  ready=false
  version++
}

function add(kind:Landmark['kind'],x:number,y:number,r:number){
  const item={kind,x,y,r,id:objects.length}
  objects.push(item)
  const key=Math.floor(y/size)*100+Math.floor(x/size)
  const list=cells.get(key)
  if(list)list.push(item)
  else cells.set(key,[item])
}

export function obstaclesNear(p:Vec,radius:number):Landmark[]{
  if(!cells.size)return []
  const a=radius+70, near:Landmark[]=[]
  const right=Math.floor((p.x+a)/size), bottom=Math.floor((p.y+a)/size)
  for(let y=Math.floor((p.y-a)/size);y<=bottom;y++)for(let x=Math.floor((p.x-a)/size);x<=right;x++){
    const set=cells.get(y*100+x)
    if(set)for(const o of set)if(dist2(o,p)<=(o.r+radius)**2 && !fallen.has(o.id))near.push(o)
  }
  return near
}

export function terrainBlocked(a:Vec,b:Vec,pad=0){
  if(!cells.size)return false
  const dx=b.x-a.x,dy=b.y-a.y,len=dx*dx+dy*dy
  const margin=70+pad
  const x0=Math.floor((Math.min(a.x,b.x)-margin)/size),x1=Math.floor((Math.max(a.x,b.x)+margin)/size)
  const y1=Math.floor((Math.max(a.y,b.y)+margin)/size)
  for(let y=Math.floor((Math.min(a.y,b.y)-margin)/size);y<=y1;y++)for(let x=x0;x<=x1;x++){
    const set=cells.get(y*100+x)
    if(!set)continue
    for(const o of set){
      const px=o.x-a.x,py=o.y-a.y
      const t=len?Math.max(0,Math.min(1,(px*dx+py*dy)/len)):0
      if((px-t*dx)**2+(py-t*dy)**2<(o.r+pad)**2 && !fallen.has(o.id))return true
    }
  }
  return false
}

export function fell(id:number){
  if(objects[id]?.kind!=='tree'||fallen.has(id))return false
  fallen.add(id)
  standing=standing.filter(o=>o.id!==id)
  version++
  return true
}

export function raiseLandscape(clearings:Clearing[]){
  resetLandscape()
  const roll=stream(atlas.seed^0x4ada11)
  const reserve:Clearing[]=[
    ...clearings,
    ...CAMPS.map(p=>({...p,r:690})),
    ...PIERS.map(p=>({...p,r:150})),
    ...atlas.sites.map((p,i)=>({...p,r:i<6?390:139})),
    ...wildPlaces().map(p=>({...p,r:p.kind==='stockade'||p.kind==='camp'?315:p.kind==='cache'?70:160})),
  ]
  const free=(x:number,y:number,r:number)=>{
    const p={x,y}
    if(x<60||y<60||x>FIELD.width-60||y>FIELD.height-60||Math.abs(x-MID.x)<BANK+64+r)return false
    if(travelFactor(p)>1||reserve.some(q=>dist2(p,q)<(r+q.r)**2))return false
    // Keep a deep verge. The same space accommodates a pair of marching ranks.
    const margin=r+35
    for(let j=0;j<14;j++){
      const a=j*Math.PI/7
      if(travelFactor({x:x+Math.cos(a)*margin,y:y+Math.sin(a)*margin})>1)return false
    }
    return true
  }
  // Broken spines. A pass is a real gap in the ridge, even at the edge
  // of the map. Avoid chaining unrelated ranges into enclosing rings.
  function ridge(x:number,y:number,dir:number,n:number){
    const first=objects.length
    for(let i=0;i<n;i++){
      const r=Math.round(32+roll()*19+Math.sin(i*Math.PI/n)*17)
      if(free(x,y,r)&&!obstaclesNear({x,y},r+74).some(o=>o.id<first))add('rock',x,y,r)
      dir+=(roll()-.5)*.56
      x+=Math.round(Math.cos(dir)*r*1.46)
      y+=Math.round(Math.sin(dir)*r*1.46)
    }
  }
  // Frame the approaches, leaving the deck and both banks walkable.
  for(const q of clearings)if(q.r===0){
    for(const s of [-1,1])for(const side of [-1,1])
      ridge(MID.x+side*(BANK+154),q.y+s*182,side===1?s*.28:Math.PI-s*.28,5)
  }
  for(let i=0;i<69;i++)
    ridge(Math.round(roll()*FIELD.width),Math.round(roll()*FIELD.height),roll()*Math.PI*2,4+Math.floor(roll()*7))
  for(const grove of atlas.groves){
    for(let i=0;i<grove.rx*grove.ry/2860;i++){
      const a=roll()*Math.PI*2,d=Math.sqrt(roll())
      const x=Math.round(grove.x+Math.cos(a)*d*grove.rx),y=Math.round(grove.y+Math.sin(a)*d*grove.ry)
      const r=13+Math.floor(roll()*9),p={x,y}
      if(inWoods(p)&&free(x,y,r)&&!obstaclesNear(p,r+46).length)add('tree',x,y,r)
    }
  }
  standing=objects.slice()
  ready=true
}
