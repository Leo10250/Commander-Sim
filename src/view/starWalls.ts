import { ramparts, wallProgress, type Rampart } from '../game/starWalls'
import { canvas, oval, random, rect, type Brush } from './art'

type Cover = (name:string, art:HTMLCanvasElement, x:number, y:number, w:number, bottom:number, soft?:boolean)=>void
type Phase = 0|1|2|3
type Paint = (g:Brush)=>void
const {round,floor,min,abs} = Math
// Half-street pixels. The light comes from the upper left, as on the hall.
const ink='#271d37', shadow='#46334b', bronze='#7f4321', gold='#e29237', light='#ffdb75', sun='#fff6c1'
const limestone = ['#695372','#9e7778','#b59387','#cdb4a0','#dfc9ac','#f1daba','#fff2d3']
const marble = ['#685576','#967896','#b29da5','#c9b9b9','#ddd0c8','#f9e7d8','#fffbe6']
const violet = ['#371d59','#5e2c88','#893fb1','#cf80e7']
const azure = ['#1b235f','#1b3d9b','#306ad2','#77c6ff']

// The same pair of jambs can appear at four gates. Cache artwork by shape
// and material. Give each individual sprite its own cutaway key.
const pieces = new Map<string,HTMLCanvasElement>()
function piece(key:string,width:number,height:number,paint:Paint) {
  let art=pieces.get(key)
  if(!art){
    const g=canvas(width,height)
    paint(g)
    art=g.canvas
    pieces.set(key,art)
  }
  return art
}

function masonry(g:Brush,stone:string[],x:number,y:number,w:number,h:number,seed:number) {
  const rand=random(seed)
  rect(g,shadow,x,y,w,h)
  for(let top=y,row=0;top<y+h;top+=10,row++){
    const rh=min(y+h-top,10)
    for(let left=x;left<x+w;){
      const width=min(w+x-left,round((row%2&&left===x?9:17)+rand()*8))
      const size=width-1
      const tone=rand()<.14?2:rand()<.34?4:3
      rect(g,stone[0],left,top,size,rh-1)
      rect(g,stone[tone],left+1,top+1,size-2,rh-4)
      rect(g,stone[tone+1],left,top+1,2,rh-3)
      rect(g,stone[tone+2],left+1,top,size-2,1)
      rect(g,stone[tone-1],left+2,top+rh-3,size-4,1)
      if(size>11){
        const fleck=left+floor(rand()*(size-7))+2
        rect(g,stone[tone-1],fleck,top+4,3,1)
        if(rand()<.45)rect(g,stone[tone+1],fleck+2,top+5,2,1)
        rect(g,'#fff6dd60',left+3,top+1,round(size*.48),1)
        rect(g,'#8b5b7047',left+size-6,top+rh-4,5,2)
        if(rand()<.64){
          rect(g,'#ffebc960',left+4,top+3,2,1)
          rect(g,'#ffefda94',left+3,top+4,1,1)
        }
        if(rand()<.21){
          rect(g,stone[0],left+size-4,top,4,2)
          rect(g,stone[tone+1],left+size-4,top+2,3,1)
        }
      }
      left+=width
    }
  }
}

function cornice(g:Brush,stone:string[],x:number,y:number,w:number) {
  rect(g,ink,x,y,w,8)
  rect(g,stone[1],x+1,y+1,w-2,5)
  rect(g,stone[4],x+1,y+1,w-3,3)
  rect(g,stone[6],x+2,y+1,w-4,1)
  for(let i=x+15;i<x+w-3;i+=22){
    rect(g,stone[0],i,y+1,1,5)
    rect(g,stone[5],i+1,y+2,1,3)
  }
}

function banner(g:Brush,x:number,y:number,royal:boolean) {
  const silk=royal?azure:violet
  rect(g,ink,x-13,y,27,4)
  rect(g,gold,x-12,y+1,25,2)
  rect(g,sun,x-11,y+1,17,1)
  for(const side of [-1,1]){
    oval(g,ink,x+13*side,y+2,3,3)
    oval(g,gold,x+13*side,y+2,2,2)
    rect(g,sun,x+13*side-1,y+1,2,1)
  }
  for(let i=-10;i<=10;i++){
    const low=y+34-floor(abs(i)*.8)
    rect(g,ink,x+i,y+3,1,low-y-1)
    if(abs(i)===10)continue
    rect(g,abs(i)===9?bronze:light,x+i,y+3,1,low-y-2)
    if(abs(i)>7)continue
    rect(g,silk[i<=-5?1:i<1?2:i<6?1:0],x+i,y+4,1,low-y-6)
    rect(g,silk[0],x+i,y+4,1,2)
  }
  for(let i=-7;i<=7;i++){
    const d=abs(i), w=d<4?4-d:0
    rect(g,gold,x-w,y+17+i,w*2+1,1)
    rect(g,light,x-min(2,w),y+16+i,min(2,w)*2+1,1)
  }
  rect(g,light,x-6,y+16,13,1)
  rect(g,sun,x-1,y+15,3,3)
}

