import type { WildPlace } from '../game/wilderness'
import { canvas, oval, random, rect, stamp, type Brush } from './art'

type Kind=WildPlace['kind']
const ink='#201c32', umber='#553038', bronze='#a45331', gold='#ffb735', gleam='#fff59d'
const sheets=new Map<string,HTMLCanvasElement>()

// Draw once on a 72×64 pixel grid. The same silhouette appears on the
// actual trail, on the tactical map and in a party's capture receipt.
export function wildArt(kind:Kind,spent=false){
  const key=kind+spent
  const prior=sheets.get(key)
  if(prior)return prior
  const g=canvas(72,64)
  g.translate(36,48)
  oval(g,'#14213954',-3,1,kind==='cache'?16:29,kind==='cache'?6:10)
  switch(kind){
    case 'cache': chest(g,spent);break
    case 'camp': camp(g);break
    case 'spring': spring(g);break
    case 'lair': den(g);break
    case 'stockade': stockade(g,spent);break
    case 'roost': nest(g,spent);break
    case 'caldera': caldera(g,spent);break
  }
  sheets.set(key,g.canvas)
  return g.canvas
}

// Separate ground art stays underneath the fighting. The highland scar
// cools to ash once claimed, retaining the shape of the place on return.
export function wildGround(kind: Kind, spent: boolean) {
  const key = 'ground/' + kind + spent
  const prior = sheets.get(key)
  if (prior) return prior
  const g = canvas(166, 122)
  g.translate(83, 61)
  const r = random(750 + kind.charCodeAt(0) * 727 + kind.length)
  const stars = kind === 'caldera', fire = kind === 'roost', orcs = kind === 'stockade'
  const shade = stars ? '#381948' : fire ? '#552537' : '#723326'
  const stone = stars ? '#65417c' : fire ? '#784447' : '#a65335'
  const light = stars ? '#ca6bff' : fire ? '#ff712b' : '#f9ad4e'
  const core = stars ? '#ffe0fe' : '#ffef8a'
  for (let i = 0; i < 170; i++) {
    const a = i * 2.4, radius = Math.sqrt(r()) * 66
    const x = Math.cos(a) * radius, y = Math.sin(a) * radius * .64
    oval(g, (i % 4 ? shade : stone) + (radius > 54 ? '57' : '85'), x,y,6 + 10*r(),4 + 6*r())
  }
  for (let i = 0; i < 125; i++) {
    const x = (r()-.5)*148, y = (r()-.5)*98
    if (x*x + 2.37*y*y > 76**2) continue
    rect(g, shade, x,y,4,2)
    rect(g, stone, x+.5,y-.5,2,1)
  }
  if (!orcs) {
    // Branching seams of magma. Violet seams end at fallen star shards.
    for (let j = 0; j < 9; j++) {
      const a = j * Math.PI * 2 / 9 + r() * .29
      let x = Math.cos(a) * 10, y = Math.sin(a) * 6
      for (let i = 0; i < 44; i++) {
        const turn = a + (r()-.5)*1.94
        x += Math.cos(turn)*1.46
        y += Math.sin(turn)*.92
        rect(g, ink,x-3,y-2,7,5)
        if (!spent) {
          rect(g,light,x-2,y-1,5,3)
          rect(g,core,x,y,2,1)
        }
      }
    }
  }
  for (let i = 0; i < 16; i++) {
    const a = i * Math.PI / 8
    if (i%4 === 0) continue
    const x = Math.round(Math.cos(a)*(54 + r()*12)), y = Math.round(Math.sin(a)*37)
    const n = Math.round(9 + 8*r())
    oval(g, '#19132880', x, y+1, 8,3)
    if (orcs) {
      // Skull stakes and the broken shields of previous attackers.
      rect(g,ink,x-2,y-n,4,n)
      rect(g,bronze,x,y-n,1,n)
      rect(g,ink,x-4,y-n,9,8)
      rect(g,'#f1cb8e',x-3,y-n+1,7,4)
      rect(g,'#e9b06b',x-2,y-n+5,5,2)
      for (const j of [-2,1]) rect(g,ink,x+j,y-n+3,2,2)
    } else {
      for (let j=0;j<n;j++) {
        const w=Math.max(1,Math.round(5 - j*5/n)), dx=Math.round(Math.cos(a)*j*.38)
        rect(g,ink,x+dx-w-1,y-j,w*2+3,2)
        rect(g,spent?stone:light,x+dx-w,y-j,w*2+1,1)
        rect(g,shade,x+dx,y-j,w+1,1)
        if (!spent && j>n*.48) rect(g,core,x+dx-w,y-j,1,1)
      }
    }
  }
  sheets.set(key, g.canvas)
  return g.canvas
}

