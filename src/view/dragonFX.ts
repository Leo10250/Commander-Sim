import { clamp, TILT, type Frame, type Vec } from '../game/model'
import type { SkyCue } from '../game/dragonFlight'
import { dragonMuzzle } from './dragonPose'
import { CELL, visibility } from '../game/vision'
import { canvas, rect, stamp, type Brush } from './art'
import { diveTell } from './diveTell'

const ink='#2a1b36', frost='#f5ffff', sun='#fff3bd'
const unit=(a:number)=>clamp(a,0,1)
const mix=(a:number,b:number,k:number)=>a+(b-a)*k
const tau=Math.PI*2
type Fire=typeof blood
const blood={rim:'#8a2742',edge:'#db3032',mid:'#ff6728',hot:'#ffbf2d',white:'#ffffbe',light:'#ff681a'}
const dawn={rim:'#3e347b',edge:'#3969d7',mid:'#0abcdb',hot:'#8bfff1',white:'#ffffde',light:'#1eeeef'}

// A small, fixed atlas shared by the breath and the burning ground. Successive
// pixels farther up the flame trail the base, curl, then detach into embers.
const flames=new Map<number,HTMLCanvasElement>()
function tongue(p:Fire,frame:number) {
  const key=frame+(p===blood?0:8)
  const ready=flames.get(key)
  if(ready)return ready
  const g=canvas(24,32)
  const phase=frame*tau/8
  for(const [x,plume] of [[-5,13],[6,17],[0,26]]) {
    const h=Math.round(plume+3*Math.cos(phase+x))
    for(let y=0;y<h;y++){
      const t=y/h, k=phase-y*.32+x
      const bend=Math.round(x+12+t*(3+4*Math.sin(k)))
      const w=1+Math.floor((x?4:6)*(1-t)*(1+.26*Math.cos(k)))
      if(t>.82 && Math.sin(k)<-.4)continue
      rect(g,p.edge,bend-w,30-y,2*w+1,1)
      if(w>1)rect(g,p.mid,bend-w+1,30-y,2*w-1,1)
      if(t<.73&&w>2)rect(g,p.hot,bend-w+2,30-y,2*w-3,1)
      if(!x&&t<.42)rect(g,p.white,bend-w+3,30-y,2*w-5,1)
    }
  }
  flames.set(key,g.canvas)
  return g.canvas
}

function glow(g:Brush,p:Fire,x:number,y:number,r:number,alpha:number){
  if(r<2)return
  g.save()
  g.globalAlpha*=alpha
  const glow=g.createRadialGradient(x,y,0,x,y,r)
  glow.addColorStop(0,p.white)
  glow.addColorStop(.31,p.light+'a6')
  glow.addColorStop(1,p.light+'00')
  g.fillStyle=glow
  g.fillRect(x-r,y-r,2*r,2*r)
  g.restore()
}

function glint(g:Brush,x:number,y:number,r:number,color:string){
  rect(g,color,x-r,y-1,r*2,3)
  rect(g,color,x-1,y-r,3,r*2)
  rect(g,frost,x-2,y-2,4,4)
}

