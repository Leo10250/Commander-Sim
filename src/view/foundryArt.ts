import { canvas, oval, random, rect, stamp, type Brush } from './art'
import { brazier, glow } from './passTerrain'
import { FLOOR, FORGE } from '../game/foundryMap'
import type { PassBoss } from '../game/passBattle'
import type { Vec } from '../game/model'

const ink='#100f27', dark='#232039', purple='#3b3859', slate='#625d81'
const brass='#994635', copper='#ea8737', gold='#ffc455', light='#fff5ae'
const fire='#ff492b', blue='#55f6ff', tau=2*Math.PI
const metal={k:ink,d:dark,p:purple,s:slate,h:'#9891ac',b:brass,c:copper,g:gold,l:light,r:fire}

// A dozen poses cover a tooth's travel. Bake them on the same pixel grid as
// the actors so even the largest wheel turns without smooth or crawling edges.
const gears=new Map<number,HTMLCanvasElement>()
function gear(g:Brush,x:number,y:number,r:number,phase:number){
  const frame=(Math.round(phase*12)%12+12)%12
  const key=r*16+frame
  let sprite=gears.get(key)
  if(!sprite){
    const a=canvas(2*r+3,2*r+3)
    a.translate(r+1,r+1)
    // Sample in polar coordinates to give all eight teeth the same profile.
    for(let i=-r;i<=r;i++)for(let j=-r;j<=r;j++){
      const d=Math.hypot(i,j)/r
      const tooth=Math.abs(Math.sin((Math.atan2(j,i)-frame*tau/96)*4))
      const outer=tooth<.66?1:.8
      if(d>outer)continue
      const color=d>outer-1.1/r?ink:d>outer-2.2/r?gold:d>.84?copper:d>.76?brass:
        d>.71?gold:d>.64?copper:d>.57?ink:d<.09?dark:d<.17?copper:d<.23?gold:d<.28?ink:
        tooth<.32?brass:tooth<.48?ink:dark
      rect(a,color,i,j,1,1)
    }
    sprite=a.canvas
    gears.set(key,sprite)
  }
  g.drawImage(sprite,Math.round(x)-r-1,Math.round(y)-r-1)
}

// The two halves of the floating guardian are cast from the same mould.
// The eyelids slide apart as the central lens heats up.
const mask=[
  '....................kk.',
  '...................klk.',
  '..................klgk.',
  '.................klgck.',
  '................klgcck.',
  'kkk............klgccbk.',
  'llgkkk........klgccbkk.',
  'ggccbgkk.....klgccbkk..',
  'ccbbkblgkkkkklgccbkk...',
  'bbkkpkblggglggccbk.....',
  'kkhhspkbbbbccbbkk......',
  'hhsspppkkkkkkkk........',
  'spppdddkggggk..........',
  'pddkkkklggccbk.........',
  'dkkblgggccbbkk.........',
  'klggccbbkkkspk.........',
  'ggcbkkkdkrrkpk.........',
  'cbkk...dkrgkdk.........',
  'kk....dkrrkdk..........',
]
const jaw=[
  '.........kkk...',
  '.......kkggk...',
  '.....kkggcbk...',
  'kkkkkggcbkk....',
  'llggccbkppk....',
  'ggccbbkssdk....',
  'ccbbkppddk.....',
  'bbkkdhddkk.....',
  'kkgkdpdkbk.....',
  'lgckddkbk......',
  'gcbkdklk.......',
  'cbkkdk.........',
  'bkk.............',
  'k...............',
]
const claw=[
  '...kkkkkkkkk...',
  '..klggggggcbk..',
  '.kgcbbbbbbbcbk.',
  'kcbkhssssspkbk.',
  'kbkhsspppppdkbk',
  'kdksskkkpppdkdk',
  'kdkpkrgrkppdkdk',
  'kdkpkrgrkpddkdk',
  'kdkpkrgrkpddkdk',
  'kbkkkrrrkkkkkbk',
  'klgggcccggggcck',
  'kcbbbbbbbbbbcbk',
  'kkkpppkpppkpkkk',
  '.khhspkhhskhsk.',
  '.kssppksspkspk.',
  '.kppddkppdkpdk.',
  '..kkkkkkkkkkk..',
]

