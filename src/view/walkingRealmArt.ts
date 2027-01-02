import { chainHP, type WalkingView } from '../game/walkingRealm'
import { TILT, clamp, dist2, type Frame, type Side, type Vec } from '../game/model'
import { visibility } from '../game/vision'
import { canvas, oval, rect, stamp, type Brush } from './art'
import { npc } from './npcArt'
import { person } from './frontierPeople'
import { gait } from './fieldPose'
import { say } from '../i18n'
import { townName } from './frontierText'
import { citadelTitle, citadelDuty } from './citadelText'
import { localSeat, partnerSeat, playerColor } from './playerColors'
import { citadelLayout } from './citadelLayout'

const {cos,sin,PI,round}=Math,tau=2*PI
const ink='#13152c',shade='#262640',ash='#3d425b',stone='#626983',light='#9ea7b6',snow='#e5ead6'
const iron='#67363d',copper='#c46b3e',brass='#ffa845',gold='#ffe17b',white='#fffdc5'
const leaf='#395a45',moss='#6f9640',lime='#c2e65b'
const sat=(t:number)=>clamp(t,0,1)
const scale=1.58
const foot=153
type Style=WalkingView['culture']
type Cue=WalkingView['cues'][number]
const tincture:Record<Style,string[]>={
  stone:['#193456','#2662b4','#49a8f0','#8efcf6'],forge:['#562951','#a64649','#fe6e37','#ffd15e'],
  orchard:['#175052','#329055','#92d652','#fff7b3'],orc:['#3c2046','#713363','#ce4770','#d1ff49'],
  machine:['#193950','#266986','#59dad7','#e2ffff'],dragon:['#5e2735','#b32d38','#ed6629','#ffeb6e'],
  spirit:['#34204e','#69418a','#b57dff','#78ffcd'],raider:['#53203d','#9b2045','#ee4348','#ffc470']
}
const enemy=['#68203c','#a0203c','#ff443d','#ffce58']
// The upper town wears the crew's colours. The pennants, armour, visor
// and shield always show the giant's allegiance, even with a raider crew.
const banners=[0,1].map(seat=>{
  const c=playerColor(seat)
  return [c.dark,c.base,c.light,c.ink]
})
const herald=(v:WalkingView,seat?:Side)=>!v.ally?enemy:seat===undefined?tincture.stone:banners[seat]
function crest(g:Brush,ally:boolean,seat?:Side){
  const p=!ally?enemy:seat===undefined?tincture.stone:banners[seat]
  rect(g,ink,-10,-10,21,16)
  rect(g,p[3],-9,-9,19,14)
  rect(g,p[1],-8,-8,17,13)
  rect(g,p[0],-7,-7,15,11)
  for(let i=0;i<6;i++){
    rect(g,ink,-10+i*2,6+i,21-i*4,1)
    rect(g,p[3],-9+i*2,5+i,19-i*4,1)
    if(i<4)rect(g,p[1],-7+i*2,5+i,15-i*4,1)
  }
  stamp(g,ally?[
    'ww..ww..ww','ww..ww..ww','wwwwwwwwww','wwwwwwwwww','.wwwwwwww.',
    '.www..www.','.www..www.','.www..www.','.www..www.'
  ]:[
    '...wwww...','..ww..ww..','..ww..ww..','.wwwwwwww.','.www..www.',
    '.www..www.','.www..www.','.wwwwwwww.','.wwwwwwww.'
  ],-5,-5,{w:white})
}
function rod(g:Brush,color:string,width:number,x:number,y:number,u:number,v:number){
  const n=Math.max(1,Math.ceil(Math.max(Math.abs(u-x),Math.abs(v-y))))
  for(let j=0;j<=n;j++)rect(g,color,x+(u-x)*j/n-Math.floor(width/2),y+(v-y)*j/n-Math.floor(width/2),width,width)
}
// Chamfered stones and blocky shadows keep the moving limbs in the same
// pixel grid as the tiny people above them, including at intermediate poses.
function slab(g:Brush,x:number,y:number,w:number,h:number,c=stone,l=light,s=ash){
  const b=(a:number,d:number,t:number,r:number,col:string)=>rect(g,col,x+a,y+d,t,r)
  b(1,-1,w-2,h+2,ink);b(-1,1,w+2,h-2,ink);b(0,0,w,h,ink)
  b(1,0,w-2,h,s);b(0,1,w,h-2,s)
  b(1,0,w-4,h-3,c);b(0,1,w-5,h-4,c)
  b(1,0,w-3,1,l);b(0,1,2,h-4,l)
  b(w-3,1,1,h-3,c)
}
function glint(g:Brush,x:number,y:number,c:string,a=2){
  rect(g,c,x-a,y,a*2+1,1);rect(g,c,x,y-a,1,a*2+1)
  rect(g,white,x,y,1,1)
}
function boulder(g:Brush,x:number,y:number,r:number){
  oval(g,ink,x,y,r+1,r*.86+1)
  oval(g,ash,x,y,r,r*.86)
  oval(g,stone,x-r*.19,y-r*.17,r*.76,r*.67)
  oval(g,light,x-r*.38,y-r*.47,r*.43,r*.25)
  rect(g,ash,x,y-r*.4,1,r*.7);rect(g,ash,x+1,y-r*.4,2,1)
  rect(g,snow,x-r*.65,y-r*.54,3,1)
}
function canopy(g:Brush,x:number,y:number,m:number){
  rect(g,iron,x-2,y,4,12*m)
  rect(g,copper,x-1,y,1,10*m)
  for(const [u,v,r] of [[0,0,9],[-6,-2,5],[5,-1,6],[0,-6,6]]){
    const c=x+u*m,d=y+v*m
    oval(g,ink,c,d,r*m+1,r*.71*m+1)
    oval(g,leaf,c,d,r*m,r*.71*m)
    oval(g,moss,c-1,d-r*.22*m,r*.86*m,r*.53*m)
    oval(g,lime,c-2,d-r*.48*m,r*.48*m,r*.25*m)
    rect(g,white,c+1,d-1,1,2)
  }
}
function pennant(g:Brush,x:number,y:number,p:string[],phase:number,tall=false){
  const h=tall?18:13,len=tall?16:12
  rect(g,ink,x-1,y-h,3,h+1);rect(g,brass,x,y-h,1,h);glint(g,x,y-h,gold,1)
  for(let i=0;i<len;i++){
    const u=x+1+i,d=y-h+2+round(sin(phase+i*.33)*1.35),height=(tall?9:7)-(i>len-5?i%4:0)
    rect(g,ink,u,d-1,1,height+2);rect(g,p[1],u,d,1,height)
    rect(g,p[2],u,d,1,2)
    if(i===5||i===6)rect(g,gold,u,d+2,1,4)
  }
}
function mason(g:Brush,x:number,y:number,style:Style,p:string[],phase:number,j:number,seat?:Side){
  const side=j!==0,w=side?17:22,h=side?18:27
  g.save();g.translate(x,y)
  slab(g,-w/2,-h,w,h,ash,light,shade)
  for(let u=-w/2+3;u<w/2-2;u+=6){
    rect(g,ink,u,-h+4,4,8);rect(g,brass,u+1,-h+5,2,6);rect(g,white,u+1,-h+5,2,3)
    if(!side)rect(g,p[2],u+1,-9,2,5)
  }
  rect(g,ink,-w/2-2,-h-3,w+4,6)
  rect(g,copper,-w/2-1,-h-2,w+2,3)
  rect(g,gold,-w/2-1,-h-2,w+2,1)
  if(style==='forge'||style==='machine'){
    for(let i=-1;i<=1;i+=2){
      const t=-h-10-i*j*3
      slab(g,i*4-3,t,7,-h-t,p[1],p[2],p[0])
      rect(g,ink,i*4-5,t-3,10,4);rect(g,brass,i*4-4,t-2,8,2)
      for(let q=0;q<5;q++){
        const d=(q/5+phase*.14)%1
        rect(g,(q%2?p[3]:snow)+'c3',i*4+d*d*8,t-3-d*12,2,2)
      }
    }
  }else if(style==='orc'||style==='raider'){
    for(const i of [-1,0,1]){
      const u=i*7
      rod(g,ink,5,u,-h-1,u+i*6,-h-10)
      rod(g,i?white:p[2],3,u,-h-1,u+i*6,-h-10)
    }
    stamp(g,['..kkkkk..','.kwwwwwk.','kwwwwwwwk','kwkkwkkwk','kwkkwkkwk','.kwwwwwk.','..kwkwk..','..kwkwk..'],-4,-h-3,{k:ink,w:style==='orc'?lime:snow})
  }else if(style==='orchard'){
    canopy(g,0,-h-10,side?.78:1)
    rect(g,white,-1,-h+2,3,9);rect(g,white,-4,-h+5,9,3)
  }else{
    const n=side?9:12
    for(let i=0;i<n;i++){
      const r=round((n-i)*(n-i)/n*.92)+1
      rect(g,ink,-r-1,-h-3-i,r*2+3,2)
      rect(g,p[0],-r,-h-3-i,r*2+1,1)
      rect(g,p[1],-r,-h-3-i,r+1,1)
      rect(g,p[2],-r,-h-3-i,2,1)
      if(i%5===0)rect(g,brass,-r,-h-3-i,2*r,1)
    }
    if(style==='dragon')for(const d of [-1,1]){
      rod(g,ink,4,d*4,-h-5,d*14,-h-12)
      rod(g,gold,2,d*4,-h-5,d*14,-h-12)
    }
    glint(g,0,-h-3-n,p[3],2)
    if(style==='spirit')for(let i=0;i<6;i++){
      const d=i*1.74+phase
      rect(g,p[3],cos(d)*9,-h-11+sin(d)*5,2,2)
    }
  }
  const flag=p===enemy?enemy:seat===undefined?tincture.stone:banners[seat]
  if(!side)pennant(g,0,-h-12,flag,phase,true)
  else pennant(g,round(j*7),-h-3,flag,phase)
  g.restore()
}
type DeckRole=WalkingView['crew'][number]['kind']|'hero'|'partner'|'child'
function crewman(g:Brush,x:number,y:number,p:string[],role:DeckRole,tick:number,seed:number,firing=false,boarding=false,seat?:Side){
  g.save()
  g.translate(round(x),round(y))
  const moving=boarding&&tick!==0
  if(role==='child'){
    // Families are miniatures once housed in the shoulder cottages.
    if(!boarding)g.scale(.32,.32)
    person(g,p===tincture.orc?'orc':seed%2?'porter':'grocer',moving?'walk':'idle',
      gait('builder',seed,tick*1000/60,moving,!tick))
  }else{
    // Leave mounts on the road. Deck hands retain their weapons and livery.
    const pilot=role==='hero'||role==='partner'
    const soldier=pilot||role==='graveKnight'?'knight':role==='outrider'?'rifle':role
    const scale=boarding?1:pilot?.69:.53
    npc(g,soldier,{x:0,y:0,dir:0,time:tick,moving,seed,quiet:!tick,scale,
      palette:p===enemy?'red':seat!==undefined?seat?'guest':'host':role==='graveKnight'?'plum':'blue',pose:firing?'cut':undefined})
    if(firing)glint(g,10,-7,white)
    if(pilot){
      const top=boarding?-32:-22
      const color=seat===undefined?gold:playerColor(seat).base
      stamp(g,['k..k..k','kgkwkgk','kggwggk','.kkkkk.'],-3,top,{k:ink,g:color,w:white})
      for(let i=0;i<4;i++)rect(g,color,i-3,top-6+i,7-i*2,1)
    }
  }
  g.restore()
}
function deck(g:Brush,v:WalkingView|undefined,p:string[],a:number,tick:number,drop:number,seat?:Side){
  const style=v?.culture??'stone'
  for(const j of [-1,1,0]){
    const u=j*31
    const collapse=Math.round(drop*drop*(j?39:65))
    if(j===0 && style==='orchard')canopy(g,u,28+collapse,.84)
    if(!j||v?.crew[j+1]?.hp!==0)mason(g,u+round(drop*j*17),64-(j?0:4)+collapse,style,p,a+j,j,seat)
    else for(let k=0;k<5;k++)boulder(g,u-11+k*5,63-k%2*5,5)
  }
  for(const s of [-1,1]){
    if(style==='orchard' || style==='stone')canopy(g,s*44,58,.47)
    if(style==='forge'||style==='machine'){
      rod(g,ink,6,35*s,64,55*s,58);rod(g,light,3,35*s,63,55*s,57)
      slab(g,53*s-3,54,6,7,ash,light)
    }
  }
  slab(g,-52,63,104,10,ash,light,shade)
  rect(g,brass,-51,67,102,2)
  for(let i=0;i<7;i++){
    const x=(i-3)*13
    const n=v?.crew[i]
    if(n?.hp || !v?.crew.length)crewman(g,x,66,p,n?.kind??'archer',a?tick:0,i,n?.fired!==undefined && tick-n.fired<18,false,seat)
  }
  const boarded=v?.pilot??-1000
  if((v?.aboard||v?.partnerAboard) && tick-boarded>33)
    crewman(g,0,56,p,v.partnerAboard?'partner':'hero',a?tick:0,8,false,false,seat)
  // With each household the two shoulders grow a little farther out.
  // The new roofs keep the colours of the town that sent the families.
  if(v?.families && tick-v.families.boarding>=38){
    const q=v.families,colors=tincture[q.culture]
    const n=Math.min(4,Math.ceil(q.load/7))
    for(let i=0;i<n;i++){
      const side=i%2?1:-1,x=side*(52+(i>>1)*15),y=58+(i>>1)*4
      rod(g,ink,4,x,y,side*35,73)
      rod(g,copper,2,x,y,side*35,72)
      slab(g,x-9,y,18,4,copper,brass,iron)
      stamp(g,[
        '.......k.......','......kgk......','.....kgwgk..kk.','....kgttrgkkdk.',
        '...kgtrrrrgkdk.','..kgtrrrdrrgkk.','.kgtrrrrddrrgk.','kgggggggggggggk',
        '.kdmmdmmmdmmdk.','.kdgwdddddgwdk.','.kgggddkddgggk.','.kdddddkkddddk.',
        '.kdddddkkddddk.','.kkkkkkkkkkkkk.'
      ],x-7,y-14,{k:ink,g:brass,w:white,t:colors[3],r:colors[2],d:colors[1],m:snow})
      if(i===0)pennant(g,x-5,y-11,colors,a)
      crewman(g,x+side*6,y-1,colors,'child',a?tick:0,i)
    }
    for(let j=0;j<Math.min(6,q.load);j++)crewman(g,(j-2.5)*6,60,colors,'child',a?tick:0,j)
  }
  for(let i=-46;i<=46;i+=9){
    slab(g,i-3,63,7,6,stone,light,ash)
  }
  for(const x of [-36,0,36]){
    rect(g,ink,x-5,68,11,12);rect(g,p[1],x-4,68,9,11)
    for(let i=0;i<5;i++)rect(g,p[1],x-4+i,79+i,9-i*2,1)
    glint(g,x,74,gold)
  }
}
function boot(g:Brush,x:number,y:number,d:number,p:string[],chained:boolean,phase:number){
  g.save();g.translate(round(x),round(y))
  rod(g,ink,20,0,-5,-d*4,-28)
  rod(g,ash,16,0,-5,-d*4,-28)
  slab(g,-9,-29,19,16,stone,light)
  slab(g,-10,-14,22,11,p[1],p[2],p[0])
  slab(g,-12,-6,26,9)
  for(let i=0;i<3;i++)slab(g,-10+i*8,0,6,6,ash,light,shade)
  if(chained){
    for(let i=0;i<6;i++){
      const u=(3+i*4)*d,y=-10+round(i*2+sin(phase+i))
      rect(g,ink,u-4,y-3,9,7)
      rect(g,p[2],u-3,y-2,7,5)
      rect(g,iron,u-2,y-1,5,3)
    }
    const glow=round(sin(phase*2)*3)
    oval(g,'#ffac473f',0,-7,25+glow,20+glow)
    oval(g,'#ffbc405e',0,-7,18+glow,14+glow)
    rect(g,ink,-7,-24,14,13);rect(g,gold,-5,-23,10,12);rect(g,ink,-3,-21,6,8)
    slab(g,-10,-16,21,15,copper,gold,iron)
    rect(g,gold,-9,-15,18,11)
    rect(g,ink,-2,-12,5,4);rect(g,iron,-1,-8,3,3)
    glint(g,9*d,-13,white,3+glow)
    glint(g,-10*d,-4,p[3],3-glow)
  }else glint(g,0,-10,p[3],2)
  g.restore()
}
function fist(g:Brush,s:number,up:number,p:string[],broken:boolean,kind?:Cue['kind']){
  g.save();g.scale(s,1)
  const dx=54+round(up*11),dy=123-round(up*58)
  if(!broken){
    rod(g,ink,23,37,94,dx,dy)
    rod(g,shade,17,37,94,dx,dy)
    rod(g,ash,7,34,91,dx-4,dy)
  }
  slab(g,28,79,28,25,stone,light,ash)
  slab(g,34,76,18,14,p[1],p[2],p[0])
  rect(g,gold,34,86,18,2)
  for(let i=0;i<4;i++)rect(g,moss,33+i*4,76,3,i%2?6:3)
  if(broken){
    // A broken forearm leaves two jagged edges instead of the gauntlet.
    rect(g,ink,31,101,22,5)
    for(let i=0;i<4;i++)rect(g,i%2?copper:shade,33+i*5,105,4,3+i%3)
    g.restore()
    return
  }
  if(kind==='club'&&up>.05){
    rod(g,ink,8,dx,dy,dx+15,dy-37);rod(g,iron,5,dx,dy,dx+15,dy-37)
    canopy(g,dx+16,dy-38,1.05)
  }
  if(kind==='throw'&&up>.05)boulder(g,dx+3,dy-22,13)
  if(kind==='cast'&&up>.05)glint(g,dx,dy-18,gold,4)
  slab(g,dx-13,dy-19,26,18,ash,copper,shade)
  slab(g,dx-14,dy-14,28,7,brass,gold,iron)
  slab(g,dx-14,dy-6,28,18)
  for(let i=0;i<4;i++)slab(g,dx-13+i*7,dy+4,6,11,stone,light,ash)
  glint(g,dx,dy-2,p[3],3)
  g.restore()
}
function face(g:Brush,p:string[],a:number){
  // Golden brow, split stone beard and one continuous light beneath the visor.
  slab(g,-20,77,40,30,ash,light,shade)
  for(const d of [-1,1]){
    rod(g,ink,6,19*d,84,29*d,77)
    rod(g,brass,4,19*d,84,29*d,77)
    rod(g,gold,2,19*d,82,29*d,76)
    slab(g,d*18-4,83,8,17,iron,brass,shade)
    rect(g,gold,18*d-1,85,2,11)
  }
  for(let i=-2;i<=2;i++){
    const y=99,h=17-Math.abs(i)*4
    slab(g,i*6-3,y,6,h,stone,light,ash)
    if(i%2===0)rect(g,brass,i*6-1,y+h-4,2,3)
  }
  slab(g,-15,82,30,16,shade,stone,ink)
  rect(g,ink,-14,87,28,8)
  for(const d of [-1,1]){
    rod(g,p[2],4,d*4,92,d*12,90)
    rod(g,p[3],2,d*4,91,d*12,89)
    rect(g,white,d*9,89,2,3)
    rod(g,ink,7,d*3,88,d*13,84)
    rod(g,brass,5,d*3,87,d*13,83)
    rod(g,gold,2,d*3,86,d*13,82)
  }
  slab(g,-3,88,6,12,stone,light,ash)
  for(let i=0;i<8;i++){
    const r=4-Math.abs(4-i)
    rect(g,ink,-r-1,79+i,r*2+3,2)
    rect(g,p[3],-r,79+i,r*2+1,1)
  }
  glint(g,0,82,p[3],sin(a)>0?5:2)
}


