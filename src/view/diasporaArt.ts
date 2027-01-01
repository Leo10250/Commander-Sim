import type { Caravan, Craft, Hybrid, Kin, Workshop } from '../game/diaspora'
import { fieldLabels, labelFits, originalMasks, quietLabel } from './fieldLabels'
import type { Salvo } from '../game/sorties'
import type { FrontierTown } from '../game/frontier'
import { TYPES } from '../game/content'
import { TILT, clamp, dist2, type Frame, type Vec } from '../game/model'
import { visibility } from '../game/vision'
import { type Brush, canvas, oval, rect, stamp } from './art'
import { draftHorse,person,seated,teamPose,type Job } from './frontierPeople'
import {strideHeading,wheelTravel} from './frontierMotion'
import { drawKin, kinSize } from './kinFigures'
import { kinName, teacherName, kinColor, stationed } from './kinNames'
import { WORKSHOP_TICKS, workshopYard } from '../game/workshop'
import { heldByDead } from './lessonTowns'
import { say } from '../i18n'

const { round, min, max, sin, cos, PI, abs }=Math, turn=PI*2, sides=[-1,1]
const ink='#18132c',slate='#42426a',cream='#fff8d9',oak='#873d39',wood='#cc7741',gold='#ffd357'
const mint='#77ffe7',ice='#88dbff',red='#ff7252',night='#241b43'
const sat=(v:number)=>clamp(v,0,1)
const cargo:Record<Craft,string>={
  wolf:'#9de6ff',giant:'#ffb869',spirit:'#61ffbf',dragon:'#ff8648',storm:'#56dfff',
  stone:'#c7eeac',alien:'#d69aff',machine:'#ffc14d',mirror:'#ffaade'
}
const cloth:Record<Craft,string>={
  wolf:'#2952a2',giant:'#bf5026',spirit:'#137d78',dragon:'#b9234e',storm:'#2a60c7',
  stone:'#497860',alien:'#7533ca',machine:'#a84923',mirror:'#b53788'
}
const teachers:Record<Craft,Job>={
  wolf:'porter',giant:'logger',spirit:'grocer',dragon:'smith',storm:'porter',
  stone:'logger',alien:'baker',machine:'smith',mirror:'baker',
}
const tint=(k:Hybrid)=>kinColor[k]

function ray(g:Brush,x:number,y:number,u:number,v:number,c:string,w=1){
  g.beginPath();g.moveTo(round(x),round(y));g.lineTo(round(u),round(v));g.strokeStyle=c;g.lineWidth=w;g.stroke()
}
function ring(g:Brush,x:number,y:number,r:number,c:string,w=1,h=r*TILT,a=0,b=turn){
  g.beginPath();g.ellipse(x,y,max(.1,r),max(.1,h),0,a,b);g.lineWidth=w;g.strokeStyle=c;g.stroke()
}
function pool(g:Brush,x:number,y:number,r:number,c:string,h=r*TILT){
  g.beginPath();g.ellipse(x,y,max(.1,r),max(.1,h),0,0,turn);g.fillStyle=c;g.fill()
}
function glow(g:Brush,x:number,y:number,r:number,c:string){
  const l=g.createRadialGradient(x,y,0,x,y,max(1,r))
  l.addColorStop(0,c+'ba');l.addColorStop(.37,c+'63');l.addColorStop(1,c+'00')
  g.fillStyle=l;g.fillRect(x-r,y-r,2*r,2*r)
}
function star(g:Brush,x:number,y:number,r:number,c:string){
  rect(g,c,x-r,y-1,r*2+1,3);rect(g,c,x-1,y-r,3,r*2+1)
  rect(g,cream,x-r+1,y,r*2-1,1);rect(g,cream,x,y-r+1,1,r*2-1)
}
function sparks(g:Brush,x:number,y:number,r:number,h:number,t:number,c:string,count=16){
  for(let i=0;i<count;i++){
    const f=(t+i*.413)%1,u=x+sin(i*4.4+f)*r,v=y-f*h+cos(i*3.3)*r*.29
    if(i%4===0&&f<.72)star(g,u,v,3,c)
    else rect(g,f<.75?c:c+'72',u,v,2,2+f*3)
  }
}
function burst(g:Brush,x:number,y:number,r:number,t:number,c:string,n=15){
  g.save()
  g.globalAlpha*=sat(1.8-2*t)
  for(let i=0;i<n;i++){
    const a=i*2.41,d=(.65+.33*sin(i*4))*r*t
    const u=x+d*cos(a),v=y+d*sin(a)*TILT-r*.6*sin(t*PI)*(.5+.4*sin(i*7))
    if(i%4)ray(g,u,v,u+cos(a)*7,v+sin(a)*7,c,2)
    else star(g,u,v,3,c)
  }
  g.restore()
}

