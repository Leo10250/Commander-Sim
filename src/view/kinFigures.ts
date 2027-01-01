import { arms, type Hybrid } from '../game/diaspora'
import { canvas, oval, rect, stamp, type Brush } from './art'
import { gait } from './fieldPose'
import { companyPaint, type CompanyDye } from './companyArt'
import { stroke } from './unlivingFigures'

// Workshop art is drawn at portrait resolution. Fit its wearer to the
// corresponding soldier, keeping the clearance for weapons and effects.
function fieldSize(w:number,h:number,scale:number){
  return {w:Math.round(w*scale),h:Math.round(h*scale),scale}
}
export const kinSize = {
  skyaxe:fieldSize(112,90,.72),ironwing:fieldSize(113,90,.72),
  ironwolf:fieldSize(83,52,.75),thunder:fieldSize(76,52,.75),blink:fieldSize(64,52,.75),
  steam:fieldSize(89,71,.8),garden:fieldSize(87,79,.8),relic:fieldSize(61,56,.66),
  glass:fieldSize(51,44,.66),mercy:fieldSize(51,46,.66),bolt:fieldSize(59,40,.66),warden:fieldSize(48,46,.66)
}

type Pose={face?:number;moving?:boolean;wind?:number;attack?:boolean;veteran?:boolean;enemy?:boolean;dye?:CompanyDye;hit?:boolean;seed?:number;quiet?:boolean}
const {sin,cos,round,abs,PI}=Math,turn=2*PI
const ink='#17132f',sun='#ffca4d',honey='#fff898',bronze='#ac522c',cream='#fff8d6'
const white='#fffefa',ice='#70f1ff',mint='#5dffb3',orchid='#ff77dc'
const steel='#889cca',silver='#c4e7eb',slate='#445580',wood='#843d2c',flame='#ff6933'
const neutral={
  '#':ink,o:bronze,g:sun,y:honey,c:cream,w:white,s:steel,m:silver,d:slate,
  t:ice,k:'#243158',b:wood,n:'#51233d',r:'#d52f40',a:flame,v:'#c699ff',p:orchid,
  i:'#3056e1',u:'#281b53',e:mint,h:'#36ae8b',j:'#15706e',l:'#8dd242',f:'#ffff8a',
}
type Livery=typeof neutral
function palette(dye?:CompanyDye):Livery {
  if(dye===undefined)return neutral
  const c=companyPaint(dye)
  return {...neutral,i:c.base,t:c.light}
}
function set(g:Brush,x:number,y:number,rows:string[],p:Livery){
  stamp(g,rows,round(x),round(y),p)
}
function line(g:Brush,n:number,c:string,l:string,...path:number[]){
  stroke(g,ink,n+2,...path)
  stroke(g,c,n,...path)
  const edge=path.map((v,i)=>i%2?v-(n>>2):v)
  stroke(g,l,Math.max(1,n>>1),...edge)
}
function gleam(g:Brush,x:number,y:number,c:string,r=3){
  rect(g,c,x-r,y,r*2+1,1);rect(g,c,x,y-r,1,r*2+1)
  rect(g,white,x-1,y,3,1);rect(g,white,x,y-1,1,3)
}
function charge(g:Brush,x:number,y:number,c:string,q:number,a:number){
  for(let i=0;i<4;i++){
    const t=a*1.4+i*1.571
    const r=(7+q*3)*(1+.35*cos(a+i))
    if(q)gleam(g,x+r*cos(t),y+r*sin(t),c,1)
  }
  if(q)gleam(g,x,y,c,2+round(q*3))
}
function spark(g:Brush,c:string,a:number,x:number,y:number,u:number,v:number){
  const pts=[x,y]
  for(let i=1;i<5;i++){
    pts.push(x+(u-x)*i/5+sin(3*i+a)*2,y+(v-y)*i/5+cos(a-i*4)*2)
  }
  pts.push(u,v)
  stroke(g,c,3,...pts);stroke(g,white,1,...pts)
}
function scarf(g:Brush,p:Livery,x:number,y:number,a:number,r:number){
  for(let i=r;i>=0;i--){
    const h=y+sin(a+i*.26)*1.5+(i>r-4?i-r+4:0)
    rect(g,ink,x-i,h,2,6);rect(g,p.i,x-i,h+1,1,4);rect(g,p.t,x-i,h+1,1,1)
  }
}
function rider(g:Brush,p:Livery,x:number,y:number,a:number,orc=false){
  scarf(g,p,x-5,y-11,a,15)
  if(orc)set(g,x-8,y-24,[
    '.......###.###...','....###aya#aa#...','..##nraaraaor##..','.#oksskkkkkooo#..',
    '.#osmmsskddkko#..','#yogggggggggggo#y','#yw##hllllfffll#w#','#cohhl###l###hhoc#',
    '.##jjhlyyllyyhj##','..#jhlhhlllllhh#.','..##wch#nnnn#cwh#','...#yywwcwcwwwy#.',
    '..###hlllllllh##.','.#ooggjjjjjjgoo#.','.#gggoooooooggo#.','##ysogbbbbbbgos##',
    '#yoo#bboogobo#bo#','#go##bbogobob###.','.###nddkkkddkn#..','..#rogggggggoor#.',
    '..#robbbybbbbor#.', '...###bbobbb###..',
  ],{...p,t:ice})
  else set(g,x-8,y-23,[
    '...#####........','..#tttti##......','...##ittti#.....','.....#iiit#.....',
    '...###ogggo##...','..#smwmmmmmsd#..','.#smmsmmsskksd#.','.#msggggoooggo#.',
    '.#sk#ttt##tt##..','.#dk#####s###d#.','..#smd#ssmdd##..','...#ks##dm##....',
    '..#sgs#ggg#sg##.','.#gmmd#ito#mmsg#','#gsm#d#iti#ksms#','.#k##dgiiiok###.',
    '..#kggoooooggs#.','..#sddogoyodsk#.','..#dkd#ddsdkk#..','...##i#iigii#...',
    '....##kgggk##...',
  ],p)
  set(g,x-9,y-9,['..####.','.#gmsd#','.#msdk#','.#sdkk#','.#gggo#','.#dkss#','.#dkkk##','..######'],p)
}
function feet(g:Brush,x:number,a:number,pace:number,spread=5){
  for(const i of [-1,1]){
    const j=x+i*spread
    const f=j+round(sin(a)*i*4*pace)
    const lift=round(Math.max(0,cos(a)*i*4*pace))
    line(g,5,slate,steel,j,-14,f,-4-lift)
    set(g,f-3,-7-lift,['.#####..','#ggggo#.','#skkdd#.','#dkksm##','#smmsssd','#kkkkkk#','########'],neutral)
  }
}
function cape(g:Brush,x:number,y:number,a:number,c:string,d:string,l:string,n=22){
  for(let i=0;i<n;i++){
    const k=i/n,w=5+6*k
    const pos=x-k*10+sin(6*k+a)*1.4
    rect(g,ink,pos-w,y+i,w*2+4,2)
    rect(g,d,pos-w+1,y+i,w*2+1,1)
    rect(g,i>=n-2?sun:c,pos-w+2,y+i,2+w*(.6+.34*cos(k*5)),1)
    rect(g,l,pos+1-w,y+i,1,1)
  }
}
function torso(g:Brush,x:number,y:number,p:Livery){
  set(g,x-11,y-15,[
    '..###...........###...', '.#mggo#########oggm#..','#gmsso#ottitoo#gmsmg#.',
    '#smmdd#ggtgggo#dssms#.', '#msssk#sgggsgk#ddkss#.','#gggo#ksigtisd#koggg#.',
    '.#dd#kdsiitiskk#ddk#..','.###.#ddsggsdk#.###...', '.....#kmdggddk#.......',
    '....#gooooygooo#......','....#sddogggkdk#......','....#dksiigii#k#......',
    '....#msdiititk##......','....#dkggooggk#.......','.....#########........',
  ],p)
}
function helm(g:Brush,x:number,y:number,p:Livery){
  set(g,x-8,y-14,[
    '.....######.....','....#wmmmmg#....','..##wmmssogg##..','.#wmmsmssogosd#.',
    '.#mssmssdogyoks#','.#sdoggggyggggo#','.#dk##ttt#o#tt#.',
    '.#sk#####go####.','.#mdsskmmgmsks#.','.#ddkkssmgssdd#.','..#kskdsdgskd#..',
    '...#ds#ddodd#...','....########....'
  ],p)
}
function axe(g:Brush,x:number,y:number,d:number,p:Livery){
  const u=x+cos(d)*20,v=y+sin(d)*20
  line(g,3,wood,sun,x-cos(d)*6,y-sin(d)*6,u,v)
  g.save();g.translate(round(u),round(v));g.rotate(d+PI/2)
  set(g,-10,-8,[
    '#........###........#','#w#.....#ygo#.....#w#','#wm##...#ygo#...##mw#',
    '#wmsd###oyygo###dsmw#','#cmsdooogggggooodsmc#','#cmmsggggogoggggsmmc#',
    '.#mssk#goayaog#kssm#.','.#msdk#ggggggg#kdsm#.','..#sd##oogggoo##ds#..',
    '..#d#...#ggo#...#d#..','..##....#bbo#....##..',
  ],p);g.restore()
}
// Fill the sail one horizontal strip at a time. The wing tips draw
// shallow coves between the spars as the joint closes on the downstroke.
function sail(g:Brush,color:string,...path:number[]){
  let top=100,bottom=-100
  for(let i=1;i<path.length;i+=2){
    top=Math.min(top,path[i]);bottom=Math.max(bottom,path[i])
  }
  for(let y=Math.ceil(top);y<=bottom;y++){
    let left=100,right=-100
    for(let i=0;i<path.length;i+=2){
      const j=(i+2)%path.length,u=path[i+1],v=path[j+1]
      if(y<Math.min(u,v)||y>Math.max(u,v)||u===v)continue
      const x=path[i]+(path[j]-path[i])*(y-u)/(v-u)
      left=Math.min(left,x);right=Math.max(right,x)
    }
    if(left<=right)rect(g,color,left,y,right-left+1,1)
  }
}

