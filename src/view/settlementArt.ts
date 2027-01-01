import { Texture } from 'pixi.js'
import type { Calling, LocalWork, Succession } from '../game/settlementTypes'
import { canvas, oval, rect, stamp, type Brush } from './art'
import type { Draw } from './frontierLife'
import type { BuildingTrim } from './townFlags'
import { person, shaft, type Job, type peopleAtlas } from './frontierPeople'

type Sheet = ReturnType<typeof peopleAtlas>
const ink='#211b33', oak='#7f3f31', plank='#cb7437', honey='#f2a950', gold='#ffce53', white='#fff6d5'
const slate='#485371', stone='#8191ac', pearl='#c4d4e0', brick='#9d3242', scarlet='#f26146'
const leaf='#18816c', mint='#6aeaaf', rose='#ec5374', amber='#ff993d'
const palette={k:ink,b:oak,m:plank,t:honey,g:gold,w:white,s:slate,i:pearl,a:stone,r:brick,h:scarlet,j:leaf,l:mint,p:rose}

function beam(g:Brush,x:number,y:number,w:number,c=plank){
  rect(g,ink,x,y,w,5)
  rect(g,c,x+1,y+1,w-2,3)
  rect(g,honey,x+1,y+1,w-2,1)
  for(const dx of [2,w-3])rect(g,ink,x+dx,y+2,1,1)
}

function flag(g:Brush,x:number,y:number,c:string){
  shaft(g,x,y,0,-15,honey)
  stamp(g,['..kkk.','.kwgk.','..kkk.'],-2+x,y-18,palette)
  stamp(g,['kkkkkkkkkkk','kggggggggk.','kccccccck..','kcwwccck...','kccccccck..','kggggggggk.','kkkkkkkkkkk'],
    x+1,y-14,{...palette,c})
}

function ironwork(g:Brush,x:number,y:number,w:number,h:number){
  rect(g,ink,x,y,w,h)
  rect(g,slate,x+1,y+1,w-2,h-2)
  for(let row=0;row<h-4;row+=4)for(let col=row%8===0?0:-4;col<w-3;col+=8){
    const left=Math.max(col,0),right=Math.min(col+7,w-3)
    rect(g,stone,x+1+left,y+1+row,right-left,3)
    rect(g,pearl,x+1+left,y+1+row,right-left,1)
  }
}

function watch(g:Brush, trim?:BuildingTrim){
  // Through the arch one can see the road. Twin battlements frame a bell.
  for(const x of [-19,19]){
    ironwork(g,x-9,-34,19,35)
    for(const y of [-23,-10]){
      rect(g,ink,x-2,y,5,7)
      rect(g,amber,x-1,y+1,3,5)
      rect(g,white,x-1,y+1,2,4)
    }
    beam(g,x-10,-29,21,oak)
    beam(g,x-10,-5,21,oak)
    ironwork(g,x-11,-36,23,7)
    for(const dx of [-8,0,8])ironwork(g,x+dx-3,-41,7,7)
    stamp(g,['kkkkkkk','kgggggk','kgsssgk','kgswsgk','kgwwwgk','kgswsgk','.kgsgk.','..kgk..','...k...'],x-3,-33,palette)
  }
  flag(g,-20,-39,trim?.base ?? slate)
  ironwork(g,-13,-32,27,14)
  for(const side of [-1,1]){
    for(let i=0;i<3;i++)rect(g,ink,side*(7+i)-1,-19+i*2,3,4)
    shaft(g,side*11,-20,0,19,honey)
  }
  beam(g,-13,-22,27)
  stamp(g,['....kkk....','...kwgk....','..kwwggk...','.kwwgggtk..','.kwggggtk..','.kwggggtk..','kwwggggggtk','kggggggggtk','kkkkkkkkkkk','....kgk....','.....k.....'],-5,-31,palette)
}