// One emblem travels from the caravan to the lintel of its workshop
// and back to the battlefield when the whole army answers the horn.
const seals:Record<Craft,string[]>={
  wolf:[
    'w.........w','ww.......ww','wcwwwwwwwcw','cwwwwwwwwwc','cwddwwwddwc',
    '.cwddwddwc.','..cwwwwwc..','...cdddc...','....cwc....','.....c.....'
  ],
  dragon:[
    'w.........w','www..w..www','..wc.w.cw..','..wwwwwww..','...cdwwwwc.',
    '..wwwww..wc','.wwcwww....','wwc..wwc...','c..w.ccwc..','....wwwc...'
  ],
  machine:[
    '....www....','.ww.wwc.ww.','.cwwwwwwwc.','..wwdddww..','wwwdwwwdwww',
    'ccwdwwcdwwc','..wwdddww..','.cwwwwwwwc.','.wc.ccc.cw.','....ccc....'
  ],
  giant:[
    '..wwwwwww..','.wwwcccwww.','wwcdwwwdcww','wcddwcwddcw','.cccwcwccc.',
    '...wcccw...','....wcw....','....wcw....','...wwcww...','...ccccc...'
  ],
  stone:[
    '.....w.....','...wwwww...','.wwwcccwww.','.wcww.wwcw.','.wc.w.w.cw.',
    '.cc.w.w.cc.','..ccw.wcc..','...ccwcc...','....ccc....','.....c.....'
  ],
  storm:[
    '.....wwww..','....wwww...','...wwww....','..wwww.....','.wwwwwwwwc.',
    '...cccwwc..','....cwwc...','...cwwc....','..cwc......','.wc........'
  ],
  mirror:[
    '.....w.....','....wcw....','...wcc.w...','..wccc..w..','.wwwwwcccw.',
    '..w..cccw..','...w.ccw...','....wcw....','.....w.....','.....c.....'
  ],
  alien:[
    '....www....','...wcccw...','..wwwwwww..','.ccwcccwcc.','wwwwwwwwwww',
    '.ccccccccc.','....www....','...w...w...','..w..w..w..','.c...c...c.'
  ],
  spirit:[
    '.....w.....','....ww.....','....wcw..w.','..w.wccw.w.','.ww.wccwww.',
    '.wcwwccccw.','.wccwwcccw.','..wcwwwwc..','...cwwwc...','....ccc....'
  ]
}
function seal(g:Brush,craft:Craft,x:number,y:number,scale=1){
  g.save();g.translate(round(x),round(y));g.scale(scale,scale)
  stamp(g,seals[craft],-5,-5,{w:cream,c:cargo[craft],d:ink});g.restore()
}
function standard(g:Brush,x:number,y:number,c:string,d:string,a:number){
  rect(g,ink,x-1,y,3,32);rect(g,gold,x,y,1,30)
  for(let i=0;i<19;i++){
    const v=y+round(sin(i*.24-a)*1.5),h=10-round(i/5)
    rect(g,ink,x-i-2,v,1,h+2);rect(g,i<3?gold:d,x-i-2,v+1,1,h)
    rect(g,c,x-i-2,v+1,1,2)
  }
  oval(g,ink,x,y-1,3,3);oval(g,gold,x,y-1,2,2);rect(g,cream,x-1,y-2,2,1)
}
function wheel(g:Brush,x:number,y:number,a:number){
  oval(g,ink,x,y,7,7);oval(g,wood,x,y,6,6);oval(g,night,x,y,5,5)
  for(let i=0;i<6;i++)ray(g,x,y,x+cos(a+i*PI/3)*5,y+sin(a+i*PI/3)*5,gold,1.5)
  oval(g,ink,x,y,3,3);oval(g,ice,x,y,2,2)
}
function cart(g:Brush,w:Pick<Caravan,'craft'|'rescued'>,a:number,driver=true){
  const c=cargo[w.craft],d=cloth[w.craft],hover=w.craft==='alien'||w.craft==='spirit'
  const y=hover?round(sin(a)*2)-6:round(cos(a*2)**2)
  oval(g,ink+'60',0,1,28,6)
  if(hover){
    glow(g,0,0,21,c)
    for(const s of sides)ring(g,s*13,y-1,5+sin(a),c,1.5,2)
  }
  g.save();g.translate(0,y)
  standard(g,-18,-47,w.rescued?mint:c,w.rescued?'#2160c6':d,a)
  for(const s of sides){
    rect(g,ink,s*19-2,-32,5,23);rect(g,wood,s*19-1,-32,3,23)
    rect(g,gold,s*19-1,-27,3,4)
  }
  rect(g,ink,-23,-20,47,14);rect(g,wood,-21,-19,43,11)
  for(let i=-17;i<22;i+=5)rect(g,oak,i,-19,2,11)
  rect(g,gold,-22,-18,45,2)
  for(let j=0;j<17;j++){
    const r=min(25,14+j)
    rect(g,ink,-r,-37+j,r*2+1,1)
    rect(g,j<3?c:d,2-r,-37+j,2*r-3,1)
    for(const s of sides){
      rect(g,j<5?cream:c,s*(r-8)-1,-37+j,3,1)
      rect(g,ink+'72',s*10,-37+j,2,1)
    }
  }
  rect(g,ink,-25,-23,51,4);rect(g,c,-24,-22,49,2)
  for(const s of sides){
    for(const k of [12,20])rect(g,d,s*k-2,-20,5,3)
    rect(g,gold,s*21-2,-20,3,4)
  }
  rect(g,ink,-9,-30,19,18);rect(g,c,-8,-29,17,16);rect(g,night,-7,-28,15,14)
  seal(g,w.craft,0,-21)
  if(driver){
    seated(g,teachers[w.craft],20,-15,Math.floor(a))
    rect(g,ink,12,-16,17,4);rect(g,wood,13,-15,15,2)
  }
  if(hover){
    rect(g,ink,-21,-11,43,7)
    for(const s of sides){rect(g,c,s*13-5,-9,11,4);rect(g,cream,s*13-4,-8,9,1)}
  }else for(const s of sides)wheel(g,14*s,-6,a)
  for(let i=0;i<3;i++)rect(g,gold,i*3-4,-7,2,2)
  g.restore()
}
// Portraits and field wagons share the instructor, livery and craft seal.
const wagons=new Map<Craft,string>()
export function teacherArt(craft:Craft){
  if(typeof document==='undefined')return ''
  let image=wagons.get(craft)
  if(!image){
    const g=canvas(75,65)
    g.translate(41,56)
    cart(g,{craft,rescued:false},0)
    image='<img alt="" src="'+g.canvas.toDataURL()+'">'
    wagons.set(craft,image)
  }
  return image
}
function teacher(g:Brush,craft:Craft,x:number,y:number,frame:number,moving=false){
  g.save();g.translate(round(x),round(y))
  person(g,teachers[craft],moving?'walk':'greet',frame)
  const lift=moving?frame%4===2?1:0:0
  rect(g,ink,-8,-10-lift,12,9)
  rect(g,cloth[craft],-7,-9-lift,10,7)
  rect(g,cream,-6,-9-lift,8,2)
  rect(g,cargo[craft],-4,-6-lift,4,2)
  g.restore()
}
function caravan(g:Brush,w:Caravan,tick:number,quiet:boolean){
  const waiting=!!w.waiting||!!w.held
  const moving=!quiet&&!waiting&&w.halt<=tick
  const travel=(wheelTravel(w)??(tick/60)*(w.guided?248:w.rescued?185:119))/1.53+w.id*11
  const {angle,view,stride}=teamPose(w.dir,travel,moving)
  const a=moving?travel/6:0
  const dx=cos(angle)*53,dy=sin(angle)*37,c=cargo[w.craft]
  if(a)sparks(g,-dx*.44,-dy*.6,12,15,a*.16,w.rescued?mint:c,6)
  ray(g,0,-10,dx,dy-11,ink,4);ray(g,0,-10,dx,dy-11,wood,2)
  const drawCart=()=>{
    g.save();if(!view&&dx<0)g.scale(-1,1);cart(g,w,a,!waiting);g.restore()
  }
  if(dy>=0)drawCart()
  g.save()
  g.translate(round(dx),round(dy))
  g.scale(dx<0&&!view?-1.53:1.53,1.53)
  draftHorse(g,stride,view)
  rect(g,ink,-5,-16,10,6);rect(g,w.rescued?mint:c,-4,-15,8,4);rect(g,gold,-3,-15,6,1)
  g.restore()
  if(dy<0)drawCart()
  if(w.rescued)ring(g,0,1,26+sin(a)*2,mint+'a6',1.5,9)
  if(waiting){
    const x=dx<0?34:-34
    teacher(g,w.craft,x,12,quiet?0:Math.floor(tick/8))
    const y=quiet?-22:-22+round(2*sin(tick*.09))
    rect(g,ink,x-3,y-10,7,14);rect(g,gold,x-1,y-8,3,6);rect(g,gold,x-1,y,3,2)
  }
}

