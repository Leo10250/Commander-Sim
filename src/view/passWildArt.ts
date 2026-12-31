import type { Vec } from '../game/model'
import type { PassBattle } from '../game/passBattle'
import { present, TRAILS } from '../game/passExplore'
import { RIVER, SITES } from '../game/passRegion'
import { oval, rect, stamp, type Brush } from './art'
import { person, shaft } from './frontierPeople'
import { brazier, column, glow } from './passTerrain'

const ink='#1c1a35',shade='#22376259',snow='#fffefa',wood='#a35842',timber='#6d3941',
  honey='#ffc354',light='#fff9b5',blue='#18758a',mint='#87efd0'

function post(g:Brush,x:number,y:number,h:number){
  rect(g,ink,x-3,y-h,7,h)
  rect(g,timber,x-2,y-h+1,5,h-2)
  rect(g,'#df995e',x-2,y-h+2,2,h-3)
  rect(g,snow,x-3,y-h,7,2)
  rect(g,ink,x-3,y-5,7,3)
  rect(g,honey,x-2,y-4,5,1)
}

function lantern(g:Brush,x:number,y:number,t:number){
  const dx=x+Math.round(Math.sin(t*3+x))
  rect(g,ink,dx-1,y-10,3,9)
  rect(g,ink,dx-5,y-7,11,14)
  rect(g,'#ec622b',dx-4,y-5,9,10)
  rect(g,honey,dx-3,y-4,6,8)
  rect(g,light,dx-2,y-3,3,6)
  rect(g,honey,dx-3,y-7,7,1)
  glow(g,dx,y,24+Math.sin(t*4+x)*1.7,'#ff9627c7')
}

function smoke(g:Brush,x:number,y:number,t:number){
  for(let i=0;i<10;i++){
    const f=(t*.4+i/10)%1
    const u=x+Math.sin(i*7+t*3)*3+f*f*35,v=y-f*55
    oval(g,f>.7?'#7a6b8f22':'#68567748',u,v,4+f*9,3+f*6)
    oval(g,'#eefaff34',u-2,v-2,3+f*5,2+f*4)
  }
}

// A common striped canvas ties together the warm bivouac near the pass
// and the torn shelter on the ice. The collapsed side is buried in snow.
function shelter(g:Brush,x:number,y:number,fallen=false){
  oval(g,shade,x,y+1,55,8)
  for(const s of [-1,1]){
    shaft(g,x+15*s,y-(fallen?14:34),s*34,fallen?14:34,wood)
    rect(g,ink,x+s*49-2,y-4,4,7)
  }
  if(!fallen)post(g,x,y-42,21)
  for(let i=-40;i<=40;i++){
    const d=Math.abs(i),f=fallen ? .35-i*.006 : 1
    const h=Math.max(4,Math.round((54-d*.98)*f))
    rect(g,ink,x+i,y-h,1,h)
    if(d>38)continue
    const lit=i<0
    const color=d<17?(lit?'#ffc162':'#ef7d37'):d<23?'#ffe3a7':(lit?'#d6463c':'#9e3144')
    rect(g,color,x+i,y-h+2,1,h-4)
    if(d<20){
      const door=Math.max(5,Math.round((21-d)*f*1.5))
      rect(g,ink,x+i,y-door,1,door)
      if(d<15)rect(g,fallen?'#494766':timber,x+i,y-door+4,1,door-5)
    }
    rect(g,'#c6deee',x+i,y-h+1,1,4+Math.sin(i*.28)*2)
    rect(g,snow,x+i,y-h,1,3)
    if(fallen)rect(g,snow,x+i,y-1+Math.sin(i*.34),1,4)
  }
}

function miner(g:Brush,t:number,portrait=false){
  const swing=!portrait&&t%5<1.8
  const frame=Math.floor(t*8),n=frame&7
  person(g,'smith',portrait?'idle':swing?'work':'greet',frame,'pick')
  // Braid and lamp follow the smith's pick swing and idle breathing.
  const x=swing?[0,-1,-1,0,2,2,1,0][n]:0
  const y=swing?[0,-1,-2,-1,1,1,0,0][n]:n===5||n===6?1:0
  const pal={k:ink,w:light,h:honey,b:'#73393a',r:'#cf6739',f:'#ebad77'}
  stamp(g,['..kkkkk..','.khwwwbk.','.khwwwbk.','..kkkkk..'],x-3,y-22,pal)
  stamp(g,['krbffffffff','kbbrfffffbk','.krbbkkkkk.','.kbrk......','..krbk.....','..khk......','..kbk......'],x-6,y-13,pal)
  if(portrait)return
  if(!swing)glow(g,0,-20,10,'#ffd85587')
  for(let i=0;i<5;i++){
    const x=12+(i*7)%13,y=-2-i
    oval(g,ink,x,y,5,4)
    oval(g,i%2?'#7187a5':'#d07139',x,y-1,4,2)
    rect(g,i%2?snow:honey,x-3,y-3,4,2)
  }
}

