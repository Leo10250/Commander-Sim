import type {Kind} from '../game/content'
import {chosen,type Hearth} from '../game/heart'
import {crafts} from '../game/court'
import {dist2,TILT,type Frame,type Vec} from '../game/model'
import {visibility} from '../game/vision'
import {say,t} from '../i18n'
import {rect,stamp,oval,type Brush} from './art'
import {sprite} from './basinArt'
import {arms} from './royalArms'
import {crownName,townName} from './frontierText'
import {goodName} from './wealthNames'
import {wolfGround,wolfPaint,wolfHint} from './wolfCrownArt'
import {emberGround,emberPaint,emberHint} from './emberCrownArt'
import {orchardGround,orchardPaint,orchardHint} from './orchardCrownArt'

const ink='#1b1730',gold='#ffbd43',light='#fff6bd',rust='#ac562d',stone='#605881',ice='#90f9ff'
const {cos,sin,PI,round}=Math
const armsOf=(k:Kind)=>arms[k as keyof typeof arms]??arms.pike
const intro=(k:Kind)=>k==='wolfRider'?say('Hunters guard the roads','猎人守护商路'):
  k==='healer'?say('Medics recover the fallen','医师救回阵亡者'):
  k==='fireDrake'?say('Dragons carry stranded wagons','飞龙运送受困的马车'):
  t(k)+say(' · Train at the hall',' · 学堂授艺')

export function assemblyHint(f:Frame){
  const j=f.basin!.journey!
  if(!j.ready||j.town!==j.seat||!j.heart)return
  const d=chosen(j.heart.delegates,f.heroes[0])
  if(!d)return
  return [crownName(d.kind),say('F   Swear the oath · ','F   宣誓 · ')+intro(d.kind)]
}