function crane(g:Brush,a:number,c:string){
  for(const i of [-24,18]){
    rect(g,ink,i,-45,7,47);rect(g,wood,i+1,-45,4,47)
    for(const y of [-40,-24,-6])rect(g,oak,i+1,y,4,3)
  }
  for(let i=0;i<2;i++){
    ray(g,-22,-4-17*i,23,-25-17*i,ink,5)
    ray(g,-22,-4-17*i,23,-25-17*i,wood,3)
    rect(g,ink,-28,-22*i-22,56,6);rect(g,wood,-27,-22*i-21,54,4)
  }
  const y=-17+round(sin(a*.42)*5)
  rect(g,ink,8,-42,2,y+42)
  rect(g,ink,2,y,15,10);rect(g,slate,3,y+1,13,7);rect(g,c,3,y+1,13,2)
  for(let i=0;i<5;i++)rect(g,i%2?gold:wood,-18+i,-2-i*2,21-i,2)
  for(let i=0;i<4;i++){
    const u=29-i*2,v=-3-i*3
    rect(g,ink,u-2,v-2,8,6);rect(g,'#897ea1',u-1,v-1,6,4)
  }
  sparks(g,-15,-7,15,18,a*.29,c,9)
}
function stack(g:Brush,x:number,y:number,c:string,a:number){
  rect(g,ink,x-6,y,13,35);rect(g,slate,x-5,y,11,35)
  rect(g,ice,x-4,y,2,32);rect(g,ink,x+3,y,2,32)
  for(const i of [0,8,22]){
    rect(g,ink,x-8,y+i,17,6);rect(g,oak,x-7,y+i+1,15,4)
    rect(g,c,x-7,y+i+1,15,2)
  }
  for(let i=0;i<5;i++){
    const f=(a*.1+i*.2)%1
    pool(g,x+f*8+sin(f*5)*3,y-f*24,max(2,f*7),f<.5?'#eddddd9b':'#ffffff72',3+f*2)
  }
}
function dome(g:Brush,c:string,d:string){
  for(let i=0;i<17;i++){
    const w=min(33,13+round(i*1.45))
    rect(g,ink,-w-1,i-44,w*2+3,1)
    if(i<1||i===16)continue
    rect(g,i%5===0?night:d,-w+2,i-44,w*2-3,1)
    for(const s of sides){
      rect(g,c,s*(w-4)-1,i-44,3,1);rect(g,c,s*round(i*.42)-1,i-44,3,1)
    }
  }
  rect(g,ink,-35,-30,71,5);rect(g,gold,-34,-29,69,2)
}
function lantern(g:Brush,x:number,y:number,c:string){
  glow(g,x,y,14,c)
  rect(g,ink,x-4,y-6,9,12);rect(g,c,x-3,y-4,7,8);rect(g,cream,x-2,y-3,3,5)
  rect(g,gold,x-2,y+5,5,2)
}
function spire(g:Brush,k:Hybrid,a:number,c:string,d:string){
  if(k==='steam'||k==='ironwing'){
    stack(g,-19,-57,c,a);stack(g,19,k==='steam'?-67:-51,c,a*.84)
  }
  if(k==='garden'){
    for(let i=0;i<16;i++){
      const x=round(cos(i*2.4)*31),y=round(-40+sin(i*2.4)*15)
      oval(g,ink,x,y,10,9);oval(g,'#278569',x,y,9,8);oval(g,'#82bf4d',x-2,y-3,7,5)
      rect(g,'#e4f477',x-6,y-6,5,2);rect(g,red,x+2,y-4,3,4)
    }
    for(const s of sides){
      rect(g,oak,31*s-2,-32,5,30);rect(g,wood,31*s,-29,2,25)
      lantern(g,34*s,-15+round(sin(a)*2),c)
    }
  }
  if(k==='warden'||k==='relic'){
    for(let x=-24;x<=24;x+=12){
      rect(g,ink,x-5,-44,11,17);rect(g,slate,x-4,-43,9,15);rect(g,c,x-4,-43,9,2)
    }
    rect(g,ink,-31,-35,63,9);rect(g,slate,-29,-34,59,6)
    rect(g,gold,-30,-34,61,2)
    if(k==='warden')for(const s of sides){
      const x=26*s
      rect(g,ink,x-8,-52,17,50);rect(g,slate,x-6,-50,13,48)
      rect(g,ink,x-3,-45,7,13);rect(g,c,x-1,-44,3,11)
      for(const y of [-52,-27,-7]){
        rect(g,ink,x-10,y,21,6);rect(g,gold,x-9,y+1,19,3)
      }
    }
  }else dome(g,c,d)
  if(k==='skyaxe'||k==='ironwing'){
    for(const s of sides){
      g.save();g.translate(s*7,-34);g.scale(2*s,2)
      stamp(g,['...........kkk','.........kkwck','.......kkwcck.','......kwccck..',
        '....kkwckck...','...kwcckdck...','..kwcckdck....','.kwcckddck....',
        'kwcckdckk.....','kcckdkc.k.....','kckck..ck.....','kk.k...ck.....','.......k......'],
        0,-14,{k:ink,w:cream,c,d})
      g.restore()
    }
  }
  if(k==='steam'){
    const arm=15
    g.save();g.translate(-13,-43);g.rotate(-.55+sin(a*.3)*.12)
    rect(g,ink,0,-5,arm+6,11);rect(g,slate,0,-4,arm+4,8);rect(g,c,0,-4,arm,2)
    rect(g,ink,arm,-7,8,15);rect(g,wood,arm+1,-6,5,13)
    rect(g,c,arm+4,-5,2,11);g.restore()
  }
  if(k==='bolt'){
    glow(g,0,-52,24,c)
    for(let i=0;i<12;i++){
      const b=i*turn/12+a*.23,r=i%2?14:19
      ray(g,0,-52,r*cos(b),-52+r*sin(b),gold,3)
    }
    oval(g,ink,0,-52,11,11);oval(g,'#ff8a36',0,-52,9,9);oval(g,c,0,-52,7,7)
    star(g,0,-52,5,cream)
  }
  if(k==='blink'||k==='glass'){
    for(const s of sides){
      const u=s*20,y=-44+sin(a+s)*2
      glow(g,u,y,14,c)
      for(let i=-8;i<=8;i++){
        const r=4-round(abs(i)*.5)
        rect(g,ink,u-r-1,y+i,2*r+3,1);rect(g,c,u-r,y+i,r*2+1,1)
        rect(g,i<0?cream:d,u-r,y+i,r+1,1)
      }
    }
    if(k==='blink'){
      ring(g,0,-46,16,c,2,15)
      ring(g,0,-46,20,c+'87',1.5,19,a,a+PI)
    }else{
      const r=6+abs(cos(a*.38))*8
      for(let i=-17;i<=16;i++){
        const w=round((17-abs(i))*r/17)
        rect(g,ink,-w-2,-50+i,2*w+5,1);rect(g,c,-w,-50+i,2*w+1,1)
        if(w>=3)rect(g,i>0?d:cream,2-w,-50+i,2*w-3,1)
      }
      star(g,r-5,-52,4,gold)
    }
  }
  if(k==='relic'||k==='mercy'){
    rect(g,ink,-13,-59,27,18);rect(g,gold,-12,-58,25,3)
    for(const s of sides)rect(g,wood,s*11-1,-55,3,13)
    g.save();g.translate(0,-55);g.rotate(sin(a*.63)*.27)
    oval(g,gold,0,7,6,6);rect(g,oak,-6,8,13,3);rect(g,cream,-7,11,15,2)
    oval(g,gold,0,14,2,2);g.restore()
    if(k==='mercy'){
      rect(g,ink,-7,-67,15,6);rect(g,ink,-3,-71,7,15)
      rect(g,mint,-6,-66,13,4);rect(g,mint,-2,-70,5,13)
    }
  }
  if(k==='thunder'||k==='ironwolf'){
    for(const s of sides){
      const x=19*s
      for(let i=0;i<20;i++){
        const w=min(6,round(i*.4)),u=x+round((17-i)*s*.33)
        rect(g,ink,u-w,-55+i,2*w+1,1)
        if(w>1){rect(g,c,u-w+1,-55+i,w*2-1,1);rect(g,slate,u,-55+i,w,1)}
      }
      if(k==='thunder')star(g,x+6*s,-55,4+round(sin(a)*2),c)
    }
    if(k==='thunder')bolt(g,-25,-55,25,-55,a,c)
  }
}
const trainingCraft=(q:Workshop)=>q.origins?.[q.unit]??q.crafts[0]
const walkTicks=122
function workshop(g:Brush,q:Workshop,t:FrontierTown,tick:number,a:number,unsafe:boolean){
  const k=q.unit,craft=trainingCraft(q),c=tint(k),d=cloth[craft],b=t.owner
  const team=b===0?'#4367ee':b===1||t.orcs?'#ed4251':'#c57836'
  oval(g,ink+'60',0,2,42,12)
  oval(g,oak,0,1,39,9);oval(g,wood,0,0,37,8)
  for(let i=0;i<4;i++){
    rect(g,i%2?ink:slate,-29-i,-4+i,59+i*2,1)
    rect(g,wood,-9-i,2+i*2,19+i*2,2)
  }
  if(!q.established){
    crane(g,a,c)
    standard(g,-19,-49,gold,team,a)
    const built=sat((tick-q.arrived)/WORKSHOP_TICKS)
    const step=a?Math.floor(tick/6):0
    if(!unsafe){
      g.save();g.translate(34,7);g.scale(-1,1)
      person(g,'smith','work',step)
      g.restore()
      if(!a||tick-q.arrived>=walkTicks){
        // Raise the book's emblem to the lintel when its keeper reaches the hall.
        const lift=a?sat((tick-q.arrived-walkTicks)/56):1
        seal(g,craft,-31+lift*31,-15-14*lift-19*sin(lift*PI))
      }
    }else seal(g,craft,0,-29)
    rect(g,ink,-26,-60,52,7)
    rect(g,slate,-24,-58,48,3)
    rect(g,unsafe?red:c,-24,-58,round(built*48),3)
    return
  }
  const age=a?sat((tick-q.established)/50):1
  g.save()
  g.scale(1,1-.84*(1-age)**2)
  const stone=t.culture==='forge'||t.culture==='orc'
  rect(g,ink,-28,-32,57,32)
  for(let j=0;j<5;j++){
    rect(g,stone?slate:oak,-26,-30+j*6,53,5)
    for(let i=-24+(j%2)*7;i<25;i+=14){
      rect(g,stone?'#747099':wood,i,-30+j*6,min(10,26-i),2)
      rect(g,ink,i,-30+j*6,1,5)
    }
  }
  for(const s of sides){
    rect(g,ink,s*23-3,-27,7,26);rect(g,wood,s*23-2,-26,5,24)
    rect(g,gold,s*23-2,-24,5,3)
    lantern(g,s*16,-13,c)
  }
  rect(g,ink,-10,-20,21,20);rect(g,oak,-8,-17,17,17)
  rect(g,night,-6,-14,13,14)
  rect(g,c,-6,-2,13,2)
  for(const i of [-5,-1,3])rect(g,d,i,-14,2,12)
  spire(g,k,a,c,d)
  rect(g,ink,-10,-40,21,21);rect(g,gold,-9,-39,19,19);rect(g,night,-8,-38,17,17)
  seal(g,craft,0,-30)
  standard(g,-29,-53,gold,team,a)
  const old=q.crafts.find(k=>k!==craft)
  if(old){
    rect(g,ink,24,-23,22,4);rect(g,wood,26,-22,20,2)
    rect(g,ink,31,-20,13,6)
    rect(g,ink,29,-17,17,17);rect(g,cargo[old],30,-16,15,15)
    rect(g,night,31,-15,13,13);seal(g,old,37,-8)
  }
  if(q.lessons)for(let i=0;i<min(3,q.lessons);i++)star(g,27-i*6,-29,3,cream)
  if(a)sparks(g,0,-40,19,26,a*.1,c,6)
  g.restore()
}

