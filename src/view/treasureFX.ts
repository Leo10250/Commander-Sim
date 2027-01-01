import { visibility } from '../game/vision'
import { clamp, TILT, type Vec, type Frame, type Side } from '../game/model'
import type { Hoard, Magic } from '../game/treasures'
import type { Brush } from './art'
import { localSeat } from './playerColors'
import { allyPulse } from './allyTell'
import { itemArt, familiar, shine, light } from './treasureArt'

const full=Math.PI*2
const unit=(n:number)=>clamp(n,0,1)
const arch=(n:number)=>4*n*(1-n)
const star=(g:Brush,x:number,y:number,r:number,c:string)=>{
  g.fillStyle=c
  g.fillRect(x-r,y-1,2*r,3)
  g.fillRect(x-1,y-r,3,r*2)
  g.fillStyle='#fffde1'
  g.fillRect(x-2,y-2,4,4)
}

function unseal(g:Brush,gift:NonNullable<Hoard['latest']>,h:Vec,age:number,reduced:boolean){
  if(age<0 || age>=68)return
  // A distant company can also bring back a chest. Don't draw a trail
  // across the map when the find arrives from beyond the camera.
  const far=Math.hypot(gift.x-h.x,gift.y-h.y)>540
  const rise=reduced?1:1-(1-unit(age/25))**3, fly=unit((age-42)/26)**2
  const baseX=far?0:gift.x-h.x, baseY=far?0:(gift.y-h.y)*TILT
  for(const [i,id] of gift.items.entries()){
    g.save()
    const x=(baseX+(i-(gift.items.length-1)*.5)*65*rise)*(1-fly)
    const y=(baseY-91*rise)*(1-fly)-21-(reduced?0:18*arch(fly))
    g.translate(x,y)
    const color=shine(id)
    const bloom=unit(age/12)*(1-fly)
    g.globalAlpha=bloom
    const glow=g.createRadialGradient(0,0,7,0,0,53)
    glow.addColorStop(0,'#fffbd6')
    glow.addColorStop(.4,color+'c8')
    glow.addColorStop(1,color+'00')
    g.fillStyle=glow;g.fillRect(-53,-53,106,106)
    if(!reduced){
      for(let j=0;j<10;j++){
        const a=full*j/10+age*.024
        star(g,Math.cos(a)*(32+j%2*12),Math.sin(a)*(32+j%2*12),2+(age+j*9)%17*.32,light(id))
      }
    }
    const scale=.65+rise*1.22-fly
    g.scale(scale,scale)
    g.globalAlpha=unit((68-age)/8)
    itemArt(g,id)
    g.restore()
  }
}

