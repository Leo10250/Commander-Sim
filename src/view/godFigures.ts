import type { God } from '../game/forgotten'
import type { Weapon } from '../game/content'
import type { Worn } from '../game/treasures'
import { suit, wield } from './treasureArt'
import { canvas, oval, rect, stamp, type Brush } from './art'
import { stroke } from './unlivingFigures'

export const godSize:Record<God,{w:number;h:number}>={
  mirror:{w:102,h:102},architect:{w:152,h:122},storm:{w:154,h:134},
  sorcerer:{w:132,h:116},overlord:{w:184,h:162},
}

type Pose={weapon?:Weapon;worn?:Worn;dormant?:boolean;ghost?:boolean;wind?:number;stagger?:boolean;face?:number;phase?:number}
const {sin,cos,abs,PI,round}=Math,tau=2*PI,sides=[-1,1]
const ink='#15132d',white='#fffde3',gold='#ffc947',lemon='#fff590',copper='#c66939'
const rose='#ff7cce',ice='#88f4ff',lilac='#a68af5',mint='#71ffce',flame='#ff6239'

function gem(g:Brush,x:number,y:number,w:number,h:number,c:string,l:string,d:string){
  for(let j=-h;j<=h;j++){
    const r=round(w*(1-abs(j)/h))
    rect(g,ink,x-r-1,y+j,r*2+3,1)
    rect(g,j<1?c:d,x-r,y+j,r*2+1,1)
    rect(g,j<1?l:c,x-r,y+j,r,1)
  }
  rect(g,white,x,y-h+1,1,h)
}
function spark(g:Brush,x:number,y:number,c:string,r=3){
  rect(g,c,x-r,y,r*2+1,1)
  rect(g,c,x,y-r,1,r*2+1)
  rect(g,white,x-1,y,3,1)
  rect(g,white,x,y-1,1,3)
}
function rim(g:Brush,x:number,y:number,r:number,c:string,w=1){
  const n=round(2*r)
  for(let i=0;i<n;i++){
    const t=i*tau/n,u=t+tau/n
    stroke(g,c,w,x+cos(t)*r,y+sin(t)*r,x+cos(u)*r,y+sin(u)*r)
  }
}
// A flight feather is a pair of vanes sharing one articulated shaft.
// Rasterizing each shaft by hand keeps the edges hard at every wing angle.
function feather(g:Brush,x:number,y:number,u:number,v:number,r:number,shade:string,main:string,tip:string){
  const n=Math.max(1,round(Math.max(abs(x-u),abs(y-v))))
  const nx=(y-v)/n,ny=(u-x)/n
  for(let pass=0;pass<2;pass++)for(let j=0;j<=n;j++){
    const t=j/n,xx=x+(u-x)*t,yy=y+(v-y)*t
    const w=r*Math.min(1,.43+2*t,(1-t)*1.7)
    const dx=nx*w,dy=ny*w
    if(!pass)stroke(g,ink,4,xx-dx,yy-dy,xx+dx,yy+dy)
    else{
      stroke(g,shade,2,xx-dx,yy-dy,xx,yy)
      stroke(g,t>.88?tip:main,2,xx,yy,xx+dx,yy+dy)
    }
  }
  stroke(g,tip,1,x,y,u,v)
}
function fork(g:Brush,x:number,y:number,u:number,v:number,c:string,a:number){
  const n=Math.max(3,round(Math.hypot(u-x,v-y)/4))
  let xx=x,yy=y
  for(let i=1;i<=n;i++){
    const t=i/n,r=sin(PI*t)*3
    const dx=x+(u-x)*t+r*sin(a+i*2.5),dy=y+(v-y)*t+r*cos(a+i*3)
    stroke(g,c,3,xx,yy,dx,dy)
    stroke(g,white,1,xx,yy,dx,dy)
    xx=dx;yy=dy
  }
}

const glass={'#':ink,w:white,i:ice,p:rose,d:'#473673',s:'#8478ca',b:'#455296',g:gold,v:'#aa3d98'}

