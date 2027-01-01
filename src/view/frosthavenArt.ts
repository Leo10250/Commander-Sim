import type { PassBattle } from '../game/passBattle'
import type { Side } from '../game/model'
import type { FlagDesign } from '../game/flagDesign'
import { wagonCloth } from './playerWagon'
import { INFIRMARY, SITES, type PassSupport } from '../game/passRegion'
import { oval, rect, stamp, type Brush } from './art'
import { draftHorse, person, shaft, teamPose, wagon, type Job } from './frontierPeople'
import { brazier, cabin, column, flag, forgeWorker, glow, spire } from './passTerrain'

const ink='#1b1935',shadow='#28366659',snow='#f9ffff',gold='#ffce65',light='#fff7b0',wood='#be6942'
const clinicX=(INFIRMARY.x-SITES.village.x)/2,clinicY=(INFIRMARY.y-SITES.village.y)/2

function resident(g:Brush,x:number,y:number,t:number,job:Job,pose:Parameters<typeof person>[2],flip=false){
  g.save()
  g.translate(Math.round(x),Math.round(y))
  if(flip)g.scale(-1,1)
  person(g,job,pose,Math.floor(t*8))
  g.restore()
}

function smoke(g:Brush,x:number,y:number,t:number){
  for(let i=0;i<10;i++){
    const u=(i*.1+t*.28)%1
    const a=x+u*u*27+2*Math.sin(11*u+t),b=y-39*u
    oval(g,i%3?'#31304753':'#765a634d',a,b,3+6*u,3+4*u)
  }
}

function fence(g:Brush,x:number,y:number,count:number){
  for(let i=0;i<count;i++){
    rect(g,ink,x+i*8,y-14,7,16)
    rect(g,wood,x+i*8+1,y-14,4,14)
    rect(g,snow,x+i*8,y-15,7,3)
  }
  rect(g,ink,x-2,y-8,count*8+3,5)
  rect(g,'#8d4538',x-1,y-7,count*8+1,3)
  for(let i=0;i<count;i++)rect(g,gold,x+2+i*8,y-7,2,2)
}

// Frosthaven's hearth is a timber-framed smithy. Only the recovered
// designs brought home can build the larger, stone-walled ancient forge.
function hearth(g:Brush,t:number,held:boolean){
  oval(g,shadow,2,1,52,8)
  const hot=held?'#d34f2e':'#453c59'
  for(const s of [-1,1]){
    const x=s*28
    column(g,x,-10,7,64)
    if(held){
      smoke(g,x,-74,t+s*.7)
      brazier(g,x,-74,t)
    }
    rect(g,snow,x-8,-75,17,3)
  }
  for(const s of [-1,1]){
    column(g,s*34,0,6,38)
    rect(g,ink,s*39-3,-31,7,20)
    rect(g,held?gold:'#9c3941',s*39-2,-29,5,16)
    rect(g,held?light:'#4d253d',s*39-1,-26,3,10)
  }
  rect(g,ink,-30,-38,60,37)
  for(let x=-46;x<=46;x++){
    const y=-38-Math.round((46-Math.abs(x))*.55)
    rect(g,ink,x,y,1,-y-31)
    rect(g,held?'#b9472a':'#68506a',x,y+2,1,-y-35)
    rect(g,held?'#81352c':'#41364f',x,y+6,1,2)
    if(x%6===0)rect(g,'#f8a06261',x,y+5,1,-y-39)
    rect(g,'#a7c9e5',x,y,1,4+Math.abs(x%4))
    rect(g,snow,x,y-1,1,4)
  }
  rect(g,gold,-44,-35,89,2)
  stamp(g,[
    'kgggggggggggggggggk','.kyyyyyyyyyyyyyyyk.','..kkgggggggggggkk..',
    '....kkkkgggggkk....','........kgggk......','.......kkgggkk.....',
    '......kyyyyyyyk....','......kkkkkkkkk....',
  ],-9,-48,{k:ink,g:gold,y:light})
  for(let i=-24;i<=24;i++){
    const h=31-Math.abs(i)*.68
    rect(g,'#596080',i,-h,1,h-1)
    if(Math.abs(i)<19)rect(g,ink,i,5-h,1,h-6)
    if(Math.abs(i)<16)rect(g,hot,i,8-h,1,h-10)
  }
  for(const s of [-1,1])for(let i=0;i<3;i++){
    const y=-6-7*i
    rect(g,ink,s*26-5,y,11,5)
    rect(g,wood,s*26-4,y+1,9,3)
    rect(g,gold,s*26-4,y+1,8,1)
  }
  if(held){
    for(const x of [-8,0,8])brazier(g,x,-4,t+x)
    glow(g,0,-9,31,'#ffa933de')
    g.save()
    g.translate(-9,6)
    forgeWorker(g,t)
    g.restore()
    for(let i=0;i<5;i++){
      const q=(t*2+i*.035)%1
      if(q<.4)rect(g,i%2?gold:light,-9+i*9*q,-2-29*q+22*q*q,2,2)
    }
  }else{
    for(let i=-13;i<=15;i+=6)rect(g,ink,i,-20,3,20)
    shaft(g,-16,-17,32,13,wood)
  }
}

