import { Texture } from 'pixi.js'
import type { Hardware, HarvestView, Machine, Pulse } from '../game/harvesters'
import { clamp, dist2, TILT, type Frame, type Vec } from '../game/model'
import { visibility } from '../game/vision'
import { say, t } from '../i18n'
import { canvas, oval, rect, stamp, type Brush } from './art'
import { sprite } from './basinArt'
import { gait } from './fieldPose'
import { Pixels, anchor, paints, fleet, foundry, royal, type Paint } from './harvestPixels'
import { forge, relay, yard } from './harvestForge'
import { cage, harvester, mother } from './harvestFleet'
import { drone, probe, sentinel, walker, wyrm } from './harvestUnits'

const names:Record<Hardware,[string,string]>={
  mother:['Mothership','母舰'],probe:['Probe','侦察眼'],sentinel:['Sentinel','哨卫'],
  cage:['Cage','囚笼'],harvester:['Harvester','收割者'],forge:['Sun Forge','烈日熔炉'],yard:['Field foundry','前线铸造厂'],
  relay:['Relay','中继塔'],walker:['Walker','步行机甲'],drone:['Drone','工蜂'],wyrm:['Steel Wyrm','钢铁飞龙']
}
export const hardwareName=(role:Hardware)=>say(...names[role])

const {round,sin,cos,PI,abs}=Math,tau=2*PI,signs=[-1,1]
const sat=(u:number)=>clamp(u,0,1)
const black='#120e27',navy='#252340',metal='#464769',steel='#888ea9',shine='#d6dfdf'
const white='#fffdd8',gold='#ffda67',red='#ff6949',mint='#51ffda'
type Pose=Pick<Machine,'role'|'ally'|'prisoner'|'loaded'|'ruptured'|'cast'|'leg'|'drake'|'learned'> & {origin?:Machine['origin']}
const paint=(m:Pose)=>m.ally?royal:
  (m.origin?m.origin==='forge':['forge','relay','walker','drone','wyrm','yard'].includes(m.role))?foundry:fleet
// Width, height and emitter are measured from the same ground pin. 'up'
// is the space under an aircraft, kept separate from the silhouette.
const sizes:Record<Hardware,{w:number;h:number;s:number;up:number}>={
  mother:{w:156,h:105,s:1.23,up:43},harvester:{w:73,h:47,s:1.26,up:47},
  probe:{w:40,h:35,s:1.01,up:26},sentinel:{w:54,h:56,s:1.06,up:0},
  forge:{w:140,h:115,s:1.15,up:0},relay:{w:43,h:65,s:1.02,up:0},yard:{w:110,h:86,s:1.07,up:0},
  cage:{w:57,h:64,s:1,up:0},walker:{w:82,h:62,s:1.07,up:0},
  drone:{w:46,h:36,s:1.04,up:23},wyrm:{w:127,h:88,s:1.06,up:19},
}
const lift=(m:Pose,a:number)=>sizes[m.role].up+(sizes[m.role].up?sin(a)*3:0)
function line(g:Brush,c:string,w:number,x:number,y:number,u:number,v:number){
  const n=Math.max(1,round(Math.max(abs(u-x),abs(v-y)))),r=w>>1
  g.fillStyle=c
  for(let i=0;i<=n;i++)g.fillRect(round(x+(u-x)*i/n)-r,round(y+(v-y)*i/n)-r,w,w)
}
function glint(g:Brush,x:number,y:number,c:string,r=3){
  rect(g,c,x-r,y,r*2+1,1);rect(g,c,x,y-r,1,r*2+1)
  rect(g,white,x-1,y,3,1);rect(g,white,x,y-1,1,3)
}
function panel(g:Brush,x:number,y:number,w:number,h:number,c=metal,l=steel,d=navy){
  rect(g,black,x-1,y+1,w+2,h-2)
  rect(g,black,x+1,y-1,w-2,h+2)
  rect(g,d,x,y,w,h)
  rect(g,c,x+1,y,w-3,h-2)
  rect(g,l,x+1,y,w-3,1)
  rect(g,l,x,y+1,1,h-3)
  if(w>=12){rect(g,shine,x+2,y+2,2,1);rect(g,d,x+w-5,y+h-5,2,2)}
}
// The prison shares its floor with the battlefield. The central bay,
// loading bays and return pad align with the live pods, not a menu.
let deck:Texture|undefined
export function hangarTexture(){
  if(deck)return deck
  const g=canvas(544,608)
  g.translate(272,456)
  const p=fleet
  oval(g,black+'62',0,-17,263,167)
  for(const [r,c] of [[256,black],[251,p.shade],[248,p.rim],[245,metal],[239,black],[228,p.base],[225,navy]] as const)
    oval(g,c,0,-31,r,Math.round(r*.65))
  for(let i=0;i<32;i++){
    const a=i*tau/32,x=cos(a),y=sin(a)*.65
    line(g,i%2?p.trim:p.lamp,3,x*248,y*248-31,x*240,y*240-31)
    line(g,black,3,x*220,y*220-31,x*108,y*108-31)
    line(g,p.shade,1,x*220+2,y*220-31,x*108+2,y*108-31)
    line(g,i%4?metal:p.rim,2,x*174,y*174-31,x*152,y*152-31)
  }
  for(const s of signs){
    for(const [x,y] of [[112,48],[129,-91],[202,12]]){
      oval(g,black,s*x,y*TILT,40,20)
      oval(g,p.rim,s*x,y*TILT,37,16)
      oval(g,p.shade,s*x,y*TILT,35,15)
      line(g,p.lamp,2,s*x-17,y*TILT+9,s*x+17,y*TILT+9)
    }
    for(let i=0;i<3;i++)panel(g,s*(68+i*34)-14,-148,27,18,p.shade,p.base,black)
  }
  panel(g,-45,-229,90,64,p.shade,p.rim,black)
  panel(g,-49,84,98,56,p.shade,p.rim,black)
  for(const s of signs)for(let i=0;i<3;i++)line(g,mint,3,s*21,99+i*9,0,106+i*9)
  deck=Texture.from(g.canvas)
  deck.source.scaleMode='nearest'
  return deck
}

