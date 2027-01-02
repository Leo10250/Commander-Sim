import type { BashStyle, Weapon } from '../game/content'
import { clamp, type Fighter } from '../game/model'
import { strikeTiming } from './attackCue'
import { canvas, rect, stamp, type Brush } from './art'

const ink='#151936', blue='#437bff', sky='#83d9ff', gold='#ffc049', ivory='#fff8c6'
const steel={k:ink,b:blue,s:sky,g:gold,w:ivory}
const weapons={
  sword:['....kk...........', '....kgkkkkkkkk...', 'kkkkkgkwwwwwwwkk.',
    'kgbgggssssssssswk', 'kkkkkgkbbbbbbbkk.', '....kgkkkkkkkk...', '....kk...........'],
  greatsword:['.....kk.........','.....kgkkkkkkk..','.....kgkwwwwwwk.',
    'kkkkkgkssssssswk','kgbbgggggggggswk','kkkkkgkssssssswk','.....kgkbbbbbbk.',
    '.....kgkkkkkkk..','.....kk.........'],
  hammer:['........kkkkkkk','.......kgwwwwgk','.......kgsswsgk','kkkkkkkggssssgk',
    'kgbbggggggggggk','kkkkkkkggssssgk','.......kgssbsgk','.......kgbbbbgk','........kkkkkkk'],
  axes:['........kkkkk..','.......kwwwssk.','.......kwsssbk.','.......kssgggkk',
    'kkkkkkkkggggggk','kgbbgggggggggbk','kkkkkkkkggggggk','.......kssgggkk',
    '.......kwsssbk.','.......kwwwssk.','........kkkkk..'],
  spear:['...........kkkk....','...........kgwwkk..','kkkkkkkkkkkgsswwwkk',
    'kggbbbbbbggggsssswk','kkkkkkkkkkkgbbbsskk','...........kgbbkk..','...........kkkk....'],
  bow:['kk.........kk.....','kgkk.......kwkk...','.kggkkkkkkkwwwkk..',
    '..kgwwwwwwwwwwwwkk','.kggkkkkkkkssskk..','kgkk.......kbkk...','kk.........kk.....'],
}
const push=['kkk......','kwgkk....','kswwgkk..','.kbswwgk.','..kkbswgk',
  '.kbswwgk.','kswwgkk..','kwgkk....','kkk......']
const buckler=['..kkkkkkk....','.kgwwwwggkk..','kgwbbkksssgk.','kgsbbkwkbbgk.',
  'kgsbbkwwkbbgk','kgsbbkgwwksgk','kgsbbkwwkbbgk','kgsbbkwkbbgk.',
  'kgwbbkksssgk.','.kgggggggkk..','..kkkkkkk....']

// The bright side of the steel advances from the hilt to the point.
// The aim itself stays open so enemy warnings can show through it.
function lane(b:Brush,n:number,r:number,t:number,rush:boolean){
  const lit=Math.round(n*t)
  for(const sign of [-1,1]){
    b.save()
    b.scale(1,sign)
    for(let x=1;x<n;x+=10){
      const w=Math.min(n-x,7)
      rect(b,ink,x-1,r-2,w+2,4)
      rect(b,blue,x,r-1,w,2)
      rect(b,x<lit?gold:sky,x,r,w,1)
      if(x<lit)rect(b,ivory,x,r-1,Math.min(w,lit-x),1)
    }
    // Two gold-backed corner stops, at the actual end of travel.
    rect(b,ink,n-2,r-6,4,8)
    rect(b,gold,n-1,r-5,2,6)
    rect(b,ivory,n,r-5,1,5)
    b.restore()
  }
  if(rush){
    for(const f of [.35,.56,.77]){
      const x=Math.round(n*f)
      stamp(b,push,x-4,-4,x<lit?steel:{...steel,w:sky,g:blue})
    }
  }else{
    for(let x=18;x<n-24;x+=7){
      rect(b,ink,x-1,-1,5,3)
      rect(b,x<lit?gold:sky,x,0,3,1)
    }
    stamp(b,weapons.bow,n-20,-3,steel)
  }
}

