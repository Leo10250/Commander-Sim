import type { Zone } from '../game/content'
import { clamp, type Side } from '../game/model'
import { breathFan } from '../game/skirmish'
import { STARFALL_RADIUS } from '../game/wilderness'
import { effectColor } from './playerColors'
import { canvas, rect, stamp, type Brush } from './art'

// Leave gaps in the outline and a clear centre for the units fighting on top.
const ink='#151936', gold='#ffc049', ivory='#fff8c6'
const enamel={k:ink,d:'#2144ac',b:'#437bff',s:'#83d9ff',g:gold,w:ivory}
function teamPaint(seat?:Side){
  const dye=effectColor(seat)
  return {...enamel,d:dye.dark,b:dye.base,s:dye.light}
}
const paints=[teamPaint(0),teamPaint(1),teamPaint()]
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

const tau=2*Math.PI
const dashes=[8,5]
// Dashes with a brass fuse stay distinct from the solid red warnings.
function outline(g:Brush,x:number,y:number,r:number,t:number,scale:number,sky:string){
  const pixel=Math.min(1/scale,r/11)
  g.save()
  g.translate(x,y)
  g.scale(pixel,pixel)
  g.setLineDash(dashes)
  g.beginPath()
  g.arc(0,0,r/pixel,0,tau)
  g.lineWidth=4
  g.strokeStyle=ink
  g.stroke()
  g.lineWidth=2
  g.strokeStyle=sky
  g.stroke()
  if(t>0){
    g.beginPath()
    for(let i=0;i<4;i++){
      const a=i*tau/4
      g.moveTo(r/pixel*Math.cos(a),r/pixel*Math.sin(a))
      g.arc(0,0,r/pixel,a,a+t*tau/4)
    }
    g.lineWidth=1.5
    g.strokeStyle=gold
    g.stroke()
  }
  g.restore()
}

// Equipment has already resolved. Use the friendly outline without a fuse.
export function allyPulse(g:Brush,r:number,tilt:number,seat?:Side){
  if(r<=0)return
  g.save()
  g.scale(1,tilt)
  g.globalAlpha*=.72
  outline(g,0,0,r,0,1,effectColor(seat).light)
  g.restore()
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
const icons:Record<SymbolKind,string[]>={
  trap:diamond,spell:star,sunwing:star,volley:arrow,dive:wing,meteor:star,
  fireDrake:flame,fire:flame,towerShot:rook,shell,titan:fist,troll:club,slam:hammer,
}
const arms=new Map<string,HTMLCanvasElement>()
function emblem(g:Brush,kind:SymbolKind,r:number,scale:number,dy:number,paint:typeof enamel){
  const key=kind+paint.b
  let image=arms.get(key)
  if(!image){
    const mark=icons[kind],tile=canvas(mark[0].length,mark.length)
    stamp(tile,mark,0,0,paint)
    arms.set(key,image=tile.canvas)
  }
  const size=Math.min(r*.34,16/scale)/Math.max(image.width,image.height)
  const w=image.width*size,h=image.height*size
  g.drawImage(image,-r-w/2,dy*h-h/2,w,h)
  g.scale(-1,1)
  g.drawImage(image,-r-w/2,dy*h-h/2,w,h)
}

const head=['kk.......','kwkk.....','kgwwkk...','.kggwwkk.','..kggggwk',
  '.kggwwkk.','kgwwkk...','kwkk.....','kk.......']

// Draw into a single scratch canvas so angled tracks have no seams.
let strip:Brush|undefined
function lane(g:Brush,z:Zone,t:number,scale:number,quiet:boolean,paint:typeof enamel){
  const {s:sky,d:cobalt,b:blue}=paint,wash=blue+'08'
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
    rect(b,ink,0,-1,n-3,2)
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
export function allyTell(g:Brush,z:Zone,scale:number,quiet:boolean,multiplayer=false){
  const paint=multiplayer?paints[z.captain??2]:enamel
  if(z.radius<=0)return
  const t=clamp(1-z.left/z.total,0,1)
  g.save()
  g.imageSmoothingEnabled=false
  if(z.kind==='charge'||z.kind==='beam'||z.kind==='bolt')lane(g,z,t,scale,quiet,paint)
  else{
    const kind=symbol(z)
    if(kind){
      const ongoing=kind==='fire'||kind==='trap'
      if(kind==='fireDrake'){
        const fan=breathFan(z)
        for(let i=1;i<fan.length;i++)outline(g,fan[i].x,fan[i].y,fan[i].radius,t,scale,paint.s)
      }
      outline(g,z.tx,z.ty,z.radius,ongoing?0:t,scale,paint.s)
      if(scale*z.radius>28){
        g.translate(z.tx,z.ty)
        emblem(g,kind,z.radius,scale,!quiet&&kind==='volley'?t-.5:0,paint)
      }
    }
  }
  g.restore()
}
