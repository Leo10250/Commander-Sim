import { TILT, dist2, type Frame, type Vec } from '../game/model'
import { schoolScale } from './starNetworkCamera'
import { visibility } from '../game/vision'
import { answered, wolfHealth, type WolfLodge } from '../game/wolfCrown'
import { npc, townLivery, type NpcPalette } from './npcArt'
import { companyPaint, garrisonDye } from './companyArt'
import { person } from './frontierPeople'
import { gait } from './fieldPose'
import { say } from '../i18n'
import { canvas, stamp, oval, rect, type Brush } from './art'

const ink='#20182b',bark='#64323a',log='#9e5034',grain='#f29948',gold='#ffbe38',cream='#fff6ce'
const leaf='#459666',pine='#1e4e50',shade='#26344a',silver='#bdd6dc',mint='#97ebaa'
const {sin,cos,PI}=Math
const line=(g:Brush,c:string,x:number,y:number,dx:number,dy:number,w=1)=>{
  const n=Math.max(Math.abs(dx),Math.abs(dy),1)
  for(let i=0;i<=n;i++)rect(g,c,x+dx*i/n,y+dy*i/n,w,w)
}
const cache=new Map<number,HTMLCanvasElement>()
function pineTree(g:Brush,x:number,y:number,n:number){
  g.save()
  g.translate(x,y);g.scale(n,n)
  rect(g,bark,-2,-16,5,16)
  rect(g,grain,-1,-15,1,14)
  for(let i=0;i<3;i++){
    const w=13-i*3,v=-9-i*9
    for(let k=w-1;k>=0;k--){
      const len=2*(w-k)+1,yy=v-k*1.5
      rect(g,shade,-w+k,yy,len,5)
      rect(g,pine,-w+k,yy,len-1,3)
      rect(g,leaf,-w+k,yy,w-k,2)
      if(k%3===2)rect(g,mint,-w+k,yy,2,1)
    }
  }
  g.restore()
}
function post(g:Brush,x:number,y:number,n:number){
  rect(g,ink,x-3,y-n,7,n)
  rect(g,log,x-2,y-n+1,5,n-2)
  rect(g,grain,x-2,y-n+1,1,n-3)
  rect(g,ink,x-3,y-n+3,7,3)
  rect(g,gold,x-2,y-n+4,5,1)
  rect(g,bark,x-3,y-5,7,4)
}
function lodge(level:number){
  if(cache.has(level))return cache.get(level)!
  const g=canvas(146,117)
  g.translate(73,87)
  const box=(x:number,y:number,w:number,h:number,c:string)=>rect(g,c,x,y,w,h)
  // Alder clearing, split-rail kennels, and a pair of little satellite dens.
  oval(g,'#32243874',0,-5,64,23)
  oval(g,'#967042',0,-3,59,19)
  oval(g,'#c7874e',-5,-2,49,17)
  for(let i=0;i<66;i++){
    const a=i*2.4,r=1-i/100
    const x=cos(a)*r*68,y=sin(a)*r*24
    box(x,y,i%3+1,1,i%2?'#ffbd6599':'#57283866')
    if(i%4===0&&r>.54){
      oval(g,pine,x,y,5,3)
      oval(g,leaf,x-1,y-1,4,2)
      box(x-2,y-3,2,1,mint)
    }
  }
  for(const d of [-1,1]){
    g.save();g.scale(d,1)
    pineTree(g,31,-17,1.22)
    pineTree(g,47,-11,.91)
    pineTree(g,56,-7,.61)
    box(21,-17,37,4,ink)
    box(22,-16,35,2,grain)
    for(let i=0;i<5;i++)post(g,23+8*i,-5,15)
    if(level>=2||d===-1){
      box(24,-18,22,18,ink)
      box(25,-17,20,15,log)
      box(30,-10,9,10,ink)
      box(31,-12,7,3,ink)
      for(let i=0;i<13;i++){
        box(21+i,-13-i,27-2*i,3,ink)
        box(22+i,-15-i,25-2*i,2,i%3?pine:leaf)
      }
      box(24,-17,5,1,mint)
      box(28,-20,3,1,mint)
      oval(g,ink,44,0,5,2)
      oval(g,gold,44,-1,3,1)
    }
    g.restore()
  }
  // Log walls and a tall, moss-shingled gate carved as a wolf's jaws.
  box(-25,-37,51,35,ink)
  for(let i=0;i<8;i++){
    box(-24,-35+i*4,49,3,i%2?bark:log)
    box(-24,-35+i*4,48,1,grain)
  }
  box(-10,-22,21,22,ink)
  box(-8,-19,17,19,'#3e2235')
  for(let i=0;i<3;i++)box(-8-i*2,-4+i*2,17+i*4,2,i%2?bark:grain)
  for(const d of [-1,1]){
    g.save();g.scale(d,1)
    post(g,11,0,29);post(g,23,-2,32)
    box(14,-20,6,12,ink);box(15,-18,4,8,'#ff8732');box(15,-18,4,5,cream)
    box(14,-15,6,1,bark);box(17,-18,1,7,bark)
    g.restore()
  }
  for(let i=35;i>=0;i--){
    const w=31-Math.floor(i*.86)
    box(-w-1,-27-i,w*2+3,5,ink)
    box(-w,-28-i,w*2+1,3,shade)
    box(-w+1,-29-i,w*2-1,2,i%6<2?shade:i%6<4?pine:leaf)
    if(i%6===4)box(1-w,-29-i,w-2,1,'#81c765')
    if(i%6===5)for(let k=3-w;k<w;k+=6)box(k,-29-i,1,3,pine)
  }
  for(const d of [-1,1]){
    g.save();g.scale(d,1)
    line(g,ink,-9,-74,40,48,5)
    line(g,log,-8,-73,40,48,3)
    line(g,grain,-7,-73,40,48)
    for(let j=0;j<5;j++)box(5+j*6,-59+j*7,4,3,j%2?bark:gold)
    // Sweep of the great white antlers.
    if(level>=2){
      line(g,ink,0,-59,14,-4,4)
      line(g,cream,1,-58,14,-4,2)
      for(let j=0;j<3;j++){
        const x=10+j*4,y=-59-j*2
        line(g,ink,x,y,2,-7,3);line(g,cream,x+1,y,2,-7)
      }
    }
    g.restore()
  }
  g.save();g.scale(2,2)
  stamp(g,[
    '.##.........##.','.#w#.......#w#.','.#sw#######ws#.','.#skwwwwwwwks#.',
    '.#swwwwwwwwws#.','#ssmwwwwwwwmss#','#ssskwwwwwksss#','.#swgkwwwkgws#.',
    '..#sskwwwkss#..','...#wwkkkww#...','...#wwkkkww#...','...#w#sss#w#...',
    '...#w#####w#...','....#.....#....'
  ],-7.5,-23,{'#':ink,k:ink,g:gold,w:cream,m:silver,s:'#5c7493'})
  g.restore()
  for(let i=0;i<2;i++){
    box(-52+i*4,8+i*5,28,4,ink);box(-51+i*4,9+i*5,26,1,grain)
    for(let k=0;k<3;k++)post(g,-50+k*10+i*5,16+i*5,10)
  }
  if(level>=2){
    post(g,47,10,38)
    box(34,-28,23,4,ink);box(35,-27,21,2,grain)
    box(36,-24,1,9,ink)
    box(33,9,13,5,ink);box(34,10,11,3,bark)
    box(35,6,9,4,shade);box(32,4,16,4,ink);box(32,5,15,1,silver)
  }
  cache.set(level,g.canvas)
  return g.canvas
}
function bell(g:Brush,x:number,y:number,a:number){
  g.save();g.translate(x,y);g.rotate(a)
  stamp(g,[
    '....k....','...kgk...','..kwggk..','..kwggk..','.kwgggbk.','kgggggggk',
    'kbbbbbbbk','.kkkgkkk.','....k....'
  ],-4,0,{k:ink,b:bark,g:gold,w:cream})
  g.restore()
}
function visible(g:Brush,p:Vec,r=230){
  const m=g.getTransform(),x=p.x*m.a+m.e,y=p.y*TILT*m.d+m.f,w=Math.abs(m.a)*r
  return x>=-w&&y>=-w&&x<=g.canvas.width+w&&y<=g.canvas.height+w
}
function peal(g:Brush,age:number,x:number,y:number){
  if(age<0||age>62)return
  for(let i=0;i<2;i++){
    const r=age-i*18
    if(r<0)continue
    for(const d of [-1,1])for(let k=-5;k<=5;k++){
      const a=k*.15
      rect(g,k%2?cream:gold,x+d*cos(a)*r,y+sin(a)*r,1,2)
    }
  }
}
export function wolfGround(g:Brush,f:Frame,time:number,quiet:boolean){
  const v=f.basin?.journey?.heart
  if(!v)return
  const t=quiet?0:time
  for(const l of v.wolves.lodges){
    if(!visible(g,l,680)||visibility(f,0,l)!==2)continue
    const h=v.homes.find(m=>m.town===l.town&&m.kind==='wolfRider')
    if(!h)continue
    const dx=l.trail.x-l.x,dy=(l.trail.y-l.y)*TILT
    const len=Math.max(1,Math.hypot(dx,dy))
    // Pairs of toe marks between the kennels and the woodland bell.
    for(let i=0;i<len;i+=29){
      const s=i%2?6:-6,x=l.x+(dx*i-dy*s)/len,y=l.y*TILT+(dy*i+dx*s)/len
      oval(g,'#dfac6a59',x,y,14,8)
      oval(g,'#623b3393',x,y,4,3)
      for(const k of [-1,0,1])rect(g,'#5d342c99',x+(dx*5-dy*k*3)/len,y+(dy*5+dx*k*3)/len,2,2)
    }
    if(visibility(f,0,l.trail)===2){
      g.save();g.translate(l.trail.x,l.trail.y*TILT);g.scale(2,2)
      post(g,0,0,28)
      rect(g,ink,-4,-29,19,4);rect(g,grain,-4,-28,18,2)
      bell(g,10,-25,sin(t*.13)*(f.tick-l.bell<110?.7:.12))
      g.restore()
    }
    if(!visible(g,l))continue
    const stage=Math.max(h.level,l.trophies?3:1)
    const age=f.tick-l.bell
    const dye=garrisonDye(f,l.town,l.owner),cloth=companyPaint(dye)
    const palette=townLivery(f,l.town,l.owner)
    const scale=schoolScale(f,l.town)
    g.save();g.translate(Math.round(l.x),Math.round(l.y*TILT));g.scale(scale,scale)
    g.drawImage(lodge(stage),-73,-87)
    if(l.royal)stamp(g,[
      '....k....','k..kgk..k','kgkkwkkgk','kgggwgggk','.kkkkkkk.','.kggwggk.','.kkkkkkk.'
    ],-4,-52,{k:ink,g:gold,w:cream})
    for(const d of [-1,1]){
      bell(g,d*25,-26,sin(t*.14)*(age<110?.7:.1))
      const cloak=dye==='shared'&&d>0?cloth.light:cloth.base
      for(let i=0;i<7;i++){
        const v=sin(t*.07-i*.6)
        rect(g,cloak,28*d,-22+i,4+v,1)
      }
    }
    if(!quiet)peal(g,age,0,-34)
    // Youngsters tumble after their keeper in the yard. At the other
    // end of the paddock, the smith makes barding as steel arrives.
    const a=t*.028
    // Compensate for the lodge's architectural scale.
    npc(g,'hunter',{x:Math.round(-32+10*cos(a)),y:3,dir:sin(a)>0?PI:0,
      moving:Math.abs(sin(a))>.12,quiet,time:t,seed:l.town,palette,scale:.5})
    for(let i=0;i<3;i++){
      const b=a+i*1.85
      g.save();g.translate(Math.round(-23+16*cos(b)),Math.round(8+4*sin(b)))
      npc(g,'wolf',{x:0,y:0,dir:sin(b)>0?PI:0,moving:true,quiet,time:t,seed:l.town+i,
        palette,pack:{coat:i===0?'snow':i===1?'russet':'silver',mail:false},scale:.28})
      g.restore()
    }
    if(stage>=2){
      bell(g,36,-17,sin(t*.057)*.1)
      const hot=f.tick-l.hammer<160
      g.save()
      g.translate(28,9);g.scale(.5,.5)
      person(g,'smith',hot&&!quiet?'work':'idle',gait('builder',l.town,t*1000/60,hot,quiet))
      g.restore()
      if(hot&&!quiet)for(let k=0;k<7;k++){
        const u=((t+5*k)%24)/24
        rect(g,k%2?gold:cream,37+9*u*sin(k*2.4),3-16*u+9*u*u,1,2)
      }
    }
    if(l.trophies){
      post(g,-49,0,26)
      stamp(g,skull,-58,-38,bone)
    }
    if(!quiet&&f.tick-l.homecoming<154){
      for(let i=0;i<21;i++){
        const u=((f.tick-l.homecoming)/100+i/21)%1
        rect(g,i%3?gold:cream,58*sin(i*2.4+u),-u*85,2,3)
      }
    }
    g.restore()
  }
}
const skull=[
  '.kk...........kk.','.kwk..kkkkk..kwk.','.kswkkwwwwwkkwsk.',
  '..kswwwwwwwwwsk..','...kkwwwwwwwkk...','....kwkkwkkwk....',
  '....kwkkwkkwk....','.....kswkwwk.....','.....kwswswk.....',
  '......kkkkk......'
]
const bone={k:ink,w:cream,s:'#d89051'}
function runner(g:Brush,l:WolfLodge,i:number,t:number,tick:number,quiet:boolean,hero:Vec,palette:NpcPalette){
  const u=l.pack[i],age=tick-u.bite
  const attack=!quiet&&u.hp&&age>=0&&age<16
  const leap=attack?sin(age*PI/16):0
  const sprint=l.royal&&answered(l,tick)
  const carry=l.duty==='return'&&i===l.pack.findIndex(v=>v.hp)
  g.save()
  g.translate(Math.round(u.x),Math.round(u.y*TILT))
  if(Math.abs(u.x-hero.x)<27&&Math.abs(u.y-hero.y)<38)g.globalAlpha*=.38
  if(cos(u.dir)<0)g.scale(-1,1)
  if(u.moving&&!quiet&&!u.pine&&u.hp)for(let j=0;j<3;j++){
    const a=(t+j*9)%25/25
    if(sprint)rect(g,j===1?cream:gold,-19-23*a,-7-j*4+2*sin(a*6+i),11-9*a,1)
    else rect(g,'#f4ca8976',-9-14*a,-6*a,3,1)
  }
  if(!u.hp){
    g.globalAlpha*=Math.max(0,1-(tick-u.hurt)/58)
    g.rotate(-.3)
  }
  const pose=!u.hp?'recoil':attack?(age<8?'cut':'follow'):!quiet&&tick-u.hurt<6?'recoil':undefined
  npc(g,i?'wolf':'wolfRider',{x:Math.round(leap*5),y:-Math.round(leap*5),dir:0,
    moving:u.moving&&!!u.hp,time:t,seed:l.town*13+i,quiet,pose,palette,
    pack:{coat:!i&&l.trophies?'snow':i%3===1?'russet':'silver',mail:u.mail}})
  if(carry)stamp(g,skull,-24,i?-24:-26,bone)
  if(leap>.15)for(const k of [-1,1])for(let j=0;j<3;j++)
    line(g,j===0?gold:cream,20+j*3,-14-k*7,2*k,k*5)
  if(!quiet&&i===0)peal(g,tick-l.bell,6,-25)
  g.restore()
  if(u.hp&&u.hp<wolfHealth(i)){
    const x=Math.round(u.x),y=Math.round(u.y*TILT)-(i?34:45)
    rect(g,ink,x-16,y,32,5)
    rect(g,l.owner===1?'#ff6454':mint,x-15,y+1,Math.max(1,Math.floor(30*u.hp/wolfHealth(i))),3)
  }
}
export function wolfPaint(g:Brush,f:Frame,time:number,quiet:boolean){
  const v=f.basin?.journey?.heart
  if(!v)return
  for(const l of v.wolves.lodges){
    const palette=townLivery(f,l.town,l.owner)
    for(let i=l.pack.length-1;i>=0;i--){
      const u=l.pack[i]
      if(!u.hp&&f.tick-u.hurt>58||!visible(g,u,100)||visibility(f,0,u)!==2)continue
      runner(g,l,i,quiet?0:time,f.tick,quiet,f.heroes[0],palette)
    }
  }
}
export function wolfNames(f:Frame,name:(p:Vec,text:string,color:string,height:number)=>void){
  const v=f.basin!.journey!.heart!
  for(const l of v.wolves.lodges){
    const u=l.pack[0]
    if(!u?.hp||dist2(u,f.heroes[0])>465**2||visibility(f,0,u)!==2)continue
    const home=v.homes.find(h=>h.town===l.town&&h.kind==='wolfRider')
    if(home)name(u,home.name,l.owner===1?'#ff9f8b':l.trophies?gold:mint,l.owner===1||f.tick-u.hurt<125?51:44)
  }
}
export function wolfHint(f:Frame):string[]|undefined{
  const v=f.basin?.journey?.heart,h=f.heroes[0]
  if(!v)return
  let summoned=0
  for(const l of v.wolves.lodges)if(l.royal&&f.tick-l.called<145)
    for(const u of l.pack)if(u.hp)summoned++
  if(summoned)return [say('The royal hunt','王家围猎'),
    say(summoned+(summoned===1?' wolf answers':' wolves answer')+' your horn',summoned+' 匹狼响应号角')]
  for(const l of v.wolves.lodges){
    const home=v.homes.find(m=>m.town===l.town&&m.kind==='wolfRider')
    if(!home||!visibility(f,0,l))continue
    const close=dist2(l,h)<212**2
    if(!close&&!l.pack.some(u=>u.hp&&dist2(u,h)<200**2))continue
    const name=home.name+' · '+(l.trophies?say('White Wolf Lodge','白狼猎屋'):say('Hunting lodge','猎狼小屋'))
    if(l.duty==='feast')return [name,l.rider===l.homecoming?
      say('+1 rider · R   Call the white wolf','狼骑兵 +1 · R   召唤白狼'):say('The hunters return · The white wolf leads','猎队凯旋 · 白狼领队')]
    if(l.duty==='rally')return [name,say('The pack answers your horn','狼群响应了你的号角')]
    if(l.duty==='hunt')return [name,say('The Great Hunt · Fight beside the pack','大狩猎 · 与狼群并肩作战')]
    if(l.duty==='return')return [name,say('Escort the trophy home','护送战利品回家')]
    if(l.duty==='ambush'&&l.pack.some(u=>u.pine))return [name,say('The wolves cross the fallen pine','狼群正越过倒木')]
    if(home.trained!==undefined&&f.tick-home.trained<280)continue
    if(l.owner===1)return [name,say('Enemy patrol · Parry their leap','敌方巡逻队 · 格挡扑击')]
    if(l.royal&&f.basin!.teams[0].horn>=100&&dist2(l,h)<=3000**2&&l.pack.some(u=>u.hp))
      return [name,say('R   Call the hunting packs','R   召集猎狼群')]
    if(l.duty==='escort')return [name,say('Guarding a caravan','护送商队中')]
    if(close)return [name,l.pack.some(u=>u.mail)?say('Steel barding · The pack patrols','钢制护甲 · 狼群巡逻'):say('Import steel to armor the pack','运入钢铁为狼群配甲')]
  }
}