// A jet of fire broken into turbulent, overlapping plumes. Draw the glowing
// core last so it stays connected to the jaws as the dragon banks.
function jet(g:Brush,p:Fire,jaw:Vec,tip:Vec,clock:number,force:number){
  const dx=tip.x-jaw.x,dy=tip.y-jaw.y,d=Math.max(1,Math.hypot(dx,dy))
  const count=clamp(Math.ceil(d/4),18,90),beat=clock*.26
  const width=(u:number)=>force*(6+u*13)*(1+.22*Math.sin(20*u-beat)+.1*Math.sin(41*u-beat*2))
  glow(g,p,jaw.x,jaw.y,46,1)
  for(const [layer,color] of [p.edge,p.mid,p.hot,p.white].entries()){
    g.fillStyle=color
    for(let i=0;i<=count;i++){
      const u=i/count,k=beat-u*14,w=width(u)*(1-.26*layer)
      const drift=force*Math.sin(Math.PI*u)*(5*Math.sin(k)+2*Math.cos(2*k))
      const x=jaw.x+dx*u-dy/d*drift,y=jaw.y+dy*u+dx/d*drift-18*Math.sin(Math.PI*u)
      g.fillRect(Math.round(x-w),Math.round(y-w),Math.ceil(2*w),Math.ceil(2*w))
    }
  }
  for(let i=0;i<17;i++){
    const t=(i*.618+clock*.039)%1,side=i%2?1:-1
    const distance=side*width(t)*(1.1+.55*Math.cos(i*7))
    const x=jaw.x+t*dx-dy/d*distance,y=jaw.y+t*dy+dx/d*distance-18*Math.sin(Math.PI*t)
    const h=force*(7+t*17)
    if(i%3===0)g.drawImage(tongue(p,(clock+i)&7),x-h*.35,y-h,h*.7,h)
    else rect(g,i%3===1?p.hot:p.white,x,y,3,4)
  }
}

function kindle(g:Brush,p:Fire,x:number,y:number,t:number,clock:number) {
  glow(g,p,x,y,23+56*t,.8*t)
  for(let i=0;i<13;i++){
    const u=(clock/25+i*.618)%1,r=4+u*u*(22+t*23)
    const a=i*2.4+u*.88
    rect(g,i%2?p.hot:p.white,x+Math.cos(a)*r,y+Math.sin(a)*r,2+i%3,2+i%3)
  }
  glint(g,x,y,5+12*t,p.hot)
}

// A strafe burns a moving disc. The two fans swing a row of smaller discs,
// including the reach beyond either end of the arc. Match the samples in
// Vesper.act and aerie.pass so the back of the dragon stays a real escape.
const fronts=new Map<string,{tile:HTMLCanvasElement;pixel:number;x:number;y:number}>()
function fireFront(c:SkyCue,span:number,age:number){
  const lane=c.kind==='strafe',tail=c.kind==='tail'
  const queen=c.kind==='sweep'&&c.radius===275
  const pad=lane?c.radius:tail?27:queen?40:39
  const first=queen?41:25,spacing=queen?58:28
  const last=first+Math.floor((c.radius-first)/spacing)*spacing
  const half=tail?Math.PI/2:Math.PI/3
  const t=unit((age-c.wind)/c.live),wind=unit(age/c.wind)
  const beat=Math.floor(wind*16),hot=c.wind-age<=18
  const key=[c.kind,c.radius,lane?span:0,beat,hot,t].join('/')
  const saved=fronts.get(key)
  if(saved)return saved
  const pixel=lane?3:tail?2:4
  const left=Math.ceil(pad/pixel)+2
  const top=Math.ceil((lane?pad:last+pad)/pixel)+2
  const width=left+Math.ceil((lane?span+pad:last+pad)/pixel)+3
  const b=canvas(width,2*top+1)
  const start=(t*2-1)*half
  const x0=Math.cos(start),y0=Math.sin(start),x1=Math.cos(half),y1=Math.sin(half)
  function color(x:number,y:number){
    let d:number,u:number
    if(lane){
      d=Math.hypot(x-clamp(x,t*span,span),y)
      u=unit(x/Math.max(1,span))
    }else{
      const a=Math.atan2(y,x),p=x*x0+y*y0,q=x*x1+y*y1
      const inside=a>=start&&a<=half
      const reach=inside?Math.hypot(x,y):Math.max(p,q)
      // Adjacent burns overlap. Only the outside of their union gets ink.
      if(inside&&reach>=first&&reach<=last)return ''
      const r=clamp(first+Math.round((reach-first)/spacing)*spacing,first,last)
      d=Math.sqrt(Math.max(0,x*x+y*y+r*r-2*r*reach))
      u=inside?(a/half+1)*.5:p>q?t:1
    }
    const edge=(pad-d)/pixel
    if(edge< -1.5)return ''
    if(edge<-.5)return ink
    const lit=u<=beat/16
    if(edge<.5)return '#ff3824'
    if(edge<1.5)return lit?(hot?blood.white:blood.hot):blood.rim
    if(edge<2.5)return ink
    return ''
  }
  for(let j=0;j<b.canvas.height;j++){
    let prev='',at=0
    for(let i=0;i<width;i++){
      const next=color((i-left)*pixel,(j-top)*pixel)
      if(next===prev)continue
      if(prev)rect(b,prev,at,j,i-at,1)
      at=i;prev=next
    }
  }
  const image={tile:b.canvas,pixel,x:-left-.5,y:-top-.5}
  if(fronts.size>=32)fronts.delete(fronts.keys().next().value!)
  fronts.set(key,image)
  return image
}

