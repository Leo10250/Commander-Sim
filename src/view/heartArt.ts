import type {Kind} from '../game/content'
import {chosen,type Hearth} from '../game/heart'
import {crafts} from '../game/court'
import {dist2,TILT,type Frame,type Vec} from '../game/model'
import {visibility} from '../game/vision'
import {say,t} from '../i18n'
import {rect,oval,stamp,type Brush} from './art'
import {gait} from './fieldPose'
import {person,seated} from './frontierPeople'
import {strideHeading} from './frontierMotion'
import {sprite} from './basinArt'
import {companyCloth,garrisonDye} from './companyArt'
import {arms,hasCrest} from './royalArms'
import {crests,oathColors} from './oathBadge'
import {bannerPosts} from './oathArt'
import {ceremonyTicks,crownName,districtName,townName,traditionName} from './frontierText'
import {royalOrder} from './foundingText'
import {royalHornPaint} from './royalHornArt'
import {goodName} from './wealthNames'
import {wolfGround,wolfPaint,wolfHint} from './wolfCrownArt'
import {emberGround,emberPaint,emberHint} from './emberCrownArt'
import {orchardGround,orchardPaint,orchardHint} from './orchardCrownArt'

const ink='#1b1730',gold='#ffbd43',light='#fff6bd',rust='#ac562d',stone='#605881',ice='#90f9ff'
const {cos,sin,PI,round}=Math
const armsOf=(k:Kind)=>arms[k as keyof typeof arms]??arms.pike
function delegate(g:Brush,f:Frame,kind:Kind,arriving:boolean,frame:number) {
  const before=g.palette
  g.palette=companyCloth[garrisonDye(f,f.basin!.journey!.seat)]
  sprite(g,kind,0,arriving?(frame<4?'walk':'stride'):'idle',false,false,2,undefined,undefined,frame)
  g.palette=before
}
const intro=(k:Kind)=>k==='wolfRider'?say('Hunters guard the roads','猎人守护商路'):
  k==='healer'?say('Medics recover the fallen','医师救回阵亡者'):
  k==='fireDrake'?say('Dragons carry stranded wagons','飞龙运送受困的马车'):
  t(k)+say(' · Train at the hall',' · 学堂授艺')

export function assemblyHint(f:Frame){
  const j=f.basin!.journey!
  if(!j.ready||j.town!==j.seat||!j.heart)return
  if(j.opening)return [townName(f.basin!.frontier!.towns[j.seat]),say('F   Convene the council','F   召集议会')]
  const d=chosen(j.heart.delegates,f.heroes[0])
  if(!d)return
  return [crownName(d.kind),say('F   Swear the oath · ','F   宣誓 · ')+intro(d.kind)]
}