// Each of the player's six weapons has its own cut-glass silhouette.
function reflection(g:Brush,weapon:Weapon,a:number,q:number){
  if(weapon==='bow'){
    const n=round(q*6)
    const bow=[0,-14,4,-10,7,-3,7,3,4,10,0,14]
    stroke(g,ink,5,...bow)
    stroke(g,rose,3,...bow)
    stroke(g,white,1,...bow)
    stroke(g,ice,1,0,-14,-n,0,0,14)
    stroke(g,ink,3,-n,0,15-n,0)
    stroke(g,white,1,-n,0,15-n,0)
    gem(g,14-n,0,3,2,rose,white,lilac)
    return
  }
  const heavy=weapon==='greatsword',long=weapon==='spear'
  const height=heavy?25:long?26:21,base=long?10:5
  const angle=.28+.13*sin(a)-q*.4
  const x=round(height*sin(angle)),y=-round(height*cos(angle))
  const u=-round(base*sin(angle))
  stroke(g,ink,4,u,base,x,y)
  stroke(g,copper,2,u,base,x,y)
  stroke(g,gold,1,u,base,x,y)
  gem(g,u,base,1,2,rose,white,glass.v)
  if(weapon==='axes'||weapon==='hammer'){
    g.save()
    g.translate(x,y)
    if(weapon==='hammer'){
      stamp(g,[
        '..####.....####..',
        '.#wwww#####wwww#.',
        '#wiisswiiiisiiis#',
        '#wispsiwgwiispis#',
        '#wissspgwgpsssss#',
        '#sssbbspgpssbbbs#',
        '#ssbbbsbwbbsbbbd#',
        '.#bddd#bgb#dddd#.',
        '..####.###.####..'
      ],-8,-2,glass)
    }else for(const side of sides){
      g.save();g.scale(side,1)
      stamp(g,[
        '.....##..','...##pi#.','###siwi#.','#iiwwsii#','#swwibbi#',
        '#bsiibbs#','###siibs#','...#sisb#','....#sb#.','....#p#..','....##...'
      ],0,-3,glass)
      g.restore()
    }
    gem(g,0,0,2,3,rose,white,glass.v)
    g.restore()
  }else if(long){
    gem(g,x,y+3,3,6,ice,white,glass.b)
    stroke(g,glass.v,3,x-1,y+8,x-7,y+10)
    stroke(g,rose,1,x-1,y+7,x-7,y+9)
  }else{
    const w=heavy?4:2
    feather(g,-u,-5,x,y,w,glass.s,ice,white)
    stroke(g,rose,1,-u,-6,x,y+4)
    stroke(g,ink,4,-u-5,-7,-u,-5,6-u,-5)
    stroke(g,gold,2,-u-5,-7,-u,-5,6-u,-5)
    gem(g,-u,-5,2,2,rose,white,glass.v)
  }
  if(q>.3)spark(g,x,y,white,round(q*4))
}
function knight(g:Brush,a:number,q:number,weapon:Weapon,worn?:Worn){
  // Shards fan into a broken mirror behind the knight as it copies a blow.
  for(const side of sides){
    g.save();g.scale(side,1)
    for(let i=0;i<3;i++){
      const x=9+6*i+q*2,y=-31+7*i+cos(a+i)*2-q*5
      feather(g,6,-15,x,y,2,glass.d,glass.s,i%2?rose:ice)
    }
    const step=Math.max(0,round(2*side*sin(a)))
    stroke(g,ink,8,3,-14,6,-6-step,7,-4-step)
    stroke(g,glass.b,5,3,-14,6,-6-step,7,-4-step)
    stamp(g,['..####..','.#wii#..','#wibss#.','#igpib#.','#sbdbb##','#bbdddsi#','#ddddddb#','.######..'],3,-8-step,glass)
    g.restore()
  }
  g.translate(0,round(cos(a)-2*q))
  for(const side of sides){
    g.save();g.scale(side,1)
    // Polished pauldrons, bound with a gilded edge.
    stroke(g,ink,8,5,-21,11,-22,15,-16)
    stroke(g,glass.b,6,5,-21,11,-22,15,-16)
    stamp(g,['...####...','..#wiis##.','.#wiissbs#','#gwissbbd#','#bggggggg#','.########.'],5,-25,glass)
    g.restore()
  }
  stamp(g,[
    '....#########....',
    '...#iwwigiiis#...',
    '..#iwwigpgiiis#..',
    '..#siiwgwgissb#..',
    '...#bsiiigssb#...',
    '....#dbiiisd#....',
    '....#sbbibbs#....',
    '...#pppgggppp#...',
    '...#gsssisssg#...',
    '..#giisbsbsiig#..',
    '..#bssd#p#dssb#..',
    '...####vpv####...',
    '......#ppp#......',
    '.......#p#.......',
    '........#........'
  ],-8,-24,glass)
  const plume=[1,-34,-2,-38,-7,-38,-13,-34+2*sin(a),-19,-35+2*sin(a+1)]
  stroke(g,ink,5,...plume)
  stroke(g,glass.v,4,...plume)
  stroke(g,rose,2,...plume)
  stamp(g,[
    '#...............#','#i#...........#i#','#iw#....#....#wi#',
    '#diw#.##i##.#wid#','.#diw#wwiiw#wid#.','.#pdiwwwwiiiidp#.',
    '..#pwwigigiiisb#.','..#diigipigissd#.','..#ssdsgigsbbdd#.',
    '...##ddd#ddddd#..','...#wwi###iww#...','...#bpdd#ddps#...',
    '...#ddsbibssd#...','....#bssissb#....','.....#iiiii#.....',
    '......#####......',
  ],-8,-37,glass)
  if(worn?.armor){
    g.save();g.translate(0,-3);g.scale(1.34,1.54)
    suit(g,worn.armor,'idle')
    g.restore()
  }
  if(q>.55)stroke(g,rose,1,-7,-27,0,-26,7,-27)
  g.save()
  g.translate(-14-3*round(q),-17+round(sin(a)))
  stamp(g,[
    '......###......','....##www##....','..##wiisssw##..','.#wiisssssssd#.',
    '#wiisssswwssd#.', '#iiissswwissdd#','#iissspiisssdd#','#iisspwwpiisdd#',
    '#sssipwwpibbbd#','#sssiiipibbbdd#','#sswiisibbbbdd#','.#wiissibbbdd#.',
    '..#iissibbdd#..','...#ssbibdd#...','....#dbibd#....','.....#dbd#.....',
    '......#d#......','.......#.......'
  ],-7,-8,glass)
  spark(g,4*sin(a),-3+3*sin(a),white)
  g.restore()
  g.translate(15,-15-round(q*3))
  if(worn?.weapon){
    g.rotate(weapon==='bow'?0:.32-q*.92)
    g.scale(1.42,1.42)
    wield(g,worn.weapon,q>.4?'lift':'idle')
  }else reflection(g,weapon,a,q)
}

