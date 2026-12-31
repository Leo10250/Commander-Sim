import { GROVE_RADIUS } from '../game/chronicle'
import { LEGEND_DURATION, LEGEND_RADIUS } from '../game/legendCombat'
import { dist2, TILT, type Frame, type Side, type Vec } from '../game/model'
import { affected } from '../game/skirmish'
import { SPRING_RADIUS, wildPlaces } from '../game/wilderness'
import { canvas, oval, rect, stamp, type Brush } from './art'

const leaf={k:'#122f35',d:'#086842',g:'#1fc961',l:'#a3ff64',h:'#e8ffac',w:'#fffde7'}
const heart=[
  '.kkk.kkk.',
  'klhlklglk',
  'khllglggk',
  'klllgggdk',
  '.klgggdk.',
  '..kggdk..',
  '...kdk...',
  '....k....',
]
const bloom=[
  '....kkk....',
  '...kwhwk...',
  '...kwhwk...',
  '.kkkwhwkkk.',
  'kwwwwwwwwwk',
  'khhhhwhhhhk',
  'klllwhwlllk',
  '.kkkwhwkkk.',
  '...kwhwk...',
  '...klllk...',
  '....kkk....',
]
const sprout=['..ll...hl','..hgl.llg','...gglgd.','....dg...']
const gardens=new Map<number,HTMLCanvasElement>()
// Only two healing radii exist. Paint the stepped edge and the vine once.
function garland(r:number,b:number){
  const saved=gardens.get(r)
  if(saved)return saved
  const g=canvas(r*2+21,b*2+21)
  g.translate(r+10,b+10)
  oval(g,'#13a53548',0,0,r,b)
  oval(g,'#c3fe5520',0,0,r-5,b-5)
  for(let i=0;i<2;i++)for(let j=0;j<r*8;j++){
    const a=Math.PI*j/(4*r)
    const x=Math.cos(a)*r,y=Math.sin(a)*b
    if(!i)rect(g,leaf.k,x-1,y-1,4,4)
    else {
      rect(g,leaf.g,x,y,2,2)
      rect(g,leaf.l,x,y,2,1)
    }
  }
  for(let j=0;j<32;j++){
    const a=Math.PI*j/16
    const x=Math.round(Math.cos(a)*r),y=Math.round(Math.sin(a)*b)
    if(j%8===0){
      oval(g,leaf.k,x,y,8,8)
      oval(g,leaf.d,x,y,7,7)
      stamp(g,bloom,x-5,y-6,leaf)
    }else if(j%2===0){
      stamp(g,sprout,x-5,y-3,leaf)
      rect(g,leaf.h,x,y-4,2,2)
    }else rect(g,leaf.w,x,y,2,2)
  }
  gardens.set(r,g.canvas)
  return g.canvas
}

export function healingField(g:Brush,p:Vec,radius:number,tick:number,quiet:boolean){
  const r=Math.round(radius/2.5),b=Math.round(r*TILT)
  g.save()
  g.translate(Math.round(p.x),Math.round(p.y*TILT))
  g.scale(radius/r,radius*TILT/b)
  g.imageSmoothingEnabled=false
  g.drawImage(garland(r,b),-r-10.5,-b-10.5)
  const opacity=g.globalAlpha
  for(let i=0;i<10;i++){
    const a=Math.PI*(i+.5)/5, t=quiet?.45:(tick/106+i*.39)%1
    const x=r*.72*Math.cos(a), y=b*.77*Math.sin(a)-t*9
    g.globalAlpha=opacity*Math.sin(Math.PI*t)
    if(i%3===1)stamp(g,heart,x-4,y-4,leaf)
    else{
      rect(g,leaf.d,x-2,y-1,5,3);rect(g,leaf.d,x-1,y-2,3,5)
      rect(g,leaf.w,x-2,y,5,1);rect(g,leaf.w,x,y-2,1,5)
    }
  }
  g.restore()
}

export function healingBadge(g:Brush,x:number,y:number){
  g.save()
  g.translate(Math.round(x),Math.round(y))
  g.scale(2,2)
  stamp(g,heart,-5,-4,leaf)
  stamp(g,bloom,1,-10,leaf)
  g.restore()
}

export function protectedHere(f:Frame,s:Side){
  const v=f.basin!,team=v.teams[s],h=f.heroes[s],l=team.legend
  return team.ward>0 || v.zones.some(z=>z.owner===s&&z.kind==='ward'&&affected(z,h)) ||
    (l?.id==='phoenix'&&l.cast>0&&f.tick-l.cast<60*LEGEND_DURATION.phoenix&&dist2(l,h)<=LEGEND_RADIUS.phoenix**2)
}

export function healingHere(f:Frame,s:Side){
  const v=f.basin!,h=f.heroes[s]
  return (s===0&&v.journey?.history?.sites.some(a=>a.stage==='grove'&&dist2(a,h)<GROVE_RADIUS**2)) ||
    v.wilderness?.some((d,i)=>d.owner===s&&wildPlaces()[i].kind==='spring'&&dist2(wildPlaces()[i],h)<SPRING_RADIUS**2)
}

const gold={k:'#30213d',o:'#c06818',y:'#ffba29',l:'#fff075',w:'#fffce0'}
const haste=[
  '....k....','...kwk...','..kwlwk..','.kwlylwk.','kwlyoylwk',
  'klykkkylk','kyk...kyk','.k..k..k.','...kwk...','..kwlwk..',
  '.kwlylwk.','klykkkylk','kyk...kyk','.k.....k.',
]
export function rallyArrows(g:Brush,x:number,y:number,size:number){
  g.save()
  g.translate(Math.round(x),Math.round(y))
  g.scale(size,size)
  stamp(g,haste,-4,-7,gold)
  g.restore()
}
// The horn is a command. It has no ground boundary to stand inside.
export function rallyBurst(g:Brush,t:number,quiet:boolean){
  const travel=quiet?.55:Math.sqrt(t)
  g.globalAlpha=quiet?1:Math.min(1,3*(1-t))
  for(let i=0;i<12;i++){
    const a=(i+.5)*Math.PI/6,d=35+travel*130
    const x=Math.cos(a)*d, y=Math.sin(a)*d*TILT-18*travel
    if(i%2===0)rallyArrows(g,x,y,2)
    else if(!quiet){
      rect(g,gold.y,x-1,y-7,3,14);rect(g,gold.w,x-4,y-2,9,3)
    }
  }
}
