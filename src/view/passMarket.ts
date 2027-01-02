import { SITES } from '../game/passRegion'
import type { Vec } from '../game/model'
import type { MountainRoad } from '../game/mountainRoad'
import { say } from '../i18n'
import { oval, rect, stamp, type Brush } from './art'
import { person, shaft } from './frontierPeople'
import { brazier, cabin, column, glow } from './passTerrain'
import { cargoName } from './mountainTradeArt'
import { goodColor } from './wealthNames'

const ink='#171936',gold='#ffc454',cream='#fff7c0',wood='#975134',shadow='#29395659'
const palette={k:ink,g:gold,w:cream,b:wood,r:'#f34943',l:'#83c93d',d:'#246652',s:'#9eb7d8'}

function lamp(g:Brush,x:number,y:number,t:number){
  oval(g,shadow,x,y,6,2)
  rect(g,ink,x-2,y-30,5,30)
  rect(g,wood,x-1,y-26,2,24)
  stamp(g,[
    '.....g.....','....kgk....','...kgwgk...','..kgggggk..','kkkkkkkkkkk',
    '.kgggggggk.','.krwwwwwrk.','.krwwwwwrk.','.krgggggrk.','.krgggggrk.',
    '.kkkkkkkkk.','..kgggggk..','...kkkkk...'
  ],x-5,y-36,palette)
  glow(g,x,y-29,19+Math.sin(t*3+x),'#ffac34a8')
}

function crate(g:Brush,x:number,y:number,produce?:string){
  oval(g,shadow,x,y,12,3)
  stamp(g,produce?[
    '....ll...ldd.....','...lgl..ld.rk....','..kgggrkrkrrrgk..','.krrgrrrkrkrgggk.',
    'kkrrrggrrrrkrggkk','kgggggggggggggggk','kbbbbbbbbbbbbbbbk','kgkkkgkkkgkkkgkkk',
    'kgggggggggggggggk','kkkkkkkkkkkkkkkkk'
  ]:[
    '.....kkkkkk......','....kwwwwssk.....','...kssssssssk....','..kkkkkkkkkkkk...',
    '.kwwwsskwwwsssk..','kssssssksssssssk.','kkkkkkkkkkkkkkkkk','kbbbbbbbbbbbbbbbk',
    'kgggggggggggggggk','kkkkkkkkkkkkkkkkk'
  ],x-8,y-10,produce?{...palette,r:produce}:palette)
}

function booth(g:Brush,x:number,y:number,t:number,produce?:string){
  g.save()
  g.translate(x,y)
  oval(g,shadow,0,0,33,8)
  for(const s of [-1,1]){
    rect(g,ink,s*24-2,-37,5,39)
    rect(g,wood,s*24-1,-35,2,35)
  }
  g.save()
  g.translate(produce?-6:5,-3)
  person(g,produce?'farmer':'smith',produce?'greet':'idle',Math.floor(6*t))
  g.restore()
  for(let i=-29;i<=29;i++){
    const h=Math.round(Math.abs(i)*.34)
    const striped=Math.floor((i+32)/7)%2
    const tint=produce?'#e45a43':'#21849b'
    rect(g,ink,i,h-47,1,20-h)
    if(Math.abs(i)>27)continue
    rect(g,striped?tint:cream,i,h-45,1,15-h)
    rect(g,striped?produce?'#ad314c':'#164778':gold,i,-32,1,4)
    rect(g,'#f5fbff',i,h-46,1,2)
  }
  rect(g,ink,-26,-8,53,10)
  rect(g,wood,-24,-6,49,6)
  rect(g,gold,-24,-6,49,1)
  for(let i=-1;i<=1;i++)crate(g,i*16,-4,produce)
  g.restore()
}

