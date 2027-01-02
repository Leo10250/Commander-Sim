import { rushHands, rushPrizes, rushReward, type RushCrew, type RushSite } from '../game/goldrush'
import { TILT, dist2, type Frame, type Vec } from '../game/model'
import { visibility } from '../game/vision'
import { say, t } from '../i18n'
import { hireBlock, hireReason } from './recruitment'
import { canvas, oval, random, rect, stamp, type Brush } from './art'
import { townName } from './frontierText'
import { itemName } from './treasureText'
import { gait } from './fieldPose'
import { person } from './frontierPeople'

const ink='#1f1532',bone='#ffe6ac',white='#fffbe1',tan='#af7456',gold='#ffbe3e',shade='#5f3340'
const ore={giant:'#aaddff',dragon:'#ff7f35',wreck:'#4dffcd'}
const guild={giant:'#3576a1',dragon:'#b33334',wreck:'#652989'}
export function rushName(s:RushSite){
  if(s.kind==='wreck')return s.stage===2?say('Starfall','坠星城'):say('Fallen Star','坠星残骸')
  if(s.kind==='giant')return s.stage===2?say('Ivory Bastion','象牙堡'):say('Titan’s End','巨兽遗骸')
  return s.stage===2?say('Rib City','龙骨城'):say('Dragonfall','巨龙遗骸')
}
export function rushHint(f:Frame){
  const h=f.heroes[0],j=f.basin?.journey,v=j?.wealth?.rush
  if(!v||!h.hp||h.back||j.dragon.mounted||j.walking?.aboard||j.harvest?.flight!==undefined||h.slot!==-1)return
  const cue=v.last
  const near=v.sites.filter(s=>dist2(h,s)<385**2).sort((a,b)=>dist2(a,h)-dist2(b,h))[0]
  if(cue&&f.tick-cue.at<148&&dist2(h,cue)<470**2){
    const title=rushName(v.sites.find(s=>s.id===cue.site)!)
    if(cue.kind==='taken')return [title,say('Thief! Recover the stolen shipment','追上劫匪，夺回货物')]
    if(cue.kind==='saved')return [title,say('The driver has the cargo back','货物已交还车夫')]
    if(cue.kind==='town')return [title,say('The miners have built a city','矿工们建起了一座新城')]
    if(cue.kind==='claim')return [title,say('Reward collected · Guard the miners','已领取奖励 · 保护矿工')]
    if(cue.kind==='deliver')return [title,say('Cargo delivered to the market','货物抵达集市')]
    if(cue.kind==='full')return [title,say('Your company is full','部队已满')]
    if(cue.kind==='hired')return [title,say('A local specialist joins you','当地精锐加入了队伍')]
  }
  if(!near){
    if(j.wealth?.trial==='dragon'&&!v.sites.some(s=>s.kind==='dragon')&&dist2(h,j.dragon.nest)<530**2)
      return [say('The dragon rush','屠龙淘金潮'),say('Bring down the wounded matriarch','击倒负伤的龙母')]
    return
  }
  const name=rushName(near),close=dist2(h,near)<137**2
  const key=j.opening?'F':'Enter'
  if(rushReward(near,f.basin!.teams[0].horn,j.hoard.found)){
    if(!close)return [name,say('Reach the glowing heart','靠近发光核心')]
    const prize=rushPrizes[near.kind]
    return [name,key+'   '+(j.hoard.found.includes(prize)?say('Refill the horn','补满号角'):itemName(prize))]
  }
  if(!near.claimed&&near.stage<2)return
  if(near.stage<2)return [name,say('Build city · ','建城采掘 ')+near.cut+'/3'+say(' · Guard the miners',' · 保护矿工')]
  if(near.stage===2&&near.hired===undefined&&close){
    if(near.captain!==undefined&&near.captain!==j.realms?.captain)
      return [name,say('Only the captain who claimed the camp can recruit here.','仅领取矿场奖励的领主可在此招募。')]
    const issue=hireBlock(f)
    if(issue&&j.replacements?.length)return [name,key+say('   Choose a replacement','   选择替换')]
    if(issue)return [name,hireReason(f,issue)]
    return [name,key+say('   Recruit ','   招募')+t(rushHands[near.kind])]
  }
  if(near.stock)return [name,near.stock+say(' loads left · Guard the miners',' 车资源 · 保护矿工')]
}