function eye(g:Brush,t:number,boss:PassBoss,unchained:boolean){
  const wind=boss.active ? boss.swing ? 1 : boss.enraged ? .54 : .2 : 0
  oval(g,'#0e092977',0,1,30,6)
  const y=-26+Math.round(Math.sin(t*3)*2-wind*5)
  gear(g,0,y-3,23,boss.active?t*(boss.enraged?1.8:.75):0)
  oval(g,ink,0,y,13,13)
  const pupil=boss.open?blue:boss.active?fire:brass
  for(const s of [-1,1]){
    g.save()
    g.scale(s,1)
    const x=20+Math.round(wind*7),lift=y+1+Math.round(Math.sin(t*4+s)*2-wind*7)
    rect(g,ink,9,y-2,x-6,9)
    band(g,12,y-1,x-10)
    if(!unchained){
      chain(g,7,y+11,x-1,6)
      stamp(g,['kkkkkkkkkkk','kgggggggggk','kcbpppppbck','kcksgggskck','kckpgggpkck','.kckpgpkck.','..kckpkck..','...kccck...','....kkk....'],x+1,lift-7,metal)
    }
    stamp(g,claw,x-1,lift,metal)
    stamp(g,mask,0,y-20-wind*3,metal)
    stamp(g,jaw,0,y+1+wind*3,metal)
    g.restore()
  }
  const r=6+Math.round(3*wind)
  oval(g,ink,0,y,r+1,r+1)
  oval(g,pupil,0,y,r,r)
  oval(g,boss.open?'#1a9ddb':boss.active?gold:ink,0,y,r-2,r-2)
  glow(g,0,y,18+wind*24,pupil+'cc')
  if(boss.active)rect(g,light,Math.cos(boss.dir)*2-1,y-r+1,3,r*2-1)
  rect(g,boss.active?light:copper,-r+1,y,r*2-1,1)
  if(boss.hurt>5)glow(g,0,y,36,'#fffbc5eb')
}

function band(g:Brush,x:number,y:number,w:number){
  rect(g,ink,x-1,y-1,w+2,7)
  rect(g,brass,x,y,w,5)
  rect(g,copper,x,y,w,3)
  rect(g,gold,x,y,w,1)
  for(let i=x+2;i<x+w-2;i+=6){
    rect(g,ink,i,y+2,2,2)
    rect(g,light,i,y+2,1,1)
  }
}

type Dice=()=>number
type View=Vec & {width:number;height:number}
type State={pump:boolean;chain:boolean;ember:boolean}
const pad=240
const rooms=FLOOR.map(({x,y,w,h})=>({x:x/2,y:y/2,w:w/2,h:h/2}))
const width=Math.max(...rooms.map(q=>q.x+q.w))+pad
const height=Math.max(...rooms.map(q=>q.y+q.h))+pad
const inside=(x:number,y:number)=>rooms.some(q=>x>=q.x&&y>=q.y&&x<q.x+q.w&&y<q.y+q.h)

let portrait:Brush|undefined
export function drawGuardian(g:Brush,boss:PassBoss,t:number,unchained=false){
  if(!boss.hp)return
  const pen=portrait??=canvas(96,80)
  pen.clearRect(0,0,96,80)
  pen.save()
  pen.translate(48,70)
  eye(pen,t,boss,unchained)
  pen.restore()
  g.drawImage(pen.canvas,Math.round(boss.x)-96,Math.round(boss.y)-140,192,160)
}

// Broken shelves of basalt stand out against the glow of the caldera.
function basalt(g:Brush,x:number,y:number,w:number,h:number,dice:Dice){
  const tint=dice()<.3
  for(let i=-w;i<=w;i+=6){
    const high=h*(1-Math.abs(i)/w)*(.55+dice()*.45)+5
    const a=x+i,b=y-high
    rect(g,ink,a,b,7,high)
    rect(g,tint?'#39233e':dark,a,b,5,high*.7)
    rect(g,tint?'#673049':purple,a,b,2,high*.34)
    rect(g,tint?'#9d4147':'#554967',a,b,6,1)
    rect(g,ink,a+2,b+high*.35,3,2)
    rect(g,'#5d2543',a,y-3,2,3)
  }
}