// Keep the market host separate from both the loading bay to the west
// and the clinic to the east. Deliveries change the square on later visits.
export function roadMarket(g:Brush,road:MountainRoad,t:number){
  booth(g,76,1,t)
  if(road.trips>=1){
    const goods=road.marketGood?goodColor(road.marketGood):cream
    booth(g,-75,-13,t,goods)
    for(let i=0;i<3;i++)crate(g,57+i*17,16-i%2*3,goods)
    g.save()
    g.translate(102,17)
    g.scale(-1,1)
    person(g,'baker','greet',Math.floor(t*6))
    g.restore()
  }
  if(road.trips>=2)for(const side of [-1,1]){
    cabin(g,side*61,113,t,true,side>0?'#ab4c59':'#188d7d')
    lamp(g,side*36,118,t)
    g.save()
    g.translate(side*76,120)
    person(g,side>0?'porter':'logger','greet',Math.floor(t*7+side))
    g.restore()
  }
  for(const [i,c] of [ink,gold,'#1a585e','#229588'].entries())
    oval(g,c,0,3,23-i*2,10-i)
  for(const side of [-1,1]){
    lamp(g,side*27,5,t)
    for(let i=0;i<3;i++){
      rect(g,ink,side*16-1,1+i*2,3,2)
      rect(g,cream,side*16,1+i*2,1,1)
    }
  }
  person(g,'grocer','greet',Math.floor(t*6))
}

// The former arena holds a luminous anvil and hammer, with the same warm
// ember as the forge that can now be seen on the other side of the pass.
export function memorial(g:Brush,t:number){
  oval(g,shadow,0,2,69,16)
  for(const s of [-1,1]){
    column(g,s*49,0,10,24)
    brazier(g,s*49,-24,t)
  }
  column(g,0,0,32,15)
  column(g,0,-9,22,17)
  stamp(g,[
    '..........kkkkkkkkkkkkkkkkkkkk.......',
    '..kkkkkkkkkwwwwwwwwwwwwwwwwwkkkkkkk..',
    '..kwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwk..',
    '...kgggggggggggggggggggggggggggggk...',
    '....kkkkgggggggggggggggggggggkkkk....',
    '........kkkkgggggggggggggbkkk........',
    '............kbbbbbbbbbbbbk...........',
    '.............kkbbbbbbbbkk............',
    '..............kbbbbbbbbk.............',
    '..............kggggggggk.............',
    '............kkggggggggggkk...........',
    '..........kkwwwwwwwwwwwwwwkk.........',
    '.........kggggggggggggggggggk........',
    '.........kkkkkkkkkkkkkkkkkkkk........'
  ],-19,-40,palette)
  shaft(g,-14,-36,23,-23,gold)
  for(let i=-8;i<=8;i++)for(let j=-5;j<=5;j++){
    const x=i+j+11,y=i-j-63
    const edge=Math.abs(i)===8||Math.abs(j)===5
    rect(g,edge?ink:Math.abs(i)===6||j===4?cream:j<0?'#b66832':gold,x,y,2,2)
  }
  glow(g,0,-43,45,'#ffaf2180')
  for(let i=0;i<24;i++){
    const q=(i/24+t*.3)%1
    rect(g,i%2?gold:cream,Math.cos(i*3.1+q)*32,-28-62*q,2,2)
  }
}

export function tradeLabels(g:Brush,road:MountainRoad,cart?:Vec){
  const m=g.getTransform()
  g.save()
  g.resetTransform()
  g.font='800 15px Barlow, "Microsoft YaHei", sans-serif'
  g.textAlign='center'
  const tag=(q:Vec,lift:number,title:string)=>{
    const x=Math.round(q.x*m.a+m.e),y=Math.round((q.y-lift)*m.d+m.f)
    const width=Math.ceil(g.measureText(title).width/2)+8
    rect(g,'#0d2339f2',x-width,y-21,width*2,23)
    rect(g,'#6dfad9',x-width,y+1,width*2,2)
    g.fillStyle=cream
    g.fillText(title,x,y-4)
  }
  tag(SITES.village,50,say('Liv','莉芙'))
  tag(SITES.boss,164,road.veteran?say('Frosthaven honors '+road.leader,'致敬霜港的英雄 '+road.leader):say('Forgeheart memorial','熔炉之心纪念碑'))
  if(cart){
    const passenger=road.phase==='toGate'&&road.guest&&road.settled===undefined
    tag(cart,-43,(passenger?road.guest+' · ':'')+cargoName(road))
  }
  g.restore()
}
