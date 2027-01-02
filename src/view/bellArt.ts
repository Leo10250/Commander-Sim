import {bellDuration,type BellHouse} from '../game/bellHouse'
import {TILT,type Frame,type Vec} from '../game/model'
import {visibility} from '../game/vision'
import {canvas,oval,rect,stamp,type Brush} from './art'
import {person,shaft} from './frontierPeople'
import {gait} from './fieldPose'
import {strideHeading} from './frontierMotion'

type Screen=(p:Vec)=>Vec
type Runner=NonNullable<BellHouse['runner']>
const ink='#19162d',wood='#9e4930',bark='#592c39',gold='#ffbe32',ivory='#fff8c9'
const p={'#':ink,w:ivory,g:gold,c:'#fff083',y:'#ffdb49',o:'#e87d25',r:'#c34937',t:wood,d:bark,
  b:'#1d6976',a:'#143758',m:'#6be9cd',h:'#ffc585',s:'#535570',v:'#acaece'}
const bell=[
  '..........#####..........',
  '.........#wgygo#.........',
  '.........#y###o#.........',
  '.......###g###o###.......',
  '......#wccccyygggo#......',
  '.....#wyggggggggoot#.....',
  '....#wygowccccggoott#....',
  '....#cggyyyygggggoot#....',
  '...#wcccwwcccccyyyggo#...',
  '...#gooooggggooooottt#...',
  '...#cywyygggggggggoot#...',
  '...#cywyygggogggggoot#...',
  '...#cywyyggotoogggoot#...',
  '...#cycyggotwotoggott#...',
  '..#gycyygggottoggggoot#..',
  '..#cycyyggggoggggggoot#..',
  '.#gcyyygggggggggggggoot#.',
  '.#oottoooooooooooooootd#.',
  '#wccccccccyyyyyyyyygggoo#',
  '#gyyyyygggggggggooooottt#',
  '.#######################.',
  '.........#wgyot#.........',
  '..........#ggo#..........',
  '...........###...........',
]
const lamp=['...###...','..#gyg#..','.#######.','#ogwwcyo#','#tywwcyt#','#tywwcyt#','#oyccygo#','.#######.','..#ggg#..','...###...']
const sleeping={...p,w:'#ffdb85',g:'#b66a40',c:'#f4a956',y:'#d98647',o:'#883f32',t:bark}
const box=['###########','#hhttttthh#','#twgggggot#','#thh##hhht#','#tto##oott#','#hhgtotghh#','#ttttttttt#','###########']
const star=['..w..','.gwg.','wwwww','.gwg.','..w..']
const heart=['.###.###.','#wrr#rrr#','#rrrrrrr#','#rrrrrrr#','.#rrrrr#.','..#rrr#..','...#r#...','....#....']
function shine(g:Brush,x:number,y:number,r:number,color:string){
  const glow=g.createRadialGradient(x,y,0,x,y,r)
  glow.addColorStop(0,color+'dd')
  glow.addColorStop(.5,color+'50')
  glow.addColorStop(1,color+'00')
  g.fillStyle=glow
  g.fillRect(x-r,y-r,r*2,r*2)
}

function beam(g:Brush,x:number,y:number,w:number,h:number){
  rect(g,ink,x-1,y-1,w+2,h+2)
  rect(g,bark,x,y,w,h)
  rect(g,wood,x,y,w-1,h-1)
  rect(g,p.h,x,y,w>h?w-1:1,w>h?1:h-1)
}