function refuge(g:Brush){
  // Open hospital tent, canvas stripes, side bedrolls and a hanging heart.
  for(const d of [-1,1]){
    shaft(g,29*d,2,0,-17,plank)
    shaft(g,29*d,-13,7*d,16,white)
    rect(g,ink,16*d-13,-20,27,22)
    rect(g,'#c97161',16*d-12,-19,25,19)
    rect(g,white,16*d-10,-13,21,12)
    for(const dx of [13,20])stamp(g,['kkkkk','ksisk','ksisk','kkkkk'],d*dx-2,-11,palette)
  }
  rect(g,ink,-7,-19,15,21)
  for(const outline of [true,false])for(let i=0;i<12;i++){
    const y=-41+2*i,r=3+Math.round((i/11)**1.6*26)
    if(outline)rect(g,ink,-r-2,y-2,2*r+5,6)
    else{
      rect(g,'#e99177',-r,y,2*r+1,2)
      rect(g,white,-r,y,r+Math.round(.42*r),2)
      for(const d of [-1,1])rect(g,d<0?rose:brick,Math.round(d*.74*r)-Math.ceil(.14*r),y,Math.ceil(r*.28),2)
    }
  }
  beam(g,-32,-20,65,brick)
  for(let i=-3;i<=3;i++){
    const x=8*i
    oval(g,ink,x,-15,5,4)
    oval(g,i%2?rose:white,x,-15,4,3)
  }
  oval(g,ink,0,-23,10,10)
  oval(g,gold,0,-23,9,9)
  oval(g,brick,0,-23,8,8)
  stamp(g,['.www...www.','wwwww.wwwww','wwwwwwwwwww','wwwwwwwwwww','.wwwwwwwww.','..wwwwwww..','...wwwww...','....www....','.....w.....'],-5,-27,palette)
  for(const x of [-17,17]){
    stamp(g,['...ll..lj...','.lljljljll..','..jjpjjljj..','kkkkkkkkkkkk','kgttttttttmk','kmmmmmmmmmbk','kbbbbbbbbbbk','kkkkkkkkkkkk'],x-6,-4,palette)
  }
}

function market(g:Brush){
  for(const x of [-24,0,24])shaft(g,x,0,0,-24,plank)
  rect(g,ink,-27,-24,55,13)
  rect(g,oak,-26,-22,53,10)
  for(let i=-3;i<=3;i++){
    const dark=i%2?'#a16b3a':'#1c5166',c=i%2?gold:leaf
    for(let row=0;row<=7;row++){
      const w=5+row*.55,x=Math.round(w*(i-.5)),r=Math.round(w*(i+.5)),y=-38+row*2
      rect(g,ink,x-1,y-(row?0:1),r-x+3,4)
      rect(g,c,x,y,r-x+1,2)
      rect(g,i%2?white:mint,x+1,y,2,2)
    }
    const x=9*i
    oval(g,ink,x,-22,5,6)
    oval(g,dark,x,-22,4,5)
    oval(g,c,x,-24,4,5)
    rect(g,i%2?white:mint,x-3,-23,7,1)
  }
  beam(g,-21,-41,43)
  // A pair of suspended gold scales above the awning.
  shaft(g,0,-40,0,-14,gold)
  shaft(g,-12,-50,24,0,gold)
  for(const x of [-9,9]){
    for(const d of [-1,1])shaft(g,x,-49,d*4,6,honey)
    stamp(g,['kkkkkkkkkkk','kgwwwwgggtk','.kggggggtk.','..kkkkkkk..'],x-5,-44,palette)
  }
  for(const x of [-19,0,19]){
    rect(g,ink,x-10,-8,21,10)
    rect(g,oak,x-9,-6,19,7)
    for(const dx of [-6,0,6])rect(g,plank,x+dx-2,-5,5,5)
    for(let i=0;i<5;i++){
      const px=x+i*4-8,py=i%2?-12:-10
      oval(g,ink,px,py,3,4)
      oval(g,x<0?rose:x?mint:gold,px,py,2,3)
      rect(g,white,px-1,py-2,2,2)
    }
    beam(g,x-10,-9,21)
  }
}