function dragonWarning(g:Brush,c:SkyCue,d:Vec,age:number,z:number,quiet:boolean){
  g.save()
  g.scale(1,TILT)
  if(c.kind==='fall'){
    // The descent is still dodgeable. Its slam comes at touchdown.
    const total=c.wind+c.live
    diveTell(g,{...c,x:0,y:0,tx:d.x,ty:d.y,kind:'dive',owner:-1,
      total:total/60,left:(total-age)/60},z,quiet)
  }else{
    const span=Math.hypot(d.x,d.y)
    const {tile,pixel,x,y}=fireFront(c,span,age)
    g.rotate(Math.atan2(d.y,d.x))
    g.drawImage(tile,x*pixel,y*pixel,tile.width*pixel,tile.height*pixel)
    const tail=c.kind==='tail',lane=c.kind==='strafe',half=tail?Math.PI/2:Math.PI/3
    const count=lane?Math.max(1,Math.floor(span/90)):tail?5:7
    const hot=c.wind-age<=18
    for(let i=0;i<count;i++){
      const u=(i+.5)/count
      if(u<(age-c.wind)/c.live)continue
      g.save()
      if(lane)g.translate(u*span,0)
      else{
        g.rotate((2*u-1)*half)
        g.translate(c.radius*(tail ? .81 : .87),0)
        g.rotate(Math.PI/2)
      }
      // The bright bevel faces the direction of travel. Tail scales
      // are plated in silver, while fire leaves little tongues of coals.
      for(const side of lane?[-1,1]:[0]){
        const y=side*(c.radius-22)
        g.save()
        g.translate(0,y)
        g.scale(1.6,1.6)
        stamp(g,['kk.......','kwkk.....','kggwkk...','.kkggwkk.','...kkggwk',
          '.kkggwkk.','kggwkk...','kwkk.....','kk.......'],-4,-4,
          {k:ink,w:hot?frost:sun,g:tail?'#bdb3c8':blood.mid})
        g.restore()
      }
      if(!tail&&!lane&&i%2)g.drawImage(tongue(blood,quiet?0:(age+i)&7),-12,7,24,32)
      g.restore()
    }
  }
  g.restore()
}

