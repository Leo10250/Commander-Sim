import {dist2,MID,TILT,type Frame,type Vec} from '../game/model'
import {schoolScale} from './starNetworkCamera'
import {BANK} from '../game/atlas'
import type {Garden,Medic} from '../game/orchardCrown'
import {wagonPosition,type Culture} from '../game/frontier'
import {npc} from './npcArt'
import {person,seated} from './frontierPeople'
import {gait} from './fieldPose'
import {medicName} from '../game/mira'
import {visibility} from '../game/vision'
import {say} from '../i18n'
import {canvas,oval,rect,stamp,type Brush} from './art'

const {cos,sin,PI}=Math
const p={k:'#292139',b:'#693844',o:'#bb6242',y:'#ffb343',g:'#ffef88',w:'#fffdec',
  h:'#b2ffbc',l:'#97de4b',m:'#40996a',j:'#1b6966',d:'#204154',a:'#3addb0',
  e:'#ffd5c5',s:'#ec6493',r:'#af3766',f:'#f79864',i:'#b1d2eb',v:'#5d718c'}
const shade='#3f163f57'
const sign=['...hhh...','...hwh...','...hwh...','hhhhwhhhh','hwwwwwwwh','hhhhwhhhh','...hwh...','...hwh...','...hhh...']
const fruitTree=['.......kkkkk.....','....kkklllllkk...','...klllllglllmkk.','..kllwelmlkskllk.','.kglmsrmmlyrmlllk',
  '.klmmmlglllmmlmmk','klmlkskllwlmlkskk','kmllyrmmmsrllyrmk','kjmmljmmmlmmmmmjk','.kkkmmjkkmjjjjkk.',
  '...kjjbkojkbkk...','...kkkbbkkbk.....','......kbobk......','......kbobk......','.....kkbbokk.....','....kbobbbobk....']
