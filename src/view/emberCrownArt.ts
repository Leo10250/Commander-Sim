import {MID,TILT,dist2,type Frame,type Vec} from '../game/model'
import {visibility} from '../game/vision'
import {divePoint,diveTime,pen,towerLife,wingLife,type EmberView} from '../game/emberCrown'
import type {Hearth} from '../game/heart'
import {say} from '../i18n'
import {rect,oval,stamp,type Brush} from './art'
import {dragon} from './wildheartArt'
import {wingMuzzle} from './dragonPose'
import {dangerRim} from './groundRing'
import {dragonPassenger} from './beastArt'
import {person} from './frontierPeople'
import {strideHeading} from './frontierMotion'
import {gait} from './fieldPose'
import {companyPaint,garrisonDye,type CompanyDye} from './companyArt'

type Wing=EmberView['wings'][number]
type Keeper=EmberView['keepers'][number]
const {sin,cos,PI,round}=Math
const ink='#201631',shadow='#28142d65',slate='#49405b',clay='#86404a',brick='#b65139',red='#d22c38',
  gold='#ffb528',light='#fff4b1',fire='#ff5926',pearl='#fffde2',ice='#73faff'
const palette={k:ink,s:slate,d:clay,b:brick,r:red,y:gold,w:light,f:fire,p:pearl,c:ice}
const hue=(w:Wing)=>w.gear==='skyforge'?ice:w.gear==='infernal'?'#bdff66':gold
const wingSize=(w:Wing)=>w.gear==='saddle'?1.33:1.52
const roostDye=(f:Frame,w:Wing)=>!f.partner&&w.owner===0?undefined:garrisonDye(f,w.town,w.owner)
function spark(g:Brush,x:number,y:number,c:string){
  rect(g,c,x-2,y,5,1);rect(g,c,x,y-2,1,5);rect(g,pearl,x,y,1,1)
}
function rope(g:Brush,x:number,y:number,tx:number,ty:number,c:string,width:number){
  const n=Math.max(1,Math.hypot(tx-x,ty-y)/Math.max(1,width*.65))
  for(let i=0;i<=n;i++)rect(g,c,x+(tx-x)*i/n,y+(ty-y)*i/n,width,width)
}

function sheep(g:Brush,x:number,y:number,side:number,t:number){
  g.save();g.translate(round(x),round(y));g.scale(side,1)
  oval(g,shadow,1,0,7,2)
  const d=Number(sin(t*.24)>0)
  rect(g,ink,-4,-3-d,2,4);rect(g,ink,2,-4+d,2,4)
  stamp(g,['..kkk.kkk.....','.kpppkpppk.kk.','kpppppppkkkdk.',
    'kpppppppkykkk.','kwppppwwkwkwk.','.kwwwwwkkkdkk.','..kkkkk..kkk..'],-6,-8-d,palette)
  g.restore()
}
function paddock(g:Brush,h:Hearth,t:number){
  const pos=pen(h)
  g.save();g.translate(round(pos.x),round(pos.y*TILT));g.scale(2,2)
  oval(g,shadow,0,-3,31,13)
  oval(g,'#af7342',0,-4,29,11)
  for(let i=0;i<40;i++)rect(g,i%2?'#ebb154':'#855049',sin(i*7)*22,-4+cos(i*5)*8,3,1)
  for(const side of [-1,1]){
    rect(g,ink,-24,side*7-7,48,5)
    rect(g,brick,-24,side*7-6,48,2)
    for(let i=-2;i<=2;i++){
      rect(g,ink,i*12-2,side*7-10,5,10)
      rect(g,'#bd7453',i*12-1,side*7-9,3,8)
      rect(g,light,i*12-1,side*7-9,3,1)
    }
    if(side===-1)for(let i=-1;i<=1;i++)sheep(g,i*14+sin(t*.03)*3,-1+cos(i+t*.045)*2,i===0?1:-1,t+i*12)
  }
  g.restore()
}