// Committed path telegraph. Two narrow rows of coals show the actual edges,
// while the central shadow races down the lane toward the impact point.
function pass(g:Brush,p:Fire,d:Vec,r:number,t:number,dive:boolean,quiet:boolean){
  const span=Math.hypot(d.x,d.y)
  if(span<1)return
  g.save()
  g.scale(1,TILT)
  g.rotate(Math.atan2(d.y,d.x))
  const color=p===blood?'#ff7443':'#53ffff'
  if(dive){
    g.translate(span,0)
    for(let i=0;i<4;i++){
      g.rotate(Math.PI/2)
      for(let j=0;j<8;j++){
        const y=(j-4)*5,x=Math.sqrt(Math.max(0,r*r-y*y))
        rect(g,ink,x-3,y-3,6,6)
        rect(g,j===4?sun:color,x-2,y-2,4,5)
      }
    }
    g.translate(-span,0)
  }else if(p===blood){
    if(!quiet)for(const side of [-1,1])glint(g,span*t,side*r,6,sun)
  }else {
    for(const side of [-1,1])for(let x=0;x<span;x+=15){
      const y=r*side
      rect(g,ink+'cc',x,y-2,10,5)
      rect(g,quiet||x/span<t?color:sun,x+1,y-1,8,3)
      if(!quiet&&Math.abs(x/span-t)<.04)glint(g,x,y,6,sun)
    }
  }
  const at=quiet?span*.67:span*t
  g.translate(at,0)
  // Project the approaching wings onto the terrain.
  g.globalAlpha*=.16
  const s=clamp(r/33,.84,1.65)*(quiet?1:1+.13*Math.sin(t*5))
  g.scale(s*2,s*2)
  for(const side of [-1,1]){
    g.save()
    g.scale(1,side)
    stamp(g,[
      '###########################',
      '......############....####.',
      '.........########.##..##...',
      '........##.#####.##........',
      '...........######..........',
      '...........######..........',
      '..........#######..........',
      '.........#######...........',
      '..........######...........',
      '..........######...........',
      '.........######............',
      '........######.............',
      '......#######..............',
      '.......#####...............',
      '.......####................',
      '......###..................',
      '....###....................',
    ],-13,0,{'#':'#190e2d'})
    g.restore()
  }
  g.restore()
}

function strafed(g:Brush,p:Fire,d:Vec,r:number,t:number,after:number,clock:number,quiet:boolean) {
  const dx=d.x,dy=d.y*TILT,length=Math.hypot(d.x,d.y)||1
  const px=-d.y/length,py=d.x/length*TILT
  g.save()
  g.globalAlpha*=Math.min(1,(1-after)*2.2)
  const count=clamp(Math.ceil(length/7),8,65)
  // Leave a broken ribbon of scorched turf. Each clump stays fixed to
  // the ground as the head of the pass moves on.
  g.beginPath()
  for(let i=0;i<=count*t;i++){
    const u=i/count
    for(const side of [-1,1]){
      const spread=r*(.54+.26*Math.sin(i*3.4+side*2))
      const x=dx*u+px*spread*side,y=dy*u+py*spread*side
      g.moveTo(x+.36*r,y)
      g.ellipse(x,y,r*.36,r*.24,0,0,tau)
    }
  }
  g.fillStyle=ink+'1c'
  g.fill()
  for(let i=0;i<=count*t;i++){
    const u=i/count,side=Math.sin(i*2.4),flicker=(clock+3*i)&7
    const off=side*r*.7
    const x=dx*u+px*off,y=dy*u+py*off
    const front=quiet?.4:unit(1-(t-u)*4-after*3)
    const heat=1-.43*after
    const h=(20+8*Math.sin(i*7)+front*27)*heat
    rect(g,p.edge,x-9,y-3,18,4)
    rect(g,p.hot,x-5,y-2,10,2)
    g.drawImage(tongue(p,flicker),Math.round(x-h*.36),Math.round(y-h),Math.round(h*.72),Math.round(h))
    if(!quiet){
      const life=((clock+13*i)%29)/29
      rect(g,i%2?p.hot:p.mid,x+life*10,y-6-life*43,3,4)
    }
  }
  g.restore()
}

function smokeBurst(g:Brush,p:Fire,at:Vec,r:number,t:number,clock:number,quiet:boolean) {
  g.save()
  g.translate(at.x,at.y)
  g.globalAlpha*=unit((1-t)*2.2)
  glow(g,p,0,-12,r*1.35,.87)
  const scatter=quiet?.83:1-(1-t)**4
  for(let i=0;i<22;i++){
    const a=i*2.4,d=r*(.22+.78*Math.sqrt(i/22))*scatter
    const x=Math.cos(a)*d,y=Math.sin(a)*d*TILT
    const h=(.74+.23*Math.sin(i*5))*clamp(r,26,86)*(quiet?.55:1-.61*t)
    g.drawImage(tongue(p,(clock+3*i)&7),Math.round(x-h*.35),Math.round(y-h),Math.round(h*.7),Math.round(h))
    if(!quiet){
      const alt=4*t*(1-t)*(27+i%5*9)
      rect(g,i%2?p.hot:sun,x*1.17,y*1.17-alt,4,4)
    }
  }
  g.restore()
}

