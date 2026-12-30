import {closestPact,type TravelersView,type Pathfinder,type March,type Freeport} from '../game/travelers'
import {dist2,TILT,type Vec,type Frame} from '../game/model'
import {visibility} from '../game/vision'
import {say} from '../i18n'
import {stamp,oval,rect,type Brush} from './art'

const ink='#201a32',cream='#fff6c5',gold='#ffbd47',rust='#a44a33',mint='#8bffdc',stone='#8480a5'
const {round,sin,cos,PI}=Math
const name=(u:Pathfinder)=>u.name==='Yara'?say('Yara','雅拉'):say('Garrick','加里克')
const title=(u:Pathfinder)=>u.name==='Yara'?say('Free March','自由边城'):say('Last Shield','坚盾骑士团')
const palette=(wolf:boolean)=>({k:ink,g:gold,w:cream,l:wolf?mint:'#ffe49c',b:wolf?'#167a7f':'#7a428f',
  d:wolf?'#2e475c':'#533253',s:stone,h:'#dee1fc',r:'#ed5647',f:'#f19463',p:'#924034'})
export function travelersPrompt(v:TravelersView,h:Vec){
  const p=closestPact(v,h)
  if(p)return 'F   '+say('Swear an alliance with ','与 ')+name(p)+say('',' 结盟')
}
export function travelersHint(f:Frame){
  const h=f.heroes[0],v=f.basin?.journey?.wanderers
  if(!v||!h.hp||h.back)return
  const pact=closestPact(v,h)
  const crown=v.crown
  if(pact){
    const queen=pact.name==='Yara'&&crown?.raised!==undefined&&crown.fallen===undefined
    return [queen?say('Yara · Wolf Queen','雅拉 · 狼后'):name(pact)+' · '+title(pact),travelersPrompt(v,h)!]
  }
  if(crown&&crown.fallen===undefined){
    const title=say('The second crown','第二顶王冠')
    if(crown.standard&&dist2(h,crown.standard)<510**2)
      return [title,say('Guard the families’ banner on its way to Yara','护送百姓的王旗，交给雅拉')]
    if(crown.raised!==undefined&&f.tick-crown.raised<315&&dist2(h,v.parties[0])<510**2)
      return [title,say('Two towns acclaim Yara as the Wolf Queen','两地百姓拥雅拉为狼后')]
  }
  const heir=v.marches.find(m=>!m.ruined&&m.inherited!==undefined&&f.tick-m.inherited<595&&
    dist2(h,m)<475**2&&visibility(f,0,m)===2)
  if(heir?.founder==='Yara'&&crown?.raised!==undefined&&crown.fallen===undefined)
    return [say('Queen Yara · Free March','狼后雅拉 · 自由边城'),heir.master+say(' inherited the wolf lodge',' 接掌了狼舍')]
  if(heir)return [heir.founder==='Yara'?say('Free March','自由边城'):say('Last Shield','坚盾骑士团'),
    heir.master+say(' took over when the master fled',' 在师父撤离后接掌学堂')]
  const port=v.ports.find(q=>dist2(h,q)<510**2&&visibility(f,0,q)===2)
  if(port){
    const band=say('The Bandit Crown','绿林王冠')
    if(port.fallen!==undefined&&f.tick-port.fallen<212)return [band,say('The toll road is free','收费关卡已被攻破')]
    if(port.fallen===undefined&&port.raised!==undefined){
      if(port.paid!==undefined&&f.tick-port.paid<198)return [band,say('Toll paid · The next merchant gets an escort','已缴通行费 · 商人获得了护卫')]
      if(f.tick-port.raised<311)return [band,say('The thieves now sell safe passage','劫匪改行收取保护费了')]
    }else if(port.raised===undefined&&v.trial==='freeport'&&f.tick<420)
      return [band,say('Stop the thief or let him build his stronghold','阻止盗贼，或等他筑起要塞')]
  }
  const u=v.parties.find(p=>visibility(f,0,p)===2&&dist2(h,p)<460**2)
  if(!u)return
  if(u.pact!==undefined&&f.tick-u.pact<190)return [name(u)+say(' · Sworn ally',' · 盟友'),
    u.gift?(u.name==='Yara'?say('A wolf rider joins your company','一名狼骑兵加入了队伍'):say('A knight joins your company','一名骑士加入了队伍')):
      say('This company will ride to your aid','危急时，他们将前来救援')]
  if(u.raised!==undefined&&f.tick-u.raised<250)
    return [title(u),u.name==='Yara'?say('The refugees raise a wolf lodge','难民建起了狼舍'):say('Garrick opens a school for defenders','加里克创立了守卫学堂')]
  if(u.duty==='help')return [name(u),say('Riding to your rescue','正在赶来救援')]
  if(u.duty==='escort'&&v.trial==='exileRoad')return [name(u),say('Follow the families to their new home','跟随难民，前往他们的新家园')]
}

