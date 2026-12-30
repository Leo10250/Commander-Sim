import { canvas, oval, random, rect, stamp, type Brush } from './art'
import { horse, shaft, wagon } from './frontierPeople'

const ink='#221b35',gold='#ffc54a',light='#fff8d0'
const paint={k:ink,w:light,y:gold,b:'#84422f',s:'#98bddd',i:'#57638e',f:'#ffa971',
  d:'#1f3888',m:'#257bea',t:'#73edff',r:'#df303b',h:'#ff8052',g:'#a7d450'}

function valley(g:Brush,chase:boolean){
  const r=random(39)
  const sky=g.createLinearGradient(0,0,0,62)
  sky.addColorStop(0,chase?'#382358':'#54428a')
  sky.addColorStop(.55,chase?'#d9464c':'#f48168')
  sky.addColorStop(1,'#ffda79')
  g.fillStyle=sky
  g.fillRect(0,0,400,74)
  for(const [size,color] of [[45,'#ff965444'],[37,'#ffb358aa'],[30,'#ffe697'],[28,light]] as const)
    oval(g,color,200,39,size,size)
  for(let i=0;i<29;i++){
    const x=r()*410-40,y=4+r()*37
    rect(g,'#fc89688a',x,y,8+r()*52,2)
    rect(g,'#ffcd86ad',x+6,y+2,4+r()*32,1)
  }
  for(let j=0;j<2;j++)for(let x=0;x<400;x++){
    const y=48+j*8-Math.abs(x-200)*.11+Math.sin(x*.06+j*3)*6+Math.sin(x*.19)*2+r()*1.8
    rect(g,j?'#754363':'#b65a62',x,y,1,70-y)
    if(!j)rect(g,'#ffb275',x,y,1,1)
  }
  // The two keeps frame a ribbon of river coming out of the hills.
  for(const x of [68,320])for(const [offset,y] of [[-15,33],[12,31],[0,18]]){
    const cx=x+offset
    rect(g,'#4f3358',cx-7,y,15,40)
    rect(g,'#9e5162',cx+(x<200?4:-7),y,4,39)
    for(let i=0;i<12;i++)rect(g,'#3b2a50',cx-i*.75,y-11+i,1+i*1.5,1)
    for(const d of [-3,2])rect(g,gold,cx+d,y+3,2,4)
    rect(g,'#402c50',cx,y-16,1,9)
    rect(g,'#ff6340',cx+1,y-15,9,4)
  }
  for(let y=52;y<108;y++){
    const cx=200+10*Math.sin(y*.2),w=4+(y-52)*2
    rect(g,y<76?'#c46874':'#675083',cx-w,y,w*2,1)
    rect(g,y%4?'#ffba62':'#ef7970',190+r()*14,y,7+r()*11,1)
    for(let i=0;i<3;i++)rect(g,i?'#ff8967':'#ffdd88',cx+(r()*2-1)*w,y,1+r()*6,1)
  }
  for(let i=0;i<156;i++){
    const side=i%2?1:-1,x=r()*178,y=63+r()*10,h=5+r()*(14+x*.11)
    for(let j=0;j<h;j++){
      const w=j*.22*(j%9<2?.65:1)
      rect(g,i<80?'#583455':'#342441',200+side*(x+26)-w,y-h+j,1+w*2,1)
    }
  }
  rect(g,'#cc7150',0,72,400,14)
  for(let i=0;i<140;i++)rect(g,i%2?'#ffbd64':'#8d4450',r()*400,72+r()*13,1+r()*10,1)
  rect(g,ink,0,86,400,2)
  for(let x=0;x<400;x++){
    const d=Math.abs(x-200),depth=d>62?24:3+22*(1-Math.sqrt(1-(d/62)**2))
    rect(g,ink,x,87,1,depth)
    rect(g,'#8b4755',x,86,1,depth-1)
    if(d>62)rect(g,ink,x,92+r()*4+Math.sin(x*.16)*4,1,21)
    else if(x%9!==0)rect(g,'#d47454',x,84+depth,1,1)
  }
  for(const x of [133,267]){
    rect(g,ink,x-3,57,7,49)
    rect(g,'#b95d40',x,57,1,44)
    rect(g,ink,x-5,52,11,8)
    oval(g,'#ff932a5c',x,55,10,10)
    rect(g,'#ff812c',x-3,53,7,6)
    rect(g,light,x-2,53,5,4)
    rect(g,ink,x,32,1,20)
    rect(g,'#ff6943',x+1,33,14,7)
    rect(g,'#b93149',x+6,40,9,2)
  }
  for(let i=0;i<85;i++){
    const x=r()*126+(i%2?0:274),y=100-Math.sin(x*.1)*3,h=r()*9
    rect(g,ink,x,y-h,2,h+5)
    rect(g,'#cb5361',x,y-h,2,2)
    if(i%2)rect(g,gold,x,37+r()*31,1,1)
  }
}