function ivy(g:Brush,x:number,y:number,h:number) {
  const rand=random(x*191+y)
  for(let i=0;i<h;i++){
    const u=x+round((rand()-.5)*(h-i)*.82)
    const dy=y+i
    rect(g,'#27373e',u-2,dy,5,4)
    rect(g,'#3c633f',u-2,dy,4,3)
    rect(g,rand()<.5?'#7c9f37':'#729945',u-2,dy,3,2)
    rect(g,'#bcd052',u-2,dy,2,1)
    if(rand()<.17)rect(g,'#f58ed2',u-2,dy,2,2)
  }
}

function flowers(g:Brush,x:number,y:number,seed:number) {
  const rand=random(seed)
  for(let i=0;i<27;i++){
    const dx=round((rand()-.5)*23),u=x+dx,v=y-floor((12-abs(dx))*.9*rand())
    oval(g,'#27354a',u,v,4,3)
    oval(g,'#196250',u,v-1,3,2)
    rect(g,'#75a541',u-3,v-3,4,3)
    rect(g,'#c6db5d',u-3,v-3,3,1)
    if(i>14){
      const hue=rand()
      rect(g,hue>.5?'#953571':'#5a3681',u-2,v-6,5,5)
      rect(g,hue>.5?'#f682c2':'#b782ff',u-2,v-6,4,3)
      rect(g,hue>.5?'#ffdaed':'#dcd5ff',u-2,v-6,2,2)
      rect(g,light,u,v-5,1,1)
    }
  }
}

function lantern(g:Brush,x:number,y:number,royal:boolean) {
  const glow=royal?'#41d9ff':'#ffc649'
  for(const [radius,color] of [[19,royal?'#47dafa1c':'#ff873224'],[13,royal?'#84f4ff38':'#ffc73e42']] as const)
    oval(g,color,x,y,radius,radius)
  rect(g,ink,x-6,y-6,13,14)
  rect(g,bronze,x-5,y-6,11,12)
  rect(g,gold,x-5,y-6,9,11)
  rect(g,glow,x-3,y-5,7,10)
  rect(g,sun,x-1,y-4,2,8)
  rect(g,'#ffffff',x-1,y-3,2,6)
  for(const dy of [-9,6]){
    rect(g,ink,x-7,y+dy,15,4)
    rect(g,gold,x-6,y+dy+1,13,2)
    rect(g,sun,x-4,y+dy+1,7,1)
  }
  oval(g,bronze,x,y-11,3,3)
  oval(g,light,x-1,y-12,2,2)
}

// Poles around the foundations become working platforms as the courses rise.
function scaffold(g:Brush,x:number,base:number,rise:number) {
  for(const dx of [-16,16]){
    rect(g,ink,x+dx-3,base-rise,7,rise)
    rect(g,bronze,x+dx-2,base-rise+1,5,rise-2)
    rect(g,'#dc8d40',x+dx-2,base-rise+1,2,rise-3)
    rect(g,sun,x+dx-2,base-rise+1,4,2)
  }
  for(let i=0;i<32;i++){
    const y=base-1-round((rise-10)*i/32)
    rect(g,shadow,x-16+i,y-5,1,6)
    rect(g,'#be7337',x-16+i,y-4,1,3)
    rect(g,'#ffd076',x-16+i,y-4,1,1)
  }
  rect(g,ink,x-21,base-rise+6,43,6)
  rect(g,'#bc7333',x-20,base-rise+7,41,3)
  rect(g,light,x-20,base-rise+7,41,1)
}