function label(g:Brush,p:Vec,y:number,text:string,c:string){
  g.save()
  g.translate(round(p.x),round(p.y*TILT)-y)
  g.font='900 15px Barlow, "Microsoft YaHei", sans-serif'
  g.textAlign='center';g.lineWidth=4;g.lineJoin='round'
  g.strokeStyle=ink;g.strokeText(text,0,0)
  g.fillStyle=c;g.fillText(text,0,0)
  g.restore()
}
const horse=[
  '..................k..k..','.................kgkkgk.','................kgwwggk.',
  '...kkkkkkkkkkkkkgfffgkk.','..kwwwwwwwwwwwkgfkwffgk.','.kfwgggbgbgggkgfffffffkk',
  '.kfggbbbbbbbgkgfffkkggpk','kfkgbbgwwgbbgkgpppk.kkkk','kpkgbbgwwgbbgkgppk......',
  'kpkggbbbbbbbggppk.......','kk.kggggggggpppk........','...kkppkkkkppkk.........']
const wolf=[
  '..................k..k....','k................kwkkwk...','kwk.............kwwwwwk...',
  '.kwkk..........kwllwwwk...','..kwwkkkkkkkkkkwllwkllkk..','...kwwllwwwwwwwllwllllwwkk',
  '....kllbbwbbwbbggwwwwwwkkk','....kbbddbbdbbdsgsgllkk...','....kddllddddddllwwsk.....',
  '....kkkddkkkkkkddwkk......','.......kk......kkk........']
const hood=[
  '..k.......k..','.kbkk...kkbk.','.klwbkkkbwlk.','..kwwllwwwk..','..kwbbbbbwk..',
  '..kblglglbk..','..kfffffffk..','..kfkfffkfk..','.kkpfffffpkk.','.klbbbgbbblk.',
  '.kbllgggllbk.','..kbbblbbbk..','..kkgggggkk..','..kbk...kbk..']
const helm=[
  '.kkggggkk....','kggggggggk...','krkkkggggk...','kk.kkkkkkk...','..khwwwwhhk..',
  '.khhhghhhhsk.','.khhhghhhhsk.','.kgggggggggk.','.kshkkkkkkhk.','.kshkwwkwwhk.',
  '..khkhhhkhk..','..kshshshsk..','.kghhhgshhgk.','.kbgggggggbk.','..kggbbbggk..','..kgkkkkkgk..']