function bow(g:Brush,x:number,y:number,size:number){
  for(const edge of [true,false])for(let i=-size;i<=size;i++){
    const dx=Math.round(size*.54*(1-(i/size)**2))
    if(edge)rect(g,light,x-1,y+i,1,1)
    rect(g,edge?ink:gold,x+dx-Number(edge),y+i-Number(edge),edge?4:2,edge?3:1)
  }
}

function captain(g:Brush,chase:boolean){
  g.save()
  g.translate(200,83)
  g.scale(chase?-2:2,2)
  horse(g,chase?2:0,0)
  // The same blue horsehair and white fletching as Mara on the road.
  for(const edge of [true,false])for(let i=16;i>=0;i--){
    const y=-25+Math.sin(i*.31)*2+i*.46
    if(edge){rect(g,ink,-i-4,y-1,3,8);continue}
    rect(g,paint.d,-i-3,y,2,6)
    rect(g,paint.m,-i-3,y,2,4)
    rect(g,paint.t,-i-3,y,2,1)
  }
  for(let i=0;i<3;i++){
    shaft(g,-7,-19,-5-i*2,-8+i*2,gold)
    stamp(g,['kk.','kwk','kss','.kk'],-14-i*2,-29+i*2,paint)
  }
  stamp(g,[
    '....kkkk....','..kkwyywkk..','.kwwsyyssik.','kwsssyyssssk','ksiiiyyiiisk',
    'kyyyyyyyyyyk','kiskkwkkkwkk','kiskkfkfkfk.','.kiskkkkkkk.','..kkdttmdk..',
    '.kkkkkkkkkk.','kswwwwssissk','ksswwsssiiik','kiisyyssiiik','kiissyssiiik',
    '.kddddddddk.','.ktmmyymmmk.','.kddmtmmddk.','.kkkkkkkkkk.',
  ],-7,-34,paint)
  stamp(g,['..kkkkkk..','.kttttmmk.','ktmmdddmk.','kmdkk..mk.','.kk....kk.'],-9,-38,paint)
  stamp(g,['.kkkk.','kissik','kiiikk','kdddk.','kmmmk.','kssssk','kkkkkk'],-5,-16,paint)
  bow(g,10,-24,10)
  shaft(g,1,-22,13,-2,paint.s)
  rect(g,gold,12,-25,3,3)
  g.restore()
}

