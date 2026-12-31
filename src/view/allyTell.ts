import type { Zone } from '../game/content'
import { clamp } from '../game/model'
import { breathFan } from '../game/skirmish'
import { STARFALL_RADIUS } from '../game/wilderness'
import { canvas, oval, rect, stamp, type Brush } from './art'

// Allied weapons share the knight's blue enamel and brass trim. Leave gaps
// in the outline and a clear centre for the units fighting on top of it.
const ink='#151936', cobalt='#2144ac', blue='#437bff', sky='#83d9ff'
const gold='#ffc049', ivory='#fff8c6', wash='#3570fd1c'
const paint={k:ink,d:cobalt,b:blue,s:sky,g:gold,w:ivory}
const tau=2*Math.PI, radius=38, middle=radius+4, size=2*middle+1
const tiles=new Map<string,HTMLCanvasElement>()
function tile(id:string,draw:(g:Brush)=>void){
  let image=tiles.get(id)
  if(!image){
    const b=canvas(size,size)
    b.translate(middle,middle)
    draw(b)
    tiles.set(id,image=b.canvas)
  }
  return image
}

const diamond=['...k...','..ksk..','.kswsk.','kswggbk','.kbgbk.','..kbk..','...k...']
const star=['....k....','...kwk...','...kgk...','.kkgwgkk.','kwgwwwgwk','.kkgwgkk.','...kgk...','...kwk...','....k....']
const arrow=['kbk.kbk','ksbkbsk','.ksbsk.','..kgk..','..kwk..','..kwk..','..kwk..',
  '..kwk..','..kgk..','.kkgkk.','kwgwggk','.kwgwk.','..kwk..','...k...']
const flame=['......k....','.....ksk...','..k..kwk...','..skkwwbk..','.kbswwsbkk.',
  'kdbswgsbbsk','kdsbgggsbdk','kbbggwggsdk','.kdgwwwgbk.','..kwwggdk..','...kkkkk...']
const wing=['...........kkk','........kkkgwk','.....kkkgwwwk.','....kgwwgkskk.',
  '...kgwgksbbk..','..kwgksbbdk...','.kwgsbbddbk...','kgksbbdkkdk...',
  'kksbbkk..kk...','ksbdk.........','kbbk..........','kdk...........','kk............']
const rook=['kkk.kkk.kkk','kwk.kwk.kwk','kskkkskkksk','kwsssssssbk','.kggwwgggk.',
  '..ksbbbsk..','..ksbdbbk..','..kbkkkdk..','.ksbkkkdbk.','.kkkkkkkkk.']
const shell=['.........g...','.......gwgg..','.....kk.g....','....kgk......',
  '...kkkkk.....','..kssbbdk....','.kwwbbbddk...','kswbbbdddk...','ksbbbdddk....',
  'kbbbddddk....','.kbddddk.....','..kkkkk......']
const club=['...k....k....','..kwk..kwk...','.kkgkkkgkk...','kwsssggsssk..',
  '.ksbggggbdkk.','..kbggggbksk.','.kkbgsbbdkk..','.kskbbbdkk...','..kkgggk.....',
  '...kkgk......','....kgk......','....kgk......','....kwk......','....kkk......']
const fist=['..kkk.kkk....','.kwgwkwgwkkk.','kkgggkgggkwgk','kwkkkgbgggggk',
  'kggggkkkkkkgk','kgkkgkswwwsgk','kggkgksssbsgk','.kgkkkbbdbdk.','..kgbbbdddk..',
  '...kkkkkkk...','..kwggggggk..','..ksbbbbbdk..','..kkkkkkkkk..']
const hammer=['...kkkkk...','..kgwwwgk..','kkkgggggkkk','kwssssssswk','ksbbgggbbsk',
  'kbddgggddbk','kkkdgggdkkk','...kkkkk...','....kgk....','....kgk....','....kwk....','....kkk....']

// Six brass links light in each quadrant. Ongoing fields use plain blue
// links, so they never suggest a second impact is about to arrive.
function rim(beat:number){
  return tile('rim'+beat,g=>{
    oval(g,wash,0,0,radius-2,radius-2)
    for(let y=-radius-2;y<=radius+2;y++)for(let x=-radius-2;x<=radius+2;x++){
      const d=Math.hypot(x,y)-radius
      if(d < -2.7 || d > 1.6)continue
      const sector=((Math.atan2(y,x)/tau+1)*24+.5)%6
      const offset=Math.abs(sector%1-.5)
      if(offset>.405)continue
      const active=sector<beat
      const c=offset>.32||d< -1.75||d>.66 ? ink : d>-.55 ? sky : active?gold:blue
      rect(g,c,x,y,1,1)
    }
    for(const y of [-radius,radius])stamp(g,diamond,-3,y-3,paint)
  })
}