function chasm(g:Brush,dice:Dice){
  rect(g,ink,-pad,-pad,width+pad,height+pad)
  for(let i=0;i<510;i++){
    const x=dice()*(width+pad)-pad,y=dice()*(height+pad)-pad
    if(inside(x,y))continue
    oval(g,'#25132f',x,y,120,43)
    oval(g,'#451939',x,y,94,29)
    oval(g,'#6c203b',x,y,82,18)
    for(let j=0;j<14;j++){
      const a=x-74+dice()*130,b=y+dice()*24-12
      rect(g,'#9e2c3c',a,b,7+dice()*29,2)
      rect(g,dice()<.87?'#d83a37':copper,a,b,3+dice()*14,1)
    }
  }
  for(let y=-pad;y<height+60;y+=47){
    for(let x=-pad;x<width;x+=78){
      if(inside(x,y)||dice()<.33)continue
      basalt(g,x-24+dice()*56,y,21+dice()*54,30+dice()*106,dice)
    }
  }
  // Fade into the same black used outside the cached bounds on wide screens.
  const fade=(x:number,y:number,dx:number,dy:number)=>{
    const shade=g.createLinearGradient(x,y,x+dx,y+dy)
    shade.addColorStop(0,ink)
    shade.addColorStop(1,ink+'00')
    g.fillStyle=shade
    g.fillRect(-pad,-pad,width+pad,height+pad)
  }
  fade(width,0,-pad,0)
  fade(-pad,0,pad,0)
  fade(0,height,0,-pad)
  fade(0,-pad,0,pad)
}

function chain(g:Brush,x:number,y:number,length:number,sag:number,vertical=false){
  g.save()
  g.translate(x,y)
  if(vertical)g.rotate(tau/4)
  for(let i=0;i<length;i+=6){
    const h=1+Math.sin(i/length*Math.PI)*sag
    rect(g,ink,i-2,h-3,9,7)
    rect(g,slate,i-1,h-2,7,4)
    rect(g,dark,i,h-1,5,3)
    rect(g,ink,i-1,h,6,1)
    rect(g,'#9690ab',i,h-2,3,1)
    rect(g,ink,i+4,h-1,4,2)
  }
  g.restore()
}

// Sample the union of the floors so bridges don't paint a wall across a door.
function masonry(g:Brush){
  for(const {x,y,w,h} of rooms){
    for(let j=0;j<w;j+=10){
      const a=x+j
      if(!inside(a+5,y-1)){
        rect(g,ink,a,y-14,10,14)
        rect(g,purple,a,y-13,9,11)
        rect(g,slate,a,y-13,9,2)
        rect(g,brass,a,y-6,10,2)
        rect(g,copper,a,y-6,9,1)
      }
      const b=y+h
      if(inside(a+5,b))continue
      rect(g,ink,a,b,10,39)
      for(let row=0;row<4;row++){
        rect(g,row>1?dark:purple,a+1,b+row*9,9,8)
        rect(g,row>1?'#3e233c':slate,a+1,b+row*9,2,8)
      }
      rect(g,brass,a,b+2,10,4)
      rect(g,gold,a,b+2,9,1)
      rect(g,'#973447',a+1,b+33,9,4)
      if(j%50===0)band(g,a,b+10,9)
    }
    for(let j=0;j<h;j+=10){
      for(const edge of [x-1,x+w]){
        if(inside(edge,y+j+5))continue
        const a=edge===x-1?edge-4:edge
        rect(g,ink,a,y+j,5,10)
        rect(g,purple,a+1,y+j,3,9)
        rect(g,copper,a+2,y+j,1,9)
      }
    }
  }
}