function gust(g:Brush,p:Fire,r:number,t:number,heavy:boolean,quiet:boolean){
  const color=heavy?p.hot:'#ddfbff'
  g.save()
  g.globalAlpha*=unit((1-t)*3)
  const spread=quiet?.88:1-(1-t)**3
  for(let i=0;i<7;i++){
    const a=i*tau/7
    for(let j=0;j<17;j++){
      const angle=a+j*.041+(quiet?0:t*.56)
      const k=Math.sin(j*Math.PI/17)
      const radius=r*spread*(1-.09*k)
      const x=Math.cos(angle)*radius,y=Math.sin(angle)*radius*TILT
      const w=1+6*k
      rect(g,heavy?'#703845b0':'#29507674',x-w/2,y+2,w+1,w)
      rect(g,color,x-w/2,y-w/2,w,w)
      if(j<10)rect(g,frost,x-w/2,y-w/2,w,2)
    }
    if(quiet)continue
    for(let j=0;j<5;j++){
      const angle=a+.16*j
      const dist=r*(.5+((i*17+j*13)%9)/14)*spread
      const x=Math.cos(angle)*dist, y=Math.sin(angle)*dist*TILT
      const altitude=4*t*(1-t)*(11+((i*3+j*7)%5)*9)
      const size=5+(i*j%4)
      rect(g,ink+'50',x-size*.5,y,size+1,3)
      rect(g,heavy?'#815044':'#938063',x-size*.5,y-altitude,size,size*.85)
      rect(g,heavy?'#e49668':'#ffe8a1',x-size*.5,y-altitude,size,2)
    }
  }
  g.restore()
}

function streamers(g:Brush,p:Fire,d:Vec,t:number,height:number,rescue:boolean){
  const len=Math.hypot(d.x,d.y)
  if(len<1)return
  const n=Math.min(.57,87/len)
  for(const side of [-1,1])for(let i=0;i<18;i++){
    const u=t-i*n/18
    if(u<0)break
    const width=side*(17+i*.82+Math.sin(i*.33+t*9)*3)
    const x=d.x*u-width*d.y/len,y=(d.y*u+width*d.x/len)*TILT-height*4*u*(1-u)
    const w=i<5?5:i<11?3:2
    rect(g,i<5?p.white:i<11?p.hot:p.mid,x,y,w,w)
    if(rescue&&i%6===0)glint(g,x,y-8,5,p.white)
  }
}

// Overlap the two wing trails as a boosted rider crosses from one
// segment into the next. Unlike a snatch, boost holds its altitude.
function slipstream(g:Brush,d:Vec,t:number,fade:number) {
  const length=Math.hypot(d.x,d.y)
  if(!length)return
  g.globalAlpha*=1-fade
  for(const side of [-1,1])for(let i=0;i<38*t;i++){
    const u=i/38, lag=t-u
    const w=side*(34+11*lag+4*Math.sin(5*lag))
    const x=d.x*u-w*d.y/length,y=(d.y*u+w*d.x/length)*TILT-88
    rect(g,lag>.34?'#54cee8':'#c4fffb',x-2,y-2,6-3*lag,5-3*lag)
    if(i%6===0)rect(g,sun,x-7,y-5+Math.sin(i*2.5)*8,3,3)
  }
}