// A roadside trestle first. The new house keeps its posts and bell, then
// adds a tiled roof, a lit workshop and finally a pair of winged finials.
const drawings=new Map<number,HTMLCanvasElement>()
function tower(stage:number,stock:number){
  const key=stage*10+stock
  const cached=drawings.get(key)
  if(cached)return cached
  const g=canvas(84,84),hall=stage>1,top=hall?-46:-33
  g.translate(42,74)
  oval(g,'#23183166',1,0,hall?33:26,7)
  if(hall){
    rect(g,ink,-22,-18,45,19)
    rect(g,'#f3ae65',-21,-17,43,15)
    rect(g,bark,-21,-18,43,5)
    rect(g,ink,-6,-15,13,15)
    rect(g,stock?gold:wood,-4,-13,9,13)
    rect(g,stock?ivory:bark,-3,-11,6,11)
    rect(g,ink,-9,0,19,3)
    rect(g,p.v,-8,1,17,1)
    rect(g,'#392239',-15,top,31,27)
    rect(g,p.a,-13,top,27,26)
    for(const i of [-13,13]){
      rect(g,ink,i-4,-12,9,9)
      rect(g,stock?gold:bark,i-3,-11,7,7)
      rect(g,bark,i,-11,1,7)
      rect(g,bark,i-3,-9,7,1)
      rect(g,p.h,i-3,-4,7,1)
    }
  }
  for(const side of [-1,1]){
    const x=side*17
    beam(g,x-2,top,5,-top)
    for(const y of [top+7,-5]){
      rect(g,ink,x-3,y,7,4)
      rect(g,gold,x-2,y+1,5,2)
      rect(g,ivory,x-2,y+1,2,1)
    }
    if(hall){
      beam(g,side*22-1,-20,3,20)
      rect(g,ink,side*23,-19,1,8)
      stamp(g,lamp,side*23-4,-13,stock?p:sleeping)
    }
  }
  beam(g,-22,top-2,45,4)
  if(hall){
    // Curved, stepped eaves with sunlit tile ridges.
    for(let i=10;i>=0;i--){
      const w=7+Math.round(i*i*.16),y=top-13+i
      rect(g,ink,-w-1,y,2*w+3,2)
      rect(g,p.b,-w,y+1,w*2+1,1)
      rect(g,p.a,Math.round(w*.2),y+1,Math.round(w*.8)+1,1)
      for(const d of [-1,-.55,0,.55,1])rect(g,d<=0?p.m:p.b,d*w,y+1,1,1)
    }
    for(const y of [top-1,-18]){
      beam(g,-25,y,51,3)
      rect(g,gold,-24,y,49,1)
      for(let i=-23;i<24;i+=4)rect(g,ivory,i,y,2,1)
    }
    stamp(g,['...#...','..#w#..','.#wcg#.','#wcygo#','.#cgo#.','..#o#..','..#g#..','.#####.','.#wyg#.'],-3,top-21,p)
  }
  if(stage===3)for(const s of [-1,1]){
    g.save()
    g.scale(s,1)
    stamp(g,['..........##','........##w#','.....###wwy#','..###wwyyg#.','.#wccyygo##.','#wcggo##wy#.','#yogwwyyg#..','#gwcygo##...','#ggo##wg#...','#gycygg#....','#goo###.....','####........'],16,top-12,p)
    stamp(g,['########','#wgyygo#','#wrrrro#','#wrrrro#','#wryyro#','#wyywyc#','#wryyro#','#wrrrro#','#wr##ro#','###..###'],17,-43,p)
    g.restore()
  }
  for(let i=0;i<stock;i++)stamp(g,box,13+(i%2)*10,-5-(i>>1)*7,p)
  drawings.set(key,g.canvas)
  return g.canvas
}