const emberScale={
  '#':ink,d:'#421c38',b:'#81203d',r:'#b92139',m:'#e53a29',h:'#ff772e',l:'#ffbc48',
  o:'#a54228',g:'#ffad3e',y:'#ffe67f',w:cream,f:'#ffed40',e:'#ff6342',
}
const forgeScale={
  '#':ink,d:'#202749',b:'#334779',r:'#5378a6',m:'#81a9cc',h:'#b7e1f0',l:'#f3fffe',
  o:'#2268a2',g:'#4fcde7',y:'#a3ffff',w:white,f:'#63fff1',e:'#25b7f6',
}

function scales(metal:boolean,dye?:CompanyDye) {
  const skin=metal?forgeScale:emberScale
  if(dye===undefined)return skin
  const c=companyPaint(dye)
  return {...skin,d:'#302537',b:c.dark,r:c.base,m:c.light,h:metal?white:cream,l:white,
    o:metal?slate:bronze,g:metal?silver:sun,y:metal?white:honey,e:metal?mint:flame}
}

// Rider changes and wing beats are independent. Both caches need the dye.
const wingFrames=new Map<string,HTMLCanvasElement>()
function wing(target:Brush,x:number,y:number,frame:number,metal:boolean,far:boolean,dye?:CompanyDye){
  const key=[frame,far,metal,dye].join('/')
  const base=far?5:49
  let image=wingFrames.get(key)
  if(!image){
    const g=canvas(54,84)
    g.translate(base,58)
    if(!far)g.scale(-1,1)
    wingPose(g,frame*turn/8,metal,far,dye)
    image=g.canvas
    wingFrames.set(key,image)
  }
  target.drawImage(image,x-base,y-58)
}

