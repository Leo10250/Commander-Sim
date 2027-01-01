import type { Side } from '../game/model'
import { colors, darks, lights, oval, rect, stamp, type Brush, type Pose } from './art'
import type { Attire } from './livery'
import { standard, uniform } from './regalia'
import { glint, hull, type Hull } from './alienArt'

const ink='#15172f', white='#fffee1', mint='#66ffdf', amber='#ffa025'
const wave=[0,1,2,1,0,-1,-2,-1]
const paint=(s:Side,gear:number)=>({
  '#':ink, c:colors[s], d:darks[s], l:lights[s], w:white,
  h:gear>1?'#fff496':gear?'#f6ffff':'#d4ebf4',
  m:gear>1?'#efae40':gear?'#a5d7ff':'#8197b1',
  s:gear>1?'#9a5528':gear?'#5371a0':'#465372',
  a:'#ebad59', b:'#a5542c', u:'#5e3440', o:amber, g:'#ffdb5d',
  j:mint,
})
type Metal=ReturnType<typeof paint>
type Motion={ f:number; turn:number; move:boolean; raise:boolean; strike:boolean; rest:boolean }

// Stepped shafts through integer endpoints keep diagonals sharp at 1x.
function line(g:Brush,color:string,x:number,y:number,tx:number,ty:number,size=1){
  const n=Math.max(1,Math.abs(tx-x),Math.abs(ty-y)), offset=Math.floor(size/2)
  for(let i=0;i<=n;i++)
    rect(g,color,x+(tx-x)*i/n-offset,y+(ty-y)*i/n-offset,size,size)
}

function wheel(g:Brush,p:Metal,x:number,r:number,f:number,wood:boolean,lift=0){
  const y=1-r-lift
  oval(g,ink,x,y,r,r)
  oval(g,wood?p.b:p.s,x,y,r-1,r-1)
  oval(g,ink,x,y,r-2,r-2)
  for(let i=0;i<4;i++){
    const a=(i+f/8)*Math.PI*.5
    line(g,wood?p.a:p.m,x,y,x+Math.round(Math.cos(a)*(r-2)),y+Math.round(Math.sin(a)*(r-2)))
  }
  rect(g,ink,x-1,y-1,3,3)
  rect(g,wood?p.g:p.h,x,y,1,1)
}

function flash(g:Brush,x:number,y:number,r:number,color:string){
  rect(g,color,x-1,y-r,3,2*r+1)
  rect(g,color,x-r,y-1,2*r+1,3)
  rect(g,white,x-1,y-1,3,3)
}

function bike(g:Brush,p:Metal,a:Motion){
  const {strike,raise,rest,turn,f,move}=a
  const lift=raise?4:strike?2:0
  const bob=lift?1:move && f%4===2?1:0
  wheel(g,p,-10,6,turn,false)
  wheel(g,p,10,6,turn,false,lift)
  // Swing arm, sprung fork and twin exhausts.
  line(g,ink,-10,-5,3,-6,4)
  line(g,p.h,-10,-6,3,-7,1)
  line(g,ink,10,-5-lift,5,-14-bob,4)
  line(g,p.m,10,-5-lift,5,-14-bob,2)
  if(move || strike){
    const n=4+(f%3)*2
    rect(g,p.o,-16-n,-9,n+2,3)
    rect(g,p.w,-14-n,-8,n,1)
  }
  g.translate(0,-bob)
  stamp(g,[
    '##..............######..',
    '#h#########...##hllllc#.',
    '.#mmlccccc####cccccccgw#',
    '..###ddcccddccllcdddggw#',
    '.....##mmmdddccccdd####.',
    '....###sss####ddd##.....',
    '..##hmmssm#..####.......',
    '.#mss######.............',
    '..###...................',
  ],-16,-13,p)
  // Racing scarf streams behind the visor. The gun bracer slides
  // separately from the fork so the shot remains level over bumps.
  const y=-18+wave[f]
  line(g,ink,-7,-16,-17,y,4)
  line(g,p.o,-7,-16,-17,y,2)
  line(g,p.g,-17,y,-21,-17,2)
  stamp(g,[
    '....#######..','...#hhlcccc#.','..#hlccccccd#','..#lcd######.',
    '..#cd#hjjjt#.','...#d######..','...###mccc#..','..#clc####...',
    '.#cccdmmmh#..','#cdcd######..','#dd##mmmmm#..','.##..##ss#...',
    '......#sd#...','......#dd##..','......#####..',
  ],-8+(rest?-2:0),-23,p)
  const end=strike?14:17
  rect(g,ink,2,-17,end-1,4)
  rect(g,p.m,3,-16,end-3,1)
  rect(g,p.c,2,-15,5,2)
  rect(g,ink,end-3,-18,4,5)
  rect(g,p.h,end-2,-17,2,2)
  if(strike)flash(g,end+4,-16,4,p.o)
}