function symbol(z:Zone){
  switch(z.kind){
    case 'shell': return z.trail==='fireDrake'||z.trail==='sunwing'?z.trail:'shell'
    case 'slam': return z.trail==='titan'||z.trail==='troll'?z.trail:'slam'
    case 'spell': return z.source===-1&&z.radius===STARFALL_RADIUS?'meteor':'spell'
    case 'dive': case 'volley': case 'towerShot': case 'fire': case 'trap': return z.kind
  }
}

type SymbolKind=NonNullable<ReturnType<typeof symbol>>
function arms(kind:SymbolKind){
  return tile(kind,g=>{
    if(kind==='trap'){
      for(const side of [-1,1]){
        for(let x=-23;x<=23;x++){
          const y=side*Math.round(Math.sqrt(29**2-x*x))
          const tooth=8-Math.abs((x+25)%10-5)*2
          const h=Math.max(0,tooth)
          rect(g,ink,x,y+2*side,1,-side*(8+h))
          rect(g,cobalt,x,y+side,1,-side*4)
          rect(g,sky,x,y,1,1)
          rect(g,h>2?ivory:gold,x,y-side*3,1,-side*(h||1))
        }
        stamp(g,diamond,side*24-3,-3,paint)
      }
      return
    }
    if(kind==='spell'||kind==='sunwing'){
      const solar=kind==='sunwing', count=solar?12:6
      for(const pad of [1,0])for(let i=0;i<count;i++){
        const a=i*tau/count, dx=Math.cos(a),dy=Math.sin(a)
        if(solar){
          for(let j=0;j<11;j++){
            const h=pad+Math.floor((10-j)/4)
            rect(g,pad?ink:i%2?gold:ivory,dx*(20+j)-h,dy*(20+j)-h,h*2+1,h*2+1)
          }
        }else{
          const ex=Math.cos(a+tau/3),ey=Math.sin(a+tau/3)
          for(let j=0;j<26;j++){
            const x=dx*(26-j)+ex*j,y=dy*(26-j)+ey*j
            rect(g,pad?cobalt:sky,x-pad,y-pad,1+2*pad,1+2*pad)
          }
        }
      }
      for(let i=0;i<count;i+=solar?3:1){
        const a=i*tau/count,r=solar?18:26
        stamp(g,solar?diamond:star,r*Math.cos(a)-(solar?3:4),r*Math.sin(a)-(solar?3:4),paint)
      }
      return
    }
    // Side emblems remain visible when the caster or the enemy occupies
    // the centre. Keep the lower middle free for the hero's dodge plaque.
    for(const side of [-1,1]){
      g.save()
      g.scale(side,1)
      switch(kind){
        case 'volley':
          stamp(g,arrow,13,-18,paint)
          stamp(g,arrow,22,-6,paint)
          stamp(g,arrow,13,5,paint)
          break
        case 'dive':
          stamp(g,wing,14,-14,paint)
          stamp(g,wing,17,-5,paint)
          for(let i=0;i<3;i++){
            rect(g,ink,16+3*i,11-i*2,4,10-i)
            rect(g,gold,17+3*i,12-i*2,2,8-i)
          }
          break
        case 'meteor':
          for(const y of [-15,15]){
            for(let i=0;i<10;i++)rect(g,i<5?sky:blue,17+side*i*.5,y-i,3,3)
            stamp(g,star,14,y-4,paint)
          }
          break
        case 'fireDrake':
          for(const y of [-15,0,15])stamp(g,flame,y===0?20:13,y-5,paint)
          break
        case 'fire':
          stamp(g,flame,15,-4,paint)
          stamp(g,flame,2,-23,paint)
          stamp(g,flame,2,12,paint)
          break
        case 'towerShot':
          stamp(g,rook,19,-5,paint)
          for(const y of [-1,1])for(const pad of [1,0]){
            rect(g,pad?ink:gold,9-pad,y*19-pad,9+2*pad,2+2*pad)
            rect(g,pad?ink:ivory,16-pad,y*19+1+pad*y,2+2*pad,-y*(8+pad*2))
          }
          break
        case 'shell':
          stamp(g,shell,17,-6,paint)
          for(const y of [-1,1])for(const pad of [1,0])for(let i=0;i<6;i++)
            rect(g,pad?ink:gold,15+i-pad,(15+i)*y-pad,3+pad*2,3+pad*2)
          break
        case 'slam': case 'titan': case 'troll':
          stamp(g,kind==='titan'?fist:kind==='troll'?club:hammer,16,-7,paint)
          for(const y of [-1,1])for(const pad of [1,0])for(let i=0;i<12;i++){
            const x=13+i+Math.round(3*Math.sin(i*.6))
            rect(g,pad?ink:kind==='titan'?gold:sky,x-pad,y*(14+i)-pad,2+2*pad,2+2*pad)
          }
          break
      }
      g.restore()
    }
  })
}

const head=['kk.......','kwkk.....','kgwwkk...','.kggwwkk.','..kggggwk',
  '.kggwwkk.','kgwwkk...','kwkk.....','kk.......']