function wall(g:Brush,royal:boolean,phase:Phase) {
  const w=g.canvas.width, stone=royal?marble:limestone
  const floorY=g.canvas.height-6
  const height=[10,20,30,40][phase], top=floorY-height-6
  rect(g,'#20203a48',0,floorY-7,w,12)
  masonry(g,stone,0,top,w,height,w)
  cornice(g,stone,0,floorY-7,w)
  rect(g,'#34203945',0,floorY-13,w,6)
  // The guard walk sits between the low inner rail and the deep merlons.
  cornice(g,stone,0,top-15,w)
  rect(g,stone[1],0,top-10,w,11)
  for(let i=0;i<w;i+=17){
    rect(g,stone[3],i,top-9,16,6)
    rect(g,stone[5],i,top-9,16,1)
  }
  cornice(g,stone,0,top-3,w)
  if(phase<3){
    for(let x=34;x<w-14;x+=88)scaffold(g,x,floorY,28+phase*14)
    return
  }
  rect(g,'#2a183e4e',0,top+5,w,5)
  rect(g,bronze,0,top+3,w,2)
  rect(g,light,0,top+3,w,1)
  const n=round(w/23)
  for(let i=0;i<n;i++){
    const x=round((i+.5)*w/n)
    rect(g,ink,x-8,top-16,16,15)
    rect(g,stone[1],x-7,top-15,14,13)
    rect(g,stone[4],x-7,top-14,11,10)
    rect(g,stone[5],x-6,top-15,12,4)
    rect(g,stone[6],x-6,top-15,11,1)
    rect(g,stone[2],x-7,top-11,13,1)
    rect(g,stone[1],x-2,top-5,4,1)
    rect(g,shadow,x-4,top+6,9,4)
    rect(g,stone[0],x-3,top+5,7,5)
    rect(g,stone[3],x-3,top+5,5,3)
  }
  const bays=round(w/95)
  for(let i=0;i<bays;i++){
    const x=round(w*(i+.5)/bays)
    if(i%2===1){
      rect(g,'#341f4470',x-7,top+2,18,36)
      masonry(g,stone,x-9,top+5,17,30,x)
      cornice(g,stone,x-11,top+3,20)
      cornice(g,stone,x-11,top+36,20)
      if(i%4===1)banner(g,x,top,royal)
    }else{
      rect(g,stone[5],x-5,top+14,10,19)
      rect(g,stone[0],x-5,top+13,10,18)
      rect(g,ink,x-2,top+14,4,16)
      rect(g,ink,x-4,top+19,8,3)
      ivy(g,x+17,top+4,13+(i*5%9))
      flowers(g,x+6,floorY-2,x)
    }
  }
}

function returnWall(g:Brush,royal:boolean,phase:Phase,east:boolean) {
  const stone=royal?marble:limestone, base=g.canvas.height-8
  const h=base-64, top=64-[12,22,32,42][phase]
  const outer=east?32:6, inner=east?6:32
  rect(g,'#28183054',8,65,40,h)
  rect(g,ink,6,top,36,h+3)
  rect(g,stone[1],7,top,34,h)
  for(let y=top;y<top+h;y+=13){
    rect(g,stone[4],12,y,24,12)
    rect(g,stone[5],12,y,24,2)
    rect(g,stone[2],12,y+11,24,1)
    rect(g,stone[0],y%2?21:26,y,1,12)
  }
  for(const x of [outer,inner]){
    rect(g,ink,x,top,10,h)
    rect(g,stone[4],x+1,top,7,h)
    rect(g,stone[6],x+1,top,2,h)
    rect(g,stone[1],x+7,top,2,h)
    for(let y=top;y<top+h;y+=15){
      rect(g,stone[0],x+1,y,8,1)
      if(x!==outer||phase<3)continue
      rect(g,ink,x-2,y-7,14,15)
      rect(g,stone[2],x-1,y-6,12,13)
      rect(g,stone[4],x-1,y-6,10,11)
      rect(g,stone[6],x,y-6,9,5)
      rect(g,stone[0],x,y,10,1)
    }
  }
  masonry(g,stone,7,top+h,35,base-top-h+2,12)
  cornice(g,stone,6,top+h,36)
  if(phase===3){
    rect(g,'#31223c4c',outer+(east?-3:10),top,3,h)
    for(let y=top+41;y<top+h-18;y+=83){
      const x=outer+5
      rect(g,ink,x-9,y-5,19,17)
      cornice(g,stone,x-9,y-5,19)
      cornice(g,stone,x-9,y+3,19)
      lantern(g,x,y-5,royal)
      ivy(g,x+(east?4:-4),y+11,11)
    }
  }
  if(phase<3)for(let y=86;y<base;y+=70)scaffold(g,23,y,28+phase*14)
}