function landing(g:Brush,h:Hearth,lit:boolean){
  g.save()
  g.translate(round(h.x+(h.x<MID.x?94:-94)),round((h.y+12)*TILT))
  g.scale(2,2)
  for(const [i,c] of [ink,slate,ink,clay,brick].entries())oval(g,c,0,4-i,23-Math.floor(i/3)*2,9)
  for(let i=-3;i<=3;i++){
    const width=17-Math.floor(i*i*.8)
    rect(g,clay,-width,i*2,width*2,1)
  }
  for(let i=0;i<12;i++){
    const x=19*cos(i*PI/6),y=7*sin(i*PI/6)
    rect(g,lit?ice:gold,x-1,y,3,1)
  }
  g.restore()
}

// A hollow basalt bell tower. The nest sits above it on bronze half-wings.
// The nursery, sheep pen and working door remain at street level.
function tower(g:Brush,h:Hearth,k:Keeper,w:Wing,t:number,tick:number,dye?:CompanyDye){
  const color=hue(w),banner=dye===undefined?'#1850bf':companyPaint(dye).base
  g.save();g.translate(round(h.x),round(h.y*TILT));g.scale(2,2)
  oval(g,shadow,2,-1,44,12)
  for(let i=0;i<4;i++){
    rect(g,ink,-26+i*2,-6-i*4,53-i*4,6)
    rect(g,i===0?slate:clay,-25+i*2,-5-i*4,51-i*4,4)
    rect(g,'#de8663',-23+i*2,-5-i*4,47-i*4,1)
  }
  if(!k.hp){
    for(let i=0;i<17;i++){
      const x=cos(i*19)*25,y=sin(i*27)*6-6
      rect(g,ink,x-4,y-12,9,12);rect(g,slate,x-3,y-11,7,9)
      if(i%3===0)rect(g,fire,x,y-(t/5+i*7)%27,2,2)
    }
    g.restore()
    return
  }
  rect(g,ink,-19,-55,39,50)
  rect(g,slate,-17,-54,35,46)
  rect(g,clay,-10,-54,18,36)
  for(let i=0;i<8;i++){
    const x=i%2===0?-6:-10
    rect(g,brick,x,-51+i*4,11,3)
    rect(g,'#d56e49',x,-51+i*4,6,1)
  }
  for(const d of [-1,1]){
    g.save();g.scale(d,1)
    for(let i=0;i<4;i++){
      rect(g,ink,13-i,-(16+i*9),7,10)
      rect(g,i%2?clay:brick,14-i,-(15+i*9),5,8)
      rect(g,gold,14-i,-(15+i*9),2,8)
    }
    rect(g,ink,17,-42,12,3)
    rect(g,gold,17,-41,11,1)
    for(let i=0;i<8;i++){
      const length=19-Math.abs(3-i)*2
      const x=18+i+sin(t*.05-i*.06)
      rect(g,ink,x,-39,2,length)
      rect(g,dye==='shared'&&d===1?companyPaint(dye).light:banner,x,-38,1,length-2)
      rect(g,color,x,-35+Math.abs(i-3),1,4)
    }
    if(h.level>=2){
      rect(g,ink,25,-26,11,21);rect(g,slate,26,-25,9,19)
      for(let x=27;x<35;x+=3){
        rect(g,ink,x,-23,2,13);rect(g,fire,x,-19,1,8)
        rect(g,light,x,-16+2*sin(t*.13+x),1,5)
      }
      rect(g,ink,23,-28,15,5);rect(g,gold,24,-27,13,2)
      for(let i=0;i<4;i++)rect(g,i%2?gold:fire,26+i*3,-27-(t/4+i*7)%13,1,2)
    }
    // Wing tips curve above a heated landing bowl.
    for(let i=0;i<12;i++){
      const x=16+i*2,y=-43-i*3
      rect(g,ink,x,y,8-i*.45,12)
      rect(g,i%2?clay:brick,x+1,y+1,6-i*.45,8)
      rect(g,i<7?gold:light,x+1,y+1,2,4)
      if(i%2===1)rect(g,color,x+5,y+3,3,3)
    }
    if(h.level>=3)for(let i=0;i<7;i++){
      const y=-70-i*2
      rect(g,ink,32+i,y,5,3);rect(g,color,33+i,y,2,2)
    }
    g.restore()
  }
  for(let i=0;i<6;i++){
    rect(g,ink,-17-i*2,-40-i*3,35+i*4,5)
    rect(g,i%2?brick:clay,-16-i*2,-39-i*3,33+i*4,2)
  }
  for(let i=0;i<5;i++){
    const y=-60+i
    oval(g,[ink,gold,clay,ink,fire][i],0,y,31-i*3,9-i)
  }
  for(let i=0;i<23;i++){
    const x=30*sin(i*2),y=-63+cos(i*2)*7
    rect(g,ink,x-3,y,7,4)
    rect(g,i%4?gold:color,x-2,y+1,5,2)
  }
  for(let i=-1;i<=1;i++){
    const x=i*8,y=-66+Math.abs(i)*2
    oval(g,ink,x,y,4,6);oval(g,color,x,y,3,5)
    rect(g,light,x-1,y-3,2,2);rect(g,fire,x+1,y,2,1)
  }
  stamp(g,[
    '....kkkkkkkkk....','...kyywwwwwyyk...','..kyykkfffkkyyk..','.kyykffyyyffkyyk.',
    '.kykfyywwwyyfkyk.','kyykffyyyyyffkyyk','kykdkkkkykkkkdkyk',
    'kykdk...k...kdkyk','kykdk...k...kdkyk','kykdk...k...kdkyk',
    'kykdk...k...kdkyk','kykdk...k...kdkyk','kykdk...k...kdkyk','kykdk...k...kdkyk',
    'kykdk...k...kdkyk','kykdk...k...kdkyk','kykdk...k...kdkyk','kykdk...k...kdkyk'
  ],-8,-22,{...palette,'.':ink})
  for(let i=0;i<3;i++)rect(g,i%2?clay:brick,-9-i,-6+i*2,19+i*2,2)
  stamp(g,['..kkk..','.kywyk.','kywwwyk','.kywyk.','..kyk..','...k...'],-3,-35,{...palette,y:color})
  for(let i=0;i<13;i++){
    const x=sin(i*4+t*.018)*27,y=-61-(t*.27+i*11)%27
    rect(g,i%2?light:gold,x,y,1,2)
  }
  if(k.supplied!==undefined&&tick-k.supplied<107){
    const rise=(tick-k.supplied)/107
    for(let i=0;i<6;i++)spark(g,sin(i*1.4+rise*7)*19,-11-rise*67+i*2,ice)
  }
  g.restore()
}

