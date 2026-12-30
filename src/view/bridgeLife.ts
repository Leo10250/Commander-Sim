import {canvas,oval,rect,stamp,type Brush} from './art'

// The watch's colours recur on the awnings, the guards and the broken
// standard. These are decorations on the banks, not selectable units.
const ink='#19162e',cream='#fffadb',gold='#ffcd55',wood='#bc6339',plum='#612d34'
const p={
  '#':ink,w:cream,g:gold,o:'#e5802e',r:'#b03038',t:wood,d:plum,
  m:'#a6b3c9',i:'#e6f6ff',s:'#535671',b:'#22c5bc',a:'#135374',c:'#9dfce8',
  f:'#ffbd86',h:'#704033',j:'#ff6962',v:'#9a4671',u:'#58335a'
}
const cache=new Map<string,HTMLCanvasElement>()
// Keep all the tiny linework in native pixels and scale the finished
// scene just once. Four frames per activity, shared by every crossing.
export function scene(g:Brush,key:string,paint:(brush:Brush)=>void){
  let s=cache.get(key)
  if(!s){
    const b=canvas(80,64)
    b.translate(40,53)
    paint(b)
    s=b.canvas
    cache.set(key,s)
  }
  g.drawImage(s,-40,-53)
}

function timber(g:Brush,x:number,y:number,w:number,h:number){
  rect(g,ink,x-1,y-1,w+2,h+2)
  rect(g,plum,x,y,w,h)
  rect(g,wood,x,y,w-1,h-1)
  rect(g,'#ffc375',x,y,w>h?w-1:1,w>h?1:h-1)
}

const shield=[
  '.#########.', '#wgggggggg#','#gbaaaaabg#','#gbbbwwcbg#','#gbbbbwbbg#',
  '#gabbwbbag#','.goawaaao#.','.ggbaaabg#.','..#goaog#..','...#ogo#...','....###....'
]
const helm=['...#####...','.##iiimm##.','#wiimmmmms#','#immssmsss#','#ggggggggg#','#sm######m#','.#s#i##i##.','..########.']
export function crew(g:Brush,x:number,y:number,step:number){
  oval(g,'#1f1c3166',x,y,7,2)
  rect(g,ink,x-4-step,y-3,4,4)
  rect(g,ink,x+1+step,y-3,4,4)
  stamp(g,helm,x-5,y-20,p)
  stamp(g,shield,x-5,y-12,p)
}

const tatters=[
  '.........#######....',
  '....###.#ccbbbbb###.',
  '...#bc##ccbbbbbbba##',
  '..#babbbbwwwwwbbbaa#',
  '..###abbbbbbwwbbbaa#',
  '....#abbbbbwbwbbbaa#',
  '...#abbbbwwbbwbbbaa#',
  '.##aaabbwwabbbbbbaa#',
  '#a###abwwaaaabaaaaa#',
  '...#aa###aa##aaaaaa#',
  '...###..#a#..######.',
  '..#a#...##..........',
  '..##................'
]

export function memorial(g:Brush,losses:number,fallen:boolean,wounded:boolean,beat:number){
  oval(g,'#15132c70',0,0,27,5)
  if(fallen){
    // A broken shaft leaning towards the river and Mara's torn arrow.
    for(let i=0;i<34;i++){
      const x=-7+Math.floor(i*.38)
      rect(g,ink,x,-i-3,5,3)
      rect(g,wood,x+1,-i-2,3,2)
      rect(g,gold,x+1,-i-2,1,2)
    }
    stamp(g,tatters,-11,-34+(beat===2?1:0),p)
    stamp(g,['..#..','.#w#.','#wgg#','.#o#.','..#..'],5,-40,p)
    stamp(g,['..########...','.##########..','#mssssmssms#.','#msdsmssdsss#','#############'],-10,-5,p)
  }
  if(wounded){
    // A bandaged veteran sitting beside a discarded helmet.
    stamp(g,[
      '...#######...','..#wiwwiwi#..','..#iiwwwwm#..','..#hf#ff#w#..',
      '..#hfffffh#..','...#hhhh##...','..##ccbaa#...','.#wmawaaa##..',
      '.#siibwwwbf#.','..#fsaa####..','..#ssa#bss##.','..####ssa#sh#',
      '..#hh#hh###h#','..#######.###'
    ],11,-15,p)
    stamp(g,helm,5,-6,p)
  }
  for(let i=0;i<losses;i++){
    const x=-12-4*(losses-1)+9*i,y=i%2?3:0
    stamp(g,shield,x-5,y-10,p)
    rect(g,ink,x-1,y-2,2,2)
    rect(g,ink,x,y-4,1,2)
    rect(g,ink,x+1,y-6,1,2)
    const wick=x-4
    rect(g,ink,wick-1,y-4,4,7)
    rect(g,cream,wick,y-3,2,5)
    oval(g,'#ffb43c70',wick,y-7,4,4)
    rect(g,p.o,wick-1,y-7,4,2)
    rect(g,gold,wick,y-8,2,3)
    rect(g,cream,wick+(beat&1),y-9,1,4)
  }
}