const palette:Record<Culture,string>={orc:'#be453e',orchard:p.a,raider:'#7a5399',forge:'#426dc3'}
const cache=new Map<string,HTMLCanvasElement>()
function tree(g:Brush,x:number,y:number){
  let old=cache.get('tree')
  if(!old){
    const b=canvas(20,20)
    oval(b,shade,10,16,9,3)
    stamp(b,fruitTree,1,1,p)
    cache.set('tree',old=b.canvas)
  }
  g.drawImage(old,Math.round(x-10),Math.round(y-16))
}
function awning(g:Brush,x:number,y:number,c?:Culture){
  oval(g,shade,x,y,15,4)
  const veil=c?palette[c]:p.j
  stamp(g,[
    '.........kkkkk........','........kywwwyk.......','.......kwwiiwwwk......',
    '......kwwccciwwwk.....','.....kwiwcccwwwiwk....','....kwwwcccccwwwiwk...',
    '...kwwwwccccciwwwwwk..','..kiwwwwwwiwwwwwiiwwk.','.kyyyyyyyyyyyyyyyyyyyk',
    '.kbwccwiikkkiiwccwcbk.','.kbccwiiikkkiiwwcccbk.','.kbcwwiiikkkkiwwwwwbk.',
    '.kbwwiiikbbbkkiwwwibk.','.kkkyyykkkkkkkkyyykkk.'
  ],x-11,y-14,{...p,c:veil})
  if(c==='orc')stamp(g,['w..........w','ww........ww','.ww......ww.','..www..www..'] ,x-6,y-13,p)
  else if(!c)stamp(g,['..w..','wwwww','..w..'],x-2,y-10,p)
}
function tower(g:Brush,x:number,y:number,height:number){
  rect(g,p.k,x-6,y-height,13,height)
  rect(g,p.e,x-5,y-height,11,height-1)
  for(const d of [-5,-3,3,5])rect(g,p.b,x+d,y-height,1,height-1)
  for(let i=0;i<height-4;i+=7){
    rect(g,p.o,x-5,y-7-i,11,2)
    rect(g,p.k,x-2,y-6-i,5,5)
    rect(g,p.y,x-1,y-5-i,3,4)
    rect(g,p.g,x-1,y-5-i,1,3)
  }
  stamp(g,['.......g.......','......kyk......','......kyk......','.....kaajk.....',
    '....kaahmjk....','...klmmajmdk...','...kajajjjdk...','..kmjajaajmdk..',
    '.kajaajajmjddk.','kyyyyyyyyyyyyyk','.kbbkkkkkkkbbk.'],x-7,y-height-9,p)
}
function hospital(g:Brush,level:number){
  const key='ward'+level
  let old=cache.get(key)
  if(!old){
    const b=canvas(122,106)
    b.translate(61,83)
    oval(b,'#274a3754',0,-3,54,17)
    oval(b,shade,0,-4,45,13)
    for(const side of [-1,1]){
      if(level===3)tower(b,side*29,-10,41)
      tree(b,side*38,-4)
      if(level>=2)awning(b,side*26,3)
      else tree(b,side*22,-7)
    }
    if(level===3){
      tree(b,-41,-15)
      tree(b,43,-16)
      tower(b,0,-16,47)
    }
    // A white masonry hall with a jade tiled roof, stepped eaves and an
    // open doorway. Extra wings are earned by treating people.
    rect(b,p.k,-18,-22,37,23)
    rect(b,p.e,-17,-21,35,20)
    rect(b,p.o,-17,-4,35,3)
    for(const x of [-16,-7,6,15]){
      rect(b,p.b,x,-22,2,21)
      rect(b,p.y,x,-7,2,2)
    }
    for(const x of [-14,9])stamp(b,['.kkk.','kyyyk','kygyk','kbbbk','kygyk','kggyk','kkakk'],x,-14,p)
    stamp(b,['...kkkkk...','..kbbobbk..','.kbkyyykbk.','kbkkbbbkkbk','kobbkkkbbyk',
      'kobbkkkbbyk','kbbkkkkkbbk','kybkkkkkbyk','kobkkkkkbok','kybkkkkkbyk','kobkkkkkbok',
      'kbbkkkkkbbk','keeeeeeeeek','kyyyyyyyyyk','kkkkkkkkkkk'], -5,-13,p)
    for(let i=0;i<15;i++){
      const r=10+Math.floor(i*.8)
      rect(b,p.k,-r-2,i-34,2*r+5,3)
      rect(b,i%4===0?p.j:p.m,-r,i-34,2*r+1,1)
      for(let col=-r;col<r-2;col+=4)rect(b,i%4?p.a:p.d,col,i-34,2,1)
    }
    rect(b,p.y,-22,-18,45,2)
    for(let i=-20;i<=20;i+=4)rect(b,p.g,i,-18,2,1)
    stamp(b,[
      '........k........','.......kyk.......','......kgyyk......','.....kyjjjyk.....',
      '....kyjaaaayk....','...kyjaajaajyk...','..kyjajjjjjajyk..','.kyjajjjjjjjjajyk.',
      'kyjjjjjjjjjjjjjyk','.kkjjjjjjjjjjjkk.','..kyjjjjjjjjjyk..','..kyjjjjjjjjjyk..',
      '..kyjjjjjjjjjyk..','..kyjjjjjjjjjyk..','..kyjjjjjjjjjyk..','..kyyyyyyyyyyyk..',
      '..kkkkkkkkkkkkk..'], -8,-32,p)
    stamp(b,sign,-4,-26,p)
    for(const side of [-1,1]){
      const x=side*31
      for(let r=0;r<2;r++){
        rect(b,p.b,x-10,8+r*5,21,4)
        rect(b,p.o,x-10,8+r*5,20,1)
        for(let i=0;i<5;i++)stamp(b,['.c.','hlm','.j.'],x-9+i*4,7+r*5,{...p,c:(r+i)%2?p.s:p.g})
      }
    }
    cache.set(key,old=b.canvas)
  }
  g.drawImage(old,-61,-83)
}

