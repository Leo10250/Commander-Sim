import { carry, type Loan } from './treasureArt'
import type { Side } from '../game/model'
import { companyCloth, type CompanyDye } from './companyArt'
import { mountedLook } from './heroArt'
import type { Attire } from './livery'
import { barding, standard, uniform } from './regalia'
import { canvas, colors, darks, lights, oval, rect, stamp, type Brush, type Cloth, type Pose } from './art'

const ink='#161730', ivory='#fff7cc', gold='#ffb13d', steel='#89acc7'
const coats={
  wolf:['#414665','#9293ac','#f3e5d3','#ff9235'],
  wolfRider:['#44587f','#9dc3db','#f4feff','#59f2ff'],
  horseBow:['#986146','#eabd84','#fff6c8','#56314a'],
  cavalry:['#653047','#b7512d','#f59251','#37243c'],
  drakeKnight:['#7c2341','#dc3a2a','#ff892a','#ffdf69'],
  swarm:['#441b54','#a74995','#ff87a0','#ffed63'],
  beast:['#492d41','#865040','#d2894d','#ff634e'],
  mutant:['#13525e','#268975','#8cd547','#ffd431'],
  spitter:['#431964','#903675','#fb6db4','#c6ff45'],
  regenerator:['#165156','#18a581','#59e298','#fff56b'],
  ravager:['#6b2452','#d24a42','#ff9947','#fdd64b'],
  behemoth:['#422f63','#836693','#c497b8','#ff7841'],
  troll:['#305442','#7aa13f','#cce656','#d78445'],
  titan:['#403e63','#657595','#b5cbd3','#ff8132'],
}

type Beast=keyof typeof coats
export type PackGear={coat:'silver'|'russet'|'snow';mail:boolean}
const pelts={
  silver:['#44587f','#98a7cb','#eef5ff'],
  russet:['#663d4a','#bd7453','#ffe6bd'],
  snow:['#527aab','#bcedff','#ffffff'],
}
function palette(id:Beast,s:Side,neutral:boolean,tier:number) {
  const [b,m,h,a]=coats[id]
  return {'#':ink,b,m,h,a,c:neutral?'#a64cb8':colors[s],d:neutral?'#553369':darks[s],
    l:neutral?'#ffa2fb':lights[s],w:ivory,g:gold,s:tier>1?'#ffac31':steel,
    u:tier>1?'#fff4a4':'#e3f4ff',t:tier>1?'#9d472c':'#475878',r:'#fb4656'}
}
type Paint=ReturnType<typeof palette>

function motion(pose:Pose,frame:number){
  const move=pose==='walk'||pose==='stride'||pose==='sprint'
  const t=frame*Math.PI/4, stride=move?Math.sin(t):0
  const hit=Number(pose==='cut'||pose==='bash')
  const wind=Number(pose==='lift'),recover=Number(pose==='follow')
  const dx=hit*3+recover-wind*2-Number(pose==='recoil')*3
  const dy=(move?Math.round(-Math.sin(2*t)):Number(frame>=5))+Number(pose==='guard')+recover
  return {move,t,stride,wind,hit,recover,dx,dy}
}
type Motion=ReturnType<typeof motion>

// Raster links keep the limbs, reins and weapons sharp when their endpoints move.
function line(g:Brush,c:string,x:number,y:number,X:number,Y:number,w=1){
  const n=Math.max(1,Math.ceil(Math.max(Math.abs(X-x),Math.abs(Y-y))))
  const d=Math.floor(w/2)
  for(let i=0;i<=n;i++)rect(g,c,x-d+(X-x)*i/n,y-d+(Y-y)*i/n,w,w)
}

function joint(g:Brush,c:string,x:number,y:number,X:number,Y:number,w:number) {
  line(g,ink,x,y,X,Y,w+2)
  line(g,c,x,y,X,Y,w)
}

function mass(g:Brush,c:string,x:number,y:number,w:number,h:number) {
  oval(g,ink,Math.round(x),Math.round(y),w+1,h+1)
  oval(g,c,Math.round(x),Math.round(y),w,h)
}

function spark(g:Brush,x:number,y:number,c:string){
  rect(g,c,x-1,y-4,3,9)
  rect(g,c,x-4,y-1,9,3)
  rect(g,ivory,x-1,y-1,3,3)
}