function citadel(g:Brush,tick:number,v?:WalkingView,quiet=false,seat?:Side){
  const p=v?herald(v,seat):tincture.stone
  const a=quiet?0:tick*.072
  const gait=!quiet && v?.moving && !v.knee?sin(tick*PI/24):0
  const drop=v?.fall===undefined?0:sat((tick-v.fall)/83)
  const knee=v?.knee?sat((tick-v.knee)/19):drop
  const stomp=v?.cues.find(q=>q.kind==='stomp')
  const heave=stomp?sin(sat((tick-stomp.at)/stomp.wind)*PI):0
  g.save()
  g.translate(96,0)
  for(const s of [-1,1]){
    const lift=Math.max(gait*s,0)*7+(s>0?heave*15:0)
    boot(g,s*(26+knee*5),146-lift,s,p,!!v?.legs[s<0?0:1],a)
  }
  g.translate(round(gait*1.6),round(knee*16+heave*3-Math.abs(gait)*3))
  slab(g,-31,89,62,33,ash,stone,shade)
  slab(g,-26,110,52,16,stone,light,ash)
  slab(g,-27,117,54,8,brass,gold,iron)
  for(let j=-3;j<=3;j++)rect(g,iron,j*7-1,120,3,2)
  g.save();g.translate(0,126);crest(g,!!v?.ally,seat);g.restore()
  deck(g,v,v?.ally?tincture[v.culture]:p,a,tick,drop,seat)
  for(const s of [-1,1]){
    const i=s<0?0:1
    const swing=v?.cues.find(c=>c.seat===i && (c.kind==='throw'||c.kind==='club'||c.kind==='cast'))
    const up=swing?sat((tick-swing.at)/swing.wind)*sat(1-(tick-swing.at-swing.wind)/9):0
    fist(g,s,up-gait*s*.086,p,v?.arms[i]===0,swing?.kind)
  }
  face(g,p,a)
  if(v)for(let j=0;j<Math.floor((1-v.hp/v.max)*12);j++){
    const x=(j%2?-1:1)*(11+j*7%24),y=83+(j*19%29)
    rod(g,ink,2,x,y,x-2,y+5)
    rod(g,shade,1,x-2,y+5,x+1,y+9)
    if(!quiet)glint(g,x,y+2+sin(a+j)*4,brass,1)
  }
  g.restore()
}
export function walkingPortrait(tick=0,culture:Style|WalkingView='stone',hostile=false){
  const g=canvas(192,168)
  const v:WalkingView=typeof culture==='string'?{
    x:0,y:0,hp:1,max:1,dir:0,moving:false,ally:!hostile,aboard:false,discovered:true,
    legs:hostile?[chainHP,chainHP]:[0,0],arms:[1,1],culture,tracks:[],breaches:[],refuges:[],crew:[],escorted:0,roaming:false,cues:[],wounds:0
  }:culture
  citadel(g,tick,v)
  return g.canvas
}