function rotor(g:Brush,x:number,y:number,r:number,a:number,p:Paint){
  for(let i=0;i<8;i++){
    const q=i*PI/4+a
    const u=x+r*cos(q),v=y+r*sin(q)
    rect(g,black,u-3,v-3,7,7)
    rect(g,p.rim,u-2,v-2,5,5)
  }
  oval(g,black,x,y,r+1,r+1)
  oval(g,p.rim,x,y,r,r)
  oval(g,p.base,x,y+1,r-1,r-1)
  oval(g,black,x,y,r-3,r-3)
  oval(g,p.trim,x,y,r*.42,r*.42)
  if(r>=10)glint(g,x,y,p.lamp)
}
let figure:Brush|undefined
function cell(g:Brush,p:Paint,a:number,m:Pose,tick:number,quiet:boolean){
  const k=m.prisoner?.kind
  if(k){
    const body=figure??=canvas(76,68)
    body.clearRect(0,0,76,68)
    body.save()
    body.translate(38,53)
    sprite(body,k,0,'idle',false,false,0,undefined,undefined,gait(k,m.prisoner?.from??0,tick*1000/60,false,quiet))
    body.restore()
    const n=['fireDrake','dragon','ufo','tank'].includes(k) ? .6 : 1
    g.save()
    g.beginPath();g.rect(-17,-45,34,30);g.clip()
    g.drawImage(body.canvas,-38*n,-53*n-16+round(sin(a)*2),76*n,68*n)
    g.restore()
  }
  for(const d of signs){
    rect(g,p.lamp+'35',d*11-1,-45,3,31)
    rect(g,white+'52',d*11,-45,1,31)
  }
  const y=-30+sin(a*.8)*13
  rect(g,p.lamp+'74',-16,y,33,2)
}
// Reuse one integer-resolution buffer for all machines. Fractional world
// zoom only scales the completed sprite, keeping the outlines closed.
let pixels:Pixels|undefined
let buffer:Brush|undefined
function hull(m:Pose,tick:number,a:number,level=1,quiet=false){
  const g=buffer??=canvas(192,168)
  const p=paint(m),c=m.cast
  const charge=c?sat((tick-c.at)/Math.max(1,c.wind)):0
  if(m.role==='wyrm'&&m.drake){
    g.clearRect(0,0,192,168)
    g.save()
    g.translate(96,anchor)
    g.scale(1.45,1.45)
    sprite(g,'fireDrake',0,'idle',false,false,0,undefined,undefined,round(a*2)%8)
    g.restore()
  }else{
    const b=pixels??=new Pixels(),ink=paints.get(p)!
    b.clear()
    switch(m.role){
      case 'mother':mother(b,ink,a,charge);break
      case 'harvester':harvester(b,ink,a,charge);break
      case 'probe':probe(b,ink,a,charge);break
      case 'sentinel':sentinel(b,ink,a,charge,m.learned);break
      case 'cage':cage(b,ink);break
      case 'forge':forge(b,ink,a,c?.kind==='build',level);break
      case 'yard':yard(b,ink,a,c?.kind==='build');break
      case 'relay':relay(b,ink,a);break
      case 'walker':walker(b,ink,a,charge,m.ruptured!==undefined);break
      case 'drone':drone(b,ink,a,!!m.loaded);break
      case 'wyrm':wyrm(b,ink,a,charge);break
    }
    g.putImageData(b.image,0,0)
  }
  g.save()
  g.translate(96,anchor)
  if(m.role==='cage')cell(g,p,a,m,tick,quiet)
  if(m.ally){
    const y=m.role==='drone'?-26:m.role==='sentinel'?-13:-sizes[m.role].h*.45
    stamp(g,['.ww...ww.','.ggw.wgg.','..ggwgg..','...ggg...','....g....'],-5,y,{w:white,g:gold})
  }
  g.restore()
  return g.canvas
}
export function machinePortrait(role:Hardware,tick=0,ally=false){
  const g=canvas(192,168),{w,h}=sizes[role]
  const m:Pose={role,ally,prisoner:role==='cage'?{kind:'fireDrake'}:undefined}
  const s=Math.min(171/w,140/h)
  const y=round(84+h*s*.5)
  g.translate(96,y)
  oval(g,black+'68',0,2,w*s*.36,7)
  g.scale(s,s)
  g.drawImage(hull(m,tick,tick*.07+(role==='wyrm'?3.6:0),3),-96,-anchor)
  return g.canvas
}