function pavement(g:Brush,dice:Dice){
  g.save()
  g.beginPath()
  for(const q of rooms)g.rect(q.x,q.y,q.w,q.h)
  g.clip()
  rect(g,'#3f3957',0,0,width,height)
  const stones=['#555272','#565473','#595774','#575270','#545171','#5d5775']
  for(let y=0;y<height;y+=16){
    for(let x=-(y%32);x<width;x+=32){
      if(!inside(x,y)&&!inside(x+31,y+15)&&!inside(x+31,y)&&!inside(x,y+15))continue
      const color=stones[Math.floor(dice()*stones.length)]
      rect(g,color,x,y,31,15)
      rect(g,'#6d6584',x,y,30,1)
      rect(g,'#655f7c',x,y,1,14)
      rect(g,'#524964',x+1,y+14,29,1)
      for(let i=0;i<4;i++)rect(g,i%2?'#6a617b':'#514b69',x+dice()*24,y+dice()*14,1+dice()*5,1)
      if(dice()<.17){
        let a=x+dice()*22+5
        const s=dice()>.5?1:-1
        for(let j=0;j<7;j++){
          rect(g,'#3c3753',a,y+j*2,2,2)
          a+=s*(dice()*3-1)
        }
      }
    }
  }
  for(let i=0;i<850;i++){
    const x=dice()*width,y=dice()*height
    if(!inside(x,y))continue
    for(let k=0;k<5;k++){
      const a=x+dice()*26,b=y+dice()*16
      rect(g,purple,a,b,3,2)
      rect(g,'#817796',a,b-1,2,1)
    }
  }
  g.restore()
  for(const {x,y,w,h} of rooms){
    if(w<240||h<240)continue
    g.save()
    g.translate(x+w/2,y+h/2)
    g.scale(w/2,h/2)
    const shade=g.createRadialGradient(0,0,.42,0,0,1.32)
    shade.addColorStop(0,'#18133100')
    shade.addColorStop(1,'#130f2ec4')
    g.fillStyle=shade
    g.fillRect(-1,-1,2,2)
    g.restore()
  }
}

function bridge(g:Brush,x:number,y:number,length:number,w:number,vertical=false){
  g.save()
  g.translate(x,y)
  if(vertical)g.rotate(tau/4)
  rect(g,dark,0,-w,length,2*w)
  for(let i=0;i<length;i+=10){
    rect(g,i%30?'#74515a':'#845b5b',i,-w,9,w*2)
    rect(g,'#976961',i,-w+2,2,w*2-4)
    rect(g,'#644253',i+5,-w+7+i%29,1,37)
    for(const s of [-1,1])rect(g,ink,i+3,s*(w-4),2,2)
  }
  for(const s of [-1,1]){
    const a=s*(w-13)
    rect(g,ink,-1,a-3,length+2,7)
    rect(g,slate,0,a-2,length,5)
    rect(g,'#a8a3b9',0,a-2,length,1)
    for(let i=0;i<length;i+=20)band(g,i,a-2,6)
    const count=Math.ceil(length/90)
    for(let i=0;i<count;i++)chain(g,i*length/count,s*w,length/count,s*7)
    for(let i=0;i<=count;i++)band(g,i*length/count-5,s*w-2,10)
  }
  g.restore()
}

function oreTrack(g:Brush,x:number,y:number,length:number){
  for(let i=0;i<length;i+=9){
    rect(g,dark,x-13,y+i,26,5)
    rect(g,'#8d5d59',x-12,y+i,24,4)
    rect(g,'#b87b63',x-12,y+i,24,1)
  }
  for(const s of [x-9,x+9]){
    rect(g,dark,s-2,y,5,length)
    rect(g,slate,s-1,y,3,length)
    rect(g,'#aba1b2',s-1,y,1,length)
  }
}

function pillar(g:Brush,x:number,y:number,h:number){
  oval(g,'#0e092a66',x+5,y+1,18,5)
  rect(g,ink,x-11,y-h,23,h)
  rect(g,purple,x-9,y-h,19,h-1)
  rect(g,slate,x-8,y-h,3,h-1)
  rect(g,dark,x+3,y-h,6,h-1)
  for(let j=0;j<h;j+=12){
    rect(g,dark,x-9,y-j-1,19,1)
    rect(g,slate,x-9,y-j,12,1)
  }
  for(const b of [y-5,y-h+4])band(g,x-12,b,25)
}

function wheelhouse(g:Brush,x:number,y:number,w:number){
  for(const side of [-1,1]){
    const a=x+w*side
    pillar(g,a,y,87)
    pillar(g,a+side*25,y-5,57)
    chain(g,a-1,y-190,104,0,true)
    rect(g,ink,a-3,y-68,7,43)
    rect(g,copper,a-1,y-66,3,36)
    rect(g,light,a,y-64,1,32)
  }
}