function nursery(g:Brush,h:Hearth,k:Keeper,t:number,quiet:boolean,dye?:CompanyDye){
  const moving=strideHeading(k)!==undefined&&!quiet
  const frame=gait('builder',k.town,t*1000/60,moving,quiet)
  g.save();g.translate(round(k.x),round(k.y*TILT))
  const dir=cos(k.dir)<0?-1:1
  g.scale(dir,1)
  person(g,'logger',k.load==='timber'?'loaded':moving?'walk':'idle',frame)
  if(k.load==='flock'){
    g.scale(2,2)
    sheep(g,-13,1,1,moving?t:0)
  }
  g.restore()
  if(!k.fed)return
  for(let i=0;i<h.level;i++){
    const a=t*.027+i*2.2
    const x=h.x+sin(a)*(42+i*22),y=h.y*TILT+18+cos(a*2+i)*12
    oval(g,shadow,x,y,17,4)
    g.save();g.translate(round(x),round(y-Math.abs(sin(a*5))*4))
    const size=.46+i*.06
    g.scale(cos(a)<0?-size:size,size)
    g.drawImage(dragon(h.owner!==1,Math.floor((t/4+i)%12),sin(a)>.84,false,true,dye),-52,-72)
    if(sin(a)>.9)spark(g,58,-29,fire)
    g.restore()
  }
}