// Effects live in projected world coordinates. These few strokes can cross
// the whole screen. Keep the pixel stepping for short, solid machinery.
function ray(g:Brush,x:number,y:number,u:number,v:number,c:string,w:number){
  g.strokeStyle=c;g.lineWidth=w
  g.beginPath();g.moveTo(x,y);g.lineTo(u,v);g.stroke()
}
function ring(g:Brush,x:number,y:number,r:number,c:string,w=2,d=r*TILT,end=tau){
  if(r<.5||d<=0)return
  g.strokeStyle=c;g.lineWidth=w
  g.beginPath();g.ellipse(x,y,r,d,0,-PI/2,-PI/2+end);g.stroke()
}
function wash(g:Brush,x:number,y:number,r:number,c:string,d=r*TILT){
  g.fillStyle=c
  g.beginPath();g.ellipse(x,y,r,d,0,0,tau);g.fill()
}
function discLight(g:Brush,x:number,y:number,r:number,c:string){
  wash(g,x,y,r*1.55,c+'25',r)
  wash(g,x,y,r,c+'51',r*.71)
  wash(g,x,y,r*.43,c,r*.29)
  glint(g,x,y,white,r*.7)
}
function sparks(g:Brush,x:number,y:number,r:number,u:number,c:string,n=10){
  for(let j=0;j<n;j++){
    const phi=2.4*j
    const d=r*u*(.56+.44*sin(17+j*3.1)),drop=-r*.63*sin(PI*u)*(.4+j%4*.26)
    const x1=x+d*cos(phi),y1=y+d*sin(phi)*TILT+drop
    rect(g,j%2?c:white,x1,y1,2+j%4,2+j%3)
    if(j%4===0)glint(g,x1,y1,c,4)
  }
}
function target(g:Brush,x:number,y:number,r:number,c:string,t:number,a:number){
  wash(g,x,y,r,c+'09')
  ring(g,x,y,r,black+'82',5)
  ring(g,x,y,r,c,2)
  ring(g,x,y,r,white,3,r*TILT,tau*t)
  for(let j=0;j<4;j++){
    const d=j*PI/2+a*.35
    const u=x+r*cos(d),v=y+r*sin(d)*TILT
    line(g,black,5,u,v,u+cos(d)*9,v+sin(d)*8)
    line(g,c,3,u,v,u+cos(d)*9,v+sin(d)*8)
  }
  ring(g,x,y,r*(1-t),c,1.5)
}
// A probe scan only calls a ship. Reserve the red edge for attacks and
// actual abduction locks. Each machine leaves its sign on the near rim.
const machineSigns={
  lock:['....k....','...kwk...','..kwwwk..','.kwwhwwk.','kwkhhhkwk','..khhhk..','..kwwwk..','..khhhk..','..kkkkk..'],
  shock:['k..kkk..k','kw.kwk.wk','khkwwwkhk','khkhhhkhk','.khhhhk..','k.kwwk..k','kh.kk..hk','.khhhhhk.','..kkkkk..'],
  fuse:['..kkkkk..','.kwwwwwk.','kwwwwwwwk','kwkkwkkwk','khkkwkkhk','.khhkhhk.','..kkkkk..','..kwhwk..','..kkkkk..'],
  scorch:['.....kk..','....khk..','...khhk..','.kkhhkhk.','khhhhwhhk','khhwwwhhk','khhwwwhhk','.khhwhhk.','..kkkkk..'],
  pulse:['....k....','...kwk...','..kwhwk..','.kwhkhwk.','kwhkwkhwk','.kwhkhwk.','..kwhwk..','...kwk...','....k....'],
  shot:['...kkk...','..kwwwk..','..kwhhk..','..kwhhk..','..khhhk..','..kwwwk..','..kkkkk..','..h.w.h..','....h....'],
  reflect:['...k.....','..kwk....','.kwwkkkk.','kwwwwwwwk','.kwhhhhkk','..kwkkkhk','...k..kwk','....kkwhk','....kkkk.'],
}
const targets=new Map<string,HTMLCanvasElement>()
function machineTarget(g:Brush,kind:keyof typeof machineSigns,x:number,y:number,r:number,t:number,hot:boolean){
  const beat=Math.floor(t*13),key=kind+beat+(hot?'!':'')
  let art=targets.get(key)
  if(!art){
    const b=canvas(81,81),lock=kind==='lock'
    const accent=lock?fleet.trim:kind==='pulse'?fleet.rim:kind==='reflect'?'#73cdff':'#ff9c37'
    b.translate(40,40)
    oval(b,lock?'#9617660f':'#ce132e0e',0,0,32,32)
    // A quarter of the timer is present on every side, even when an
    // incoming walker or the ship itself obscures an entire quadrant.
    for(const [width,color] of [[4,black],[2,'#e12a33']] as const){
      for(let i=0;i<48;i++){
        const a=i*tau/48,d=(i+1)*tau/48
        const c=width===2&&i%12<beat?(hot?white:accent):color
        line(b,c,width,32*cos(a),32*sin(a),32*cos(d),32*sin(d))
      }
    }
    for(let i=0;i<4;i++){
      b.rotate(PI/2)
      if(lock){
        // The clamps close inward. The actual escape edge stays fixed.
        const d=35-Math.floor(beat/3)
        for(const s of signs){
          line(b,black,5,d,7*s,d,12*s)
          line(b,black,5,d,12*s,d-4,16*s)
          line(b,accent,3,d,7*s,d,12*s)
          line(b,hot?white:accent,3,d,12*s,d-4,16*s)
        }
      }else if(kind==='fuse'||kind==='scorch'||kind==='shock'){
        for(const s of signs){
          line(b,black,5,31,4*s,24,0)
          line(b,hot?white:accent,2,31,4*s,24,0)
        }
      }else{
        rect(b,black,29,-3,8,7)
        rect(b,hot?white:accent,30,-2,6,5)
      }
    }
    stamp(b,machineSigns[kind],-4,25,{k:black,h:accent,w:white})
    art=b.canvas
    targets.set(key,art)
  }
  const side=81*r/32
  g.drawImage(art,x-side/2,y-side*TILT/2,side,side*TILT)
}

