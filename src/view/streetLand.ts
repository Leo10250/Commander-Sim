import { bridge, field, flag, homes, lamps, river, stall, streetSize, trees } from '../game/streetMap'
import { canvas, oval, random, rect, type Brush } from './art'

const {width:W,height:H}=streetSize
const {floor,round,abs,sin,cos}=Math
export const ink='#282139'
export function line(g:Brush,c:string,x:number,y:number,u:number,v:number,w=1){
  const n=Math.max(1,Math.ceil(Math.max(abs(u-x),abs(v-y))))
  for(let i=0;i<=n;i++)rect(g,c,x+(u-x)*i/n,y+(v-y)*i/n,w,w)
}

export function rock(g:Brush,x:number,y:number,r:number){
  oval(g,'#203d4e88',x+1,y,r+1,Math.max(1,r*.48))
  oval(g,'#484463',x,y-r*.41,r,r*.72)
  oval(g,'#777691',x-1,y-r*.6,r*.84,r*.64)
  oval(g,'#a4a1ad',x-r*.24,y-r*.84,r*.6,r*.34)
  rect(g,'#e3d6c4',x-r*.55,y-r,r*.64,1)
  rect(g,'#5f5972',x+r*.32,y-r*.6,Math.max(1,r*.27),r*.55)
}
function blooms(g:Brush,x:number,y:number,rand:()=>number){
  const color=['#fff6d5','#ffe05d','#fff6d5','#ff95ae','#d4c0ff'][floor(rand()*5)]
  for(let i=0;i<4;i++){
    const a=x+floor(rand()*14)-7,b=y+floor(rand()*8)-4
    rect(g,'#346046',a-1,b+1,4,2)
    rect(g,'#86b83d',a-2,b,2,2)
    rect(g,'#bad14e',a+2,b-1,2,2)
    rect(g,'#9a644c',a-1,b-1,3,2)
    rect(g,color,a-1,b-2,3,1)
    rect(g,color,a,b-3,1,3)
    rect(g,'#ffb046',a,b-2,1,1)
  }
}
const oak=['#142d42','#144644','#196452','#29825a','#50a64c','#94c957','#cde965']
const pink=['#542649','#8b3461','#b04770','#da5e83','#f387a2','#ffadbc','#ffdad3']
function clump(g:Brush,rng:()=>number,p:string[],x:number,y:number,r:number,light:number){
  // Overlapping leaf clusters, lit on the upper left.
  const base=1+light
  oval(g,p[base-1],x,y,r,r*.68)
  for(let j=0;j<11;j++){
    const a=j*.6
    oval(g,p[base-1],x+sin(a)*r*.8,y+cos(a)*r*.54,r*.34,r*.23)
  }
  oval(g,p[base],x-1,y-r*.13,r*.97,r*.63)
  for(let j=0;j<21;j++){
    const a=rng()*6.28,d=rng()
    const u=x+r*(d*sin(a)*.8-.15),v=y+r*(d*cos(a)*.52-.22)
    oval(g,p[base+(v<y-r*.18?1:0)],u,v,r*(.16+rng()*.16),r*.16)
  }
  for(let j=0;j<10;j++){
    const u=x+(rng()-.66)*r*1.45,v=y-(.44+rng()*.34)*r
    rect(g,p[base+2],u,v,2+rng()*2,1)
    rect(g,p[base+2],u+1,v-1,2,1)
  }
}
function crown(g:Brush,kind:typeof trees[number]['kind'],s:number,rng:()=>number){
  const trunk=(u:number,v:number,x:number,y:number,w:number)=>{
    line(g,ink,u-w*.5,v,x-w*.5,y,w)
    line(g,'#754335',u-w*.36,v+1,x-w*.36,y,w*.68)
    line(g,'#be733f',u-w*.36,v+1,x-w*.36,y,w*.24)
  }
  trunk(0,-34,0,-8,9*s)
  for(let i=0;i<6;i++){
    const half=round((4+i*i*.19)*s)
    rect(g,ink,-half,-6+i,2*half+1,1)
    rect(g,'#774332',-half+1,-6+i,half*2-2,1)
    rect(g,'#c37838',-half+1,-6+i,2,1)
    rect(g,'#482638',1,-6+i,2+i*.45,1)
  }
  line(g,'#ac6235',-2,-11,-4,-1,2)
  for(const side of [-1,1]){
    const x=side*8*s
    line(g,'#282235',x,-3,x+side*3,-1,2)
    rect(g,'#467636',x,-1,4,2)
    rect(g,'#9fb342',x+2,-3,2,3)
  }
  if(kind==='pine'){
    const pal=['#142339','#15304a','#1d5158','#28737a','#42988b','#78bca2','#bfdfae']
    for(let k=0;k<4;k++){
      const w=(23-k*4)*s,top=(-47-10*k)*s,h=(32-k*3)*s
      for(let j=0;j<5;j++){
        const col=pal[j+Math.min(1,Math.floor(k/2))]
        const shift=round((1-j)*s)
        for(let i=-w;i<=w;i++){
          const f=abs(i/w),b=top+h-(1-f)*4*s+sin(i*.66)*2+sin(i*1.23)
          const a=top+h*(.89*f**.74)
          const end=b-([0,3,6,11,14][j])*s
          if(end>=a)rect(g,col,i+shift,a,1,end-a+1)
        }
      }
      for(let j=0;j<12;j++){
        const x=(rng()-.6)*w*1.5,y=top+h*(.89*abs(x/w)**.74)
        line(g,pal[x<0?6:4],x,y,x+Math.sign(x)*3,y+4)
      }
    }
    return
  }
  trunk(0,-18,-16*s,-36*s,5*s)
  trunk(0,-20,17*s,-34*s,5*s)
  const p=kind==='cherry'?pink:oak
  for(const [x,y,r,l] of [[1,-34,26,0],[-17,-30,14,0],[19,-32,15,0],[-2,-28,15,1],
    [-20,-38,14,1],[18,-40,15,1],[2,-45,20,1],[-13,-47,14,2],[12,-51,13,2],
    [-4,-57,14,3],[-24,-35,9,2],[-8,-38,8,2],[8,-33,9,1]]){
    clump(g,rng,p,x*s,y*s,r*s,l)
  }
  for(let i=0;i<48;i++){
    const x=(rng()-.5)*50*s,y=(-29-rng()*26)*s
    const light=y<-44*s?5:3
    rect(g,p[light],x,y,3,1)
    rect(g,p[light+1],x+1,y-1,1,2)
  }
}

