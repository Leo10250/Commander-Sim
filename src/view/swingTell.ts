import type { Weapon } from '../game/content'
import { clamp, PARRY, type Strike } from '../game/model'
import { canvas, rect, stamp, type Brush } from './art'

const ink='#31142c', red='#ff3929', hot='#fff5b5', gold='#ffca34'
const weapons={
  sword:['.....kk...........','.....kgkkkkkkkk...','kkkkkkgkwwwwwwwkk.',
    'kgssgggkwssssssswk','kkkkkkgkssssssskk.','.....kgkkkkkkkk...','.....kk...........'],
  axe:['.........kkkkk..','........kwwwskk.','.......kwsssssk.',
    '.......ksskgggkk','kkkkkkkkkkkggggk','kgssssggggkggrrk','kkkkkkkkkkkgggkk',
    '.......ksskgggkk','.......kwsssssk.','........kwwwskk.','.........kkkkk..'],
  hammer:['........kkkkkkk.','.......kwwwwwwsk','.......kskkksssk',
    'kkkkkkkkggrrgggk','kgssssgkggrwgggk','kkkkkkkkggrrgggk','.......kskkksssk',
    '.......ksssssssk','........kkkkkkk.'],
  spear:['............kk.....','...........kwwkk...','kkkkkkkkkkkwsswwkk.',
    'kgssssssggkgssssswk','kkkkkkkkkkkssssskk.','...........ksskk...','............kk.....'],
  shield:['.kkkkkkkkk.','kwwwwwwwwwk','kwggrwrrgsk','kwrrrwrrrsk','kwwwwwwwwsk',
    'kwrrrwrrrsk','.kwrrwrrsk.','.kgwrwrsgk.','..kkwwskk..','....ksk....','.....k.....'],
  dart:['kk.........kk....','kgrkk......kwkk..','.kggkkkkkkkkswwkk',
    '..kwwwwwwwwwwwwwwk','.kggkkkkkkkkssskk','kgrkk......kskk..','kk.........kk....'],
}
type Mark=keyof typeof weapons
type Shape={reach:number;arc:number;lane?:number}
type Move=Strike|'axe'
const metal=(flash:boolean,echo:boolean)=>({
  k:ink,r:'#e71b31',g:flash?hot:'#ff9533',w:'#fffce7',s:flash?gold:echo?'#da94ff':'#a6c1d7',
})

// Keep the dangerous area fixed. Two banks of teeth light from the sides
// and meet at the tip. A bash has square studs, a cut has a honed bevel.
const edges=new Map<string,HTMLCanvasElement>()
const radius=44, center=radius+2, size=center*2+1
function sector(spec:Shape,move:Move,beat:number,stroke:string,echo:boolean){
  const key=[spec.arc,spec.reach,move,beat,stroke,echo].join('/')
  const existing=edges.get(key)
  if(existing)return existing
  const g=canvas(size,size),half=spec.arc/2,side=Math.cos(half),slope=Math.sin(half)
  // Mirror strikes test the hero with a 12-unit contact allowance.
  const pad=echo?12*radius/(spec.reach+12):0
  function color(x:number,y:number){
    const d=Math.hypot(x,y), edge=radius-d, flank=(x-d*side+pad)/slope
    if(edge< -1.5 || flank< -1.5)return ''
    const angle=Math.min(1,Math.abs(Math.atan2(y,x))/half)
    const on=angle*12>=12-beat
    const face=on?stroke:red
    if(edge< -0.45 || flank< -.5)return ink
    if(flank<1.2)return x*x+y*y<(radius*beat/12)**2?stroke:red
    if(flank<2.1)return ink
    const steps=angle*Math.max(2,Math.round(half*5))
    const stud=steps%1<.38
    const bevel=move==='bash'?stud?7:3:move==='axe'?4+3*(steps%1):
      (move==='heavy'?6:3)*(1-.64*angle)
    if(edge<1)return face
    if(edge<bevel){
      if(move==='bash' && stud && edge>2 && edge<5)return hot
      if(steps%1<.095)return ink
      return on?stroke===gold?'#ffaf21':'#ff872c':echo?'#9c264d':'#b71b30'
    }
    if(edge<bevel+1.2)return ink
    if(move==='heavy'&&edge<bevel+3.1&&angle<.88)return on?stroke:'#ff6a34'
    return echo?'#bf103513':'#d10d2b10'
  }
  for(let y=-center;y<=center;y++){
    let last='',start=-center
    for(let x=-center;x<=center;x++){
      const next=color(x,y)
      if(last===next)continue
      if(last)rect(g,last,start+center,y+center,x-start,1)
      start=x
      last=next
    }
  }
  if(edges.size>=96)edges.delete(edges.keys().next().value!)
  edges.set(key,g.canvas)
  return g.canvas
}