// The elbow leads the tips by part of a beat. Fan the fingers out from
// the wrist and draw each taut membrane in two halves with a scalloped edge.
function wingPose(g:Brush,a:number,metal:boolean,far:boolean,dye?:CompanyDye){
  const c=scales(metal,dye)
  const flap=sin(a+.7),bend=sin(a+.2)
  const lift=round(35-flap*(far?9:11)),reach=round((far?8:13)+flap*3)
  const tip=round((far?27:41)-flap*2),drop=round(bend*6)-lift-(far?4:0)
  const palm=[reach,-lift],elbow=[far?3:6,-round(lift*.47)]
  const ends=far
    ? [[tip,drop+12],[tip,drop+24],[tip-7,drop+32],[tip-18,drop+35],[0,0]]
    : [[tip,drop+9],[tip+1,drop+23],[tip-7,drop+35],[tip-21,drop+40],[0,0]]
  const light=far?c.r:c.m,shade=far?c.d:c.b,mid=far?c.b:c.r
  const edge=[round((reach+tip)*.5)+1,-lift-2,tip-5,drop+3]
  const arc=[[7,0],[5,4],[3,6],[0,8]]
  sail(g,shade,...palm,...edge,...ends[0])
  sail(g,shade,...palm,...elbow,0,0)
  for(let i=0;i<4;i++){
    const [u,v]=ends[i],[xx,yy]=ends[i+1]
    const mx=round((u+xx)/2)-arc[i][0],my=round((v+yy)/2)-arc[i][1]
    sail(g,mid,...palm,u,v,mx,my)
    sail(g,shade,...palm,mx,my,xx,yy)
    sail(g,light,round(reach*.45+u*.55),round(v*.55-lift*.45),u,v,mx,my)
    stroke(g,ink,2,u,v,mx,my,xx,yy)
  }
  for(let i=1;i<=3;i++){
    const [u,v]=ends[i]
    const path=[...palm,round((reach+u)/2)+(metal?0:2),round((v-lift)/2)-(metal?0:2),u,v]
    stroke(g,far?c.d:ink,4,...path)
    stroke(g,metal?(far?c.r:c.h):(far?c.b:c.r),2,...path)
    if(!far)stamp(g,['..###','.#wy#','#wyg#','#go#.','##...'],u-1,v-1,neutral)
  }
  const arm=[0,0,...elbow,...palm,...edge,...ends[0]]
  stroke(g,ink,6,...arm)
  stroke(g,far?c.b:c.r,4,...arm)
  stroke(g,far?c.r:c.m,2,0,-1,elbow[0]-1,elbow[1],reach,-lift-1,edge[0],edge[1]-1,edge[2],edge[3],...ends[0])
  if(!far)stroke(g,c.l,1,elbow[0]-2,elbow[1]-1,reach-1,-lift-2,edge[0],edge[1]-2)
  stamp(g,['#hmr#..','.#hmr#.','.#rmrb#','..#brb#','...####'],tip-1,ends[0][1]-2,far?{...c,h:c.m,m:c.r,r:c.b}:c)
  if(!far)stamp(g,[
    '....##hh##....', '..##hllllh##..', '.#hhmmhhmmmh#.', '#hmmrmmmmmrrb#',
    '#mmrrbrrmrrbb#', '.#rrbbrrbbbdb#','..#bbbbbbdd##.', '...########...',
  ],-4,-3,c)
  if(metal){
    stroke(g,c.y,1,3,-2,elbow[0]+2,elbow[1],reach+1,-lift+2)
    stamp(g,['..###..','.#wyg#.','#yg#go#','#w#f#o#','#og#go#','.#ogo#.','..###..'],reach-3,-lift-3,neutral)
  }
  stamp(g,[
    '.......##','......#w#','.....#wy#','....#wy#.','...#wyg#.',
    '..#yyg#..','.#ygg#...','#gggo#...','#oog#....','##.......',
  ],reach-3,-lift-10,far?{...neutral,w:sun,y:bronze}:neutral)
}

function dragonHead(g:Brush,c:typeof emberScale,x:number,y:number,open:number){
  stroke(g,ink,6,x,y,x+4,y+open+2)
  stroke(g,c.b,4,x,y,x+4,y+open+2)
  stamp(g,[
    '..##################..','.#bbbbbbddddddddd##...','#bbbbbeeeeebbd###.....',
    '#rbbeeeeebbd##........','.#bbdddd###...........','..#######.............',
  ],x-2,y-1,c)
  if(open)stroke(g,c.e,2,x+2,y+1,x+8,y+open)
  stamp(g,[
    '....##...#....##..','...#wy###w###wy##.','..#wyygggggyyyyg#.','.#yggoooggggggo#..',
    '#mrrmmmmrrrrbb#...','#bbbbbbbbbbb##....','.###########......',
  ],x-1,y+open,c)
  stamp(g,[
    '.........##.........................',
    '##.......#w##.......................',
    '#w##......#wy##.....................',
    '#ww###....#wwyy###..................',
    '.#wwyy####.#wyyygg##................',
    '..#wwyyyyy###yyggoo##...............',
    '...#yyggggggyggolllhh##.............',
    '....##gggoooohhhhlhhmmh##...........',
    '##....#ooohhhmmmmmrrmmmhm#..........',
    '#wy####rrmmmmmhhhllllhhmmh#.....#...',
    '.#wyyghhmmmhllllhhhhlllhhmh#...#w#..',
    '....#ghmmmmrbbdrrhhlllhhmmmh###wy#..',
    '...#hmmmrrbb######rrhhllhmmhhhygg##.',
    '..#mrrrbrrmm#www#ff##rrmmmmmmmmhhmh#',
    '.#brrbrrrmmmr#ff#fff##hhllhhmmmbbmm#',
    '.##bbrmmhhlhrr######hmmmmmrrrmm##mr#',
    '...##hhmmrrrbbrrrrmrrbbgggyyyyyyygb#',
    '..#ymrrrbbbbbrrrrrrggyywwwwyyyyygo#.',
    '.#wggo#dbrrrmmmrgoyww###yw###wy###..',
    '#yg###.#dbbbbbbbbo#wy#..##...##.....',
    '###.....#dddbbbb#..##...............',
    '.........#######....................',
  ],x-14,y-19,c)
}