function fan(g:Brush,p:Fire,jaw:Vec,d:Vec,r:number,t:number,wind:number,tail:boolean,clock:number,quiet:boolean){
  const width=tail?Math.PI:tau/3
  const angle=Math.atan2(d.y,d.x)-width/2
  if(wind<1){
    // Sparse embers travel up the two outer rays, leaving the area between
    // them clear. The dragon commits before the first sparks appear.
    if(!tail)kindle(g,p,jaw.x,jaw.y,wind,clock)
    if(p===blood)return
    for(const a of [angle,angle+width]){
      for(let j=1;j<=10;j++){
        const u=(j+(quiet?0:wind*2)%1)/11
        const x=Math.cos(a)*u*r,y=Math.sin(a)*u*r*TILT
        rect(g,ink,x-3,y-3,6,6)
        rect(g,p.hot,x-2,y-2,4,4)
      }
    }
    for(let j=0;j<=52;j++){
      const a=angle+width*j/52,x=Math.cos(a)*r,y=Math.sin(a)*r*TILT
      rect(g,j/52<wind?p.hot:p.rim,x-2,y-2,5,5)
    }
    return
  }
  const a=angle+t*width
  if(!tail){
    if(!quiet){
      for(let i=0;i<16;i++){
        const u=t-i*.017
        if(u<0)break
        const x=r*Math.cos(angle+width*u),y=r*Math.sin(angle+width*u)*TILT
        const h=39-i*2
        g.drawImage(tongue(p,(clock+i)&7),Math.round(x-h*.35),Math.round(y-h),Math.round(h*.7),h)
      }
    }
    const tip={x:r*Math.cos(a),y:r*Math.sin(a)*TILT}
    jet(g,p,jaw,tip,clock,1.25)
    smokeBurst(g,p,tip,39,.48,clock,quiet)
    return
  }

  // Snap an armoured, spined whip through the back half of the circle.
  // The tip lags the root. A white wake follows the tip through the arc.
  if(!quiet)for(let i=0;i<38;i++){
    const u=t-.012*i
    if(u<0)break
    const x=r*Math.cos(angle+u*width),y=r*Math.sin(angle+u*width)*TILT
    rect(g,i<10?sun:p.hot,x-2,y-15,6-Math.floor(i*.1),4)
    if(i%4===0)rect(g,p.edge,x*1.05,y*1.05-15,4,3)
  }
  for(let n=0;n<2;n++)for(let j=0;j<=28;j++){
    const u=j/28,k=a+.61*(1-u)*Math.sin(t*Math.PI)
    const x=u*r*Math.cos(k),y=u*r*Math.sin(k)*TILT-14-7*Math.sin(u*Math.PI)
    const w=(12-7*u)*(n?.82:1)
    rect(g,n?p.edge:ink,x-w,y-w,2*w,1.66*w)
    if(n)rect(g,p.hot,x-w,y-w,w*1.8,3)
    if(n&&j%4===3)rect(g,sun,x-w,y-w-4,4,6)
  }
}

function dazed(g:Brush,head:Vec,t:number,clock:number,quiet:boolean){
  // A broken wing drops scales to the ground. Stars remain until recovery.
  const y=head.y-26
  for(let i=0;i<4;i++){
    const a=i*Math.PI/2+clock*.095,x=head.x+26*Math.cos(a),dy=y+8*Math.sin(a)
    const r=5+2*Math.cos(2*a)
    rect(g,ink,x-r-1,dy-2,r*2+3,5)
    rect(g,ink,x-2,dy-r-1,5,r*2+3)
    glint(g,x,dy,r,i%2?'#ffac37':'#fff75f')
  }
  if(quiet||t>.35)return
  const u=t/.35
  for(let i=0;i<13;i++){
    const x=head.x+Math.cos(i*3.73)*83*u
    const dy=head.y+u*38-4*u*(1-u)*(15+Math.sin(i*2.4)*22)
    rect(g,i%2?'#a73b48':'#ff9f37',x,dy,7,4)
    rect(g,ink,x,dy+4,4,2)
  }
}