function worker(g:Brush,x:number,y:number,phase:number,direction:number,orc=false){
  g.save()
  g.translate(x,y)
  // The clinic and the garden are painted at twice the field scale.
  g.scale(direction<0?-.5:.5,.5)
  person(g,orc?'orc':'grocer',phase?'walk':'idle',Math.floor(phase)&7)
  g.restore()
}
function litter(g:Brush,x:number,y:number){
  stamp(g,['...kkkkk............','..kiiiik..kkkkkkkk..','..kfvfvikkwwaaaawwkk',
    '..kffffkiwaawwwwwaak','..kbbbkiiiiibbbaaiik','kyyyyyyyyyyyyyyyyyyk','kkkkkkkkkkkkkkkkkkkk'],x-10,y-6,p)
}
function lantern(g:Brush,x:number,y:number,t:number){
  oval(g,'#ffce4340',x,y,10,10)
  oval(g,'#fff1705a',x,y,7,7)
  stamp(g,['..k..','.kyk.','kkkkk','kygyk','kgwgk','kygyk','kkkkk','..y..'],x-2,y-4,p)
  for(let i=0;i<4;i++)rect(g,p.g,x+sin(i+t*.07)*7,y-3-(t*.18+i*4)%16,1,1)
}
function blossoms(g:Brush,t:number,r:number){
  for(let i=0;i<15;i++){
    const d=(i*7+t*.18)%58
    rect(g,i%2?p.e:p.s,Math.sin(i*41)*r+d*.4,-55+d+sin(.13*t+i),2,1)
  }
}
function clinic(g:Brush,q:Garden,t:number,tick:number){
  const c=q.camp
  if(!c?.opened)return
  const size=Math.min(1,(tick-c.opened+1)/34)
  g.save()
  g.translate(c.x,c.y*TILT)
  g.scale(2.25,2.25)
  oval(g,'#62442f66',0,1,41,12)
  g.scale(1,size)
  awning(g,0,0)
  awning(g,19,-5)
  tree(g,-26,-3)
  if(c.families){
    awning(g,37,3,'orchard')
    tree(g,43,12)
    worker(g,26+Math.round(8*sin(t*.013)),10,t*.18,cos(t*.013))
  }
  rect(g,p.b,-11,-24,2,25)
  rect(g,p.j,-11,-24,12,11)
  stamp(g,sign,-9,-23,p)
  lantern(g,-11,-12,t)
  for(const d of [-1,1])litter(g,19*d,8)
  worker(g,2+Math.round(sin(t*.026)*12),9,t*.21,cos(t*.026))
  g.restore()
}
function staff(g:Brush,q:Garden,t:number,level:number,tick:number){
  hospital(g,level)
  for(let i=0;i<q.doses;i++){
    stamp(g,['.w.','.j.','kjk','kak','kkk'],10+i*3,-4,p)
  }
  if(level>=2){
    lantern(g,19,-13,t)
    lantern(g,-19,-13,t)
    worker(g,Math.round(sin(t*.018)*19),8,t*.16,cos(t*.018))
  }
  if(level===3){
    worker(g,Math.round(cos(t*.014)*31),17,t*.16,-sin(t*.014))
    blossoms(g,t,38)
  }
  for(const [i,c] of q.families.entries()){
    const x=(i%2?1:-1)*(40-12*Math.floor(i/2)),y=18+12*Math.floor(i/2)
    awning(g,x,y,c)
    worker(g,Math.round(x+12*sin(i+t*.02)),y+6,t*.13+i,cos(i+t*.02),c==='orc')
  }
  if(q.beds>tick)litter(g,0,5)
}

export function orchardGround(g:Brush,f:Frame,time:number,quiet:boolean){
  const heart=f.basin!.journey!.heart!
  const t=quiet?0:time
  for(const q of heart.gardens.gardens){
    if(f.basin?.starAge&&q.town===0)continue
    const h=heart.homes.find(k=>k.town===q.town&&k.kind==='healer')
    if(!h)continue
    for(const [i,a] of q.trees.entries())if(visibility(f,0,a)){
      g.save()
      g.translate(a.x,a.y*TILT)
      g.scale(2,2)
      tree(g,0,0)
      if(!quiet&&q.harvest!==undefined&&f.tick-q.harvest<100){
        const u=1-(f.tick-q.harvest)/100
        for(let n=0;n<4;n++){
          const x=4*cos(i+9*n)+12*(1-u)*sin(i+n)
          const y=-u*(14+8*sin(u*PI))
          stamp(g,['..l.','ksyk','krrk','.kk.'],x,y,p)
        }
      }
      g.restore()
    }
    if(q.camp&&visibility(f,0,q.camp))clinic(g,q,t,f.tick)
    if(!visibility(f,0,h))continue
    g.save()
    g.translate(q.x,q.y*TILT)
    const scale=schoolScale(f,q.town)
    g.scale(scale,scale)
    staff(g,q,t,h.level,f.tick)
    g.restore()
  }
}