export function kingdomHint(f:Frame){
  const b=f.basin!,v=b.journey!.heart,hero=f.heroes[0]
  if(!v||!hero.hp||hero.back)return
  const oath=v.coronation
  if(oath&&oath.at>=0&&f.tick-oath.at<360&&b.teams[0].horn>=100&&hero.horn<=0){
    const call=oath.kind==='wolfRider'?say('R   Call your packs to the hunt','R   召集狼群围猎'):
      oath.kind==='healer'?say('R   Heal and shield around your medics','R   医师为周围的战友治疗并加护'):
      oath.kind==='fireDrake'?say('R   Call a diving dragon strike','R   召唤飞龙俯冲喷火'):undefined
    if(call)return [crownName(oath.kind),call]
  }
  const m=v.mira
  if(v.trial==='mira'&&f.tick<1200&&!b.journey!.history?.chapters?.some(a=>a.chapter==='lantern')&&
    dist2(hero,m)<540**2&&visibility(f,0,m)===2){
    if(m.stage==='apprentice')return [say('Mira · Apprentice','米拉 · 学徒'),
      m.trained!==undefined?say('On her way to open a garden','正在去开办医圃的路上'):
      m.lessons?say('Preparing medicine for the road patrol','正在为巡逻队调制药剂'):
      say('Safe at last. Her first lesson begins.','米拉平安抵达，开始学习医术。')]
    if(m.stage==='medic')return [say('Mira · Field medic','米拉 · 随队医师'),
      say('Watch the rider and the knight on guard','留意守卫道路的狼骑手和骑士')]
  }
}
export function heartHint(f:Frame){
  const b=f.basin!,j=b.journey!,v=j.heart,h=f.heroes[0]
  if(!v||!h.hp||h.back)return
  const close=(p:Vec,r=225)=>dist2(h,p)<r*r
  const near=v.homes.find(a=>close(a,168))
  const visitor=v.travelers.find(a=>close(a,520)&&visibility(f,0,a)===2)
  if(visitor?.stranded!==undefined)return [visitor.name+'  →  '+townName(b.frontier!.towns[visitor.to]),
    close(visitor,167)?say('Walking together · faster on foot','结伴同行 · 徒步加速'):say('Lost the wagon · walk with them','马车失散 · 靠近结伴同行')]
  if(visitor)return [visitor.name+'  →  '+townName(b.frontier!.towns[visitor.to]),visitor.lantern?
    say('Carrying the Lantern Wolves’ teaching','正去传授提灯狼骑的救援术'):visitor.kind==='glass'?
    say('Winterglass travels with her','她带着冰箭技艺'):say('Taking a craft to a new home','前往新家园传授技艺')]
  const fletcher=v.fletchers.find(a=>(close(b.frontier!.towns[a.town],430)||v.trial==='exile')&&f.tick-a.at<395)
  if(fletcher&&v.court.remains.some(a=>a.name===fletcher.name))return [fletcher.name+' · '+townName(b.frontier!.towns[fletcher.town]),
    say('The Winterglass workshop reopens','冰箭工坊复工了')]
  if(v.trial==='pupil'&&v.homes.some(a=>a.name==='Jun')&&f.tick<770)
    return [say('Jun · Thunder Hall','Jun · 雷鸣工坊'),say('Bryn’s apprentice has opened her own hall','Bryn 的学徒自立门户了')]
  if(v.trial==='skycall'&&v.dragons.call===undefined&&f.tick<900)
    return [say('The Thousand Wings','千翼齐飞'),say('R   Call the dragons to your side','R   呼唤群龙参战')]
  if(v.dragons.call!==undefined&&f.tick-v.dragons.call<450&&v.dragons.wings.some(w=>w.called!==undefined))
    return [say('The Thousand Wings','千翼齐飞'),say('The roosts answer your horn','群龙应召而来')]
  if(v.trial==='rival'&&near&&near.owner===1&&v.dragons.keepers.find(k=>k.town===near.town)?.hp)
    return [say('Enemy roost','敌方龙巢'),say('Strike the foot of the tower','攻击塔底')]
  if(!j.walking?.breaches.length&&j.road?.watch&&!j.road.fuse&&v.trial&&['wolf','ember','refuge','lantern'].includes(v.trial)&&f.tick<285)
    return [crownName(j.schools[0]),say('F   Cut the bridge or guard the wagon','F   断桥，或守住马车')]
  const event=orchardHint(f)??wolfHint(f)??emberHint(f)
  if(event)return event
  if(near&&near.student&&near.trained!==undefined&&f.tick-near.trained<280)
    return [near.name+'  →  '+near.student,say('A new apprentice takes the oath','新学徒立誓入门')]
  if(near&&close(near,88)){
    const hall=v.court.halls.find(a=>a.town===near.town&&a.kind===near.kind)
    if(hall)return [near.name+' · '+t(near.kind),hall.load?say('Ready commissions · ','装备就绪 · ')+hall.load:
      say('Waiting for ','等待')+goodName(crafts[near.kind]?.good??'scrap')]
    return [near.name+' · '+crownName(near.kind),near.mentor?say('Taught by ','师从 ')+near.mentor:intro(near.kind)]
  }
}
function sparkle(g:Brush,x:number,y:number,r:number,c:string){
  rect(g,c,x-r,y-1,r*2+1,3)
  rect(g,c,x-1,y-r,3,2*r+1)
  rect(g,'#fff',x-1,y-1,3,3)
}

function skyLanterns(g:Brush,a:Hearth,age:number,quiet:boolean){
  g.save()
  g.globalAlpha=Math.min(1,(330-age)/70)
  for(let i=0;i<9;i++){
    const t=quiet?122:age-i*6
    if(t<0)continue
    const x=round(a.x+(i-4)*33+sin(i+t*.023)*14)
    const y=round(a.y*TILT-48-t*.6-sin(i*4.1)*39)
    oval(g,'#ffae3333',x,y,18,18)
    oval(g,'#fff38666',x,y,10,12)
    rect(g,ink,x-4,y-8,9,17)
    rect(g,rust,x-6,y-6,13,12)
    rect(g,gold,x-5,y-5,11,10)
    rect(g,light,x-2,y-5,5,10)
    rect(g,ice,x-1,y+9,3,5)
  }
  g.restore()
}