function tank(g:Brush,p:Metal,a:Motion){
  const {f,turn,move,raise,strike,rest}=a
  // The assault tank's weapon is the reinforced, toothed prow.
  oval(g,ink,0,-5,21,7)
  rect(g,ink,-15,-12,30,14)
  for(let x=-14;x<=14;x+=7){
    oval(g,p.s,x,-5,4,4)
    oval(g,ink,x,-5,3,3)
    rect(g,p.m,x-1,-6,3,3)
  }
  for(let k=0;k<8;k++){
    rect(g,p.s,-16+k*4+(turn%4),-1,3,2)
    rect(g,p.s,-16+k*4-(turn%4),-11,3,1)
  }
  // A rolling track sheds road dust; the two stacks vent in sequence.
  if(move || strike)for(let i=0;i<3;i++){
    const k=(turn+i*3)%8
    rect(g,'#eab175bd',-18-k,1-(k>>1),3+(k>>2),2)
  }
  const kick=rest?-2:raise?-1:strike?1:0
  g.translate(kick,raise?1:0)
  for(const x of [-19,-15]){
    rect(g,ink,x,-24,4,12)
    rect(g,p.m,x+1,-22,2,7)
    if(raise || move || strike){
      const puff=(f+(x+19))%8
      oval(g,'#e4eef49e',x+2-Math.floor(puff*.7),-24-puff,1+(puff>>2),2)
    }
  }
  rect(g,ink,-21,-17,39,9)
  rect(g,p.c,-20,-16,37,6)
  rect(g,p.l,-19,-16,35,2)
  rect(g,p.d,-18,-12,33,2)
  for(const x of [-16,-7,2,11]){
    rect(g,ink,x-2,-14,6,7)
    rect(g,p.m,x-1,-13,4,5)
    rect(g,p.h,x-1,-13,4,1)
    rect(g,p.s,x,-11,2,2)
  }
  stamp(g,[
    '.....#########.........','....#hhmmlccc#.........','...###########.........',
    '..#hhhlccccccl###......','.#llccccccccccccd##....','#ccdccccccdd######d#...',
    '#cd####cccd#hjjjt#md#..','#dd#gg#cccd#######md##.','#sd#gg#dddcccccddddds#.',
    '.##d##ddddddddddds###..','..#################....',
  ],-11,-27,p)
  rect(g,raise?p.o:p.j,-1+Math.round(wave[f]),-21,2,1)
  const barrel=rest?21:25
  rect(g,ink,8,-23,barrel-8,5)
  rect(g,p.m,10,-22,barrel-10,3)
  rect(g,p.h,11,-22,barrel-11,1)
  rect(g,ink,barrel-3,-24,5,7)
  rect(g,p.s,barrel-2,-23,3,5)
  rect(g,p.h,barrel-2,-23,3,1)
  stamp(g,[
    '.#####.....', '.#hhmh#....', '.#s#hms#...', '#gg##hms#..', '#mggo#ms#..',
    '#ms#go#s#..', '#ms#ggom#..', '#m#gggmss#.', '#hmmhmhhm##','#ssmmsmmsm#',
    '#mm##mm##m#','###.###.###',
  ],raise?13:strike?18:15,-11,p)
  if(raise || strike)for(const y of [-14,-10])rect(g,white,15,y,3,1)
  if(strike)for(let i=0;i<4;i++)rect(g,p.o,23+(i+f)%5,-10+i*3,2,2)
}