function dragon(g:Brush,p:Livery,frame:number,q:number,attack:boolean,metal:boolean,dye?:CompanyDye){
  const a=frame*turn/8
  const y=-25+round(sin(a)*3)-round(q*3)+(attack?5:0)
  const c=scales(metal,dye)
  const headX=26+(attack?6:0),hy=y-13-round(sin(a+1)*3)-round(6*q)+(attack?10:0)
  const curl=round(sin(a)*11)
  const bend=y+6+round(curl*.65)
  const tail=[-18,y,-27,y+3,-35,y+10,-42,y+11,-48,bend,-49,y+curl]
  const spines=[2,5,3+round(curl*.36)]
  for(let i=0;i<spines.length;i++){
    const x=-32-i*6,h=y+spines[i]
    stamp(g,['..#...', '.#w#..', '.#yg#.', '#ygo#.', '#gbbb#'],x,h,neutral)
  }
  stroke(g,ink,6,...tail)
  stroke(g,ink,10,...tail.slice(0,6))
  stroke(g,c.b,8,...tail.slice(0,6))
  stroke(g,c.r,4,...tail)
  stroke(g,c.h,2,-24,y+1,-35,y+8,-42,y+10,-47,bend-1,-48,y+curl)
  stamp(g,[
    '..##.........','..#w#......#.','.#wy#....##y#','.#wyg####ygg#','#yygggooygg#.','#gmhmmmhhg#..',
    '#hmmrrbmm#...','#rrb##br#....','#bb#..##.....','###..........',
  ],-55,y+curl-7,c)
  wing(g,9,y-7,frame,metal,true,dye)
  for(const s of [-1,1]){
    const x=s*14,foot=round(y+15+sin(a+2*s)*3)
    stroke(g,ink,8,x,y,x-4,y+9,x,foot)
    stroke(g,c.b,6,x,y,x-4,y+9,x,foot)
    stroke(g,c.m,3,x-3,y+8,x+1,foot)
    stamp(g,[
      '.#hmmrr###..','#mmrhhmmmr#.','#rbmmbbmmm#.', '#bb#yg#ywyg#','.#gwg#wy#yg#','.#wg##w#.##.',
      '.##..##.....',
    ],x-5,foot-2,c)
  }
  oval(g,ink,-2,y,24,12)
  oval(g,c.b,-2,y,23,11)
  oval(g,c.r,-4,y-2,19,8)
  stamp(g,[
    '...#hhlhmmmrr....','#hhmmmrrbbrrmmh..','mmmbrrrmmhmmrrrb.','rrrmmhhrmmrbbrrrm',
    'bmmrrbbrrrmmhhmmr','rrrbbrrmmhmmrrrbb','rbbrrmmrrrbbrrrmm','brrmmrrbbrrmmhhmr',
    'rrrbbbrrmmmmmrrrb','bbbrrmmmmmrrbbrrr','rrmmrrrbbrrrmmrrb',
  ],-21,y-7,c)
  // Follow the moving jaw with the neck and the overlapping throat plates.
  const neck=[10,y-1,16,y-2,headX-3,hy-1]
  stroke(g,ink,16,...neck)
  stroke(g,c.b,14,...neck)
  stroke(g,c.r,11,...neck)
  stroke(g,c.m,5,6,y-4,15,y-6,headX-5,hy-4)
  stroke(g,c.h,2,8,y-6,14,y-7,headX-6,hy-6)
  stamp(g,[
    '..........hhhhmmr........','.....hhhhmmrrbbrrmmm.....','..mmmmmrrbbbrrmmhhmmr....',
    'mmmrrrbbrrmmhhmmmrrrb....','rrbbrrrmmmrrrrbbbrrmmr...','bbrrmmrrbbbrrrrmmhhmrr...',
    'rrrbbbbbrrrmmhhmmrrbb....','bbrrmmmmmrrrbbbbrrrmm....','rrrrrrrrrbbrrmmmmmrrb....',
    'bbbbbbbbbrrrrrrrrbbb.....','..ddbbbbbbbbbbbbooogggoo.','....dddoooogggggoogygooo.',
    '......ddoogyyygooooggo...','........ddooggoogooo.....','..........dddooooo.......',
  ],-9,y-5,c)
  for(let i=0;i<5;i++){
    const t=i/5
    const x=9+round((headX-9)*t),h=y+4+round((hy-y-5)*t)
    stamp(g,['......yyygg#','....gyyyyg#.','..oggggggo#.','.ooooooo#...','bbdddd##....'],x,h,c)
  }
  stamp(g,[
    '.###############.',
    '#goyyyyyyggggggo#',
    '#ygggooooooooogo#',
    '#ogiiiiiittttigo#',
    '.#giiiiiitttiigo#',
    '.#giiiiiiittigo#.',
    '..#giiiiiitigo#..',
    '...#giiiiiigo#...',
    '....#giiiigo#....',
    '.....#giigo#.....',
    '......#ggo#......',
    '.......##........',
  ],-13,y-8,p)
  scarf(g,p,1,y-18,a,14)
  g.save();g.translate(-4,y-9);g.scale(1.24,1.24);rider(g,p,0,0,a,!metal);g.restore()
  wing(g,-12,y-5,frame,metal,false,dye)
  dragonHead(g,c,headX,hy,attack?5:round(q*3))
  if(attack)stroke(g,metal?ice:flame,2,headX+4,hy+1,headX+15,hy+3)
  if(!metal){
    set(g,1,y-4,['...#gggo#...','..#ggyygo#..','..#yogggo#..','...#oggo#...','....#gg#....','.....##.....'],p)
    stroke(g,sun,1,3,y,13,y-2,25,hy+3)
  }
  if(metal){
    const x=attack?-6:0
    line(g,6,ink,steel,-14,y-6,25+x,y-8)
    for(let i=0;i<2;i++)line(g,4,slate,ice,-14,y-10+i*8,27+x,y-13+i*8)
    set(g,-19,y-14,[
      '.###########.','#smmsgggssmd#','#sdktigttskd#','#msktwgwtkds#',
      '#osktwgwtdkg#','#gmsiiittiog#','#oodkkdkkkdo#','.###########.',
    ],p)
    charge(g,29+x,y-9,ice,q,a)
    if(attack)gleam(g,30,y-10,ice,7)
  }else{
    axe(g,-14,y-24,-2.18-q*.55+(attack?2.05:0),p)
    charge(g,-15,y-42,sun,q,a)
    if(attack)gleam(g,headX+19,hy+3,flame,5)
  }
}