function line(g:Brush,c:string,x:number,y:number,u:number,v:number,w=1){
  const n=Math.ceil(Math.max(Math.abs(x-u),Math.abs(y-v)))||1
  for(let i=0;i<=n;i++)rect(g,c,x+(u-x)*i/n-w/2,y+(v-y)*i/n-w/2,w,w)
}
function thorn(g:Brush,x:number,y:number,dx:number,dy:number,w:number,c=bone){
  for(let i=0;i<20;i++){
    const t=i/20,h=w*(1-t)
    oval(g,ink,x+dx*t,y+dy*t,h+1,h+1)
  }
  for(let i=0;i<20;i++){
    const t=i/20,h=w*(1-t)
    oval(g,tan,x+dx*t,y+dy*t,h,h)
    if(h>.7)oval(g,c,x+dx*t,y+dy*t-h*.34,h*.84,h*.54)
  }
}
function dragon(g:Brush,stage:number){
  const flesh=stage===0,face=flesh?'#d74d34':bone
  // Tail curls around a collapsed wing. The membrane gives way to ribs.
  for(let i=0;i<62;i++){
    const t=i/62,x=23+64*t,y=-9-16*Math.sin(t*6.1),r=10-9*t
    oval(g,ink,x,y,r+1,r+1)
    oval(g,flesh?'#932a36':tan,x+1,y,r,r)
    oval(g,face,x+2,y-2,r*.7,r*.6)
    if(i%8===2)thorn(g,x,y-r,8,-9,3)
  }
  if(flesh){
    for(let x=-21;x<61;x++){
      const y=x<7?-56-(x-7)*.97:-56+(x-7)*.72
      const depth=(x+18)%16
      rect(g,ink,x,y,1,-7-y-Math.sin(depth*.193)*8)
      rect(g,'#822243',x,y+2,1,-12-y-Math.sin(depth*.193)*8)
      rect(g,'#f16536',x,y+2,1,3)
    }
    for(let i=0;i<4;i++)line(g,'#451b37',7,-56,8+i*16,-12,3)
  }
  oval(g,ink,-3,-7,43,23)
  oval(g,flesh?'#952539':'#562e3b',-4,-9,40,20)
  for(let i=0;i<7;i++){
    const x=-27+i*9,y=-27+Math.abs(i-3)*2
    thorn(g,x,y,7,-10,4)
    if(flesh){
      for(let j=0;j<3;j++){
        oval(g,shade,x-j*2,y+j*9+7,6,5)
        oval(g,j?'#d24036':'#ef6837',x-j*2+1,y+j*9+5,5,4)
        rect(g,'#ffac57',x-j*2+2,y+j*9+3,3,1)
      }
    }else for(const c of [ink,tan,bone]){
      const w=c===ink?7:c===tan?5:3
      line(g,c,x,y,x-6,y+9,w)
      line(g,c,x-6,y+9,x-8,1,w)
      line(g,c,x-8,1,x-4,8,w)
    }
  }
  thorn(g,-48,-17,24,-25,6)
  thorn(g,-40,-14,24,-11,5)
  oval(g,ink,-48,-4,19,17)
  oval(g,face,-48,-6,17,14)
  oval(g,ink,-64,5,16,9)
  for(let i=0;i<6;i++)thorn(g,-76+i*5,5,2,10,2,white)
  oval(g,face,-65,1,14,7)
  rect(g,shade,-76,0,4,3)
  oval(g,ink,-53,-7,7,5)
  rect(g,flesh?gold:'#ff7941',-56,-7,6,2)
  line(g,flesh?'#ff932f':white,-61,-10,-44,-16,3)
  thorn(g,-43,5,13,8,3)
}
function wreck(g:Brush,stage:number){
  // Serrated break in a saucer, with a molten drive exposed in the cut.
  oval(g,ink,6,-18,41,27)
  oval(g,'#443574',6,-20,38,23)
  oval(g,'#8a7bdb',9,-23,33,18)
  oval(g,'#211548',2,-20,23,18)
  for(let i=0;i<9;i++)rect(g,'#48ffd8',-13+4*i,-22+Math.sin(i)*3,2,10)
  for(let x=-78;x<=78;x++){
    const left=x<0,u=Math.abs(x),y=(left?-15:-23)+Math.pow(u/78,2)*20+(u-45)*.08
    if(u<6+(u%2)*3)continue
    rect(g,ink,x,y,1,20)
    rect(g,'#4e4685',x,y+2,1,15)
    rect(g,'#bdc6ef',x,y+2,1,2)
    rect(g,'#281b52',x,y+6,1,7)
    if(x%15<8&&x%15>=0||x%15<=-8)rect(g,'#5bffe3',x,y+8,1,3)
  }
  for(let i=0;i<9;i++)line(g,'#9f88c9',0,-11,i*4-16,(i%3)*5+8,3)
  for(let i=0;i<4;i++)thorn(g,i*6-10,7,i*5-9,-20-(i%2)*12,5,ore.wreck)
  if(!stage)for(const side of [-1,1])thorn(g,side*49,-12,side*22,-18,8,'#9382ea')
}
function mammoth(g:Brush){
  oval(g,ink,6,-7,53,25)
  oval(g,shade,5,-9,51,21)
  for(let i=0;i<7;i++){
    const x=i*9-14,y=-32+Math.abs(i-3)*3
    thorn(g,x,4,3,y-4,5)
    thorn(g,x+2,y+5,9,-3,4)
  }
  oval(g,ink,-35,-13,26,24)
  oval(g,bone,-35,-14,24,22)
  for(const d of [-1,1]){
    oval(g,ink,-35+d*12,-14,7,8)
    oval(g,ore.giant,-35+d*12,-14,3,3)
    thorn(g,-35+d*14,0,d*7,22,6)
    thorn(g,-35+d*19,19,d*14,-3,4)
    thorn(g,-35+d*30,17,d*4,-14,3)
  }
  thorn(g,-35,-4,-3,15,6)
}
function house(g:Brush,x:number,y:number,c:string,tent=false){
  oval(g,'#20183071',x-1,y,17,5)
  if(!tent){
    rect(g,ink,x-11,y-18,23,19)
    rect(g,tan,x-9,y-17,19,16)
    rect(g,bone,x-8,y-13,16,11)
  }
  for(let i=0;i<13;i++){
    const h=tent?2*i:i
    rect(g,ink,x-i-2,y+h-27,5+2*i,4)
    rect(g,c,x-i,y+h-26,1+2*i,3)
    rect(g,gold,x+i,y+h-26,2,2)
  }
  rect(g,shade,x-4,y-9,9,10)
  rect(g,gold,x-2,y-7,5,7)
  rect(g,white,x-1,y-6,2,6)
}
const tiles=new Map<string,HTMLCanvasElement>()
function tile(s:RushSite){
  const key=s.kind+s.stage
  const cached=tiles.get(key)
  if(cached)return cached
  const g=canvas(200,146),r=random(3269)
  g.translate(100,91)
  oval(g,'#29182565',-3,0,91,40)
  oval(g,'#533043b3',0,-2,82,33)
  for(let i=0;i<120;i++){
    const t=r()*Math.PI*2,u=r()*.6+.45,x=Math.cos(t)*u*83,y=Math.sin(t)*u*45
    rect(g,shade,x,y,6,3)
    rect(g,i%3?tan:ore[s.kind],x,y-1,4,2)
  }
  if(s.stage===2){
    house(g,41,-27,guild[s.kind])
    house(g,-33,-29,guild[s.kind])
    house(g,4,-48,guild[s.kind])
    rect(g,ink,-1,-87,2,18)
    rect(g,ore[s.kind],1,-87,11,6)
  }
  if(s.kind==='dragon')dragon(g,s.stage)
  if(s.kind==='giant')mammoth(g)
  if(s.kind==='wreck')wreck(g,s.stage)
  if(s.stage>0){
    house(g,52,26,guild[s.kind],s.stage===1)
    house(g,-29,34,guild[s.kind],true)
    for(const c of [ink,tan]){
      line(g,c,66,3,50,-36,c===ink?6:3)
      line(g,c,39,-35,71,-35,c===ink?6:3)
    }
    line(g,ink,39,-35,39,-15)
    rect(g,ink,32,-18,14,10)
    rect(g,gold,33,-17,12,6)
  }
  if(s.stage===2){
    house(g,3,31,guild[s.kind])
    house(g,-54,25,guild[s.kind])
    for(const x of [-22,27])for(let i=0;i<5;i++)rect(g,i%2?white:ore[s.kind],x-10+i*4,21,4,7)
  }
  tiles.set(key,g.canvas)
  return g.canvas
}