function artillery(g:Brush,p:Metal,a:Motion){
  const {turn,raise,strike,rest}=a
  // Trail digs in, cannon elevates, breech kicks back down its rails.
  line(g,ink,-3,-9,-22,raise?0:-3,5)
  line(g,p.m,-3,-9,-22,raise?0:-3,3)
  rect(g,ink,-24,raise?-4:-7,4,6)
  rect(g,p.h,-23,raise?-3:-6,2,3)
  const x=strike?13:raise?17:rest?19:23, y=strike?-24:raise?-33:rest?-26:-24
  line(g,ink,-10,-9,x,y,8)
  line(g,p.s,-10,-9,x,y,6)
  line(g,p.m,-10,-10,x,y-1,4)
  line(g,p.h,-10,-11,x,y-2,1)
  line(g,ink,-7,-10,5,-18,11)
  line(g,p.c,-7,-10,5,-18,8)
  line(g,p.l,-7,-12,5,-20,2)
  stamp(g,['..######.','.#hmmsms#','#hmm#sms#','#mm#smss#','#s#msss#.','#msss##..','.####....'],x-5,y-4,p)
  if(strike){
    line(g,p.o,x+1,y-2,x+12,y-12,4)
    line(g,p.g,x+5,y-6,x+10,y-10,3)
    flash(g,x+5,y-5,7,p.o)
  }else if(rest){
    oval(g,'#eedcc4b3',x+4,y-4,4,3)
    oval(g,'#fff3d981',x+8,y-8+(a.f&1),3,2)
    rect(g,p.o,x+4,y-6,2,2)
  }
  // Brass sight mirrors the elevation of the barrel.
  rect(g,ink,0,-22,4,8)
  rect(g,p.o,1,-21,2,6)
  rect(g,ink,-2,-23,8,4)
  rect(g,p.m,-1,-22,5,2)
  rect(g,raise?p.o:p.j,4,-22,2,2)
  stamp(g,[
    '........#######......','......##hllccc#......','.....#hlcccccd#......',
    '#####hlcccddcd#......','#mmmlcccc#gg#d##.....','#scclcccd#gg#cc######',
    '#dddddddd####ddddddd#','#####################',
  ],-11,-17,p)
  wheel(g,p,9,5,turn,false)
  wheel(g,p,-5,8,turn,false)
}