export const banner=(c:Style)=>({
  stone:say('Stonekeep','磐石城'),orchard:say('Sky Orchard','天上果园'),forge:say('Ironkeep','铁炉城'),
  machine:say('Gearkeep','机巧城'),orc:say('Bonecrusher','碎骨堡'),raider:say('Red Sails','赤帆堡'),
  dragon:say('Dragonspire','龙焰塔'),spirit:say('Ghost Bell','幽钟城')
})[c]
export function walkingHint(f:Frame):string[]|undefined{
  const v=f.basin?.journey?.walking,h=f.heroes[0]
  if(!v || !v.discovered || !h.hp || h.back || (!v.aboard && dist2(v,h)>359**2))return
  if(!v.hp){
    if(v.fall!==undefined && f.tick-v.fall<84)return [say('The citadel is falling!','巨城倾覆！'),say('Clear the impact zone','逃离倒塌区域')]
    return
  }
  const close=dist2(v,h)<=152**2
  const board=f.basin?.journey?.opening?'F':'4'
  if(!v.ally){
    if(v.knee)return [say('A chain broke!','锁链断了！'),close?board+say('  Take the helm','  登城掌舵'):say('Approach the giant to board','靠近巨人登城')]
    return [citadelTitle(v),say(`Strike a chain at its feet, then board with ${board}`,`击碎脚镣，按 ${board} 登城`)]
  }
  const crew=v.crew.filter(p=>p.hp).length
  const dead=f.basin?.journey?.afterlife,crown=dead?.crown,ranks=dead?.ranks
  const town=v.families && f.basin?.frontier?.towns[v.families.to]
  if(v.partnerOwned && f.basin?.journey?.realms?.mode==='war')return [citadelTitle(v,true),citadelDuty(v,board,true)]
  if(v.families?.waiting)return [say(`${v.families.load} aboard · ${v.families.waiting} waiting`,`已登城 ${v.families.load} 人 · 等候 ${v.families.waiting} 人`),
    v.aboard?(f.basin?.journey?.opening?say('Hold the gate · F  Auto rescue','守住城门 · F  自动救援'):say('Hold the gate · 5  Auto rescue','守住城门 · 5  自动救援')):say('Defend the boarding ramp','保护登城的居民')]
  if(v.partnerOwned)return town?[citadelTitle(v),say('Escort to ','护送至')+townName(town)]:undefined
  const route=town?say(`${v.families!.load} refugees to ${townName(town)}`,`${v.families!.load} 名难民 → ${townName(town)}`):
    v.trail && dist2(v,v.trail)>78**2?say('Approach to take refugees aboard','靠近接应难民'):
    v.saved!==undefined&&f.tick-v.saved<200?say('Families settled','难民已安置'):
    citadelDuty(v,board)
  if(v.aboard){
    const tip=town?say('Follow the arrows to the gates','沿箭头护送至城门'):
      v.trail && dist2(v,v.trail)>78**2?say('Steer toward the arrows','沿箭头前进'):
      v.saved!==undefined&&f.tick-v.saved<200?say('Their refuge repairs the giant','回访庇护所可修复巨人'):
      !v.arms.every(Boolean)?v.culture==='forge'?say('Sound the horn to reforge lost arms','吹响号角，重铸双臂'):
        say('A forge can rebuild lost arms','前往锻炉重铸断臂'):
      v.culture==='spirit' && f.basin?.journey?.opening && !crown?.stage?say('Find and embrace the Eternal Crown first','先找到并接受永恒王冠'):
      v.culture==='spirit' && crown?.path==='mercy'?say('Rest chosen · Recruit another crew in town','已选安息 · 可停靠城镇更换守军'):
      v.culture==='spirit' && crown?.path==='sealed'?say('Disembark to decide the Crown’s fate','下城后决定是否接受永恒王冠'):
      v.culture==='spirit' && ranks && ranks.used>=ranks.limit?say('Army full · Raising needs an open place','兵额已满 · 需空余兵额才能唤魂'):
      v.culture==='spirit' && f.basin?.journey?.opening && crown && crown.cooldown>f.tick?say('Eternal Crown recharging','永恒王冠冷却中'):
      v.culture==='spirit'?say('Sound the horn among graves','在墓地间吹响号角'):
      v.culture==='dragon'?say('Aim the horn at their ranks','朝敌阵吹响号角'):
      crew<7?say('Visit allied towns for new crew','停靠盟城招募守军'):
        say('P then K for the city log','按 P 再按 K 查看城志')
    return [route,tip]
  }
  if(!close){
    if(v.rescued!==undefined && f.tick-v.rescued<320)return [
      say('The city is free','巨城重获自由'),say(`Approach and press ${board} to board`,`靠近后按 ${board} 登城`)]
    return
  }
  return [`${route}  ·  ${crew} ${say('crew','守军')}`,(f.basin?.journey?.opening?say('F Board or ','F 登城或'):say('4 Board   5 ','4 登城   5 '))+
    (v.roaming?say('Recall','召回'):say('Rescue','救援'))]
}