type Role='medic'|'merchant'|'parent'|'child'
function person(g:Brush,x:number,y:number,role:Role,beat:number){
  const small=role==='child',medic=role==='medic',merchant=role==='merchant'
  oval(g,'#23192a66',x,y,6,2)
  rect(g,ink,x-3,y-4,3,5)
  rect(g,ink,x+1,y-4,3,5)
  const cloth=medic?p:merchant?{...p,b:p.o,a:p.r,c:gold}:small?{...p,b:p.j,a:p.r,c:gold}:{...p,b:p.v,a:p.u,c:p.j}
  stamp(g,['..#######..','.#ccgbbba#.','#fbbbbbbaf#','.##gggga##.','..#aaaaaa#.','..########.'],x-5,y-8,cloth)
  const top=y-(small?11:14)-(beat===2?1:0)
  stamp(g,['..######..','.#hhhhhh#.','#hhoooohh#','#hhfffffh#','#hf#ff#fh#','.#ffffff#.','..######..'],x-4,top,p)
  if(medic)stamp(g,['..#######..','.#wiiwwww#.','#wiwwwwiww#','#bbbbbbbbb#','##aggggga##'],x-5,top-3,p)
  if(merchant)stamp(g,['...######...','..#cbcbbb#..','.#bbbaaaab#.','#gggggggggg#','############'],x-6,top-2,p)
  if(small||medic){
    const hand=x+(medic?5:-7),lift=beat===1||beat===2?2:0
    rect(g,ink,hand,y-9-lift,4,4+lift)
    rect(g,p.f,hand+1,y-8-lift,2,2)
  }
}

const heart=['.###.###.','#wjj#jjj#','#jjjjjjj#','#rjjjjjr#','.#rjjjr#.','..#rjr#..','...#r#...','....#....']

export function shelter(g:Brush,families:number,beat:number){
  oval(g,'#27223a75',0,-2,34,6)
  // A tent pitched over a timber frame with a luminous heart on its sail.
  timber(g,-8,-43,2,39)
  stamp(g,['.#########..','#wccbbbbbb##','#bbaawwwbba#','#babwwwwbaa#','#aaabwwbaaa#','#aaabbaaa##.','#########...'],-6,-43+(beat&1),p)
  rect(g,ink,-9,-35,22,1)
  for(let i=0;i<27;i++){
    const x=-8-Math.round(i*.76),y=-34+i
    rect(g,ink,x-1,y,22+2*(i*.76),1)
    rect(g,'#d29968',x,y,20+2*(i*.76),1)
    rect(g,'#ffdc97',x,y,20+i*.49,1)
    rect(g,cream,x,y,1+2*(i*.76),1)
    rect(g,p.a,x,y,2,1)
    rect(g,p.b,x+2,y,1,1)
    rect(g,p.b,-8+Math.round(i*.76),y,2,1)
    rect(g,p.a,10+Math.round(i*.76),y,2,1)
    if(i%4<2)rect(g,cream,2+Math.round(i*.76),y,1,1)
    if(i>12)rect(g,ink,-8-(i-12)*.48,y,1+(i-12)*.96,1)
  }
  stamp(g,heart,-12,-31,p)
  rect(g,ink,-29,-9,13,3)
  rect(g,p.b,-28,-8,11,1)
  rect(g,ink,0,-9,31,3)
  rect(g,p.b,1,-8,29,1)
  for(const peg of [-28,29]){
    timber(g,peg,-8,2,8)
    rect(g,cream,peg,-7,2,2)
  }
  person(g,-20,1,'medic',beat)
  person(g,7,2,'parent',(beat+2)%4)
  if(families>1)person(g,-2,5,'child',beat)
  if(families>2)person(g,19,0,'child',(beat+1)%4)
  if(families>3)person(g,29,3,'parent',beat)
  for(const x of [-33,24,-13]){
    rect(g,'#196651',x,0,1,4)
    rect(g,x===24?gold:'#ff7997',x-1,0,3,2)
    rect(g,cream,x,0,1,1)
  }
}