function clinic(g:Brush,t:number){
  oval(g,shadow,0,0,47,9)
  for(const s of [-1,1]){
    shaft(g,22*s,-24,20*s,24,ink)
    rect(g,ink,s*41-1,-6,4,8)
  }
  for(let i=-35;i<=35;i++){
    const d=Math.abs(i),h=48-d*.82
    rect(g,ink,i,-h,1,h)
    if(d<34)rect(g,d<15?'#fff5cf':'#4fae9f',i,-h+3,1,h-5)
    if(d<23)rect(g,d<13?'#fff5cf':'#a1e3c9',i,-h+3,1,h-8)
    if(d<20)rect(g,'#096a73',i,-19+d*.75,1,16-d*.75)
    if(d<10)rect(g,'#112f44',i,-18+d*.65,1,18-d*.65)
    rect(g,snow,i,-h+1,1,3)
  }
  rect(g,ink,-2,-58,4,13)
  oval(g,gold,0,-57,3,3)
  glow(g,0,-30,25,'#bdfff58a')
  rect(g,'#00866e',-9,-33,19,7)
  rect(g,'#00866e',-3,-39,7,19)
  resident(g,-24,4,t,'grocer','greet')
  for(const x of [20,29]){
    rect(g,ink,x-5,-9,12,11)
    rect(g,wood,x-4,-8,10,9)
    rect(g,gold,x-4,-7,10,2)
    rect(g,snow,x-3,-4,8,2)
  }
}

function stall(g:Brush,t:number,open:boolean){
  oval(g,shadow,0,2,34,7)
  for(const x of [-24,22]){
    rect(g,ink,x,-36,5,38)
    rect(g,wood,x+1,-33,2,32)
  }
  if(open)resident(g,3,-4,t,'baker','greet')
  else{
    for(let i=-3;i<=3;i++){
      rect(g,ink,6*i-3,-22,7,16)
      rect(g,'#735058',6*i-2,-22,4,15)
    }
    shaft(g,-20,-9,40,-13,wood)
  }
  rect(g,ink,-27,-10,55,12)
  rect(g,wood,-26,-8,52,8)
  rect(g,gold,-26,-8,52,2)
  for(let i=0;i<9;i++){
    const x=i*6-26
    rect(g,ink,x-1,-37,8,14)
    rect(g,open?(i%2?'#116c7f':'#f2a84d'):'#59516a',x,-35,6,11)
    rect(g,open?(i%2?'#46c3bb':'#fff5c7'):'#78748c',x,-35,6,6)
    if(open){
      oval(g,i>5?'#9bd542':i>2?'#ef4950':'#ffc662',x+2,-11,3,3)
      rect(g,snow,x,-13,2,2)
    }
  }
}