function stockade(g:Brush, spent:boolean) {
  for (const s of [-1,1]) {
    for (let j=0;j<6;j++) {
      const x=s*(10+j*4), y=3-j, h=17+(j%2)*5
      rect(g,ink,x-3,y-h-6,7,h+7)
      rect(g,bronze,x-2,y-h,5,h)
      rect(g,'#f89244',x-2,y-h,2,h)
      rect(g,'#ffe4a6',x-2,y-h-4,5,4)
      rect(g,'#fff6d7',x-1,y-h-7,3,3)
      rect(g,ink,x-3,y-8,7,4)
      rect(g,gold,x-1,y-7,2,2)
    }
  }
  rect(g,ink,-17,-27,35,32)
  for(const s of [-1,1]) {
    rect(g,'#8f2e27',s*13-2,-24,5,27)
    rect(g,'#e95530',s*13-2,-24,2,27)
    for(let j=0;j<19;j++) {
      const x=s*(15+Math.floor(10*Math.sin(j/13)))
      rect(g,ink,x-4,-23-j,9,4)
      rect(g,'#eebc7b',x-3,-23-j,6,3)
      rect(g,'#fff5c5',x-2,-23-j,3,2)
    }
  }
  oval(g,ink,0,-28,18,12)
  oval(g,'#e3af70',0,-29,15,10)
  oval(g,'#fff5c5',0,-31,13,8)
  rect(g,'#edce8e',-10,-26,21,11)
  for(const s of [-1,1]) {
    rect(g,ink,s*7-4,-31,9,7)
    if(!spent)rect(g,'#ec391d',s*7-2,-29,5,3)
    rect(g,ink,s*6,-20,2,6)
  }
  rect(g,ink,-2,-25,5,4)
  if(!spent)for(let j=-2;j<=2;j++)rect(g,'#ffbf5b',j*4,-13,2,5-Math.abs(j))
}

function caldera(g:Brush, spent:boolean) {
  // A black, winged crater with an eclipsed star suspended above it.
  for (const s of [-1,1]) for(let j=0;j<4;j++) {
    const height=23+6*j
    for(let i=0;i<height;i++) {
      const w=Math.round(9*(1-i/height)), x=s*(4+4*j+Math.round(i*.37))
      rect(g,ink,x-w-1,3-i,2*w+3,2)
      rect(g,'#512e69',x-w,3-i,2*w+1,1)
      if(!spent)rect(g,'#c96dff',x-w,3-i,Math.min(3,w+1),1)
    }
  }
  oval(g,ink,0,0,28,10)
  oval(g,'#704b97',0,0,26,8)
  if(spent)return
  oval(g,'#f17bff',0,0,23,5)
  oval(g,'#fff8db',0,0,17,2)
  rect(g,'#fff5bf',-1,-23,3,25)
  oval(g,ink,0,-26,17,17)
  oval(g,'#d076f6',0,-26,15,15)
  oval(g,'#ffdafc',0,-26,13,13)
  oval(g,'#301243',0,-26,11,11)
  for(let j=-21;j<=21;j++){
    const w=Math.max(1,Math.round(12/(.9+Math.abs(j))))
    rect(g,'#ffe8fc',-w,j-26,2*w+1,1)
  }
  oval(g,'#ffbd43',0,-26,4,4)
  rect(g,'#fffbe8',-2,-28,5,5)
}