// This beam can be ridden. Show the direction to the ship in the shaft,
// while the lock on the ground counts down independently of the animation.
function tractor(g:Brush,x:number,y:number,u:number,v:number,t:number,a:number){
  const d=Math.hypot(x-u,y-v)
  g.save()
  g.translate(u,v)
  g.rotate(Math.atan2(y-v,x-u))
  for(let i=0;i<d;i+=3){
    const h=round(7+(1-i/d)*(6+7*t))
    rect(g,'#d939ba16',i,-h,3,h*2)
    for(const s of signs)rect(g,fleet.trim,i,h*s-1,3,2)
  }
  for(let j=0;j<3;j++){
    const at=d*((j/3+a*.14)%1)
    if(at<16||at>d-13)continue
    for(const s of signs){
      line(g,black,5,at-4,s*6,at+2,0)
      line(g,white,2,at-4,s*6,at+2,0)
    }
  }
  g.restore()
  discLight(g,x,y,10,fleet.trim)
}
function column(g:Brush,x:number,y:number,u:number,v:number,r:number,p:Paint,a:number,locked:boolean){
  const c=locked?p.lamp:p.trim
  const light=g.createLinearGradient(x,y,u,v)
  light.addColorStop(0,c+'e1')
  if(locked)light.addColorStop(.22,c+'25')
  light.addColorStop(.43,c+(locked?'19':'70'));light.addColorStop(1,c+'30')
  g.fillStyle=light
  g.beginPath();g.moveTo(x-9,y);g.lineTo(u-r,v);g.lineTo(u+r,v);g.lineTo(x+9,y);g.fill()
  for(const s of signs){
    ray(g,x+9*s,y,u+s*r,v,c+'aa',2)
    ray(g,x+6*s,y,u+.5*r*s,v,c+(locked?'35':'75'),1)
  }
  for(let j=0;j<4;j++){
    const t=(j/4+12-a*.17%1)%1
    const h=x+(u-x)*t,d=y+(v-y)*t
    ring(g,h,d,8+(r-8)*t,c+(locked?'55':'9c'),1.5,3+5*t)
    glint(g,h+sin(j*6+t*8)*r*t,d,white,2)
  }
  ring(g,u,v,r,c,2,r*.36)
  if(locked){
    wash(g,u,v,r*1.4,c+'42',r*.58)
    for(let i=0;i<12;i++){
      const q=(i/12+1-(a*.28)%1)%1
      const px=x+(u-x)*q+sin(i*3.72+a)*r*.83
      rect(g,i%3===0?white:c,px,y+(v-y)*q,2,3)
    }
  }
  discLight(g,x,y,12,c)
}
function field(g:Brush,m:Machine,a:number,c:string){
  const large=m.role==='mother'
  const x=m.x,y=m.y*TILT-(large?98:59),r=large?111:89,d=large?84:72
  wash(g,x,y,r,c+'0b',d)
  ring(g,x,y,r,c+'99',2,d)
  for(const s of signs){
    g.save();g.translate(x,y);g.scale(s,1)
    for(let i=0;i<9;i++){
      const q=(i-4)*.29+a*.08%0.29,h=r*cos(q),v=d*sin(q)
      line(g,c+'d2',3,h,v,r*cos(q+.11),d*sin(q+.11))
      if(i%2===0)glint(g,h,v,c,2)
    }
    g.restore()
  }
}
function deflector(g:Brush,m:Machine,c:string,a:number){
  g.save()
  g.translate(m.x,m.y*TILT-21)
  g.scale(1,TILT)
  g.rotate(m.dir)
  g.beginPath();g.arc(0,0,41,-1.21,1.21);g.lineTo(2,0);g.closePath()
  g.fillStyle=c+'27';g.fill()
  for(let i=0;i<7;i++){
    const d=(i-3)*.36
    const q=d-.16,t=d+.16
    line(g,black,6,cos(q)*42,sin(q)*42,cos(t)*42,sin(t)*42)
    line(g,c,4,cos(q)*42,sin(q)*42,cos(t)*42,sin(t)*42)
    if(sin(i+a)>.4)line(g,white,2,cos(q)*42,sin(q)*42,cos(t)*42,sin(t)*42)
  }
  g.restore()
}
function debris(g:Brush,x:number,y:number,id:number,a:number){
  g.save();g.translate(x,y)
  panel(g,-11,-8,21,7)
  line(g,black,5,-10,-6,7,-12)
  line(g,steel,2,-10,-6,7,-12)
  panel(g,-12,-12,9,8,foundry.base,foundry.trim,foundry.shade)
  rotor(g,5,-6,5,id,foundry)
  if(sin(id+a)>.52)glint(g,-7,-11,gold,3)
  g.restore()
}
function links(g:Brush,v:HarvestView,m:Machine,a:number,f:Frame){
  const pod=m.role==='cage',core=pod?v.mother:v.forge
  if(!core.hp||visibility(f,0,core)!==2)return
  const c=pod?fleet.lamp:foundry.trim
  const x=m.x,y=m.y*TILT-(pod?61:49)
  const u=core.x,h=core.y*TILT-(pod?65:77)
  const d=abs(u-x)>52?2:1
  ray(g,x,y,u,h,black+'97',d+2)
  ray(g,x,y,u,h,c+'b6',d)
  for(let i=0;i<3;i++){
    const t=(i/3+a*.18)%1
    glint(g,x+(u-x)*t,y+(h-y)*t-4*sin(PI*t),c,3)
  }
}
function build(g:Brush,c:Pulse,p:Paint,t:number,a:number,level:number){
  const m:Pose={role:c.product??(level>=3?'wyrm':'walker'),origin:c.role==='cage'?'fleet':'forge',ally:!!c.friendly}
  const {s,h,up,w}=sizes[m.role],x=c.to.x,y=c.to.y*TILT
  const blueprint=hull(m,c.at,a*.12)
  const height=h*s,top=y-up-height,touch=round(y-up-height*t)
  ring(g,x,y,c.r,p.trim,2)
  g.save()
  g.globalAlpha*=.24
  g.drawImage(blueprint,x-96*s,y-up-anchor*s,192*s,168*s)
  g.restore()
  g.save()
  g.beginPath();g.rect(x-w*s,touch,2*w*s,height+6);g.clip()
  g.drawImage(blueprint,x-96*s,y-up-anchor*s,192*s,168*s)
  g.restore()
  // Magnetic assembly. Feed plates into a scaffold while twin welding
  // heads trace the seam. The real unit takes the same pose when released.
  for(const sign of signs){
    const arm=x+sign*w*s*.59,tip=x+sign*(sin(a*1.41)+1)*w*s*.23
    const u=c.x+sign*34,v=c.y*TILT-59
    rect(g,black,arm-2,top-8,5,y-top+8)
    rect(g,p.rim,arm-1,top-7,2,y-top+7)
    panel(g,arm-4,touch-3,8,7,p.base,p.trim,p.shade)
    ray(g,u,v,tip,touch,p.trim+'88',2)
    for(let j=0;j<3;j++){
      const d=(j/3+t*3)%1
      panel(g,u+(tip-u)*d-5,v+(touch-v)*d-32*sin(d*PI),10,6,p.base,p.trim,p.shade)
    }
    discLight(g,tip,touch,6,p.lamp)
    sparks(g,tip,touch,18,(a*.9)%1,p.trim,5)
  }
  rect(g,white,x-w*s*.55,touch,w*s*1.1,2)
}
function crash(g:Brush,c:Pulse,p:Paint,u:number,a:number){
  const role=c.role!
  const {s,up,h}=sizes[role],x=c.x,y=c.y*TILT
  const q=sat(u*1.8)
  const art=hull({role,ally:!!c.friendly},c.at,a,3)
  g.save()
  g.globalAlpha*=1-sat((u-.42)*2.4)
  for(const d of signs){
    g.save()
    g.translate(x+q*q*d*36,y-up*(1-q*q))
    g.rotate(q*d*.53)
    const h1=h*s*(1-.44*q),w=96*s
    g.drawImage(art,d<0?0:96,anchor-h,96,h,d<0?-w:0,-h1,w,h1)
    g.restore()
  }
  g.restore()
  if(u<.7)discLight(g,x,y-h*s*.4,20+u*41,p.lamp)
  sparks(g,x,y,c.r,u,p.trim,24)
}
function pulse(g:Brush,c:Pulse,m:Machine|undefined,v:HarvestView,tick:number,a:number,quiet:boolean){
  const n=tick-c.at,live=n-c.wind
  if(n<0 || c.life<=0 && c.wind<=0)return
  const winding=live<0
  const t=sat(n/Math.max(1,c.wind)),u=sat(live/Math.max(1,c.life))
  const {kind:k,to,r}=c
  const p=paint(m??{role:c.role??'probe',ally:!!c.friendly})
  const x=m?.x??c.x,y=(m?.y??c.y)*TILT
  const h=y-(m?.role==='mother'?61:m?.role==='harvester'?59:m?.role==='probe'?43:m?.role==='wyrm'?60:23)
  const end=to.y*TILT
  const col=c.friendly?royal.lamp:p.trim,warn=c.friendly?mint:red
  if(k==='lift'||k==='lock'){
    if(k==='lock'&&!c.friendly){
      if(winding){
        machineTarget(g,k,to.x,end,r,t,live>=-18)
        tractor(g,x,h,to.x,end,t,a)
      }
      // A successful lock is replaced by the moving lift immediately.
      return
    }
    if(k==='lock')target(g,to.x,end,r,warn,t,a)
    const locked=k==='lift'
    column(g,x,h,to.x,end,locked?19:15+r*.4*t,p,a,locked)
    if(locked && m?.prisoner?.from!==undefined && m.tag===undefined){
      g.save()
      g.translate(to.x,end-27*t)
      const {kind,from}=m.prisoner
      sprite(g,kind,0,'idle',false,false,0,undefined,undefined,gait(kind,from,tick*1000/60,false,quiet))
      g.restore()
    }
    return
  }
  if(winding){
    if(k==='build'){
      build(g,c,p,t,a,v.level)
      return
    }
    if(k==='recall'){
      ring(g,to.x,end,r*(1-t*.65),royal.lamp,2)
      const u=c.x+(to.x-c.x)*t,w=c.y*TILT+(end-c.y*TILT)*t
      ray(g,c.x,c.y*TILT,u,w,royal.rim+'75',8)
      ray(g,c.x,c.y*TILT,u,w,white,2)
      discLight(g,u,w,10,royal.lamp)
      return
    }
    if(k==='scan'||k==='shot'||k==='reflect'){
      if(!c.friendly&&k!=='scan')machineTarget(g,k,to.x,end,r,t,live>=-18)
      ray(g,x,h,to.x,end-9,col+'a8',1)
      const d=k==='reflect'?t:sat((t-.42)*1.73)
      const dx=x+(to.x-x)*d,dy=h+(end-9-h)*d
      discLight(g,dx,dy,5+t*5,p.lamp)
      if(k==='scan'){
        ring(g,to.x,end,r,p.lamp)
        const angle=a*1.6
        ray(g,to.x,end,to.x+r*cos(angle),end+TILT*r*sin(angle),p.lamp,2)
      }
      return
    }
    if(!c.friendly&&(k==='fuse'||k==='scorch'||k==='pulse'||k==='shock'))
      machineTarget(g,k,to.x,end,r,t,live>=-18)
    else target(g,to.x,end,r,warn,t,a)
    if(k==='fuse'){
      discLight(g,to.x,end-27,6+5*t+sin(a*3)*3,red)
      for(let j=0;j<6;j++)if(j>=t*6){
        const d=j*tau/6
        rect(g,white,to.x+cos(d)*33-3,end-28+sin(d)*33,6,6)
      }
    }else if(k==='scorch'||k==='pulse'){
      ray(g,x,h,to.x,end,col+'72',3)
      discLight(g,x,h,7+15*t,col)
    }
    return
  }
  if(u>=1)return
  g.save()
  g.globalAlpha*=1-u*u
  const d=Math.sqrt(u)
  if(k==='reflect'){
    discLight(g,to.x,end-8,10,white)
    ring(g,to.x,end,r*u,p.lamp)
  }else if(k==='guard'){
    const angle=Math.atan2(end-y,to.x-x)
    const j=x+cos(angle)*r,o=y-22+sin(angle)*r*TILT
    ring(g,j,o,r*.61*d,p.lamp,3,r*.61*d)
    discLight(g,j,o,11,white)
  }else if(k==='mend'){
    for(let i=0;i<4;i++){
      const n=(u+i/4)%1
      glint(g,to.x+(x-to.x)*n,end+(y-end)*n-38*n,p.lamp,4)
    }
  }else if(k==='recall'){
    ring(g,to.x,end,r*d,royal.lamp,4)
    if(c.wind){
      ray(g,c.x,c.y*TILT,to.x,end,gold+'5d',18)
      ray(g,c.x,c.y*TILT,to.x,end,white,5)
      sparks(g,to.x,end,r,u,gold)
    }
  }else if(k==='freedom'){
    ring(g,c.x,c.y*TILT,r*d,mint,3)
    for(let j=0;j<11;j++)glint(g,c.x+cos(j*2.4)*r*.45,c.y*TILT-u*(53+j*4),j%2?white:mint,3)
  }else if(k==='sever'){
    for(const s of signs)ray(g,x-11*s,h,x+s*r,end-18,white,3)
    sparks(g,to.x,end-15,r,u,p.lamp)
  }else if(k==='spark'||k==='split'){
    if(!quiet)sparks(g,to.x,end,r,u,col,k==='split'?18:9)
  }else if(k==='build'){
    ring(g,to.x,end,r*d,p.lamp,3)
  }else if(k==='scan'||k==='shot'){
    if(k==='scan')ring(g,to.x,end,r*d,p.lamp,2)
    glint(g,to.x,end-12,p.lamp,5)
  }else{
    const broken=k==='pulse'&&!c.wind && (c.role==='mother'||c.role==='forge')
    if(broken)crash(g,c,p,u,a)
    else if(k==='pulse'||k==='scorch'){
      if(c.friendly&&c.role==='cage'){
        ray(g,x,h,to.x,end,'#ff5729aa',32)
        sparks(g,to.x,end,73,u,gold,22)
      }
      ray(g,x,h,to.x,end,col+'91',18)
      ray(g,x,h,to.x,end,white,6)
    }
    ring(g,to.x,end,r*d,col,6)
    ring(g,to.x,end,r*d*.72,white,2)
    if(!quiet)sparks(g,to.x,end,r,u,k==='fuse'?red:p.lamp,14)
    if(k==='shock'||k==='fuse')for(let j=0;j<8;j++){
      const angle=j*PI/4
      ray(g,to.x,end,to.x+cos(angle)*r*d,end+sin(angle)*r*d*TILT,p.trim,2)
    }
  }
  g.restore()
}


