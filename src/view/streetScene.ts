import { canvas, oval, rect, type Brush } from './art'
import { type Street, type StreetActor } from '../game/street'
import { flag, homes, lamps, plot, streetSize, trees } from '../game/streetMap'
import { streetHome } from './streetHomes'
import { ink, landscape, line, stream } from './streetLand'
import { streetPerson } from './streetPeople'
import { post, tower } from './streetTower'
import { behindCover, revealBehind, streetDepth } from './streetDepth'

const {sin,cos,PI,round}=Math

function person(g:Brush,a:StreetActor,t:number) {
  const hero=a.role==='king'
  oval(g,'#32234064',a.x+2,a.y,hero?12:8,3)
  if(hero){
    for(let i=0;i<60;i++)rect(g,i%2?'#fff295':'#ed9231',a.x+cos(i*.105)*12,a.y+sin(i*.105)*4,2,1)
  }
  const action=a.swing>0?'strike':a.work?'hammer':a.walking?'walk':'idle'
  streetPerson(g,a.role,a.x,a.y,a.face,a.stride,action==='strike'?(.36-a.swing)*2:t+a.x*.002,action)
  if(hero){
    const y=round(a.y-43+sin(t*4))
    for(let i=0;i<=5;i++)rect(g,ink,a.x-5+i,y+i,11-2*i,2)
    for(let i=0;i<4;i++)rect(g,'#ffda4e',a.x-3+i,y+i+1,7-2*i,1)
  }
}

function particles(g:Brush,s:Street){
  for(const p of trees){
    if(p.kind!=='cherry')continue
    for(let j=0;j<8;j++){
      const d=(s.time*.2+j*.125)%1
      const u=p.x+sin(j*9)*26+d*20+sin(d*9)*7,v=p.y-42+d*54
      rect(g,'#d85280',u,v,2,1)
      rect(g,'#ffb6cc',u+1,v-1,2,1)
    }
  }
  for(const e of s.effects){
    const u=(s.time-e.start)/.7
    if(e.kind==='slash'){
      if(u>.45)continue
      const a=({up:-.5,down:.5,left:1,right:0}[s.hero.face]+u*1.5)*PI
      for(let i=0;i<20;i++){
        const t=a-i*.062
        rect(g,i>9?'#fff383ab':'#fffdeb',e.x+cos(t)*30,e.y-13+sin(t)*19,2,2)
      }
    }else for(let i=0;i<12;i++){
      const a=i*PI/6
      const r=e.kind==='stars'?47:e.kind==='dust'?33:11
      const x=e.x+r*(.3+.8*u)*cos(a),y=e.y+r*(.3+.8*u)*sin(a)*.6-11*u
      if(e.kind==='dust')oval(g,'#ffe3ab99',x,y,6-u*5,4-u*3)
      else if(u<.72){
        const k=e.kind==='stars'?3:1
        rect(g,'#ffd744',x-k,y,2*k+1,1)
        rect(g,'#fffcbb',x,y-k,1,2*k+1)
      }
    }
  }
  for(const shot of s.shots){
    const f=shot.time/shot.flight
    const dx=shot.target.x-shot.origin.x,dy=shot.target.y-10-shot.origin.y
    const x=shot.origin.x+dx*f,y=shot.origin.y+dy*f-67*f*(1-f)
    const len=Math.max(1,Math.hypot(dx,dy))
    const u=x-14*dx/len,v=y-14*(dy-67+134*f)/len
    line(g,ink,u,v,x,y,2)
    line(g,'#ffde8c',u,v,x,y)
    rect(g,'#fffedb',x,y,3,2)
    rect(g,'#e47f28',u,v,3,2)
  }
}

type Layer={depth:number;draw:(g:Brush)=>void}
export class StreetScene {
  land=landscape()
  cut=canvas(224,152)
  g=canvas(1,1)
  left=0
  top=0
  scale=2
  frame(s:Street,width:number,height:number,zoom:number,overview:boolean){
    // Native pixel units stay integral as the camera follows the player.
    const g=this.g,player=s.hero
    const fit=Math.floor(Math.min(width/385,height/270))
    this.scale=Math.max(width/streetSize.width,height/streetSize.height,overview?Math.max(1,Math.min(zoom,fit)):zoom)
    const w=Math.ceil(width/this.scale),h=Math.ceil(height/this.scale)
    if(g.canvas.width!==w||g.canvas.height!==h){
      g.canvas.width=w;g.canvas.height=h
      g.imageSmoothingEnabled=false
      g.canvas.style.width=w*this.scale+'px'
      g.canvas.style.height=h*this.scale+'px'
    }
    const focusX=overview?plot.x+56:player.x+Math.min(32,w*.07)
    const focusY=overview?plot.y-23:player.y-h*.06
    this.left=Math.max(0,Math.min(streetSize.width-w,round(focusX-w*.5)))
    this.top=Math.max(0,Math.min(streetSize.height-h,round(focusY-h*.5)))
    const x=this.left,y=this.top
    g.setTransform(1,0,0,1,-x,-y)
    g.drawImage(this.land.ground,0,0)
    stream(g,s.time)
    if(s.destination){
      const d=s.destination
      for(let i=0;i<24;i++){
        const a=i*PI/12+s.time
        rect(g,i%2?'#175046':'#aaffd4',d.x+cos(a)*8,d.y+sin(a)*4,2,2)
      }
    }
    const layers:Layer[]=[]
    const actors=[...s.locals,...s.foes]
    // Sort on the footprint, never the top edge of the sprite. A soft hole
    // affects only an overlapping foreground prop and never the entire street.
    const prop=(u:number,v:number,r:number,height:number,draw:Layer['draw'])=>{
      if(u+r<x||u-r>x+w||v<y-6||v-height>y+h)return
      const behind=behindCover(actors,u,v,r,height)
      layers.push({depth:streetDepth(v,true),draw:behind.length?()=>{
        const b=this.cut,ox=u-112,oy=v-140
        b.setTransform(1,0,0,1,-ox,-oy)
        b.clearRect(ox,oy,224,152)
        draw(b)
        revealBehind(b,behind,0,0)
        g.drawImage(b.canvas,ox,oy)
      }:draw})
    }
    for(const p of this.land.props){
      prop(p.x,p.y,p.ox,p.oy,b=>b.drawImage(p.art,p.x-p.ox,p.y-p.oy))
    }
    for(const home of homes){
      prop(home.x,home.y,home.w+12,home.kind==='hall'?125:93,b=>streetHome(b,home.kind,home.x,home.y,s.time))
    }
    for(const [u,v] of lamps)prop(u,v,9,35,b=>post(b,u,v,s.time))
    prop(flag.x,flag.y,16,67,b=>post(b,flag.x,flag.y,s.time,true))
    if(s.built)prop(plot.x,plot.y,38,135,b=>tower(b,s))
    else tower(g,s)
    for(const a of actors){
      layers.push({depth:streetDepth(a.y),draw:b=>person(b,a,s.time)})
    }
    layers.sort((a,b)=>a.depth-b.depth)
    for(const l of layers)l.draw(g)
    particles(g,s)
  }
}