// The same device appears on the delegate's staff, the house and the
// banners that already fly over the realm after coronation.
function silk(g:Brush,k:Kind,x:number,y:number,clock:number,selected=false){
  const [base,edge,motif]=armsOf(k)
  rect(g,ink,x-3,y-62,7,62)
  rect(g,rust,x-1,y-60,3,60)
  rect(g,selected?light:gold,x-1,y-60,2,60)
  rect(g,ink,x-17,y-55,36,6)
  rect(g,gold,x-15,y-54,32,3)
  for(let n=-12;n<=12;n++){
    const wave=round(sin(n*.21-clock*.095)*2)
    const r=31-Math.abs(n)*.74
    rect(g,ink,x+n,y-50+wave,1,r+3)
    rect(g,edge,x+n,y-50+wave,1,r)
    if(Math.abs(n)<11)rect(g,base,x+n,y-50+wave,1,r-3)
  }
  for(let y0=0;y0<7;y0++)for(let x0=0;x0<7;x0++)if(motif[y0][x0]==='#'){
    const dx=x0*2-6
    rect(g,y0>3?edge:light,x+dx,y-46+y0*2+sin(dx*.21-clock*.095)*2,2,2)
  }
  if(selected)sparkle(g,x,y-62,7,light)
}
function hall(g:Brush,a:Hearth,time:number,load:number){
  const [d,c]=armsOf(a.kind)
  const sky=a.kind==='fireBow',mountain=a.kind==='armored',blade=a.kind==='spellblade',clan=a.kind==='orcHunter',gun=a.kind==='demolisher'
  const height=sky?35:blade?29:mountain?15:22
  g.save()
  g.translate(round(a.x),round(a.y*TILT))
  g.scale(3,3)
  oval(g,'#291c3966',0,0,29,6)
  for(let side=-1;side<=1;side+=2){
    g.save()
    g.scale(side,1)
    const tower=mountain||sky?height+5:height-4
    rect(g,ink,12,-tower,9,tower)
    rect(g,stone,13,-tower+1,7,tower-2)
    for(let i=0;i<3;i++)rect(g,ink,11+i*4,-tower-2,3,4)
    for(let y=4;y<tower-3;y+=6)rect(g,'#a79587',14,-tower+y,4,1)
    rect(g,d,14,-tower+4,5,8)
    rect(g,c,15,-tower+5,3,4)
    if(clan)for(let i=0;i<10;i++){
      rect(g,ink,18+i*.7,-15-i,5,3)
      rect(g,light,19+i*.7,-14-i,3,1)
    }
    if(gun){
      rect(g,ink,14,-tower-11,6,14)
      rect(g,rust,15,-tower-10,4,12)
      for(let i=0;i<4;i++)oval(g,'#ffe3bd88',17+sin(i+time*.01)*3,-tower-12-((time*.07+i*5)%15),2,2)
    }
    g.restore()
  }
  rect(g,ink,-14,-height,29,height+1)
  rect(g,'#bb8860',-13,-height+2,27,height-3)
  for(let i=0;i<7;i++){
    const w=mountain?13:4+i*2
    rect(g,ink,-w-1,-height-11+i*2,w*2+3,4)
    rect(g,i%2?d:c,-w,-height-10+i*2,w*2+1,2)
    rect(g,d,-w,-height-9+i*2,w*2+1,1)
  }
  for(const x of [-12,9]){
    rect(g,ink,x,-height+5,4,height-5)
    rect(g,gold,x+1,-height+6,2,height-8)
  }
  rect(g,ink,-6,-13,13,13)
  rect(g,d,-5,-11,11,10)
  rect(g,ink,-2,-8,5,8)
  for(let i=0;i<load;i++)rect(g,light,-4+i*3,-11,2,2)
  if(blade||sky)for(let i=0;i<5;i++)rect(g,light,sin(i*4+time*.025)*9,-height-11-(time*.14+i*4)%9,1,2)
  g.restore()
  silk(g,a.kind,a.x,a.y*TILT-height*3-16,time)
}
function lane(g:Brush,path:Vec[]){
  for(const [n,color] of ['#592b3269','#d59152','#f6c87a'].entries())for(let i=1;i<path.length;i++){
    const p=path[i-1],q=path[i],len=Math.hypot(p.x-q.x,p.y-q.y)
    for(let k=0;k<len;k+=4){
      const x=p.x+(q.x-p.x)*k/len,y=(p.y+(q.y-p.y)*k/len)*TILT
      const w=n===0?15:n===1?12:8
      rect(g,color,x-w,y-w*.73,w*2,w*1.46)
      if(n===2&&k%24===0)rect(g,'#ce8445',x-6,y-3,5,3)
    }
  }
}
export function heartGround(g:Brush,f:Frame,time:number,quiet:boolean){
  const v=f.basin!.journey!.heart!,clock=quiet?0:time
  for(const a of v.homes){
    if(visibility(f,0,a)!==2)continue
    lane(g,a.path)
    const h=v.court.halls.find(x=>x.town===a.town&&x.kind===a.kind)
    if(h)hall(g,a,clock,h.load)
  }
  for(const a of v.court.remains){
    if(visibility(f,0,a)!==2||v.homes.some(k=>k.kind===a.kind&&k.town===a.town))continue
    const glass=a.kind==='glass'
    if(glass&&v.fletchers.some(k=>k.town===a.town))continue
    const x=a.x-(glass?92:0),y=a.y*TILT+(glass?79:0)
    oval(g,'#3017348a',x,y,48,20)
    for(let i=0;i<11;i++)rect(g,i%2?stone:ink,x+cos(i*5)*31,y+sin(i*5)*13,13,7)
    rect(g,ink,x-23,y-47,5,47)
    rect(g,'#544350',x-19,y-42,17,20)
    rect(g,glass?ice:gold,x-17,y-40,11,4)
  }
  wolfGround(g,f,time,quiet)
  emberGround(g,f,time,quiet)
  orchardGround(g,f,time,quiet)
}
function plaque(g:Brush,p:Vec,text:string,color:string,offset:number){
  g.save()
  g.translate(round(p.x),round(p.y*TILT-offset))
  g.font='900 14px Barlow, "Microsoft YaHei", sans-serif'
  g.textAlign='center'
  g.strokeStyle=ink;g.lineWidth=4;g.lineJoin='round'
  g.strokeText(text,0,0);g.fillStyle=color;g.fillText(text,0,0)
  g.restore()
}
function ceremony(g:Brush,f:Frame,time:number,quiet:boolean){
  const b=f.basin!,j=b.journey!,v=j.heart!,hero=f.heroes[0],seat=b.frontier!.towns[j.seat]
  if(!seat||visibility(f,0,seat)!==2)return
  const oath=v.coronation,age=f.tick-(oath?.at??-999),clock=quiet?0:time
  if(oath&&age<215){
    const home=v.homes.find(h=>h.town===oath.town&&h.kind===oath.kind)
    if(!home)return
    const [,c]=armsOf(oath.kind)
    g.save()
    g.globalAlpha=Math.min(1,(215-age)/40)
    for(let i=0;i<28;i++){
      const u=quiet?.85:Math.max(0,Math.min(1,(age-i*1.7)/76))
      const a=i*2.42,b=sin(u*PI)
      const x=seat.x+(home.x-seat.x)*u+cos(a)*(b*54+32),y=(seat.y+(home.y-seat.y)*u)*TILT-b*133+sin(a)*(58+b*23)
      if(u===1||!u)continue
      sparkle(g,x,y,i%3?3:7,i%2?c:light)
    }
    for(let i=0;i<35;i++){
      const k=i*2.4,r=quiet?100:Math.min(1,age/56)*(98+i*2)
      const x=seat.x+cos(k)*r,y=seat.y*TILT+sin(k)*r*.64
      rect(g,i%2?gold:c,x,y-(quiet?0:(age*1.65+i*13)%120),4,7)
    }
    g.restore()
    return
  }
  const selected=chosen(v.delegates,hero)
  for(const d of v.delegates){
    const [,c]=armsOf(d.kind),on=d===selected&&j.ready
    const approach=quiet?1:Math.min(1,Math.max(0,(f.tick-d.at)/30))
    const x=round(d.x+(1-approach)*(d.x-seat.x)*.85),y=round(d.y*TILT+(d.kind==='fireDrake'?-185:-49)*(1-approach))
    const height=d.kind==='fireDrake'?2:1.9
    g.save()
    g.translate(x,y)
    oval(g,'#27143696',0,1,40,14)
    oval(g,on?light:ink,0,0,37,12)
    oval(g,on?gold:c,0,0,34,10)
    oval(g,armsOf(d.kind)[0],0,0,32,8)
    silk(g,d.kind,-31,0,clock,on)
    if(on)for(let i=0;i<6;i++)sparkle(g,cos(i*PI/3+clock*.046)*37,sin(i*PI/3+clock*.046)*11,4,light)
    if(dist2(d,hero)<43**2)g.globalAlpha=.46
    g.scale(d.x>seat.x?-height:height,height)
    sprite(g,d.kind,0,approach<1?'walk':'idle',false,false,2,undefined,undefined,Math.floor(clock/8)%4)
    g.restore()
    if(on||v.delegates.length<=4){
      const text=d.kind==='wolfRider'?say('Wolves','群狼'):d.kind==='fireDrake'?say('Ember','烬翼'):d.kind==='healer'?say('Orchard','繁花'):t(d.kind)
      plaque(g,d,(on?'[F]  ':'')+text,on?light:c,81)
    }
  }
}
function student(g:Brush,p:Vec,c:string,time:number,side:number){
  g.save()
  g.translate(round(p.x),round(p.y*TILT))
  g.scale(2*side,2)
  oval(g,'#1d142965',0,0,7,2)
  stamp(g,['..kkkkkk...','.kcccccck..','.kccwwccck.','kccccccccck','.kkkffffkk.','.kcfkfkk...','.kkffffk...','..kccck....','.kccyckkk..','kccccckwk..','kkkccckkk..','..kkkkk....'],-5,-13,
    {k:ink,c,f:'#ea9f66',w:light,y:gold})
  const a=round(sin(time*.22))
  rect(g,ink,-3+a,-2,2,3);rect(g,ink,1-a,-2,2,3)
  g.restore()
}
export function heartPaint(g:Brush,f:Frame,time:number,quiet:boolean){
  const b=f.basin!,j=b.journey!,v=j.heart!,hero=f.heroes[0],clock=quiet?0:time
  wolfPaint(g,f,time,quiet)
  orchardPaint(g,f,time,quiet)
  emberPaint(g,f,time,quiet)
  for(const a of v.homes){
    if(visibility(f,0,a)!==2)continue
    const [,color]=armsOf(a.kind)
    const hall=v.court.halls.find(h=>h.town===a.town&&h.kind===a.kind)
    if(hall){
      const side=cos(clock*.024)>0?1:-1
      student(g,{x:a.x+sin(clock*.024)*56,y:a.y+32},color,clock,side)
      if(f.tick-hall.worked<90)for(let i=0;i<6;i++)
        sparkle(g,a.x+sin(i+clock*.04)*25,a.y*TILT-25-(clock+i*14)%46,4,color)
    }
    if(a.student){
      const u=.5+.45*cos(clock*.016),way=a.path[0],p={x:a.x+(way.x-a.x)*u,y:a.y+(way.y-a.y)*u+23}
      student(g,p,color,clock,Math.sign((a.x-way.x)*sin(clock*.016))||1)
      if(dist2(hero,a)<172**2||a.trained!==undefined&&f.tick-a.trained<180)plaque(g,p,a.student,light,38)
    }
    if(hall&&dist2(hero,a)<350**2)plaque(g,a,a.name+' · '+t(a.kind),light,169)
    if(a.lantern&&a.lantern.at>=0&&f.tick-a.lantern.at<330)skyLanterns(g,a,f.tick-a.lantern.at,quiet)
    const age=f.tick-a.born
    if(!quiet&&age>=0&&age<121)for(let i=0;i<16;i++){
      const k=i*PI/8
      sparkle(g,a.x+cos(k+age*.03)*96,a.y*TILT+sin(k+age*.03)*36-age*.94,age>90?2:5,i%2?color:gold)
    }
  }
  for(const a of v.travelers){
    if(visibility(f,0,a)!==2)continue
    const color=a.kind==='glass'?ice:armsOf(a.kind)[1]
    student(g,{x:a.x,y:a.y-32},color,0,1)
    plaque(g,a,a.name,color,66)
    if(!quiet)for(let i=0;i<4;i++)sparkle(g,a.x+sin(i+clock*.061)*29,a.y*TILT-((clock*.65+i*13)%49)-12,3,color)
  }
  for(const a of v.fletchers){
    const t=b.frontier!.towns[a.town]
    if(visibility(f,0,t)===2&&dist2(hero,t)<450**2)plaque(g,{x:t.x-94,y:t.y+97},a.name,ice,61)
  }
  if(v.delegates.length||v.coronation&&f.tick-v.coronation.at<215)ceremony(g,f,time,quiet)
}