function warning(g:Brush,p:Vec,r:number,age:number,w:Wing){
  g.save()
  g.translate(p.x,p.y*TILT)
  g.scale(1,TILT)
  if(w.owner===1)dangerRim(g,r,1,age/54,(54-age)/60,true)
  else {
    const c=hue(w)
    for(let i=0;i<48;i++){
      const a=i*2*PI/48
      rect(g,i/48<age/54?light:c,cos(a)*r-2,sin(a)*r-2,5,4)
    }
  }
  g.restore()
}

export function emberGround(g:Brush,f:Frame,time:number,quiet:boolean){
  const v=f.basin?.journey?.heart
  if(!v)return
  const t=quiet?0:time
  for(const [i,w] of v.dragons.wings.entries()){
    const h=v.homes.find(h=>h.kind==='fireDrake'&&h.town===w.town)
    if(!h)continue
    if(visibility(f,0,h)===2){
      const k=v.dragons.keepers[i]
      if(k.hp)landing(g,h,!!v.dragons.guest&&dist2(v.dragons.guest,h)<120**2)
      paddock(g,h,t)
      const dye=roostDye(f,w)
      tower(g,h,k,w,t,f.tick,dye)
      nursery(g,h,k,t,quiet,dye)
    }
    if(!w.hp||w.resting||visibility(f,0,w)!==2)continue
    const x=w.x,y=w.y*TILT
    oval(g,shadow,x,y,51,13)
    for(const d of [-1,1]){
      for(let n=0;n<7;n++)oval(g,shadow,x+d*(21+n*7),y-3-n*3,9,10+7*cos(t*.21))
    }
    const z=w.fire
    if(z&&f.tick-z.at<54&&visibility(f,0,z)===2)warning(g,z,z.radius,f.tick-z.at,w)
  }
}

function dragonRider(g:Brush,w:Wing,t:number,open:boolean,dye?:CompanyDye){
  const resting=w.resting,dir=cos(w.dir)<0?-1:1
  const size=wingSize(w)
  const pose=resting?6:Math.floor(t/3)%12
  const x=w.x,y=w.y*TILT-w.alt
  g.save();g.translate(round(x),round(y))
  if(w.sling){
    const q=w.sling.sign
    for(const [from,to] of [[-19,-23],[7,20],[29,53]]){
      rope(g,q*from,-6,q*to,54,ink,4)
      rope(g,q*from,-6,q*to,54,gold,2)
    }
    for(let i=0;i<21;i++)rect(g,gold,q*(i*4-24),55+sin(i*PI/20)*5,5,3)
  }
  g.scale(size*dir,size)
  g.drawImage(dragon(w.owner!==1,pose,open,false,false,dye),-52,-72)
  if(w.gear!=='saddle'){
    const color=hue(w)
    // Gold-trimmed gorget and a ribbed cap, fitted to the adult sprite.
    stamp(g,['....kkkkkkk....','...kywwwwwyk...','..kyycccccyyk..','.kycskkskkcsyk.',
      'kykkkccscckkkyk','kkkyyycccyyykkk','..kksscccsskk..','....kyyyyk.....','.....kkkk......'],
      21,-47,{...palette,c:color})
    for(let i=0;i<4;i++){
      const x=20-i*3,y=-26+3*i
      rect(g,ink,x,y,9,5);rect(g,slate,x+1,y+1,7,3);rect(g,color,x+2,y+1,4,1)
    }
    if(w.gear==='infernal'){
      rope(g,5,-10,37,-4,ink,8);rope(g,6,-10,37,-4,brick,5)
      rect(g,ink,35,-9,6,11);rect(g,fire,36,-7,4,7)
    }
  }
  if(!resting&&(w.gear!=='saddle'||w.called!==undefined)){
    const dy=sin(t*.16)*1.5
    for(let i=0;i<11;i++)rect(g,gold,-i*2+7,-42+dy+sin(i*.4+t*.16)*2,2,3)
    g.translate(9,round(-28+dy))
    dragonPassenger(g,w.owner===1?1:0,Math.floor(pose*8/12),open,size,w.gear==='infernal'?'orc':'knight',dye)
  }
  g.restore()
}