function roof(g:Brush,royal:boolean,x:number,y:number) {
  const tiles=royal?['#19275a','#1c4383','#226fa4','#33a5c8','#71e1e9','#c9ffff']:
    ['#201748','#302262','#443688','#6546a4','#a479d6','#f3b9ff']
  for(let i=0;i<=28;i++){
    const r=round(3+i*.81+i*i*.006), top=y+i
    rect(g,ink,x-r,top,2*r+1,1)
    rect(g,tiles[0],x-r+2,top,2*r-3,1)
    rect(g,tiles[2],x-r+2,top,round(1.4*r),1)
    rect(g,tiles[3],x-round(.75*r),top,r,1)
    rect(g,tiles[4],x-round(.57*r),top,round(.36*r),1)
    if(i%5===4){
      rect(g,'#1e154574',x-r+1,top,2*r-1,1)
      rect(g,tiles[5],x-round(.57*r),top,3,1)
    }
    for(let j=-r+(i%10<5?5:0);j<r;j+=8){
      if(j>-r+2&&j<r-2)rect(g,'#11084055',x+j,top,1,1)
    }
    for(const side of [-1,1]){
      rect(g,bronze,x+round(r*.68*side)-1,top,3,1)
      rect(g,side===-1?sun:gold,x+round(r*.68*side)-1,top,1,1)
    }
  }
  rect(g,ink,x-32,y+28,65,6)
  rect(g,bronze,x-31,y+29,63,4)
  rect(g,light,x-30,y+29,61,2)
  rect(g,sun,x-22,y+29,19,1)
  rect(g,ink,x-2,y-8,5,12)
  rect(g,gold,x-1,y-8,2,12)
  oval(g,ink,x,y,5,4)
  oval(g,gold,x,y,4,3)
  oval(g,sun,x-1,y-1,2,1)
  oval(g,ink,x,y-11,8,7)
  oval(g,gold,x,y-11,7,6)
  oval(g,light,x-1,y-12,6,5)
  // Punch out the upper chord of the moon finial.
  g.save()
  g.globalCompositeOperation='destination-out'
  oval(g,ink,x,y-15,6,7)
  g.restore()
}

function turret(g:Brush,royal:boolean,corner:boolean) {
  const stone=royal?marble:limestone
  const x=36,y=g.canvas.height-8, upper=y-60
  oval(g,'#20183255',x+1,y-3,35,10)
  rect(g,ink,x-25,upper,50,57)
  masonry(g,stone,x-23,upper,47,50,112)
  rect(g,'#41335b50',x+10,upper,14,50)
  rect(g,'#261e4055',x+18,upper,6,50)
  rect(g,'#fff4bc80',x-22,upper,5,50)
  cornice(g,stone,x-26,y-13,53)
  cornice(g,stone,x-29,y-7,59)
  for(const side of [-1,1]){
    const u=x+17*side
    rect(g,stone[5],u-3,upper+22,7,17)
    rect(g,shadow,u-3,upper+20,7,17)
    rect(g,ink,u-2,upper+19,4,17)
    rect(g,royal?'#8deeff':'#ffc557',u-1,upper+21,2,11)
    rect(g,ink,u-2,upper+24,4,2)
  }
  for(let i=-2;i<=2;i++){
    rect(g,ink,x+i*10-4,upper,8,12)
    rect(g,stone[2],x+i*10-3,upper,6,10)
    rect(g,stone[4],x+i*10-3,upper,3,8)
  }
  masonry(g,stone,x-27,upper-14,55,10,64)
  cornice(g,stone,x-30,upper-6,61)
  cornice(g,stone,x-30,upper-19,61)
  if(corner){
    for(let i=-2;i<=2;i++){
      const u=x+i*12-5
      rect(g,ink,u,upper-30,11,12)
      rect(g,stone[2],u+1,upper-29,9,10)
      rect(g,stone[5],u+1,upper-28,7,8)
      rect(g,stone[6],u+1,upper-29,8,3)
    }
    rect(g,ink,x-2,upper-52,5,25)
    rect(g,gold,x-1,upper-51,2,24)
    const silk=royal?azure:violet
    for(let i=0;i<24;i++){
      const v=upper-51+round(2*Math.sin(i/4))
      rect(g,ink,x+i,v,1,13)
      rect(g,silk[i<8?2:i<17?1:2],x+i,v+1,1,11)
      rect(g,light,x+i,v+1,1,1)
    }
    oval(g,ink,x,upper-52,3,3)
    oval(g,light,x,upper-52,2,2)
  }else roof(g,royal,x,upper-51)
  banner(g,x,upper+5,royal)
  for(const side of [-1,1])lantern(g,x+17*side,upper+21,royal)
  flowers(g,x-20,y-2,39)
}