function armory(g:Brush,lit:boolean,trim?:BuildingTrim){
  ironwork(g,-20,-38,41,40)
  ironwork(g,5,-51,12,22)
  beam(g,3,-53,16,brick)
  for(let i=0;i<6;i++){
    const x=-25+i*2,y=-30-i*2
    rect(g,ink,x,y,-2*x+1,6)
    rect(g,trim?.dark ?? brick,x+1,y+1,-2*x-1,4)
    rect(g,trim?.base ?? scarlet,x+1,y+1,-2*x-1,2)
    for(let j=x+3;j<-x-1;j+=6)rect(g,trim?.light ?? honey,j,y+1,4,1)
  }
  beam(g,-26,-27,53)
  oval(g,ink,0,-10,10,10)
  rect(g,ink,-10,-10,21,11)
  if(lit)stamp(g,['.........h.....','.........hh....','....h...hgh....','...hh..hhgh...h','..hghhhhgghh.hh','h.hgggghgggghgh','hhggwggwwgggghh','rhggwwwwwgggggr','rhhggggggghhhhr','rrhhhhhhrhhhrrr'],-7,-12,palette)
  beam(g,-15,-3,31,oak)
  // Steel blades, leather grips and a brass boss.
  for(const d of [-1,1]){
    shaft(g,10*d,-20,-19*d,-19,pearl)
    shaft(g,9*d,-20,-17*d,-17,white)
    shaft(g,3*d,-20,6*d,-7,gold)
    stamp(g,['kkkkkkkkk','kgggggggk','kgirrrrgk','kgirwrrgk','kgiwwwrgk','kgirwrrgk','.kgrrrgk.','..kgrgk..','...kgk...','....k....'],22*d-4,-12,palette)
  }
}

function sails(g:Brush,i:number){
  // Quantize the sail lattice in local pixels instead of rotating a low-res
  // sprite. All four vanes meet the same axle throughout the 16 frame cycle.
  for(let d=0;d<4;d++){
    const a=d*Math.PI/2+i*Math.PI/32,c=Math.cos(a),s=Math.sin(a)
    // Inverse projection leaves no gaps between adjacent rows of canvas.
    for(let y=-29;y<=29;y++)for(let x=-29;x<=29;x++){
      const u=Math.round(c*x+s*y),v=Math.round(-s*x+c*y)
      if(u<7||u>27||v<0||v>8)continue
      const edge=v===0||v===8||u===7||u===27
      rect(g,edge?ink:v===7?gold:(u-8)%6===0?plank:white,x,y,1,1)
    }
    shaft(g,0,0,Math.round(c*26),Math.round(s*26),plank)
  }
  oval(g,ink,0,0,5,5)
  oval(g,honey,0,0,4,4)
  oval(g,white,0,0,2,2)
}

function mill(g:Brush,frame:number,trim?:BuildingTrim){
  for(let i=0;i<=6;i++){
    const y=-33+i*5,w=11+i
    rect(g,ink,-w-2,y-2,2*w+5,9)
    rect(g,white,-w,y,2*w+1,5)
    rect(g,'#d59158',w-4,y,5,5)
    rect(g,'#ebb273',2*(i%4)*2-9,y+1,4,2)
  }
  for(let i=0;i<8;i++){
    const y=-38-i*2,w=17-i*2
    rect(g,ink,-w-1,y,2*w+3,7)
    rect(g,trim?.dark ?? brick,-w,y+1,2*w+1,5)
    rect(g,trim?.base ?? scarlet,-w,y+1,w+1,4)
    rect(g,trim?.light ?? honey,-w,y+1,3,1)
  }
  beam(g,-17,-20,35)
  oval(g,ink,0,-8,6,6)
  rect(g,ink,-6,-8,13,10)
  rect(g,oak,-4,-9,9,10)
  rect(g,gold,1,-6,2,2)
  for(const side of [-1,1])for(let i=0;i<3;i++){
    stamp(g,['.gt.g..g.','.tgyg.gg.','g.tgwgg..','.gtgtgg..','..ttgtg..','..kbbbk..','..kgttk..','..ktmtk..','.kgtmttk.','.kkkkkkk.'],side*(18+5*i)-4,-7-2*i,{...palette,y:white})
  }
  g.save()
  g.translate(0,-33)
  sails(g,frame)
  g.restore()
}

