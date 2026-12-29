import {crossingWidth} from '../game/atlas'
import {dist2,TILT,type Frame,type Vec} from '../game/model'
import type { Culture } from '../game/frontier'
import {harborName,patron,port,type Harbor,type Merchant} from '../game/princes'
import {visibility} from '../game/vision'
import {say} from '../i18n'
import {canvas,oval,rect,stamp,type Brush} from './art'
import {horse,wagon} from './frontierPeople'
import {townName} from './frontierText'
import {itemName} from './treasureText'
import {goodName,goodColor} from './wealthNames'

const ink='#231836',gold='#ffba39',light='#fff498',bronze='#b2522d',ivory='#fff6dc',ruby='#c92548'
const jade='#039480',night='#253255',ice='#72fff9',wood='#713645',rose='#f87586'
const palette=[jade,ruby,'#6553d2','#167ac1','#e77420']
const colors:Record<Culture,string>={orchard:'#ec6073',forge:'#3974ae',raider:'#bd214b',orc:'#699521'}
const {sin,cos,PI}=Math
const cityTitle=(p:Harbor)=>say(harborName[p.rank],['','浮码头','花灯埠','金穹商都','万旗之城'][p.rank])
const rankName=(w:Merchant)=>[say('Peddler','行商'),say('Trader','商人'),say('Magnate','巨商'),say('Prince','商王')][w.tier]