function freeze(g:Brush,f:Frame,quiet:boolean){
  const ice=f.basin!.journey!.wealth?.frost.ice,a=ice?.mercy
  if(!a||!ice||visibility(f,0,a)!==2)return
  const age=f.tick-ice.at,d=a.x>MID.x?-1:1
  if(age>120)return
  g.save()
  g.globalAlpha=Math.min(1,(120-age)/36)
  g.translate(a.x,a.y*TILT)
  npc(g,'archer',{x:-d*29,y:11,dir:d>0?0:PI,time:f.tick,palette:'trade',
    moving:false,seed:4,quiet,pose:quiet||age>20?'idle':age<9?'cut':'follow'})
  g.restore()
  if(quiet||age>84)return
  g.save()
  for(let i=0;i<5;i++){
    const progress=Math.min(1,Math.max(0,(age-i*2)/31))
    const x0=a.x-d*14,y0=a.y*TILT-4
    const x1=MID.x+d*BANK*(i-2)/2,y1=ice.y*TILT+sin(i*3.8)*16
    if(progress<1){
      for(let k=0;k<10;k++){
        const u=Math.max(0,progress-k*.013)
        const x=x0+(x1-x0)*u,y=y0+(y1-y0)*u-67*sin(u*PI)
        g.globalAlpha=1-k*.08
        rect(g,k<2?p.w:'#68efff',x-2,y-2,5,5)
      }
    }else{
      const life=(age-31-i*2)/45
      g.globalAlpha=Math.max(0,1-life)
      for(let k=0;k<8;k++){
        const x=x1+cos(k*2.4)*32*life,y=y1+sin(k*2.4)*19*life-46*sin(life*PI)
        rect(g,'#75fdff',x-1,y-6,3,13)
        rect(g,p.w,x-4,y-1,9,3)
      }
    }
  }
  g.restore()
}
function team(g:Brush,m:Medic,t:number,quiet:boolean){
  const d=cos(m.dir)<0?-1:1
  const walk={time:t,moving:m.moving,dir:0,quiet}
  const hurt=m.hit!==undefined&&t-m.hit>=0&&t-m.hit<12&&!quiet
  g.save()
  g.translate(m.x,m.y*TILT)
  g.scale(d,1)
  if(m.lantern && !m.pine){
    for(const i of [1,0])npc(g,'wolf',{...walk,x:-32-i*16,y:i?-14:14,seed:m.town+i+1,palette:'jade'})
  }
  if(m.quiver)npc(g,'archer',{...walk,x:-29,y:8,seed:m.town+3,palette:'trade'})
  const {frame}=npc(g,m.lantern?'wolfRider':'healer',{...walk,x:0,y:0,
    seed:m.town,palette:'jade',pose:hurt?'recoil':undefined})
  const pole=m.lantern?-17:12,top=(m.lantern?-40:-30)+(frame===2||frame===6?-1:0)
  rect(g,p.k,pole-1,top,3,21)
  rect(g,p.y,pole,top,1,20)
  lantern(g,pole,top,t)
  if(m.carrying!==undefined){
    const x=m.lantern?-43:-26
    if(!m.lantern)npc(g,'healer',{...walk,x:-51,y:0,seed:m.town+4,palette:'jade'})
    rect(g,p.b,x-15,-7,-x+15,2)
    g.translate(x,-5)
    g.scale(1.55,1.55)
    litter(g,0,0)
  }
  g.restore()
}

function studentAt(f:Frame) {
  const b=f.basin!,m=b.journey!.heart!.mira,road=b.frontier!
  if(visibility(f,0,m)!==2)return
  const memory=b.journey!.memory
  if(memory?.successor===m.name&&m.town===memory.town)
    return memory.reason==='lost'||memory.reason==='danger'?undefined:m
  if(m.stage!=='wagon'&&m.stage!=='apprentice')return
  if(m.stage==='apprentice')return m
  const cart=road.wagons.find(w=>w.flight&&w.from===m.from&&w.to===m.town&&dist2(w,m)<1)
  if(!cart)return
  const at=wagonPosition(cart,road.towns[cart.to],f.tick)
  return {x:at.x+22,y:at.y+13}
}