export function mountedBearer(id:string){
  return id==='horseBow'||id==='cavalry'||id==='wolfRider'||id==='drakeKnight'
}
function rider(g:Brush,id:Beast,p:Paint,k:Motion,loan?:Loan){
  const archer=id==='horseBow', wolf=id==='wolfRider', scale=id==='drakeKnight'
  const {hit,wind,dx,t}=k
  const x=(archer?-6:-3)+Math.round(dx*.6)
  const capeY=-6+Math.round(2*Math.sin(t))
  for(let i=0;i<11;i++) {
    const y=Math.round(-6+Math.sin(i*.5+t)+i*(capeY+6)/11)
    const length=5-Number(i>6)-Number(i>8)
    rect(g,ink,x-2-i,y-1,2,length+2)
    rect(g,p.c,x-2-i,y,2,length)
    rect(g,p.l,x-2-i,y,2,1)
  }
  stamp(g,['.##.','.#ts','#ssu','#sst','#tt#','##..'],x-1,-2,p)
  // Spear and the hooked glaive swing down into the space over the mount's snout.
  if(!archer && !wolf && !loan){
    const tipX=hit?22:wind?5:scale?14:17, tipY=hit?-14:wind?-23:-20
    const tip=hit?['...##...','###uu##.','sgugsg##','###uu##.','...##...']:
      scale?['.......##','......#ww','...###wga','..#ggwwag','..#gwwag#','.#wwagg#.','#gagg##..','.#gg#....','..##.....']:
        ['.....#','....#u','...#us','..#us#','.#us#.','#gs#..','.##...']
    joint(g,gold,x-2,-1,tipX-1,tipY+1,1)
    const gripX=x+4
    joint(g,p.d,x,-5,gripX,-6,2)
    mass(g,p.s,gripX,-6,2,1)
    stamp(g,tip,tipX-2,tipY-(hit?2:4),p)
    if(!hit)stamp(g,['....##','..##cc','##llcd','..###.'],tipX-6,tipY+2,p)
    if(hit&&scale)stamp(g,['...gggw.','gggwwwgg','aggggra.','.###....'],tipX-2,tipY,p)
  }
  stamp(g,['..######..','.#llcccc#.','#lccdcccd#','#cccsccdd#','.##dgggd#.','..#dtttd#.','..#ts#tt#.','..#tt#tt#.','..#######.'],x-5,-7,p)
  stamp(g,archer?[
    '...#######..','..#hcccllc#.','.#dcccccclc#','#dcccdd####.','#dccd#wwgw#.','#dcd#g##gg#.','.#dd#ccllc#.','..#dcccdd#..','...######...',
  ]:wolf?[
    '.#.......#..','.#h#...##h#.','.#hh###hhm#.','#hmmhmmmhmm#','#bb######bb#','#mh#ll##lc#.','.#m#dcccd#..','..#h#w#w#...','...#####....',
  ]:[
    '...######...','..#uussst#..','.#usssttss#.','#slccccclsg#','#tt########.','#ts#gg##gg#.','.#t#ssstst#.','.##tsttst#..','..#######...',
  ],x-5,-15,p)
  if(loan){
    const X=x+(loan.id==='glacier'?10:7),Y=-8
    joint(g,p.d,x+1,-5,X,Y,2)
    carry(g,loan.id,loan.pose,loan.pitch,X,Y)
  }else if(wolf) {
    const X=hit?16:wind?-11:-13,Y=hit?-11:wind?-23:-15
    joint(g,gold,x-2,-1,X,Y,2)
    stamp(g,['...###...#..','..#uuu###u#.','.#usstgsuw#.', '#ussstgsssu#','#ttt#sgsssu#','.###.#tsstu#','......#ttsu#','.......####.'],X-5,Y-4,p)
    stamp(g,['.###.','#uus#','#sst#','.###.'],hit?x+3:x-6,-6,p)
  }else if(archer){
    // The string follows the drawing hand all the way back to the cheek.
    const X=x+10, pull=wind?6:hit?0:4
    joint(g,p.d,x+1,-5,X+2,-9,2)
    g.translate(0,-8)
    for(const dir of [-1,1]){
      joint(g,gold,X+3,-7,X-1,-7+dir*8,1)
      line(g,ivory,X-pull,-7,X-1,-7+dir*8)
    }
    if(!hit&&!k.recover){
      const start=wind?X-pull:X-1
      line(g,ink,start,-7,X+12,-7,3)
      line(g,ivory,start,-7,X+12,-7)
      stamp(g,['#...','ss#.','wuw#','ss#.','#...'],X+11,-9,p)
    }
  }else{
    stamp(g,['.########.', '#usssssst#','#slcccccs#','#sccwgccs#','.scgwgcs#.','.#sbgcts#.','..#stts#..','...####...'],x-7,-7,p)
    stamp(g,['.#####.','#llccc#','#cd##c#','##..##.'],x-6,-18,p)
    if(scale)stamp(g,['w.....w','wg...gw','.gg.gg.'],x-3,-16,p)
  }
}

type Passenger='knight'|'orc'|'hero'
const passengers=new Map<string,HTMLCanvasElement>()
const seatX=14,seatY=28