const umber='#5a3d4b',brick='#aa6242',sand='#df9960',lime='#b4f858',jade='#22856c'
function block(g:Brush,x:number,y:number,w:number,h:number,moss=false){
  rect(g,ink,x,y-1,w,h+2)
  rect(g,ink,x-1,y,w+2,h)
  rect(g,umber,x,y,w,h)
  rect(g,brick,x,y,w-2,h-2)
  rect(g,sand,x,y,w-3,h-3)
  rect(g,'#ffdc97',x,y,w-2,1)
  rect(g,'#ffbd71',x,y+1,1,h-3)
  for(let i=1;i<=w/4;i++){
    const k=(i*7+h)%(w-2)
    rect(g,i%2?brick:umber,x+k,y+1+(i*3)%(h-2),1,1)
  }
  if(moss){
    rect(g,'#225c4f',x-1,y-1,w+2,3)
    for(let i=0;i<w;i+=2){
      const n=(i*7+h)%5
      rect(g,'#509047',x+i,y-2,2,n+2)
      rect(g,i%4?lime:'#85cb50',x+i,y-2-(n%2),2,n%2+1)
    }
  }
}
function architect(g:Brush,a:number,q:number){
  const bob=round(cos(a))
  for(const d of sides){
    g.save();g.scale(d,1)
    const n=Math.max(0,round(d*sin(a)*3))
    block(g,2,-17-n,11,11)
    block(g,1,-10-n,12,6)
    block(g,2,-6-n,15,6,true)
    for(let i=0;i<3;i++)rect(g,ink,6+i*4,-3-n,1,3)
    const x=28+round(2*sin(a+d)-q*2),y=-16+round(cos(a+d)*2-24*q)
    stroke(g,ink,8,13,-32,22,-25,x,y)
    stroke(g,jade,5,13,-32,22,-25,x,y)
    stroke(g,lime,2,13,-32,22,-25,x,y)
    // Crenellations, slit windows, mossy battlements and trailing vines.
    for(let i=0;i<3;i++)block(g,13+i*5,-44+bob,4,5)
    block(g,11,-41+bob,18,11,true)
    block(g,13,-31+bob,14,5)
    for(let i=0;i<3;i++){
      rect(g,ink,14+i*5,-37+bob,2,5)
      rect(g,lime,14+i*5,-36+bob,1,2)
    }
    stroke(g,jade,2,28,-40+bob,27,-34,29,-33,28,-28+bob)
    rect(g,lime,26,-35,2,1)
    block(g,18,-25,9,8)
    block(g,x-7,y-5,14,11,true)
    for(let i=0;i<3;i++)block(g,x-7+5*i,y+3,4,7)
    block(g,x-10,y,4,6)
    rect(g,umber,x-5,y-1,10,3)
    stroke(g,lime,1,x-4,y,x+4,y)
    if(q>.1)gem(g,x,y-9-round(q*3),2,3,lime,white,jade)
    g.restore()
  }
  g.translate(0,bob)
  block(g,-10,-19,21,8)
  block(g,-13,-33,27,16)
  rect(g,umber,-10,-32,21,11)
  // The keystone hangs in the open socket. The voussoirs pull apart
  // to reveal the core when the architect raises both fists.
  for(let i=0;i<10;i++){
    const t=i*tau/10,r=10+q*2
    block(g,round(cos(t)*r)-3,round(sin(t)*r)-29,6,6)
  }
  oval(g,ink,0,-26,8,8)
  rim(g,0,-26,7,jade,2)
  for(let i=0;i<6;i++){
    const t=i*tau/6+a
    rect(g,lime,6*cos(t),-26+6*sin(t),1,1)
  }
  gem(g,0,-26,3+q,5,lime,white,jade)
  if(q>.65)spark(g,0,-26,lime,7)
  for(const side of sides)stroke(g,lime,1,8*side,-25,12*side,-25,14*side,-27)
  // A shrine with a single glowing eye beneath a hanging garden.
  block(g,-10,-47,21,12)
  for(const x of [-9,-3,4])block(g,x,-52,6,5)
  block(g,-13,-55,27,5,true)
  block(g,-4,-59,9,4)
  rect(g,ink,-9,-42,19,5)
  rect(g,jade,-8,-41,17,2)
  rect(g,lime,-5,-40,11,1)
  const eye=round(sin(a)*3)
  gem(g,eye,-40,3,3,lime,white,jade)
  for(const x of [-7,5])block(g,x,-37,3,4)
}