function ribbon(g:Brush,x:number,y:number,t:number){
  for(let i=0;i<14;i++){
    const v=y+i*.59+Math.sin(i*.44-t*4)*i*.14
    rect(g,ink,x-i,v,1,6)
    rect(g,'#f8323c',x-i,v+1,1,4)
    rect(g,'#ff8e62',x-i,v+1,1,1)
  }
  stamp(g,['.kkk...kkk.','krrrkkkrrrk','krrrbbbrrrk','.kkrrrrrkk.','..krbkkbk..','..kkk.kkk..'],
    x-5,y-3,{k:ink,r:'#ff3c41',b:'#bc2641'})
}

function hunter(g:Brush,t:number,stranded=false){
  for(let i=-13;i<=13;i++){
    const x=-8-(169-i*i)*.046
    rect(g,ink,x-1,i-13,4,2)
    rect(g,'#e9a64b',x,i-13,1,1)
  }
  shaft(g,-7,-26,0,24,'#d5d8ed')
  if(stranded)ribbon(g,-12,-23,t)
  person(g,'logger',t%3<1?'greet':'idle',Math.floor(t*8))
  stamp(g,['..kk.','.kwkk','kwwk.','kmk..','kk...'],-7,-26,{k:ink,w:snow,m:mint})
}

function refuge(g:Brush,t:number,edda:boolean){
  // The tent and its lit approach sit on the western edge, visible when
  // arriving through the pass. Leave the roadway clear in front of Edda.
  shelter(g,-90,-9)
  smoke(g,-49,-14,t)
  brazier(g,-49,-11,t)
  for(const x of [-139,-42]){
    post(g,x,2,35)
    lantern(g,x,-24,t)
  }
  glow(g,-90,-19,28,'#ff8328d0')
  lantern(g,-91,-19,t)
  basket(g,-118,-3,false)
  basket(g,-98,-1,true)
  g.save()
  g.translate(-72,3)
  person(g,'porter','idle',Math.floor(t*5))
  g.restore()
  if(edda)miner(g,t)
}

function docks(g:Brush,t:number,east:boolean){
  // Both cable anchors, piers and the travelling boat share one pixel
  // grid so the rope stays attached even at fractional camera zoom.
  for(const side of [-1,1]){
    oval(g,shade,108*side,6,64,17)
    for(let i=0;i<14;i++){
      const x=(58+i*8)*side
      rect(g,ink,x-4,-19,9,43)
      rect(g,timber,x-3,-17,7,39)
      rect(g,i%3?'#be774b':'#d39455',x-3,-17,7,35)
      rect(g,'#e9ac6f',x-3,-17,1,35)
      rect(g,snow,x-3,-18,7,2+i%3)
      for(const v of [-12,13])rect(g,ink,x-1,v,2,2)
    }
    for(const x of [62,130]){
      post(g,side*x,-13,25)
      post(g,side*x,21,16)
      if(x===130)lantern(g,side*x,-28,t)
    }
  }
  for(let x=-62;x<=62;x++){
    const y=-34+(1-(x/62)**2)*7
    rect(g,ink,x,y,1,4)
    rect(g,'#eab362',x,y+1,1,1)
  }
  for(const x of [-62,62]){
    oval(g,ink,x,-30,7,7)
    oval(g,honey,x,-30,6,6)
    oval(g,timber,x,-30,4,4)
    shaft(g,x,-30,Math.sign(x)*6,5,honey)
    oval(g,ink,x+Math.sign(x)*6,-25,3,3)
    oval(g,honey,x+Math.sign(x)*6,-25,2,2)
  }
  const a=east?23:-23
  const y=Math.round(2*Math.sin(t*2.5))
  for(let i=0;i<10;i++){
    const q=(i/10+t*.6)%1
    rect(g,'#c3ffff92',a-36+(i*13)%64,9+q*20,8,1)
  }
  oval(g,shade,a,8,38,9)
  for(let i=-34;i<=34;i++){
    const u=i+a,l=Math.abs(i/34)**4,d=y-3-l*10
    rect(g,ink,u,d,1,15-l*8)
    if(Math.abs(i)>32)continue
    rect(g,wood,u,d+2,1,11-l*7)
    rect(g,honey,u,d+1,1,2)
    rect(g,blue,u,d+5,1,4-l*2)
    if(i%8===0)rect(g,light,u,d+6,1,1)
  }
  post(g,a,y-2,32)
  rect(g,ink,a-6,-35,13,8)
  rect(g,honey,a-4,-34,9,5)
  rect(g,timber,a-2,-33,5,3)
  for(let i=-19;i<=19;i++){
    const v=y-22+Math.abs(i)*.32
    if(Math.abs(i)===15)rect(g,ink,a+i,v,3,14)
    rect(g,ink,a+i,v,1,10)
    rect(g,Math.abs(i)%10<6?blue:mint,a+i,v+1,1,7)
    rect(g,honey,a+i,v+7,1,1)
  }
  lantern(g,a-17,y-8,t)
}