// Bake the metal first so a rotated blade has no seams between pixels.
const emblems=new Map<string,HTMLCanvasElement>()
function emblem(g:Brush,key:Mark,x:number,y:number,scale:number,flash:boolean,echo:boolean){
  const id=key+(flash?'lit':echo?'glass':'iron')
  let sprite=emblems.get(id)
  if(!sprite){
    const glyph=weapons[key],b=canvas(Math.max(...glyph.map(row=>row.length)),glyph.length)
    stamp(b,glyph,0,0,metal(flash,echo))
    emblems.set(id,sprite=b.canvas)
  }
  g.save()
  g.imageSmoothingEnabled=false
  g.translate(x,y)
  g.scale(scale,scale)
  g.drawImage(sprite,-sprite.width/2,-sprite.height/2)
  g.restore()
}

// All blades strike along the entire lane at once. Keep their tips fixed
// and charge the fuller from the hilt. Leave real gaps between the lanes.
export function bladeLane(g:Brush,length:number,width:number,t:number,left:number,returnFire=false,mark:Mark='sword',duel=true){
  const flash=duel&&left<PARRY, steel=flash?gold:left<=.3?hot:'#ff9271'
  const progress=Math.round(length*clamp(t,0,1))
  rect(g,flash?'#ff9e2515':'#e10c3410',0,-width,length,2*width)
  for(const side of [-1,1]){
    const y=side*width
    rect(g,ink+'aa',0,y-1,length,3)
    rect(g,flash?gold:returnFire?'#ff8129':red,0,y,length,1)
  }
  rect(g,ink,0,-2,length,5)
  rect(g,returnFire?'#fd7437':red,0,-1,length,3)
  rect(g,steel,0,-1,progress,3)
  if(progress<length-4)rect(g,hot,progress,-3,3,7)
  rect(g,ink,length-3,-width,4,width*2)
  rect(g,steel,length-2,-width,2,width*2)
  emblem(g,mark,length-23,0,2,flash,duel)
}

// Caller has translated to the attacker, tilted the ground and rotated
// along the committed heading. Timers always use simulation time.
export function swingTell(g:Brush,spec:Shape,move:Move,progress:number,left:number,
  reduced:boolean,weapon?:Weapon,echo=false){
  const t=clamp(progress,0,1),flash=echo&&left<PARRY
  if(spec.lane){
    const pad=echo?12:0
    g.save()
    g.translate(-pad,0)
    bladeLane(g,spec.reach+2*pad,spec.lane+pad,t,left,false,move==='rush'?'sword':'dart',echo)
    g.restore()
    return
  }
  const stroke=flash?gold:left<=.3?hot:'#ff862a'
  const r=spec.reach+(echo?12:0),span=r*size/radius
  g.save()
  g.imageSmoothingEnabled=false
  g.drawImage(sector(spec,move,Math.min(12,Math.floor(t*13)),stroke,echo),-span/2,-span/2,span,span)
  const key=move==='bash'?'shield':move==='axe'||weapon==='axes'?'axe':
    weapon==='hammer'||weapon==='spear'?weapon:'sword'
  const d=r*(.78+(reduced?0:.035*t))
  const sizeIcon=Math.min(move==='light'?1.2:1.55,r/44)
  if(move==='bash'){
    // The target is usually right on the centreline. Keep the two
    // shields upright and clear of the target through either facing.
    for(const side of [-1,1]){
      g.save()
      g.rotate(side*spec.arc*.31)
      g.translate(d,0)
      const {a,c}=g.getTransform()
      g.rotate(Math.atan2(c,a))
      emblem(g,key,0,0,sizeIcon,flash,echo)
      g.restore()
    }
  }else{
    for(const sign of move==='heavy'?[1,-1]:[1]){
      g.save()
      g.rotate(sign*spec.arc*.29)
      emblem(g,key,d,0,sizeIcon,flash,echo)
      g.restore()
    }
  }
  g.restore()
}