const cobalt='#1c3b8d',azure='#258edf',blue='#57dffa'
function storm(g:Brush,a:number,q:number){
  // The vortex keeps winding down into the ground as the body ascends.
  for(let i=0;i<13;i++){
    const t=2*a+i*.63,x=sin(t)*4,y=-i*2-2,r=2+i*.85
    stroke(g,ink,4,x-r,y+1,x+r,y-1)
    stroke(g,i%3===1?azure:cobalt,2,x-r,y+1,x+r,y-1)
    stroke(g,i%3===1?white:blue,1,x+r-4,y-2,x+r,y-2)
  }
  const flap=sin(a),y=round(flap*2-q*3)
  g.translate(0,y)
  for(const d of sides){
    g.save();g.scale(d,1)
    for(let i=0;i<3;i++){
      feather(g,3,-24,6+i*4,-4-i*4+2*cos(a+i),2,cobalt,azure,blue)
    }
    // Sweep the inner coverts and the hooked flight feathers at
    // different rates. A full charge pulls the pinions straight up.
    const lift=round(flap*6-6*q)
    for(let i=5;i>=0;i--){
      const u=35-i*2+round(sin(a+i*.48)),v=-45+i*6+lift+round(2*sin(a+i*.53))
      feather(g,6,-28-i,u,v,3,cobalt,i%2?azure:blue,i%2?blue:white)
    }
    const x=26+round(cos(a)*2),v=-35+lift
    stroke(g,ink,8,5,-28,19,-34+lift*.6,x,v)
    stroke(g,azure,6,5,-28,19,-34+lift*.6,x,v)
    stroke(g,ice,3,5,-30,19,-36+lift*.6,x,v-2)
    for(let i=0;i<4;i++){
      const u=x-5*i,z=v+lift*(i*-.13)+i*1.5
      feather(g,u-3,z,u+2,z+8,2,azure,blue,white)
    }
    gem(g,x,v,4,4,gold,lemon,copper)
    fork(g,x,v,35,-15+round(5*sin(a+d)),q>.3?gold:blue,5*a+d)
    // Curled talons grasp the storm.
    stroke(g,ink,5,4,-24,9,-19,11,-15)
    stroke(g,azure,3,4,-24,9,-19,11,-15)
    for(let i=0;i<3;i++)stroke(g,gold,2,8+i*3,-18,10+i*3,-15,9+i*3,-13)
    g.restore()
  }
  // A wheel of thunder around a white-feathered eagle.
  rim(g,0,-38,14,ink,3)
  rim(g,0,-38,14,gold)
  for(let i=0;i<8;i++)spark(g,14*cos(i*PI/4+a),-38+14*sin(i*PI/4+a),lemon,2)
  const p={'#':ink,w:white,b:azure,s:cobalt,i:ice,g:gold,d:copper}
  stamp(g,[
    '....###########....',
    '...#sbiiwwiiibs#...',
    '..#sbiwiwwwiwibs#..',
    '..#biwiigwgiwiib#..',
    '...#biwgggggwib#...',
    '..#biiiggiggiiib#..',
    '..#sbiigiiigiibs#..',
    '...#sbiigigiibs#...',
    '...#sbbiigiibbs#...',
    '....#sbbiiibbs#....',
    '.....#sbbibbs#.....',
    '......#sbbbs#......',
    '.......#sbs#.......',
    '........#s#........'
  ],-9,-31,p)
  stamp(g,[
    '..........#....#.........',
    '.........#w#..#i#........',
    '.....#..#wiw##iw#........',
    '.....#i#wiwwiwiw###......',
    '.....#wwiwwwwwwwiii#.....',
    '...###iwwwwwwwwwwwww#....',
    '....#biwwwwwwiwwwwwww##..',
    '.....#siwiiiwiiwwwwgggg#.',
    '....#biiwwib#####ggggwgg#',
    '...#sbiwwwwi##lg#ggggggd#',
    '..#sbiwiwwwii###ggggddgd#',
    '...#sbiwiwiwwwwwiiii##dg#',
    '....#biiiwwwwwwggd##..#d#',
    '...#biwiwwiwwwww##.....#.',
    '..#siwiiwwwwwii#.........',
    '...#biwiwiwwii#..........',
    '....#biwwiwwib#..........',
    '.....#biwiwib#...........',
    '......#biwib#............',
    '.......#bib#.............',
    '........#i#..............'
  ],-11,-50,{...p,l:lemon})
  gem(g,0,-24,3,5,blue,white,cobalt)
  if(q>.3)spark(g,0,-24,lemon,round(9*q))
}