function bolt(g:Brush,x:number,y:number,u:number,v:number,a:number,c:string){
  const n=clamp(Math.ceil(Math.hypot(x-u,y-v)/12),3,42)
  const path=new Path2D();path.moveTo(x,y)
  for(let i=1;i<n;i++){
    const t=i/n,d=sin(t*PI)*13
    const p=x+(u-x)*t+d*cos(i*4+Math.floor(a*2)),q=y+(v-y)*t+d*sin(i*2+Math.floor(a*2))
    if(i%5===4){
      ray(g,p,q,p+18,q-9,c,2)
      ray(g,p+18,q-9,p+14,q-18,c)
    }
    path.lineTo(round(p),round(q))
  }
  path.lineTo(u,v)
  for(const w of [9,4,1.7]){
    g.strokeStyle=w===9?c+'54':w===4?c:cream;g.lineWidth=w;g.stroke(path)
  }
}
function cross(g:Brush,x:number,y:number,c:string){
  rect(g,ink,x-6,y-2,13,5);rect(g,ink,x-2,y-6,5,13)
  rect(g,c,x-5,y-1,11,3);rect(g,c,x-1,y-5,3,11);rect(g,cream,x-3,y-1,7,1)
}
function shelter(g:Brush,x:number,y:number,r:number,c:string,t:number){
  ring(g,x,y,r,c+'82',2)
  for(let i=0;i<12;i++){
    const d=turn*i/12
    const p=x+r*cos(d),b=y+r*sin(d)*TILT,h=(11+sin(i*7+t*6)*3)*sin(PI*t)
    ray(g,p,b,p,b-h,c+'9a',2)
    rect(g,c,p-2,b-h-2,5,3)
  }
  for(const s of sides)ring(g,x,y-r*.16,r*.9,c,1.5,r*.67,PI+s*.5,PI*2+s*.5)
}
function sprout(g:Brush,x:number,y:number,r:number,t:number,c:string){
  ring(g,x,y,r*t,c+'80',2)
  for(let i=0;i<10;i++){
    const d=turn*i/10,p=x+cos(d)*r,b=y+sin(d)*r*TILT,h=sin(PI*t)
    const u=p+19*h*cos(i*4),v=b-(14+i%4*8)*h
    ray(g,p,b,u,v,ink,5);ray(g,p,b,u,v,'#89b945',3)
    oval(g,'#215956',u-4,v,5,3);oval(g,c,u-3,v-1,4,2)
    rect(g,'#ff8daa',u+2,v-3,4,4);rect(g,cream,u+3,v-2,2,2)
  }
}
function portal(g:Brush,x:number,y:number,t:number,c:string){
  const r=6+11*sin(PI*t)
  pool(g,x,y-23,r,ink+'bd',29)
  ring(g,x,y-23,r,c,2,29);ring(g,x,y-23,r*.67,cream,1,26)
  for(let i=0;i<5;i++){
    const a=i*turn/5+t*5
    star(g,x+cos(a)*r,y-23+sin(a)*29,3,c)
  }
}
function disc(g:Brush,x:number,y:number,r:number,c:string,a:number,n:number){
  ring(g,x,y,r,c+'88',1.7)
  for(let i=0;i<n;i++){
    const d=a+i*turn/n,u=x+r*cos(d),v=y+r*sin(d)*TILT
    ray(g,u,v,u+cos(d)*6,v+sin(d)*5,c,1.5)
    if(i%3===0)star(g,u,v,2,c)
  }
}
function spell(g:Brush,q:Salvo,a:number,t:number,live:boolean){
  const x=q.x,y=q.y*TILT
  const k=q.kind,c=tint(k),warn=q.ally?c:red,r=max(q.r,20)
  const radial=k==='relic'||k==='warden'
  const angle=Math.atan2(q.to.y-q.y,q.to.x-x),range=Math.hypot(q.to.y-q.y,q.to.x-x)
  const length=k==='ironwing'?406:k==='ironwolf'?min(range+37,265):range
  const u=radial?x:x+cos(angle)*length,v=radial?y:y+sin(angle)*length*TILT
  const dx=u-x,dy=v-y,d=Math.atan2(dy,dx),nx=sin(d),ny=-cos(d)
  const beam=k==='ironwing'||k==='steam'||k==='ironwolf'
  const fly=k==='ironwing'||k==='skyaxe',h=y-(fly?18:0)-kinSize[k].h*.47
  if(!live){
    if(beam){
      for(const s of sides){
        const f=s*(k==='steam'?62:k==='ironwolf'?39:r)
        const fx=sin(angle)*f,fy=-cos(angle)*f*TILT
        ray(g,x+fx,y+fy,u+fx,v+fy,warn+'bd',1.5)
        for(let i=0;i<4;i++){
          const f=(i+t*2)%4/4
          ray(g,x+dx*f,y+dy*f,x+dx*f-8*cos(d)+nx*6*s,y+dy*f-8*sin(d)+ny*6*s,warn,1.5)
        }
      }
    }else if(k!=='skyaxe'){
      pool(g,u,v,r,warn+(q.ally?'0e':'22'))
      ring(g,u,v,r,warn+'b2',1.5)
      ring(g,u,v,r,warn,3,r*TILT,-PI/2,-PI/2+t*turn)
    }
    if(k==='skyaxe')for(const i of [-1,0,1]){
      const f=t*t,l=x+cos(angle+i*.36)*range,w=y+sin(angle+i*.36)*range*TILT
      const p=x+(l-x)*f,b=h+(w-h)*f-55*sin(PI*f)
      ring(g,l,w,r,warn+'9a',1.5)
      ring(g,l,w,r*(1-f),warn,2)
      glow(g,p,b,19,'#ff7033')
      g.save();g.translate(p,b);g.rotate(a*2+i)
      rect(g,ink,-2,-10,5,24);rect(g,gold,-1,-9,3,22)
      for(const s of sides){
        oval(g,ink,s*6,-6,5,7);oval(g,c,s*6,-6,4,6)
        rect(g,cream,s*9-1,-10,3,9)
      }
      g.restore()
    }
    if(k==='blink')portal(g,u,v,t,c)
    if(k==='bolt')ray(g,u,v-172,u,v,c+'80',1+3*t)
    if(k==='ironwing')ray(g,x,h,u,v-8,c+'ad',2)
    if(k==='mercy')cross(g,u,v-27-8*sin(t*PI),c)
    glow(g,x,h,10+t*17,c);star(g,x,h,round(3+t*4),c)
    return
  }
  switch(k){
    case 'ironwing':
    case 'bolt':{
      const sky=k==='bolt',sx=sky?u-30:x,sy=sky?v-231:h
      const thin=max(1,(1-t)*(sky?24:10))
      ray(g,sx,sy,u,v-6,c+'55',thin*2.3);ray(g,sx,sy,u,v-6,c,thin)
      ray(g,sx,sy,u,v-6,cream,thin*.45)
      if(sky)ring(g,u,v,12+t*r,c,4)
      else for(let i=0;i<4;i++){
        const p=(i+t)*.25
        ring(g,x+p*dx,h+(v-h-6)*p,8,c,2,13)
      }
      burst(g,u,v,r,t,c);break
    }
    case 'blink':
      portal(g,x,y,t,c);portal(g,u,v,t,c)
      ray(g,x,h,u,v-15,c+'ba',2);star(g,u,v-18,7,c);break
    case 'mercy':
      cross(g,u,v-17-21*t,mint);sparks(g,u,v,20,59,t,c,8);break
    case 'thunder':
      bolt(g,x,h,u,v-11,a,c);glow(g,u,v-9,24,c);break
    case 'relic':
      for(let i=0;i<3;i++)ring(g,u,v,r*sat(t*1.6-i*.29),c,3-i)
      for(let i=0;i<8;i++){
        const d=turn*i/8,p=u+r*(1-t)*cos(d),b=v+r*(1-t)*sin(d)*TILT
        ray(g,p,b,p-6*cos(d),b-6*sin(d),cream,2)
      }
      break
    case 'garden':
      sprout(g,u,v,r,t,c);cross(g,u,v-21*t,c);break
    case 'warden':
      shelter(g,u,v,r,c,t);break
    case 'glass':
      g.save();g.translate(round(u+66*cos(angle)),round(v+66*sin(angle)*TILT))
      g.globalAlpha*=.63
      drawKin(g,k,a*15,{attack:true,face:d+PI,enemy:!q.ally})
      g.restore()
      for(const s of sides){
        const b=d+(s<0?PI:0)+t*2.8
        ring(g,u,v-18,34,c,5,28,b-1.7,b)
        ring(g,u,v-18,37,cream,1.5,31,b-1.7,b)
      }
      break
    // Charge and axe impacts use their resolved positions below.
  }
}
function salvo(g:Brush,q:Salvo,tick:number,a:number){
  const age=tick-q.at,live=age>=q.wind
  if(age<0||age>q.wind+q.live)return
  const t=sat(live?(age-q.wind)/max(1,q.live):age/max(1,q.wind))
  const x=q.x,y=q.y*TILT,u=q.to.x,v=q.to.y*TILT,r=q.r
  const c=tint(q.kind),b=q.pair?tint(q.pair):cream
  g.save()
  if(live)g.globalAlpha*=sat((1-t)*4)
  switch(q.action){
    case 'spell':spell(g,q,a,t,live);break
    case 'link':{
      if(!q.pair&&q.kind==='thunder'){
        bolt(g,x,y-11,u,v-11,a,c);glow(g,u,v-9,24,c);break
      }
      if(!q.pair&&q.kind==='ironwing'){
        const d=Math.atan2(q.to.y-q.y,u-x),p=x+550*cos(d),h=y+550*sin(d)*TILT
        const w=1+14*(1-t)
        ray(g,x,y-31,p,h-6,c+'68',w*2.4);ray(g,x,y-31,p,h-6,c,w)
        ray(g,x,y-31,p,h-6,cream,w*.5)
        burst(g,u,v,r,t,c);break
      }
      ray(g,x,y-15,u,v-15,c+'62',2)
      const p=x+(u-x)*t,bow=y+(v-y)*t-15-sin(t*PI)*31
      star(g,p,bow,6,b);glow(g,p,bow,15,c)
      break
    }
    case 'strike':
      if(q.kind==='skyaxe'){
        ring(g,u,v,r*t,'#ff712c',3);glow(g,u,v,31*(1-t),c)
      }
      burst(g,u,v,r,t,c,11);break
    case 'pulse':
      ring(g,u,v,r*t,c+'ca',2)
      if(q.kind==='garden'||q.kind==='mercy')cross(g,u,v-30*t,c)
      else sparks(g,u,v,14,34,t,c,6)
      break
    case 'charge':
      if(q.kind==='blink')portal(g,u,v,t,c)
      else{
        const d=Math.atan2(v-y,u-x)
        for(let i=-2;i<=2;i++){
          const px=sin(d)*i*6,py=-cos(d)*i*6
          ray(g,x+px,y+py,u+px,v+py,i?c+'b9':cream,i?2:4)
        }
        if(q.kind==='steam')for(let i=0;i<6;i++){
          const p=(i+1)/7
          pool(g,x+(u-x)*p,y+(v-y)*p-26*t,6+8*t,'#fff3dc70',6+5*t)
        }
      }
      burst(g,u,v,r,t,c,8);break
    case 'rise':
      for(const s of sides)ray(g,u+s*7,v,u+s*20,v-75*t,c+'8c',3)
      glow(g,u,v-20,37,c);cross(g,u,v-19-34*t,mint)
      ring(g,u,v,r*(1-t),c,2);break
    case 'guard':shelter(g,u,v,r,c,t);break
    case 'school':{
      if(abs(x-u)>28||abs(y-v)>28){
        const p=x+(u-x)*t,h=y+(v-y)*t-35*sin(t*PI)
        star(g,p,h,4,gold)
      }
      if(r>60)disc(g,u,v,r*(.4+t*.65),c,a*.34,15)
      else ring(g,u,v,r*t,c,1.5)
      sparks(g,u,v,min(31,r*.54),r>60?84:48,t,c,r>60?19:5)
      break
    }
    case 'chorus':{
      const radius=live?r*(.45+.55*t):r*(1.2-t*.2)
      disc(g,u,v,radius,gold,a*.38,24)
      ring(g,u,v,radius*.91,mint,2)
      for(let i=0;i<9;i++){
        const k=(Object.keys(cargo) as Craft[])[i],angle=i*turn/9+a*.2
        const p=u+radius*cos(angle),h=v+radius*sin(angle)*TILT
        pool(g,p,h,10,night,10);ring(g,p,h,10,cargo[k],1.5,10)
        seal(g,k,p,h)
        if(live)ray(g,p,h,p,h-(1-t)*45,cargo[k]+'ad',3)
      }
      if(live){
        burst(g,u,v,r,t,gold,38)
        glow(g,u,v-25,75*(1-t),gold)
        for(const s of [-1,0,1])ray(g,u+s*31,v-231,u,v,cream+'bd',max(1,10*(1-t)))
      }else sparks(g,u,v,r*.42,101,t,gold)
    }
  }
  g.restore()
}

