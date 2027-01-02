import { Texture } from 'pixi.js'
import type { District, ReliefCart } from '../game/townMemory'
import type { FlagDesign } from '../game/flagDesign'
import type { WagonBanner } from './playerColors'
import { wagonClothTexture } from './playerWagon'
import { canvas, oval, rect, stamp, type Brush } from './art'
import type { Draw } from './frontierLife'
import { shaft, teamPose, wagonScale, type peopleAtlas } from './frontierPeople'
import { wheelTravel } from './frontierMotion'

type Sheet = ReturnType<typeof peopleAtlas>
type Kind = District['kind']
const ink='#211931', oak='#8c4435', wood='#ce753d', gold='#ffbf44', light='#fff7cc'
const teal='#128075', shade='#104054', jade='#23ba8f', mint='#99fad6'
const red='#a73648', rose='#f36a79', blush='#ffb093'
const colors={k:ink,b:oak,t:wood,y:gold,w:light,j:jade,m:mint,s:shade,g:teal,r:red,p:rose,h:blush}
const blossom=['..h..','.hph.','hpwph','.hph.','..h..']
const cross=['..ww..','..ww..','wwwwww','wwwwww','..ww..','..ww..']

function cottage(g:Brush,x:number,y:number,tall:boolean){
  const h=tall?22:16
  oval(g,'#21193164',x,y,16,5)
  rect(g,ink,x-13,y-h,27,h+1)
  rect(g,'#ffd999',x-11,y-h,23,h-1)
  for(const side of [-1,1]){
    rect(g,oak,x+side*10-1,y-h,3,h)
    const dx=x+side*6
    for(let top=y-10;top>y-h-3;top-=8){
      rect(g,ink,dx-2,top,5,7)
      rect(g,gold,dx-1,top+1,3,5)
      rect(g,light,dx-1,top+1,2,3)
      rect(g,oak,dx-2,top+3,5,1)
    }
  }
  rect(g,ink,x-3,y-11,7,12)
  rect(g,oak,x-2,y-10,5,10)
  rect(g,gold,x+1,y-6,1,2)
  rect(g,'#ffe79b',x-4,y,9,1)
  const roof=y-h
  rect(g,ink,x-11,roof-13,6,11)
  rect(g,oak,x-10,roof-12,4,9)
  rect(g,wood,x-11,roof-12,5,2)
  for(let i=0;i<5;i++){
    const top=roof-2*i,w=15-2*i
    rect(g,ink,x-w-1,top-3,2*w+3,6)
    rect(g,tall?red:oak,x-w,top-2,2*w+1,4)
    rect(g,tall?rose:wood,x-w,top-2,2*w+1,2)
    for(let dx=1-w;dx<w-2;dx+=4)rect(g,tall?blush:gold,x+dx,top-2,3,1)
  }
  rect(g,ink,x-7,roof-12,15,3)
  rect(g,gold,x-6,roof-11,13,1)
  stamp(g,['..kkk..','.kyyyk.','kywwwyk','kbwtwbk','kbwtwbk','kkkkkkk'],x-3,roof-7,colors)
}

function homes(g:Brush){
  cottage(g,-14,-8,true)
  cottage(g,14,1,false)
  // A green and a red tunic drying between the porches.
  for(const x of [-29,-4])shaft(g,x,6,0,-11,wood)
  rect(g,ink,-29,-4,26,1)
  for(const [x,c] of [[-26,teal],[-17,red]] as const)
    stamp(g,['kgggggk','ggggggg','gkgggkg','..ggg..','..www..','..kkk..'],x,-4,{...colors,g:c})
}

function tree(g:Brush,x:number,y:number){
  oval(g,'#21193148',x,y,12,3)
  rect(g,ink,x-2,y-14,5,15)
  rect(g,oak,x-1,y-13,3,13)
  rect(g,wood,x-1,y-12,1,11)
  for(const d of [-1,1])shaft(g,x,y-4,6*d,-7,wood)
  for(const [dx,dy,r] of [[-6,-14,7],[5,-15,8],[0,-22,9]]){
    oval(g,ink,x+dx,y+dy,r,r)
    oval(g,'#247248',x+dx,y+dy,r-1,r-1)
    oval(g,'#6fbf40',x+dx-1,y+dy-1,r-2,r-3)
    oval(g,'#c5e853',x+dx-2,y+dy-3,3,1)
    for(const sx of [-3,3]){
      oval(g,red,x+dx+sx,y+dy+2,2,2)
      oval(g,rose,x+dx+sx,y+dy+1,1,1)
      rect(g,light,x+dx+sx-1,y+dy+1,1,1)
    }
  }
}