// Each attack is painted from its simulation origin and the actual path
// or blast radius captured at contact. No fresh targeting in the renderer.
function cast(g:Brush,c:Magic,age:number,reduced:boolean,tilt:number,seat?:Side) {
  const {id,from,radius:r}=c, color=shine(id), pale=light(id)
  const span=id==='phoenix'||id==='gale'?48:id==='wasp'?14:r>60?31:21
  if(age>=span || age<0)return
  const t=age/span, wave=1-(1-t)**3
  const points=c.to.map(p=>({x:p.x-from.x,y:(p.y-from.y)*tilt}))
  g.globalAlpha=unit((1-t)*1.75)
  if(reduced){
    star(g,0,-16,8,color)
    for(const p of points)star(g,p.x,p.y-11,6,color)
    return
  }
  const stroke=(width:number,ink:string)=>{
    g.lineWidth=width;g.strokeStyle=ink;g.stroke()
  }
  const beam=()=>{
    stroke(9,color+'66');stroke(4,color);stroke(1.8,pale)
  }
  if(id==='sunfall'||id==='glacier'){
    for(const p of points){
      const length=Math.hypot(p.x,p.y)
      g.save()
      g.translate(0,-13);g.rotate(Math.atan2(p.y,p.x))
      g.translate(length*wave,0)
      const l=length*wave*(1-t)
      g.fillStyle=color+'80'
      g.beginPath();g.moveTo(-l,0);g.lineTo(0,-r*.4);g.lineTo(0,r*.4);g.fill()
      g.beginPath();g.moveTo(-l,0);g.lineTo(0,0);beam()
      if(id==='sunfall'){
        g.beginPath();g.moveTo(-19,-r);g.quadraticCurveTo(29,0,-19,r)
        g.quadraticCurveTo(12,0,-19,-r);g.fillStyle=pale;g.fill();beam()
      }else{
        g.beginPath();g.moveTo(15,0);g.lineTo(-6,-7);g.lineTo(-2,0);g.lineTo(-6,7)
        g.closePath();g.fillStyle=pale;g.fill();stroke(2,color)
      }
      g.restore()
    }
  }else if(id==='vein'){
    // A seam of amber thrusts up from the point of contact.
    let x=0,y=0
    for(const [i,p] of points.entries()){
      const u=unit(t*1.5-.083*i)
      if(!u)break
      g.beginPath();g.moveTo(x,y);g.lineTo((x+p.x)/2,(y+p.y)/2+7);g.lineTo(p.x,p.y);beam()
      x=p.x;y=p.y
      const h=arch(u)*(i===points.length-1?90:57)
      for(const s of [-1,1,0]){
        const a=x+s*17,top=a+s*19,height=h*(s?.6:1)
        g.fillStyle=s?'#ed782e':color
        g.beginPath();g.moveTo(a-12,y+7);g.lineTo(top,y-height);g.lineTo(a+14,y+7);g.closePath();g.fill()
        g.fillStyle=pale
        g.beginPath();g.moveTo(a-8,y);g.lineTo(top,y-height);g.lineTo(a+1,y);g.fill()
        star(g,top,y-height,6,pale)
      }
    }
  }else if(id==='conduit'){
    let prev={x:0,y:0}
    for(const p of points){
      g.beginPath();g.moveTo(prev.x,prev.y-12)
      for(let i=1;i<9;i++)g.lineTo(prev.x+(p.x-prev.x)*i/9+6*Math.sin(9*i+Math.floor(age/3)),
        prev.y+(p.y-prev.y)*i/9-12+9*Math.cos(i*4+Math.floor(age/3)))
      g.lineTo(p.x,p.y-12);beam()
      star(g,p.x,p.y-12,13*(1-t),pale)
      prev=p
    }
  }else if(id==='harvest'||id==='vortex'){
    const radius=r*(id==='vortex'?1-.8*wave:.56+.44*wave)
    for(let j=0;j<3;j++){
      const a=t*5+full*j/3
      g.beginPath();g.ellipse(0,-8,radius,radius*tilt,0,a,a+1.78);beam()
      star(g,Math.cos(a+1.78)*radius,Math.sin(a+1.78)*radius*tilt-8,8,color)
    }
    if(id==='harvest')for(const p of points)star(g,p.x*(1-t),p.y*(1-t)-15-30*arch(t),6,color)
  }else if(id==='gale'||id==='phoenix'){
    const size=(id==='phoenix'?106:68)*(.25+.75*wave)
    for(const d of [-1,1]){
      g.save();g.scale(d,1)
      for(let i=0;i<7;i++){
        const x=size*(1-i*.09), y=size*(.15*i-.52-.43*arch(t))
        g.fillStyle=i%2?color:pale
        g.beginPath();g.moveTo(4,-12);g.quadraticCurveTo(x*.45,y*.33-33,x,y)
        g.quadraticCurveTo(x*.6,y*.5+8,4,-12);g.fill()
        star(g,x,y,4,pale)
      }
      g.restore()
    }
    if(id==='phoenix'&&!c.enemy)allyPulse(g,r*wave,tilt,seat)
    else if(id==='phoenix'){
      g.beginPath();g.ellipse(0,0,r*wave,r*tilt*wave,0,0,full);beam()
    }
  }else if(id==='wasp'||id==='wisp'||id==='bat'||id==='moth'||id==='magpie'){
    const {x,y}=points[0], amount=id==='bat'?1-wave:wave
    const dy=y-12+53*tilt
    g.translate(0,-53*tilt)
    g.beginPath();g.moveTo(x*amount*.6,dy*amount*.6);g.lineTo(x*amount,dy*amount);beam()
    star(g,x*amount,dy*amount,8,color)
    if(id!=='wasp')star(g,x,dy,10*arch(t),pale)
  }else{
    const pulse=r*wave, fire=id==='caldera'||id==='fox'
    if(!fire&&id!=='drumling'){
      g.beginPath();g.ellipse(0,0,pulse,pulse*tilt,0,0,full);beam()
    }
    if(id==='mooncap'){
      for(let i=0;i<31;i++){
        const a=full*i/31,d=pulse*(i%2?.7:1)
        star(g,d*Math.cos(a),d*Math.sin(a)*tilt-72*t,4+(i%3),i%3?color:'#c198ff')
      }
    }else if(id==='grove'){
      for(const p of points)star(g,p.x,p.y-19-35*t,10,color)
    }else if(id==='drumling'){
      for(let j=1;j<3;j++){
        g.beginPath();g.ellipse(0,-10*j,pulse*j/3,pulse*j/3*tilt,0,0,full);stroke(2,pale)
      }
    }else{
      const count=fire?8:16, radius=fire?pulse*.82:pulse
      for(let j=0;j<count;j++){
        const angle=full*j/count+t*.25
        const x=Math.cos(angle)*radius,y=Math.sin(angle)*radius*tilt
        const height=arch(t)*(j%3===0?54:32)*(fire?.65:1)
        if(id==='tide'){
          g.beginPath();g.arc(x,y-height*.4,10,angle,angle+3.8);beam()
        }else if(id==='ghost'){
          star(g,x,y-height,6,pale)
          g.fillStyle=color+'75';g.fillRect(x-2,y-height,4,height)
        }else{
          const lean=(id==='thorn'?24:8)*Math.cos(angle)
          g.beginPath();g.moveTo(x-(fire?4:8),y);g.lineTo(x+lean,y-height);g.lineTo(x+(fire?4:7),y)
          g.fillStyle=fire?'#ffb534c9':color;g.fill()
          g.beginPath();g.moveTo(x,y);g.lineTo(x+lean,y-height*.7);stroke(3,pale)
          if(id!=='thorn')star(g,x+lean,y-height-15*t,fire?2:4,pale)
        }
      }
    }
    if(fire||id==='drumling')allyPulse(g,pulse,tilt,seat)
  }
}