const tint={watch:stone,refuge:rose,market:leaf,forge:scarlet,harvest:gold}
export const jobs:Record<Calling,Job>={watch:'logger',refuge:'grocer',market:'porter',forge:'smith',harvest:'farmer'}

function site(g:Brush,kind:Calling,stage:number,frame=4,trim?:BuildingTrim){
  function paint(){
    if(kind==='watch')return watch(g,trim)
    if(kind==='harvest')return mill(g,frame,trim)
    if(kind==='forge')return armory(g,stage===3,trim)
    if(kind==='refuge')return refuge(g)
    market(g)
  }
  oval(g,'#42273560',0,3,38,11)
  oval(g,'#efbf77ce',0,0,38,11)
  if(stage===3)return paint()
  const height=12+stage*13
  g.save()
  g.beginPath()
  g.rect(-36,-height,72,height+9)
  g.clip()
  // The furnace is cold until opening day.
  paint()
  g.restore()
  for(const x of [-26,26]){
    shaft(g,x,1,0,-height-7,honey)
    shaft(g,x,0,-x,-height,plank)
  }
  beam(g,-30,-height,61)
  flag(g,25,-height-3,trim?.base ?? tint[kind])
  for(let i=0;i<4;i++)beam(g,10+i%2*2,2-i*4,21)
}

const portraits=new Map<string,string>()
function icon(key:string,size:number,paint:(g:Brush)=>void){
  let html=portraits.get(key)
  if(!html){
    const g=canvas(size,size)
    g.translate(size/2,size*.75)
    paint(g)
    html='<img alt="" src="'+g.canvas.toDataURL()+'">'
    portraits.set(key,html)
  }
  return html
}

export function settlementPortrait(kind:Calling){
  return icon(kind,84,g=>site(g,kind,3))
}

export function workerPortrait(kind:Calling){
  return icon(kind+'-lead',36,g=>person(g,jobs[kind],kind==='forge'?'work':kind==='harvest'?'loaded':'greet',0))
}

const tiles=new Map<string,Texture>()
function tile(key:string,paint:(g:Brush)=>void){
  let tex=tiles.get(key)
  if(!tex){
    const g=canvas(84,84)
    g.translate(42,63)
    paint(g)
    tex=Texture.from(g.canvas)
    tex.source.scaleMode='nearest'
    tiles.set(key,tex)
  }
  return tex
}

// The apprentice's craft gets a permanent shop sign. Keep the school's
// original roof and emblem legible behind it, even when it changes hands.
const tradeMarks={
  watch:['....w....','...www...','..wwwww..','.w..w..w.','....w....','....w....','..w.w.w..','..wwwww..','....w....'],
  refuge:['.www.www.','wwwwwwwww','wwwwwwwww','wwwwwwwww','.wwwwwww.','..wwwww..','...www...','....w....'],
  market:['..wwwww..','.wwgggww.','wwgggggww','wwggwggww','wwgwwwgww','wwggwggww','wwgggggww','.wwgggww.','..wwwww..'],
  forge:['....wwwww','wwwwwwwww','.wwwwwwww','...wwwww.','....www..','....www..','...wwwww.','..wwwwwww'],
  harvest:['.....www.','....ww...','..w.w.ww.','.wwwwwwww','wwwgwwwww','wwwwwwwww','wwwwwwwww','.wwwwwww.','..ww.ww..'],
}
const dye={watch:slate,refuge:brick,market:leaf,forge:'#80412c',harvest:'#488032'}
export function drawTradeSign(line:Succession,tick:number,x:number,y:number,z:number,a:Sheet,draw:Draw,
  craft=line.heir.craft){
  draw(tile('trade-'+craft,g=>{
    oval(g,'#20142f52',0,0,8,3)
    beam(g,-5,-2,11)
    shaft(g,0,-1,0,-36,plank)
    beam(g,-10,-35,21)
    stamp(g,['..k..','.kwk.','kwggk','.kgk.'], -2,-39,palette)
    for(const dx of [-6,6])shaft(g,dx,-32,0,5,honey)
    for(let row=0;row<20;row++){
      const w=8-Math.max(0,row-12)
      rect(g,ink,-w-1,row-29,2*w+3,3)
      rect(g,gold,-w,row-29,2*w+1,2)
    }
    for(let row=0;row<17;row++){
      const w=7-Math.max(0,row-10)
      rect(g,dye[craft],-w,row-27,2*w+1,1)
    }
    stamp(g,tradeMarks[craft],-4,-25,palette)
  }),x,y+5*z,2*z)
  if(line.last!==undefined){
    const age=tick-line.last
    if(age>=0 && age<55)for(const d of [-1,1]){
      const u=age/55
      draw(a.spark,x+d*(10+10*u)*z,y-(25+40*u)*z,z*1.75,Math.sin(u*Math.PI))
    }
  }
}