export function kingdomHint(f:Frame){
  const b=f.basin!,v=b.journey!.heart,hero=f.heroes[0]
  if(!v||!hero.hp||hero.back)return
  const oath=v.coronation
  if(oath&&oath.at>=0&&f.tick-oath.at<360&&b.teams[0].horn>=100&&hero.horn<=0){
    if(b.journey!.opening)return [traditionName(oath.kind),royalOrder(oath.kind).tip]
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
  const night=a.kind==='graveKnight'
  const height=sky?35:blade?29:night?27:mountain?15:22
  g.save()
  g.translate(round(a.x),round(a.y*TILT))
  g.scale(3,3)
  oval(g,'#291c3966',0,0,29,6)
  for(let side=-1;side<=1;side+=2){
    g.save()
    g.scale(side,1)
    const tower=mountain||sky||night?height+5:height-4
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
    if(night){
      // Twin spires and cold flames repeat the seal above the gate.
      for(let i=0;i<5;i++){
        rect(g,ink,11+i,-tower-2*i-3,11-2*i,4)
        rect(g,d,12+i,-tower-2*i-2,9-2*i,2)
      }
      const flicker=round(sin(time*.11+side))
      oval(g,c+'38',16,-tower-14,5,5)
      rect(g,c,15,-tower-16+flicker,3,5-flicker)
      rect(g,light,16,-tower-14,1,3)
      rect(g,c,17+flicker,-tower-19+flicker,1,2)
    }
    g.restore()
  }
  rect(g,ink,-14,-height,29,height+1)
  rect(g,night?stone:'#bb8860',-13,-height+2,27,height-3)
  for(let i=0;i<7;i++){
    const w=mountain?13:4+i*2
    rect(g,ink,-w-1,-height-11+i*2,w*2+3,4)
    rect(g,i%2?d:c,-w,-height-10+i*2,w*2+1,2)
    rect(g,d,-w,-height-9+i*2,w*2+1,1)
  }
  for(const x of [-12,9]){
    rect(g,ink,x,-height+5,4,height-5)
    rect(g,night?c:gold,x+1,-height+6,2,height-8)
  }
  rect(g,ink,-6,-13,13,13)
  rect(g,d,-5,-11,11,10)
  rect(g,ink,-2,-8,5,8)
  if(clan||night||a.kind==='pike'){
    // Reinforced lintel and a lamp on each post. The tiny lights beneath
    // the seal still count actual charges remaining in the hall.
    rect(g,ink,-6,-23,13,10)
    rect(g,c,-5,-22,11,9)
    rect(g,d,-4,-22,9,9)
    stamp(g,[...armsOf(a.kind)[2]],-3,-21,{'#':light})
    for(const side of [-1,1]){
      const x=side*8
      rect(g,ink,x-1,-11,3,9)
      rect(g,c,x,-10,1,5)
      rect(g,light,x,-9,1,2)
      for(const y of [-17,-5])rect(g,'#dca868',side*10-1,y,3,1)
      for(let i=0;i<3;i++)rect(g,'#9294a8',side*17-2,-7+i*2,4,1)
    }
  }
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
export function heartGround(g:Brush,f:Frame,time:number,quiet:boolean,onScreen:(p:Vec)=>boolean){
  const v=f.basin!.journey!.heart!,clock=quiet?0:time
  for(const a of v.homes){
    if(f.basin?.starAge&&a.town===0&&a.owner===0)continue
    if(visibility(f,0,a)!==2)continue
    lane(g,a.path)
    if(!onScreen(a))continue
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
// A single table ties the witnesses together. Nothing on the ground
// responds to proximity except the town square itself.
function councilTable(g:Brush,f:Frame,seat:Vec,clock:number,quiet:boolean){
  const j=f.basin!.journey!,people=j.heart!.delegates
  if(!people.length)return
  const hero=f.heroes[0],y=people[0].y,half=Math.max(50,people.length*29+8)
  const oak='#a85439',wood='#e99d4c',trim=j.ready&&j.town===j.seat?light:gold
  g.save()
  g.translate(round(seat.x),round(y*TILT))
  if(Math.abs(hero.x-seat.x)<half+30&&Math.abs(hero.y-y)<66)g.globalAlpha=.38
  oval(g,'#30183885',0,10,half+14,19)
  for(const d of people){
    const age=quiet?1:Math.min(1,Math.max(0,(f.tick-d.at)/35))
    g.save()
    const side=d.x<=seat.x?1:-1
    g.translate(round(d.x-seat.x-side*(1-age)*34),round(-3+(1-age)*35))
    g.scale(side,1)
    const frame=gait(d.kind,d.at+round(d.x),clock*1000/60,age<1,quiet)
    delegate(g,f,d.kind,age<1,frame)
    g.restore()
  }
  rect(g,ink,-half,-6,half*2+1,31)
  rect(g,oak,-half+2,-4,half*2-3,26)
  rect(g,wood,-half+2,-4,half*2-3,7)
  rect(g,ink,-half+4,4,half*2-7,17)
  rect(g,'#253b58',-half+5,5,half*2-9,14)
  rect(g,trim,-half+2,21,half*2-3,2)
  for(const side of [-1,1]){
    const x=side*(half-8)
    rect(g,ink,x-5,-11,11,37)
    rect(g,oak,x-3,-8,7,32)
    rect(g,gold,x-2,-9,3,30)
    rect(g,ink,x-5,-19,11,11)
    rect(g,gold,x-3,-18,7,8)
    rect(g,light,x-1,-17,3,6)
    rect(g,ink,x-3,-21,7,2)
    rect(g,gold,x,-23,1,3)
    if(j.ready&&j.town===j.seat)sparkle(g,x,-25,4+round(sin(clock*.06)),light)
  }
  // The two open pages and wax seal sit on the same desk for every oath.
  rect(g,ink,-16,-7,33,12)
  rect(g,light,-14,-6,29,9)
  rect(g,oak,-1,-6,2,9)
  for(const x of [-11,3])for(const y of [-4,-1])rect(g,'#c98254',x,y,8,1)
  rect(g,'#be314e',9,-1,4,4)
  g.font='900 14px Barlow, "Microsoft YaHei", sans-serif'
  g.fillStyle=trim;g.textAlign='center'
  g.fillText(say('Council','议会'),0,17)
  g.restore()
}

// Raise the chosen seal at both flanks. The town name and the player
// remain visible in the middle, even with the journal notice above.
function raiseBanner(g:Brush,k:Kind,x:number,y:number,age:number,quiet:boolean){
  if(!hasCrest(k))return
  const [base,edge]=arms[k],u=quiet?1:1-(1-Math.min(1,age/48))**3
  const width=26,h=round(60*u)
  g.save()
  g.translate(round(x),round(y+60*(1-u)))
  for(let x=-width;x<=width;x++){
    const wave=quiet?0:round(1.8*sin(x*.1-age*.075)),length=h-round(Math.abs(x)*u*.58)
    rect(g,ink,x,wave,1,length+3)
    if(Math.abs(x)<width-1)rect(g,edge,x,wave,1,length+1)
    if(Math.abs(x)<width-5&&length>3)rect(g,base,x,wave,1,length-3)
  }
  if(h>=42){
    g.save()
    g.translate(-16,7)
    g.scale(3,3)
    stamp(g,crests[k],0,0,oathColors(k))
    g.restore()
  }
  rect(g,ink,-35,-5,71,8)
  rect(g,gold,-33,-3,67,4)
  rect(g,light,-32,-3,65,1)
  g.save()
  g.scale(2,2)
  stamp(g,['......#......','#....#w#....#','gw#.#gwg#.#wg','ggg#ggggg#ggg','#ggggwcggggg#','#ccccccccccc#','.###########.'],-6,-9,
    {'#':ink,g:gold,w:light,c:'#ec7d35'})
  g.restore()
  for(const x of [-34,34])sparkle(g,x,-1,5,light)
  g.restore()
}
function ceremony(g:Brush,f:Frame,time:number,quiet:boolean){
  const b=f.basin!,j=b.journey!,v=j.heart!,hero=f.heroes[0],seat=b.frontier!.towns[j.seat]
  if(!seat||visibility(f,0,seat)!==2)return
  const oath=v.coronation,age=f.tick-(oath?.at??-999),clock=quiet?0:time
  if(oath&&age<ceremonyTicks){
    const home=v.homes.find(h=>h.town===oath.town&&h.kind===oath.kind)
    if(!home)return
    const [,c]=armsOf(oath.kind)
    g.save()
    g.globalAlpha=Math.min(1,(ceremonyTicks-age)/40)
    if(j.opening){
      const post=bannerPosts(seat.rank)
      for(const side of [-1,1]){
        const x=seat.x+side*post.x*2,y=seat.y*TILT+post.y*2+3
        if(Math.abs(x-hero.x)>55||Math.abs(y+35-hero.y*TILT)>70)
          raiseBanner(g,oath.kind,x,y,age,quiet)
      }
    }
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
  if(j.opening)return councilTable(g,f,seat,clock,quiet)
  const selected=chosen(v.delegates,hero)
  for(const d of v.delegates){
    const [,c]=armsOf(d.kind),on=d===selected&&j.ready
    const approach=quiet?1:Math.min(1,Math.max(0,(f.tick-d.at)/30))
    const x=round(d.x+(1-approach)*(d.x-seat.x)*.85),y=round(d.y*TILT+(d.kind==='fireDrake'?-185:-49)*(1-approach))
    const height=d.kind==='fireDrake'?1.25:1.08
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
    const frame=gait(d.kind,d.at,clock*1000/60,approach<1,quiet)
    delegate(g,f,d.kind,approach<1,frame)
    g.restore()
    if(on||v.delegates.length<=4){
      const text=d.kind==='wolfRider'?say('Wolves','群狼'):d.kind==='fireDrake'?say('Ember','烬翼'):d.kind==='healer'?say('Orchard','繁花'):t(d.kind)
      plaque(g,d,(on?'[F]  ':'')+text,on?light:c,81)
    }
  }
}
function student(g:Brush,p:Vec,c:string,time:number,side:number,seed:number,riding=false,walking=true){
  g.save()
  g.translate(round(p.x),round(p.y*TILT))
  g.scale(side,1)
  const frame=gait('builder',seed,time*1000/60,!riding&&walking,!time)
  if(riding)seated(g,'porter',0,0,frame,1)
  else person(g,'porter',time&&walking?'walk':'idle',frame)
  // School colours stay visible on the satchel.
  const y=(riding?-5:-10)-(frame%4===2?1:0)
  rect(g,ink,-9,y,8,7)
  rect(g,c,-8,y+1,6,4)
  rect(g,gold,-6,y+2,2,2)
  g.restore()
}
function pupil(a:Hearth,clock:number){
  const u=.5+.45*cos(clock*.016),way=a.path[0]
  return {x:a.x+(way.x-a.x)*u,y:a.y+(way.y-a.y)*u+23}
}
export function heartNames(f:Frame,quiet:boolean,name:(p:Vec,text:string,color:string,height:number)=>void,ambient=name){
  const b=f.basin!,v=b.journey!.heart!,hero=f.heroes[0]
  for(const a of v.homes){
    if(b.starAge&&a.town===0&&a.owner===0)continue
    if(b.journey!.opening&&a.capital&&a.owner===0&&visibility(f,0,a)===2&&
      (dist2(hero,a)<360**2||f.tick-b.journey!.foundedAt<390)){
      const height=a.kind==='healer'?119:a.kind==='fireDrake'?208:169
      const show=f.tick-b.journey!.foundedAt<390?name:ambient
      show(a,districtName(a.kind),armsOf(a.kind)[1],height)
    }
    if(!a.student||visibility(f,0,a)!==2)continue
    const fresh=a.trained!==undefined&&f.tick-a.trained<180
    if(dist2(hero,a)<172**2||fresh){
      const show=fresh?name:ambient
      show(pupil(a,quiet?0:f.tick),a.student,light,32)
    }
  }
  for(const a of v.fletchers){
    const town=b.frontier!.towns[a.town]
    if(visibility(f,0,town)===2&&dist2(hero,town)<450**2)
      ambient({x:town.x-94,y:town.y+97},a.name,ice,61)
  }
  for(const a of v.travelers)if(visibility(f,0,a)===2){
    const show=a.stranded===undefined?ambient:name
    show(a,a.name,'#ffe298',a.stranded===undefined?68:38)
  }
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
      student(g,{x:a.x+sin(clock*.024)*56,y:a.y+32},color,clock,side,a.town)
      if(f.tick-hall.worked<90)for(let i=0;i<6;i++)
        sparkle(g,a.x+sin(i+clock*.04)*25,a.y*TILT-25-(clock+i*14)%46,4,color)
    }
    if(a.student){
      student(g,pupil(a,clock),color,clock,Math.sign((a.x-a.path[0].x)*sin(clock*.016))||1,a.town+1)
    }
    if(hall&&!(j.opening&&a.capital&&a.owner===0)&&dist2(hero,a)<350**2)plaque(g,a,a.name+' · '+t(a.kind),light,169)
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
    const riding=a.stranded===undefined
    const heading=strideHeading(a)
    const left=heading===undefined?b.frontier!.towns[a.to]?.x<a.x:cos(heading)<0
    student(g,{x:a.x,y:a.y-(riding?32:0)},color,clock,left?-1:1,a.to,riding,heading!==undefined)
    if(!quiet)for(let i=0;i<4;i++)sparkle(g,a.x+sin(i+clock*.061)*29,a.y*TILT-((clock*.65+i*13)%49)-12,3,color)
  }
  if(v.delegates.length||v.coronation&&f.tick-v.coronation.at<ceremonyTicks)ceremony(g,f,time,quiet)
  if(j.opening&&v.coronation)royalHornPaint(g,f,quiet)
}