function medallion(g:Brush,x:number,y:number,r:number){
  for(const [offset,color,weight] of [[0,dark,4],[0,'#a77456',1],[10,dark,4],[10,'#b48560',1],[24,purple,2],[31,purple,1]] as const){
    for(let i=0;i<tau;i+=.7/r){
      rect(g,color,x+(r-offset)*Math.cos(i)-weight/2,y+(r-offset)*Math.sin(i)-weight/2,weight,weight)
    }
  }
  for(let j=0;j<48;j++){
    const a=j*tau/48
    const u=x+Math.cos(a)*(r-5),v=y+Math.sin(a)*(r-5)
    if(j%6===0){
      oval(g,dark,u,v,7,7)
      oval(g,copper,u,v,5,5)
      oval(g,brass,u,v,4,4)
      oval(g,gold,u,v,2,2)
    }else rect(g,'#b48560',u-1,v-1,2,2)
  }
  for(let i=-r+25;i<=r-25;i++){
    const d=(r-25)-Math.abs(i)
    const n=(r-25)*.25,h=Math.abs(i)<n?r-25-Math.abs(i)*3:d/3
    for(const size of [-1,1]){
      rect(g,purple,x+i,y+size*d,2,2)
      rect(g,'#917063',x+i,y+size*h,2,2)
    }
  }
}

const lamps=[ [830,1145],[970,1145],[830,1050],[970,1050],[825,708],[975,708],[825,545],[975,545],
  [490,820],[490,940],[660,820],[660,940],[1140,820],[1140,940],[1220,820],[1220,940],
  [615,290],[1185,290],[615,440],[1185,440],[690,1410],[1110,1410] ]

function paint(){
  const g=canvas(width+pad,height+pad),dice=random(875)
  g.translate(pad,pad)
  chasm(g,dice)
  masonry(g)
  pavement(g,dice)
  bridge(g,900,1055,85,70,true)
  bridge(g,490,880,170,60)
  bridge(g,1140,880,80,60)
  bridge(g,900,550,155,75,true)
  for(const q of [FORGE.hub,FORGE.pump,FORGE.chain,FORGE.guardian]){
    medallion(g,q.x/2,q.y/2,q===FORGE.guardian?184:86)
  }
  medallion(g,900,285,95)
  for(const s of [-1,1]){
    const x=900+136*s
    oreTrack(g,x,1140,320)
    const y=s<0?1255:1406
    for(const a of [x-8,x+8]){
      oval(g,ink,a,y+3,5,5)
      oval(g,copper,a,y+3,3,3)
      oval(g,ink,a,y+3,1,1)
    }
    for(let i=-11;i<=11;i+=2){
      const h=17+dice()*9
      rect(g,ink,x+i,y-h,3,h)
      rect(g,i%3?fire:gold,x+i+1,y-h+2,1,8)
    }
    rect(g,ink,x-15,y-16,31,17)
    rect(g,purple,x-13,y-14,27,13)
    band(g,x-16,y-16,33)
    for(const d of [-1,1])rect(g,slate,x+d*9,y-11,2,9)
    glow(g,x,y-18,32,'#ff732262')
    for(const y of [1190,1380]){
      const n=900+s*204
      chain(g,n,y-208,151,0,true)
      pillar(g,n,y,58)
    }
  }
  wheelhouse(g,900,52,99)
  trimRooms(g,dice)
  for(const [x,y] of lamps)pillar(g,x,y,25)
  return g.canvas
}