function chest(g:Brush,spent:boolean){
  // Separate the raised lid from the front straps. The dark well and
  // bright lip need to survive the smaller, dimmed view on the trail.
  if(spent)return stamp(g,[
    '...........######...........',
    '...........#hggb#...........',
    '....########hggb########....',
    '...#hhhhhhgggggggggggggb#...',
    '..#hggbbbbbbbbbbbbbbbbggb#..',
    '..#gg#ssssssssssssssss#gb#..',
    '..#hg#dwwwwwwwwwwwwwwd#gg#..',
    '..#gg#dddddddddddddddd#gb#..',
    '..#gb#ssssssssssssssss#gb#..',
    '..#bb#dddddddddddddddd#bb#..',
    '...#b#ssssssssssssssss#b#...',
    '...######################...',
    '..#hggg#bbbbbbbbbbbb#gggb#..',
    '..#ggb#ssssssssssssss#ggb#..',
    '.#hgb#seeeeeeeeeeeeees#ggb#.',
    '.#gg#seeeeeeeeeeeeeeees#gb#.',
    '#hgb#eeeeeeeeeeeeeeeeee#ggb#',
    '#ggb#eeeeeeeeeeeeeeeeee#ggb#',
    '#hhhhhhhhhhhhhhgggggggggggb#',
    '#ggggggggg########ggggggggb#',
    '###########hhgggb###########',
    '.#swghg#rw#ggssgg#rw#ghgsd#.',
    '.#dwghg#ww#ggssgg#ww#ghgdd#.',
    '.#dsghg#dd#bbbbbb#dd#ghgsd#.',
    '.#swgbg#ww########ww#gbgsd#.',
    '.#dwhgg#rwwwwwwwwwww#hggdd#.',
    '.#ssggb#dddddddddddd#ggbss#.',
    '.#ssbbbssssssssssssssbbbss#.',
    '.##########################.',
  ],-14,-26,{'#':ink,s:umber,d:'#8d3d31',w:'#d4662e',r:'#fb9333',b:'#ca702c',g:gold,h:gleam,e:'#110d22'})

  const r=(x:number,y:number,w:number,h:number,c:string)=>rect(g,c,x,y,w,h)
  r(-13,-12,26,15,ink)
  r(-11,-11,22,12,umber)
  r(-10,-7,20,6,'#b7592b')
  r(-10,-7,20,2,'#e78431')
  r(-12,0,24,2,'#713431')
  r(-13,-15,26,6,ink)
  r(-11,-17,22,8,ink)
  r(-11,-14,22,4,bronze)
  r(-9,-15,18,4,'#e47b29')
  r(-9,-15,18,2,'#ffae33')
  r(-12,-10,24,2,gold)
  r(-12,-10,24,1,gleam)
  r(-4,-11,8,7,ink)
  r(-3,-10,6,5,gold)
  r(-1,-9,2,3,umber)
  for(const [x,y] of [[-17,3],[-13,5],[11,4],[15,2],[12,1]]){
    r(x,y,4,3,umber)
    r(x,y,4,2,gold)
    r(x+1,y,2,1,gleam)
  }
  for(const x of [-10,7]){
    r(x,-15,3,16,gold)
    r(x,-14,1,15,gleam)
    r(x+1,-4,1,2,umber)
  }
}

function camp(g:Brush){
  // Red hide tents below a long forked standard and two tusk palings.
  for(const [x,y,k] of [[-17,-6,.72],[16,-4,.82],[0,1,1]]){
    g.save()
    g.translate(x,y)
    g.scale(k,k)
    for(let i=0;i<=24;i++){
      const w=1+Math.round(i*.69)
      rect(g,ink,-w,-25+i,w*2,3)
      rect(g,'#982d31',-w+2,-25+i,Math.max(0,w*2-4),1)
      if(i>3)rect(g,i%9===0?'#ffb355':'#ee5b30',0,-25+i,w-2,1)
      if(i>=10)rect(g,ink,-(i-10)*.43,-25+i,(i-10)*.86+1,3)
    }
    g.restore()
  }
  rect(g,ink,-2,-45,3,24)
  rect(g,'#ffce6c',0,-44,1,20)
  for(let i=0;i<12;i++){
    const w=19-(i<6?i:11-i)
    rect(g,ink,1,-44+i,w+1,2)
    rect(g,'#d33728',2,-44+i,w-2,1)
  }
  rect(g,'#fff5bc',5,-41,6,4)
  rect(g,'#fff5bc',6,-37,4,2)
  rect(g,ink,6,-39,1,1)
  rect(g,ink,9,-39,1,1)
  for(const side of [-1,1])for(let j=0;j<5;j++){
    const x=side*(11+j*4), y=6-j
    rect(g,ink,x-2,y-9,5,10)
    rect(g,bronze,x-1,y-9,3,8)
    rect(g,'#efd2a2',x-1,y-11,3,4)
    rect(g,'#fff4cd',x,y-13,1,3)
  }
}