// Painted between Ember's skin and saddle so flight and rider stay aligned.
export function emberArmor(g:Brush,tick:number){
  const steel={k:ink,a:'#223467',s:'#6279ad',w:cream,m:mint,c:ice,g:gold}
  for(let i=0;i<4;i++){
    const x=7+4*i,y=-17-round(i*3.6)-round(4*sin((i*6+3)/8))
    stamp(g,['kkkkkkkkkkk','kwccccccgsk','kcssaaasssk','.kgsssccwk.','..kkkkkkk..'],x-5,y-2,steel)
  }
  stamp(g,['.kkkkkkkkkkkkkk...','kgwwwwwwgggggggkk.','kgccsskgsmsssgcckk','kcsskk.kkkkkkkkcck','kkgsk.........kkgk','..kk...........kkk'],21,-41,steel)
  stamp(g,['.kkkkkkkkkkkkkkkkkkkkkkkk.','kggcccccccccccccccccccggkk','ksakkkkkkkkkkkkkkkkkkksgck','ksmmmmmmmmmmmmmmmmmmmmmgwk','kaakkkkkkkkkkkkkkkkkkkagck','kggsssssssssssssssssssggkk','.kkkkkkkkkkkkkkkkkkkkkkkk.'],8,-19,steel)
  stamp(g,['.kkkkkkkkkkk.','kgcccccwwwwgk','kcsskmmkssack','.ksakwwkaask.','..kgcccccgk..','...kkkkkkk...'],0,-20,steel)
  star(g,13+(tick%45)*.39,-16,round(2+sin(tick*.16)),mint)
}