// Cache at the rider's native pixel pitch, independent of the mount and
// camera scales. Only the cape phase, weapon, uniform and headgear change.
function passenger(s:Side,frame:number,attack:boolean,role:Passenger,seat?:CompanyDye,look?:number){
  const phase=frame&7
  const key=[role,s,phase,Number(attack),seat,look].join('/')
  const cached=passengers.get(key)
  if(cached)return cached
  const pad=seat===undefined?0:4
  const g=canvas(48+pad,32)
  if(seat!==undefined)g.palette=companyCloth[seat]
  g.translate(seatX+3+pad,seatY-2)
  const p=palette('drakeKnight',s,false,0)
  rider(g,'drakeKnight',p,motion(attack?'cut':'idle',phase))
  if(role==='hero'&&seat!==undefined){
    g.translate(attack?-1:-3,6)
    mountedLook(g,look??0)
  }else if(role==='hero')stamp(g,['#...#...#','wg.wgw.gw','wgggwgggw','.gggrggg.','.#######.'],-7,-20,p)
  if(role==='orc')stamp(g,[
    '.#..........#','.#f########f#','#gfggggggggfg#','.hff##ff##ffh.',
    '..f#rr##rr#f..','..#ffhffhff#..','..#wf####fw#..','...#wwffww#...','....######....',
  ],attack?-8:-10,-14,{...p,f:'#86ba4d',h:'#b7e85a'})
  passengers.set(key,g.canvas)
  return g.canvas
}

export function dragonPassenger(g:Brush,s:Side,frame:number,attack:boolean,scale:number,role:Passenger,seat?:CompanyDye,look?:number){
  const size=(role==='hero'?1.14:1)/scale
  g.save()
  g.scale(size,size)
  g.imageSmoothingEnabled=false
  g.drawImage(passenger(s,frame,attack,role,seat,look),-seatX-(seat===undefined?0:4),-seatY)
  g.restore()
}

// Four phase-offset feet stay planted during the push-off half of a stride.
function legs(g:Brush,p:Paint,k:Motion,span:number,y:number,width:number,hoof:boolean,leap=0) {
  for(const side of [-1,1])for(const end of [-1,1]){
    const a=k.t+(side===end?0:Math.PI)+(end===1?.65:0)
    const swing=k.move?Math.sin(a):0
    const lift=k.move?Math.max(0,Math.cos(a)):0
    const hip=span*end+side*1.5
    const x=hip+swing*(hoof?6:4)+end*(leap+1)
    const foot=-1-lift*(hoof?5:3)-leap*.45+(side===1?0:-1)
    const knee=hip+swing*2+end*(2+lift*1.5)
    const color=side===1?p.m:p.b
    joint(g,color,hip,y,knee,(foot+y)*.54,width)
    joint(g,color,knee,(foot+y)*.54,x,foot,width-1)
    rect(g,ink,x-width*.55,foot-1,width+2,3)
    rect(g,hoof?p.t:p.h,x-width*.55+1,foot,width,1)
  }
}

