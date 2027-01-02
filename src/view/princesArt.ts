import {wheelTravel} from './frontierMotion'
import {propSheets} from './starDistrict'
import {crossingWidth} from '../game/atlas'
import {dist2,TILT,type Frame,type Side,type Vec} from '../game/model'
import type { Culture } from '../game/frontier'
import type { FlagDesign } from '../game/flagDesign'
import type {RaidView} from '../game/highwayRules'
import {harborName,patron,port,type Harbor,type Merchant} from '../game/princes'
import {visibility} from '../game/vision'
import {say} from '../i18n'
import {canvas,oval,rect,type Brush} from './art'
import {gait} from './fieldPose'
import {draftHorse,person,seated,shaft,teamPose,wagon,type Job} from './frontierPeople'
import {npc} from './npcArt'
import {townName} from './frontierText'
import {itemName} from './treasureText'
import {goodName,goodColor} from './wealthNames'
import {offerFlag} from './cargoArt'
import {guildCanopy,guildFlag,strongbox} from './caravanArt'
import {foreignCaravan,raidTarget} from './caravanStatus'
import {playerColor,wagonBanner,wagonFlag} from './playerColors'
import {wagonCloth} from './playerWagon'
import {companyPaint} from './companyArt'
import {escortCue} from './escort'
import {embargoAdvice} from './highwayStatus'
import {messengerBadge,raidPennant} from './raidArt'
import {buildingTrim} from './townFlags'

const ink='#231836',gold='#ffba39',light='#fff498',bronze='#b2522d',ivory='#fff6dc',ruby='#c92548'
const jade='#039480',night='#253255',wood='#713645',rose='#f87586'
const palette=[jade,rose,'#ad5894',ivory,'#e77420']
const traders:Job[]=['grocer','farmer','baker','porter','smith','grocer','smith']
const colors:Record<Culture,string>={orchard:'#ec6073',forge:'#787179',raider:'#bd214b',orc:'#699521'}
const {sin,cos,PI}=Math
const cityTitle=(p:Harbor)=>say(harborName[p.rank],['','浮码头','花灯埠','金穹商都','万旗之城'][p.rank])
const rankName=(w:Merchant)=>[say('Peddler','行商'),say('Trader','商人'),say('Magnate','巨商'),say('Prince','商王')][w.tier]

function messenger(f:Frame,r:RaidView){
  if(r.witness===undefined||r.spotted)return
  return f.basin!.creatures.find(m=>m.id===r.witness&&m.hp>0&&visibility(f,0,m)===2)
}

function guardCount(f:Frame,r:RaidView){
  if(!r.guards.length)return 0
  let count=0
  for(const m of f.basin!.creatures)
    if(m.hp>0&&r.guards.includes(m.id)&&visibility(f,0,m)===2)count++
  return count
}