function drawRun(cover:Cover,w:Rampart,start:number,end:number,royal:boolean,phase:Phase,complete:boolean){
  // Stop the return walk where it disappears into each turret. Its top
  // is projected 21 pixels above the footprint in this camera angle.
  const beforeGate=w.vertical&&phase===3&&end===w.gap[0]
  if(w.vertical&&phase===3){
    if(beforeGate) {
      end-=8
      if(complete)start+=31
    }else start+=43
  }
  const length=2*(end-start), center=(start+end)/2
  const name=w.name+'-'+start
  const key=(royal?'crystal':'stone')+phase
  if(w.vertical){
    const art=piece(key+name,48,72+length,g=>returnWall(g,royal,phase,w.name==='east'))
    cover(name,art,w.line,end,24,8,true)
  }else{
    const art=piece(key+'front'+length,length,80,g=>wall(g,royal,phase))
    cover(name,art,center,w.line+6,end-start,6,true)
  }
}

function crystal(g:Brush,x:number,y:number,royal:boolean,size:number) {
  const glow=royal?'#48ddff':'#d28aff'
  oval(g,royal?'#4bfaff52':'#dd72ff52',x,y,size+6,size+6)
  for(let i=-size;i<=size;i++){
    const d=round((size-abs(i))*.72)
    rect(g,ink,x-d-1,y+i,d*2+3,1)
    rect(g,i<0?light:gold,x-d,y+i,d*2+1,1)
    if(d>=2)rect(g,royal?'#2467b2':'#8623bd',x-d+2,y+i,d*2-3,1)
    if(d>=4)rect(g,glow,x-d+2,y+i,d-1,1)
  }
  rect(g,sun,x-1,y-3,2,7)
  rect(g,'#ffffff',x-3,y,6,1)
}

function clasp(g:Brush,x:number,y:number,royal:boolean){
  rect(g,ink,x-6,y-29,13,28)
  rect(g,bronze,x-5,y-27,11,25)
  rect(g,gold,x-4,y-27,6,24)
  rect(g,sun,x-4,y-25,2,22)
  for(const off of [-30,-8]){
    rect(g,ink,x-9,y+off,19,7)
    rect(g,bronze,x-8,y+off+1,17,5)
    rect(g,gold,x-8,y+off+1,16,3)
    rect(g,light,x-7,y+off+1,14,1)
  }
  crystal(g,x,y-34,royal,9)
}