// As the square wakes up, people emerge from the same doors and settle
// into short walks to the market and the clinic. Use only the saved clock.
export function frosthaven(g:Brush,p:PassBattle,t:number){
  const free=p.village,age=(p.tick-(p.rescuedAt??0))/60
  const alarm=p.sally&&!p.sally.won?(p.tick-p.sally.at)/60:undefined
  const lightUp=(delay:number)=>free&&age>=delay
  for(const i of [-1,1]){
    const awake=lightUp(i<0?.4:.75)
    cabin(g,148*i,-81,t+i,awake,awake?'#ab403b':'#655172')
    cabin(g,74*i,-65,t+i*.4,awake,awake?'#267998':'#52566d')
    fence(g,142*i-21,-54,6)
    flag(g,i*105,-64,t,free)
    if(!awake)smoke(g,148*i+19,-137,t)
    if(free){
      const a=90
      flag(g,i>0?172:-186,a,t+i,true)
      brazier(g,172*i-9,a,t+i)
      fence(g,147*i-24,a+12,7)
    }else{
      fence(g,i*114-20,6,6)
      flag(g,i*115,0,t,false)
      brazier(g,i*114+10,3,t)
      smoke(g,i*114+10,-4,t)
    }
  }
  g.save()
  g.translate(0,-27)
  hearth(g,t,free)
  g.restore()
  flag(g,-6,-85,t,free)
  if(free)for(const side of [-1,1]){
    for(let i=0;i<=94;i++){
      const x=(6+i)*side,y=-110+i*.19+Math.sin(i*Math.PI/94)*15
      rect(g,ink,x,y,1,1)
      const gap=Math.abs((i+3)%16-8)
      if(gap<4&&i<92){
        rect(g,Math.floor((i+3)/16)%2?gold:'#3d73f8',x,y+1,1,8-gap*2)
        rect(g,snow,x,y+1,1,1)
      }
    }
  }
  g.save()
  g.translate(-146,70)
  stall(g,t,lightUp(.8)&&alarm===undefined)
  g.restore()
  g.save()
  g.translate(clinicX,clinicY)
  if(lightUp(.5))clinic(g,t)
  else{
    oval(g,shadow,0,0,34,6)
    fence(g,-32,0,8)
    flag(g,2,-4,t,false)
    smoke(g,-19,-10,t)
  }
  g.restore()
  if(!free)return
  const celebration=p.sally?.won?(p.tick-p.sally.won)/60:age
  if(celebration<1.8&&t>0){
    const range=180*Math.sqrt(celebration/1.8)
    g.save()
    g.globalAlpha=Math.max(0,1-celebration/1.8)
    for(let i=0;i<57;i++){
      const x=range*Math.cos(i*2.4), y=range*.69*Math.sin(i*2.4)
      rect(g,i%2?gold:light,x,y-7,2,5)
    }
    g.restore()
  }
  const walks:[Job,number,number,number,number][]=[
    ['grocer',-147,-81,-106,68],['porter',-74,-65,-108,11],
    ['logger',71,-64,130,-25],['farmer',147,-81,148,53],
    ['baker',-72,-62,-66,-15],['smith',78,-62,31,-17],
  ]
  for(const [i,[job,x,y,tx,ty]] of walks.entries()){
    const elapsed=t?celebration-(alarm??0)-.42-i*.25:12
    if(elapsed<0)continue
    const leg=Math.hypot(tx-x,ty-y)/21,phase=elapsed%(leg*2+4)
    const progress=Math.max(0,Math.min(1,Math.min(phase,leg*2+2-phase)/leg))
    if(alarm!==undefined){
      // Wind back along the same path to shelter when the keep sallies.
      const retreat=progress-alarm*3/leg
      if(t&&retreat>0)resident(g,x+(tx-x)*retreat,y+(ty-y)*retreat,t+i,job,'flee',tx>x)
    }else{
      const waiting=phase>=leg&&phase<leg+2
      resident(g,x+(tx-x)*progress,y+(ty-y)*progress,t+i,job,waiting?'greet':progress?'walk':'idle',(phase>leg+2)!==(tx<x))
    }
  }
}