function siege(g:Brush,p:Metal,a:Motion,ram:boolean){
  const {turn,strike,rest,raise}=a
  rect(g,ink,-17,-10,34,7)
  rect(g,p.b,-16,-9,32,5)
  rect(g,p.a,-16,-9,32,2)
  if(ram){
    // Suspended bronze ram. The head and its curled horn travel on
    // two slings, independent from the reinforced roof and wheels.
    const dx=raise?-6:strike?6:rest?2:a.move?wave[a.f]:0
    for(const x of [-12,9]){
      rect(g,ink,x-1,-23,5,16)
      rect(g,p.a,x,-23,3,15)
      rect(g,p.b,x+2,-22,1,13)
      line(g,ink,x,-24,x+dx,-13,3)
      line(g,p.m,x,-24,x+dx,-13)
      for(let i=1;i<4;i++)rect(g,p.h,x+Math.round(dx*i/4)-1,-25+i*3,2,1)
    }
    rect(g,ink,-14+dx,-17,32,7)
    rect(g,p.b,-13+dx,-16,29,5)
    rect(g,p.a,-13+dx,-16,29,1)
    rect(g,p.u,-9+dx,-12,13,1)
    for(let i=0;i<3;i++)rect(g,p.a,dx-7+i*4,-14+i%2,3,1)
    for(const x of [-11,5]){
      rect(g,ink,x+dx,-17,4,7)
      rect(g,p.m,x+1+dx,-16,2,5)
    }
    stamp(g,[
      '....######.....','..##wwgggo#....','.#wggouuugo#...','#wgougggo#ms#..',
      '#gguguugogmh#..','#ggugo#googmm#.','#oguuooo##og#m#','.#ogguuu#mh#om#',
      '..#ogggg#msmmh#','...#oooo#ssmm##','....###mmss##..','......#sm##....',
      '.......##......',
    ],10+dx,-21,p)
    for(let i=0;i<7;i++){
      const x=-10-i,w=21+i*2
      rect(g,ink,x-1,-29+i,2+w,2)
      rect(g,i===0?p.h:i===3?p.l:i>3?p.d:p.c,x,-29+i,w,1)
      if(i!==3)for(let j=-1;j<2;j++)rect(g,p.m,j*8+i*j,-29+i,2,1)
    }
    rect(g,ink,-18,-23,36,3)
    rect(g,p.s,-17,-22,34,1)
    stamp(g,['..###..','.#wgg#.','#wg#og#','..#go#.','..##...'],-3,-27,p)
    if(strike)for(let i=0;i<3;i++)rect(g,p.o,26+(a.f+i)%4,-24+i*3,2,2)
    wheel(g,p,0,4,turn,true)
  }else{
    const x=raise?-19:strike?12:rest?5:-12,y=raise?-22:strike?-34:rest?-32:-28+Math.round(wave[turn]*.5)
    if(strike)for(let i=0;i<4;i++)rect(g,p.a,i*3,-33-i*2,2,2)
    line(g,ink,-9,-9,0,-19,5);line(g,p.a,-9,-9,0,-19,3)
    line(g,ink,10,-8,0,-19,5);line(g,p.b,10,-8,0,-19,3)
    line(g,ink,3,-10,x,y,5)
    line(g,p.b,3,-10,x,y,3)
    line(g,p.a,2,-10,x-1,y,1)
    if(!strike&&!rest){
      oval(g,ink,x,y-3,6,6)
      oval(g,p.s,x,y-3,5,5)
      stamp(g,['.hhh.','hmmhs','hmms.','sms..'],x-4,y-7,p)
      line(g,p.u,x-4,y,-9,-8)
    }
    stamp(g,['##.........##','#m#########m#','#hmaaaaaaamh#','.##cclllcc##.','...#######...'],x-6,y-3,p)
    stamp(g,['..#####..','.#hhmmh#.','#m#ccc#m#','#hc#w#cm#','#m#ccc#s#','.#mmssm#.','..#####..'],-4,-20,p)
    for(const x of [-15,12])rect(g,p.c,x,-11,4,6)
  }
  wheel(g,p,-11,5,turn,true)
  wheel(g,p,11,5,turn,true)
}