type Label={x:number;y:number;name:string;color:string;priority:number;hp?:number;ambient?:boolean}
type Box=Vec&{w:number;h:number}
function badges(g:Brush,labels:Label[],z:number,used:Box[]){
  const k=1/z
  const names=new Set<string>()
  const tr=g.getTransform(),reserved=fieldLabels(g)??[],original=originalMasks(g)
  const font='800 14px Barlow,"Microsoft YaHei",sans-serif'
  g.save();g.font=font;g.textAlign='center'
  g.lineJoin='round';g.lineWidth=3.5;g.strokeStyle='#10152a'
  for(const {x,y,name,color,hp,priority,ambient} of labels.sort((a,b)=>b.priority-a.priority)){
    const width=round(g.measureText(name).width/2)+6
    const block={x,y:y-11*k,w:(width+4)*k,h:12*k}
    // Project into the same screen space as road, hero and town signs.
    const cx=(x+tr.e/tr.a)*z,cy=(y+tr.f/tr.d)*z
    const box={left:cx-width,right:cx+width,top:cy-21,bottom:cy+5}
    const room=z>=.55&&name&&(!names.has(name)||priority>=4)&&
      !used.some(p=>abs(x-p.x)<block.w+p.w&&abs(block.y-p.y)<block.h+p.h)&&(!!original||labelFits(reserved,box))
    if(room&&!original&&ambient&&hp===undefined){
      quietLabel(g,box,()=>{
        g.save()
        g.font=font;g.textAlign='center';g.textBaseline='alphabetic'
        g.lineJoin='round';g.lineWidth=3.5;g.strokeStyle='#10152a'
        g.strokeText(name,round(cx),round(cy)-6)
        g.fillStyle=color;g.fillText(name,round(cx),round(cy)-6)
        g.restore()
      })
      names.add(name)
      continue
    }
    g.save();g.translate(round(x),round(y));g.scale(k,k)
    if(room){
      used.push(block)
      reserved.push(box)
      names.add(name)
      g.strokeText(name,0,-6)
      g.fillStyle=color;g.fillText(name,0,-6)
    }
    if(hp!==undefined){
      if(!room)reserved.push({left:cx-15,right:cx+15,top:cy-1,bottom:cy+5})
      const w=room?width*2:30
      rect(g,ink,-w/2,-1,w,6)
      rect(g,'#58223b',1-w/2,0,w-2,4)
      rect(g,color,1-w/2,0,max(1,(w-2)*hp),4)
      rect(g,cream+'8a',1-w/2,0,max(1,(w-2)*hp),1)
    }
    g.restore()
  }
  g.restore()
}