function breath(g:Brush,w:Wing,z:Vec & {radius:number},age:number,t:number,beam=true){
  const c=w.gear==='skyforge'?ice:gold,outer=w.gear==='skyforge'?'#159ad9':fire
  const {x,y}=wingMuzzle({x:w.x,y:w.y*TILT},cos(w.dir)<0?-1:1,1,{scale:wingSize(w),height:w.alt,tilt:0})
  const dx=z.x-x,dy=z.y*TILT-y
  if(age<34){
    spark(g,x,y,light)
    return
  }
  if(beam&&age<72){
    for(let i=0;i<=26;i++){
      const p=i/26*Math.min(1,(age-34)/20),r=4+11*p
      const px=x+p*dx+sin(t*.41+i)*r*.4,py=y+p*dy+cos(t*.35+i)*r*.4
      rect(g,outer,px-r,py-r,2*r,2*r)
      rect(g,c,px-r*.63,py-r*.63,1.26*r,1.26*r)
      rect(g,light,px-r*.36,py-r*.36,.72*r,.72*r)
    }
  }
  if(age<54)return
  const p=(age-54)/43
  for(let i=0;i<33;i++){
    const a=i*.768,r=Math.sqrt(p)*z.radius,dy=sin(p*PI)*(9+i%7*8)
    const py=z.y*TILT+sin(a)*r*TILT-dy,px=z.x+cos(a)*r
    const size=(1-p)*11
    rect(g,outer,px-size,py-size,2*size,3*size)
    rect(g,i%3?c:light,px-size*.5,py+size*.5,size,1.5*size)
  }
}

function fireRun(g:Brush,f:Frame,w:Wing,z:NonNullable<Wing['fire']>,age:number,t:number){
  const active=Math.min(2,z.dive!.hits)
  for(let i=0;i<3;i++){
    const hit=divePoint(z,i),until=diveTime(i)-age
    if(until< -42||visibility(f,0,hit)!==2)continue
    if(until>0){
      // A chain of embers shows where this rider is about to rake the ground.
      for(let j=0;j<16;j++){
        const a=j*PI/8+t*.025,r=z.radius*Math.min(1,.6+until/55)
        spark(g,hit.x+r*cos(a),hit.y*TILT+r*sin(a)*TILT,i===active?light:hue(w))
      }
    }
    if(i===active||until<=0)breath(g,w,{...hit,radius:z.radius},54-until,t,i===active)
  }
}