function gateway(g:Brush,x:number,y:number,t:number,open:boolean,stairs=false){
  oval(g,'#13102f80',x,y,54,11)
  for(let i=-37;i<=37;i++){
    const h=66-Math.abs(i)*.57
    rect(g,ink,x+i,y-h,1,h)
    if(Math.abs(i)>34)continue
    rect(g,copper,x+i,y-h+2,1,4)
    rect(g,gold,x+i,y-h+3,1,1)
    if(Math.abs(i)>30)continue
    const shine=1-Math.abs(i)/31
    rect(g,open?'#1f4161':purple,x+i,y-h+9,1,h-11)
    if(open){
      rect(g,'#26899e',x+i,y-h+10,1,h*.78*shine)
      rect(g,'#8af6ff',x+i,y-h+10,1,h*.51*shine)
    }else if(i%5===0)rect(g,ink,x+i,y-h+9,2,h-9)
  }
  if(stairs){
    for(let i=0;i<6;i++){
      const n=18+i*2
      rect(g,dark,x-n,y-26+i*5,n*2,5)
      rect(g,'#83b2c6',x-n,y-26+i*5,n*2,2)
    }
  }else{
    for(const s of [-13,13])band(g,x-28,y-22+s,56)
  }
  for(const s of [x-36,x+36]){
    pillar(g,s,y,52)
    brazier(g,s,y-54,t)
  }
  if(open)glow(g,x,y-38,67,'#4ddffea5')
  gear(g,x,y-60,14,open?t:0)
  if(open)oval(g,blue,x,y-60,3,3)
}

function gate(g:Brush,x:number,y:number,t:number,unlocked:boolean){
  for(const s of [-1,1]){
    const a=x+66*s
    pillar(g,a,y,62)
    gear(g,a,y-47,20,unlocked?t*s:0)
    const len=unlocked?8:62
    const left=s<0?a:a-len
    for(let j=0;j<len;j+=6){
      const h=j%12?30:33
      rect(g,ink,left+j,y-h,5,h)
      rect(g,slate,left+j+1,y-h+2,3,h-2)
    }
    band(g,left,y-21,len+1)
    glow(g,a,y-47,25,unlocked?'#44fff8a5':'#ff4832bf')
    oval(g,unlocked?blue:light,a,y-47,3,3)
  }
  if(!unlocked){
    gear(g,x,y-20,17,0)
    oval(g,fire,x,y-20,6,6)
    rect(g,light,x-4,y-21,9,3)
  }
}

function mechanism(g:Brush,x:number,y:number,t:number,water:boolean,on:boolean){
  const tint=water?blue:gold
  oval(g,'#17162c83',x,y,54,12)
  for(const s of [-1,1]){
    const a=x+s*29
    if(water){
      rect(g,ink,a-9,y-54,19,54)
      rect(g,'#165884',a-7,y-51,15,50)
      rect(g,blue,a-7,y-51,2,50)
      band(g,a-9,y-52,19)
      band(g,a-9,y-11,19)
      for(let i=0;i<9;i++){
        const q=(i*.67+(on?t:0))%1
        rect(g,q<.3?blue:'#378cbe',a+5*Math.cos(i*3),y-15-q*28,2,3)
      }
    }else{
      pillar(g,a,y,60)
      chain(g,a,y-167,on?61:112,0,true)
      if(on)chain(g,a,y-76,17,s*3,true)
    }
  }
  gear(g,x,y-25,30,on?t:0)
  oval(g,ink,x,y-25,15,15)
  oval(g,brass,x,y-25,13,13)
  oval(g,dark,x,y-25,12,12)
  glow(g,x,y-25,63,on?tint+'ba':tint+'50')
  const glyph=water?
    ['....w....','...www...','..wwwww..','.wwwwwww.','wwwwwwwww','wwwwwwwww','wwwwkwwww','wwwwkwwww','wwwkkwwww','.wwwwwww.','..wwwww..']:
    ['...wwww..','..ww..ww.','..ww..ww.','..wwwwww.','...wwww..','....ww...','...wwww..','..wwwwww.','..ww..ww.','..ww..ww.','...wwww..']
  stamp(g,glyph,x-4,y-31,{w:on?light:tint,k:ink})
  if(!on)return
  for(let i=0;i<12;i++){
    const q=(t*.6+i/12)%1
    rect(g,i%3?tint:light,x+Math.sin(t+i*1.4)*40,y-q*58,2,2)
  }
}