// Draw foreground art at native pixel size. Only punch out the little
// circle around the player when an elephant-sized sprite crosses them.
let layer:Brush|undefined
function foreground(g:Brush,h:Vec,x:number,y:number,w:number,height:number,paint:(b:Brush)=>void){
  const u=h.x-x,v=h.y*TILT-y
  if(abs(u)>w/2+24||v>57||v< -height-12){
    g.save();g.translate(round(x),round(y));paint(g);g.restore()
    return
  }
  const b=layer??=canvas(248,244)
  b.clearRect(0,0,248,244)
  b.save();b.translate(124,175);paint(b)
  const mask=b.createRadialGradient(u,v-15,14,u,v-15,36)
  mask.addColorStop(0,'#000e');mask.addColorStop(1,'#0000')
  b.globalCompositeOperation='destination-out'
  b.fillStyle=mask;b.fillRect(u-37,v-52,74,74)
  b.restore()
  g.drawImage(b.canvas,round(x)-124,round(y)-175)
}

type Figure=Vec&{member:Kin;moving:boolean;attack:boolean;face:number;hp:number;hit:boolean}
function drawTroop(g:Brush,actor:Figure,f:Frame,z:number,tick:number,quiet:boolean,labels:Label[],used:Box[]){
  const {member:k,x,y,moving,attack,hit,hp}=actor
  const kind=k.kind,c=tint(kind),enemy=k.side!==0&&!k.resident
  const seed=k.guard??k.soldier??k.resident?.id??0
  const a=quiet?0:tick*.115+seed*2.2
  const flight=kind==='skyaxe'||kind==='ironwing'
  const rise=flight?round(18+5*sin(a)):0
  const {w,h}=kinSize[kind],radius=w*(flight?.24:.32)
  const age=f.tick-k.born,wind=k.cast?sat((f.tick-k.cast.at)/max(1,k.cast.wind)):0
  const color=enemy?red:k.resident?gold:mint
  const ground=y*TILT,top=ground-rise
  pool(g,x,ground,radius,ink+'65',radius*.36)
  ring(g,x,ground,radius+2,color+'c2',1.6,radius*.42)
  if(moving&&!quiet&&!flight)for(let i=0;i<3;i++){
    const q=(a*.26+i*.33)%1
    pool(g,x-21*q*cos(actor.face),ground-17*q*sin(actor.face)-q*7,2+q*3,'#ffe0a875',2)
  }
  if(k.cast)glow(g,x,top-h*.42,18+wind*12,c)
  const struck=hit&&!quiet?round(2*cos(a*3)):0
  foreground(g,f.heroes[0],x+struck,top,w,h,b=>{
    drawKin(b,kind,quiet?0:tick,{face:actor.face,seed,quiet,
      moving:!quiet&&moving,wind,attack,veteran:k.veteran,enemy,hit})
  })
  if(hit&&!quiet)star(g,x+cos(a)*w*.26,top-h*.53,5,gold)
  if((k.shield??0)>f.tick||(k.ward??0)>f.tick){
    const r=max(18,w*.47),u=top-h*.46
    ring(g,x,u,r,ice+'8e',1.6,h*.52)
    ring(g,x,u,r,cream,2,h*.52,a,a+1.3)
  }
  if(z>.4){
    // Never cover a companion's face with another fighter's name.
    used.push({x,y:top-h*.5,w:w*.36,h:h*.45})
    const t=top-h-4
    if(k.veteran){
      star(g,x,t-4,4,gold)
      rect(g,cream,x-5,t,11,1)
    }
    if(k.officer){
      const dx=x-18,dy=t-2
      rect(g,ink,dx-1,dy,4,25);rect(g,gold,dx,dy+1,2,22)
      for(let i=0;i<16;i++){
        const d=dy+2+sin(i*.29-a)*2
        rect(g,ink,dx-i-1,d-1,1,13-i*.38)
        rect(g,enemy?red:'#3965fa',dx-i,d,1,10-i*.38)
      }
      star(g,dx,dy,4,gold)
    }
    const focus=age<204||enemy||!!k.cast||k.veteran||!!k.officer
    const unit=k.soldier!==undefined&&k.side===0?f.armies[0][k.soldier]:undefined
    const army=f.basin!.journey!.banners
    const role=k.resident?say('Town guard','城镇守卫'):unit&&age<204?
      stationed(unit.group??0,!army?.all&&army?.detached.includes(k.soldier!)):''
    if(focus||hp<.9||k.resident)labels.push({x,y:t-(k.veteran?10:1),priority:enemy?3:age<204?2:1,
      name:k.officer??(role?kinName(k.kind)+' · '+role:focus?kinName(k.kind):''),
      color:enemy?red:k.veteran||k.resident?gold:c,hp:enemy||hp<.9?hp:undefined,
      ambient:age>=204&&!k.cast&&!k.officer})
  }
}

