import { alliedZone } from './playerColors'
import { GROVE_RADIUS } from '../game/chronicle'
import { LEGEND_DURATION, LEGEND_RADIUS } from '../game/legendCombat'
import { dist2, TILT, type Frame, type Side, type Vec } from '../game/model'
import { affected } from '../game/skirmish'
import { SPRING_RADIUS, wildPlaces } from '../game/wilderness'
import { canvas, rect, stamp, type Brush } from './art'
import { groundRim } from './groundRing'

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
// The two healing sites share a quiet mint rim. Bake the crosses onto
// the approaches so a crowd at the well never hides both signs.
const gardens=new Map<number,HTMLCanvasElement>()
function garland(r:number){
  const saved=gardens.get(r)
  if(saved)return saved
  const b=Math.round(r*TILT), g=canvas(r*2+29,b*2+29)
  g.translate(r+14.5,b+14.5)
  g.save()
  g.scale(1,TILT)
  groundRim(g,r,1,'#104937','#62ffac','#0ddd8336')
  g.restore()
  g.scale(2,2)
  for(const side of [-1,1]){
    stamp(g,bloom,side*r/2-5,-5,leaf)
    stamp(g,bloom,-5,side*b/2-5,leaf)
  }
  gardens.set(r,g.canvas)
  return g.canvas
}

export function healingField(g:Brush,p:Vec,radius:number,tick:number,quiet:boolean){
  const rim=garland(radius)
  g.save()
  g.translate(p.x,p.y*TILT)
  g.imageSmoothingEnabled=false
  g.drawImage(rim,-rim.width/2,-rim.height/2)
  if(!quiet){
    const alpha=g.globalAlpha
    for(let i=0;i<8;i++){
      const a=Math.PI*(i+.5)/4, t=(tick/106+i*.39)%1
      const x=(radius-9)*Math.cos(a),y=(radius-9)*TILT*Math.sin(a)-t*10
      g.globalAlpha=alpha*Math.sin(Math.PI*t)
      rect(g,leaf.h,x-3,y-1,7,2)
      rect(g,leaf.w,x-1,y-3,2,7)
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
  return team.ward>0 || v.zones.some(z=>alliedZone(f,s,z)&&z.kind==='ward'&&affected(z,h)) ||
    (l?.id==='phoenix'&&l.cast>0&&f.tick-l.cast<60*LEGEND_DURATION.phoenix&&dist2(l,h)<=LEGEND_RADIUS.phoenix**2)
}

export function healingHere(f:Frame,s:Side){
  const v=f.basin!,h=f.heroes[s]
  const places=v.wilderness && wildPlaces(v)
  return (s===0&&v.journey?.history?.sites.some(a=>a.stage==='grove'&&dist2(a,h)<GROVE_RADIUS**2)) ||
    v.wilderness?.some((d,i)=>d.owner===s&&places?.[i]?.kind==='spring'&&dist2(places[i],h)<SPRING_RADIUS**2)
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
