import type { Side } from '../game/model'
import { colors, darks, lights, oval, rect, stamp, type Brush, type Pose } from './art'
import type { Attire } from './livery'
import { standard, uniform } from './regalia'

const ink='#15172f', white='#fffee1', mint='#66ffdf', amber='#ffa025'
const wave=[0,1,2,1,0,-1,-2,-1]
const paint=(s:Side,gear:number)=>({
  '#':ink, c:colors[s], d:darks[s], l:lights[s], w:white,
  h:gear>1?'#fff496':gear?'#f6ffff':'#d4ebf4',
  m:gear>1?'#efae40':gear?'#a5d7ff':'#8197b1',
  s:gear>1?'#9a5528':gear?'#5371a0':'#465372',
  a:'#ebad59', b:'#a5542c', u:'#5e3440', o:amber, g:'#ffdb5d',
  j:mint, t:'#009aab', v:'#8653e5', p:'#ff639e',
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

function mortar(g:Brush,p:Metal,a:Motion){
  const {raise,strike,rest,turn,f}=a
  // Four jointed feet brace further apart when the rails open.
  for(const d of [-1,1]){
    const x=d*(raise?17:13),y=-8+wave[(turn+(d<0?4:0))%8]
    line(g,ink,d*4,-9,x,y,5)
    line(g,p.m,d*4,-9,x,y,3)
    line(g,ink,x,y,x+d*3,-1,4)
    line(g,p.s,x,y,x+d*3,-1,2)
    rect(g,ink,x+d*3-3,-2,7,3)
    rect(g,p.j,x+d*3-2,-1,5,1)
  }
  const dx=raise?10:strike?6:12,dy=raise?-31:strike?-24:-26
  for(const side of [-1,1]){
    const gap=side*(raise?7:5)
    const x=dx+gap,y=dy+Math.round(gap/2)
    line(g,ink,2+gap,-14,x,y,6)
    line(g,p.c,2+gap,-14,x,y,4)
    line(g,p.l,1+gap,-15,x-1,y-1,1)
    rect(g,ink,x-3,y-4,7,8)
    rect(g,p.m,x-2,y-3,5,5)
    rect(g,p.j,x-1,y-3,3,4)
  }
  if(!rest){
    const x=dx+(strike?5:0),y=dy-(strike?9:0)
    const r=raise?6+(f%2):strike?7:4+Math.round(wave[f]*.5)
    oval(g,'#43ffeb61',x,y,r+3,r+3)
    oval(g,p.t,x,y,r,r);oval(g,p.j,x,y,r-1,r-1)
    flash(g,x,y,r-1,p.w)
  }
  stamp(g,[
    '........#######.......','....####hhhlcll##.....','..##hlcccccccccdd#....',
    '.#lcccccdddddddddd##..','#mmm#dddd######ddsmm#.','#smmm#cc#hjjjjt#dmmms#',
    '.#smm#dd#jttttt#dmms#.','..###ddd#######ddd##..','.....#############....',
  ],-11,-16,p)
  for(let k=0;k<3;k++)rect(g,(f>>1)===k?p.w:p.j,k*4-3,-10,2,1)
}

function drones(g:Brush,p:Metal,a:Motion,shield:boolean){
  const {f,raise,strike,rest}=a
  if(shield){
    // A suspended kite shield, orbiting projector studs and two pauldrons.
    const gap=raise?5:strike?7:rest?1:0
    for(const d of [-1,1]){
      g.save();g.scale(d,1)
      stamp(g,[
        '..####..','.#hlcc#.', '#hlcccd#','#mcdddc#','#s#jj#d#','#d#tt#d#',
        '#d####d#','.##..##.',
      ],5+gap,-8+Math.round(wave[(f+4)%8]*.5),p)
      if(raise || strike)line(g,p.j,7,2,8+gap,-5)
      rect(g,p.t,8+gap,1,2,3+(f%3))
      rect(g,p.j,8+gap,1,1,2+(f%3))
      g.restore()
    }
    stamp(g,[
      '......###......','....##hgh##....','..##hhggohh##..','.#hmccchcccmh#.',
      '#hmccd##ddccmh#','#mccd#jj#ddccm#','#mcd#jwwj#ddcm#','#mcd#jwwj#ddcm#',
      '.#mcd#jj#dddm#.','.#mcdd##ddcdm#.','..#mcddddccm#..','...#mccdccm#...',
      '....#mcccm#....','.....#mhm#.....','......#m#......','.......#.......',
    ],-7,-7,p)
    for(const d of [-1,1]){
      const k=(f+(d<0?4:0))%8
      const x=Math.round(wave[k]*5), y=wave[(k+2)%8]*2
      rect(g,ink,x-2,y-2,4,4); rect(g,p.j,x-1,y-1,2,2)
    }
    if(strike){
      for(const d of [-1,1]){
        // Side projectors trace a pair of translucent wings.
        for(let i=0;i<10;i++){
          const w=12+Math.floor((9-i)*.75)
          rect(g,'#51ffd75e',d>0?9:-w,i,w-9,1)
          rect(g,p.j,d*w-1,i,2,2)
        }
        line(g,p.j,d*12,10,d*7,13)
      }
    }
  }else{
    // A rescue quadcopter. The lattice arms open around the repair arc.
    const span=3+Math.round(Math.abs(Math.cos(f*Math.PI/4))*5)
    for(const d of [-1,1]){
      g.save();g.scale(d,1)
      rect(g,ink,5,-7,7,4);rect(g,p.l,6,-6,5,1)
      rect(g,ink,8,-11,5,7);rect(g,p.m,9,-9,3,4)
      rect(g,ink,10-span,-12,span*2,3)
      rect(g,p.h,11-span,-11,span*2-1,1)
      const x=raise?11:strike?4:7
      const y=strike?11:rest?6:9
      line(g,ink,4,2,x,6,4);line(g,p.c,4,2,x,6,2)
      line(g,ink,x,6,x-3,y,3);line(g,p.m,x,6,x-3,y)
      g.restore()
    }
    stamp(g,[
      '....#######....','..##whhhhhm##..','.#hccccccccdm#.','#hc#########cd#',
      '#m#ttjjjwwjt#d#','#m###########d#','#hww#ttwtt#whm#','.#hm#ttwtt#mms#',
      '..#m#wwwww#ms#.','...##ttwtt###..','....#ttwtt#....','.....#####.....',
    ],-7,-7,p)
    if(raise || strike){
      flash(g,0,10,strike?5:3,p.j)
      rect(g,p.w,-5,4,2,2);rect(g,p.j,5,6,2,2)
    }
  }
}

function interceptor(g:Brush,p:Metal,a:Motion){
  const {move,f,strike,raise}=a
  // A needle-nosed flying wing with two independently pulsing thrusters.
  for(const d of [-1,1]){
    g.save();g.scale(1,d)
    const flare=move?7+f%3:3+f%2
    const y=5+(raise?2:move?-1:0)
    rect(g,p.t,-16-flare,y-1,flare,3)
    rect(g,p.j,-14-flare,y,flare,1)
    stamp(g,[
      '.........########...','......###hlcccccd###','..####hlccccddddd##.',
      '.#hlcccccddddd###...','#hmccddd######......','#hmdd###............',
      '#lm##...............','###.................',
    ],-16,y-4,p)
    rect(g,ink,-16,y-2,6,5)
    rect(g,p.s,-15,y-1,4,3)
    rect(g,p.j,-16,y-1,1,3)
    g.restore()
  }
  stamp(g,[
    '..........#######.............',
    '......####hjjjjjt##...........','..####llc#jjwwjjttt##.........',
    '.#hhlccccd##ttttt#######......','#mcccccccccc#####hllllll####..',
    '#sddddddcccccccccccccccccchh##','.#####dddddddddddddddd#######.',
    '......################........',
  ],-11,-4,p)
  if(strike)flash(g,21,1,5,p.j)
  if(move){
    rect(g,p.l,-23,-2,3,1)
    rect(g,p.l,-25,1,5,1)
  }
}

function saucer(g:Brush,p:Metal,a:Motion,hostile:boolean){
  const {raise,strike,rest,f}=a
  const active=raise || strike
  const glow=hostile?'#fb6cb2':mint, rim=hostile?'#a7379c':p.t
  const lit=active?white:glow
  const hull=hostile?'#9248d5':p.c
  // Claws open around the eye of a raider. A domesticated UFO
  // extends a separate focusing lens between its gravitic nacelles.
  for(const d of [-1,1]){
    g.save();g.scale(d,1)
    const gap=active?4:0
    if(hostile){
      stamp(g,[
        '...######','..#mpvvs#','..#hvvvs#','...#vvs#.','...#vvs#.','...#ss#..',
        '..#ms#...','.#hm#....','#hm#.....','###......',
      ],8+gap,3,p)
      stamp(g,['.......##','......#p#','....##vv#','..##hvvs#','.#mvvs##.','#ss###...'],10,-12-(f%2),p)
    }else{
      stamp(g,[
        '..####..','.#hmhm#.','#hcclcd#','#cddddc#','#m#jj#m#','#s#tt#s#',
        '.##jj##.','..####..',
      ],13+gap,-4,p)
      const n=2+(f+Number(d===1))%3
      rect(g,rim,16+gap,4,3,n+3)
      rect(g,glow,17+gap,4,1,n+1)
    }
    g.restore()
  }
  oval(g,ink,0,0,hostile?20:22,8)
  oval(g,hull,0,0,hostile?19:21,7)
  oval(g,hostile?'#573074':p.d,0,2,18,5)
  oval(g,p.m,0,-2,18,5)
  oval(g,p.h,0,-3,16,3)
  // The canopy and moving portholes stay legible over the shadowed rim.
  for(let i=0;i<7;i++){
    const x=(i*5+2*f)%35-17
    rect(g,ink,x-2,0,5,4)
    rect(g,i%3===0?p.g:lit,x-1,1,3,2)
  }
  if(hostile){
    oval(g,ink,0,-7,12,9)
    oval(g,'#6032a1',0,-7,11,8)
    oval(g,ink,0,-7,9,6)
    const eye=active?2:wave[f], open=!active&&f===5?1:5
    oval(g,glow,0,-7,8,open)
    oval(g,ink,eye,-7,active?3:2,open)
    rect(g,white,eye-3,-6-open,3,2)
    rect(g,white,eye+2,-7,1,1)
  }else{
    oval(g,ink,0,-7,12,9)
    oval(g,p.c,0,-7,11,8)
    oval(g,p.d,0,-6,9,6)
    oval(g,p.l,-1,-9,8,4)
    rect(g,p.w,-5,-12,5,2)
    rect(g,p.w,-7,-10,2,1)
    for(const d of [-1,1]){
      const x=d*(active?19:16)
      rect(g,ink,x-2,-8,5,11)
      rect(g,p.c,x-1,-7,3,8)
      rect(g,glow,x-1,-4,3,2)
    }
  }
  const y=rest?4:active?9:6
  oval(g,ink,0,y,10,4)
  oval(g,rim,0,y,8,3)
  oval(g,lit,0,y+1,active?8:5,2)
  if(active){
    flash(g,0,y+4,strike?7:5,glow)
    for(let x=-8;x<=8;x+=4)rect(g,lit,x,y+5+(f+x+8)%5,1,2)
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
  const p=paint(s,neutral?0:team?.gear??0)
  const drone=id==='aegisDrone'||id==='repairDrone', disc=id==='ufo'||id==='saucer'
  const flying=disc||drone||id==='interceptor'
  const size=disc||id==='tank'?20:drone?10:flying?13:16
  oval(g,'#14203e55',0,1,size,Math.round(size*.23))
  g.save()
  if(flying){
    const floor=disc?24:drone?18:20
    g.translate(a.rest?-1:0,-floor+wave[f]+(a.raise?-2:0))
    if(drone)drones(g,p,a,id==='aegisDrone')
    else if(disc)saucer(g,p,a,id==='saucer')
    else interceptor(g,p,a)
  }else{
    if(!neutral && (id==='tank'||id==='ram'||id==='catapult'||id==='artillery')){
      const x=id==='catapult'?3:id==='artillery'?-23:-22
      const y=id==='tank'?-33:id==='ram'?-34:-24
      rect(g,ink,x+10,y+6,2,-10-y)
      standard(g,s,Math.max(1,era),uniform(team),x,y)
    }
    if(id==='outrider')bike(g,p,a)
    else if(id==='tank')tank(g,p,a)
    else if(id==='artillery')artillery(g,p,a)
    else if(id==='plasma')mortar(g,p,a)
    else siege(g,p,a,id==='ram')
  }
  g.restore()
  return true
}