export function pen(g:Brush,p:PassBattle,t:number){
  for(const i of [-1,1]){
    column(g,56*i,0,6,37)
    brazier(g,56*i,-37,t)
    for(let j=0;j<4;j++){
      const x=(62+6*j)*i,y=-7-j*4
      column(g,x,y,4,16)
      rect(g,snow,x-3,y-17,7,3)
    }
  }
  oval(g,shadow,0,0,67,9)
  rect(g,ink,-49,-49,98,49)
  rect(g,'#594054',-46,-44,92,39)
  rect(g,wood,-45,-44,90,3)
  for(let i=-4;i<=4;i++)rect(g,ink,i*10-2,-44,4,39)
  for(let i=-47;i<=47;i+=5){
    rect(g,'#854632',i,-49,6,3)
    rect(g,snow,i,-51,6,2+i%3)
  }
  const jobs:Job[]=['smith','grocer','porter','baker']
  if(!p.pen)for(const [i,job] of jobs.entries())resident(g,-33+i*22,-9,t+i,job,'greet')
  for(const i of [-1,1]){
    const x=i>0?22:-47
    for(const j of [0,24]){
      rect(g,ink,x+j-2,-39,5,39)
      rect(g,'#69718e',x+j,-37,2,35)
    }
    for(const y of [-37,-6]){
      rect(g,ink,x-2,y,30,5)
      rect(g,wood,x-1,y+1,28,2)
    }
  }
  flag(g,39,-43,t,p.pen)
  if(!p.pen){
    column(g,0,0,3,39)
    rect(g,ink,-24,-14,49,6)
    rect(g,'#ae3144',-23,-13,47,4)
    stamp(g,[
      '..kkkkkkk..','.ksssssssk.','.kskkkkksk.','.ksk...ksk.',
      'kkkkkkkkkkk','kwwwwwwwwwk','kyyykkkyyyk','kyyykkkyyyk',
      'kyyyykyyyyk','kooooyooook','kkkkkkkkkkk',
    ],-5,-20,{k:ink,s:'#b8cbef',w:light,y:gold,o:wood})
  }else{
    for(const [i,job] of jobs.entries()){
      const age=t?(p.tick-(p.freedAt??p.tick))/60-i*.42:8
      const lane=12*i-19
      const run=Math.max(0,Math.min(1,(age-.6)/2.1))
      if(!p.village||age<3.4)resident(g,lane*.4-(66+lane)*run,8+run*23+i*4,t+i,job,
        age<=0||age>2.7?'greet':'flee',true)
    }
  }
}

export function ruins(g:Brush,t:number,opened:boolean){
  const hue=opened?'#539baf':'#7affea'
  for(let i=0;i<5;i++)oval(g,[ink,'#727c99','#a6b4c6',ink,'#4a526c'][i],0,0,76-i*5,26-i*2)
  for(let i=0;i<24;i++){
    const a=i*Math.PI/12
    rect(g,hue,Math.cos(a)*63-1,Math.sin(a)*21,3,2)
  }
  for(const i of [-1,1]){
    spire(g,54*i,-20,12,i>0?37:62)
    column(g,37*i,-21,7,29)
    column(g,71*i,2,6,18)
    rect(g,snow,i*37-8,-52,16,3)
    rect(g,snow,i*71-7,-16,14,3)
  }
  column(g,0,-7,14,12)
  const y=-35+Math.round(3*Math.sin(t*2.5))
  if(opened)return
  glow(g,0,y,48,'#6cddffff')
  for(let j=-10;j<=10;j++){
    const h=16-Math.abs(j)*1.4
    rect(g,ink,j,y-h,1,h*2)
    if(h>3)rect(g,j<0?hue:'#1989b1',j,y-h+3,1,h*2-6)
  }
  rect(g,snow,-2,y-8,3,10)
  rect(g,snow,-5,y-4,10,2)
  for(let j=0;j<11;j++){
    const h=(j/11+t*.38)%1
    rect(g,hue,Math.cos(j*8.34)*23,-18-h*49,2,3)
  }
}

function wheel(g:Brush,x:number,y:number){
  oval(g,ink,x,y,12,12)
  oval(g,'#788199',x,y,10,10)
  oval(g,ink,x,y,8,8)
  for(let j=0;j<6;j++){
    const a=j*Math.PI/3
    shaft(g,x,y,10*Math.cos(a),10*Math.sin(a),wood)
    rect(g,gold,x-1+10*Math.cos(a),y-1+10*Math.sin(a),2,2)
  }
  oval(g,ink,x,y,4,4)
  oval(g,gold,x,y,2,2)
}