function company(g:Brush,x:number,y:number,role:'pike'|'shield'|'archer'|'healer'|'thief'|'orc'){
  const foe=role==='thief'||role==='orc',medic=role==='healer'
  const colors=foe?{...paint,d:'#90243a',m:paint.r,t:paint.h,f:role==='orc'?paint.g:paint.f}:
    medic?{...paint,d:'#146479',m:'#27b69a',t:'#b5ffc7'}:paint
  g.save()
  g.translate(x,y)
  g.scale(foe||x<200?-1:1,1)
  oval(g,'#25193088',0,0,10,2)
  if(foe)shaft(g,5,-9,8,-13,light)
  else if(role==='archer')bow(g,7,-12,8)
  else if(role!=='shield'){
    shaft(g,5,-2,2,medic?-20:-27,'#da8553')
    stamp(g,medic?['.kkk.','ktwtk','kwywk','ktwtk','.kkk.']:['..k..','.kwk.','.kwsk','kwssk','kyyik','.kyk.'],5,medic?-26:-34,colors)
  }
  stamp(g,[
    '...kkkkkk....','..ktttttmk...','.ktmmmmmmmk..','ktmdddddddmk.','kmdkkkkkkkkk.',
    'kmdkfwkffwk..','kmddffkffkk..','kdmdkkkkkkk..','.ktttttttk...','..kmmmmmk....',
    '.kkssyssikk..','kdmssyssimkk.','kdmssyssimffk','kddkkkkkkkkk.','kdmmyyymmk...',
    'kdmmmmmmmk...','kddkkkkkkk...','.kisk.kkik...','.kisk..kisk..','kkkkk..kkkkk.',
  ],-6,-20,colors)
  if(role==='shield')stamp(g,[
    '..kkkkkkk..','.kyyyyyyyk.','kymmmmmddyk','kymwwwwmdyk','kymdwwmmdyk','kymdwwmmdyk',
    'kywwwwwwdyk','kymdwwmmdyk','kymdwwmmdyk','.kymwwmdyk.','..kyymyyk..','...kkykk...',
  ],0,-13,colors)
  if(role==='orc')stamp(g,['kkkkkkk.','ksssssik','kwsiiik.','kwwssk..','kkkkk...'],12,-21,colors)
  g.restore()
}

function caravan(g:Brush,x:number,kind:'treasure'|'refugees'|'empty'){
  g.save()
  g.translate(x,80)
  if(kind!=='treasure')g.scale(-1,1)
  shaft(g,13,-8,19,-1,gold)
  wagon(g,kind==='refugees'?'refugees':'trade',0,0,false)
  if(kind==='refugees'){
    stamp(g,['...wwwwww...','..wy....yy..','.wy.......y.','wy.........y'], -11,-27,paint)
  }
  if(kind==='treasure'){
    stamp(g,[
      '..kkkkkkkkkkkkkk..','.kwwyyyywwyyyyyyk.','kyyybbbbwwbbbbbyyk','kybybbbbwyybbbbybk',
      'kybybbbbyyybbbbybk','kyyyyyyyyyyyyyyyyk','kkkkkkkywwykkkkkkk','kybybbbykkybbbbybk',
      'kybybbbyyyybbrbybk','kybybbbbbbbbbbbybk','kyyyyyyyyyyyyyyyyk','kkkkkkkkkkkkkkkkkk',
    ],-14,-25,paint)
    for(const [a,b] of [[-14,-27],[-3,-30],[4,-23]]){
      rect(g,light,a-2,b,5,1)
      rect(g,light,a,b-2,1,5)
    }
  }
  g.translate(33,0)
  horse(g,2,0)
  g.restore()
}

export function patrolScene(chase:boolean){
  const g=canvas(400,108)
  valley(g,chase)
  if(!chase){
    caravan(g,46,'treasure')
    company(g,110,83,'thief')
    caravan(g,335,'refugees')
    company(g,371,85,'orc')
  }else{
    caravan(g,350,'empty')
    company(g,45,80,'thief')
    g.save()
    g.translate(86,84)
    g.scale(1.5,1.5)
    company(g,0,0,'thief')
    stamp(g,['....yy...','..kbbbk..','.kyyywyk.','kywwyyyyk','kyyyyyybk','kbyyyybk.','.kkkkkk..'],2,-13,paint)
    g.restore()
    for(const [x,y] of [[107,76],[117,80],[121,77]]){
      rect(g,gold,x,y,4,3)
      rect(g,light,x,y,3,1)
    }
  }
  company(g,148,79,'pike')
  company(g,155,85,'shield')
  company(g,235,79,'healer')
  company(g,254,83,'archer')
  captain(g,chase)
  company(g,chase?230:174,88,'shield')
  return g.canvas.toDataURL()
}