// The siege rig walks on two pairs of legs. Only the far pair crosses
// beneath the hull. The front knees spread to brace the descending rails.
function mortar(g:Brush,p:Hull,a:Motion){
  const {f,move,raise,strike,rest}=a
  for(const d of [-1,1]){
    g.save();g.scale(d,1)
    const t=move?(f+(d<0?4:0))&7:0
    const x=11+(raise?3:0)+wave[t],lift=move?Math.max(0,wave[(t+2)&7]):0
    stamp(g,[
      '#######..','#svkkvk#.','.#vssvv#.','..##kvk#.','...#kkv##',
      '..#vsvvv#','..#skkkk#','..#######',
    ],2-wave[t],-8-(move?Math.max(0,wave[(t+6)&7]):0),p)
    line(g,p['#'],4,-9,x,-12-lift,7)
    line(g,p.s,4,-10,x,-13-lift,3)
    stamp(g,[
      '...######....','..#rrrhmv#...','.#haccdcms#..','#macddk#vm#..','#ssd##t#sv#..',
      '.#vk######...','..###vsmm#...','.....#vhm#...','......#mmv#..','......#vss#..',
      '.....##kvs##.','....#smmaaav#','...#mvkkkksv#','...#v#teeet##','...#########.',
    ],x-4,-14-lift,p)
    g.restore()
  }
  const bob=raise?1:strike?2:move&&f%4===2?-1:0
  g.translate(strike?-2:0,bob)
  const tx=raise?8:strike?9:12,ty=raise?-34:strike?-25:rest?-27:-30
  for(const side of [-1,1]){
    const gap=side*(raise?7:5),x=tx+gap,Y=ty+Math.round(gap/2)
    const X=gap-3
    line(g,p['#'],X,-15,x,Y,8)
    line(g,p.v,X,-15,x,Y,6)
    line(g,p.c,X-1,-16,x-1,Y-1,4)
    line(g,p.h,X-2,-17,x-2,Y-2)
    line(g,rest?p.b:p.e,X+1,-15,x+1,Y)
    // A second sleeve slides back inside the housing on recoil.
    const sleeve=strike ? .3 : raise ? .66 : .5
    const u=Math.round(X+(x-X)*sleeve),v=Math.round(-15+(Y+15)*sleeve)
    stamp(g,[
      '..#######..','.#wrrrahm#.','#hmmaasmsv#','#mccddkmsv#',
      '#scddkv#ek#','.#dvkv#et#.','..#k##kt#..','.....###...',
    ],u-5,v-3,p)
    stamp(g,[
      '...#####..','..#wrrra#.','.#haammsv#','#mccdv#tk#',
      '#scdv#ee#.','#svk#bt#..','.#vsv##...','..###.....',
    ],x-5,Y-4,p)
  }
  if(!rest){
    const x=tx+(strike?6:0),y=ty-(strike?11:0),r=raise||strike?7:4
    oval(g,'#53ffd62b',x,y,r+3,r+3)
    oval(g,p.b,x,y,r,r)
    oval(g,p.t,x,y,r-1,r-1)
    oval(g,p.e,x,y-1,r-2,r-2)
    glint(g,p,x-1,y-1,r-1)
    if(raise||strike){
      rect(g,p.j,x+3,y-5,2,2)
      rect(g,p.j,x+4,y-3,1,2)
      rect(g,p.e,x-4+wave[f],y-10,2,2)
    }
  }
  stamp(g,[
    '.........#########..........','......###whhhhhhhm##........','....##whrraaammmsvsh##......',
    '...#whhammmlcccccdvsmh#.....','..#mmllcccccccccccdvkms##...','.#mccccccd##########vkkvs#..',
    '.#sccdvk##kbtttteettb#ssv#..','#hsdv#sk#btejwwjjjeet#kvms#.','#msv#emt#ktteeeeeettb#kvvs#.',
    '.#s##vt##vk##########sv###..','..##.###sssmhammmahmmv#.....','......#vkddssssssssvk#......',
    '......##vkkddccccdv##.......','........###kvvvkk##.........','...........######...........',
  ],-13,-21,p)
  if(!strike)rect(g,p.w,-1+f,-14,2,1)
}

function aegis(g:Brush,p:Hull,a:Motion){
  const {f,raise,strike,rest}=a
  for(const d of [-1,1]){
    g.save();g.scale(d,1)
    const out=strike?6:raise?4:rest?-1:0
    const y=-12+Math.round(wave[(f+4)&7]*.5)
    if(raise||strike){
      for(let i=0;i<14;i++){
        const w=20-i+(strike?3:0)
        rect(g,'#49ffcb4a',2,i-1,w-2,1)
        rect(g,p.e,w-1,i-1,2,2)
      }
      line(g,p.j,11,12,3,15)
      line(g,p.t,16,0,7,10)
    }
    line(g,p['#'],5,0,10+out,y+6,4)
    line(g,p.m,5,0,10+out,y+6,2)
    rect(g,p.t,11+out,y+11,3,7+f%3)
    rect(g,p.j,12+out,y+10,1,6+f%3)
    stamp(g,[
      '.........##','.......##r#','.....##ras#','...##whamv#','..#hrmlcv#.',
      '.#amlcccd#.', '#accdccd##.', '#scdddv#ms#','#vdvk#hmv#.', '.#v#ekmv#..',
      '.#s#jtvs#..','.#v#etvs#..','..#sv#s#...','...##.#....',
    ],8+out,y,p)
    g.restore()
  }
  stamp(g,[
    '.......###.......','.....##whm##.....','...##whraram##...','.##whammvmmamh##.',
    '#hmlccccdcccclmh#','#mcccc##e##ccccm#','#svc##tejje##cvs#',
    '#mvk#bejjjet#kvm#','.#sk#betjetb#ks#.','.#mv#kteeetk#vm#.','..#sv#kbetk#vs#..',
    '...#lc##b##cl#...','....#cc###cc#....','.....#mcccm#.....','......#sms#......',
    '.......#v#.......','........#........',
  ],-8,-7,p)
  if(strike)glint(g,p,0,1,6)
}