const roadY=(x:number)=>350-9*sin(x*.013+1)*Math.min(1,abs(x-bridge.x)/100)
export function roads(x:number,y:number){
  const main=abs(y-roadY(x))-(24+6*cos(x*.022))
  let lane=main
  if(y>=267&&y<352){
    lane=Math.min(lane, abs(x-314)-13,abs(x-493)-25,abs(x-662)-13)
  }
  if(y>350){
    lane=Math.min(lane,abs(x-(487-36*sin((y-350)*.014)))-18)
    if(y<464)lane=Math.min(lane,abs(x-244)-12)
    if(y<503)lane=Math.min(lane,abs(x-(702+4*sin(y*.04)))-10)
    if(x>=362&&x<=462)lane=Math.min(lane,abs(y-490)-12)
  }
  if(x>=386&&x<=613)lane=Math.min(lane,abs(y-(240+sin(x*.05)*3))-9)
  if(y<=350)lane=Math.min(lane,abs(x-(390+sin(y*.04)*5))-10)
  if(y>238&&y<=350)lane=Math.min(lane,abs(x-(609+sin(y*.05)*4))-8)
  return lane
}
const greens=['#40745a','#488057','#548b56','#5c9457','#6a9d56','#75a655','#85b056']
const earth=['#aa7951','#c18a56','#d39a5a','#e3ac68','#edba75','#f3c982']
function paintGround(g:Brush,rand:()=>number,lanes=roads,settled=true){
  const image=g.createImageData(W,H)
  const rgb=(s:string)=>[1,3,5].map(i=>parseInt(s.slice(i,i+2),16))
  const turf=greens.map(rgb),sand=earth.map(rgb)
  for(let y=0;y<H;y++){
    const bank=river(y)
    for(let x=0;x<W;x++){
      const u=x-x%3,v=y-y%2
      const m=sin(u*.036+v*.03)+cos(u*.015-v*.067)+sin(u*.105+v*.11)*.44+sin(u*.21-v*.08)*.28
      const r=rand()
      const edge=lanes(x,y)+m*1.8+sin(u*.35+v*.44)*1.25+r*1.8
      const riverEdge=Math.min(abs(bank.left-x),abs(bank.right-x))+r*2
      const grade=2.9+m*.83+(r-.5)*.46
      const c=edge<0?sand[Math.max(0,Math.min(5,floor(3.95+m*.38+r*.32-Math.max(0,edge+5)*.58)))]:
        turf[Math.max(0,Math.min(6,floor(grade-(riverEdge<10?1:0)+(edge<3?.8:0))))]
      const i=(y*W+x)*4
      image.data[i]=c[0];image.data[i+1]=c[1];image.data[i+2]=c[2];image.data[i+3]=255
    }
  }
  g.putImageData(image,0,0)
  for(let i=0;i<13800;i++){
    const x=round(rand()*W),y=round(rand()*H),d=lanes(x,y)
    if(d<0){
      const r=rand()
      rect(g,r<.4?'#aa603342':'#fff1b85c',x,y,rand()*6+1,r<.18?2:1)
      if(r<.06){
        rect(g,'#a96b46',x,y,4,2)
        rect(g,'#f9d38b',x-1,y-1,4,2)
      }
    } else {
      rect(g,rand()<.5?'#315f493d':'#b8d76350',x,y,rand()*5+2,rand()*2+1)
      if(rand()<.24){
        rect(g,'#2a664955',x,y,5,2)
        rect(g,'#9ec548',x,y-1,2,2)
        rect(g,'#b3ce5a',x+2,y-2,1,3)
        rect(g,'#87b552',x+4,y-1,1,2)
      }
    }
  }
  for(let i=0;i<640;i++){
    const x=round(rand()*W),y=round(rand()*H)
    if(lanes(x,y)<6)continue
    if(rand()<.72)blooms(g,x,y,rand)
    else rock(g,x,y,2+floor(rand()*3))
  }
  if(settled)for(const h of homes){
    const front=h.y-(h.kind==='hall'?10:3)
    oval(g,'#1f39494a',h.x+5,front-h.d*.35,h.w+10,h.d*.55)
    oval(g,'#21223a65',h.x,front-h.d*.33,h.w,h.d*.47)
    if(h.kind==='hall'){
      for(let j=0;j<4;j++){
        for(let i=-3;i<=3;i++){
          const u=h.x+8*i+(j%2)*3-1,v=h.y+1+j*4
          rect(g,'#997668',u-4,v,8,4)
          rect(g,['#c5a58a','#debc99','#c9ab8a'][floor(rand()*3)],u-4,v,7,3)
          rect(g,'#f0d2a4',u-4,v,5,1)
        }
      }
      for(const side of [-1,1])for(let i=0;i<5;i++){
        const x=h.x+side*(35+i*9)
        clump(g,rand,oak,x,h.y-4,8+rand()*2,i%2+1)
        blooms(g,x,h.y-3,rand)
      }
    }
    for(const side of [-1,1]){
      const u=h.x+side*h.w
      for(let i=0;i<5;i++)blooms(g,u-8+rand()*16,h.y+rand()*8,rand)
    }
  }
  for(const tree of trees){
    oval(g,'#153e4666',tree.x+6,tree.y-4,round(26*tree.scale),round(9*tree.scale))
    oval(g,'#1c3949a6',tree.x+1,tree.y-2,round(11*tree.scale),5)
    for(let i=0;i<12;i++){
      const x=tree.x+(rand()-.5)*60,y=tree.y+(rand()-.45)*23
      if(i<3)blooms(g,x,y,rand)
      if(tree.kind==='cherry')rect(g,'#ffacbc',x,y,3,1)
    }
  }
}
function water(g:Brush,rand:()=>number){
  const waves=['#104c86','#145896','#1e77af','#33a7d0','#66cdd6']
  for(let y=0;y<H;y++){
    const {left,right}=river(y)
    rect(g,waves[0],left,y,right-left,1)
    for(const [edge,sign] of [[left,1],[right,-1]]){
      const width=10+sin(y*.13)*3
      const x=sign===1?edge:edge-width
      rect(g,waves[1],x-(sign<0?10:0),y,width+10,1)
      rect(g,waves[2],x,y,width,1)
      rect(g,waves[3],edge-(sign<0?3:0),y,3,1)
      rect(g,'#d6f5da',edge,y,1,1)
      rect(g,'#65493f',edge-(sign>0?4:-1),y,4,1)
      rect(g,'#ac8055',edge-(sign>0?5:-3),y,2,1)
    }
    for(let j=0;j<3;j++){
      const u=left+4+rand()*(right-left-20)
      rect(g,waves[1+floor(rand()*2)],u,y,2+rand()*9,1)
    }
  }
  for(let y=3;y<H;y+=4+floor(rand()*10)){
    const {left,right}=river(y)
    for(const x of [left,right]){
      if(rand()<.68){
        const a=x+(rand()-.5)*9
        rock(g,a,y,4+rand()*5)
        rock(g,a+6,y+1,3)
        rect(g,'#b7f4ff',a-4,y+2,6,1)
      }else {
        for(let i=0;i<10;i++){
          const a=x+rand()*8-4
          line(g,i%2?'#528f3c':'#a9bd41',a,y,a+(rand()-.5)*9,y-4-rand()*9,2)
        }
      }
    }
  }
  const {x,y,halfLength:w,halfWidth:h}=bridge
  rect(g,'#14315590',x-w+4,y-h+4,w*2-2,2*h+6)
  for(let i=-w;i<w;i+=8){
    rect(g,'#543934',x+i,y-h,8,h*2)
    rect(g,rand()<.4?'#bb7241':'#cf8950',x+i,y-h,7,h*2-2)
    rect(g,'#f6bf71',x+i,y-h,1,h*2-3)
    rect(g,'#865137',x+i+5,y-h+rand()*13,1,21)
    for(let j=0;j<6;j++)rect(g,j%2?'#99573888':'#ffc67799',x+i+rand()*5,y-h+rand()*40,1,3+rand()*6)
    rect(g,'#65342f66',x+i,y-h,7,6)
    for(const j of [-1,1])rect(g,'#593e3a',x+i+3,y+j*(h-6),2,2)
  }
}
export function rail(g:Brush,x:number,y:number,width:number,n:number){
  const step=width/n
  for(const b of [y-7,y-14]){
    rect(g,ink,x,b,width,5)
    rect(g,'#bb7243',x,b+1,width,2)
    rect(g,'#ffd189',x,b+1,width,1)
  }
  for(let i=0;i<=n;i++){
    const a=x+i*step
    rect(g,ink,a-3,y-17,7,18)
    rect(g,'#845139',a-2,y-15,5,14)
    rect(g,'#d79955',a-2,y-14,2,13)
    rect(g,'#f6c273',a-2,y-16,5,2)
    rect(g,'#ffe6a1',a-2,y-16,2,1)
    rect(g,'#484152',a-2,y-11,5,2)
    rect(g,'#aea49e',a-2,y-11,2,1)
  }
}

