import { Texture, type Sprite } from 'pixi.js'
import type { NetworkTrip } from '../game/starNetwork'
import { canvas, oval, rect, type Brush } from './art'
import { draftHorse, teamPose, wagon } from './frontierPeople'
import { streetPerson } from './streetPeople'
import { line } from './streetLand'
import { streetView } from './moonwell'
import { networkCamera } from './starNetworkCamera'

const ink='#281a36', light='#fff6c5', gold='#ffbc43'
const cache=new Map<string,Texture>()
function spriteArt(key:string,paint:(g:Brush)=>void){
  let tex=cache.get(key)
  if(tex)return tex
  const g=canvas(72,64)
  g.translate(36,48)
  paint(g)
  tex=Texture.from(g.canvas)
  tex.source.scaleMode='nearest'
  cache.set(key,tex)
  return tex
}

export function ingot(g:Brush,x:number,y:number){
  rect(g,ink,x-7,y-5,15,6)
  rect(g,'#425477',x-6,y-4,13,4)
  rect(g,'#819fc0',x-5,y-4,9,4)
  rect(g,'#ceddec',x-5,y-5,10,2)
  rect(g,'#fffbde',x-5,y-5,5,1)
  rect(g,'#faaf47',x+1,y-4,2,4)
}
export function caseOfTools(g:Brush,x:number,y:number){
  rect(g,ink,x-5,y-10,12,11)
  rect(g,'#8f4933',x-4,y-9,10,9)
  for(let j=0;j<3;j++)rect(g,'#cb773d',x-4+4*j,y-9,2,9)
  line(g,'#ffce6d',x-3,y-2,x+3,y-8,2)
  for(const h of [-9,-2])rect(g,gold,x-4,y+h,10,1)
}

// Identical cargo marks travel with the actual cart in both camera modes.
function pennant(g:Brush,cargo:NetworkTrip['cargo']){
  for(let i=-10;i<=10;i++){
    const r=10-Math.abs(i)
    rect(g,ink,-r-1,i,3+r*2,1)
    rect(g,cargo==='teacher'?'#a2fcfa':gold,-r,i,1+r*2,1)
    if(r>=2)rect(g,'#202640',-r+2,i,2*r-3,1)
  }
  if(cargo==='steel')ingot(g,0,2)
  if(cargo==='kit')caseOfTools(g,-1,4)
  if(cargo==='teacher'){
    for(const side of [-1,1]){
      rect(g,'#946bea',side<0?-6:0,-4,7,9)
      rect(g,light,side<0?-5:1,-4,5,7)
      rect(g,'#cd954d',side<0?-4:2,-2,3,1)
      rect(g,'#cd954d',side<0?-4:2,0,3,1)
    }
  }
  if(cargo==='fruit'){
    oval(g,'#be3150',0,1,5,5)
    oval(g,'#ff7657',-1,0,4,3)
    rect(g,light,-3,-2,2,2)
    rect(g,'#a0eb69',0,-5,4,2)
  }
}

function bed(g:Brush,cargo:NetworkTrip['cargo'],stride:number,view:number){
  wagon(g,'trade',stride,view,cargo==='fruit',cargo==='teacher'?false:'porter')
  g.translate(view?0:-5,stride%4===2?-1:0)
  if(cargo==='teacher'){
    // The scholar sits behind the front panel, with the book on their lap.
    g.save()
    g.beginPath()
    g.rect(-18,-43,36,29)
    g.clip()
    streetPerson(g,'mage',0,-8,view===0?'right':view<0?'up':'down',0,0,'idle',3)
    g.restore()
    rect(g,ink,-10,-17,20,9)
    rect(g,'#7534a2',-9,-16,18,7)
    rect(g,'#ebc674',-9,-16,18,1)
    rect(g,'#93ffed',-1,-15,3,4)
  }else if(cargo==='steel'){
    for(let i=0;i<3;i++)ingot(g,(i%2)*2-1,-16-5*i)
  }else if(cargo==='kit'){
    caseOfTools(g,-3,-16)
    caseOfTools(g,3,-20)
  }
}

export function drawCargo(next:()=>Sprite,actors:Sprite[],trip:NetworkTrip,x:number,y:number,z:number,quiet:boolean){
  const scale=1.66*z, {cargo}=trip
  const {view,flip,stride,hx,hy,angle}=teamPose(trip.dir,trip.at/1.66,!quiet&&trip.status!=='waiting')
  const horse=spriteArt('horse'+view+'/'+stride,g=>draftHorse(g,stride,view))
  const coach=spriteArt(cargo+view+'/'+stride,g=>bed(g,cargo,stride,view))
  const place=(texture:Texture,dx:number,dy:number,depth:number,size=1)=>{
    const sp=next()
    sp.texture=texture
    sp.tint=0xffffff
    sp.alpha=1
    sp.position.set(Math.round(x+dx*scale),Math.round(y+dy*scale))
    sp.scale.set((flip?-1:1)*scale*size,scale*size)
    sp.zIndex=3000+Math.round(y+depth*scale)
    return sp
  }
  const pole=spriteArt('shaft',g=>{
    rect(g,ink,-24,-2,48,4)
    rect(g,'#d09254',-24,-1,48,1)
    rect(g,'#904e37',-24,0,48,1)
  })
  const shaft=place(pole,hx*.5,hy*.5-10,Math.min(hy,0)-1)
  shaft.scale.x=scale*Math.hypot(hx,hy)/48
  shaft.rotation=angle
  actors.push(place(coach,0,0,0),place(horse,hx,hy,hy))
  if(streetView.wide&&networkCamera.trip===trip.id)place(spriteArt('focus',g=>{
    oval(g,'#332344',0,0,25,8)
    oval(g,'#ffdf76',0,0,24,7)
    g.globalCompositeOperation='destination-out'
    oval(g,'#fff',0,0,21,5)
  }),0,0,-1)
  const mark=place(spriteArt(cargo,g=>pennant(g,cargo)),view<0?-22:0,cargo==='teacher'?-48:-43,10,.87)
  mark.scale.x=Math.abs(mark.scale.x)
  if(trip.status==='waiting'||trip.status==='danger')mark.tint=0xff8060
}