function ascension(g:Brush,r:number,t:number,quiet:boolean) {
  g.save()
  g.globalAlpha*=Math.sin(t*Math.PI)
  glow(g,dawn,0,-47,r*1.25,.67)
  if(quiet){g.restore();return}
  // Two ascending helices cross as the new wings open.
  for(let j=0;j<2;j++)for(let i=0;i<50;i++){
    const u=t-i*.008
    if(u<0)break
    const turn=u*tau*1.6+j*Math.PI
    const radius=r*(.25+Math.sin(Math.PI*u)*.78)
    const x=Math.cos(turn)*radius,y=-r*1.5*u+Math.sin(turn)*radius*.23
    rect(g,i<8?frost:j?'#ffcd63':'#4ef8ef',x,y,7-i*.11,5-i*.08)
    if(i%14===0)glint(g,x,y,11-i*.16,sun)
  }
  for(let i=0;i<32;i++){
    const a=i*2.4,x=Math.cos(a)*r*t
    const y=Math.sin(a)*r*t*.5-(1-t)*(i%7)*13
    rect(g,i%3?frost:'#50efcd',x,y,3,6+8*t)
  }
  g.restore()
}

export function mountedFire(g:Brush,from:Vec,to:Vec,tick:number,reduced:boolean,
  fired?:number,rider?:Vec,cues?:readonly SkyCue[]) {
  const clock=reduced?0:tick/2
  const shot=!reduced && rider && cues?.findLast(c=>c.kind==='breath'&&c.source===-1&&c.at===fired)
  if(!shot || !rider || !cues){
    jet(g,dawn,from,to,clock,1.28)
    smokeBurst(g,dawn,to,49,.5,clock,reduced)
    return
  }
  // A held breath hits the ground every six ticks. Keep the airborne jet
  // on its firing vector instead of pulling it backwards between hits.
  const tip={x:shot.tx-shot.x,y:(shot.ty-shot.y)*TILT}
  jet(g,dawn,from,tip,clock,1.28)
  // Each impact stays on the terrain and cools independently, including
  // the short overlap when the next burst arrives during a surge.
  for(const c of cues){
    if(c.kind!=='breath'||c.source!==shot.source)continue
    const age=unit((tick-c.at)/c.live)
    if(age===1)continue
    const at={x:c.tx-rider.x,y:(c.ty-rider.y)*TILT}
    smokeBurst(g,dawn,at,49,.5+.5*age,clock,false)
  }
}

// A long dive can start beyond the fog and still land at your feet.
// Keep the visible end of the warning, without exposing the whole route.
function clipFog(g:Brush,f:Frame,at:Vec,end:Vec,pad:number){
  g.beginPath()
  const x0=Math.floor((Math.min(at.x,end.x)-pad)/CELL)*CELL
  const y0=Math.floor((Math.min(at.y,end.y)-pad-120)/CELL)*CELL
  for(let y=y0;y<Math.max(at.y,end.y)+pad;y+=CELL)
    for(let x=x0;x<Math.max(at.x,end.x)+pad;x+=CELL)
      if(visibility(f,0,{x,y})===2)g.rect(x-at.x,(y-at.y)*TILT,CELL,CELL*TILT)
  g.clip()
}