export function gearFX(g:Brush,v:Pick<Hoard,'casts'|'worn'|'spores'>,h:Vec,tick:number,
  reduced:boolean,tilt:number,petX:number|undefined,visible:(point:Vec)=>boolean,seat?:Side){
  const pet=v.worn.familiar
  if(v.spores){
    const age=tick-v.spores.at
    g.save()
    g.translate(v.spores.x-h.x,(v.spores.y-h.y)*tilt)
    for(let i=0;i<7;i++){
      const a=i*full/7,u=reduced?1:unit((age-i*2)/20)
      const x=Math.round(67*Math.cos(a)),y=Math.round(49*Math.sin(a))
      g.fillStyle='#9f62f5'
      g.fillRect(x-3,y-19*u,7,19*u)
      g.fillStyle='#40ac9e'
      g.fillRect(x-13*u,y-20*u,26*u,6*u)
      g.fillStyle='#72ffb3'
      g.fillRect(x-9*u,y-24*u,18*u,7*u)
      star(g,x,y-24*u,reduced?3:2+age/14,'#eafebb')
    }
    g.restore()
  }
  for(const c of v.casts) {
    if(c.id==='phoenix'&&!visible(c.from))continue
    g.save()
    g.translate(c.from.x-h.x,(c.from.y-h.y)*tilt)
    cast(g,c,tick-c.at,reduced,tilt,seat)
    g.restore()
  }
  if(pet && petX!==undefined){
    const beat=reduced?0:tick*.21
    g.save()
    g.translate(petX+Math.sin(beat*.23)*5,-53*tilt+Math.sin(beat*.5)*4)
    g.scale(1.85,1.85)
    familiar(g,pet,beat)
    g.restore()
  }
}

export function treasureFX(g:Brush,f:Frame,screen:(p:Vec)=>Vec,z:number,reduced:boolean) {
  const v=f.basin!.journey!.hoard,h=f.heroes[0],team=f.basin!.teams[0]
  const ally=f.partner,pet=f.basin!.journey!.partnerWorn?.familiar
  if(pet && ally?.hp && !ally.back && ally.slot<0){
    const at=screen(ally)
    g.save()
    g.imageSmoothingEnabled=false
    g.translate(at.x,at.y);g.scale(z,z)
    gearFX(g,{worn:{familiar:pet},casts:[]},ally,f.tick,reduced,TILT,37,()=>true)
    g.restore()
  }
  if(!v.found.length)return
  const at=screen(h)
  g.save()
  g.imageSmoothingEnabled=false
  g.translate(at.x,at.y);g.scale(z,z)
  const petX=h.hp&&!h.back&&h.slot<0?(team.asset&&team.assetSlot<0?-55:-37):undefined
  gearFX(g,v,h,f.tick,reduced,TILT,petX,p=>visibility(f,0,p)===2,localSeat(f))
  if(v.latest)unseal(g,v.latest,h,f.tick-v.latest.at,reduced)
  g.restore()
}