export function princesHint(f:Frame){
  const j=f.basin?.journey,v=j?.wealth?.princes,h=f.heroes[0]
  if(!j||!v||!h.hp||h.back||h.slot!==-1||j.walking?.aboard||j.dragon.mounted||j.harvest?.flight!==undefined)return
  const p=port(v,h),q=v.news
  if(q&&f.tick-q.at<155&&dist2(q,h)<445**2){
    const who=q.name??(p?cityTitle(p):say('Merchant guild','商会'))
    switch(q.kind){
      case 'gift':return [who,q.find?itemName(q.find):say('The guild fills your horn','商会补充了你的号角')]
      case 'charter':return [who,say('Your banner · +1 coin per caravan','升起王旗 · 每辆商车缴纳 1 金币')]
      case 'loss':return [who,say('Stop the fleeing thief!','追上逃跑的劫匪！')]
      case 'rescued':return [who,say('Cargo recovered · Ride on!','夺回货物 · 继续前进！')]
      case 'pledge':return [who,say('Guard the caravan to the gate','护送商车进城')]
      case 'paid':return [who,q.find?say('Escort paid · ','护送报酬 · ')+itemName(q.find):say('Escort paid · Renown and civilization','护送报酬 · 声望与文明')]
      case 'fled':return [who,say('Contract lost · Stay near the cart','护送失约 · 请跟紧商车')]
      case 'blocked':return [who,say('All gates shut · Contract cancelled','商路封锁 · 护送中止')]
    }
  }
  if(p&&p.rank>=3&&!p.gift&&p.owner!==1)return [cityTitle(p),say('Enter   Receive the guild’s gift','回车   领取商会礼物')]
  if(p&&p.rank>=2&&p.owner!==0&&j.founded){
    const occupied=f.armies[1].some(u=>u.hp>0&&dist2(u,p)<190**2)
    return [cityTitle(p),occupied?say('Drive enemies off the quay','击退码头上的敌人'):say('Enter   Raise your banner','回车   升起王旗')]
  }
  const signed=v.merchants.find(w=>w.contract!==undefined)
  if(signed&&dist2(signed,h)<482**2){
    if(signed.grab||!signed.good)return [signed.name,signed.good?say('Break the ambush!','击退伏兵！'):say('Hunt down the thief','追击劫匪')]
    return [signed.name,say('Escort to ','护送至')+townName(f.basin!.frontier!.towns[signed.to])]
  }
  const w=patron(v,h)
  if(w&&!signed)return [rankName(w)+' '+w.name+' · '+goodName(w.good!),say('Enter   Take escort contract','回车   接受护送委托')]
  if(p&&p.rank>=2&&f.tick-p.built<350)
    return [cityTitle(p),p.owner===0?say('Passage pays tribute','商旅纳贡'):say('The trading port grows','贸易港正在扩建')]
}
function banner(g:Brush,x:number,y:number,c:string,t:number,size=13){
  rect(g,ink,x-1,y,3,19)
  rect(g,gold,x,y,1,18)
  rect(g,light,x-1,y-2,3,3)
  for(let i=1;i<=size;i++){
    const h=8-(i>size-4?size-i+1:0),dy=sin(t*.1+x+i*.38)*i/8
    rect(g,ink,x+i,y+2+dy,1,h+2)
    rect(g,c,x+i,y+3+dy,1,h)
    rect(g,light,x+i,y+3+dy,1,1)
    if(i===4||i===5)rect(g,gold,x+i,y+5+dy,1,3)
  }
}
function spark(g:Brush,x:number,y:number,c:string){
  rect(g,c,x-2,y,5,1)
  rect(g,c,x,y-2,1,5)
  rect(g,ivory,x,y,1,1)
}
function plate(g:Brush,x:number,y:number,w:number,h:number,c:string){
  rect(g,ink,x-1,y-1,w+2,h+2)
  rect(g,c,x,y,w,h)
}
function dome(g:Brush,x:number,y:number,r:number,c:string){
  const h=Math.round(r*1.35)
  for(let j=0;j<h;j++){
    const q=j/h,width=Math.max(1,Math.round((sin(q*2.3)**1.65)*r))
    rect(g,ink,x-width-1,y-h+j,2*width+3,1)
    rect(g,c,x-width,y-h+j,2*width+1,1)
    rect(g,'#48173966',x-width,y-h+j,width*.45,1)
    rect(g,'#fff4a974',x+width*.18,y-h+j,width*.56,1)
    rect(g,light,x+width*.45,y-h+j,1,1)
    rect(g,gold,x-width*.48,y-h+j,1,1)
  }
  plate(g,x-r,y-1,2*r,3,gold)
  rect(g,light,x-r,y-1,2*r,1)
  plate(g,x-1,y-h-3,3,5,gold)
}
function arch(g:Brush,x:number,y:number,w:number,h:number){
  oval(g,ink,x,y-h,w,w)
  rect(g,ink,x-w,y-h,2*w+1,h)
  oval(g,bronze,x,y-h,w-1,w-1)
  rect(g,bronze,x-w+1,y-h,2*w-1,h-1)
  oval(g,night,x,y-h,w-2,w-2)
  rect(g,night,x-w+2,y-h,2*w-3,h)
  rect(g,gold,x-1,y-h,3,h-3)
  rect(g,light,x,y-h,1,h-4)
}
function spire(g:Brush,x:number,y:number,h:number,c:string){
  plate(g,x-8,y-h,17,h,'#cc8c61')
  rect(g,ivory,x-3,y-h,10,h)
  for(let i=12;i<h;i+=14)arch(g,x,y-h+i,4,6)
  plate(g,x-10,y-h+6,21,3,bronze)
  rect(g,gold,x-9,y-h+6,19,1)
  dome(g,x,y-h,11,c)
}
function quarter(g:Brush,x:number,y:number,type:Culture){
  const c=colors[type]
  plate(g,x-13,y-20,27,20,wood)
  rect(g,'#ca8054',x-7,y-20,20,20)
  arch(g,x,y,5,9)
  if(type==='orchard'){
    for(let i=0;i<7;i++){
      const a=x-16+i*5
      plate(g,a,y-24,5,12,i%2?rose:ivory)
      rect(g,i%2?ruby:gold,a,y-15,5,4)
    }
    for(const k of [-1,1])for(let i=0;i<4;i++){
      oval(g,ink,x+k*(6+2*i),y-3-i%2,3,3)
      oval(g,i%2?rose:gold,x+k*(6+2*i),y-4-i%2,2,2)
    }
  }else if(type==='forge'){
    plate(g,x-12,y-35,7,13,'#947370')
    rect(g,ink,x-13,y-35,9,2)
    rect(g,light,x-13,y-33,9,1)
    for(let i=0;i<11;i++){
      rect(g,ink,x-6-i,y-31+i,13+2*i,2)
      rect(g,c,x-5-i,y-31+i,11+2*i,1)
    }
    rect(g,gold,x-15,y-20,31,2)
    oval(g,'#ff7337',x,y-5,3,4)
    oval(g,light,x+1,y-4,2,3)
  }else{
    for(let i=0;i<18;i++){
      rect(g,ink,x-i,y-33+i,2*i+1,2)
      rect(g,c,x-i+1,y-33+i,2*i-1,1)
      rect(g,gold,x-i*.54,y-33+i,2,1)
    }
    if(type==='orc')for(const s of [-1,1])for(let i=0;i<12;i++){
      rect(g,ink,x+s*(12+i/2)-2,y-16-i,5,2)
      rect(g,ivory,x+s*(12+i/2)-1,y-16-i,3,1)
    }
  }
}