// Front and hind legs cross in pairs, independently of changes in facing.
// The shoulder trails the head on a pounce; the lance comes down on release.
function mount(g:Brush,p:Livery,a:number,pace:number,q:number,attack:boolean,k:'ironwolf'|'thunder'|'blink'){
  const rift=k==='blink',lightning=k==='thunder'
  const d=rift?'#3f2e79':slate,b=rift?'#9978fc':lightning?p.i:steel
  const l=rift?orchid:lightning?white:silver
  const y=-13+round(sin(2*a)*2*pace)+round(2*q)-(attack?3:0)
  const coat=rift?{...p,d,s:b,m:l,t:l}:lightning?{...p,d,s:b,m:l}:p
  const tx=-32,ty=y+round(3*sin(a))-(lightning?12:5)
  line(g,6,d,b,-11,y,-22,y-1,tx+2,ty+3)
  line(g,4,b,l,-24,y-1,tx,ty,tx-1,ty-4)
  if(rift){
    for(let i=0;i<5;i++)rect(g,i%2?l:b,-19-i*4,ty+i*2,8,1)
  }
  for(const i of [-1,1])for(const s of [-1,1]){
    const phase=a+(i===s?0:PI),x=11*s+3*i
    const xx=x+cos(phase)*6*pace,yy=-3-Math.max(0,sin(phase)*6*pace)
    line(g,3,d,i<0?d:b,x,y,x-s*2,y+6,xx,yy,xx+3,yy)
    rect(g,i>0?l:b,xx-1,yy-1,5,2)
    if(lightning&&i>0&&pace)spark(g,ice,a,xx,yy,xx-9,yy-4)
  }
  oval(g,ink,-2,y,17,8);oval(g,d,-2,y,16,7);oval(g,b,0,y-2,15,5)
  for(let j=0;j<3;j++)set(g,-16+j*5,y-6,['######','#wmmg#','#msso#','#dssg#','.##dd#','...###'],coat)
  rider(g,rift?{...p,g:l,m:mint}:p,-3,y-5,a)
  const xx=11+(attack?4:0),ny=y-6+round(q*3)+(rift?-7:0)
  if(!rift){
    set(g,xx-7,ny-10,[
      '...##.......##..........','...#m##....#s#..........','...#wmk#..#mm#..........',
      '...#wms###msm#..........','..##msdmwmmsg##.........','.#mssdmmsssgsg##........',
      '.#wmsdssdoggmmms#.......','.#msdmoggggggggm#.......','#wmdoog#######sd###.....',
      '.#mmdss#ytwtt#ssmmm##...','.#wsdhws#tt##mmwwwwkk#..','#wmssdmwwmmwwwcccmmdk#..',
      '.#ssdsmmwwwwwk#ccccc#...','#msdssmwwc##cw##w###....','.#dsgdsmcckk#nn###......',
      '#mssmogdcmwwcwwcc##.....','##dssgodmsmmccccc#......','.#skdsgod######..........',
      '..##msdgo#..............','....#dgg#...............','.....###................',
    ],coat)
  }else{
    line(g,9,d,b,6,y,10,y-9,xx,ny)
    set(g,xx-6,ny-9,[
      '...#.....##.......','..#p#...#pe#......','..#et###epi#......','.#pepvvvove##.....',
      '#vpvggeeeeggv#....','.#uggggeeeekv#....','#puv#ewwee#kkv#...','.#uuv#####kggv#...',
      '.#pvvuuuggvvoo#...','#pv#uvvggooeeov#..','.#u#kvggvvvvee#...','#pv####ovvvuuk#...',
      '##....#oguukgg#...','.......###gggo#...','..........####....',
    ],coat)
    for(let j=0;j<12;j++){
      const u=j*turn/12+a*.34
      rect(g,j%2?orchid:mint,cos(u)*24-4,sin(u)*17+y-9,3,2)
    }
  }
  if(k==='ironwolf'){
    const ang=attack?-.1:-.43+q*.29
    const X=-2+cos(ang)*43,Y=y-9+sin(ang)*43
    line(g,2,wood,sun,-14,y-4,-2,y-9,X,Y)
    line(g,4,steel,white,X-cos(ang)*8,Y-sin(ang)*8,X,Y)
    line(g,1,silver,white,X,Y,X+cos(ang)*6,Y+sin(ang)*6)
    scarf(g,p,X-6,Y+4,a,9)
    if(q||attack)gleam(g,X,Y,ice)
  }else if(lightning){
    for(let j=0;j<3;j++)spark(g,ice,a+2*j,-21,y-8,-29+j*7,y-21-j*4)
    spark(g,ice,a,xx+10,ny-3,xx+19,ny-16-q*7)
    if(attack)gleam(g,xx+10,ny,ice,8)
  }else{
    const handX=attack?13:-5
    line(g,2,slate,silver,handX,y-9,handX-5,y-24)
    line(g,4,'#973990',mint,handX-6,y-23,handX-1,y-28,handX+6,y-25)
    charge(g,handX,y-25,mint,q,a)
  }
}