export function rushGround(g:Brush,f:Frame,_time:number,quiet:boolean){
  const v=f.basin?.journey?.wealth?.rush
  if(!v)return
  for(const s of v.sites){
    if(!s.known||!visibility(f,0,s))continue
    const age=f.tick-s.at,scale=1.75*(quiet?1:.78+Math.min(1,age/34)*.22)
    g.save()
    g.translate(s.x,s.y*TILT)
    g.scale(scale,scale)
    g.imageSmoothingEnabled=false
    g.drawImage(tile(s),-100,-91)
    g.restore()
  }
}

function cargo(g:Brush,s:RushSite,x:number,y:number){
  oval(g,ink,x,y,7,6)
  oval(g,guild[s.kind],x,y,6,5)
  thorn(g,x,y+1,2,-9,4,ore[s.kind])
  rect(g,white,x,y-4,2,3)
}

function crew(g:Brush,c:RushCrew,s:RushSite,time:number,tick:number,quiet:boolean){
  g.save()
  g.translate(Math.round(c.x),Math.round(c.y*TILT))
  g.scale(Math.cos(c.dir)<0?-1:1,1)
  if(c.hostile){
    // The thief already has an army sprite. Only add the stolen ore.
    if(c.load){g.scale(1.65,1.65);cargo(g,s,0,-19)}
    g.restore()
    return
  }
  const working=c.working!==undefined,moving=!working&&tick>=(c.pause??0)
  const frame=working&&!quiet?Math.floor((tick-c.working!)*8/36)&7:gait('builder',c.id,time*1000/60,moving,quiet)
  // Park the cart while the miner turns to work. The strike and ore
  // chips meet on frame four, three times during a single dig.
  if(working){
    oval(g,ink,-28,-2,6,3)
    oval(g,guild[s.kind],-28,-3,5,2)
    rect(g,ore[s.kind],-30,-6,4,3)
    if(frame===4)for(let i=0;i<4;i++)rect(g,i%2?gold:ore[s.kind],-23-3*i,-8-i%3*3,2,2)
  }
  oval(g,'#1e173163',9,0,14,3)
  rect(g,ink,-7,-9,12,3)
  rect(g,tan,-6,-8,10,1)
  g.save()
  g.translate(-12,0)
  if(working)g.scale(-1,1)
  person(g,'smith',working?'work':moving?'walk':'idle',frame,working?'pick':'push')
  g.restore()
  if(c.load)cargo(g,s,10,-15)
  stamp(g,[
    'kkkkkkkkkkkkkkkkkkkkk','kgggggggggggggggggggk','.ktbtttttttttttttbtk.',
    '.kwbttttrrrrrttttbwk.','.ktbttttrrorrttttbtk.','..kbttttrrrrrttttbk..',
    '..kbbbbbbbbbbbbbbbk..','...kkkkkkkkkkkkkkk...',
  ],0,-13,{k:ink,b:shade,g:gold,w:bone,t:tan,r:guild[s.kind],o:ore[s.kind]})
  const angle=moving?frame*Math.PI*3/16:0
  for(const x of [4,16]){
    oval(g,ink,x,-4,5,5)
    oval(g,bone,x,-4,4,4)
    oval(g,shade,x,-4,3,3)
    for(const a of [angle,angle+Math.PI/2]){
      const dx=Math.round(Math.cos(a)*3),dy=Math.round(Math.sin(a)*3)
      line(g,tan,x-dx,-4-dy,x+dx,-4+dy)
    }
    rect(g,gold,x-1,-5,3,3)
  }
  g.restore()
}
function label(g:Brush,text:string,x:number,y:number,c:string,z:number){
  g.save()
  g.translate(x,y)
  g.scale(1/z,1/z)
  g.font='800 13px Barlow, "Microsoft YaHei", sans-serif'
  g.lineJoin='round';g.lineWidth=4
  g.textAlign='center'
  g.strokeStyle=ink;g.strokeText(text,0,0)
  g.fillStyle=c;g.fillText(text,0,0)
  g.restore()
}
export function rushPaint(g:Brush,f:Frame,time:number,quiet:boolean){
  const v=f.basin?.journey?.wealth?.rush
  if(!v)return
  const z=typeof window==='undefined'?1:g.getTransform().a/(window.devicePixelRatio||1)
  for(const s of v.sites){
    if(visibility(f,0,s)!==2)continue
    const age=f.tick-s.at,c=ore[s.kind]
    g.save()
    g.translate(s.x,s.y*TILT)
    if(!quiet&&age<98){
      for(let i=0;i<76;i++){
        const t=(age-(i%16))/81
        if(t<0||t>1)continue
        const x=175*Math.cos(i)*t,y=78*Math.sin(i)*t-4*t*(1-t)*(i%72+23)
        rect(g,i%3?c:gold,x,y,6-4*t,5-3*t)
      }
    }
    if(!quiet&&s.stage&&f.tick-s.changed<64)for(let i=0;i<32;i++){
      const t=(f.tick-s.changed-i%11)/53
      if(t<0||t>=1)continue
      const x=Math.cos(i*3.31)*(86+38*t),y=(i%3===0?-47:28)-s.stage*48*t
      const r=2+4*(1-t)
      rect(g,i%3?gold:white,x-r,y,r*2,2)
      rect(g,i%3?bone:c,x,y-r,2,r*2)
    }
    if(!s.claimed){
      const dy=quiet?-22:-23-7*Math.sin(time*.06)
      for(let i=1;i<6;i++){
        const w=10-i
        rect(g,c+'22',-w,dy-i*15,w*2,i*15)
      }
      oval(g,ink,0,dy,12,11);oval(g,gold,0,dy,10,9);oval(g,ink,0,dy,8,7)
      for(let i=-7;i<=7;i++)rect(g,i%3?c:white,Math.abs(i)-7,dy+i,15-2*Math.abs(i),1)
    }else{
      rect(g,ink,-78,-92,5,73)
      rect(g,gold,-77,-92,2,73)
      for(let i=0;i<29;i++){
        const y=-90+(quiet?0:Math.sin(time*.12+i*.26)*2)
        rect(g,ink,-75+i,y,1,23-i*.32)
        rect(g,'#286ad5',-75+i,y+2,1,19-i*.32)
        rect(g,gold,-75+i,y+3,1,3)
      }
    }
    if(!quiet&&s.stage>0)for(let i=0;i<5;i++){
      const t=(time*.008+i*.21)%1
      oval(g,'#fff1ca67',s.stage===1?82+12*t:12+25*t,-85-s.stage*28-64*t,4+7*t,5+7*t)
    }
    if(s.stock)for(let i=0;i<12;i++){
      const x=Math.sin(i*48)*98,y=13+Math.cos(i*15)*16
      const reach=quiet?3:3+3*Math.sin(time*.085+i)
      rect(g,c,x-reach,y,2*reach,2);rect(g,white,x,y-reach,2,2*reach)
    }
    g.restore()
    if(z>.54)label(g,rushName(s),s.x,s.y*TILT-(s.stage===2?173:112),bone,z)
  }
  for(const c of v.crews){
    if(visibility(f,0,c)!==2)continue
    const s=v.sites.find(s=>s.id===c.site)!
    crew(g,c,s,time,f.tick,quiet)
  }
}

export function rushNames(f:Frame,name:(at:Vec,text:string,color:string,offset:number)=>void,ambient=name){
  const v=f.basin?.journey?.wealth?.rush
  if(!v)return
  for(const c of v.crews){
    if(visibility(f,0,c)!==2)continue
    const s=v.sites.find(s=>s.id===c.site)!
    const home=f.basin!.frontier!.towns[c.home]
    const message=c.hostile?(c.load?say('Stolen cargo','被劫货物'):say('Plunderer','劫掠者')):
      c.working!==undefined?say('Mining','采集中'):c.load&&home&&visibility(f,0,home)?'→ '+townName(home):c.name
    const show=c.hostile?name:ambient
    show(c,message,c.hostile?'#ff9160':c.load?ore[s.kind]:white,c.hostile?62:37)
  }
}