export function diasporaPaint(g:Brush,f:Frame,z:number,tick:number,quiet:boolean){
  const b=f.basin,j=b?.journey,v=j?.diaspora,l=b?.frontier
  if(!b||!v||!j||!l)return
  const tr=g.getTransform()
  const visible=(p:Vec,pad=140)=>{
    const x=p.x*tr.a+tr.e,y=p.y*TILT*tr.d+tr.f
    return x>=-pad*tr.a&&x<g.canvas.width+pad*tr.a&&y>=-pad*tr.d&&y<g.canvas.height+pad*tr.d&&visibility(f,0,p)===2
  }
  const h=f.heroes[0],a=quiet?0:tick*.087,labels:Label[]=[]
  const used:Box[]=[{x:h.x,y:h.y*TILT-29,w:26,h:41}]
  g.save();g.imageSmoothingEnabled=false
  for(const q of v.houses){
    const t=l.towns[q.town]
    if(!t||!visible(t,245))continue
    const p=workshopYard(t),y=p.y*TILT,unsafe=t.danger||heldByDead(f,t)
    const craft=trainingCraft(q),age=f.tick-q.arrived
    // The wagon has already delivered. Briefly leave it at its last real
    // position while the teacher carries the book to the construction crew.
    if(q.unload&&!quiet&&!unsafe&&age<walkTicks){
      foreground(g,h,q.unload.x,q.unload.y*TILT,84,58,d=>{
        d.globalAlpha*=sat((walkTicks-age)/36)
        cart(d,{craft,rescued:true},0,false)
      })
    }
    foreground(g,h,p.x,y,160,88,d=>workshop(d,q,t,f.tick,quiet||unsafe?0:a+q.town,unsafe))
    if(!unsafe&&(!q.established||f.tick-q.established<240)){
      const walk=quiet||q.established?1:sat(age/walkTicks)
      const x0=q.unload?.x??p.x-68,y0=(q.unload?.y??p.y)*TILT+11
      const tx=x0+(p.x-31-x0)*walk,ty=y0+(y+11-y0)*walk
      foreground(g,h,tx,ty,28,28,d=>teacher(d,craft,0,0,quiet?0:Math.floor(tick/6),walk<1))
      if(walk<1){
        const name=q.routes?.find(r=>r.craft===craft)?.leader??teacherName(craft)
        labels.push({x:tx,y:ty-27,priority:5,name,color:gold})
      }
    }
    used.push({x:p.x,y:y-24,w:32,h:30})
    if(z>.55&&dist2(t,h)<337**2&&!t.danger){
      const name=q.established?kinName(q.unit)+say(' workshop','工坊'):
        (unsafe?say('Blocked · ','暂停 · '):say('Building · ','建造中 · '))+kinName(q.unit)
      labels.push({x:p.x,y:y+38,priority:4,name,color:t.owner===0?mint:t.orcs||t.owner===1?red:gold,
        ambient:!!q.established&&f.tick-q.established>=240})
    }
  }
  for(const w of v.wagons){
    if(!w.hp||!visible(w))continue
    const y=w.y*TILT
    foreground(g,h,w.x,y,170,83,d=>caravan(d,w,tick,quiet))
    used.push({x:w.x,y:y-24,w:26,h:25})
    if(w.hit!==undefined&&f.tick-w.hit<18)burst(g,w.x,y-21,35,(f.tick-w.hit)/18,red,8)
    const name=(w.leader?w.leader+' · ':'')+teacherName(w.craft)
    labels.push({x:w.x,y:y-59,name,priority:5,ambient:!w.held&&!w.guided&&!w.waiting&&!w.rescued,
      color:w.held?red:w.waiting?gold:w.guided||w.rescued?mint:cargo[w.craft],hp:w.hp<130?w.hp/130:undefined})
  }
  for(const q of v.salvos){
    if(visible(q,274)||visible(q.to,274))salvo(g,q,f.tick,a)
  }
  workshopUnits(g,f,tick,quiet,visible,z,labels,used)
  badges(g,labels,z,used)
  g.restore()
}

// The squad camera uses the very same living specialist, including recruits
// at local workshops and guard posts, without the main view's nameplates.
export function workshopUnits(g:Brush,f:Frame,tick:number,quiet:boolean,visible:(p:Vec)=>boolean,
  z=0,labels:Label[]=[],used:Box[]=[]){
  const b=f.basin!,j=b.journey!,v=j.diaspora!,actors:Figure[]=[]
  const ships=j.harvest?.machines
  for(const k of v.members){
    if(k.guard!==undefined||k.resident){
      const m=k.resident??b.creatures.find(p=>p.id===k.guard)
      if(!m?.hp||!visible(m))continue
      const heading=strideHeading(m)
      actors.push({x:m.x,y:m.y,member:k,moving:!k.cast&&heading!==undefined,attack:!!k.cast,
        face:k.cast?m.dir:heading??m.dir,hp:m.hp/m.max,hit:m.hit>.08})
    }else if(k.soldier!==undefined&&k.side!==undefined){
      const u=f.armies[k.side][k.soldier]
      if(!u?.hp||!u.kind||!visible(u))continue
      if(k.side===0&&ships?.some(m=>m.role==='cage'&&m.prisoner?.slot===k.soldier))continue
      actors.push({x:u.x,y:u.y,member:k,moving:u.moving,attack:u.swing>0,face:u.dir,hp:u.hp/TYPES[u.kind].hp,hit:u.hurt>.07})
    }
  }
  for(const actor of actors.sort((a,b)=>a.y-b.y))drawTroop(g,actor,f,z,tick,quiet,labels,used)
}