function garden(g:Brush,p:Livery,a:number,pace:number,q:number,hit:boolean){
  const y=-28+round(2*sin(2*a)*pace)+round(4*q)
  for(const s of [-1,1]){
    const x=s*12,xx=x+sin(a)*s*5*pace,yy=-5-abs(Math.min(0,cos(a)*s))*5*pace
    line(g,10,'#59273a',wood,x,y,xx-3*s,yy-11,xx,yy)
    for(let i=-1;i<=1;i++)line(g,3,wood,'#c87c49',xx+2*i,yy-5,xx+7*i,yy+2)
    line(g,4,wood,'#cb7736',x,y+6,xx+6*s,yy-8,xx+8*s,yy-14)
  }
  for(const s of [-1,1]){
    const x=29*s,yy=y-8+round(sin(a)*2*s)-round(15*q)+(hit?17:0)
    line(g,8,'#672f46',wood,s*10,y-6,22*s,y,x,yy)
    for(let i=-1;i<=1;i++)line(g,3,wood,'#ca844d',x,yy,x+i*6,yy-8)
  }
  set(g,-15,y-19,[
    '...##gg#################gg##...','..#goyygbbbbobbbbbbbbbboyygo#..',
    '..#obobblhllbooolllllllbbobg#..','.#bboobllbbbbboobbbbbloobbob#..',
    '.#bbnoobbnnnbooaobnnnbobnbnbb#.','.#onbboooooogoooyoooooobbbonb#.',
    '.#onnooooooooogooogoooooooonb#.','.#obnnnnnnbnboogoobnnnnnnbbob#.',
    '.#oon#lll##nboogoobn##llll#ob#.','.#oon#fwwyl##ogoog##lyywwf#ob#.',
    '.#obbo#llff##obboo##fffol#bob#.','.#onbbo####bbooyyobbo###bboob#.',
    '.#onooobbbboogoyygooobbbboobg#.','.#ononnooobboooyyooobooobnnob#.',
    '.#bobbnoobobnonbonbnboobnooob#.','..#nbboobbnooonnnnobboobnobbb#.',
    '..#oblllbbb#########bbbblllbo#.','..#bbhlhbbbbnonononobbbhlhlb#..',
    '...#bohlbboobbogggobbbblhoo#...','....#obllbbonnoyygoobollbo#....',
    '....#obblloobohyyhbohllbo#.....','.....##bblhllleeeellhlbb##.....',
    '......#blhblhjjeejhlhhlb#......','.......##ll#lhjhhjhl##h#.......',
    '........#h#.#hllllh#.##........','............#hhlhh#............',
    '.............##lh#.............','...............##..............'
  ],p)
  const leaf=(x:number,z:number,r:number)=>{
    oval(g,ink,x,z,r+1,r*.7+1);oval(g,'#126956',x,z,r,r*.7)
    oval(g,'#38ac59',x,z-2,r-1,r*.56);oval(g,'#a9df47',x-2,z-4,r-3,r*.33)
    for(let i=0;i<3;i++){
      const u=x+round((i-1)*r*.56),v=z+sin(x+2*i)*3
      rect(g,wood,u-2,v-1,5,4);rect(g,'#ff6172',u-2,v-2,4,3);rect(g,honey,u-1,v-2,2,1)
    }
  }
  for(let i=-2;i<=2;i++)leaf(i*11,y-23+abs(i)*2+sin(a+i),i===0?12:10)
  for(const s of [-1,1]){
    const yy=y-35+round(sin(a)*s)
    line(g,3,wood,bronze,s*10,y-24,s*10,yy+1)
    line(g,1,wood,sun,9*s,yy+8,10*s,yy+1)
    set(g,s*10-5,yy-8,[
      '...#i#....','..#itt##..','.#iggggo#.','#ygoyioggo','###smm####',
      '.#s#kk#s#.','..#yyyy#..','.#tiiggti#','..#iiiig#.','..#dk#dk#.',
    ],p)
  }
  line(g,2,wood,sun,-16,y-31,16,y-31)
  charge(g,1,y, mint,q,a)
}

function boiler(g:Brush,p:Livery,a:number,pace:number,q:number,attack:boolean){
  const y=-25+round(sin(2*a)*2*pace)+round(2*q)
  for(const s of [-1,1]){
    const x=12*s+round(sin(a)*s*5*pace),dy=round(Math.max(0,cos(a)*s*5*pace))
    line(g,10,slate,steel,11*s,y,x,-9-dy)
    set(g,x-8,-12-dy,[
      '..###########...','.#gomsddsmgoo#..','.#obmsksmmgoo#..','.#oggggggggoo#..',
      '.#dkdmssdkddd#..','.#okkkkddddsk##.','#gosssddddssmmm#','#goommsssssdddk#',
      '#oggggggggggggo#','#kbkkbbkkbbkkbk#','################'
    ],p)
  }
  for(const s of [-1,1]){
    const x=-10+s*8
    for(let i=0;i<5;i++){
      const k=(a/turn+i/5)%1
      oval(g,'#fdfaf0a9',x+sin(k*5+s)*3-k*9,y-24-15*k,2+k*3,2+k*2)
    }
    line(g,7,bronze,sun,x,y-17,x,y-27)
    rect(g,ink,x-6,y-30,12,6);rect(g,steel,x-5,y-29,10,3)
  }
  oval(g,ink,-3,y-6,21,19);oval(g,bronze,-3,y-6,19,17);oval(g,'#f49439',-3,y-9,17,13)
  for(let i=-1;i<=1;i++){
    const x=-2+i*12
    line(g,4,slate,silver,x,y-21,x,y+6)
    for(let j=0;j<3;j++)rect(g,ink,x-1,y-19+j*9,2,2)
  }
  scarf(g,p,5,y-26,a,14)
  helm(g,9,y-13,p)
  set(g,-19,y-15,[
    '....###########....','...#gggyyyygggo#...','..#ygoooooogooggo#.',
    '.#ggk#########ogo#.','.#go#nrkaaarkn#og#.','#ggo#ar#aya#rr#ogg#',
    '#ggo#ya#yyy#ra#ogg#','#ggo#yy#ywy#ay#ogg#','#ogo#wy#ywy#yy#ogo#',
    '.#go#yy#yyy#yy#og#.','.#go###########og#.','..#oggooooooogggo#.',
    '...#gggggggggggo#..','....###########....',
  ],p)
  line(g,8,slate,silver,-18,y-11,-24,y+1,-17,y+9)
  const x=(attack?40:27)-round(q*6)
  line(g,10,steel,silver,8,y,x,y)
  for(let i=0;i<2;i++)line(g,3,wood,sun,9,y+i*9-5,x,y+i*9-5)
  set(g,x-6,y-11,[
    '..######.......','.#wggooo#......','#ygoossmm#.....','#yooogdsmm#....',
    '#ggogodsggo#...','#goookssgog##..','#gok##aayogg#..','#goskkaayogg#..',
    '#gosskkogggo#..','#gosmmmsggog#..','#gosmgoggygo##.','#gos#wwwoggggo#',
    '#gos#cwcogggoo#','#gosskkggoo##..','#goskk#ggo#....','#goggo#yo#.....',
    '#goooodss#.....','#ygoossm#......','.#ggdoo#.......','..#####........'
  ],p)
  charge(g,x+5,y,sun,q,a)
  if(attack)gleam(g,x+9,y,sun,6)
}