// The exposed winding gear sits on the east side, opposite the armoured bow.
export function ballista(g:Brush,p:PassBattle,t:number){
  const u=p.ballista
  oval(g,shadow,0,0,52,10)
  flag(g,48,-7,t,p.bridge)
  if(!u.hp){
    for(let i=0;i<12;i++){
      const x=38*Math.cos(i*8),y=6*Math.sin(i*4)
      shaft(g,x-9,y,15,-2-(i%4),i%2?wood:'#767c8f')
    }
    wheel(g,25,-5)
    if(!p.bridge){
      smoke(g,-19,-2,t)
      brazier(g,-19,-2,t)
    }
    return
  }
  const shot=p.warnings.find(w=>w.kind==='ballista')
  const draw=shot?(p.tick-shot.at)/(shot.impact-shot.at):0
  const pull=draw>.4?0:draw/.4
  const anchor=6+pull*20
  const release=draw>.4&&draw<.6
  g.save()
  g.translate(release?3:0,0)
  rect(g,ink,-26,-23,59,18)
  rect(g,wood,-24,-21,55,11)
  rect(g,gold,-23,-19,53,2)
  for(const i of [-1,1])wheel(g,i*20,-8)
  rect(g,ink,-35,-30,78,10)
  rect(g,wood,-33,-28,73,6)
  for(const i of [-1,1]){
    for(let j=0;j<=40;j++){
      const x=-34+Math.round(j*j/64),y=-26+j*i
      rect(g,ink,x-5,y-2,11,5)
    }
    for(let j=0;j<=40;j++){
      const x=-34+Math.round(j*j/64),y=-26+j*i
      rect(g,'#693745',x-3,y-1,7,3)
      rect(g,'#e58845',x-2,y,4,1)
      if(j%8<2)rect(g,gold,x-3,y,7,1)
    }
    shaft(g,-8,-26+40*i,anchor+8,-40*i,'#f8e3c5')
    oval(g,ink,-9,-26+40*i,5,5)
    oval(g,'#ff8e32',-9,-26+40*i,3,3)
  }
  wheel(g,34,-26)
  oval(g,'#d24229',34,-26,5,5)
  glow(g,34,-26,16,'#ff782395')
  rect(g,light,32,-28,4,4)
  if(!draw||draw<.4){
    shaft(g,anchor,-26,-61,0,'#fdb147')
    for(let i=0;i<12;i++){
      const x=anchor-65+i
      rect(g,ink,x,-28-i*.55,1,5+i*1.1)
      rect(g,'#ff5035',x,-27-i*.55,1,3+i*1.1)
      rect(g,light,x,-26,1,1)
    }
    glow(g,anchor-61,-26,11+pull*16,'#ff5828d2')
  }
  if(release||u.hurt>6)glow(g,-27,-24,34,'#fff499e4')
  g.restore()
}

export function supply(g:Brush,a:PassSupport,t:number,seat?:Side,design?:FlagDesign){
  const march=a.phase==='march'
  const {hx,hy,view,stride,flip}=teamPose(a.dir,t*58,march&&t>0)
  const cart=()=>{
    g.save()
    if(flip)g.scale(-1,1)
    if(seat===undefined)flag(g,-14,-9,t,true)
    wagon(g,'trade',stride,view,march&&!a.medicine,'grocer')
    if(seat!==undefined){
      g.translate(0,stride%4===2?-1:0)
      wagonCloth(g,seat,view,'tall',design,flip)
    }
    if(a.medicine&&a.usedAt===undefined){
      if(seat!==undefined&&view)g.scale(.66,1)
      rect(g,ink,-15,-30,21,16)
      rect(g,'#168778',-14,-29,19,14)
      rect(g,snow,-10,-24,11,4)
      rect(g,snow,-6,-28,4,12)
    }
    g.restore()
  }
  shaft(g,0,-10,hx,hy,gold)
  if(hy>=0)cart()
  g.save()
  g.translate(Math.round(hx),Math.round(hy))
  if(flip)g.scale(-1,1)
  draftHorse(g,stride,view)
  g.restore()
  if(hy<0)cart()
}