export function princesHint(f:Frame){
  const j=f.basin?.journey,v=j?.wealth?.princes,h=f.heroes[0]
  if(!j||!v||!h.hp||h.back||h.slot!==-1||j.walking?.aboard||j.dragon.mounted||j.harvest?.flight!==undefined)return
  if(v.raids)for(const raid of v.raids){
    if(j.realms&&raid.captain!==j.realms.captain)continue
    const w=!raid.looted&&v.merchants.find(w=>w.id===raid.merchant&&dist2(w,h)<482**2&&visibility(f,0,w)===2)
    const runner=messenger(f,raid),pursuit=runner&&dist2(runner,h)<482**2
    if(!w&&!pursuit)continue
    const count=w?guardCount(f,raid):0
    const title=w?w.name:say('Caravan raid','劫掠商车')
    const guards=count?' · '+count+say(count===1?' guard':' guards',' 名护卫'):''
    const action=pursuit?say('Stop the messenger!','拦住报信者！'):
      count?say('Fight off the guards','击退护卫'):say('Approach the wagon for the cargo','靠近商车拿走货物')
    return [title+guards,action]
  }
  const p=port(v,h),q=v.news
  const key=j.opening?'F':say('Enter','回车')
  if(q&&f.tick-q.at<155&&dist2(q,h)<445**2){
    const who=q.name??(p?cityTitle(p):say('Merchant guild','商会'))
    switch(q.kind){
      case 'gift':return [who,q.find?itemName(q.find):say('The guild fills your horn','商会补充了你的号角')]
      case 'charter':return [who,say('Your banner · +1 coin per caravan','升起王旗 · 每辆商车缴纳 1 金币')]
      case 'loss':return [who,say('Stop the fleeing thief!','追上逃跑的劫匪！')]
      case 'rescued':return [who,say('Cargo recovered · Ride on!','夺回货物 · 继续前进！')]
      case 'pledge':return [who,say('Guard the caravan to the gate','护送商车进城')]
      case 'paid':return [who,q.find?say('Escort paid · ','护送报酬 · ')+itemName(q.find):say('Escort complete · Civilization earned','护送完成 · 获得文明点')]
      case 'turned':return [who,say('Gates closed · Escort paid','城门紧闭 · 护送报酬已付')+(q.find?' · '+itemName(q.find):'')]
      case 'fled':return [who,say('Contract lost · Stay near the cart','护送失约 · 请跟紧商车')]
      case 'blocked':return [who,say('All gates shut · Contract cancelled','商路封锁 · 护送中止')]
    }
  }
  if(p&&p.rank>=3&&!p.gift&&p.owner!==1&&(f.basin!.teams[0].horn<100||!j.hoard.found.includes('tide')))return [cityTitle(p),key+say('   Receive the guild’s gift','   领取商会礼物')]
  if(p&&p.rank>=2&&p.owner!==0&&j.founded){
    const occupied=f.armies[1].some(u=>u.hp>0&&dist2(u,p)<190**2)
    return [cityTitle(p),occupied?say('Drive enemies off the quay','击退码头上的敌人'):key+say('   Raise your banner','   升起王旗')]
  }
  const signed=v.merchants.find(w=>w.contract!==undefined)
  if(signed&&dist2(signed,h)<482**2){
    const cue=escortCue(signed,f.basin!.creatures)
    if(cue.state!=='guarded')return [signed.name,cue.action]
    return [signed.name,say('Escort to ','护送至')+townName(f.basin!.frontier!.towns[signed.to])]
  }
  const w=patron(v,h)
  const blocked=w&&!signed&&embargoAdvice(f,w)
  if(w&&blocked)return [w.name+say(' · Trade suspended',' · 禁商中'),blocked]
  if(w&&!signed)return [rankName(w)+' '+w.name+' · '+goodName(w.good!),key+say('   Take escort contract','   接受护送委托')]
  if(p&&p.rank>=2&&f.tick-p.built<350)
    return [cityTitle(p),p.owner===0?say('Passage pays tribute','商旅纳贡'):say('The trading port grows','贸易港正在扩建')]
}
function banner(g:Brush,x:number,y:number,c:string,t:number,size=13,tail=c){
  rect(g,ink,x-1,y,3,19)
  rect(g,gold,x,y,1,18)
  rect(g,light,x-1,y-2,3,3)
  for(let i=1;i<=size;i++){
    const h=8-(i>size-4?size-i+1:0),dy=sin(t*.1+x+i*.38)*i/8
    rect(g,ink,x+i,y+2+dy,1,h+2)
    rect(g,i>size/2?tail:c,x+i,y+3+dy,1,h)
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
function palace(p:Harbor,crest:string){
  const key=p.rank+'-'+p.quarters.join(',')+crest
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
        spire(g,s*51,-34,46,crest)
        quarter(g,s*74,-12,p.quarters[(s<0?2:3)%p.quarters.length])
      }
      spire(g,s*(rank===2?24:34),-14,rank===2?21:37,rank===2?crest:gold)
    }
    plate(g,-23,-34,46,21,bronze)
    rect(g,ivory,-15,-33,38,17)
    for(const s of [-1,1])arch(g,s*15,-15,4,9)
    if(rank>=3){
      plate(g,-18,-52,36,19,ivory)
      for(const x of [-12,-4,4,12])arch(g,x,-34,3,11)
      dome(g,0,-53,21,rank===3?crest:gold)
      plate(g,-24,-35,48,4,crest)
      rect(g,light,-22,-35,44,1)
      for(const s of [-1,1])quarter(g,s*(rank===3?48:42),-7,p.quarters[(s<0?0:1)%p.quarters.length])
    }else dome(g,0,-35,15,crest)
    arch(g,0,-13,8,13)
    rect(g,gold,-11,-14,22,2)
    rect(g,'#ef7959',-12,-11,24,2)
    rect(g,'#ffdf81',-14,-8,28,2)
  }else quarter(g,0,-9,p.quarters[0]??'orchard')
  halls.set(key,g.canvas)
  return g.canvas
}
function citizen(g:Brush,x:number,y:number,i:number,t:number,k:number){
  const dx=cos(t*.017+i*2.7),walking=t!==0&&Math.abs(dx)>.15
  g.save()
  g.translate(x,y)
  // Extra stories enlarge the harbor. Residents stay at street scale.
  g.scale((dx<0?-1:1)/k,1/k)
  person(g,traders[i%5],walking?'walk':'idle',gait('builder',i,t*1000/60,walking,t===0))
  g.restore()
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
  const j=f.basin?.journey,shared=p.owner===0&&!!j?.company&&!j.realms
  const trim=buildingTrim(p.owner,p.captain,shared)
  const crest=p.owner===0?playerColor(p.captain??0).base:trim.base
  const tail=shared?trim.light:crest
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
  g.drawImage(palace(p,trim.base),-114,-121+bob)
  if(rank>=2){
    const h=rank<3?-62:-92
    banner(g,1,h+bob,crest,t,20,tail)
    for(const s of [-1,1]){
      if(rank>2)banner(g,34*s,-78+bob,s<0?crest:tail,t,13)
      if(rank===4){
        banner(g,51*s,-105+bob,s<0?crest:tail,t,13)
        banner(g,80*s,-59+bob,s<0?crest:tail,t,18)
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
    citizen(g,x,y,i,t,k)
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
      seated(g,side>0?'farmer':'grocer',-7,0,Math.floor(t/10),1/k)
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
  if(rank>1)label(g,px,py-(rank>2?215:145),cityTitle(p)+(toll?say(' · +1 coin',' · +1 金币'):''),toll?gold:p.owner===0?trim.light:p.owner===1?rose:light)
}

// The richest guilds travel under howdahs with a watchman at every corner.
function elephant(g:Brush,frame:number,c:string,view:number,canopy=c){
  const stride=frame===8?0:1, sway=Math.round(sin(frame*PI/4)*2)*stride
  oval(g,'#1e113c56',-2,0,20,4)
  for(let i=0;i<4;i++){
    const beat=(frame+i*2)&7
    const k=(i<2?-1:1)*(view?7:10)+(i%2?2:-2)
    const lift=[0,0,0,0,1,3,4,1][beat]*stride
    const x=k+(view?0:Math.round(cos(beat*PI/4)*4)*stride)
    plate(g,x-2,-10,5,10-lift,'#625273')
    rect(g,ivory,x-2,-2-lift,4,2)
  }
  g.save()
  g.translate(0,frame%4===2?-1:0)
  const width=view?14:19
  oval(g,ink,0,-15,width,13)
  oval(g,'#846d91',0,-15,width-1,12)
  plate(g,-12,-23,21,14,c)
  rect(g,gold,-12,-11,21,2)
  for(let i=-10;i<8;i+=3)rect(g,light,i,-9,1,3)
  if(view){
    for(const s of [-1,1]){
      oval(g,ink,s*12,-20,7,9)
      oval(g,'#625374',s*12,-20,6,8)
    }
    if(view>0){
      oval(g,ink,0,-17,11,10)
      oval(g,'#987b95',0,-17,10,9)
      for(const s of [-1,1]){
        rect(g,ink,s*6-1,-19,3,3)
        rect(g,ivory,s*6,-19,1,1)
        shaft(g,s*5,-12,s*2,7,ivory)
      }
      for(let i=0;i<12;i++){
        const x=sway*i/12
        rect(g,ink,x-3,-15+i,7,2)
        rect(g,'#987b95',x-2,-15+i,5,1)
      }
    }else shaft(g,0,-15,sway,11,'#625374')
  }else{
    oval(g,ink,14,-18,10,11)
    oval(g,'#987b95',14,-18,9,10)
    oval(g,ink,9,-17,7,9)
    oval(g,'#625374',9,-17,6,8)
    rect(g,ink,16,-19,3,3)
    rect(g,ivory,18,-19,1,1)
    for(let i=0;i<15;i++){
      const x=19+i*(.27+sway*.1),y=-16+i*.95
      rect(g,ink,x,y,6,2)
      rect(g,'#927392',x+1,y,4,1)
    }
    for(let i=0;i<10;i++)rect(g,ivory,15+i,-11+sin(i*.4)*2,2,2)
  }
  spire(g,-3,-24,9,canopy)
  seated(g,'porter',-3,-23,frame,1/coachScale)
  g.restore()
}

const coachScale=1.34
const guildDyes=['#887861','#864c39','#71565d','#786f66','#ae7542','#187d8c','#aa4934']
type Livery='local'|'foreign'|'target'|'shared'|Side
function coach(g:Brush,w:Merchant,t:number,frame:number,view:number,livery:Livery,c:string,defenders?:number,design?:FlagDesign,flip=false){
  const cargo=w.good?goodColor(w.good):wood
  wagon(g,'trade',frame,view,false,false)
  g.save()
  g.translate(0,frame%4===2?-1:0)
  const back=view?-10:-15, span=view?21:31
  // The house color stays on the rail when a thief takes the load.
  rect(g,c,back,-12,span,3)
  for(let x=back+1;x<back+span;x+=5)rect(g,gold,x,-12,1,2)
  if(w.good){
    const width=view?11:15
    plate(g,back,-23,width,9,wood)
    rect(g,cargo,back,-22,width,3)
    for(let x=back+1;x<back+width-1;x+=3){
      const y=-25-(x&1)
      rect(g,cargo,x,y,3,4)
      rect(g,ivory,x,y,2,1)
    }
    if(livery!=='target')for(const x of [back+1,back+width-3]){
      rect(g,gold,x,-23,2,9)
      rect(g,light,x,-23,1,7)
    }
  }
  const canopy=w.tier>=2
  const flag=canopy?-50:-42
  const hiring=w.hiring&&!w.wait&&w.good
  if(typeof livery==='number'||livery==='shared')wagonCloth(g,livery,view,defenders!==undefined||hiring?'signal':'ordinary',design,flip)
  g.save()
  g.translate(back,0)
  // Fly the alarm outwards, clear of the guards beside the hitch.
  if(defenders!==undefined||(view<0||livery!=='local')&&w.contract===undefined)g.scale(-1,1)
  if(defenders!==undefined){
    raidPennant(g,flag,t,defenders)
  }else if(w.contract!==undefined){
    // Tie the contract colours to the rail. The order above it stays
    // upright, regardless of the carriage's heading or camera zoom.
    plate(g,0,-14,span,4,c)
    rect(g,gold,0,-14,span,1)
    for(const x of [1,span-4])rect(g,light,x,-13,3,3)
  }else if(hiring){
    g.translate(0,flag-11)
    offerFlag(g,t)
  }else if(livery==='foreign'||livery==='target'){
    guildFlag(g,flag,t,w.id,c)
  }else if(livery==='local'){
    banner(g,0,flag,c,t,14)
    rect(g,wood,-1,flag+17,2,-flag-29)
  }
  g.restore()
  if(livery==='foreign'||livery==='target'){
    guildCanopy(g,w.id,c,!!view,canopy)
  }else if(livery==='local'&&canopy){
    // Ribs, scalloped eaves and a shadow under the supplier's striped silk.
    const ribs=view?6:8, edge=back-1
    rect(g,ink,edge-1,-36,4*ribs+2,9)
    for(let i=0;i<ribs;i++){
      const x=edge+i*4
      rect(g,i%2?ivory:c,x,-35,4,6)
      rect(g,i%2?gold:bronze,x,-29,4,2)
      rect(g,i%2?light:c,x+1,-27,2,2)
    }
    rect(g,gold,edge,-36,4*ribs,2)
    rect(g,light,edge+1,-36,4*ribs-2,1)
  }
  seated(g,traders[w.id],view?5:9,-13,Math.floor(t/9)+w.id,1/coachScale)
  if(livery==='target')strongbox(g,!!view)
  g.restore()
}

function caravan(g:Brush,w:Merchant,t:number,f:Frame,quiet:boolean,defenders?:number){
  const moving=!w.wait&&!w.stopped&&!w.storm
  const towns=f.basin!.frontier!.towns
  const travel=(wheelTravel(w)??Math.sqrt(dist2(w,towns[w.from])))/coachScale
  const {view,flip,stride,hx,hy}=teamPose(w.dir,travel,moving&&!quiet,w.tier===3)
  // During a raid the field already renders the individual combatants.
  const raided=defenders!==undefined
  const owner=wagonBanner(f,w)
  const dye=owner===undefined?guildDyes[w.id]:companyPaint(owner).base
  const livery:Livery=raidTarget(f,w)?'target':foreignCaravan(f,w)?'foreign':owner==='enemy'?'local':owner??'local'
  if(f.basin?.starAge&&propSheets[1]&&w.tier!==3&&!raided&&!w.grab&&!w.shot&&livery!=='target'&&dist2(f.basin.starAge,w)<670**2){
    g.save()
    g.translate(w.x,w.y*TILT)
    if(flip)g.scale(-1,1)
    g.imageSmoothingEnabled=true
    g.drawImage(propSheets[1],-55,-83,110,110)
    g.restore()
    return
  }
  const guard=owner==='enemy'?'red':owner===0?'host':owner===1?'guest':owner??'neutral'
  const shooter=raided?-1:w.guards.findIndex(hp=>hp>0)
  const age=w.shot?f.tick-w.shot.at:Infinity
  const dx=cos(w.dir),dy=sin(w.dir)
  let source:Vec=w
  const guards=(inFront:boolean)=>{
    for(let i=0;i<w.guards.length;i++){
      if(!w.guards[i])continue
      // Keep the archer clear of the canopy, and leave the middle of
      // the road open for the harness. The formation turns with the team.
      const along=i===1?36:-34, across=i===2?-42:38
      const side=dx*along-dy*across,offset=dy*along+dx*across
      // Give the rear guard room to pass behind the forked pennant.
      const spread=livery!=='local'&&(typeof livery==='number'||livery==='shared'||w.contract===undefined)&&along<0&&offset<0?
        Math.min(1,-offset/30,Math.abs(side)/20):0
      const x=side*(1+spread)
      const y=offset<0?offset*(1+.65*spread)-Math.max(0,31-Math.abs(x))*.84:offset
      if((y>0)!==inFront)continue
      const aim=shooter===i&&age<20?w.shot:undefined
      if(aim)source={x:w.x+x,y:w.y+y}
      const dir=aim?Math.atan2(aim.y-source.y,aim.x-source.x):w.dir
      npc(g,i===0?'archer':'pike',{x,y:y*TILT,dir,moving:moving&&!aim,time:t,seed:13*w.id+i,
        palette:guard,quiet,pose:!quiet&&aim?(age<8?'cut':'follow'):undefined})
    }
  }
  g.save()
  g.translate(Math.round(w.x),Math.round(w.y*TILT))
  if(!raided)guards(false)
  g.save()
  g.scale(coachScale,coachScale)
  // Draw the hitch behind both bodies. When headed south the horse
  // passes in front of the coach, when headed north the coach hides it.
  shaft(g,0,-10,hx,hy,bronze)
  const cart=()=>{
    g.save()
    if(flip)g.scale(-1,1)
    coach(g,w,t,stride,view,livery,dye,defenders,wagonFlag(f,owner),flip)
    g.restore()
  }
  if(hy>=0)cart()
  g.save()
  g.translate(Math.round(hx),Math.round(hy))
  if(flip)g.scale(-1,1)
  if(w.tier===3)elephant(g,stride,dye,view,owner==='shared'?playerColor(1).base:dye)
  else draftHorse(g,stride,view)
  g.restore()
  if(hy<0)cart()
  if(!raided&&w.grab&&w.good&&shooter<0){
    // The knot visibly unwinds while the raider cuts the harness.
    const loose=Math.max(0,Math.ceil(12*(1-(f.tick-w.grab.at)/164)))
    for(let i=0;i<loose;i++){
      const x=hx*(i+6)/18,y=hy*(i+6)/18-10+i%2
      rect(g,ink,x-1,y-1,4,4)
      rect(g,i<5?rose:gold,x,y,2,2)
    }
    spark(g,hx*(loose+6)/18,hy*(loose+6)/18-10,t%8<4?rose:light)
  }
  g.restore()
  if(!raided)guards(true)
  g.restore()
  if(raided)return
  if(w.shot)shot(g,source,w.shot,f)
  if(w.contract===undefined&&w.thief!==undefined&&w.robbed!==undefined&&f.tick-w.robbed<800){
    const m=f.basin?.creatures.find(m=>m.id===w.thief)
    if(m?.hp&&visibility(f,0,m)===2)label(g,m.x,m.y*TILT-82,say('Cargo thief','劫匪 · 赃物'),rose)
  }
}

export function princesPaint(g:Brush,f:Frame,time:number,quiet:boolean,onScreen:(p:Vec)=>boolean){
  const v=f.basin?.journey?.wealth?.princes
  if(!v)return
  const t=quiet?0:time
  g.save()
  g.imageSmoothingEnabled=false
  for(const p of v.markets)
    if((onScreen(p)||(p.shot && f.tick-p.shot.at<=15))&&visibility(f,0,p)===2)portPaint(g,p,t,f,quiet)
  for(const w of v.merchants){
    // Include arrows and their destination even while the cart is offscreen.
    if((!onScreen(w)&&!(w.shot&&f.tick-w.shot.at<=15))||visibility(f,0,w)!==2)continue
    const raid=v.raids?.find(r=>r.merchant===w.id&&!r.looted)
    caravan(g,w,t,f,quiet,raid?guardCount(f,raid):undefined)
  }
  // The cart may already be gone. Only a live sighting of the messenger
  // can put a marker on the road, even if the wagon is still in view.
  if(v.raids)for(const raid of v.raids){
    const runner=messenger(f,raid)
    if(!runner||!onScreen(runner))continue
    const wagon=v.merchants.find(w=>w.id===raid.merchant&&onScreen(w)&&visibility(f,0,w)===2)
    messengerBadge(g,runner,t,wagon)
  }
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