function bell(g:Brush,p:Livery,a:number,q:number,attack:boolean){
  const path=sin(a)*(2+q*5)
  line(g,2,steel,silver,-16,-24,-14,-45,15,-45,16,-24)
  set(g,-8+path,-49,[
    '.....#####......','....#gyyyg#.....','....#go#og#.....','...##ggggg##....',
    '..#oyyyyyggg#...','..#ggggoooggo#..','..#ygooooobgo#..','..#yg#opo#bgo#..',
    '.#gyogpppgoogo#.','.#gggoogooobgo#.','#gyyggggggggggo#','#oobooooooooobo#',
    '.##############.','......#go#......','.......##.......'
  ],p)
  torso(g,0,-7,p)
  line(g,5,slate,silver,-4,-30,-4,-15,4,-15,4,-29)
  set(g,-8,-35,[
    '..###########...','.#ggooyyygoog#..','#ogkkssmmskkog#.',
    '#gggmmmmmmmggg#.', '#okmwccwccwmko#.', '#okc####c###co#.',
    '#gkc#ppe#ppeco#.', '.#kc#ee##ee#c#..','.##mccc##cccm#..',
    '..#g#wwwwww#g#..','...#o####o#o#...','....########....'
  ],p)
  for(const i of [-1,1]){
    const x=i*15,y=-16-round(q*9)+(attack?7:0)
    line(g,5,slate,steel,i*7,-22,x,-24,x,y)
    set(g,x-5,y-3,[
      '.########..','#omssdmgo#.','#gsdkkdgo#.','#ggoggoggo#','#oksppksgo#',
      '#gospekdgo#','#goskkddgo#','.##gogog##.','..#######..'
    ],p)
  }
  charge(g,path,-41,mint,q,a)
  if(attack)for(const y of [-30,-24,-17])for(const s of [-1,1])stroke(g,mint,2,s*17,y,s*21,y-4)
}

function lantern(g:Brush,p:Livery,a:number,q:number,attack:boolean){
  const y=-27-round(5*q)-(attack?5:0),x=14+round(sin(a)*2)
  set(g,-11,-39,[
    '.........###.........','.......##eye##.......','......#ehgyghe#......',
    '.....#emwwwwmje#.....','....#hwwmjjmmwje#....','...#emwcjehhwmwje#...',
    '..#emwcehhhjjmwmjh#..','..#mwygggggyggoymh#..','.#mcyggokkkokoggyjh#.',
    '#mwygokk#ee#kkkogyjh#','#myookkk#ee#kkokogyh#','.#mygo##kkkk###ogmh#.',
    '..#mmogggyyggggomh#..','...#mmjggyygghjmh#...','....#hcmmmmmmchj#....',
    '.....#hhjhhjjjh#.....','......##hehehh#......','........#####........'
  ],p)
  for(let i=0;i<15;i++){
    const w=6+i*.44
    rect(g,ink,-w,-23+i,w*2+1,2)
    rect(g,i<12?'#118682':sun,-w+1,-23+i,w*2-1,1)
    rect(g,i<12?silver:cream,-w+2,-23+i,w*.4,1)
  }
  set(g,-6,-24,['.##########.','#gggyyyyggg#','.#hooooogh#.','..##hjjh##..'],p)
  rect(g,ink,-3,-22,7,12);rect(g,mint,-1,-20,3,8);rect(g,mint,-3,-18,7,3)
  line(g,2,wood,sun,7,-19,13,y-4,x,y-5)
  set(g,x-6,y-7,[
    '.....###.....','....#ygo#....','...#g##go#...','..#ygggggo#..',
    '.#gyyyyyygo#.','..#ojjjjjo#..','..#gjeeejg#..','..#gjewwjg#..',
    '..#gjwywjg#..','..#gjeeejg#..','..#ojjjjjo#..','.#gyyygyygo#.',
    '..#gggooggo..','...#######...','.....#g#.....'
  ],p)
  for(let i=0;i<4;i++){
    const r=(a/turn+i/4)%1
    gleam(g,x+(i%2?-1:1)*6*sin(i+r*5),y-3-r*15,mint,1)
  }
  charge(g,x,y,mint,q,a)
}
function shield(g:Brush,p:Livery,q:number,attack:boolean,a:number){
  const x=-2-round(5*q)+(attack?8:0)
  set(g,x,-38,[
    '...........##..........','..........#yy#.........','..##....##yggy##....##.',
    '.#gg####goooooog####gg#','.#ogygggggggggggggggoo#','.##ommmmmmmmmmmmmmmoo##',
    '.#mgmmsssssgssssssmmgm#','.#sgmsdkkkkgkkkkkdsmgs#','.#sgmskkddgygddkkksmgs#',
    '.#dgmskdkglylgkddksmgd#','.#dgmdkkgl###lgkkkdmgo#','.#ogmdkgl##e##lgkkdmgd#',
    '.#ogmdgl##eee##lgkdmgd#','.#ogmlg##eewee##lgdmgd#','.#gggg##eewwwee##ggggg#',
    '.#ogmlg##eewee##lgdmgd#','.#ogmdgl##eee##lgkdmgd#','.#ogmdkgl##e##lgkkdmgd#',
    '.#ogmdkkgl###lgkkkdmgo#','.#dgmskdkglylgkddksmgd#','.#sgmskkddgygddkkksmgs#',
    '.#dgmsdkkkogoookkdsmgd#','..#gomskddoyoddkksmgd#.','..#ogooskkoyokkssoggo#.',
    '...#myooggggggggoygm#..','...#ssyggooooogyyssm#..','....#dossggoggssood#...',
    '.....#ggomsssmoggg#....','......##oggggggo##.....','........##oyyo##.......',
    '..........#oo#.........','...........##..........',
  ],p)
  if(q||attack)charge(g,x+11,-24,mint,q||1,a)
}
function twin(g:Brush,p:Livery,q:number,attack:boolean){
  for(const i of [-1,1]){
    const x=9*i,y=-18
    line(g,3,ink,silver,5*i-2,y-5,x,y)
    const d=attack?(i<0?.32:-.31):i*(.93-q*.7)-PI/2
    const u=x+cos(d)*19,v=y+sin(d)*19
    line(g,3,'#84509e',i===1?ice:orchid,x,y,u,v)
    stroke(g,white,1,x,y-1,u,v-1)
    line(g,1,ink,sun,x-sin(d)*4,y+cos(d)*4,x+sin(d)*4,y-cos(d)*4)
    gleam(g,u,v,i===1?orchid:ice,2)
  }
  if(q)rect(g,p.t,2,-31,3,1)
}
function rifle(g:Brush,p:Livery,a:number,q:number,attack:boolean){
  const x=attack?-13:-8,y=-22+round(sin(a))
  line(g,3,slate,silver,x-7,y-1,x+3,y+5)
  line(g,6,slate,steel,x,y+4,x+31,y+4)
  for(let j=0;j<2;j++)line(g,3,bronze,sun,x+6,y+j*8,x+29,y+j*8)
  set(g,x,y-4,[
    '.....#######.....','...##ggyyyyg##...','..#oyygooooyyg#..',
    '.#gyogkkkkkgoyg#.','.#yggkdddddkgyy#.','#gogkdgaragdkgoo#',
    '#yokdgawwwagdkog#','#yokdarwwwradkog#','#yokdgawwwagdkog#',
    '#gogkdgaragdkgoo#','.#yggkdddddkgyy#.','.#gyogkkkkkgoyg#.',
    '..#oyygooooyyg#..','...##ggyyyyg##...','.....#######.....',
  ],p)
  for(let j=0;j<3;j++){
    const k=x+19+j*4
    rect(g,ink,k,y-1,4,11);rect(g,sun,k+1,y-1,2,10)
    rect(g,q>(j+1)/4?white:flame,k+1,y+1,2,6)
  }
  rect(g,ink,x+31,y-1,5,11);rect(g,silver,x+32,y,3,9);rect(g,sun,x+34,y+1,2,7)
  charge(g,x+36,y+4,sun,q,a)
  if(attack)gleam(g,x+38,y+4,honey,7)
}