function pour(g:Brush,x:number,y:number,t:number,cooled:boolean){
  const hot=cooled?blue:gold,mid=cooled?'#218add':fire
  glow(g,x,y-39,127,mid+'ab')
  for(let i=0;i<3;i++)oval(g,[ink,mid,hot][i],x,y,47-i*6,11-i*3)
  for(let i=-12;i<=12;i++){
    const f=Math.abs(i)/12
    rect(g,f<.36?hot:f<.8?mid:cooled?'#315b95':'#ab2f34',x+i,y-87,1,86+4*Math.sin(t*9+i))
    const d=(t*76+i*i*3)%65
    rect(g,i%4?hot:light,x+i,y-84+d,1,4+(i*i)%8)
    const q=(t*.97+i*.6)%1
    rect(g,i%3?hot:light,x+i*(1+q*2),y-6-Math.abs(Math.sin(q*Math.PI))*13,2,2)
  }
  pillar(g,x,y-85,48)
  band(g,x-16,y-92,33)
  gear(g,x,y-112,17,t*.45)
}

const falls=[[622,1220],[1185,1260],[761,1120],[1045,1120],[542,796],[1172,795],
  [615,645],[1163,638],[540,218],[1250,271],[539,482],[1260,478],[52,924],[1590,967]]
let ground:HTMLCanvasElement|undefined,scene:Brush|undefined

export function drawFoundry(g:Brush,view:View,time:number,state:State){
  // Keep moving parts pixel-aligned even as the camera zooms or pans.
  const x=Math.floor(view.x/2),y=Math.floor(view.y/2)
  const w=Math.ceil(view.width/2)+1,h=Math.ceil(view.height/2)+1
  const visible=(a:number,b:number)=>a>x-150&&a<x+w+150&&b>y-150&&b<y+h+180
  ground??=paint()
  if(!scene||scene.canvas.width!==w||scene.canvas.height!==h)scene=canvas(w,h)
  const p=scene
  rect(p,ink,0,0,w,h)
  p.drawImage(ground,x+pad,y+pad,w,h,0,0,w,h)
  p.save()
  p.translate(-x,-y)
  beacons(p,time,state)
  for(const [a,b] of falls)if(visible(a,b))pour(p,a,b,time,(state.pump||state.ember)&&b<1060)
  for(const [a,b] of lamps)if(visible(a,b))brazier(p,a,b-24,time)
  const {entrance,pump,chain,lift,gate:door}=FORGE
  if(visible(entrance.x/2,entrance.y/2))gateway(p,entrance.x/2,entrance.y/2,time,true,true)
  if(visible(pump.x/2,pump.y/2))mechanism(p,pump.x/2,pump.y/2,time,true,state.pump)
  if(visible(chain.x/2,chain.y/2))mechanism(p,chain.x/2,chain.y/2,time,false,state.chain)
  if(visible(door.x/2,door.y/2))gate(p,door.x/2,door.y/2,time,state.pump||state.chain)
  if(visible(lift.x/2,lift.y/2))gateway(p,lift.x/2,lift.y/2,time,state.ember)
  for(let i=0;i<540;i++){
    const a=(i*61)%width,b=(i*i*71)%height
    if(!visible(a,b)||inside(a,b))continue
    const q=(time*.28+i*.325)%1
    rect(p,q>.8?fire:i%3?gold:light,a+Math.sin(i+time*2)*6,b-q*46,1,1+q)
  }
  p.restore()
  g.save()
  g.imageSmoothingEnabled=false
  g.drawImage(p.canvas,x*2,y*2,w*2,h*2)
  g.restore()
}

// Copper supply conduits feed the western wheel from its two cisterns.
// Their cyan windows match the seal and the cooled waterfalls in the vault.
function pipe(g:Brush,x:number,y:number,length:number,vertical=false){
  g.save()
  g.translate(x,y)
  if(vertical)g.rotate(tau/4)
  rect(g,ink,0,-8,length,17)
  rect(g,brass,0,-6,length,13)
  rect(g,copper,0,-5,length,4)
  rect(g,gold,0,-4,length,1)
  for(let i=0;i<length-30;i+=39){
    rect(g,dark,i+3,-7,6,15)
    rect(g,'#176985',i+10,-5,23,11)
    rect(g,blue,i+10,-4,23,2)
    rect(g,'#d0fffb',i+12,-4,7,1)
    rect(g,brass,i+4,-6,4,13)
    rect(g,gold,i+4,-4,4,1)
  }
  g.restore()
}