function mount(g:Brush,p:Pathfinder['escort'][number],wolfborn:boolean,head:boolean,time:number,tick:number){
  const d=cos(p.dir)<0?-1:1
  const k=head?2.5:1.72,walk=p.moving?time*.24:0,age=tick-p.hit
  const c=palette(wolfborn)
  g.save()
  g.translate(round(p.x),round(p.y*TILT))
  g.scale(k*d,k)
  oval(g,'#24153275',0,0,13,3)
  for(let i=0;i<4;i++){
    const x=i%2?5:-6,y=round(3*sin(walk+i*2.2))
    rect(g,ink,x+y,-6,3,6+(i>1?0:-1))
    rect(g,i>1?(wolfborn?c.l:c.f):stone,x+y+1,-6,1,4)
  }
  g.translate(age>=0&&age<12?2:0,round(sin(walk*2)))
  stamp(g,wolfborn?wolf:horse,-12,wolfborn?-14:-17,c)
  if(head){
    for(let i=0;i<17;i++){
      const y=-18+round(i*.32+sin(time*.14+i*.4)*1.2)
      rect(g,ink,-4-i,y,1,7)
      rect(g,c.b,-4-i,y+1,1,5)
      rect(g,c.l,-4-i,y+2,1,1)
    }
    stamp(g,wolfborn?hood:helm,-7,wolfborn?-24:-29,c)
    if(wolfborn){
      for(let i=-6;i<7;i++){
        const x=10-round(i*i*.083)
        rect(g,ink,x,-15+i,3,2)
        rect(g,gold,x+1,-15+i,1,1)
      }
      rect(g,cream,4,-15,11,1)
    }else{
      rect(g,ink,7,-29,2,21);rect(g,gold,7,-28,1,19)
      stamp(g,['..k..','.kwk.','kwwhk','kwhhk','.kgk.'],6,-32,c)
      stamp(g,['.kkkkkkkkk.','kgggggggggk','kgbbbgbbbgk','kgbbwgwbbgk','kgwwwwwgwgk','kgbbwgwbbgk',
        '.kbbwgwbbk.','.kgbbgbbgk.','..kgggggk..','...kkgkk...','.....k.....'],1,-18,c)
    }
  }else if(!wolfborn){
    stamp(g,['.kkkkk.','khhhhwk','kgggggk','kkwwkhk','.kskhk.','kgggggk','kbbbbbk'],-3,-21,c)
    rect(g,ink,4,-23,1,13);rect(g,gold,5,-23,1,13);rect(g,c.b,1,-23,4,4)
  }
  g.restore()
}
function spark(g:Brush,x:number,y:number,c:string,k=3){
  rect(g,c,x-k,y,2*k+1,2);rect(g,c,x,y-k,2,k*2+1)
  rect(g,cream,x,y,2,2)
}
function effect(g:Brush,p:Pathfinder,time:number,tick:number){
  const age=tick-p.hit,d=tick-(p.aid??-1000),x=p.x,y=p.y*TILT-28
  if(age<21&&p.target){
    const t=p.target
    if(p.name==='Yara'){
      for(let i=0;i<15;i++){
        const f=Math.max(0,Math.min(1,(age-i*.6)/12))
        rect(g,i<4?cream:mint,x+f*(t.x-x),y+f*(t.y*TILT-y-20)-sin(f*PI)*32,4,3)
      }
      if(age>9)spark(g,t.x,t.y*TILT-18,mint,10)
    }else{
      for(let i=0;i<85;i++){
        const a=i*PI/43+age*.08
        const r=41+age*4.4
        rect(g,i%21<5?cream:gold,t.x+cos(a)*r,t.y*TILT+sin(a)*r*.61-14,8,4)
      }
    }
  }
  if(d<122)for(let i=0;i<12;i++)spark(g,x+sin(time*.04+i*1.68)*69,y+29-(d*1.17+i*10)%122,mint,4)
}
function house(g:Brush,m:March,time:number,tick:number){
  const c=palette(m.founder==='Yara'),age=tick-m.built
  g.save()
  g.translate(round(m.x),round(m.y*TILT))
  for(let i=0;i<m.stage+1;i++){
    const x=(i%2?1:-1)*(103+(i>1?64:0)),y=i<2?40:0
    oval(g,'#27192e66',x,y,32,9)
    if(m.ruined){for(let j=0;j<6;j++)rect(g,j%2?stone:ink,x+sin(j)*24,y-9+cos(j)*6,10,9);continue}
    const k=age<115?Math.max(.15,Math.min(1,(age-i*9)/78)):1
    g.save();g.translate(x,y);g.scale(2,2*k)
    rect(g,ink,-13,-14,27,15);rect(g,rust,-12,-13,25,13)
    for(let j=0;j<4;j++)rect(g,'#e88649',-12,-12+3*j,25,1)
    rect(g,ink,-4,-9,8,10);rect(g,cream,6,-9,4,4)
    for(let j=0;j<11;j++){
      const w=2+round(j*1.45)
      rect(g,ink,-w-1,-23+j,w*2+3,4)
      rect(g,j%4===0?c.l:c.b,-w,-23+j,w*2+1,2)
    }
    rect(g,ink,0,-31,1,8)
    for(let i=1;i<9;i++)rect(g,i%3===1?gold:c.b,i,-31+sin(time*.085+i*.73),1,4)
    g.restore()
  }
  if(!m.ruined&&age<166)for(let i=0;i<20;i++)spark(g,sin(i*2.4)*141,44-(age+i*7)%140,i%2?c.l:gold,4)
  g.restore()
}
// Open gates leave the actual guards and the road legible during a siege.
function stockade(g:Brush,p:Freeport,time:number,tick:number){
  const age=tick-p.raised!,ruin=p.fallen!==undefined
  g.save()
  g.translate(round(p.x),round(p.y*TILT+24))
  for(let i=0;i<100;i++){
    const angle=2*PI*i/100
    if(Math.abs(cos(angle))<.18||Math.abs(sin(angle))<.18)continue
    const x=round(cos(angle)*203),y=round(sin(angle)*146)
    const height=ruin?5+(i*23)%16:Math.min(1,Math.max(0,(age-i*.75)/26))*(30+(i%4===0?15:0))
    if(!height)continue
    rect(g,ink,x-8,y-height,17,height+3)
    if(!ruin)for(let j=0;j<5;j++)rect(g,ink,x-2*j,y-height-8+j*2,1+4*j,3)
    rect(g,ruin?stone:rust,x-6,y-height+1,11,height-1)
    if(ruin)continue
    rect(g,'#ef9758',x-5,y-height,4,height)
    rect(g,'#823235',x-6,y-10,12,4)
    rect(g,gold,x-3,y-9,3,2)
  }
  if(!ruin&&age>66)for(const d of [-1,1]){
    g.save()
    g.translate(47*d,142)
    rect(g,ink,-16,-64,32,69);rect(g,rust,-13,-59,26,54)
    for(let i=0;i<7;i++)rect(g,'#f8a25a',-13,i*7-57,26,2)
    rect(g,ink,-19,-68,38,12);rect(g,gold,-17,-65,34,4)
    for(let i=0;i<4;i++)rect(g,ink,-19+i*10,-75,8,9)
    rect(g,ink,-3,-121,6,60);rect(g,gold,-2,-118,3,57)
    for(let i=0;i<36;i++){
      const dy=sin(time*.083+i*.22)*4
      rect(g,ink,d*i,-119+dy,2,26)
      rect(g,i%29<3?gold:'#b52b45',d*i,-117+dy,2,22)
      if(i>9&&i<26)rect(g,cream,d*i,-111+dy,2,8-(i%4))
    }
    rect(g,ink,-9,-46,18,28);rect(g,'#ce2941',-6,-44,12,22)
    stamp(g,['..g.g.g..','.ggggggg.','..ggggg..','..wwwww..'],-4,-39,{g:gold,w:cream})
    g.restore()
  }
  if(p.paid!==undefined&&tick-p.paid<125)for(let i=0;i<9;i++){
    const y=76-(tick-p.paid+i*12)%122,x=cos(time*.04+i*2.4)*35
    oval(g,rust,x,y,6,6);oval(g,gold,x,y-1,5,5);rect(g,cream,x-1,y-4,2,6)
  }
  g.restore()
  if(p.shot&&tick-p.shot.at<22){
    const a=p.shot.from,b=p.shot
    for(let i=0;i<12;i++){
      const t=Math.max(0,Math.min(1,(tick-b.at-i*.34)/16))
      rect(g,i>3?gold:cream,a.x+(b.x-a.x)*t,(a.y+(b.y-a.y)*t)*TILT-22-sin(t*PI)*38,4,4)
    }
  }
}
function crown(g:Brush,x:number,y:number){
  g.save()
  g.translate(round(x),round(y));g.scale(2.5,2.5)
  stamp(g,['......g......','g....gwg....g','gg...gwg...gg','gwwggwwwggwwg','.ggggggggggg.','.gwggbrbggwg.','.ggggggggggg.','.kkkkkkkkkkk.'],-6,-8,palette(true))
  g.restore()
}
function royal(g:Brush,p:Vec,time:number){
  g.save()
  g.translate(round(p.x),round(p.y*TILT))
  rect(g,ink,-3,-117,6,104);rect(g,gold,-2,-116,3,102)
  for(let i=1;i<=49;i++){
    const y=-111+sin(i*.16-time*.14)*3
    rect(g,ink,i,y,1,36)
    rect(g,'#16645d',i,y+2,1,32)
    for(const band of [3,31])rect(g,gold,i,y+band,1,2)
  }
  crown(g,24,-83)
  spark(g,0,-118,cream,6)
  g.restore()
}
function monument(g:Brush,p:Vec,fallen:boolean){
  g.save()
  g.translate(round(p.x),round(p.y*TILT))
  g.scale(3,3)
  oval(g,'#36284680',0,0,24,7)
  for(let i=0;i<3;i++){
    rect(g,ink,-20+3*i,-4*i-4,41-i*6,5)
    rect(g,stone,-19+3*i,-4*i-3,39-i*6,3)
    rect(g,'#d5c6ba',-19+3*i,-4*i-3,39-i*6,1)
  }
  const bronze={...palette(true),r:stone,g:'#e7c788',k:'#43353f',b:'#617273',l:'#a5c3aa',d:'#4d5059',f:'#a5ba9c'}
  rect(g,bronze.d,-8,-18,3,6);rect(g,bronze.d,4,-18,3,6)
  stamp(g,wolf,-12,-26,bronze);stamp(g,hood,-7,-36,bronze)
  if(!fallen){g.translate(0,-35);g.scale(.46,.46);crown(g,0,0)}
  g.restore()
}
export function travelersArt(g:Brush,f:Frame,time:number,quiet:boolean){
  const v=f.basin?.journey?.wanderers
  if(!v)return
  const clock=quiet?0:time
  const q=v.crown,queen=q?.raised!==undefined&&q.fallen===undefined
  if(q?.standard&&visibility(f,0,q.standard)===2)royal(g,q.standard,clock)
  if(queen)for(const i of [q.home,q.other]){
    const t=f.basin!.frontier!.towns[i]
    if(visibility(f,0,t)===2)royal(g,{x:t.x-139,y:t.y+118},clock)
  }
  for(const p of v.ports)if(p.raised!==undefined&&visibility(f,0,p)===2)stockade(g,p,clock,f.tick)
  if(q?.monument&&visibility(f,0,q.monument)===2)monument(g,q.monument,!queen)
  for(const m of v.marches){
    if(visibility(f,0,m)!==2)continue
    house(g,m,clock,f.tick)
    if(!m.ruined&&dist2(m,f.heroes[0])<500**2)
      label(g,m,188,m.founder==='Yara'?say('Free March','自由边城'):say('Order of the Last Shield','坚盾骑士团'),cream)
  }
  for(const p of v.parties){
    if(!p.hp||visibility(f,0,p)!==2)continue
    const beast=p.name==='Yara'
    for(const s of p.escort)if(s.hp&&visibility(f,0,s)===2)mount(g,s,beast,false,clock,f.tick)
    mount(g,p,beast,true,clock,f.tick)
    if(!quiet)effect(g,p,clock,f.tick)
    const c=p.pact===undefined?gold:mint
    const regent=queen&&beast
    if(regent){
      const rise=f.tick-q.raised!
      crown(g,p.x,p.y*TILT-57-(quiet?0:Math.max(0,104-rise*1.65)))
      if(!quiet&&rise<137)for(let i=0;i<17;i++)
        spark(g,p.x+sin(i*2.4+rise*.023)*(rise*.82),p.y*TILT-38+cos(i*2.4+rise*.023)*rise*.65,i%2?gold:mint,4)
    }
    label(g,p,regent?95:beast?78:99,(p.pact!==undefined?'◆  ':'')+(regent?say('Queen Yara','狼后雅拉'):name(p)),c)
    if(p.hp<p.hpMax){
      const dy=regent?91:beast?74:95
      rect(g,ink,p.x-27,p.y*TILT-dy,54,6)
      rect(g,c,p.x-25,p.y*TILT-dy+2,50*p.hp/p.hpMax,2)
    }
  }
}