function hp(g:Brush,x:number,y:number,v:number,color:string){
  rect(g,ink,x-31,y,62,8);rect(g,color,x-29,y+2,v*58,4)
}
export function emberPaint(g:Brush,f:Frame,time:number,quiet:boolean){
  const v=f.basin?.journey?.heart
  if(!v)return
  const t=quiet?0:time
  for(const [i,w] of v.dragons.wings.entries()){
    const k=v.dragons.keepers[i],h=v.homes.find(a=>a.town===w.town&&a.kind==='fireDrake')
    if(!h)continue
    const dye=roostDye(f,w),color=dye===undefined?ice:companyPaint(dye).base
    if(k.hp&&visibility(f,0,h)===2&&(w.owner===1||k.hp<towerLife))
      hp(g,h.x,h.y*TILT+21,k.hp/towerLife,color)
    if(visibility(f,0,w)!==2)continue
    if(!w.hp){
      if(w.fell!==undefined&&f.tick-w.fell<640){
        const a=Math.min(1,(f.tick-w.fell)/48)
        g.save()
        g.globalAlpha=Math.min(1,(640-f.tick+w.fell)/120)
        g.translate(w.x,w.y*TILT-w.alt*(1-a*a))
        g.drawImage(dragon(w.owner!==1,0,false,true,false,dye),-52,-84)
        g.restore()
      }
      continue
    }
    const z=w.fire,age=z?f.tick-z.at:100
    if(w.hit&&!quiet&&f.tick-w.hit.at<15){
      const p=(f.tick-w.hit.at)/15
      rope(g,w.hit.x,w.hit.y*TILT-10,w.x,w.y*TILT-w.alt,light,3)
      if(p>.3)spark(g,w.x+10,w.y*TILT-w.alt,red)
    }
    const hero=f.heroes[0],dy=(w.y-hero.y)*TILT-w.alt
    g.save()
    if(Math.abs(hero.x-w.x)<82&&dy>-32&&dy<94)g.globalAlpha=.53
    dragonRider(g,w,t,age>=20&&age<76,dye)
    g.restore()
    if(z?.dive&&age<110)fireRun(g,f,w,z,age,t)
    else if(z&&age<97)breath(g,w,z,age,t)
    if(w.hp<wingLife(w)||w.owner===1)hp(g,w.x,w.y*TILT-w.alt+8,w.hp/wingLife(w),color)
    if(w.called!==undefined&&!quiet){
      const color=hue(w)
      for(let i=0;i<7;i++){
        const p=(t*.024+i/7)%1
        spark(g,w.x-94*p*cos(w.dir),w.y*TILT-w.alt-13+sin(3*i+p*6)*9,color)
      }
    }
  }
}

export function emberHint(f:Frame):string[]|undefined {
  const heart=f.basin?.journey?.heart
  if(!heart)return
  const hero=f.heroes[0],v=heart.dragons
  for(const [i,w] of v.wings.entries()){
    const h=heart.homes.find(a=>a.town===w.town&&a.kind==='fireDrake')
    if(!h)continue
    const k=v.keepers[i]
    if(w.sling&&dist2(hero,w)<621**2)
      return [h.name+say(' · Sky ferry',' · 飞龙摆渡'),say('Carrying the wagon across the river','桥已断，货物正从空中运过河')]
    if(w.landed!==undefined&&f.tick-w.landed<155&&dist2(hero,w)<710**2)
      return [h.name+say(' · Safe landing',' · 安全着陆'),say('The caravan is back on the road','商队重新踏上商路')]
    if(dist2(hero,h)>214**2)continue
    if(!k.hp)return [h.name+say(' · Fallen roost',' · 龙巢被摧毁'),say('Timber speeds rebuilding','木材可加快重建')]
    if(w.owner===1)return [h.name+say(' · Rival roost',' · 敌军龙巢'),say('Strike the tower during a patrol','趁巨龙巡逻时攻击巢塔')]
    if(!w.hp)return [h.name+say(' · Empty nest',' · 空巢'),say('A new egg must hatch','等待新的龙蛋孵化')]
    const gear=w.gear==='infernal'?say('Infernal Horde','炼狱部落'):w.gear==='skyforge'?say('Skyforge','天穹熔炉'):say('Dragon keeper','驯龙师')
    if(w.owner===0&&heart.coronation?.kind===h.kind&&w.called===undefined&&f.basin!.teams[0].horn>=100)
      return [h.name+' · '+gear,say('R   Call a dragon fire run','R   召唤战龙俯冲喷火')]
    if(w.owner===0&&!w.called&&f.basin!.teams[0].horn>=100)
      return [h.name+' · '+gear,say('R   Call the dragons to battle','R   吹号召集战龙')]
    return [h.name+' · '+gear,say(`${k.fed} molts · ${k.saved} rescues`,`收获龙鳞 ${k.fed} · 渡河救援 ${k.saved}`)]
  }
}