function grain(g:Brush,rand:()=>number){
  const {x,y,w,d}=field
  rect(g,'#62452e',x-w,y-d,w*2,d)
  for(let j=0;j<5;j++){
    const b=y-d+j*11
    rect(g,'#915a31',x-w,b+1,w*2,6)
    for(let i=-w;i<w;i+=4){
      const a=x+i,h=5+rand()*6
      line(g,'#b56715',a,b+5,a+2,b-h,2)
      line(g,'#e6921d',a,b+4,a-2,b-h+3,2)
      line(g,'#f6c130',a,b+2,a+3,b-h+1,2)
      rect(g,'#ffea74',a+2,b-h,2,4)
      rect(g,'#fff7c9',a+3,b-h,1,1)
    }
  }
  rail(g,x-w,y+2,w*2,5)
  for(let i=0;i<5;i++)blooms(g,x-w+rand()*w*2,y+4,rand)
}
function canopy(g:Brush){
  const {x,y}=stall
  rect(g,ink,x-26,y-30,53,30)
  rect(g,'#6a3a34',x-23,y-22,47,19)
  rect(g,'#edad5e',x-25,y-30,2,28)
  rect(g,'#edad5e',x+22,y-30,2,28)
  for(let i=-29;i<29;i++){
    const a=abs(i)
    const top=y-42+Math.max(0,a-20)*1.9
    const c=floor((i+29)/8)%2
    rect(g,ink,x+i,top,1,y-20-top)
    if(a<29)rect(g,c?'#2451ae':'#e5bf89',x+i,top+2,1,y-23-top)
    if(a<28)rect(g,c?'#3889e3':'#fff3cd',x+i,top+3,1,y-27-top)
  }
  rect(g,'#a16138',x-28,y-8,56,8)
  rect(g,'#fcd081',x-28,y-9,56,2)
  for(let i=0;i<3;i++){
    for(let j=0;j<5;j++){
      oval(g,['#db4339','#9fc744','#f4ab3b'][i],x-23+i*18+j*3,y-11-(j%2)*3,2,2)
      rect(g,'#ffe690',x-24+i*18+j*3,y-12-(j%2)*3,2,1)
    }
  }
}