function repair(g:Brush,p:Hull,a:Motion){
  const {f,raise,strike,rest}=a
  for(const d of [-1,1]){
    g.save();g.scale(d,1)
    const x=raise?13:strike?7:rest?9:10,y=strike?11:rest?6:9
    line(g,p['#'],4,0,x,5,5);line(g,p.s,4,0,x,5,3)
    line(g,p['#'],x,5,x-4,y,4);line(g,p.m,x,5,x-4,y,2)
    stamp(g,['.####.','#hmmv#','#s#tk#','.###v#','....#.'],x-3,3,p)
    rect(g,p.e,x-5,y-1,2,2)
    const height=-10+Math.round(wave[(f+2)&7]*.5)
    stamp(g,[
      '...#####..','..#wrrah#.','.#hmlccmv#','#mlccccdv#','#scddkvv#.',
      '#vk##te#..','##.#jej#..','...#tet#..','....###...',
    ],6,height,p)
    rect(g,p.t,11,height+8,2,3+f%3)
    rect(g,p.j,11,height+8,1,2+f%2)
    g.restore()
  }
  stamp(g,[
    '.....#######.....','...##wrrrrrh##...','..#whmaaaaamsm#..','.#hmlccccccclms#.',
    '#hmcc#######ccmh#','#mcc#kkjeekk#ccm#','#sc#kkkjeekkk#cs#','#md#keejjjeek#dm#',
    '.#s#keejjjeek#s#.','.#v#kkkjeekkk#v#.','..#mvkkjeekkvm#..','...#sm#####ms#...',
    '....##smmms##....','......#####......',
  ],-8,-8,p)
  if(raise||strike){
    glint(g,p,0,10,strike?5:3)
    rect(g,p.j,4,8,1,2)
    rect(g,p.e,-5,11,2,1)
  }
}

function interceptor(g:Brush,p:Hull,a:Motion){
  const {move,f,strike,raise}=a
  // Independent exhausts leave an open notch between the swept wings.
  for(const d of [-1,1]){
    g.save();g.scale(1,d)
    const y=raise?7:move?4:5,flare=(move?9:5)+(f+(d>0?2:0))%3
    rect(g,p.t,-17-flare,y-1,flare,3)
    rect(g,p.e,-18-flare,y,flare+1,1)
    rect(g,p.j,-15-flare,y,flare,1)
    stamp(g,[
      '..........#############....','........##llccchrrrhamms##.','......##llccccccdddmmsssvv#',
      '....##hmccccccddvv########.','..##hrmcccccddvv##.........','.#hamcccccddvv##...........',
      '#rmcccccddvv##.............','#mccddmmmss#...............','#ssmmms####................',
      '#ms####....................','###........................',
    ],-18,y-2,p)
    stamp(g,[
      '...#########......','..#hrrrammmh####..','.#mv#cccccccccds##',
      '#etk#ddddddvvvkkk#','#jjk#mmsss#######.','#btv#sv###........',
      '.######...........',
    ],-18,y-3,p)
    g.restore()
  }
  stamp(g,[
    '...........##########...............','........###hwrrrrmmms##.............',
    '....####mmsvkbbtttttbk##............','..##whhhmsv#bejjjjjeeebk##..........',
    '.#hmcccdsv#kbeeeettttbkvsm##........','#mcccddvsk###bbbbbbk#hrrrmmm###.....',
    '#svvvk##aaam########mlcccccccmh###..','.###svk##ssmllccccccccccdddmmsvv###.',
    '....##vkk###vvvddddddddvvvkk####....','......####..################........',
  ],-13,-5,p)
  if(raise)glint(g,p,21,1,3)
  if(strike){
    rect(g,p.e,20,1,11,2)
    glint(g,p,24,1,6)
  }
}