function quadruped(g:Brush,id:Beast,p:Paint,k:Motion,tier:number,s:Side,pack?:PackGear,loan?:Loan) {
  const horse=id==='cavalry'||id==='horseBow'
  const drake=id==='drakeKnight', boar=id==='beast', cat=id==='ravager', hart=id==='regenerator'
  const huge=id==='behemoth',wolf=id==='wolf'||id==='wolfRider'
  const {wind,hit,dx,t,dy}=k
  const leap=hit*(cat?5:wolf?3:drake?2:0)
  const y=(horse?-15:huge?-17:boar?-12:hart?-13:cat?-9:-11)+dy-leap
  const width=huge?15:boar?13:hart?10:11
  oval(g,'#16204066',0,0,width+4,3)
  legs(g,p,k,width-4,y+3,huge?5:horse||hart?2:3,horse||hart,leap)
  g.translate(dx,y)
  const sway=Math.round(Math.sin(t)*2)
  if(drake){
    const tip=sway-1
    joint(g,p.b,-8,0,-16,2,5)
    joint(g,p.b,-16,2,-23,tip,3)
    line(g,p.m,-14,1,-22,tip,2)
    line(g,p.h,-15,0,-22,tip-1)
    stamp(g,[
      '.#..........','.#w#..##....','.#ag##ha#...','#ahmmhmmb...',
      '.#gbbmmb....', '..##bbb#....','....###.....',
    ],-27,tip-3,p)
    stamp(g,['.....#....','.#..#g#...','.#g#ghh##.','#hmhmmhmh#','.bmmhmmmm.','..bbmmmb..','.....bb...'],-18,-5,p)
  }else if(cat){
    joint(g,p.b,-8,0,-17,-7,2)
    joint(g,p.m,-17,-7,-24,sway-11,1)
    for(let i=0;i<4;i++)rect(g,p.a,-12-i*3,-3-i*2,1,2)
    stamp(g,['.###.','#ggh#','#mmb#','.###.'],-26,sway-14,p)
  }else if(wolf||horse){
    const hide=horse?p.a:p.m
    joint(g,hide,-8,-2,-15,horse?-1:2,4)
    joint(g,hide,-15,horse?-1:2,-20,sway+(horse?6:-2),3)
    if(horse){
      line(g,hide,-19,4,-24,sway+7,2)
      line(g,p.m,-12,-2,-19,sway+5)
      line(g,p.h,-12,-1,-17,sway+3)
    }
    else stamp(g,['##....','#hh##.','#hhhm#','.##mm#','...##.'],-23,sway-4,p)
  }else if(boar)stamp(g,['.###.','#..##','#.#.#','.#...'],-17,-6,p)
  const bulk=huge?10:boar?8:drake?6:horse?6:5
  mass(g,p.b,0,0,width,bulk)
  oval(g,p.m,0,-1,width,bulk-2)
  oval(g,p.h,-5,-bulk+2,4,1)
  if(!hart){
    oval(g,p.m,-width+4,1,4,4)
    oval(g,p.h,-width+3,-2,2,1)
    oval(g,p.m,width-5,1,4,5)
    stamp(g,['.h..b','h..b.','..b..','..b..','..mb.'],width-7,0,p)
  }
  if(horse){
    const rear=wind*2-hit
    joint(g,p.m,7,-1,11,-10-rear,7)
    for(let i=0;i<4;i++)line(g,p.a,6+i,-9-rear-i,1+i,-5-rear-i,2)
    line(g,p.h,10,0,13,-7-rear,2)
    stamp(g,['.....##.','...##aa#','..#aaa#.','.#aa##..','#aa#....','##......'],1,-15-rear,p)
    stamp(g,[
      '...#..#........','..#h##h#.......','..#hm#mh##.....','.#amhhhmhm##...','#ammmmw#mmmh#..',
      '#abmmm##gmmmh#.','#bbmmmbbcgmmmb#','.#bmmm##bcgmm##','..#mmm#.##bgmb#','...#mm#...####.',
    ],7+hit,-18-rear,p)
    line(g,ink,5,-6,17,-10-rear)
    line(g,gold,5,-5,17,-9-rear)
  }else if(wolf||cat){
    const neck=cat?hit-3:hit*2-6+wind*2
    oval(g,p.m,7,neck+2,6,5)
    if(wolf)stamp(g,['..#...','.#m#..','#hmm#.','.hmmhh','#mhmmh','.hmmhm','#mmmh.','.mmh..','..mhm.','...h..'],2,neck-3,p)
    if(cat){
      for(let i=0;i<5;i++)stamp(g,['##.','.##','..#'],-9+3*i,-4,p)
      stamp(g,[
        '..##....##....','.#hh####gh#...','.#hbmhhhhh##..','#ggmm#bghmm#..','#gm#m#wa#hm##.',
        '.#bmhh###hmhm#','.#mmhmwww##b##','..#m#w###r###.','...##w#r#rw#..','....#w#rr#w#..','....#w####w#..','.....#....#...',
      ],9,neck-5,p)
    }else{
      stamp(g,[
        '.#......#.......','.#h#...#h#......','.#hm###hm#......','.#hmmhhmmm##....',
        '#mhmmmmm#mh#....','#bmmmmm#a###....','.#mhmhmmhhhm###.','.#hmhhhhhhhmb##.','#bhhhw##w####...',
        '.#hhhw#rw#......','.#hhh######.....','..#hb#..........','..#b#...........','...#............',
      ],6,neck-6,p)
    }
    if(hit||wind){
      const open=hit?4:2
      joint(g,p.h,12,neck+4,18,neck+3+open,1)
      line(g,p.r,13,neck+3,17,neck+2+open)
      rect(g,ivory,18,neck+1+open,1,2)
    }
  }else if(drake){
    const Y=-10+hit*2-wind*2
    // A low, swept-back crest leaves room for the hooked glaive.
    joint(g,p.b,8,-1,12,Y+2,7)
    line(g,p.m,7,-3,11,Y+1,6)
    line(g,p.h,6,-3,10,Y+1,1)
    stamp(g,[
      '...##.##....','..#ag#ag#...','.#aghhghm#..','#ghmmmmmhm..',
      'hmmmbmmmbm..','mbmmhhmhmmh.','mmhmmmbbmhm.','bmmmbmhmmmb.',
      '.bbmmmmbmmb.','..bbbbbgaag.','...bbbggggb.','....bbbbb#..',
    ],0,-6,p)
    for(let i=0;i<3;i++)stamp(g,['...aag#','.gaag#.','bgggb#.','bbbbb..'],7+i*2,1+Math.round((Y+1)*i/3),p)
    const jaw=Y+4+hit*3
    joint(g,p.b,12,Y+1,16,jaw,3)
    if(hit)line(g,p.r,14,Y+3,19,jaw-1,2)
    stamp(g,['..#w###w##.','.#gaaaaag#.', '#mgggggg#..','#bbbbb##...','.#####.....'],13,jaw-1,p)
    stamp(g,[
      '##.....##.............',
      '#w##...#w##...........',
      '.#wa###.#wg##.........',
      '..#waag##gahh##.......',
      '...#ggghhhhmmmh#......',
      '##..#hmmahhaahhm#..#..',
      '#wa#hmm####mhahmh##w#.',
      '.#aghmb#wa###mmhhhag#.',
      '..#mmhhb#aag#mhmmmmm#.',
      '.#bhhmmmb###hmhmm##m#.',
      '#ahmmmbbmmmgggaaaaag#.',
      '#gbb#bmmmggaww##aw##..',
      '##.#bbbbb##.w#..w#....',
      '....#####...#...#.....',
    ],5,Y-8,p)
    if(hit)stamp(g,['.....w..','..w.gw.g','.#gwawgg','grrarrr.','..r.r...'],19,Y+2,p)
  }else if(boar||huge){
    const X=huge?9:7,Y=(huge?-10:-7)+wind*3-hit*2
    if(huge){
      stamp(g,[
        '.....#############......','...##hhhhhhmhhmmmm##....','..#hmmmmmhbbmmbmmmah##..','.#mbbammbbmmbaambbbmhm#.',
        '#bmbbabbbmmmbabmmmbmmmb#','#bbaabmmmbaabmmmbbbammb#','#bmbbbbbaabbmbbbaabbbmb#',
        '.#bmmbaaabbmbbbaaabbmb#.','..##baabbmmbaaabbmbba#..','....###bbbaabbbb#####...',
      ],-14,-11,p)
      for(let i=0;i<3;i++){
        const x=-14+i*7
        stamp(g,['.#.....#.', '.#h#..#h#','.#hh##hm#','#hhmhmhm#','#hmmmmmm#','#mmmbbbm#','#bbbaabb#','#ba#mm#a#','##mm..mm#'],x,-15-(i===1?3:0)+wind,p)
      }
      stamp(g,[
        '..##..##.......','.#hh##hm##.....','.#hmmhmhmh#....','#hmm#bmhhmh#...',
        '#hmm#ww##hmh##.','#bmm##ra##hmhh#','#bmhm####bhmmm#','#bmmmhmmhmmmbb#',
        '.#bhhmhmmhhb#b#','.#bbmhmmhmbmbb#','..#mbbmmhmmmm#.', '...##bbbbb###..','.....#####.....',
      ],X,Y,p)
      stamp(g,[
        '.......#','......#w','.....#ww','....#www','...#wwwg','..#wwwgg',
        '.#wwwgg#','#wwggg#.','#gggg#..','#####...',
      ],X+9,Y-5,p)
      stamp(g,['..###..','.#hhh#.','#hmmmmb','#mmbbba','.#aaab.','..###..'],4,1,p)
      if(hit)for(let i=0;i<3;i++)spark(g,8+i*7,12-i,p.a)
    }else{
      stamp(g,['.bbbmmmh.','bbmmmhmmh','bmhhmmmbh','hmmmbbhmm','.mbbhhbm.','..bmmh...'],1,-6,p)
      for(let i=0;i<5;i++)stamp(g,['#....','#a#..','.#h#.','.#hm#','#hmmm'],-12+i*4,-11+i%2,p)
      stamp(g,[
        '##......#....','.#mh###hm#...','.#hhmmhmh#...','#mhmmm##hm#..','#hmmh#w#mh##.',
        '#bmhhh###mmh#','.#bmhhhm####.','.#bmmmh#rgrr#','..#bbmm#r#r##','...##mbb###..','.....###.....',
      ],X,Y-2,p)
      stamp(g,['.......#','......#w','.....#ww','.#..#wwg','#w##wwg.','#wwwwg#.','.#ggg#..','..###...'],X+6,Y+1,p)
    }
  }else if(hart){
    const heal=wind||hit, head=-11-wind*3
    joint(g,p.h,7,-1,10,head,4)
    stamp(g,['.h.','hmm','hm.','mb.','b..'],-12,-4,p)
    stamp(g,['.#..h.','#h.hm.','hmhm..','mhmb..','.mb...'],3,-8,p)
    rect(g,p.a,9,-6,1,2)
    stamp(g,['#.....#...','#h#..#h#..','.#hh#hh#..','.#hwhwh#.','.#hm#w#m#.', '##hmmhwhh#','..#mmhwm##','..#mh###..','...##.....'],7,head-3,p)
    for(const d of [-1,1]){
      const x=10+d*2
      joint(g,p.a,x,head-2,x+d*4,head-10,1)
      line(g,p.a,x+d*2,head-6,x+d*7,head-8)
      spark(g,x+d*5,head-11+sway,p.a)
    }
    for(let i=0;i<3;i++){
      const x=-10+i*5
      stamp(g,['..g..','.gwg.','ggwgg','.gwg.','..h..','..b..'],x,-11-sway*(i%2),p)
      if(heal){
        const y=-14-i*3+sway
        line(g,p.b,x+4,y-4,x+4,y+4,3)
        line(g,p.b,x,y,x+8,y,3)
        spark(g,x+4,y,p.h)
      }
    }
  }
  if(pack){
    // The collar and steel plates travel with the spine on every pose.
    stamp(g,['.##..','.#g#.','.#l#.','.#c#.','#lc#.','#cd#.','#d#..','#g#..','.#...'],3,-6,p)
    if(pack.mail)stamp(g,[
      '.###########.','#uuussuuussg#','#gssgtgssgtg#','#ttttttttttt#',
      '#usu#usu#usu#','#sss#sss#sss#','.tst.tst.tst.','..#...#...#..',
    ],-10,-4,p)
  }
  if(id==='wolf')return
  if(!pack?.mail)stamp(g,['.###########.','#glllllclllg#','#lcccclccccd#','#cddccwccddd#','.#dcccwcccd#.','..##dcgcdd#..','....##cd##...','......##.....'],-10,-4,p)
  if(tier)barding(g,tier,s,-10,-6)
  if(drake)stamp(g,['..w...','.wgw..','#ggag#','.aga..','..a...'],-7,-4,p)
  if(horse||drake||id==='wolfRider'){
    g.translate(-1,-bulk+1)
    rider(g,id,p,k,loan)
  }
}