export type StreetProp={x:number;y:number;art:HTMLCanvasElement;ox:number;oy:number}
export function streetPart(x:number,y:number,w:number,h:number,paint:(b:Brush)=>void):StreetProp{
  const b=canvas(2*w,h+6)
  b.translate(w-x,h-y)
  paint(b)
  return {x,y,art:b.canvas,ox:w,oy:h}
}
// The street rehearsal paints a settled town. A growing town supplies its
// own road profile and adds independent buildings after the trees and river.
export function streetBase(lanes?:typeof roads){
  const g=canvas(W,H),rand=random(1823),props:StreetProp[]=[]
  paintGround(g,rand,lanes,!lanes)
  water(g,rand)
  for(const {x,y,kind,scale} of trees){
    const size=lanes&&kind==='cherry'&&y<300?scale*.8:scale
    props.push(streetPart(x,y,54,110,b=>{b.translate(x,y);crown(b,kind,size,rand)}))
  }
  return {g,rand,props}
}
export function landscape(){
  const {g,rand,props}=streetBase()
  for(const s of [-1,1]){
    const x=bridge.x,y=bridge.y+bridge.halfWidth*s
    props.push(streetPart(x,y,70,20,b=>rail(b,x-bridge.halfLength,y,2*bridge.halfLength,4)))
  }
  props.push(streetPart(field.x,field.y,80,84,b=>grain(b,rand)))
  props.push(streetPart(stall.x,stall.y,34,50,canopy))
  for(const [x,y] of [...lamps,[flag.x,flag.y],[stall.x,stall.y]])oval(g,'#17213570',x+4,y,10,3)
  return {ground:g.canvas,props}
}

export function stream(g:Brush,t:number){
  for(let i=0;i<186;i++){
    const y=round((i*97+t*(6+i%8))%H)
    if(abs(y-bridge.y)<=bridge.halfWidth)continue
    const b=river(y),x=b.left+4+((i*117)%97)/97*(b.right-b.left-15)
    const z=sin(t*3+i*10)
    rect(g,z>.85?'#d7ffff':z>.3?'#63d4ed':'#399fc7',x,y,4+z*3,1)
    if(z>.93)rect(g,'#d7ffff',x+2,y-1,1,3)
  }
}