function cistern(g:Brush,x:number,y:number){
  oval(g,'#07051890',x+7,y+3,41,10)
  oval(g,ink,x,y,32,9)
  rect(g,ink,x-32,y-60,65,61)
  rect(g,'#194769',x-30,y-60,61,60)
  rect(g,'#1b92a7',x-29,y-60,36,60)
  rect(g,blue,x-24,y-60,7,60)
  for(const d of [-46,-14])band(g,x-32,y+d,65)
  for(const d of [-27,23]){
    rect(g,ink,x+d,y-60,5,62)
    rect(g,brass,x+d+1,y-60,3,60)
  }
  oval(g,ink,x,y-60,32,10)
  oval(g,copper,x,y-60,30,8)
  oval(g,dark,x,y-60,27,7)
  oval(g,blue,x,y-59,26,5)
  oval(g,'#1db0bb',x,y-60,22,4)
  glow(g,x,y-31,90,'#58f4ff4a')
}

function crystals(g:Brush,x:number,y:number,dice:Dice){
  oval(g,'#190e2890',x+3,y+2,22,6)
  for(let i=-2;i<=2;i++){
    const h=10+Math.floor(dice()*21)
    for(let j=0;j<h;j++){
      const w=Math.min(4,Math.floor((h-j)*.53)),a=x+i*(6+j*.21)
      rect(g,ink,a-w-1,y-j,w*2+3,1)
      rect(g,j>h-6?gold:fire,a-w,y-j,w,1)
      rect(g,j>h-9?copper:'#b73042',a,y-j,w+1,1)
      if(j>h-8)rect(g,light,a-w,y-j,1,1)
    }
  }
  glow(g,x,y-15,50,'#ff603685')
}

function trimRooms(g:Brush,dice:Dice){
  // The few bright objects on the floor are gathered around the perimeter,
  // leaving the middle of each chamber clear for the combat tells.
  for(const s of [-1,1]){
    const a=900+s*266
    for(const y of [91,516]){
      gear(g,a,y,35,0)
      gear(g,a-s*43,y,17,.36)
      pillar(g,a+s*23,y+14,71)
      glow(g,a+s*10,y,105,'#ff61396c')
    }
    for(const y of [1177,1452])crystals(g,900+s*188,y,dice)
    for(const y of [741,1035]){
      crystals(g,900+s*178,y,dice)
      pillar(g,900+s*213,y,76)
      gear(g,900+s*213,y-31,19,.52)
    }
    const b=300+152*s
    pipe(g,b,715,315,true)
    for(const y of [725,1057]){
      cistern(g,b,y)
      gear(g,b,y-19,15,.32)
    }
    // A cracked iron counterweight room, cinched together by taut cables.
    for(const y of [698,1079]){
      const x=1375+s*129
      chain(g,x,y-158,111,s*7,true)
      pillar(g,x,y,66)
      gear(g,x,y-42,25,.5)
      band(g,x-17,y-18,35)
      crystals(g,x-24,y+6,dice)
    }
    const x=1375+s*112
    for(let j=0;j<4;j++){
      const u=x+dice()*34-18,v=797+dice()*194
      chain(g,u-12,v,24,s*4)
    }
  }
  pipe(g,145,880,300)
  for(const x of [148,452])gear(g,x,880,16,.5)
  for(const y of [686,1049])chain(g,1246,y,258,21)
  glow(g,300,876,165,'#42effd35')
  glow(g,1375,876,153,'#ffa23336')
}

function beacons(g:Brush,t:number,state:State){
  const exits=[
    {x:900,y:880,turn:0,n:184,c:gold,on:state.chain},
    {x:900,y:880,turn:2,n:184,c:blue,on:state.pump},
    {x:900,y:880,turn:-1,n:134,c:light,on:!(state.pump||state.chain)},
    {x:900,y:1365,turn:-1,n:154,c:gold,on:false}
  ]
  for(const {x,y,turn,n,c,on} of exits){
    g.save()
    g.translate(x,y)
    g.rotate(tau*turn/4)
    for(let i=0;i<3;i++){
      const bright=!on&&Math.floor(t*3)%4===i
      for(let j=-7;j<=7;j++){
        const a=n+i*11-Math.abs(j)
        rect(g,ink,a-1,j,6,1)
        rect(g,bright?c:on?'#504869':'#9d8062',a,j,3,1)
      }
    }
    g.restore()
  }
}