function brood(g:Brush,p:Paint,k:Motion,tier:number){
  for(let i=0;i<3;i++){
    const cycle=k.t+i*2
    const jump=(k.move||k.hit)?Math.max(0,Math.sin(cycle))*5:0
    const x=-12+9*i+(i===1?2:0)+k.hit*(i===1?6:3)+Math.round(Math.cos(cycle))
    const y=i===1?-14:i===0?-9:-5
    oval(g,'#14204266',x,y+4,6,2)
    stamp(g,['#.......#...','#m#..###h#..','.#h##hmmhm#.','#hmcccllcm#.','#mbdd#wa#a##','.##mm#wwww#.','..#bm####..','.#m##.#b#..','.#h...#h#..'],x-4,y-5-Math.round(jump),p)
    if(tier)stamp(g,['.###.','#uus#','#std#','.##..'],x-3,y-4-Math.round(jump),p)
    if(k.hit)rect(g,p.r,x+3,y+1-jump,5,1)
  }
}

function viper(g:Brush,p:Paint,k:Motion,tier:number){
  const {hit,wind,t,dx}=k
  const sway=Math.round(Math.sin(t)*2)
  oval(g,'#16204066',0,0,14,3)
  for(let i=0;i<3;i++) {
    const x=(i===0?-6:i===1?3:-1)+Math.round(Math.sin(t+2*i)*2)
    mass(g,p.m,x,-2-i*2,8,2)
    line(g,p.h,x-4,-4-i*2,x,-4-i*2)
  }
  const headX=3+dx*2+sway, headY=-18-hit*3-wind*4+k.dy
  joint(g,p.m,-1,-6,headX,headY,6)
  line(g,p.a,3,-6,headX+3,headY,2)
  for(const d of [-1,1]){
    g.save()
    g.translate(headX,headY)
    g.scale(d,1)
    const flare=wind?3:hit?-1:0
    joint(g,p.m,0,5,6+flare,-2,5)
    stamp(g,[
      '..#########.', '.#hhmmhmmh#.', '#hmclllcca#.', '#mclccccca#.',
      '#mclcggcda#.','#hmccwcdam#.','#hmccdcam#..','#mmdcamh#...',
      '#bhcamh#....','.bhmah#.....','..bhh#......','..###.......',
    ],3+flare,-6,p)
    if(tier)stamp(g,['..####.','.#uuus#','#usstd#','#stdd#.','.###...'],7+flare,-6,p)
    g.restore()
  }
  stamp(g,['..#######....','.#hhmmhhm##..','#hhmmhm#mmh#.','#hmm#a#a##hh#','#mmmb###mmmm#','.#bm######m##','..##w#ar#w##.','...#w#rr#w#..','...##mmmm#...','....#####....'],headX-4,headY-6,p)
  if(hit)for(let i=0;i<3;i++)mass(g,p.a,headX+8+i*4,headY+Math.round(Math.sin(t+i)*2),2-i%2,2-i%2)
  else {
    mass(g,p.a,headX+4,headY+5,wind?4:2,wind?4:2)
    rect(g,ivory,headX+3,headY+4,2,1)
    if(wind)rect(g,p.a,headX+4,headY+8,1,2+Math.round(Math.cos(t)))
  }
}
function brute(g:Brush,id:Beast,p:Paint,k:Motion,tier:number,s:Side){
  const titan=id==='titan', troll=id==='troll'
  const {t,dx,dy,hit,wind,recover,stride}=k
  const strideX=Math.round(stride*(titan?3:2))
  const crouch=hit*4+recover*2+dy-wind
  const y=(titan?-20:troll?-16:-12)+crouch
  const size=titan?12:troll?10:8
  oval(g,'#16204066',0,1,size+5,4)
  for(const d of [-1,1]){
    const foot=d*(size-3+strideX)
    const lift=k.move?Math.max(0,Math.cos(t)*3*d):0
    joint(g,p.b,d*5+dx,y+5,foot,-4-lift,titan?7:5)
    if(titan)stamp(g,['.#######.','#hhhmmmb#','#mmmmmbb#','#bmaagmb#','.##bbb##.'],foot-4,-10-lift,p)
    rect(g,ink,foot-4,-5-lift,10,6)
    rect(g,p.m,foot-3,-4-lift,8,4)
    for(let i=0;i<3;i++)rect(g,titan?gold:p.h,foot-2+i*3,-2-lift,2,2)
  }
  g.translate(dx,y)
  mass(g,p.b,0,-1,size,Math.round(size*.84))
  oval(g,p.m,0,-3,size-1,Math.round(size*.65))
  stamp(g,['..###########..','##llccccccccl##','#lccllllcclllc#','#dccllccclcccd#','#ddcccgggcccdd#','.##cgggwgggcd#.','..#cggwcwggc#..','..#ddggwggdd#..','..##ddgggdd##..','...#########...'],-7,titan?-1: -3,p)

  if(titan){
    // A cracked basalt sentinel. Energy runs through the joints to both fists.
    stamp(g,[
      '..###........###..','..#hh##....##hh#..','..#hmmh#..#hmmh#..',
      '..#hmmmg##gmmbm#..','..#hmmmbggmbbmm#..','.##hmmmmbammmmhh#.','#hbmmhmmbammhmmmb#',
      '#hmmbbhhbgmhbbmmb#','#hmmb########bmmm#','#bmmb#rggggr#bmmb#','.##mb###ww###bmb#.',
      '..#mmmmb##bmmmb#..','..#bmmmbagbmmmb#..','...##bmbaabmbb#...','.....#########....',
    ],-8,-21,p)
    for(const d of [-1,1]){
      g.save();g.scale(d,1)
      const Y=wind?-14:hit?10:recover?6:1+Math.round(Math.cos(t))
      const x=wind?17:hit?19:16
      joint(g,p.b,11,-6,x,Y,6)
      stamp(g,[
        '.........##..','.......##hh#.','.....##hmmh#.','...##hhmmmh#.',
        '..#hhmmmmmh#.','.#hmmmmbbmh#.', '#hmlcccccdmh#','#hcccclcccdm#',
        '#blcccclccdb#','.##dddggddd#.','...########..',
      ],6,wind?-18:-15,p)
      stamp(g,[
        '...#######...', '..#hhhhhmh#..','.#hmhmmmmmh#.','#hmmmbabmmmh#',
        '#hbbmmbabmmb#','#mmmbmmgambb#','#bbaggbawggb#','#mmbmabgmbbb#',
        '#bbmbgbgbbmb#','.#mbbmbbmbb#.','..#########..',
      ],x-6,Y-5,p)
      if(wind||hit)spark(g,x,Y+1,p.a)
      if(wind)for(let i=0;i<3;i++){
        const z=20+(i%2)*3
        const h=-1-i*4+Math.round(Math.sin(t+i)*2)
        rect(g,ink,z,h,3,3)
        rect(g,p.a,z,h,2,1)
      }
      line(g,p.a,2,-4,6,-2)
      if(hit)for(let i=0;i<3;i++)rect(g,p.a,17+i*3,5-(i%2)*4,2,4)
      g.restore()
    }
  }else if(troll){
    stamp(g,[
      '.....########.....','....#ggclllcg#....','...#llccccccll#...',
      '...#cdcccccccd#...','##.#hmmhhmmhm#..##','#h##mhbmmmbmmmmm#.',
      '.#hmmb##mm##bmh#..','..#hm#wgmmgw#mh#..','.#wmmmbhmmhbbmmw#.',
      '.#wwmhhbmmbhhmww#.','..#wgm######mgw#..','..#mgw#rrrr#wgm#..',
      '...#mmmbbbbmmm#...','....##bbmmbb##....','......######......',
    ],-8,-19,p)
    joint(g,p.m,-9,-4,-13,4+strideX,6)
    mass(g,p.h,-11,-6,4,4)
    stamp(g,['..####..','.#hhmh#.','#hmmhmm#','#hmmbbm#','#bbhmbb#','.######.'],-17,1+strideX,p)
    stamp(g,['..######.','.#suusss#','#ulccccsd','#scdcdccd','#scccclc#','.#######.'],-16,-9,p)
    const handX=wind?12:hit?13:11
    const handY=wind?-10:hit?3:0
    joint(g,p.m,8,-4,handX,handY,5)
    const maulX=wind?13:hit?20:recover?18:17
    const maulY=wind?-21:hit?6:recover?2:-12+Math.round(Math.sin(t))
    joint(g,'#9c5233',handX-1,handY+4,maulX,maulY,3)
    line(g,p.g,handX,handY,maulX,maulY)
    stamp(g,[
      '..#...#...#..','.#w#.#w#.#w#.','.###########.','#uuuuuuuuuus#',
      '#sssssssssst#','#taaaggaaaat#','#aaagwwgaaat#','#taaaggaaaat#',
      '#uuuuuuuuuus#','#sssssssssst#','.###########.',
    ],maulX-6,maulY-5,p)
    mass(g,p.m,handX,handY,3,3)
    line(g,p.h,handX-1,handY-2,handX+1,handY-2,1)
    if(hit)for(let i=0;i<3;i++)rect(g,gold,14+5*i,3-(i%2)*2,2,2)
  }else{
    // A small vestigial arm protects the heart. The other unfolds scythe fingers.
    for(let i=0;i<4;i++)stamp(g,['#....','#h#..','#hh#.','#mhm#'],-11+i*4,-12-i%2,p)
    stamp(g,[
      '..###.####..','.#hhh#hhh##.','#hmhhmhmhmh#','#hmb####bmm#',
      '#mm#wagw#hm#','#bm#graa#mb#','.#hm####mb#.','.#bmhwwwhm#.',
      '..#mm###mb#.','...#######..',
    ],-3,-14,p)
    joint(g,p.m,-6,-5,-10,2,4)
    mass(g,p.h,-8,3,3,2)
    const x=wind?13:hit?19:12, Y=wind?-13:hit?-2:Math.round(Math.sin(t))
    if(hit)for(let i=0;i<3;i++)line(g,p.a,12,-9+i*4,15,-6+i*4)
    joint(g,p.m,6,-3,x,Y,5)
    mass(g,p.b,x,Y,5,6)
    for(let i=0;i<3;i++){
      const X=x-2+i*3
      if(hit){
        joint(g,p.a,x+3,Y-3+i*3,x+7,Y-4+i*4,1)
        rect(g,ivory,x+7,Y-4+i*4,1,2)
      }else {
        joint(g,p.a,X,Y+2,X+3,Y+8-i,1)
        rect(g,ivory,X+3,Y+7-i,1,2)
      }
    }
    stamp(g,['.#######.','#haaaahm#','#hmmmhmh#','.##mhm##.','...###...'],x-4,Y-6,p)
    line(g,p.m,x-3,Y-1,x+3,Y-1)
    rect(g,p.h,x-1,Y-2,2,2)
  }
  if(tier)barding(g,tier,s,-11,-5)
}

export function beastArt(g:Brush,id:string,s:Side,pose:Pose,neutral:boolean,era:number,team:Attire|undefined,frame:number,cloth?:Cloth,pack?:PackGear,loan?:Loan):boolean{
  if(!Object.hasOwn(coats,id))return false
  const kind=id as Beast, tier=neutral?0:team?.gear??0
  const p=palette(kind,s,neutral,tier), k=motion(pose,frame)
  if(cloth) { p.c=cloth.main; p.d=cloth.shade; p.l=cloth.highlight }
  if(pack) [p.b,p.m,p.h]=pelts[pack.coat]
  g.save()
  if(id==='swarm')brood(g,p,k,tier)
  else if(id==='spitter')viper(g,p,k,tier)
  else if(id==='mutant'||id==='troll'||id==='titan')brute(g,kind,p,k,tier,s)
  else quadruped(g,kind,p,k,tier,s,pack,loan)
  g.restore()
  if(!neutral && (id==='troll'||id==='titan'||id==='behemoth'||id==='beast')){
    standard(g,s,era,uniform(team),id==='beast'?-16:-22,id==='titan'?-41:id==='troll'?-35:id==='beast'?-25:-33)
  }
  return true
}