function swing(b:Brush,r:number,half:number,t:number,weapon:Weapon){
  const steps=Math.ceil(r*half*1.4)
  for(const sign of [-1,1]){
    b.save()
    b.scale(1,sign)
    // The two runs of steel meet at the tip at the moment of release.
    for(const layer of [2,1,0]){
      for(let i=0;i<=steps;i++){
        const p=i/steps, a=half*p
        if((p*5)%1>.67 && p<.95)continue
        const lit=1-p<=t
        const c=layer===2?ink:layer===1?(lit?gold:blue):(lit?ivory:sky)
        rect(b,c,Math.cos(a)*r-layer,Math.sin(a)*r-layer,1+layer*2,1+layer*2)
      }
    }
    for(let i=0;i<3;i++){
      const d=r-(i+1)*7
      const x=Math.cos(half)*d,y=Math.sin(half)*d
      rect(b,ink,x-1,y-1,3,3)
      rect(b,sky,x,y,1,1)
    }
    const glyph=weapons[weapon]
    b.rotate(.59*half)
    stamp(b,glyph,r-glyph[0].length-5,-Math.floor(glyph.length/2),steel)
    b.restore()
  }
}

// Rasterize before rotating. A single sheet fits both the longest bow and
// the widest melee attack, with a two-pixel margin around the painted edge.
let sheet:Brush|undefined
export function playerAim(g:Brush,h:Fighter){
  if(h.act==='light'&&(h.back||h.weapon!=='bow'))return
  const timing=strikeTiming(h)
  if(!timing)return
  const {move,spec,left,total}=timing
  const t=clamp(1-left/total,0,1)
  const n=Math.round(spec.reach/2),r=spec.lane?Math.round(spec.lane/2):n
  const x=spec.lane?3:n+3,y=r+3,width=x+n+4,height=y*2+1
  const b=sheet??=canvas(192,168)
  b.clearRect(0,0,width,height)
  b.save()
  b.translate(x,y)
  if(spec.lane)lane(b,n,r,t,move==='rush')
  else swing(b,n,spec.arc/2,t,h.weapon??'sword')
  b.restore()
  g.save()
  g.imageSmoothingEnabled=false
  g.scale(spec.reach/n,(spec.lane||spec.reach)/r)
  g.drawImage(b.canvas,0,0,width,height,-x-.5,-y-.5,width,height)
  g.restore()
}

// Q has only a three-tick windup. Carry its braced, side-on shield
// through the hit so it reads even if one frame arrives after release.
export function playerBash(g:Brush,r:number,half:number,style:BashStyle,windup:boolean){
  const px=clamp(r/34,1,2.7)
  const count=style==='thrust'?4:style==='sweep'?10:8
  for(const sign of [-1,1]){
    g.save()
    g.scale(1,sign)
    for(let i=0;i<count;i++){
      const a=(i+.5)*half/count
      g.save()
      g.rotate(a)
      const width=r*half/count*.43
      g.fillStyle=ink
      g.fillRect(r-4*px,-width,5*px,2*width)
      g.fillStyle=blue
      g.fillRect(r-3*px,-width*.73,3*px,1.46*width)
      g.fillStyle=windup?sky:gold
      g.fillRect(r-px,-width*.73,px,1.46*width)
      g.fillStyle=ivory
      g.fillRect(r-2.8*px,-px/2,px,px)
      g.restore()
    }
    g.rotate(half)
    for(let i=2;i<5;i++){
      const d=r*i/6
      g.fillStyle=ink
      g.fillRect(d-px,-px,3*px,2*px)
      g.fillStyle=sky
      g.fillRect(d,-px/2,px,px)
    }
    g.restore()
  }
  for(const dir of style==='sweep'?[-1,1]:[0]){
    g.save()
    g.rotate(half*.5*dir)
    g.translate(r-5*px,0)
    g.scale(px,px)
    stamp(g,buckler,-13,-5,steel)
    if(style==='thrust')stamp(g,push,-23,-4,steel)
    g.restore()
  }
}