// The wall is transparent to friendly units. A fine thread stays visible
// between its sockets even in peacetime. Seen edge-on, the bars stack
// into a narrow curtain of light rather than covering the whole bridge.
function gateWard(g:Brush,span:number,vertical:boolean,royal:boolean,alert:boolean,frame:number){
  const shade=royal?'#0b57af':'#651ca4', glow=royal?'#39edff':'#d773ff'
  const core=royal?'#cbffff':'#fff0ff'
  const base=g.canvas.height-10
  const x=vertical?g.canvas.width/2:20, y=vertical?base-span:base
  const pulse=abs(frame-4)
  const points=round(span/22)
  if(alert){
    if(vertical){
      rect(g,shade+'67',x-11,y-7,23,span+3)
      rect(g,glow+'5c',x-7,y-7,15,span+3)
    }else{
      rect(g,shade+'59',x,y-33,span,31)
      rect(g,glow+'3a',x,y-18,span,16)
      rect(g,core+'ca',x,y-3,span,2)
    }
    for(let i=1;i<points;i++){
      const t=round(span*i/points)
      if(vertical){
        const v=y+t-18
        rect(g,glow+'a0',x-11,v-2,23,5)
        rect(g,core,x-10,v,21,1)
        rect(g,light,x-12,v-2,3,5)
        rect(g,light,x+10,v-2,3,5)
      }else{
        rect(g,glow+'90',x+t-3,y-40,7,36)
        rect(g,core+'da',x+t-1,y-40,2,32)
        for(let j=0;j<6;j++)rect(g,j<3?gold:light,x+t-5+j,y-12+j,11-2*j,1)
      }
    }
  }
  for(let i=vertical?10:0;i<=span;i++){
    // The front cord arches gently upwards between the two spires.
    const rise=round((alert?18:10)*4*i*(span-i)/(span*span))
    const u=vertical?x:x+i, v=vertical?y+i-17:y-34-rise
    const thick=alert?7+pulse:4
    const line=(r:number,color:string)=>{
      if(vertical)rect(g,color,u-r,v,2*r+1,1)
      else rect(g,color,u,v-r,1,2*r+1)
    }
    line(thick+2,shade+'44')
    line(thick,glow+'6a')
    line(2,shade+'b5')
    line(1,glow)
    line(0,core)
    if(alert&&!vertical&&rise>2)rect(g,glow+'45',u,v+3,1,rise-2)
    if((i+frame*3)%24===0){
      rect(g,sun,u-2,v,5,1)
      rect(g,sun,u,v-2,1,5)
    }
  }
  const midX=vertical?x:x+span/2,midY=vertical?y+span/2-38:y-(alert?44:40)
  if(alert){
    const r=14+pulse
    for(let i=0;i<100;i++){
      const a=i*Math.PI/50
      rect(g,i%5?light:sun,midX+Math.cos(a)*r,midY+Math.sin(a)*r,2,2)
    }
  }
  crystal(g,midX,midY,royal,alert?12:8)
  // Seat the clasps on the six-pixel jambs, clear of the turret cornices.
  clasp(g,vertical?x:x+9,vertical?y+23:y,royal)
  clasp(g,vertical?x:x+span-9,base,royal)
}

function drawWard(cover:Cover,w:Rampart,royal:boolean,alert:boolean,tick:number){
  const span=2*(w.gap[1]-w.gap[0]), mid=(w.gap[0]+w.gap[1])/2
  const frame=floor(tick/(alert?5:12))%8
  const key='ward'+span+royal+alert+frame
  const art=piece(key,w.vertical?52:span+40,w.vertical?span+64:84,
    g=>gateWard(g,span,w.vertical,royal,alert,frame))
  cover('gate-'+w.name,art,w.vertical?w.line:mid,w.vertical?w.gap[1]:w.line+2,art.width/2,10,true)
}

export function drawStarWalls(cover:Cover,progress:number,era:1|2,alert=false,tick=0,eastOpen=false,
  westOpen=false,front?:'east'|'west') {
  const royal=era===2
  for(const [i,w] of ramparts.entries()){
    const fraction=wallProgress(i,progress)
    if(!fraction)break
    const phase:Phase=fraction===1?3:fraction>.64?2:fraction>.3?1:0
    drawRun(cover,w,w.start,w.gap[0],royal,phase,progress===1)
    drawRun(cover,w,w.gap[1],w.end,royal,phase,progress===1)
    if(phase!==3)break
    const tower=(x:number,y:number,corner:boolean)=>{
      const art=piece('bastion'+era+corner,72,142,g=>turret(g,royal,corner))
      cover('bastion-'+x+'-'+y,art,x,y+9,36,8,true)
    }
    for(const side of [-1,1]){
      const u=side===-1?w.gap[0]-13:w.gap[1]+13
      if(w.vertical)tower(w.line,u,false)
      else{
        tower(u,w.line,false)
        tower(side===-1?w.start:w.end,w.line,true)
      }
    }
    const breached=w.name==='east'&&eastOpen || w.name==='west'&&westOpen
    if(!breached)drawWard(cover,w,royal,alert&&(!front||front===w.name),tick)
    else if(front){
      // Charred sockets and fallen fragments remain where the ward snapped.
      const debris=piece('broken-ward',56,36,g=>{
        oval(g,'#30172d79',28,21,27,11)
        for(let i=0;i<11;i++){
          const x=6+(i*13)%43,y=8+(i*11)%21
          rect(g,ink,x,y,6,5)
          rect(g,i%3?'#605369':'#ca6346',x+1,y,4,4)
          rect(g,i%3?'#b89e93':'#ffbd62',x+1,y,3,1)
        }
      })
      for(const jamb of w.gap)cover('debris-'+w.name+jamb,debris,w.line,jamb,28,9,true)
    }
  }
}
