import { Texture } from 'pixi.js'
import type { Hardware, HarvestView, Machine, Pulse } from '../game/harvesters'
import { clamp, dist2, TILT, type Frame, type Vec } from '../game/model'
import { visibility } from '../game/vision'
import { say, t } from '../i18n'
import { canvas, oval, rect, stamp, type Brush } from './art'
import { sprite } from './basinArt'
import { gait } from './fieldPose'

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
const fleet={shade:'#271c59',base:'#5e449f',rim:'#957afd',lamp:'#60ffd3',trim:'#ff56b6'}
const foundry={shade:'#602942',base:'#b4432c',rim:'#f27b27',lamp:'#fff071',trim:'#ffad34'}
const royal={shade:'#173064',base:'#245ace',rim:'#58b4ff',lamp:'#91ffff',trim:'#ffd253'}
type Paint=typeof fleet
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
function arm(g:Brush,x:number,y:number,u:number,v:number,w=7){
  line(g,black,w,x,y,u,v)
  line(g,metal,w-2,x,y,u,v)
  line(g,steel,2,x-1,y-1,u-1,v-1)
}
function gem(g:Brush,x:number,y:number,w:number,h:number,p:Paint){
  for(let j=-h;j<=h;j++){
    const a=round(w*(1-abs(j)/h))
    rect(g,black,x-a-1,y+j,2*a+3,1)
    rect(g,p.trim,x-a,y+j,2*a+1,1)
    rect(g,p.lamp,x-a,y+j,a+1,1)
    if(j<=1)rect(g,white,x,y+j,1,1)
  }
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
function disc(g:Brush,x:number,y:number,r:number,h:number,c:string,l:string,s:string){
  oval(g,black,x,y,r+1,h+1)
  oval(g,s,x,y,r,h)
  oval(g,c,x-1,y-1,r-1,h-1)
  oval(g,l,x-2,y-2,r-3,Math.max(1,h-3))
  oval(g,c,x+1,y,h===4?r-3:r-2,Math.max(1,h-3))
}
function visitor(g:Brush,x:number,y:number,p:Paint,a:number){
  g.save();g.translate(x,y)
  for(const i of [-2,-1,1,2]){
    const u=i*6+sin(a+i)*2
    line(g,black,5,i*2,4,u,12)
    line(g,p.base,3,i*2,4,u,12)
    rect(g,p.trim,u-1,10,2,2)
  }
  oval(g,black,0,-1,12,11)
  oval(g,p.shade,0,-1,11,10)
  oval(g,p.base,-1,-2,10,9)
  oval(g,p.rim,-2,-4,8,7)
  for(const s of signs){
    oval(g,black,5*s,1,5,4)
    const r=sin(a*.6)>.985?1:3
    oval(g,p.lamp,5*s,1,3,r);rect(g,black,5*s+sin(a),-1,1,r+1)
  }
  gem(g,0,-6,3,4,p)
  g.restore()
}

// The great saucer carries an entire court. Its lower drum turns in the
// opposite direction from the lit observation windows above it.
function ship(g:Brush,p:Paint,a:number,big:boolean,charge:number){
  const r=big?74:34,b=big?-45:-22
  if(big){
    for(const s of signs){
      arm(g,s*40,-49,s*55,-74,9)
      arm(g,s*55,-74,s*45,-88,6)
      gem(g,s*45,-89+sin(a)*3,6,10,p)
      glint(g,s*45,-93+sin(a)*3,p.lamp)
      for(let i=0;i<3;i++){
        const x=s*(24+i*14),end=-4-i*4+sin(a+i)*4
        line(g,black,9,x,-42,x-s*7,end-5)
        line(g,p.base,6,x,-42,x-s*7,end-5)
        line(g,p.rim,2,x-2,-42,x-s*7-2,end-5)
        gem(g,x-s*7,end-6,4,7,p)
      }
    }
    disc(g,0,-26,52,15,p.base,p.rim,p.shade)
  }else for(const s of signs){
    const u=round(15+charge*9)
    arm(g,s*21,-22,s*u,-9)
    line(g,black,6,s*u,-9,s*(u-6),-2)
    line(g,p.trim,3,s*u,-9,s*(u-6),-2)
  }
  const y=big?-19:-10
  disc(g,0,y,big?34:14,big?11:6,p.base,p.rim,p.shade)
  oval(g,black,0,y+3,big?24:10,big?7:4)
  oval(g,p.trim,0,y+3,big?20:8,big?5:3)
  oval(g,p.lamp,0,y+3,big?12:5,big?4:2)
  glint(g,0,y+3,white,round(3+charge*6))
  disc(g,0,b,r,big?18:9,p.shade,p.base,black)
  const n=big?28:15
  for(let i=0;i<n;i++){
    const q=a*.43+i*tau/n
    if(sin(q)<0)continue
    const x=cos(q)*(r-3),d=sin(q)*(big?14:7)
    rect(g,i%3===0?p.trim:p.lamp,x-2,b+d,big?6:3,big?3:2)
  }
  disc(g,0,b-(big?7:4),r-1,big?17:9,p.base,p.rim,black)
  disc(g,0,b-(big?10:5),r-(big?15:6),big?14:7,p.shade,p.rim,p.base)
  if(big){
    for(const d of signs)visitor(g,34*d,b-15,p,a+d)
    oval(g,black,0,b-22,32,27)
    oval(g,p.lamp,0,b-22,31,26)
    oval(g,p.shade,0,b-22,29,25)
    oval(g,p.base,-2,b-25,26,21)
    oval(g,black,0,b-20,22,20)
    visitor(g,0,b-23,p,a)
    for(const d of signs){
      line(g,p.rim,2,d*9,b-29,d*15,b-35)
      glint(g,d*15,b-35,p.lamp,2)
    }
    oval(g,white,-15,b-40,5,2)
    glint(g,-21,b-35,p.lamp,4)
    disc(g,0,b-2,44,8,p.shade,p.base,black)
    for(let i=0;i<19;i++){
      const q=i*tau/19-a*.6
      if(sin(q)>0)rect(g,i%3===0?p.lamp:p.trim,cos(q)*42-2,b-4+sin(q)*6,4,2)
    }
    gem(g,0,b+1,9,12,p)
  }else{
    oval(g,black,0,b-10,16,13);oval(g,p.lamp,0,b-10,15,12)
    oval(g,p.shade,0,b-10,14,11)
    visitor(g,0,b-10,p,a)
    oval(g,white,-7,b-17,3,1)
    disc(g,0,b-1,19,5,p.base,p.rim,p.shade)
    for(const s of signs)rect(g,p.lamp,s*11-3,b-1,6,2)
  }
}
function probe(g:Brush,p:Paint,a:number,charge:number){
  for(const d of signs){
    const x=round((15+charge*3)*d)
    arm(g,x,-16,6*d,-19,5)
    line(g,black,5,x,-14,x+d*2,-26+sin(a)*3)
    line(g,p.rim,3,x,-14,x+d*2,-26+sin(a)*3)
    gem(g,x,-12,3,6,p)
  }
  disc(g,0,-17,12,12,p.base,p.rim,p.shade)
  oval(g,black,2,-17,9,9)
  oval(g,p.lamp,3,-17,7,7)
  oval(g,p.base,4,-17,5,5)
  oval(g,black,5,-17+sin(a),3,4)
  glint(g,2,-20,white,1+round(charge*4))
  for(const d of signs)rect(g,p.trim,d*4-1,-6,3,3)
}
function sentinel(g:Brush,p:Paint,a:number,charge:number){
  for(const s of signs){
    const dx=s*9+sin(a)*2
    arm(g,0,-21,dx,-5)
    panel(g,dx-4,-9,9,9,p.base,p.rim,p.shade)
    rect(g,p.lamp,dx-2,-4,5,2)
    arm(g,-3,-26,-17,-33+s*5)
    line(g,black,6,-17,-33+s*5,-24,-36+s*10)
    line(g,p.trim,3,-17,-33+s*5,-24,-36+s*10)
  }
  panel(g,-11,-34,21,17,p.base,p.rim,p.shade)
  gem(g,0,-22,5,7,p)
  arm(g,0,-37,-7,-50,6)
  gem(g,-8,-49,4,6,p)
  disc(g,0,-37,14,10,p.base,p.rim,p.shade)
  rect(g,black,-5,-40,19,7)
  line(g,p.lamp,2,-3,-38,11,-36)
  rect(g,white,9,-38,2,2)
  arm(g,0,-27,15,-21)
  panel(g,10,-26,15,10,p.base,p.rim,p.shade)
  panel(g,21,-27,6,12,steel,shine,p.shade)
  glint(g,26,-21,p.lamp,2+round(charge*5))
  panel(g,-15,-30,12,13,p.base,p.rim,p.shade)
  gem(g,-9,-23,4,5,p)
}
let figure:Brush|undefined
function cell(g:Brush,p:Paint,a:number,m:Pose,tick:number,quiet:boolean){
  disc(g,0,-7,26,7,metal,p.rim,p.shade)
  panel(g,-19,-50,38,39,p.shade,p.base,black)
  for(const d of signs){
    panel(g,d*22-4,-48,8,37,p.base,p.rim,p.shade)
    rect(g,p.lamp,d*22-2,-43,2,24)
  }
  const k=m.prisoner?.kind
  if(k){
    const body=figure??=canvas(76,68)
    body.clearRect(0,0,76,68)
    body.save()
    body.translate(38,53)
    sprite(body,k,0,'idle',false,false,0,undefined,undefined,gait(k,m.prisoner?.from??0,tick*1000/60,false,quiet))
    body.restore()
    const n=['fireDrake','dragon','ufo','tank'].includes(k) ? .72 : 1
    g.drawImage(body.canvas,-38*n,-53*n-15+round(sin(a)*2),76*n,68*n)
  }
  for(let i=-1;i<=1;i++){
    rect(g,p.trim+'3d',i*12-1,-47,3,36)
    rect(g,white+'5c',i*12,-47,1,36)
  }
  const y=-28+sin(a*.8)*15
  rect(g,p.lamp+'74',-17,y,34,2)
  disc(g,0,-51,26,8,p.base,p.rim,p.shade)
  gem(g,0,-57,5,7,p)
  panel(g,-7,-15,15,13,p.base,p.rim,p.shade)
  stamp(g,['..www..','.w...w.','.w...w.','wwwwwww','www.www','www.www','wwwwwww'],-3,-13,{w:p.lamp})
}


function stack(g:Brush,x:number,y:number,p:Paint,a:number){
  panel(g,x-6,y,13,41,p.base,p.rim,p.shade)
  for(let j=0;j<3;j++){
    panel(g,x-8,y-3+j*14,17,6)
    rect(g,p.trim,x-6,y-2+j*14,12,1)
  }
  rect(g,p.lamp,x-6,y-4,13,2)
  for(let i=0;i<7;i++){
    const d=(i/7+a*.13)%1
    oval(g,i%2?navy+'bb':metal+'cc',x+round(d*d*15),y-7-20*d,4+d*4,4+d*3)
    rect(g,p.trim,x+sin(i+a)*4,y-4-24*d,2,2)
  }
}
function press(g:Brush,p:Paint,a:number,building:boolean,level:number){
  for(const s of signs){
    stack(g,s*42,-82,p,s+a+3)
    if(level>=2)stack(g,s*26,-89,p,a+1+s)
    panel(g,s*42-20,-53,41,47,p.base,p.rim,p.shade)
    panel(g,s*42-23,-37,47,12)
    for(let j=0;j<6;j++){
      const x=s*42-20+j*7
      line(g,j%2?black:p.trim,4,x,-29,x+4,-34)
    }
    for(let j=0;j<3;j++)rect(g,black,s*42-9+j*8,-50,5,10)
  }
  panel(g,-62,-13,125,12)
  for(let i=0;i<15;i++){
    const x=-56+(i*8+a*6)%116
    rect(g,black,x,-11,4,7)
    rect(g,steel,x,-10,2,4)
  }
  for(const s of signs){
    rotor(g,s*45,-17,10,a*s,p)
    const x=s*(56+round(6*sin(a*.62))),y=-62+round(5*sin(a))
    const u=s*(building?31:48),v=building?-47+round(11*cos(a*3)):-44
    arm(g,s*51,-25,x,y,11)
    arm(g,x,y,u,v-7,10)
    rotor(g,x,y,6,a,p)
    panel(g,u-5,v-10,11,11,p.base,p.rim,p.shade)
    rect(g,p.lamp,u-4,v,8,3)
    if(building)glint(g,u,v+4,p.lamp,4)
  }
  panel(g,-30,-68,61,64,p.base,p.rim,p.shade)
  panel(g,-23,-48,47,42,black,steel,p.shade)
  for(let i=-9;i<=9;i++){
    const h=round(18-abs(i)*.9+sin(a*3+i*.79)*5)
    rect(g,p.base,i*2,-12-h,2,h)
    rect(g,p.trim,i*2,-12-h*.67,2,h*.67)
    rect(g,p.lamp,i*2,-12-h*.44,2,h*.44)
  }
  for(let i=-2;i<=2;i++)rect(g,black,i*8-1,-46,3,34)
  // Cam-driven ram behind the furnace port.
  const y=-37+round(building?(1+sin(a*3))*7:2*sin(a*.73))
  panel(g,-21,y,42,6)
  rect(g,p.trim,-19,y+5,38,2)
  panel(g,-33,-10,66,9,p.base,p.rim,p.shade)
  rotor(g,0,-63,23,a*.53,p)
  oval(g,p.lamp,0,-63,10,10)
  oval(g,p.trim,0,-62,7,7)
  oval(g,white,0,-64,4,4)
  for(const s of signs){
    line(g,black,8,s*13,-75,s*15,-93)
    line(g,p.trim,5,s*13,-75,s*15,-93)
    rect(g,shine,s*15-2,-94,4,4)
  }
  if(level>=3)gem(g,0,-96+sin(a)*3,7,12,p)
  for(let i=-1;i<=1;i++)rect(g,level>=i+2?p.lamp:black,i*7-2,-8,5,4)
}
function yard(g:Brush,p:Paint,a:number,active:boolean){
  stack(g,-34,-58,p,a)
  panel(g,-52,-21,104,18,p.base,p.rim,p.shade)
  for(const s of signs){
    panel(g,s*39-6,-60,12,50)
    rotor(g,s*36,-10,9,s*a,p)
    line(g,p.trim,4,s*39,-35,s*39,-48)
  }
  panel(g,-49,-68,98,12,p.base,p.rim,p.shade)
  for(let i=0;i<8;i++)line(g,i%2?gold:black,5,i*11-42,-65,i*11-36,-60)
  panel(g,-25,-36,49,22,black,steel,p.shade)
  const x=round(21*sin(a)),y=active?round(-29+6*sin(a*3)):-46
  arm(g,x,-58,x+1,y,7)
  rotor(g,x,-62,7,a,p)
  if(active)glint(g,x,y+3,p.lamp,9)
  for(let i=0;i<6;i++)rect(g,p.lamp,-20+i*7,-24,4,6+4*sin(i+a*2))
}
function relay(g:Brush,p:Paint,a:number){
  panel(g,-16,-11,33,10)
  panel(g,-11,-28,23,19,p.base,p.rim,p.shade)
  rect(g,black,-7,-24,14,11)
  for(let j=-1;j<=1;j++)rect(g,p.trim,j*4-1,-23,2,9)
  for(let j=0;j<3;j++)disc(g,0,-26-j*5,15-j,4,p.base,p.trim,p.shade)
  for(const s of signs){
    arm(g,10*s,-27,16*s,-44)
    arm(g,16*s,-44,11*s,-56)
    panel(g,s*11-3,-60,7,8,p.base,p.rim,p.shade)
    line(g,p.lamp,1,11*s,-56,s*5,-49+sin(a)*4)
  }
  gem(g,0,-48+sin(a)*3,7,11,p)
  glint(g,-2,-50+sin(a)*3,white,round(3+sin(a*2)))
}
function collector(g:Brush,p:Paint,a:number,loaded:boolean){
  for(const s of signs){
    const u=loaded?6:10
    arm(g,7*s,-16,12*s,-6,5)
    line(g,black,5,12*s,-6,u*s,0)
    line(g,p.trim,2,12*s,-6,u*s,0)
    rect(g,p.lamp,11*s-1,-9,3,3)
    panel(g,14*s-4,-22,9,10,p.base,p.rim,p.shade)
    rect(g,p.lamp,14*s-2,-14,4,3)
    rect(g,steel,14*s-1,-27,3,6)
    const r=round(3+abs(cos(a*4))*5)
    rect(g,black,14*s-r,-26,2*r,3)
    rect(g,p.trim,14*s-r+1,-26,2*r-2,1)
    rect(g,p.lamp,14*s-r,-25,3,1)
  }
  panel(g,-10,-23,21,13,p.base,p.rim,p.shade)
  rect(g,black,-6,-21,15,7)
  rect(g,p.lamp,round(1+sin(a)*3),-20,5,4)
  rect(g,steel,-1,-29,3,6)
  glint(g,0,-29,p.lamp,2)
}
function crawler(g:Brush,p:Paint,a:number,charge:number,broken:boolean){
  for(const s of signs)for(const rank of [0,1]){
    const gait=sin(a*2+s*PI*.5+rank*PI),dx=round(gait*4)
    const x=s*(32-rank*15)+dx,y=round(-4-Math.max(0,cos(a*2+s*PI*.5+rank*PI))*4)
    const k=s*(31-14*rank),d=-26+round(2*gait)
    arm(g,10*s,-21,k,d,9)
    arm(g,k,d,x,y,7)
    panel(g,x-6,y-3,13,7,p.base,p.rim,p.shade)
    panel(g,k-5,d-5,11,11,p.base,p.rim,p.shade)
    rect(g,p.lamp,k-3,d-2,6,3)
    rect(g,steel,x-4,y-2,3,3)
    rect(g,steel,x+1,y-2,3,3)
  }
  const y=-37+round(sin(a*2))
  panel(g,-23,y,46,21)
  panel(g,-18,y-8,35,21,p.base,p.rim,p.shade)
  for(let i=-2;i<=2;i++){
    rect(g,black,i*6-2,y-3,4,9)
    rect(g,p.trim,i*6-1,y-2,2,5)
    line(g,black,2,i*6-2,y+14,i*6+1,y+10)
    line(g,p.trim,2,i*6+1,y+14,i*6+4,y+10)
  }
  if(!broken){
    panel(g,-9,y-14,22,10)
    arm(g,8,y-8,33,y-13+8*charge,10)
    panel(g,29,y-19+8*charge,11,14,p.base,p.trim,p.shade)
    rect(g,p.lamp,38,y-17+8*charge,3,8)
    glint(g,40,y-13+8*charge,p.lamp,2+round(charge*6))
  }else{
    for(let i=0;i<8;i++){
      const n=(i/8+a*.26)%1
      rect(g,i%2?p.lamp:p.trim,cos(i)*9+n*6,y-5-24*n,3,3)
    }
    line(g,black,4,10,y-8,2,y+6)
    line(g,red,2,10,y-8,2,y+6)
  }
  rotor(g,-13,y+3,9,a*.8,p)
  disc(g,11,y+7,11,9,p.base,p.rim,p.shade)
  oval(g,black,13,y+7,7,6)
  oval(g,broken?red:p.lamp,14,y+7,5,4)
  rect(g,white,14,y+5,2,2)
}
function wyrm(g:Brush,p:Paint,a:number,charge:number){
  // A single chain of articulated steel vertebrae. Each wing is a fan of
  // blades, with the second hinge one beat behind the shoulder.
  const beat=round(11*sin(a)),y=-24+round(sin(a)*3)
  for(const layer of [1,0]){
    const u=layer?11:-9,v=y-29+beat-layer*8
    const tip=u-34,d=v-6+round(sin(a-.72)*11)
    arm(g,3,y,u,v,7);arm(g,u,v,tip,d,7)
    // Copper ribs retract independently, revealing a luminous web.
    for(let edge=1;edge>=0;edge--)for(let i=0;i<32;i++){
      const x=u-i,j=v+(d-v)*(i/34)
      const height=9+(1+cos(i*.59))*3+sin(i*.104)*12-beat*.27
      if(edge)line(g,black,4,x,j,x-10,j+height)
      else line(g,layer?p.shade:p.base,3,x,j+1,x-10,j+height-1)
    }
    for(let i=0;i<4;i++){
      const x=u-10*i,j=v+(d-v)*(10*i/34)
      const height=17+sin(i*1.04)*12-beat*.27
      line(g,black,4,x,j,x-10,j+height)
      line(g,layer?p.base:p.trim,2,x,j,x-10,j+height)
      rect(g,p.lamp,x-11,j+height-2,3,3)
    }
    line(g,black,6,u,v,tip,d)
    line(g,p.rim,4,u,v,tip,d)
    line(g,p.trim,1,u,v-1,tip,d-1)
    rotor(g,u,v,5,a,p)
  }
  for(let i=0;i<12;i++){
    const x=-58+i*7,d=y+9+sin(a+i*.54)*5-i*1.1-Math.max(0,i-8)*4,r=Math.min(8,3+i)
    line(g,black,4,x,d-3,x-4,d-r-4)
    line(g,p.trim,2,x,d-3,x-4,d-r-4)
    disc(g,x,d,r,r,p.base,p.rim,p.shade)
    rect(g,black,x-2,d,5,4)
    rect(g,p.lamp,x-1,d,3,2)
  }
  for(const i of [-1,1]){
    const x=i*11,d=y+5+sin(a+i)*3
    arm(g,x,d,x-7,d+9,6)
    for(const k of [0,3])line(g,p.trim,2,x-8+k,d+9,x-4+k,d+14)
  }
  const tip=round(y-19+sin(a+.4)*4)
  for(const i of [0,10]){
    line(g,black,7,27+i,tip-4,16+i,tip-22)
    line(g,p.trim,4,27+i,tip-4,16+i,tip-22)
    line(g,white,1,25+i,tip-6,15+i,tip-22)
  }
  panel(g,21,tip-11,24,21,p.base,p.rim,p.shade)
  panel(g,38,tip-2,19,9,p.base,p.rim,p.shade)
  rect(g,black,51,tip,3,2)
  line(g,black,7,32,tip+6,52,tip+12+charge*6)
  line(g,p.trim,4,32,tip+6,52,tip+12+charge*6)
  for(let i=0;i<4;i++)rect(g,white,40+i*4,tip+6,2,3)
  line(g,black,7,29,tip-7,42,tip-3)
  line(g,p.lamp,3,32,tip-6,41,tip-3)
  glint(g,54,tip+8,p.lamp,2+round(charge*5))
}

// Reuse one integer-resolution buffer for all machines. Fractional world
// zoom only scales the completed sprite, keeping the outlines closed.
const anchor=148
let buffer:Brush|undefined
function hull(m:Pose,tick:number,a:number,level=1,quiet=false){
  const g=buffer??=canvas(192,168)
  g.clearRect(0,0,192,168)
  g.save()
  g.translate(96,anchor)
  const p=paint(m),c=m.cast
  const charge=c?sat((tick-c.at)/Math.max(1,c.wind)):0
  switch(m.role){
    case 'mother':ship(g,p,a,true,charge);break
    case 'harvester':ship(g,p,a,false,charge);break
    case 'probe':probe(g,p,a,charge);break
    case 'sentinel':sentinel(g,p,a,charge);break
    case 'cage':cell(g,p,a,m,tick,quiet);break
    case 'forge':press(g,p,a,c?.kind==='build',level);break
    case 'yard':yard(g,p,a,c?.kind==='build');break
    case 'relay':relay(g,p,a);break
    case 'walker':crawler(g,p,a,charge,m.ruptured!==undefined);break
    case 'drone':collector(g,p,a,!!m.loaded);break
    case 'wyrm':
      if(m.drake){
        g.save();g.scale(1.45,1.45)
        sprite(g,'fireDrake',0,'idle',false,false,0,undefined,undefined,round(a*2)%8)
        g.restore()
      }else wyrm(g,p,a,charge)
      break
  }
  if(m.learned && m.role==='sentinel'){
    const heal=m.learned==='repair'
    const c=heal?mint:gold
    panel(g,-7,-37,15,15,black,c,navy)
    stamp(g,heal?['..g..','..g..','ggggg','..g..','..g..']:['ggggg','g...g','g...g','.g.g.','..g..'],-2,-32,{g:c})
    if(heal)glint(g,0,-28,mint,4)
  }
  if(m.ally){
    const y=-sizes[m.role].h*.45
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
  wash(g,x,y,r,c+'24')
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
    oval(b,lock?'#96176666':'#ce132e64',0,0,32,32)
    // A quarter of the timer is present on every side, even when an
    // incoming walker or the ship itself obscures an entire quadrant.
    for(const [width,color] of [[5,black],[3,'#e12a33']] as const){
      for(let i=0;i<48;i++){
        const a=i*tau/48,d=(i+1)*tau/48
        const c=width===3&&i%12<beat?(hot?white:accent):color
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
    rect(g,'#d939ba53',i,-h,3,h*2)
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
  rect(g,black,-width/2-1,-2,width+2,core?8:6)
  rect(g,navy,-width/2,0,width,core?4:2)
  rect(g,m.ally?mint:captive?gold:'#ff6748',-width/2,0,Math.max(1,width*m.hp/m.max),core?4:2)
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