// Two different silhouettes on the same hover pin. A raider folds its
// claws around a moving iris. A flagship carries a vaulted glass canopy.
function saucer(g:Brush,metal:Hull,a:Motion,hostile:boolean){
  const {raise,strike,rest,f}=a,active=raise||strike
  const p=hostile?{
    ...metal,c:'#8d48e5',d:'#48248a',l:'#c986ff',
    b:'#6d164b',t:'#d22081',e:'#ff599d',j:'#ffcecb',
  }:metal
  const gap=active?3:rest?-1:0
  for(const d of [-1,1]){
    g.save();g.scale(d,1)
    if(hostile){
      stamp(g,[
        '..........##','.........#r#','........#ha#','......##hms#','.....#armms#',
        '...##amccdv#','..#mccddkv#.', '.#mcdd#ek#..','#mddv#t#v#..','#svv#b#v#...',
        '#vvvkkv#....','#######.....',
      ],10+gap,-17,p)
      stamp(g,[
        '......#####.', '.....#hhmam#','.....#smccs#','....#k#sddv#','....#e#vsv#.',
        '...#t#kvs#..','...##vmms#..','..#kvmhs#...','..#smms#....','.#shhs#.....',
        '.#mhs#......','#ahv#.......','#vs#........','###.........',
      ],9+gap,2,p)
    }else{
      const n=1+(f+Number(d===1))%3
      rect(g,p.t,17+gap,3,4,4+n)
      rect(g,p.e,18+gap,3,2,3+n)
      rect(g,p.j,18+gap,3,1,2+n)
      stamp(g,[
        '....###....','..##wrh#...','.#hramsm#..','#rmcccds#..','#acd#dvs#..',
        '#sc#tkvm##.','#v#je#vmsv#','#v#et#kssv#','.#kvv#kvv#.', '..#######..',
      ],11+gap,-10,p)
    }
    // The segmented lip projects past the darker bay underneath.
    stamp(g,[
      '##############............','wahhhhhmmsmmhm###.........',
      'mmmmmmccccccdmwhh##.......','scccccccdddddsmrram##.....',
      'cdddddvvvkkk#kvmmasvh##...','vvvvkkkk###k#bk#ssvklch##.',
      'k########tjk#et##vk#cccam#','##tt#jj#kbt##tk##kkvddmsv#',
      'vvkk#tt#vkk##vvsmamsvvkk#.', 'sssvvvvvsmmaahmssvkk##....',
      'mmmmhhhhaammssvkk###......','vvssmmssvvkkk###..........',
      'kkkkkkkk#####.............','########..................',
    ],0,-5,p)
    const lamp=(f+(d===1?4:0))&7
    if(lamp<3)rect(g,p.j,[2,5,9][lamp],2,2,1)
    if(!hostile)stamp(g,[
      '....######..','..##whrram#.','.#hlccccccv#','#mccccv##sv#',
      '#svdk#et#kv#','.#ssv#tb#v#.','..#vvk##k#..','...######...',
    ],11+gap,-1,p)
    g.restore()
  }
  if(hostile){
    stamp(g,[
      '..........#####..........','.......###raaar###.......','.....##whaaamaamsh##.....',
      '....#hmmlcddvddclmms#....','...#msccdv#kek#vddccs#...','..#mcddvk#########vdds#..',
      '##mvvk###kbbbbbk###kvvm##','#vkk##kbttteeeetttbk##kkv#',
      '.#smvk#tejjjjjjjjjet#kvms#.','..#smv#beeeeeeeeeeb#vms#..',
      '...#svk#bttttttttb#kvs#...','....#svk##bbbbbb##kvs#....','.....##vv########vv##.....',
      '.......##vsmmmmmsv##......','.........#########........',
    ],-12,-16,p)
    const eye=active?1:wave[(f+2)&7],y=-8
    stamp(g,[
      '..###..','.#tet#.', '#tekbt#','#e#jk##','#e###e#','#t#k#t#','.#tbt#.','..###..',
    ],eye-3,y-3,p)
    if(active)glint(g,p,eye,y,5)
  }else{
    stamp(g,[
      '..........#######..........','.......###wrrrrrh###.......','.....##whhmmaaaaamms##.....',
      '....#rhccv#########vcc#....','...#hacd##btteeeett##dc#...','..#mcd##tejwwjjjeeeet#dc#..',
      '..#cc#btejwjeeeettteet#d#..','.#lc#bteweettttbbbbtttb#c#.',
      '.#cc#bteettbbbbbbbbbbtb#d#.','#mcd#btttbbkkkkkkkbbbbk#dc#',
      '#vmsv#bbkkk#e#e#e#kkkb#vsm#','.#vvms##kkkkkkkkkkk##smvv#.',
      '..##shmm###########mmhs##..','....##mllcccccccccllm##....',
      '......##sccddddcccs##......','........###########........',
    ],-13,-17,p)
    rect(g,p.j,-1+wave[f],-7,1,1)
  }
  // Keep the emitter at the center of the actual beam. The outer jaws
  // stay behind while the focusing lens telescopes down before release.
  const y=rest?3:active?9:6
  stamp(g,[
    '..################..','.#svvkkkkkkkkkkvvs#.', '#vm##tttttttttt##mv#',
    '#vk#beejjjjjjeeb#kv#','.#v##bteeeeeetb##v#.', '..##s##########s##..',
    '....##vccccccv##....','......########......',
  ],-10,y-3,p)
  if(active){
    rect(g,p.t,-3,y+1,6,strike?11:5)
    rect(g,p.j,-1,y+1,2,strike?13:7)
    glint(g,p,0,y+4,strike?8:5)
    rect(g,p.e,-6,y+6+f%3,1,2)
    rect(g,p.e,5,y+6+(f+1)%3,1,2)
  }
}