const wine='#422452',purple='#6e36ac',violet='#bb69ef',teal='#168383'
function magus(g:Brush,a:number,q:number){
  // The robed figure hangs above two tiny bronze marionettes. A slash
  // across one mask is the only asymmetric shape on the puppeteer.
  const bob=round(2*cos(a)-q*4)
  g.translate(0,bob)
  const p={'#':ink,d:wine,b:purple,i:violet,o:copper,g:gold,t:teal,l:mint,w:white}
  for(const d of sides){
    g.save();g.scale(d,1)
    for(let i=0;i<4;i++){
      const x=5+2*i+round(2*sin(a+i)),y=-4-i*3+round(2*cos(a+i))
      feather(g,3+i,-27,x,y,3,wine,purple,i===3?gold:violet)
      if(i===3)gem(g,x,y+2,1,2,gold,lemon,copper)
    }
    // Long silk sleeves with their own lag behind the wrist.
    const x=21+round(sin(a+d)*2),y=-28+round(d*sin(a)*4-q*9)
    stroke(g,ink,9,5,-29,13,-23,x,y)
    stroke(g,wine,7,5,-29,13,-23,x,y)
    stroke(g,purple,4,6,-31,13,-24,x,y-1)
    feather(g,x-4,y,15,y+14+round(sin(a)*3),3,wine,purple,violet)
    stroke(g,gold,2,x-4,y-4,x-1,y+3)
    stamp(g,['.#..#..#.','#w##w##w#','#i#wi#wi#','.#wwwww#.','..#gig#..','...###...'],x-3,y-7,p)
    const u=x+round(2*cos(a*2)),v=-12+round(d*sin(a*2)*2-q*5)
    // Gilded control bar, three luminous threads and a swinging doll.
    stroke(g,ink,3,x-5,y,x+6,y-2)
    stroke(g,gold,1,x-5,y,x+6,y-2)
    for(const j of [-1,0,1])stroke(g,j?mint:teal,1,x+5*j,y-j,u+4*j,v-1)
    stamp(g,[
      '...###...','..#tlt#..','..#l#l#..','.#.###.#.',
      '#g#ogo#g#','.#tgggt#.','..#ogo#..','..#g#g#..',
      '.#g#.#g#.','.##...##.'
    ],u-4,v-3,p)
    if(q>.15)spark(g,x+5,y-2,mint,round(q*4))
    g.restore()
  }
  stamp(g,[
    '...###########...','..#igggggggggi#..','.#ibdgillligdbi#.','#bdbdgiltligdbdb#',
    '#bdbbggiliggbbdb#','.#bbdbgglggbdbb#.','..#bbdbgggbdbb#..','...#bbbgggbbb#...',
    '...#dogggggod#...','...#ggglilggg#...','...#bbogogobb#...','...#bboitiobb#...',
    '..#bddoilioddb#..','..#bdobitibodb#..','..#bdobiiibodb#..','..#dobbitibbod#..',
    '.#bdobbilibbodb#.','.#dobdbitibdbod#.','.#oggbbilibbggo#.','.#bogggiligggob#.',
    '..#bbbgggggbbb#..','...###bbibb###...','......#did#......','.......#i#.......'
  ],-8,-31,p)
  gem(g,0,-21,3,4,mint,white,teal)
  // Floating cathedral headdress.
  for(const d of sides){
    g.save();g.scale(d,1)
    feather(g,6,-33,13,-45,2,wine,purple,gold)
    feather(g,7,-34,14,-40,2,purple,violet,gold)
    gem(g,12,-33,2,3,mint,white,teal)
    g.restore()
  }
  stamp(g,[
    '.........#.........','........#g#........','....#..#gig#..#....','....#g#glilg#g#....',
    '....#ogiblbigo#....','...#ibgdblbdgbi#...','..#ibdoggiggodbi#..',
    '..#bbdggglgggdbb#..','.#bbdgo##g##ogdbb#.','.#bbdg#wwgww#gdbb#.',
    '#bbddg#iwwww#gddbb#','#bddo#wwwwwww#oddb#','#ddog#ww#ww#w#godd#',
    '.#og#wi##wi##w#go#.','.#bg#ill#wll#w#gb#.','.#bd#gwiwwwiwg#db#.',
    '..#bo#ww#w#ww#ob#..','..#bdogwiiiwgodb#..','...#bdogwiwgodb#...',
    '....#bdogwgodb#....','.....#bdogodb#.....','......#######......'
  ],-9,-49,p)
  gem(g,0,-47,2,4,mint,white,teal)
  rect(g,ink,-4,-36,3,2);rect(g,ink,2,-36,3,2)
  rect(g,mint,-3,-35,1,1);rect(g,mint,2,-35,1,1)
  stroke(g,teal,1,-3,-34,-2,-33,-3,-32)
}