export function orchardNames(f:Frame,name:(p:Vec,text:string,ink:string,height:number)=>void){
  const heart=f.basin!.journey!.heart!,m=heart.mira
  const at=studentAt(f)
  if(at){
    const memory=f.basin!.journey!.memory
    const role=memory?.successor===m.name?say(' · Physician',' · 医师'):
      memory?.apprentice===m.name?say(' · Apprentice',' · 学徒'):
      m.stage==='wagon'?'':m.trained!==undefined&&m.moving?
      say(' · To the garden',' · 前往医圃'):say(' · Apprentice',' · 学徒')
    const signed=memory?.successor===m.name&&f.basin!.journey!.stewards?.some(h=>
      h.town===memory.town&&h.gift==='oath'&&h.slot===undefined)
    if(!signed || dist2(f.heroes[0],at)<130**2)
      name(at,say('Mira','米拉')+role,p.h,m.stage==='wagon'?37:32)
  }
  for(const team of heart.gardens.teams){
    if(visibility(f,0,team)!==2)continue
    const home=heart.homes.find(k=>k.town===team.town&&k.kind==='healer')
    if(!home)continue
    const who=medicName(home,m)
    if(team.call||team.carrying!==undefined||team.relay||who==='Mira'||dist2(team,f.heroes[0])<260**2)
      name(team,who==='Mira'?say('Mira · Medic','米拉 · 救护员'):who,p.h,team.lantern?52:40)
  }
}

function apprentice(g:Brush,f:Frame,t:number,quiet:boolean){
  const at=studentAt(f)
  if(!at)return
  const b=f.basin!,m=b.journey!.heart!.mira
  const walk=!!m.moving&&!quiet
  const frame=gait('healer',m.town,t*1000/60,walk,quiet)
  g.save()
  g.translate(at.x,at.y*TILT)
  if(m.stage==='wagon')seated(g,'grocer',0,0,frame)
  else {
    const memory=b.journey!.memory
    const lodge=memory?.apprentice===m.name||memory?.successor===m.name?memory.lodge:undefined
    if(walk && (lodge?lodge.x-48:b.frontier!.towns[m.town].x)<m.x)g.scale(-1,1)
    person(g,'grocer',walk?'walk':lodge&&!quiet&&t%210<70?'greet':'idle',frame)
    if(!m.moving) {
      rect(g,p.k,7,-9,18,10)
      rect(g,p.b,8,-7,16,7)
      rect(g,p.y,8,-7,16,1)
      stamp(g,['..l.','ksyk','krrk','.kk.'],10,-12,p)
      if(m.lessons)stamp(g,['.ww.','khhk','khhk','.kk.'],17,-12,p)
    }
  }
  g.restore()
}

function handoff(g:Brush,m:Medic,f:Frame,quiet:boolean){
  const wolf=m.relay
  if(!wolf||visibility(f,0,wolf)!==2)return
  const light=quiet ? .5 : ((f.tick-wolf.at)%30)/30
  g.save()
  for(let i=0;i<=24;i++){
    const u=i/24
    const x=m.x+(wolf.x-m.x)*u,y=(m.y+(wolf.y-m.y)*u)*TILT-17-27*sin(u*PI)
    const hot=Math.abs(light-u)<.11
    rect(g,hot?'#ffffa96b':'#ffcd595c',x-4,y-4,8,8)
    rect(g,hot?p.w:p.g,x-2,y-2,4,4)
    if(i===Math.round(24*light))stamp(g,sign,x-4,y-4,p)
  }
  g.restore()
}