function orchard(g:Brush){
  tree(g,0,-12)
  tree(g,-19,-1)
  tree(g,19,-1)
  for(const d of [-1,1]){
    const x=d*20
    rect(g,ink,x-13,0,27,6)
    for(const dy of [1,4])rect(g,wood,x-12,dy,25,1)
    for(const i of [-10,0,10]){
      rect(g,ink,x+i-2,-3,5,11)
      rect(g,wood,x+i-1,-2,3,9)
      rect(g,gold,x+i-1,-2,3,2)
    }
    stamp(g,blossom,x-8,-5,colors)
    stamp(g,blossom,x+3,-6,colors)
  }
  stamp(g,['..kjjjk...','krryrrrkk.','kyyyyyyyyk','ktbbbtbbtk','kttttttttk','kkkkkkkkkk'],-5,3,colors)
}

function sanctuary(g:Brush){
  // A pale cloister with a stained-glass dome, matching the lodge's
  // green seal while leaving a distinct silhouette at distant zooms.
  oval(g,'#21193155',0,0,34,7)
  rect(g,ink,-31,-23,63,24)
  rect(g,'#98b7b9',-30,-22,61,21)
  for(const d of [-1,1]){
    const x=d*21
    for(const dx of [-6,0,6]){
      rect(g,light,x+dx-2,-18,5,17)
      rect(g,shade,x+dx-1,-16,3,14)
      rect(g,mint,x+dx-1,-15,3,5)
      rect(g,gold,x+dx-2,-8,5,2)
    }
    for(let i=0;i<5;i++){
      rect(g,ink,x-13+i,-24-i*2,27-i*2,6)
      rect(g,teal,x-12+i,-23-i*2,25-i*2,4)
      rect(g,jade,x-12+i,-23-i*2,25-i*2,2)
    }
    rect(g,ink,x-9,-34,19,3)
    rect(g,gold,x-8,-33,17,1)
    for(const dx of [-4,4])stamp(g,blossom,x+dx-2,-4,colors)
  }
  rect(g,ink,-14,-35,29,38)
  rect(g,light,-12,-34,25,35)
  oval(g,shade,0,-12,8,8)
  rect(g,shade,-8,-12,17,14)
  rect(g,teal,-6,-12,13,13)
  rect(g,jade,-5,-12,10,1)
  rect(g,shade,0,-13,1,14)
  for(const x of [-11,10]){
    rect(g,'#c19a6e',x,-28,2,25)
    rect(g,gold,x-1,-18,4,2)
    rect(g,'#ffcf85',x-1,-5,4,5)
  }
  for(const x of [-1,2])rect(g,gold,x,-6,1,2)
  for(let i=0;i<3;i++){
    rect(g,shade,-9-i,1+i*2,19+2*i,3)
    rect(g,light,-9-i,1+i*2,19+2*i,1)
  }
  for(const [r,c] of [[15,ink],[13,teal],[11,jade]] as const)oval(g,c,0,-34,r,r)
  for(const d of [-1,1])shaft(g,d*7,-35,-d*5,-11,mint)
  rect(g,ink,-16,-36,33,5)
  rect(g,gold,-15,-35,31,3)
  oval(g,ink,0,-26,9,9)
  oval(g,gold,0,-26,8,8)
  oval(g,teal,0,-26,7,7)
  stamp(g,cross,-3,-29,colors)
  shaft(g,0,-48,0,-8,gold)
  stamp(g,cross,-3,-58,{w:gold})
}

function raising(g:Brush){
  for(const x of [-25,0,25]){
    shaft(g,x,4,0,-23,wood)
    if(x!==0)shaft(g,x,1,-x,-19,wood)
  }
  for(const y of [-20,-8]){
    rect(g,ink,-29,y,59,5)
    rect(g,wood,-28,y+1,57,3)
    rect(g,gold,-28,y+1,57,1)
    for(const x of [-25,0,25])rect(g,ink,x,y+2,1,1)
  }
  for(let i=0;i<3;i++){
    rect(g,ink,5+2*i,4-4*i,22,5)
    rect(g,wood,6+2*i,5-4*i,20,3)
    rect(g,gold,6+2*i,5-4*i,3,3)
  }
}

const sheet=new Map<string,Texture>()
function texture(key:string,paint:(g:Brush)=>void,size=84){
  let tex=sheet.get(key)
  if(!tex){
    const g=canvas(size,size)
    g.translate(size/2,size*.75)
    paint(g)
    tex=Texture.from(g.canvas)
    tex.source.scaleMode='nearest'
    sheet.set(key,tex)
  }
  return tex
}

const buildings={homes,orchard,sanctuary,raising}
function plot(g:Brush,kind:keyof typeof buildings){
  oval(g,'#9a623788',0,3,38,12)
  oval(g,'#edb864c8',0,1,38,12)
  buildings[kind](g)
}