function house(g:Brush,h:BellHouse,t:number){
  const stock=Math.min(4,h.stores),hinge=h.stage===1?-31:-44
  const age=h.lit===undefined?Infinity:t-h.lit
  const ringing=!h.hostile&&age>=0&&age<125,open=stock&&!h.hostile
  g.drawImage(tower(h.stage,stock),-42,-74)
  if(h.stage>1&&open)for(const x of [-23,23])shine(g,x,-9,7,'#ffbd34')
  if(open||ringing)shine(g,0,hinge+13,ringing?33:17,'#ffd240')
  g.save()
  g.translate(0,hinge)
  if(ringing)g.rotate(Math.sin(age*.23)*.44*(1-age/125))
  stamp(g,bell,-12,0,open||ringing?p:sleeping)
  g.restore()
  if(ringing)for(const side of [-1,1]){
    for(let i=0;i<2;i++){
      const r=17+(age%16)*.4+i*4
      for(let y=-6;y<=6;y++)rect(g,i?gold:ivory,side*(r-y*y*.034),hinge+13+y,2,1)
    }
  }
  if(open&&t%120<26)stamp(g,star,-11,hinge+6,p)
  if(h.families){
    g.save()
    g.translate(-18,4)
    g.scale(-.5,.5)
    person(g,'grocer',t%144<52?'greet':'idle',Math.floor(t/7))
    if(h.families>1){
      g.translate(23,-5)
      g.scale(-1,1)
      person(g,'farmer','idle',Math.floor(t/11)+3)
    }
    g.restore()
    if(h.sheltered)stamp(g,heart,-26,-23,p)
  }
  if(h.rescues){
    // A winged lantern remains lit for the people who made it back.
    stamp(g,['#.........#','#w#.....#w#','#yw#####wy#','.#gwyyywg#.','..#ywwwy#..','..#ogwgo#..','...#ogo#...','....###....'],-5,-20,p)
    shine(g,0,-17,9,'#ffcf50')
  }
  if(h.hostile){
    // Keep the existing provisions visible behind the occupation banner.
    stamp(g,['#############','#wgggggggggo#','#rrrrrrrrrrr#','#rrwwrrrwwrr#',
      '#rrrwwrwwrrr#','#rrrrwwwrrrr#','#rrrwwrwwrrr#','#rrwwrrrwwrr#',
      '#rrrrrrrrrrr#','#rrrrr#rrrrr#','#rrr#####rrr#','#r##.....##r#','##.........##'],-6,hinge+9,p)
  }
}

const hues={foot:'#ffcb45',wolf:'#7ce2ff',orchard:'#89ffaa',ember:'#ff7845'}
function courier(g:Brush,r:Runner,t:number,phase:number){
  const hue=hues[r.kind]
  const flying=r.kind==='ember',lift=phase%4===2?1:0
  if(flying){
    oval(g,'#27173877',0,0,9,2)
    g.translate(0,-15-Math.round(2*Math.sin(t*.19)))
  }
  for(let i=0;i<17;i++){
    const x=-5-i,y=-13+Math.sin(i*.4-t*.2)*2
    rect(g,ink,x,y,1,4)
    rect(g,hue,x,y+1,1,2)
  }
  person(g,r.kind==='orchard'?'grocer':'porter',flying?'fly':'walk',phase)
  if(r.kind==='wolf')stamp(g,['#.......#','#v#...#v#','#vv###vv#','#vvvvvvv#','.#######.'],-4,-24-lift,p)
  if(flying)stamp(g,['##........','#g##......','#ogg##....','.#oogw##..','.#rgoggg#.','..##rooggo','...#ogroro','....####rr'],-15,-22-lift,p)
  if(r.kind==='orchard')stamp(g,['.rr.','rrrr','rrrr','.rr.'],-1,-21-lift,p)
  shaft(g,4,-9-lift,6,0,p.b)
  shaft(g,11,-22-lift,0,19,p.g)
  stamp(g,['.###.','#hhh#','#hhh#','.###.'],8,-11-lift,p)
  shine(g,11,-22-lift,17,hue)
  stamp(g,lamp,7,-27-lift,p)
  stamp(g,star,7+lift,-30-lift,p)
}