const ember='#8f2048',ruby='#de3242',night='#33193f',obsidian='#4c2c58'
function overlord(g:Brush,a:number,q:number,phase:number){
  const bob=round(sin(a)*2-3*q)
  g.translate(0,bob)
  // Each wing fans out from under the eclipsed sun. Its tips trace
  // a second, slower curve than the upper edge of the mantle.
  for(const d of sides){
    g.save();g.scale(d,1)
    const lift=round(sin(a)*4-5*q)
    for(let i=0;i<4;i++){
      const x=4+i*5+round(2*sin(a+i)),y=-5-i*3+round(sin(a+i)*2)
      feather(g,3+i,-31,x,y,4,ink,night,i%2?ember:ruby)
      gem(g,x,y,1,2,flame,gold,ruby)
    }
    for(let i=6;i>=0;i--){
      const x=41-round(i*1.5)+round(cos(a-i*.43)*2)
      const y=-62+7*i+lift+round(sin(a+i*.33)*3)
      feather(g,9,-36,x,y,4,night,obsidian,i<2?flame:ember)
      gem(g,x,y,1,2,gold,lemon,copper)
    }
    for(let i=0;i<5;i++)feather(g,11,-38,33-i*2,-56+i*7+lift,3,ember,ruby,flame)
    g.restore()
  }
  // The eclipse expands over the ribs. Its animated corona sits behind
  // the face, gauntlets and open eye rather than covering them.
  const r=23+round(q*2),y=-39
  oval(g,ink,0,y,r+2,r+2)
  rim(g,0,y,r,flame,3)
  rim(g,0,y,r,gold)
  for(let i=0;i<24;i++){
    const t=i*tau/24+a*.5,x=cos(t),v=sin(t),s=r+(i%3===0?6:3)
    stroke(g,ink,4,x*(r+2),y+v*(r+2),x*s,y+v*s)
    stroke(g,i%3===0?gold:flame,2,x*r,y+v*r,x*s,y+v*s)
    if(i%3===0)spark(g,x*s,y+v*s,lemon,2)
  }
  for(let i=0;i<34;i++){
    const t=2.4*i-a,w=13+(i*13)%9
    rect(g,i%2?gold:ember,w*cos(t),y+w*sin(t),1,1)
  }
  const p={'#':ink,w:white,d:night,v:obsidian,o:copper,g:gold,r:ruby,f:flame,l:lemon,b:ember}
  for(const d of sides){
    g.save();g.scale(d,1)
    const pose=phase===2?1:phase===1?d:0
    const x=29+round(3*cos(a+d)),v=-23+round(3*sin(a+d)-q*(14+10*pose))
    stroke(g,ink,9,9,-29,18,-19,x,v)
    stroke(g,obsidian,7,9,-29,18,-19,x,v)
    stroke(g,ember,3,9,-31,18,-21,x,v-2)
    gem(g,18,-19,4,5,gold,lemon,copper)
    for(let i=0;i<3;i++){
      feather(g,8,-46,22,-43+i*6,3,ember,ruby,gold)
      feather(g,6,-29,14,-25+i*6,3,obsidian,night,copper)
    }
    g.save();g.translate(x,v)
    stamp(g,[
      '............#..','..#......#.#g#.','.#g#...##g##g#.','.#g#..#g#g##o#.',
      '.#g#..#oog#go#.','.#oo##oggggo#..','..#ogggllggo#..','..#goofrgoog#..',
      '...#googgoo#...','....#oggggo#...','.....#oooo#....','......####.....'
    ],-7,-7,p)
    if(q>.1){
      const h=round(3+q*3)
      oval(g,ink,0,-12,h+1,h+1)
      oval(g,ruby,0,-12,h,h)
      oval(g,gold,0,-13,h-1,h-1)
      oval(g,ink,-1,-14,h-2,h-2)
      spark(g,3,-11,white,2)
    }
    g.restore()
    // Cloisonné crown and horns, including two raised solar blades.
    stroke(g,ink,6,5,-52,14,-57,20,-65,19,-69)
    stroke(g,copper,4,5,-52,14,-57,20,-65,19,-69)
    stroke(g,gold,2,5,-53,14,-58,19,-65,19,-69)
    feather(g,3,-54,11,-69,3,ember,flame,gold)
    g.restore()
  }
  stamp(g,[
    '..........#..........','.........#g#.........','........#glg#........',
    '....#..#glllg#..#....','....#g#glfrflg#g#....','...#goglfrrrflgog#...',
    '...#rgoglfrflgogr#...','..#vbrgoglflgogrbv#..','..#vbbrgoglgogrbbv#..',
    '.#vdvbbrgggggrbbvdv#.','.#vvddvbbgggbbvddvv#.','.#gvvddvvbgbvvddvvg#.',
    '..#ggrvvvvbvvvvrgg#..','..#bggglggggglgggb#..','...#db#llogoll#bd#...',
    '...#vd##wf#fw##dv#...','....#vdd#rgr#ddv#....','.....#dbbgggbbd#.....',
    '......#dbrgrbd#......','.......#dbgbd#.......','........#ogo#........',
    '.........#g#.........','..........#..........'
  ],-10,-71,p)
  gem(g,0,-66,3,5,flame,lemon,ember)
  rim(g,0,y,14,ember,3)
  rim(g,0,y,14,q>.5?lemon:gold)
  for(let j=0;j<12;j++){
    const t=j*PI/6+a
    stroke(g,flame,1,15*cos(t),y+15*sin(t),17*cos(t),y+17*sin(t))
  }
  const open=round(4+q*3+sin(a)),u=round(3*cos(a))
  oval(g,ember,0,y,14,open+4)
  oval(g,flame,0,y,13,open+2)
  oval(g,lemon,0,y,12,open)
  gem(g,u,y,4,open+1,ruby,flame,night)
  rect(g,ink,u-1,y-open+1,3,open*2-1)
  spark(g,u+2,y-2,white,2)
  gem(g,0,-22,4,7,flame,lemon,ember)
  gem(g,0,-10+round(cos(a)),2,4,gold,lemon,ruby)
}