export function trading(g:Brush,busy:boolean,beat:number){
  oval(g,'#17142780',0,0,34,6)
  if(busy){
    timber(g,11,-24,2,21)
    timber(g,30,-24,2,21)
    timber(g,9,-11,24,9)
    person(g,24,-4,'merchant',beat)
    for(let i=0;i<5;i++){
      rect(g,ink,8+i*6,-29,7,11)
      rect(g,i%2?gold:p.j,9+i*6,-28,5,9)
      rect(g,i%2?p.o:p.r,9+i*6,-23,5,4)
    }
  }
  timber(g,-26,-32,2,29)
  timber(g,12,-32,2,29)
  timber(g,-29,-34,45,3)
  person(g,-8,-4,'merchant',beat)
  for(let i=0;i<7;i++){
    const x=-30+7*i
    rect(g,ink,x-1,-31,9,11)
    rect(g,i%2?cream:p.b,x,-30,7,6)
    rect(g,i%2?gold:p.a,x,-24,7,3)
    rect(g,ink,x,-21,7,3)
    rect(g,i%2?gold:p.a,x+1,-21,5,2)
  }
  timber(g,-28,-10,45,10)
  for(let i=-24;i<16;i+=6){
    rect(g,plum,i,-8,1,7)
    rect(g,gold,i,-6,1,1)
  }
  for(let i=0;i<4;i++){
    const x=i%2?3: -23,y=i<2?-13:-10
    for(let k=0;k<4;k++){
      oval(g,ink,x+3*k+i%3,y,2,2)
      oval(g,i%2?gold:p.j,x+3*k+i%3,y,1,1)
    }
  }
  timber(g,-29,-10,47,3)
  stamp(g,['..#######..','.#wwggggo#.','#wggowoggo#','#wgowgwooo#','#ggogggoro#','.goowgooro#','.#goowoor#.','..#######..'],-10,-39,p)
  person(g,busy?17:23,5,'parent',beat)
}

export function brokenWheel(g:Brush,x:number,y:number){
  stamp(g,[
    '....#######....','..##tggggt##...','.#oh#d#d#ht#...','#gdhtd#dhgd#...',
    '#tddht#hgdd#...','#gttdddt####...','#g#ddggo#..##..','#tthdogg#..#t#.',
    '#tddht#hg###g#.','.#ohtd#dhgddt#.','.#gh#d#dh#hg#..','..##gtttttg#...','....#######....'
  ],x-7,y-13,p)
  rect(g,plum,x-14,y,23,1)
  rect(g,wood,x-12,y+1,15,1)
}

export function abandonedChest(g:Brush,x:number,y:number){
  oval(g,'#25192e66',x,y,13,3)
  stamp(g,[
    '..##############..','.#ogttttttttttgo#.','#ogddddddddddddgo#','#ogddddddddddddgo#',
    '#ogddddddddddddgo#','##################','#oddddddddddddddo#','#od###########ddo#',
    '#od############do#','#dddddddddddddddd#','##################','#ogttttt..tttttgo#',
    '#ootdddd..ddddtoo#','#gotddddddddddtog#','#oottttttttttttoo#','##################'
  ],x-9,y-16,p)
  stamp(g,['.###..','#wgg#.','#go...','#####.','#gwg#.','#####.'],x+8,y-4,p)
}

export function protectedCrate(g:Brush,x:number,y:number){
  timber(g,x-10,y-14,21,14)
  for(let i=-6;i<=6;i+=4)rect(g,plum,x+i,y-13,1,13)
  timber(g,x-11,y-15,23,3)
  timber(g,x-11,y-2,23,3)
  stamp(g,shield,x-5,y-12,p)
}