function ward(g:Brush,r:number,age:number,still:boolean){
  const t=still?0:age
  g.save()
  g.scale(1,TILT)
  g.globalAlpha*=still?1:Math.min(1,(bellDuration-age)/24)
  const glow=g.createRadialGradient(0,0,r*.48,0,0,r)
  glow.addColorStop(0,'#ffd25204')
  glow.addColorStop(.94,'#ffdd711e')
  glow.addColorStop(1,'#ffc03f63')
  g.beginPath()
  g.arc(0,0,r,0,Math.PI*2)
  g.fillStyle=glow;g.fill()
  g.strokeStyle='#603c30a8';g.lineWidth=5;g.stroke()
  g.strokeStyle='#ffe580';g.lineWidth=2;g.stroke()
  // The bright rim runs down as the last echo fades.
  g.beginPath()
  g.arc(0,0,r-5,-Math.PI/2,-Math.PI/2+Math.PI*2*(1-t/bellDuration))
  g.strokeStyle='#ffffd4';g.stroke()
  for(let i=0;i<16;i++){
    const theta=i*Math.PI/8,x=r*Math.cos(theta),y=r*Math.sin(theta)
    if(i%4===0)stamp(g,star,x-2,y-3,p)
    else rect(g,ivory,x-1,y-2,3,4)
    if(!still)rect(g,gold,x-2,y-6-(i*11+t*.55)%27,3,4)
  }
  g.restore()
}

function relief(g:Brush,a:NonNullable<BellHouse['aid']>,age:number,still:boolean){
  const hue=hues[a.kind],time=still ? .4 : age/86,r=14+time*65
  g.globalAlpha*=1-time*time
  shine(g,0,-9,52,hue)
  for(let i=0;i<90;i++){
    const theta=i*Math.PI/45,x=r*Math.cos(theta),y=r*.61*Math.sin(theta)
    rect(g,i%3?ivory:hue,x,y,4,2)
    rect(g,hue,x*.85,y*.85,2,1)
    if(i%9===0)stamp(g,star,x*.73-2,y*.7-24*time,p)
  }
  // Echo the actual bell above the recipient, leaving their feet and
  // weapon clear even in a crowded formation.
  const lift=Math.round(-63-30*time)
  shine(g,0,lift+12,23,hue)
  stamp(g,bell,-12,lift,p)
  if(a.fromFamilies)stamp(g,heart,-4,lift+8,p)
  for(const side of [-1,1])stamp(g,star,side*17-2,lift+7,p)
}

export function bellArt(g:Brush,f:Frame,screen:Screen,z:number,reduced:boolean){
  const bells=f.basin?.journey?.road?.bells
  if(!bells?.length)return
  const hero=screen(f.heroes[0]),tick=reduced?0:f.tick
  // The messenger and the post can be on opposite sides of the fog.
  function draw(pos:Vec,scale:number,paint:()=>void){
    if(visibility(f,0,pos)!==2)return
    const pt=screen(pos)
    if(pt.x< -100*z||pt.x>g.canvas.width+100*z||pt.y< -85*z||pt.y>g.canvas.height+150*z)return
    g.save()
    g.translate(Math.round(pt.x),Math.round(pt.y))
    g.scale(scale*z,scale*z)
    g.imageSmoothingEnabled=false
    paint()
    g.restore()
  }
  for(const h of bells){
    draw(h,2,()=>{
      const pt=screen(h)
      if(Math.abs(hero.x-pt.x)<66*z&&hero.y-pt.y<32*z&&pt.y-hero.y<129*z)g.globalAlpha*=.32
      house(g,h,tick)
    })
    const r=h.runner,a=h.aid
    if(r)draw(r,1,()=>{
      const dir=strideHeading(r)??Math.atan2(r.ty-r.y,r.tx-r.x)
      if(Math.cos(dir)<0)g.scale(-1,1)
      courier(g,r,tick,gait(r.kind==='wolf'?'wolf':'warrior',h.bridge,tick*1000/60,true,reduced))
    })
    if(a&&!h.hostile&&f.tick>=a.at&&f.tick-a.at<bellDuration)draw(a,1,()=>{
      ward(g,a.radius,f.tick-a.at,reduced)
      if(f.tick-a.at<86)relief(g,a,f.tick-a.at,reduced)
    })
  }
}