function chapel(g:Brush,t:number,rung:boolean){
  oval(g,shade,0,2,63,12)
  for(const s of [-1,1]){
    column(g,35*s,0,8,69)
    column(g,50*s,3,6,32)
    brazier(g,50*s,-29,t,rung)
    post(g,63*s,8,36)
    lantern(g,63*s,-16,t)
  }
  for(let x=-52;x<=52;x++){
    const h=24-Math.abs(x)*.41
    const v=-68-h
    rect(g,ink,x,v,1,h+8)
    rect(g,x>0?'#384978':'#5072a3',x,v+2,1,h+3)
    rect(g,'#9fc4df',x,v,1,h*.35+2)
    rect(g,snow,x,v-1,1,3)
    rect(g,'#993f33',x,-65,1,2)
    rect(g,honey,x,-64,1,1)
  }
  column(g,0,-84,4,15)
  rect(g,honey,-2,-99,4,9)
  // A swinging clapper, two gilded bands and a faceted brass skirt.
  rect(g,ink,-3,-63,7,17)
  const clapper=rung?Math.sin(t*4)*10:0
  shaft(g,0,-23,Math.round(clapper),11,honey)
  oval(g,ink,clapper,-12,5,5)
  oval(g,honey,clapper,-12,4,4)
  for(let i=-24;i<=24;i++){
    const d=Math.abs(i),y=-20
    const h=d>17?7-(d-17)*.5:d>13?29-(d-13)*5:35-d*d*.03
    rect(g,ink,i,y-h,1,h+1)
    if(d<23){
      rect(g,i<0?'#f5a334':'#bb5c27',i,y-h+2,1,h-3)
      rect(g,i<0?light:honey,i,y-h+2,1,1)
      if(d<14){
        rect(g,i<0?honey:'#dc8327',i,y-h+3,1,h-10)
        rect(g,ink,i,-44,1,3)
        rect(g,honey,i,-43,1,1)
      }
      rect(g,honey,i,y-3,1,2)
    }
  }
  rect(g,light,-12,-40,2,8)
  for(let i=-6;i<=6;i++){
    const h=7-Math.abs(i)
    rect(g,ink,i,-34-h,1,h*2)
    if(h>1)rect(g,rung?light:blue,i,-32-h,1,h*2-3)
  }
  if(!rung)return
  glow(g,0,-35,64+4*Math.sin(t*3),'#ffc339b8')
  for(let i=0;i<19;i++){
    const q=(i*.41+t*.46)%1
    const x=35*Math.sin(i*4+t),y=5-q*72
    rect(g,honey,x-1,y,4,1)
    rect(g,light,x,y-1,2,3)
  }
  for(const s of [-1,1])for(let i=0;i<2;i++){
    const f=(t*.63+i*.5)%1
    for(let j=-17;j<=17;j++)
      rect(g,f>.74?'#fff9bd64':'#ffdc61db',s*(32+f*48-j*j*.03),-35+j,2,1)
  }
}

function lake(g:Brush,t:number,rescued:boolean){
  // A shattered sled and several fissures below the frozen surface.
  for(let i=0;i<7;i++){
    let x=39,y=19
    for(let j=0;j<47;j++){
      x+=2*Math.sin(i*5.4+j*.39)+Math.sin(i*5.4)
      y+=Math.cos(i*5.4+j*.39)+Math.cos(i*5.4)*.55
      rect(g,'#488ca9',x,y,3,2)
      rect(g,'#d8fbf8',x,y+1,3,1)
    }
  }
  for(const [c,w] of [[snow,26],['#6f9ec4',22],['#234b75',19]] as const)oval(g,c,39,19,w,w*.39)
  for(let i=0;i<8;i++)
    rect(g,'#68c9e9',23+(i*7)%26,14+(i*3+t*6)%10,6,1)
  for(let i=0;i<4;i++)shaft(g,21+i*7,4,17,-21,wood)
  for(let i=0;i<3;i++)shaft(g,27+i*4,-5-i*5,19,3,timber)
  shelter(g,-52,-12,true)
  if(rescued){
    oval(g,snow,-59,0,26,6)
    return
  }
  smoke(g,-37,-10,t)
  brazier(g,-37,-7,t)
  g.save()
  g.translate(-26,8)
  person(g,'porter','greet',Math.floor(t*6))
  g.restore()
  hunter(g,t,true)
}