const halls=new Map<string,HTMLCanvasElement>()
function palace(p:Harbor){
  const key=p.rank+'-'+p.quarters.join(',')
  const old=halls.get(key)
  if(old)return old
  const g=canvas(228,140)
  g.translate(114,121)
  const rank=p.rank,wide=[0,23,43,65,90][rank]
  oval(g,'#121a4773',0,-7,wide+7,15)
  plate(g,-wide,-18,wide*2,20,wood)
  for(let i=-wide+1;i<wide;i+=6){
    rect(g,bronze,i,-18,5,15)
    rect(g,'#e99b58',i,-18,4,10)
  }
  rect(g,gold,-wide,-2,wide*2,2)
  for(let i=-wide+2;i<wide;i+=13){
    plate(g,i-2,-5,5,11,wood)
    rect(g,gold,i-2,-5,5,2)
  }
  if(rank>1){
    for(const s of [-1,1]){
      if(rank===4){
        spire(g,s*51,-34,46,jade)
        quarter(g,s*74,-12,p.quarters[(s<0?2:3)%p.quarters.length])
      }
      spire(g,s*(rank===2?24:34),-14,rank===2?21:37,rank===2?ruby:gold)
    }
    plate(g,-23,-34,46,21,bronze)
    rect(g,ivory,-15,-33,38,17)
    for(const s of [-1,1])arch(g,s*15,-15,4,9)
    if(rank>=3){
      plate(g,-18,-52,36,19,ivory)
      for(const x of [-12,-4,4,12])arch(g,x,-34,3,11)
      dome(g,0,-53,21,rank===3?jade:gold)
      plate(g,-24,-35,48,4,jade)
      rect(g,light,-22,-35,44,1)
      for(const s of [-1,1])quarter(g,s*(rank===3?48:42),-7,p.quarters[(s<0?0:1)%p.quarters.length])
    }else dome(g,0,-35,15,jade)
    arch(g,0,-13,8,13)
    rect(g,gold,-11,-14,22,2)
    rect(g,'#ef7959',-12,-11,24,2)
    rect(g,'#ffdf81',-14,-8,28,2)
  }else quarter(g,0,-9,p.quarters[0]??'orchard')
  halls.set(key,g.canvas)
  return g.canvas
}
function citizen(g:Brush,x:number,y:number,c:string,time:number){
  oval(g,'#3116376d',x,y,4,2)
  stamp(g,['..####..','.#{cc}#.','##yyyy##','.kfsfkk.','..#ff#..','.##cc##.','.fccyyf.','..#cc#..'],Math.round(x)-4,Math.round(y)-10,
    {'#':ink,k:wood,f:'#ffbb7a',s:ink,'{':light,'}':gold,c,y:gold})
  rect(g,ink,x-2,y-2,1,2+sin(time))
  rect(g,ink,x+1,y-2,1,2-sin(time))
}
function label(g:Brush,x:number,y:number,text:string,c:string){
  g.save()
  g.font='800 14px Barlow, "Microsoft YaHei", sans-serif'
  g.textAlign='center'
  g.textBaseline='middle'
  const w=g.measureText(text).width
  rect(g,'#10152af2',x-w*.5-6,y-11,w+12,21)
  rect(g,c,x-w*.5-6,y+9,w+12,2)
  g.fillStyle=c
  g.fillText(text,x,Math.round(y))
  g.restore()
}
function shot(g:Brush,p:Vec,target:Vec&{at:number},f:Frame){
  const u=(f.tick-target.at)/15
  if(u<0||u>1)return
  const x=p.x+(target.x-p.x)*u,y=(p.y+(target.y-p.y)*u)*TILT-25-36*sin(u*PI)
  oval(g,'#ff7b3855',x,y,9,9)
  oval(g,gold,x,y,5,5)
  oval(g,ivory,x,y,3,3)
}
function portPaint(g:Brush,p:Harbor,t:number,f:Frame,quiet:boolean){
  const rank=p.rank,age=f.tick-p.built
  const dock=(crossingWidth(p.y)+22)*TILT
  const crest=p.owner===0?'#277dfa':p.owner===1?ruby:jade
  const wide=[0,23,43,65,90][rank]
  const k=rank===4?2.13:2
  const px=p.x,py=p.y*TILT-dock
  g.save()
  g.translate(px,py)
  g.scale(k,k)
  const bob=Math.round(sin(t*.05))
  for(let i=0;i<21;i++){
    const x=24*sin(i*12.34),y=(t*.15+13*i)%55+dock*2/k
    rect(g,'#eaffffac',x,y+5,2+sin(t*.08+i)*3,1)
  }
  g.drawImage(palace(p),-114,-121+bob)
  if(rank>=2){
    const h=rank<3?-62:-92
    banner(g,1,h+bob,crest,t,20)
    for(const s of [-1,1]){
      if(rank>2)banner(g,34*s,-78+bob,crest,t,13)
      if(rank===4){
        banner(g,51*s,-105+bob,s>0?rose:jade,t,13)
        banner(g,80*s,-59+bob,s>0?jade:rose,t,18)
      }
      const len=wide-3
      for(let i=0;i<len;i++){
        const y=-27+11*sin(i/len*PI)+sin(t*.07+i*.1)+bob
        rect(g,ink,s*i,y,1,1)
        if(i%6===2){
          const c=palette[(i+rank)%5]
          for(let j=0;j<4;j++)rect(g,c,s*i-2+j*.5,y+j+1,5-j,1)
          rect(g,gold,s*i-1,y+1,2,1)
        }
      }
    }
  }
  for(let i=0;i<rank*3;i++){
    const x=sin(t*.017+i*2.7)*(wide-4),y=-3-i%3*1.8
    citizen(g,x,y, palette[i%5],t*.22+i)
  }
  if(rank>=3){
    for(const side of [-1,1]){
      const x=side*15,y=(dock*2+47)/k+side*5
      const c=side===1?rose:jade
      g.save()
      g.translate(x,y+sin(t*.05+side))
      for(let i=0;i<7;i++){
        rect(g,ink,-15+i,i,31-2*i,2)
        rect(g,i%4?wood:gold,-14+i,i,29-2*i,1)
      }
      rect(g,ink,-2,-21,3,23)
      for(let i=0;i<15;i++){
        rect(g,c,1,-21+i,2+i*.64,1)
        if(i%4===2)rect(g,light,1,-21+i,2+i*.64,1)
      }
      citizen(g,-7,1,c,t*.25)
      g.restore()
    }
  }
  if(!quiet&&age<210&&rank>1){
    for(let i=0;i<rank*18;i++){
      const a=(age+i*13)%108/108,x=sin(i*5.21)*(wide+7),y=-12-(32+i%74)*a-24*sin(a*PI)
      if(i%3===0)spark(g,x,y,light)
      else rect(g,palette[i%5],x,y,2,3)
    }
  }
  if(rank===4){
    // The lantern fair is visible from both banks.
    for(let i=0;i<17;i++){
      const u=(t*.0026+i*.145)%1,x=sin(i*2.72)*(wide+23)+12*sin(i+u*3),y=-19-u*107
      rect(g,'#ffc24049',x-3,y-4,9,8)
      plate(g,x-1,y-3,5,5,i%2?ruby:gold)
      rect(g,light,x,y-2,3,3)
      rect(g,'#ff783f',x+1,y+3,1,2)
    }
  }
  g.restore()
  if(p.shot)shot(g,p,p.shot,f)
  const toll=p.toll!==undefined&&f.tick-p.toll<128
  if(rank>1)label(g,px,py-(rank>2?215:145),cityTitle(p)+(toll?say(' · +1 coin',' · +1 金币'):''),toll?gold:p.owner===0?ice:p.owner===1?rose:light)
}