function soldier(g:Brush,k:Hybrid,p:Livery,a:number,pace:number,q:number,attack:boolean){
  const glass=k==='glass',bellman=k==='relic',healer=k==='mercy'
  const c=glass?'#8944bf':healer&&p===neutral?'#24a88f':bellman?'#425c63':p.i
  feet(g,0,a,pace,bellman?8:5)
  const bob=round(sin(2*a)*pace)+round(q*2)
  g.save();g.translate(0,bob)
  cape(g,-3,-26,a,c,glass?'#452273':ink,glass?orchid:healer?mint:p.t)
  if(healer)lantern(g,p,a,q,attack)
  else if(bellman)bell(g,p,a,q,attack)
  else{
    const gear=glass?{...p,s:'#a575d6',m:'#f8cfff',g:orchid}:k==='warden'?{...p,s:'#859083',m:'#dfebbe',g:sun}:p
    torso(g,-3,-9,gear)
    if(glass){
      for(const s of [-1,1])line(g,2,orchid,white,-2+s*4,-31,-3+s*10,-41)
      scarf(g,p,-6,-32,a,16)
    }
    if(k==='warden')line(g,3,bronze,cream,-10,-7,-14,-42)
    if(k==='bolt')set(g,-12,-41,['..########.....','.##ktwwwwtk##..','#oitwwwwwtiko#.','#ogitttttiggo#.', '.#ogggggygoo#..'],p)
    helm(g,-3,-23,gear)
    if(glass)twin(g,p,q,attack)
    if(k==='warden')shield(g,p,q,attack,a)
    if(k==='bolt')rifle(g,p,a,q,attack)
  }
  g.restore()
}

// Reuse the hand-rasterized poses across companies. Facing, allegiance
// bands, veteran marks and hit flashes are all independent of motion.
const sprites=new Map<string,HTMLCanvasElement>()
function picture(k:Hybrid,tick:number,opts:Pose){
  const frame=gait(arms[k],opts.seed??0,tick*1000/60,!!opts.moving,!!opts.quiet)
  const charge=round(Math.min(1,opts.wind??0)*5),attack=!!opts.attack
  const dye=opts.dye??(opts.enemy?'enemy':undefined)
  const id=[k,frame,+!!opts.moving,charge,+attack,dye].join('/')
  const saved=sprites.get(id)
  if(saved)return saved
  const g=canvas(144,110),p=palette(dye)
  const phase=frame*turn/8,q=charge/5,pace=opts.moving?1:0
  g.translate(72,100)
  switch(k){
    case 'skyaxe':case 'ironwing':dragon(g,p,frame,q,attack,k==='ironwing',dye);break
    case 'thunder':case 'ironwolf':case 'blink':mount(g,p,phase,pace,q,attack,k);break
    case 'garden':garden(g,p,phase,pace,q,attack);break
    case 'steam':boiler(g,p,phase,pace,q,attack);break
    default:soldier(g,k,p,phase,pace,q,attack)
  }
  if(sprites.size>=384)sprites.delete(sprites.keys().next().value!)
  sprites.set(id,g.canvas)
  return g.canvas
}
export function drawKin(g:Brush,kind:Hybrid,tick:number,opts:Pose={}){
  const art=picture(kind,tick,opts)
  g.save();g.imageSmoothingEnabled=false
  const {h,scale}=kinSize[kind]
  if(cos(opts.face??0)<0)g.scale(-1,1)
  g.drawImage(art,-72*scale,-100*scale,144*scale,110*scale)
  if(opts.veteran){
    const x=-round(12*scale),y=-round(h*.5)
    set(g,x,y,['#...#.','#y#y##','#ygoy#','#ggog#','#####.'],neutral)
    if(sin(tick*.13)>.8)gleam(g,x+3,y,sun)
  }
  if(opts.hit)gleam(g,7,-h*.59,white,5)
  g.restore()
}
const portraits=new Map<Hybrid,HTMLCanvasElement>()
export function kinPortrait(kind:Hybrid,tick=0){
  if(!tick&&portraits.has(kind))return portraits.get(kind)!
  const g=canvas(128,112),src=picture(kind,tick,{})
  // Crop to the moving silhouette before fitting the journal cell.
  const pixels=src.getContext('2d')!.getImageData(0,0,144,110).data
  let x=144,y=110,u=0,v=0
  for(let i=0;i<pixels.length;i+=4){
    if(!pixels[i+3])continue
    const a=(i/4)%144,b=Math.floor(i/576)
    x=Math.min(a,x);y=Math.min(b,y);u=Math.max(a,u);v=Math.max(b,v)
  }
  const w=u-x+1,h=v-y+1,s=Math.min(121/w,103/h)
  g.drawImage(src,x,y,w,h,round(64-w*s/2),round(56-h*s/2),round(w*s),round(h*s))
  if(!tick)portraits.set(kind,g.canvas)
  return g.canvas
}

// Use the same silhouette on a hire offer and in the field journal.
const thumbnails=new Map<Hybrid,string>()
export function kinArt(kind:Hybrid){
  if(typeof document==='undefined')return ''
  let image=thumbnails.get(kind)
  if(!image){
    image='<img alt="" src="'+kinPortrait(kind).toDataURL()+'">'
    thumbnails.set(kind,image)
  }
  return image
}