const vehicles=new Set([
  'tank','artillery','ram','catapult','plasma','outrider',
  'interceptor','saucer','ufo','aegisDrone','repairDrone',
])

/** Vehicle atlas poses. Moving traction is separate from the flying
 * machines' constant hover and the firing machinery's actual wind-up. */
export function machineArt(
  g:Brush,id:string,s:Side,pose:Pose,neutral:boolean,era:number,team:Attire|undefined,frame:number,
):boolean {
  if(!vehicles.has(id))return false
  const strike=pose==='cut'||pose==='bash', move=pose==='walk'||pose==='stride'||pose==='sprint'
  const f=frame&7
  const a:Motion={
    f,move,turn:move?f:0,strike,
    raise:pose==='lift'||pose==='guard',
    rest:pose==='follow'||pose==='recoil',
  }
  const gear=neutral?0:team?.gear??0
  const drone=id==='aegisDrone'||id==='repairDrone', disc=id==='ufo'||id==='saucer'
  const flying=disc||drone||id==='interceptor'
  const size=disc||id==='tank'?20:drone?10:flying?13:16
  oval(g,'#14203e55',0,1,size,Math.round(size*.23))
  g.save()
  if(flying){
    const p=hull(colors[s],darks[s],lights[s],gear)
    const floor=disc?24:drone?18:20
    g.translate(a.rest?-1:0,-floor+wave[f]+(a.raise?-2:0))
    if(id==='aegisDrone')aegis(g,p,a)
    else if(drone)repair(g,p,a)
    else if(disc)saucer(g,p,a,id==='saucer')
    else interceptor(g,p,a)
  }else if(id==='plasma'){
    mortar(g,hull(colors[s],darks[s],lights[s],gear),a)
  }else{
    const p=paint(s,gear)
    if(!neutral && (id==='tank'||id==='ram'||id==='catapult'||id==='artillery')){
      const x=id==='catapult'?3:id==='artillery'?-23:-22
      const y=id==='tank'?-33:id==='ram'?-34:-24
      rect(g,ink,x+10,y+6,2,-10-y)
      standard(g,s,Math.max(1,era),uniform(team),x,y)
    }
    if(id==='outrider')bike(g,p,a)
    else if(id==='tank')tank(g,p,a)
    else if(id==='artillery')artillery(g,p,a)
    else siege(g,p,a,id==='ram')
  }
  g.restore()
  return true
}