function basket(g:Brush,x:number,y:number,medicine:boolean){
  oval(g,shade,x,y+1,11,3)
  for(let i=0;i<7;i++){
    const u=x-6+i*2,v=y-7-(i*3)%5
    oval(g,ink,u,v,3,3)
    oval(g,medicine?mint:i%2?'#f44c40':honey,u,v,2,2)
    rect(g,snow,u-1,v-1,1,1)
  }
  rect(g,ink,x-9,y-7,19,8)
  rect(g,wood,x-8,y-6,17,6)
  for(const v of [-6,-3])rect(g,honey,x-8,y+v,17,1)
}

function healer(g:Brush,t:number){
  person(g,'grocer',t%4<1?'greet':'idle',Math.floor(t*7))
  const y=Math.floor(t*7)%8
  stamp(g,['..www..','wwwbwww','wwbbbww','wwwbwww','..www..'],-4,y===5||y===6?-21:-22,{w:snow,b:'#00866e'})
}

export function residentPortrait(g:Brush,k:'edda'|'sella'|'orrin'){
  if(k==='edda')miner(g,0,true)
  else if(k==='orrin')hunter(g,1)
  else healer(g,1)
}

export function market(g:Brush,p:PassBattle,t:number){
  // The market and clinic in frosthavenArt face the square. Vendors set
  // up a produce table and apothecary on their outer edges after liberation.
  if(!p.explore||!p.village)return
  const closed=p.sally&&!p.sally.won
  if(p.explore.used.lake)ribbon(g,148,-98,t)
  for(const side of [-1,1]){
    const x=side*143,y=122
    post(g,x-25,y,37)
    post(g,x+25,y,37)
    for(let i=-28;i<=28;i++){
      const u=x+i,v=y-43+Math.abs(i)*.18
      rect(g,ink,u,v,1,13)
      rect(g,Math.floor((i+28)/8)%2?snow:side>0?blue:'#a43c56',u,v+1,1,10)
      rect(g,honey,u,v+9,1,2)
    }
    if(closed){
      for(let i=-3;i<=3;i++){
        rect(g,ink,x+6*i-3,y-24,7,24)
        rect(g,'#775059',x+6*i-2,y-23,5,22)
      }
      shaft(g,x-19,y-4,38,-14,wood)
      continue
    }
    lantern(g,x+side*24,y-22,t)
    if(side===1){
      rect(g,ink,x-8,y-36,17,16)
      rect(g,'#09856b',x-7,y-35,15,14)
      rect(g,snow,x-5,y-30,11,4)
      rect(g,snow,x-1,y-34,4,12)
    }else{
      g.save()
      g.translate(x,y-4)
      person(g,'farmer','greet',Math.floor(t*6))
      g.restore()
    }
    for(let i=-1;i<=1;i++)basket(g,x+i*18,y,side>0)
  }
  if(closed)return
  for(const k of ['edda','sella'] as const){
    if(!present(p,k))continue
    const a=TRAILS[k]
    g.save()
    g.translate((a.x-SITES.village.x)/2,(a.y-SITES.village.y)/2)
    if(k==='edda')miner(g,t)
    else{
      basket(g,17,2,true)
      healer(g,t)
    }
    g.restore()
  }
}

type At=(site:Vec,paint:(g:Brush)=>void,wide?:boolean)=>void

export function drawWild(at:At,p:PassBattle,t:number){
  const e=p.explore
  if(!e)return
  at(TRAILS.refuge,g=>refuge(g,t,present(p,'refuge')))
  at({x:RIVER.x,y:TRAILS.ferry.y},g=>docks(g,t,e.east),true)
  at(TRAILS.chapel,g=>chapel(g,t,!!e.used.chapel&&e.saved===undefined))
  at(TRAILS.lake,g=>lake(g,t,!!e.used.lake))
  if((!p.sally||p.sally.won)&&present(p,'orrin'))at(TRAILS.orrin,g=>hunter(g,t))
}