function spring(g:Brush){
  for(let j=0;j<16;j++)oval(g,j%3?'#34655d':'#6a914a',Math.cos(j*1.83)*21,Math.sin(j*1.83)*7,8,4)
  oval(g,'#17394b',0,-1,26,10)
  oval(g,'#268592',0,-2,24,9)
  oval(g,'#59eed3',1,-3,20,7)
  oval(g,'#1f9bac',1,-4,16,5)
  oval(g,'#a2ffe8',0,-4,8,3)
  for(const side of [-1,1]){
    const x=side*16
    rect(g,ink,x-4,-21,9,17)
    rect(g,'#3b6974',x-3,-20,7,15)
    rect(g,'#87c2ab',x,-20,3,14)
    rect(g,'#baf6c3',x-4,-22,10,3)
    rect(g,'#fff9ad',x-3,-23,7,1)
    rect(g,'#49fbe5',x-1,-16,2,7)
  }
  for(let i=0;i<25;i++){
    const w=Math.ceil((12-Math.abs(i-12))*.6)
    rect(g,'#12475f',-w-1,-36+i,2*w+3,2)
    rect(g,'#0faba1',-w,-36+i,2*w+1,1)
    rect(g,'#7ffff0',0,-36+i,w+1,1)
    if(i>1&&i<13)rect(g,'#f3ffef',w-2,-36+i,2,1)
  }
  for(const x of [-22,16,10,-15])rect(g,'#fffdd6',x,4-Math.abs(x%3),4,2)
}

function den(g:Brush){
  for(const [x,y,d] of [[-18,-7,11],[18,-9,12],[-7,-16,13],[6,-20,12],[0,-9,15]]){
    oval(g,ink,x,y,d,d-1)
    oval(g,'#494457',x,y-1,d-1,d-3)
    oval(g,'#777588',x+1,y-5,d-4,d-6)
    rect(g,'#a5a2a5',x-1,y-d+1,d-6,2)
  }
  oval(g,'#1f1726',0,-7,14,11)
  for(const x of [-6,3]){
    rect(g,'#ec3836',x,-10,4,3)
    rect(g,'#ffdd61',x+1,-10,3,1)
  }
  for(const s of [-1,1]){
    for(let i=0;i<15;i++){
      const x=s*(15+Math.floor(i*i*.035))
      rect(g,umber,x-3,i-11,7,2)
      rect(g,'#ffc375',x-2,i-11,5,1)
      rect(g,'#fff9cf',x-1,i-11,3,1)
    }
    for(let j=0;j<3;j++)rect(g,'#ffc674',s*(18+j*3),-19+j,2,5)
  }
  rect(g,'#e5cea2',-6,4,13,2)
  for(const x of [-7,5])rect(g,'#fff4cf',x,3,3,4)
}

function nest(g:Brush,spent:boolean){
  for(let j=0;j<16;j++){
    const x=Math.cos(j*2.6)*21, y=Math.sin(j*2.6)*6, h=12+Math.floor(Math.abs(x)*.63)
    for(let i=0;i<h;i++){
      const w=Math.floor(7*(1-i/h))
      rect(g,ink,x-w-1,y-i,2*w+3,1)
      rect(g,'#733747',x-w,y-i,2*w+1,1)
      rect(g,'#d4482d',x,y-i,w,1)
      if(i%6===0)rect(g,'#ff9642',x,y-i,w,1)
    }
  }
  oval(g,ink,0,-4,24,10)
  oval(g,'#ee5830',0,-5,22,8)
  oval(g,'#ffcc48',0,-5,19,6)
  for(const s of [-1,1])for(let i=0;i<24;i++){
    const w=4-Math.floor(i/6)
    const x=s*(17+Math.sin(i*.09)*7)
    rect(g,ink,x-w-1,-4-i,w*2+2,2)
    rect(g,'#f69a49',x-w,-4-i,w*2,1)
    rect(g,'#ffdc82',x,-4-i,w,1)
  }
  if(spent)return
  for(let i=0;i<29;i++){
    const w=Math.floor(Math.sin(i/29*Math.PI)**.64*(7+i*.24))
    rect(g,ink,-w-1,-32+i,w*2+2,3)
    rect(g,'#843153',-w,-32+i,w*2,1)
    rect(g,'#d94548',-w*.52,-32+i,w*1.52,1)
    if(i<23)rect(g,'#ff8252',0,-32+i,w*.88,1)
    if(i%7===0)rect(g,'#ffc955',-w*.33,-32+i,w*.74,2)
  }
  rect(g,'#ffe699',2,-26,3,6)
}