function material(kind:Calling|'storm',a:Sheet){
  switch(kind){
    case 'storm':return tile('crystal',g=>stamp(g,['....k....','...kwk...','..kwwck..','.kwcccpk.',
      'kwwcccppk','.kccpppk.','..kcppk..','...kpk...','....k....'],-4,-7,{...palette,c:'#75efff',p:'#9962e2'}))
    case 'watch':return tile('arrow',g=>stamp(g,['.......k..','......kwk.','kgkkkkkwwk','.kggggwwww','kgkkkkkwwk','......kwk.','.......k..'],-5,-5,palette))
    case 'refuge':return tile('remedy',g=>stamp(g,[
      '..kkk..','..ktk..','..kwk..','.klwwk.','kwwljlk','kwlljjk','kjjjjjk','.kkkkk.',
    ],-3,-6,palette))
    case 'forge':return tile('ingot',g=>stamp(g,['..kkkkkkk.','.kwwwwwwik','kiiiiiiiak','kasssssaak','.kkkkkkkk.'],-5,-4,palette))
    case 'harvest':return a.fruit
    case 'market':return a.coin
  }
}

// A local shows the next worker how to use the tools at the front of the
// shop. Captains are real units on the map, so their pupil practices alone
// between the yard and the open manual without duplicating the captain.
export function drawLesson(line:Succession,kind:Calling|'storm',time:number,x:number,y:number,z:number,a:Sheet,draw:Draw,
  teacher?:Calling,paused=false){
  const book=tile('manual',g=>{
    beam(g,-8,-3,17,oak)
    stamp(g,['.kkkkk...kkkkk.','kwwwwwkkkwwwwwk','kwggwwkwwwwwiwk','kwwwwwkwwiiwwwk',
      'kwiiiikwiiiiwwk','kwwwwwkwwwwwwwk','kkkkkkgkkkkkkkk','......kpk......'], -7,-9,palette)
  })
  const cycle=paused?75:time%234,frame=Math.floor(time/6)%8
  const walk=Math.max(0,Math.min(1,cycle<105?1-cycle/59:(cycle-105)/59))
  const reading=walk===0,returning=cycle>=105
  const at=x+(15+34*walk)*z,feet=y+(22-6*walk)*z
  if(teacher)draw(a.actor(jobs[teacher],reading?'greet':'idle',(frame+3)%8),x-16*z,y+21*z,z)
  draw(a.actor(jobs[line.heir.craft],reading?'greet':walk===1?'idle':'walk',frame),at,feet,z,1,!returning)
  draw(book,x,y+23*z,z*1.35)
  if(!paused&&cycle>=59&&cycle<197){
    const u=Math.min(1,(cycle-59)/46)
    const offset=teacher?-7:0
    const dx=reading?offset+(7-offset)*u:7+48*walk
    const dy=reading?10-16*Math.sin(u*Math.PI):13-6*walk
    draw(material(kind,a),x+dx*z,y+dy*z,z*1.35)
  }
}