function marker(g:Brush,v:WalkingView,f:Frame,z:number,seat?:Side){
  const {a,e,f:ty}=g.getTransform(),dpr=a/z
  const x=v.x*z+e/dpr,y=v.y*TILT*z+ty/dpr
  if(x<-110*z||x>innerWidth+110*z||y<0||y>innerHeight+245*z)return
  // Don't pin a distant citadel's side quest under the canal tracker.
  if(f.basin?.starAge && (x<0||x>innerWidth))return
  const board=f.basin?.journey?.opening?'F':'4'
  const {cx,cy,width,height}=citadelLayout(x,y,z,f.heroes[0].x*z+e/dpr,innerWidth,innerHeight)
  const mode=f.basin?.journey?.realms?.mode
  const rival=v.partnerOwned && mode==='war'
  const title=citadelTitle(v,rival)+(v.ally?' · '+v.crew.filter(q=>q.hp>0).length+'/7 '+say('crew','守军'):'')
  const dye=seat===undefined?undefined:playerColor(seat)
  const col=dye?.ink??(v.ally?'#8efcf6':'#ffab80')
  g.save()
  g.setTransform(dpr,0,0,dpr,0,0)
  if(Math.abs(cx-x)>width/2){
    const side=Math.sign(cx-x)
    g.beginPath();g.moveTo(cx-side*width/2,cy);g.lineTo(x+side*63*z,y-108*z)
    g.strokeStyle=ink;g.lineWidth=4;g.stroke()
    g.strokeStyle=col;g.lineWidth=2;g.stroke()
  }
  g.translate(round(cx-width/2),round(cy-height/2))
  rect(g,ink,-2,-2,width+4,height+4)
  rect(g,col,0,0,width,height)
  rect(g,v.ally?'#102545':'#421c30',1,1,width-2,height-2)
  rect(g,iron,1,height-5,width-2,4)
  rect(g,dye?.base??col,1,height-5,(width-2)*sat(v.hp/v.max),4)
  g.save();g.translate(18,22);g.scale(1.3,1.3);crest(g,v.ally,seat);g.restore()
  g.textAlign='left';g.textBaseline='middle'
  g.font='800 15px Barlow, "Microsoft YaHei", sans-serif'
  g.fillStyle=col;g.fillText(title,38,13,width-44)
  g.font='700 14px Barlow, "Microsoft YaHei", sans-serif'
  g.fillStyle='#f1f5ff';g.fillText(citadelDuty(v,board,rival),38,31,width-44)
  g.restore()
}