const portraits=new Map<Kind,string>()
export function districtPortrait(kind:Kind){
  let image=portraits.get(kind)
  if(!image){
    const g=canvas(84,84)
    g.translate(42,63)
    plot(g,kind)
    image='<img alt="" src="'+g.canvas.toDataURL()+'">'
    portraits.set(kind,image)
  }
  return image
}

export function drawDistrict(d:District,tick:number,x:number,y:number,z:number,active:boolean,
  quiet:boolean,a:Sheet,draw:Draw){
  const kind=d.done===undefined?'raising':d.kind
  draw(texture(kind,g=>plot(g,kind)),x,y,2*z)
  if(!active||z<.47)return
  const t=quiet?0:tick,beat=Math.floor(t/6)%8
  if(kind==='raising'){
    draw(a.actor('smith','work',beat),x-26*z,y+11*z,z)
    if(beat>3)draw(a.chip,x-12*z,y+(beat-6)**2*z,z)
    return
  }
  if(kind==='homes'){
    draw(a.actor('baker','greet',beat),x+23*z,y+16*z,z)
    if(!quiet)for(let i=0;i<3;i++){
      const phase=((t+52*i)%156)/156
      draw(texture('smoke',g=>oval(g,'#fff1d3',0,-2,3,3),16),x+(phase*14-45)*z,
        y-(86+phase*23)*z,z*(1+phase),.66*(1-phase))
    }
  }else if(kind==='orchard'){
    const trip=t%300,turn=trip>150
    const u=Math.min(1,Math.min(trip,300-trip)/115)
    draw(a.actor('farmer',u===1?'work':turn?'loaded':'walk',beat),
      x+(u*104-52)*z,y+(21-7*u)*z,z,1,turn&&u<1)
    if(!quiet&&u===1)draw(a.fruit,x+63*z,y+(-15+(trip-115)*.85)*z,z)
  }else{
    for(const side of [-1,1]){
      const step=t%204
      const u=Math.min(1,Math.min(step,204-step)/78)
      draw(a.actor(side===1?'grocer':'porter',u===1?'greet':'walk',beat),
        x+side*(58-44*u)*z,y+20*z,z,1,(side===1)===(step<125))
    }
    if(!quiet)for(const side of [-1,1]){
      const u=(t+side*30+60)%120/120
      draw(a.spark,x+(side*19+Math.sin(u*6)*8)*z,y-(52+u*48)*z,1.5*z,Math.sin(u*Math.PI))
    }
  }
}

// Keep the relief wagon on the same gait and axle clock as regular trade.
export function drawRelief(cart:ReliefCart,x:number,y:number,z:number,quiet:boolean,a:Sheet,draw:Draw,seat?:WagonBanner,flag?:FlagDesign){
  const travel=wheelTravel(cart)??0
  const {view,flip,stride,angle,hx,hy}=teamPose(cart.dir,travel/wagonScale,!quiet)
  const scale=z*wagonScale,team=a.teams[view+1]
  draw(a.shaft,x+hx*scale*.5,y+(hy*.5-10)*scale,scale,1,false,angle,Math.hypot(hx,hy)*scale/48)
  const cargo=()=>{
    draw(team.empty[stride],x,y,scale,1,flip)
    draw(texture((seat===undefined?'medic':'coveredMedic')+view,g=>{
      if(seat!==undefined&&view){
        g.translate(-3,0)
        g.scale(.66,1)
      }
      const cx=view?-3:-5
      rect(g,ink,cx-10,-23,21,11)
      oval(g,ink,cx,-23,10,9)
      oval(g,teal,cx,-23,9,8)
      rect(g,teal,cx-9,-23,19,10)
      oval(g,jade,cx,-23,7,7)
      rect(g,mint,cx-4,-29,9,1)
      for(const dx of [-7,7]){
        rect(g,shade,cx+dx-1,-24,3,9)
        rect(g,gold,cx+dx,-25,1,10)
      }
      rect(g,gold,cx-9,-15,19,2)
      stamp(g,cross,cx-3,-26,colors)
      if(seat!==undefined)return
      shaft(g,cx-3,-32,0,-7,gold)
      rect(g,ink,cx-12,-42,11,9)
      rect(g,teal,cx-11,-41,9,7)
      stamp(g,cross,cx-10,-41,colors)
    },64),x,y-(stride%4===2?scale:0),scale,1,flip)
    if(seat!==undefined)draw(wagonClothTexture(seat,view,'tall',flag,flip),x,y-(stride%4===2?scale:0),scale,1,flip)
  }
  if(hy>=0)cargo()
  draw(team.horse[stride],x+hx*scale,y+hy*scale,scale,1,flip)
  if(hy<0)cargo()
}