// Draw into a single scratch canvas so angled tracks have no seams.
let strip:Brush|undefined
function lane(g:Brush,z:Zone,t:number,scale:number,quiet:boolean){
  const dx=z.tx-z.x,dy=z.ty-z.y,length=Math.hypot(dx,dy)
  const r=clamp(Math.round(z.radius/Math.max(2,1.2/scale)),7,24)
  const n=clamp(Math.round(length*r/z.radius),length?1:0,264)
  const ram=z.kind==='charge',round=ram||n===0,lit=n*t
  const pad=r+3,w=n+pad*2,h=pad*2
  const b=strip??=canvas(318,54)
  b.clearRect(0,0,w,h)
  b.save()
  b.translate(pad,pad)
  if(round){
    // A charge also hits a disc at its endpoint. A wall may stop it
    // within one radius of the start, leaving some area behind the tank.
    for(let y=-r;y<r;y++){
      const tip=Math.round(Math.sqrt(r*r-(y+.5)**2))
      const start=Math.min(0,n-tip)
      rect(b,wash,start,y,n+tip-start,1)
    }
    for(const border of [1,0])for(let i=0;i<72;i++){
      const a=i*tau/72,x=n+r*Math.cos(a),y=r*Math.sin(a)
      if((x>0&&x<n)||i%6>=4)continue
      rect(b,border?ink:sky,x-border,y-border,2*border+1,2*border+1)
    }
  }else{
    rect(b,wash,0,-r,n,2*r)
    for(let y=-r;y<r;y+=7)rect(b,sky,n-1,y,1,Math.min(4,r-y))
  }
  for(const s of [-1,1]){
    b.save()
    b.scale(1,s)
    for(let x=0;x<n;x+=ram?8:12){
      const width=Math.min(ram?6:8,n-x)
      rect(b,ink,x,-r-1,width,ram?5:4)
      if(width>2){
        rect(b,x<lit?gold:blue,x+1,-r,width-2,ram?3:2)
        rect(b,sky,x+1,-r,width-2,1)
        if(ram)rect(b,ivory,x+2,-r+1,1,1)
      }
    }
    if(z.kind==='bolt')for(let x=0;x<n-14;x+=21){
      for(let i=0;i<4;i++)rect(b,x<lit?ivory:sky,x+i,2+i,6,1)
    }
    b.restore()
  }
  if(ram){
    if(n>=18)for(const x of [n-18,n-8])stamp(b,head,x,-4,paint)
  }else if(n>=12){
    rect(b,ink,0,-2,n-3,4)
    rect(b,cobalt,0,-1,n-3,2)
    rect(b,z.kind==='bolt'?gold:sky,0,-1,Math.min(n-3,lit),2)
    if(z.kind==='bolt')stamp(b,head,n-9,-4,paint)
    else{
      for(let x=10;x<n-5;x+=24)stamp(b,diamond,x-3,-3,paint)
      if(!quiet)stamp(b,star,clamp(lit,4,n-5)-4,-4,paint)
    }
  }
  b.restore()
  g.translate(z.x,z.y)
  g.rotate(Math.atan2(dy,dx))
  g.scale(round?(length+z.radius)/(n+r):length/n,z.radius/r)
  g.drawImage(b.canvas,0,0,w,h,-pad,-pad,w,h)
}

// Caller has already applied the ground projection.
export function allyTell(g:Brush,z:Zone,scale:number,quiet:boolean){
  if(z.radius<=0)return
  const t=clamp(1-z.left/z.total,0,1)
  g.save()
  g.imageSmoothingEnabled=false
  if(z.kind==='charge'||z.kind==='beam'||z.kind==='bolt')lane(g,z,t,scale,quiet)
  else{
    const kind=symbol(z)
    if(kind){
      const ongoing=kind==='fire'||kind==='trap'
      const outline=rim(ongoing?0:Math.min(6,Math.floor(t*7)))
      if(kind==='fireDrake')for(const p of breathFan(z).slice(1)){
        const d=p.radius*size/radius
        g.drawImage(outline,p.x-d/2,p.y-d/2,d,d)
      }
      g.translate(z.tx,z.ty)
      g.scale(z.radius/radius,z.radius/radius)
      g.drawImage(outline,-size/2,-size/2)
      if(!quiet&&scale*z.radius>32&&kind==='volley')g.translate(0,Math.round(t*10)-5)
      g.drawImage(arms(kind),-size/2,-size/2)
      if(!quiet&&kind==='fire'&&scale*z.radius>26){
        for(let i=0;i<9;i++){
          const age=((z.total-z.left)*1.6+.6*i)%1
          const x=24*Math.cos(2.4*i),y=22*Math.sin(2.4*i)-age*10
          rect(g,age>.5?sky:gold,x,y,2,3)
        }
      }
    }
  }
  g.restore()
}