function wave(g:Brush,p:Vec,r:number,color:string,w=2,fill=false){
  if(r<=0)return
  g.beginPath()
  g.ellipse(p.x,p.y*TILT,r,r*TILT,0,0,tau)
  if(fill){
    g.fillStyle=color+'0b'
    g.fill()
  }
  g.lineWidth=w
  g.strokeStyle=color
  g.stroke()
}
function aftershock(g:Brush,p:Vec,r:number,t:number,c:string,quiet:boolean){
  if(t>=1)return
  g.save()
  g.globalAlpha=1-t
  wave(g,p,r*Math.sqrt(t),c,4)
  if(!quiet){
    for(let j=0;j<19;j++){
      const a=j*2.4,x=p.x+cos(a)*r*(t*.67+.28),y=(p.y+sin(a)*r*t)*TILT-sin(t*PI)*(18+j%5*9)
      if(j%3===0)boulder(g,x,y,3+j%5)
      else rect(g,j%2?c:gold,x,y,j%4+3,4)
    }
  }
  g.restore()
}
function signs(g:Brush,v:WalkingView,tick:number,quiet:boolean,seat?:Side){
  const p=herald(v,seat)
  const ramp=v.families?.last!==undefined && v.cues.find(c=>c.kind==='ferry'&&c.passengers&&!c.landing)
  if(ramp&&v.hp){
    const x=v.x+(ramp.from.x<v.x?-1:1)*63,y=v.y*TILT-144
    const u=ramp.from.x,w=ramp.from.y*TILT
    rod(g,ink,16,u,w,x,y);rod(g,iron,12,u,w,x,y)
    for(let i=0;i<=17;i++){
      const t=i/17,a=u+(x-u)*t,b=w+(y-w)*t
      rect(g,copper,a-7,b,15,5);rect(g,brass,a-6,b,13,1)
      if(i%4===0)for(const s of [-1,1])glint(g,a+s*8,b-2,gold,2)
    }
  }
  for(const c of v.cues){
    const n=tick-c.at
    if(n<0 || !c.live)continue
    const {kind,from,to,radius:r,wind,live}=c
    const t=sat((n-wind)/live),aim=sat(n/Math.max(1,wind)),col=c.ally?p[3]:enemy[2]
    const big=kind==='fall'||kind==='club'||kind==='stomp'||kind==='cast'||kind==='throw'
    if(n<wind && big){
      const warn=kind==='fall'?enemy[2]:col
      wave(g,to,r,warn,3,true)
      g.beginPath()
      g.ellipse(to.x,to.y*TILT,r,r*TILT,0,-PI/2,-PI/2+tau*aim)
      g.lineWidth=1.5;g.strokeStyle=white;g.stroke()
      if(kind==='fall'){
        g.beginPath();g.moveTo(from.x,from.y*TILT);g.lineTo(to.x,to.y*TILT)
        g.lineWidth=5;g.strokeStyle=warn;g.stroke()
      }
    }
    if(n>=wind && (kind==='break'||kind==='rise'||kind==='stomp'||kind==='club')){
      aftershock(g,to,r,t,kind==='break'?brass:col,quiet)
      if(kind==='rise')for(let i=0;i<13;i++){
        glint(g,to.x+cos(i*2.4)*72,to.y*TILT-(t*217+17*i)%245,col,3)
      }
    }
    if(kind==='mend'||kind==='bolt'||kind==='flame'||kind==='throw'||kind==='cast'){
      const hand=kind==='throw'||kind==='cast',bolt=kind==='bolt'||kind==='flame'
      if(hand && n<wind)continue
      const f=hand?t:aim
      if(bolt && n>=wind){
        if(kind==='flame')aftershock(g,to,r,t,brass,quiet)
        else glint(g,to.x,to.y*TILT-8,col,4)
        continue
      }
      const u=kind==='mend'?t:f
      const start=from.x+(hand?(c.seat?103:-103):c.seat!==undefined?(c.seat-3)*20:0)
      const x=start+(to.x-start)*u
      const dy=c.ally||hand?142:19
      const end=c.ally || hand?0:116
      const y=(from.y+(to.y-from.y)*u)*TILT-(dy*(1-u)+end*u)-sin(u*PI)*(hand?97:28)
      if(kind==='throw'){
        oval(g,ink+'77',x,(from.y+(to.y-from.y)*u)*TILT,18,6)
        boulder(g,x,y,18)
      }else if(kind==='cast')glint(g,x,y+8,gold,3)
      else if(kind==='mend')glint(g,x,y,'#71ffa2',6)
      else{
        oval(g,kind==='flame'?enemy[2]:ink,x,y,kind==='flame'?7:4,4)
        glint(g,x,y,kind==='flame'?gold:col,4)
      }
    }
    if(kind==='ferry'||kind==='sail'){
      const boarding=kind==='sail'?v.aboard||v.partnerAboard:!c.landing
      const count=kind==='ferry'&&c.seat===undefined?r:1
      const end=boarding?v:to
      for(let i=0;i<count;i++){
        const u=sat(t*1.65-i*.65/count)
        if(u===1||c.passengers&&u===0)continue
        const line=ramp && c.passengers && boarding
        const sidestep=line?(from.x<v.x?-1:1)*63*u:(i%9-(Math.min(9,count)-1)*.5)*11
        const x=from.x+(end.x-from.x)*u+sidestep
        const y=(from.y+(end.y-from.y)*u)*TILT-144*(boarding?u:1-u)-sin(u*PI)*(line?0:32)
        g.save()
        g.translate(round(x),round(y))
        if(end.x<from.x)g.scale(-1,1)
        const role=kind==='sail'?(v.partnerOwned?'partner':'hero'):c.seat===undefined?'child':v.crew[c.seat]?.kind??'archer'
        crewman(g,0,0,c.passengers?tincture[c.passengers]:p,role,quiet?0:tick,i,false,true,seat)
        g.restore()
      }
    }
  }
}
let scratch:Brush|undefined
export function walkingPaint(g:Brush,f:Frame,z:number,time:number,quiet:boolean){
  const v=f.basin?.journey?.walking
  if(!v || visibility(f,0,v)!==2)return
  const seat=f.partner&&v.ally?v.partnerOwned?partnerSeat(f):localSeat(f):undefined
  const p=herald(v,seat),x=v.x,y=v.y*TILT
  const t=v.fall===undefined?0:sat((f.tick-v.fall)/83)
  const side=cos(v.dir)>0?1:-1
  g.save()
  g.imageSmoothingEnabled=false
  oval(g,ink+'66',x+t*side*59,y,88+44*t,21)
  if(t<1){
    const art=scratch??=canvas(192,168)
    art.clearRect(0,0,192,168)
    citadel(art,f.tick,v,quiet,seat)
    g.save()
    g.translate(x,y)
    if(t)g.rotate(side*1.43*t*t)
    const h=f.heroes[0]
    if(!v.aboard && Math.abs(h.x-x)<112 && h.y<=v.y+23 && h.y>=v.y-276)g.globalAlpha=.54
    if(v.struck!==undefined && f.tick-v.struck<6 && !quiet)g.translate(sin(time*4)*4,0)
    g.drawImage(art.canvas,-96*scale,-foot*scale,192*scale,168*scale)
    g.restore()
    if(v.hp){
      for(const i of [0,1])if(v.legs[i]){
        const u=x+(i?43:-43)
        rect(g,ink,u-25,y+13,50,8)
        rect(g,iron,u-23,y+15,46,4)
        rect(g,brass,u-23,y+15,46*sat(v.legs[i]/chainHP),4)
      }
      if(v.aboard){
        if(v.trail && dist2(v,v.trail)>115**2){
          const a=Math.atan2((v.trail.y-v.y)*TILT,v.trail.x-x)
          g.save()
          g.translate(x,y)
          g.rotate(a)
          for(let j=0;j<2;j++)for(const d of [-1,1]){
            const u=127+j*17+sin(f.tick*.15)*4
            rod(g,ink,8,u,12*d,u+12,0)
            rod(g,p[3],4,u,12*d,u+12,0)
          }
          g.restore()
        }
      }
    }
  }else{
    for(let i=0;i<16;i++){
      const u=x+i*side*12,d=y+sin(i*2.4)*13
      boulder(g,u,d,9+i%3*6)
    }
    g.save();g.translate(x+95*side,y-24);g.scale(1.3,1.3)
    pennant(g,0,0,p,f.tick*.043,true)
    g.restore()
  }
  signs(g,v,f.tick,quiet,seat)
  if(v.hp)marker(g,v,f,z,seat)
  g.restore()
}