// Keep the statue's carved detail and the twin's spectral highlights in
// the same value range as each other. These palettes are baked once per pose.
function recolor(g:Brush,dormant:boolean){
  const image=g.getImageData(0,0,g.canvas.width,g.canvas.height),data=image.data
  const colors=dormant?
    [[30,34,55],[52,61,77],[69,81,90],[87,100,106],[112,129,130],[141,153,145],[170,177,153],[201,201,172]]:
    [[32,14,54],[68,28,106],[86,38,142],[110,46,180],[157,65,214],[181,108,249],[225,152,255],[255,221,250]]
  for(let i=0;i<data.length;i+=4){
    if(!data[i+3])continue
    const k=(data[i]*3+data[i+1]*4+data[i+2])>>8
    const color=colors[k]
    data[i]=color[0];data[i+1]=color[1];data[i+2]=color[2]
  }
  g.putImageData(image,0,0)
}

// Build each pose in the same low-resolution pixel grid as the soldiers.
// Only nearby, visible guardians request frames. Charge and stagger change
// the sprite itself, including the silhouette, while the position is smooth.
const cache=new Map<string,HTMLCanvasElement>()
function figure(kind:God,tick:number,opts:Pose){
  const dormant=!!opts.dormant,ghost=!!opts.ghost,stagger=!dormant && !!opts.stagger
  const frame=dormant?0:Math.floor(tick/4)%24
  const weapon=kind==='mirror'?opts.weapon??'sword':'sword'
  const q=dormant||stagger?0:round((opts.wind??0)*10)/10
  const phase=kind==='overlord'?opts.phase??0:0
  const key=[kind,frame,weapon,opts.worn?.weapon,opts.worn?.armor,q,phase,dormant,ghost,stagger].join('/')
  const found=cache.get(key)
  if(found)return found
  const g=canvas(110,96),a=frame*tau/24
  g.translate(55,89)
  if(stagger){
    g.translate(round(1.5*sin(3*a)),0)
    g.scale(1,.83)
  }
  switch(kind){
    case 'mirror':knight(g,a,q,weapon,opts.worn);break
    case 'architect':architect(g,a,q);break
    case 'storm':storm(g,a,q);break
    case 'sorcerer':magus(g,a,q);break
    case 'overlord':overlord(g,a,q,phase);break
  }
  if(dormant||ghost)recolor(g,dormant)
  if(cache.size>=192)cache.delete(cache.keys().next().value!)
  cache.set(key,g.canvas)
  return g.canvas
}

export function drawGod(g:Brush,kind:God,tick:number,opts:Pose={}){
  const art=figure(kind,tick,opts)
  g.save()
  g.imageSmoothingEnabled=false
  if(cos(opts.face??0)<0)g.scale(-1,1)
  g.drawImage(art,-110,-178,220,192)
  g.restore()
}

const portraits=new Map<God,string>()
export function godImage(kind:God){
  if(typeof document==='undefined')return
  if(!portraits.has(kind))portraits.set(kind,'<img alt="" src="'+godPortrait(kind).toDataURL()+'">')
  return portraits.get(kind)!
}

export function godPortrait(kind:God,tick=0,weapon:Weapon='sword',worn?:Worn){
  const g=canvas(192,164),size=godSize[kind]
  const h=kind==='mirror'&&weapon==='sword'?88:size.h
  const bow=kind==='mirror'&&weapon==='bow'
  const s=Math.min(186/(bow?120:size.w),154/h)
  g.translate(96-(bow?14:0),82+round(h*s*.5))
  g.scale(s,s)
  drawGod(g,kind,tick,{weapon,worn})
  return g.canvas
}