export function dragonFX(g:Brush,f:Frame,screen:(p:Vec)=>Vec,z:number,reduced:boolean,visualTick=f.tick) {
  const story=f.basin?.journey
  if(!story?.skyCues?.length)return
  const clock=reduced?0:Math.floor(f.tick/2)
  for(const c of story.skyCues){
    // Interpolate the rider's decorative wake. Damage warnings and their
    // cached terrain masks must still follow the simulation tick.
    const wake=c.kind==='soar'||c.kind==='ride'||(c.kind==='gust'&&c.source===-1)
    const age=(wake&&!reduced?visualTick:f.tick)-c.at
    if(c.kind==='breath'||age<0||age>=c.wind+c.live+c.linger)continue
    const end={x:c.tx,y:c.ty}
    const originSeen=visibility(f,0,c)===2, endSeen=visibility(f,0,end)===2
    if(!originSeen&&!endSeen)continue
    const start=screen(c)
    const d={x:end.x-c.x,y:end.y-c.y}
    const allied=c.source>=-1 || (story.dragon.warden && story.dragon.mother===-2-c.source)
    const p=allied?dawn:blood
    const r=c.radius, wind=c.wind?unit(age/c.wind):1
    const run=age-c.wind, t=unit(run/Math.max(1,c.live))
    const fade=unit((run-c.live)/Math.max(1,c.linger))
    const life=unit(run/Math.max(1,c.live+c.linger))
    // Convert attachment points back into the local, projected frame. All
    // remaining work uses world units so zoom changes don't alter reach.
    const local=(p:Vec)=>({x:(p.x-start.x)/z,y:(p.y-start.y)/z})
    const jaw=()=>local(dragonMuzzle(f,c,screen,z,reduced,visualTick))
    g.save()
    g.translate(start.x,start.y)
    g.scale(z,z)
    g.imageSmoothingEnabled=false
    if(!originSeen||!endSeen)clipFog(g,f,c,end,r+56)
    if(!allied&&t<1&&(c.kind==='fall'||c.kind==='strafe'||c.kind==='tail'||c.kind==='sweep'))
      dragonWarning(g,c,d,age,z,reduced)
    switch(c.kind) {
      case 'strafe':
        if(run<0){
          pass(g,p,d,r,wind,false,reduced)
          const mouth=jaw()
          kindle(g,p,mouth.x,mouth.y,wind,clock)
        }else{
          strafed(g,p,d,r,t,fade,clock,reduced)
          if(t<1){
            const impact={x:d.x*t,y:d.y*t*TILT}
            jet(g,p,jaw(),impact,clock,c.source===-1?1.1:.83)
            smokeBurst(g,p,impact,r*.75,.46,clock,reduced)
          }
        }
        break
      case 'fall':
        if(run<0&&allied)pass(g,p,d,r,wind,true,reduced)
        if(run>=0&&!reduced)streamers(g,p,d,t,26,false)
        break
      case 'sweep':
      case 'tail':
        if(t<1)fan(g,p,jaw(),d,r,t,wind,c.kind==='tail',clock,reduced)
        break
      case 'stagger':
        dazed(g,jaw(),life,clock,reduced)
        break
      case 'slam':
      case 'gust':
      case 'roar':
        if(run>=0)gust(g,p,r,life,c.kind==='slam',reduced)
        break
      case 'soar':
        if(!reduced)slipstream(g,d,t,fade)
        break
      case 'snatch':
      case 'rescue':
      case 'ride':
        if(!reduced&&run>=0&&t<1)streamers(g,p,d,t,64,c.kind==='rescue')
        break
      case 'molt': {
        const wing=c.source===-1?story.dragon.ally:undefined
        if(wing){
          const offset=local(screen(wing))
          g.translate(offset.x,offset.y)
        }
        ascension(g,r,life,reduced)
        break
      }
      case 'burst':
        if(run>=0)smokeBurst(g,p,{x:0,y:0},r,life,clock,reduced)
        break
      case 'spark': {
        if(reduced)break
        const mouth=jaw()
        const x=mix(mouth.x,d.x,t),y=mix(mouth.y,d.y*TILT-21,t)-4*t*(1-t)*18-24*fade
        g.globalAlpha*=1-fade
        glow(g,blood,x,y,14,.7)
        glint(g,x,y,5+4*fade,'#ffc453')
        break
      }
      case 'hoard':
        g.globalAlpha*=1-fade
        for(let i=0;i<11;i++){
          const u=(i*.618+clock*.025)%1
          const a=i*2.4
          const dist=r*(.3+.57*(i%3)/2)
          glint(g,Math.cos(a)*dist,Math.sin(a)*dist*TILT-u*37,2+6*Math.sin(Math.PI*u),'#ffd445')
        }
        break
    }
    g.restore()
  }
}