function paintBody(g:Brush,f:Frame,v:HarvestView,m:Machine,a:number,quiet:boolean){
  const {s,w,h}=sizes[m.role],p=paint(m)
  const y=m.y*TILT-lift(m,a)
  const x=m.x+(!quiet&&m.hit>.085?round(sin(a*3)*3):0)
  const art=hull(m,f.tick,a,v.level,quiet)
  if(!quiet && m.hit>.1){
    const ink=buffer!
    ink.save();ink.globalCompositeOperation='source-atop'
    rect(ink,'#fff6b973',0,0,192,168);ink.restore()
  }
  if(m.role==='sentinel'&&(m.shield??0)>f.tick)deflector(g,m,p.lamp,a)
  g.save()
  g.translate(x,y)
  const hero=f.heroes[0]
  if(abs(hero.x-x)<w*s*.4 && hero.y*TILT<y+23 && hero.y*TILT>y-h*s && v.flight!==m.id)g.globalAlpha*=.58
  if((m.role==='sentinel'||m.role==='walker'||m.role==='wyrm'||m.role==='probe')&&cos(m.dir)<0)g.scale(-1,1)
  g.drawImage(art,-96*s,-anchor*s,192*s,168*s)
  if(m.hp<m.max*.38 && !quiet){
    for(let j=0;j<5;j++){
      const n=(a*.35+j/5)%1
      rect(g,j%2?red:p.trim,w*.2+n*7,-h*s*(.56+.44*n),2,3)
    }
  }
  g.restore()
}
type Box=Vec & {w:number;h:number}
function badge(g:Brush,m:Machine,z:number,show:boolean,used:Box[],tick:number){
  const k=clamp(1/z,.73,2.5),{w,h,s,up}=sizes[m.role],core=m.role==='mother'||m.role==='forge'
  const captive=m.role==='cage'?m.prisoner:undefined,fuse=m.cast?.kind==='fuse'?m.cast:undefined
  const name=fuse?say('Overload','自爆')+' '+Math.ceil((fuse.at+fuse.wind-tick)/60):
    captive?captive.name??t(captive.kind):m.drake?t('fireDrake'):
      m.learned==='repair'?say('Rebuilder','重构者'):m.learned==='shield'?say('Shield link','联盾哨卫'):hardwareName(m.role)
  const x=m.x,y=m.y*TILT-up-h*s-8
  const col=m.ally?mint:captive?gold:m.origin==='fleet'?'#ff95cf':'#ffad68'
  const width=core?105:clamp(round(w*s*.71),32,68)
  g.save();g.translate(x,y);g.scale(k,k)
  g.font=(core?'bold 14px':'bold 12px')+' system-ui,sans-serif'
  const d=show?round(g.measureText(name).width/2)+(captive?13:6):0
  const overlaps=(w:number,h:number)=>used.some(q=>abs(q.x-x)<q.w+w*k && abs(q.y-y+h*k)<q.h+(h+4)*k)
  const open=show && (core||fuse||captive||m.role==='relay'||!overlaps(d,10))
  if(open){
    used.push({x,y:y-9*k,w:d*k,h:13*k})
    g.textAlign='center'
    rect(g,black+'ef',-d,-20,d*2,20)
    if(captive)stamp(g,['..www..','.w...w.','.w...w.','wwwwwww','www.www','www.www','wwwwwww'],-d+5,-15,{w:gold})
    g.fillStyle=col
    g.fillText(name,captive?5:0,-6)
  }else if(overlaps(width*.5,1)){
    g.restore()
    return
  }
  if(core||m.hp<m.max){
    rect(g,black,-width/2-1,-2,width+2,core?8:6)
    rect(g,navy,-width/2,0,width,core?4:2)
    rect(g,m.ally?mint:captive?gold:'#ff6748',-width/2,0,Math.max(1,Math.floor(width*m.hp/m.max)),core?4:2)
  }
  g.restore()
}
export function harvestPaint(g:Brush,f:Frame,z:number,time:number,quiet:boolean){
  const v=f.basin?.journey?.harvest
  if(!v)return
  const tr=g.getTransform()
  const visible=(q:Vec,margin=220)=>{
    const x=q.x*tr.a+tr.e,y=q.y*TILT*tr.d+tr.f
    return x>=-margin*tr.a && x<g.canvas.width+margin*tr.a && y>=-margin*tr.d && y<g.canvas.height+margin*tr.d &&
      visibility(f,0,q)===2
  }
  const depth=(m:Machine)=>m.y*TILT-sizes[m.role].up
  const list=v.machines.filter(m=>m.hp && visible(m)).sort((a,b)=>depth(a)-depth(b))
  const phase=quiet?0:time*.069
  const beat=(m:Machine)=>phase+(m.leg??m.id)%13
  g.save();g.imageSmoothingEnabled=false
  if(v.gate&&visible(v.gate)){
    const x=v.gate.x,y=v.gate.y*TILT
    const col=v.gate.open?mint:red
    for(let i=0;i<3;i++){
      const t=(i/3+phase*.17)%1
      ring(g,x,y-43*t,37+t*8,col+'92',2)
    }
    if(v.gate.open){
      for(const s of signs)ray(g,x+s*31,y,x+s*35,y-87,mint+'89',4)
      discLight(g,x,y,16,col)
    }
  }
  for(const q of v.wrecks){
    if(!visible(q,40))continue
    const tug=q.owner!==undefined&&list.find(m=>m.id===q.owner && m.loaded)
    const x=q.x,y=q.y*TILT
    wash(g,x,y,16,black+'6a',5)
    if(tug){
      for(const d of signs)line(g,black,2,tug.x+d*8,tug.y*TILT-27,x+d*5,y-24)
    }
    debris(g,x,y-(tug?21:0),q.id,phase)
    if(q.design)glint(g,x,y-(tug?40:19),q.design==='wyrm'?mint:gold,6)
  }
  for(const m of list){
    const {w,s}=sizes[m.role]
    wash(g,m.x,m.y*TILT,w*s*.41,black+'5c',w*s*.095)
    if(m.stores)for(let i=0;i<Math.min(m.stores.stock,4);i++)debris(g,m.x-45+i*27,m.y*TILT+15,i,phase)
    if(m.role==='cage'||m.role==='relay')links(g,v,m,phase,f)
    if(m.role==='mother'||m.role==='forge'){
      const pylon=m.role==='mother'?'cage':'relay'
      if(v.machines.some(q=>q.role===pylon&&q.hp))field(g,m,phase,paint(m).lamp)
      if(m.role==='mother'){
        wash(g,m.x,m.y*TILT,62,fleet.lamp+'16')
        ring(g,m.x,m.y*TILT,41+3*sin(phase),fleet.lamp+'97')
      }
    }
  }
  if(v.marked&&visible(v.marked)){
    const x=v.marked.x,y=v.marked.y*TILT
    ring(g,x,y,24+sin(phase)*3,fleet.trim,2)
    glint(g,x,y,fleet.lamp)
  }
  for(const c of v.effects){
    const host=list.find(m=>m.id===c.id)
    if(!host&&!visible(c)&&!visible(c.to))continue
    // Active lifts outlive one-shot cues. Draw the cast below, including
    // the live destination as the ship travels instead of its first frame.
    if(c.kind==='lift')continue
    pulse(g,c,host,v,f.tick,phase,quiet)
  }
  for(const m of list){
    if(m.cast?.kind==='lift'){
      const live=m.tag===-1?f.heroes[0]:m.tag===undefined?undefined:f.armies[0][m.tag]
      const c=live?{...m.cast,to:live}:m.cast
      pulse(g,c,m,v,f.tick,phase,quiet)
    }
    paintBody(g,f,v,m,beat(m),quiet)
  }
  // Reserve the silhouette of each main objective before labelling the
  // small units. A patrolling sentinel must never hide a captive's name.
  const used:Box[]=[]
  const priority=(m:Machine)=>m.role==='mother'||m.role==='forge'?3:
    m.role==='cage'||m.role==='relay'||m.role==='yard'?2:m.role==='harvester'||m.cast?.kind==='fuse'?1:0
  for(const m of list.sort((a,b)=>priority(b)-priority(a))){
    const close=m.role!=='drone'&&dist2(f.heroes[0],m)<275**2
    badge(g,m,z,z>.48&&(priority(m)>0||close),used,f.tick)
    if(priority(m)>=2){
      const {s,h,w}=sizes[m.role]
      used.push({x:m.x,y:depth(m)-h*s*.5,w:w*s*.41,h:h*s*.46})
    }
  }
  g.restore()
}