export function orchardPaint(g:Brush,f:Frame,time:number,quiet:boolean){
  const b=f.basin!,heart=b.journey!.heart!,v=heart.gardens,t=quiet?0:time
  freeze(g,f,quiet)
  const deck=v.deck,city=b.journey!.walking
  if(city&&deck&&city.hp&&visibility(f,0,city)===2){
    const x=city.x,y=city.y*TILT
    g.save()
    g.translate(x,y)
    g.scale(2,2)
    for(const side of [-1,1]){
      const dx=side*37
      tree(g,dx,-64)
      awning(g,dx,-50)
      lantern(g,dx,-44,t)
    }
    stamp(g,sign,-4,-73,p)
    for(let i=0;i<deck.doses;i++)stamp(g,['.ww.','khhk','khhk','.kk.'],i*5-7,-61,p)
    g.restore()
    if(deck.patient){
      const a=quiet?1:Math.min(1,(f.tick-deck.patient.at)/57)
      g.save()
      g.translate(x+(deck.patient.x-x)*(1-a),y+(deck.patient.y*TILT-y)*(1-a)-108*a)
      g.scale(2,2)
      litter(g,0,0)
      g.restore()
    }
  }
  apprentice(g,f,t,quiet)
  for(const m of v.teams){
    const h=heart.homes.find(k=>k.town===m.town&&k.kind==='healer')
    if(!h||visibility(f,0,m)!==2)continue
    if(m.call&&visibility(f,0,m.call)===2){
      g.save()
      g.translate(m.call.x,m.call.y*TILT)
      g.scale(2,2)
      litter(g,0,2)
      stamp(g,sign,-4,-17+sin(t*.074)*3,p)
      g.restore()
    }
    team(g,m,t,quiet)
    if(m.relay)handoff(g,m,f,quiet)
  }
  const r=v.report
  if(!r||visibility(f,0,r)!==2||quiet||f.tick-r.at>=76||r.what==='hurt'||r.what==='crossing')return
  const u=(f.tick-r.at)/76
  g.save()
  g.globalAlpha=Math.min(1,(1-u)*4)
  for(let i=0;i<13;i++){
    const a=i*2.4+u
    const x=r.x+cos(a)*u*104,y=r.y*TILT+sin(a)*u*68-56*sin(u*PI)
    const c=i%3?p.h:p.g
    rect(g,c,x-2,y-6,4,12)
    rect(g,c,x-6,y-2,12,4)
    rect(g,p.w,x-1,y-2,3,4)
  }
  g.restore()
}

export function orchardHint(f:Frame):string[]|undefined{
  const heart=f.basin!.journey!.heart!,v=heart.gardens,hero=f.heroes[0]
  const city=f.basin!.journey!.walking
  if(v.deck&&city&&dist2(city,hero)<268**2){
    const d=v.deck
    return [say('Wandering Sanctuary','行走的圣所'),d.patient?say('Treating a fallen soldier','正在救治伤兵'):
      d.saved!==undefined&&f.tick-d.saved<155?say('A veteran rejoins the ranks','老兵重返队伍'):
      d.doses?say('Walk over the wounded · ','走近伤兵 · ')+d.doses+say(' remedies',' 份药剂'):
      say('Return to an infirmary for medicine','回到医馆补充药剂')]
  }
  const h=(town:number)=>heart.homes.find(k=>k.kind==='healer'&&k.town===town)
  for(const m of v.teams){
    if(dist2(m,hero)>540**2||visibility(f,0,m)!==2)continue
    const home=h(m.town)
    if(!home)continue
    const name=medicName(home,heart.mira)
    if(m.quiver)return [name+' · '+say('The last quiver','最后的冰箭'),say('The fletcher is opening an ice road','制箭师正要冻结河道')]
    if(m.call||m.carrying!==undefined)return [
      name+' · '+(m.lantern?say('Lantern Wolves','提灯狼骑'):say('Rescue party','救援队')),
      m.carrying?say('Bringing '+m.carrying+' home','正在护送 '+m.carrying+' 回家'):
        m.carrying!==undefined?say('Bringing the wounded home','护送伤员回家'):say('Racing to a fallen soldier','赶往伤员身边')]
  }
  const r=v.report
  if(r&&visibility(f,0,r)===2&&f.tick-r.at<194&&dist2(r,hero)<550**2){
    const note={
      crossing:say('The bridge is out. Relief is coming.','桥已断，救援队正在赶来'),
      ward:say('A field hospital opens on the bank','河岸野战医院开张'),
      return:say((r.who??'A veteran')+' returns to the ranks',(r.who??'老兵')+' 重返战场'),
      arrive:say((r.who??'')+' people found shelter here',(r.who??'')+' 人在此安家'),
      heal:say('Orchard medicine restores the wounded','果园药剂治愈了伤员'),
      hurt:say('The rescue team is under attack!','救援队遇袭！')
    }
    const home=h(r.town)
    return [home?medicName(home,heart.mira):say('Sanctuary','庇护所'),note[r.what]]
  }
  const garden=v.gardens.find(q=>dist2(q,hero)<170**2)
  if(garden){
    const k=h(garden.town)
    if(k)return [k.name+' · '+(k.level===3?say('Great Sanctuary','大庇护所'):say('Orchard infirmary','果园医馆')),
      k.deeds>0?say(k.deeds+' deeds · ',k.deeds+' 次善举 · ')+
        (k.student?say('Apprentice ','学徒 ')+k.student:say('Village healer','村医')):
        say('Fruit becomes medicine','水果可制成药剂')]
  }
}