// The richest guilds travel under howdahs with a watchman at every corner.
function elephant(g:Brush,frame:number,c:string){
  oval(g,'#1e113c56',-2,0,20,4)
  for(let i=0;i<4;i++){
    const k=(i<2?-1:1)*10+(i%2?2:-2),lift=(i+frame)%4<2?1:0
    plate(g,k-2,-10,5,10-lift,'#625273')
    rect(g,ivory,k-2,-2-lift,4,2)
  }
  oval(g,ink,-2,-15,19,13)
  oval(g,'#846d91',-2,-15,18,12)
  plate(g,-14,-23,21,14,c)
  rect(g,gold,-14,-11,21,2)
  for(let i=-12;i<8;i+=3)rect(g,light,i,-9,1,3)
  oval(g,ink,14,-18,10,11)
  oval(g,'#987b95',14,-18,9,10)
  oval(g,ink,9,-17,7,9)
  oval(g,'#625374',9,-17,6,8)
  rect(g,ink,16,-19,3,3)
  rect(g,ivory,18,-19,1,1)
  for(let i=0;i<15;i++){
    const x=19+i*.27,y=-16+i*.95
    rect(g,ink,x,y,6,2)
    rect(g,'#927392',x+1,y,4,1)
  }
  for(let i=0;i<10;i++)rect(g,ivory,15+i,-11+sin(i*.4)*2,2,2)
  spire(g,-5,-24,9,c)
  rect(g,ink,-9,-32,10,8)
  citizen(g,-4,-22,c,frame)
}
function caravan(g:Brush,w:Merchant,t:number,f:Frame){
  const dx=cos(w.dir),dy=sin(w.dir)
  const blink=!!w.shot&&f.tick-w.shot.at<12
  const frame=w.wait||w.stopped?0:Math.floor(t/6)%4
  const c=palette[w.id],cargo=w.good?goodColor(w.good):wood
  g.save()
  g.translate(w.x,w.y*TILT)
  g.scale(1.54,1.54)
  for(let i=0;i<w.guards.length;i++)if(w.guards[i]){
    const a=i===2?Math.PI:1.4*(i?1:-1),x=cos(w.dir+a)*27,y=sin(w.dir+a)*24*TILT
    g.save()
    g.translate(x,y)
    citizen(g,0,0,c,t*.29)
    plate(g,-4,-17,8,8,night)
    rect(g,blink?light:c,-4,-16,8,3)
    rect(g,ivory,-1,-11,4,1)
    rect(g,gold,-6,-20,1,21)
    rect(g,ivory,-7,-21,3,5)
    plate(g,1,-9,5,6,c)
    g.restore()
  }
  const d=w.tier<3?35:42
  for(let i=0;i<14;i++)rect(g,ink,i*d*dx/14-1,i*d*dy*TILT/14-7,4,3)
  g.save()
  g.translate(d*dx,d*dy*TILT)
  if(dx<0)g.scale(-1,1)
  if(w.tier>=3)elephant(g,frame,c)
  else horse(g,frame,Math.abs(dx)<.5?Math.sign(dy):0)
  g.restore()
  if(dx<0)g.scale(-1,1)
  wagon(g,'trade',frame,0,false)
  if(w.good){
    plate(g,-14,-23,16,9,wood)
    rect(g,cargo,-14,-22,16,3)
    rect(g,light,-11,-23,1,9)
    rect(g,light,-1,-23,1,9)
    for(let i=0;i<6;i++){
      const x=-12+i*2,y=-24-i%2*3
      rect(g,cargo,x,y,3,4)
      rect(g,ivory,x,y,2,1)
    }
  }
  if(w.tier>=2){
    for(let i=0;i<8;i++){
      rect(g,i%2?ivory:c,-16+i*4,-32,4,6)
      rect(g,i%2?gold:wood,-15+i*4,-27,3,2)
    }
    rect(g,gold,-16,-33,32,2)
  }
  banner(g,-14,w.tier<2?-42:-49,c,t,16)
  if(w.contract!==undefined){
    spark(g,-10,-39,light)
    spark(g,0,-37,light)
  }
  if(w.grab&&w.good&&!w.guards.some(hp=>hp>0)){
    // The knot visibly unwinds while the raider cuts the harness.
    const loose=Math.max(0,Math.ceil(12*(1-(f.tick-w.grab.at)/164)))
    for(let i=0;i<loose;i++){
      rect(g,ink,12+i*2,-10+i%2,3,4)
      rect(g,i<5?rose:gold,12+i*2,-9+i%2,2,2)
    }
    spark(g,12+loose*2,-10,t%8<4?rose:light)
  }
  g.restore()
  if(w.shot)shot(g,w,w.shot,f)
  if(w.thief!==undefined&&w.robbed!==undefined&&f.tick-w.robbed<800){
    const m=f.basin?.creatures.find(m=>m.id===w.thief)
    if(m?.hp&&visibility(f,0,m)===2)label(g,m.x,m.y*TILT-82,say('Cargo thief','劫匪 · 赃物'),rose)
  }
  if(!w.wait||w.contract!==undefined){
    const title=w.grab&&w.good?say('Under attack!','商车遇袭！'):!w.good&&w.robbed&&f.tick-w.robbed<700?
      say('Stolen cargo!','货物被劫！'):w.name+(w.contract!==undefined?say(' · Escort',' · 护送'):w.good?' · '+goodName(w.good):'')
    label(g,w.x,w.y*TILT-(w.tier>=2?99:85),title,w.grab?rose:w.contract!==undefined?light:w.good?cargo:ivory)
  }
}

export function princesPaint(g:Brush,f:Frame,time:number,quiet:boolean){
  const v=f.basin?.journey?.wealth?.princes
  if(!v)return
  const t=quiet?0:time
  g.save()
  g.imageSmoothingEnabled=false
  for(const p of v.markets)if(visibility(f,0,p)===2)portPaint(g,p,t,f,quiet)
  for(const w of v.merchants)if(visibility(f,0,w)===2)caravan(g,w,t,f)
  const event=v.news
  if(event&&visibility(f,0,event)===2){
    const age=f.tick-event.at
    if(!quiet&&age<90&&(event.kind==='paid'||event.kind==='gift'||event.kind==='charter')){
      for(let i=0;i<30;i++){
        const q=(age-i*.9)/62
        if(q<0||q>1)continue
        const x=event.x+sin(i*2.84)*100*q,y=event.y*TILT-57-91*sin(q*PI)+q*34*cos(i*1.7)
        oval(g,bronze,x,y,4,6)
        oval(g,gold,x,y-1,3,5)
        rect(g,light,x,y-4,2,6)
      }
    }
  }
  g.restore()
}