export function drawLocalWork(work:LocalWork,tick:number,x:number,y:number,z:number,
  active:boolean,quiet:boolean,a:Sheet,draw:Draw,teacher?:Calling,paused=false,trim?:BuildingTrim){
  const {kind,line}=work
  const job=jobs[line?.inherited!==undefined?line.heir.craft:kind]
  const stage=work.done===undefined?Math.min(2,Math.floor(3*work.seconds/work.total)):3
  const t=quiet?0:tick+Math.floor(work.x+work.y)
  const roll=kind==='harvest'&&stage===3&&active&&z>.39&&!quiet?Math.floor(t/8)%16:4
  const key=kind+'-'+stage+'-'+roll+(trim ? trim.base+trim.light : '')
  draw(tile(key,g=>site(g,kind,stage,roll,trim)),x,y,z*2)
  if(line?.inherited!==undefined)drawTradeSign(line,quiet?-1:tick,x+55*z,y,z,a,draw)
  else if(line && line.generation>1 && teacher)drawTradeSign(line,tick,x+55*z,y,z,a,draw,teacher)
  if(!active||z<.46)return
  const frame=Math.floor(t/6)%8
  if(stage<3){
    // The lead brings supplies from the road as the builder works the joint.
    const trip=t%216,travel=Math.min(1,Math.min(trip,216-trip)/85)
    draw(a.actor(job,travel===1?'idle':trip>108?'walk':'loaded',frame),
      x+(69-40*travel)*z,y+(28-18*travel)*z,z,1,trip<130)
    draw(a.stump,x-28*z,y+8*z,z)
    draw(a.actor('smith','work',frame),x-42*z,y+9*z,z)
    if(frame===4||frame===5)draw(a.chip,x-22*z,y-(9-frame)*z,z)
    return
  }
  if(line && line.inherited===undefined){
    drawLesson(line,kind,t,x,y,z,a,draw,teacher??kind,paused)
    return
  }
  if(kind==='watch'){
    const trip=t%300,progress=Math.min(1,Math.min(trip,300-trip)/105)
    const left=trip>144,walking=progress<1&&trip>0
    const dx=x+(progress*106-53)*z,dy=y+14*z
    const bow=tile('bow',g=>{
      shaft(g,0,0,0,-18,white)
      for(const s of [-1,1])shaft(g,0,-9+9*s,5,-9*s,honey)
    })
    draw(a.actor(job,walking?'walk':'idle',frame),dx,dy,z,1,left)
    draw(bow,dx+(left?-8:8)*z,dy+(walking&&frame%4===2?-3:-2)*z,z,1,left)
  }else if(kind==='forge'){
    draw(a.forge,x+24*z,y+16*z,z)
    draw(a.actor(job,'work',frame),x+38*z,y+16*z,z,1,true)
    if(!quiet)for(let i=0;i<3;i++){
      const u=((t+i*34)%102)/102
      draw(a.dust,x+(22+u*16)*z,y-(107+u*27)*z,z*(1.2+u*1.7),.75*(1-u))
      const r=((t+i*16)%48)/48
      draw(a.spark,x+Math.sin(r*4+i)*10*z,y-(8+r*19)*z,z*1.4,1-r)
    }
  }else if(kind==='harvest'){
    const trip=t%218,u=Math.min(1,Math.min(trip,218-trip)/85)
    draw(a.actor(job,u===1?'greet':trip>109?'walk':'loaded',frame),x+(-56+55*u)*z,y+(17-10*u)*z,z,1,trip>133)
  }else{
    const trip=t%230,deal=kind==='market'
    const progress=Math.min(1,Math.min(trip,230-trip)/78)
    draw(a.actor(job,progress===1?'greet':'idle',frame),x-11*z,y+18*z,z)
    draw(a.actor(deal&&job!=='farmer'?'farmer':'baker',progress===1?'idle':deal&&trip>115?'loaded':'walk',frame),
      x+(61-49*progress)*z,y+20*z,z,1,trip<146)
    if(!quiet&&progress===1){
      const u=(trip-78)/74
      const token=material(kind,a)
      draw(token,x+((deal?-1:1)*(u*18-9))*z,y+(7-20*Math.sin(u*Math.PI))*z,z*1.3,Math.sin(Math.PI*u))
    }
  }
}
