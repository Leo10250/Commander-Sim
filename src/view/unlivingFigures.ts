import { carry, type Loan } from './treasureArt'
import type { DeadMark, DeadRole, Memory } from '../game/afterlife'
import { ranged, TYPES, type Mob } from '../game/content'
import { canvas, oval, rect, stamp, type Brush } from './art'
import { gait } from './fieldPose'
import { npcFrame } from './npcArt'
import { companyCloth, companyMark, companyPaint, type CompanyDye } from './companyArt'

// Old ivory, verdigris and tarnished gold for the rites and their emblems.
const ink='#15132d', bone='#fff2cc', shade='#af8f89', gold='#ffbd48', white='#ffffed'
export function funeralColors(ally:boolean) {
  return {
    '#':ink, w:white, i:bone, s:shade, g:gold, o:'#b75c35', k:'#252044', l:'#52466b', m:'#847798',
    b:ally?'#3152c2':'#843872', v:ally?'#73c7ff':'#e977aa', d:ally?'#1258a7':'#116260',
    t:ally?'#36cfff':'#24d897', e:ally?'#affaff':'#b8ff85',
  }
}
type Paint=ReturnType<typeof funeralColors>
// A grave remembers its old captain. A raised soldier, including the
// ribbon on a named knight, wears the colours of whoever commands it now.
export function deadLivery(dye:CompanyDye):Paint {
  const p=companyPaint(dye)
  return {...funeralColors(false),b:p.base,v:p.light,d:p.dark,t:p.base,e:p.light}
}
const sin=Math.sin, cos=Math.cos
const frames=new Map<string,HTMLCanvasElement>()

// Deliberately rasterize each limb. Thin diagonal lines stay crisp in the
// same low resolution as the hand-drawn skulls.
export function stroke(g:Brush,color:string,width:number,...path:number[]){
  for(let i=2;i<path.length;i+=2){
    const x=path[i-2],y=path[i-1],dx=path[i]-x,dy=path[i+1]-y
    const n=Math.max(1,Math.ceil(Math.max(Math.abs(dx),Math.abs(dy))))
    for(let j=0;j<=n;j++)rect(g,color,x+dx*j/n-(width>>1),y+dy*j/n-(width>>1),width,width)
  }
}
function ivory(g:Brush,width:number,...path:number[]){
  stroke(g,ink,width+2,...path)
  stroke(g,shade,width,...path)
  g.translate(0,-Math.floor(width/3))
  stroke(g,bone,Math.max(1,Math.ceil(width/2)),...path)
  g.translate(0,Math.floor(width/3))
}
function spark(g:Brush,c:Paint,x:number,y:number,n:number){
  oval(g,c.d,x,y,3,3)
  stroke(g,c.t,2,x-1,y,x+sin(n)*2,y-4,x+1,y-6-cos(n))
  oval(g,c.e,x,y,2,2)
  rect(g,white,x-1,y-2,2,3)
  rect(g,c.e,x+cos(n)*4,y-7+sin(n)*2,1,2)
}
function skull(g:Brush,c:Paint,x:number,y:number){
  stamp(g,[
    '..######..','.#wwiiii#.','.#wisiiii#','#siitsitt#','#s#kkkk#k#',
    '#s#ee##ee#','.#iik#iis#','..#siisi#.','...#i#i##.',
  ],x-5,y-5,c)
}
export function diadem(g:Brush,c:Paint,x:number,y:number){
  stamp(g,[
    '.......w.......','......gego.....','..g...owo...g..','..wg..ogo..gw..',
    'g.og.ggwgg.go.g','wgogggtetgggogw','.ggwggeweggwgg.','.oggggtetggggo.',
    '..#oggggggggo#.','...#########...',
  ],x-7,y-8,c)
}
// Foot soldiers keep their actual weapons. Mounted troops and machines
// leave a dismounted skeleton with the corresponding battlefield role.
const infantry=new Set<Memory['kind']>([
  'warrior','axe','hunter','archer','shield','pike','builder','knight','rifle','healer','mage',
  'armored','gunner','medic','alienGuard','laser','spellblade','warder','veilKnife','siegeMage',
  'drakeGuard','fireBow','priest',
])
function equipment(m?:Memory){
  if(!m)return 'warrior'
  if(m.drill==='iron')return 'pike'
  if(infantry.has(m.kind))return m.kind
  if(TYPES[m.kind].attack==='heal')return 'healer'
  if(m.kind==='wolfRider')return 'fang'
  if(ranged(m.kind))return 'archer'
  return m.kind==='orc'||m.kind==='furyAxe'?'axe':'warrior'
}
// Keep the fallen soldier's weapon, insignia and gait. The skull and cold
// light sit on the same moving head pivot as the living infantry's visor.
function revenant(g:Brush,c:Paint,frame:number,ally:boolean,moving:boolean,strike:boolean,wind:boolean,m?:Memory){
  const gear=equipment(m)
  const pose=wind?'lift':strike?'cut':moving?(frame<4?'walk':'stride'):'idle'
  npcFrame(g,gear==='fang'?'axe':gear,ally?'blue':'red',pose,frame)
  const lean=gear==='hunter'||gear==='veilKnife'
  const x=pose==='cut'?3:lean?2:1
  const y=-14+(wind?-1:moving&&!strike?(frame%4===2?-1:0):frame===6||strike&&lean?1:0)
  skull(g,c,x,y)
  if(gear==='fang')stamp(g,['#wwsii##.', '#isiiisi#', '.##i##i##'],x-4,y,c)
  if(m?.gear)stamp(g,['.#g#.','ggwgg'],x-3,y-6,c)
  if(m?.color!==undefined)rect(g,c.v,x-9,y+4,3,2)
}

function ribs(g:Brush,c:Paint){
  stamp(g,[
    '..######..','.#lmmllk#','.#kikiki#.', '#sisiiis#.', '.#kitetk#.', '.#siisi#..',
    '.#kkgkk#..','..#bbb#...','..#b#b#...'
  ],-5,-13,c)
}
function ghoul(g:Brush,c:Paint,n:number,moving:boolean,strike:boolean){
  const step=moving?sin(n):0
  const dx=strike?3:0,dy=1-Math.round(Math.abs(step))+(strike?1:0)
  for(const s of [-1,1]){
    const fx=s*(3+Math.round(step*2))
    const fy=moving?Math.min(0,Math.round(cos(n)*2*s)):0
    ivory(g,2,dx+s*2,-7+dy,fx+1,fy-4,fx,fy-1)
    rect(g,ink,fx-1,fy-2,5,3)
    rect(g,shade,fx,fy-1,3,1)
  }
  g.translate(dx,dy)
  ribs(g,c)
  const reach=strike?8:sin(n)*2
  ivory(g,1,2,-10,6,-7,8+reach,-9)
  ivory(g,2,-3,-10,-5,-6,2+reach,-5)
  for(let i=0;i<3;i++)rect(g,c.e,2+reach+i*2,-6,1,2+i%2)
  stroke(g,c.d,3,-2,-14,-5,-12,-6,-9)
  rect(g,c.t,-6,-13+sin(n),2,3)
  skull(g,c,3,-14)
}
function rider(g:Brush,c:Paint,n:number,strike:boolean,m?:Memory,loan?:Loan){
  const gear=equipment(m)
  g.save()
  if(strike)g.translate(3,1)
  for(let i=0;i<16;i++){
    const h=3+Math.round(sin(n+i*.6)*1.5)
    rect(g,ink,-3-i,-13+h,2,6-i%3)
    rect(g,c.b,-3-i,-12+h,2,4-i%3)
  }
  if(m?.color!==undefined||m?.name){
    stroke(g,c.v,2,-2,-11,-7,-13,-11,-12+sin(n))
  }
  ribs(g,c)
  skull(g,c,0,-15)
  stamp(g,['..######..','.#mmlllk#.','#lwsllklk#','#msgggggg#','#klkkkkkk#','#kl#......'], -6,-21,c)
  if(m?.gear)stamp(g,['..#g#..','.#gtg#.','gggwggg'], -4,-21,c)
  if(gear==='axe'||gear==='fang'){
    for(const s of [-1,1])ivory(g,1,4*s,-17,7*s,-19,8*s,-23)
    if(gear==='fang')stamp(g,['#wwsii##.', '#isiiisi#', '.##i##i##'], -3,-15,c)
  }
  stamp(g,['.......ww.','....wwis#.','..wwis##..','.#wiis#...','.#ggg#....','.#ooo#....'], -6,-27,c)
  stamp(g,['#........#','#ii....ii#','.#ssggss#.','..#lttlk#.','...#gg#...'],-5,-20,c)
  stamp(g,[
    '..#######.', '.#wgggggg#','#gmbbbbbg#','#gbbkwbbg#','#gbwiiwbg#','#gbbkwbbg#',
    '.#gbbibg#.','..#gbbg#..','...#gg#...','....##....',
  ],-9,-11,c)
  const x=6+(strike?3:0),dy=strike?0:-10
  if(loan){
    ivory(g,2,2,-8,x+3,-10)
    carry(g,loan.id,loan.pose,loan.pitch,x+3,-10)
    g.restore()
    return
  }
  stroke(g,ink,3,x-7,-8-dy/3,x+17,-8+dy)
  stroke(g,gold,1,x-7,-8-dy/3,x+17,-8+dy)
  ivory(g,2,x+14,-8+dy*.9,x+20,-8+dy*1.16)
  rect(g,c.e,x+20,-9+dy*1.16,2,2)
  rect(g,ink,x-2,-10,4,4)
  rect(g,bone,x-1,-9,3,2)
  g.restore()
}
function horse(g:Brush,c:Paint,n:number,moving:boolean,strike:boolean){
  const step=moving?sin(n):0
  const lift=Math.round(Math.abs(step)*2)+(strike?2:0)
  for(const s of [-1,1])for(const q of [-1,1]){
    const x=s*7+q*2
    const fx=x+4*step*q*s
    const fy=(moving?Math.min(0,cos(n)*q*s*4):0)-(strike&&s===1?5:0)
    ivory(g,2,x,-9-lift,fx+2,fy-6,fx,fy-1)
    rect(g,ink,fx-1,fy-2,4,3)
    rect(g,c.t,fx,fy,3,1)
  }
  g.save()
  g.translate(0,-lift)
  for(let i=0;i<3;i++)stroke(g,i?c.d:c.t,2,-8,-13,-14,-10+i,-18-i,-11+i*2+sin(n)*2)
  stamp(g,[
    '..##################..','.#gsgkkgkkskisgkkkig#.',
    '#kkk#ii#ii#ii#i#kkklk#','#lbbsksiksiksikskgblk#',
    '#lbvbsksiksiksiksgblk#','#gbbbg#siisiisiskgbbg#','.#gbg#..########.#gg#.',
    '..#g#.............##..',
  ],-11,-15,c)
  for(let i=0;i<4;i++)stroke(g,i%2?c.t:c.d,2,10,-21+i*2,3,-24+i*2+sin(n))
  stamp(g,[
    '.#i#..#i#......','.#si##ii#.....','..#lllggg##....','.#gsiiiiiis#...',
    '.#gsi##tiis##..','#glls#ee#iiiis#','#klglsiisigi#s#','#bbs#sso#ggsis#',
    '#gbb#l#i.#ggss#','#kbg#k#...####.','#sg#k#.........','####...........'
  ],6,-24,c)
  g.restore()
}

function herald(g:Brush,c:Paint,n:number,raise:boolean,king:boolean,rank:number){
  const y=-Math.round(2+sin(n)*2)-(raise?4:0)
  g.save()
  g.translate(0,y)
  if(king){
    for(let i=0;i<12;i++){
      const a=i*Math.PI/6+n/12
      const x=cos(a)*15,y=-21+sin(a)*15
      rect(g,c.d,x-1,y-1,3,3)
      rect(g,rank?gold:c.t,x,y,1,1)
    }
    for(const s of [-1,1]){
      if(rank){
        ivory(g,2,s*5,-20,s*11,-26,s*10,-34)
        ivory(g,1,s*11,-29,s*15,-32,s*16,-36)
        if(rank>1)ivory(g,2,s*9,-24,s*17,-25,s*21,-32)
      }
      if(rank>1)spark(g,c,s*16,-17+sin(n)*3,n)
      if(rank>2){
        for(let i=0;i<4;i++){
          const x=(15+i*4)*s,h=-22+cos(n+i)*2
          ivory(g,2,x,h,x+s*4,h-5+i)
          stroke(g,c.t,2,x,h+1,x+s*2,h+6+i*2)
        }
      }
    }
  }
  for(let i=-8;i<=8;i++){
    const x=i*1.2+sin(n+i*.35)*2,w=Math.abs(i),end=cos(n+i)*2-w%3
    stroke(g,ink,3,i,-16,x,end)
    stroke(g,w===6?c.b:w===7?c.l:c.k,1,i,-16,x,end)
    if(w%2===0)rect(g,w%4?c.t:c.d,x,end-1,1,3)
  }
  stamp(g,[
    '....#########....','..##ggkkkkkgg##..','.#iggggtttggggi#.',
    '#iisl#gteetg#lsi#','#isskgkggggklkss#','.##kkssikiiss###.','...#lkkiiksik#...',
    '...#lssikiiss#...','...#kgkkikkgk#...','...##ggggggg##...','...#b#igteg#b#...',
    '...#v#kgtgk#v#...','.....#kgkgk#.....','.....##ggg##.....','......##g##......',
  ],-8,-19,c)
  stamp(g,[
    '.....#######.....','....#mlbbbbk#....','...#mlbkbbbk#....','..#llbk#kkkbb#...',
    '.#lbk##....#kb#..','.#lb#.......#k#..','.#bk#........##..','.#bk#........##..',
    '..#ko#......#g#..','..#kgo#....#gg#..','...#bggo..ggb#...','....#bbggggb#....',
  ],-9,-28,c)
  skull(g,c,0,-21)
  if(king)diadem(g,c,0,-27+Math.round(cos(n)))
  else stamp(g,['.#ggboo#...','#goggtgog#.','....geg....'], -5,-27,c)
  const x=raise?13:10,h=raise?-24:-14
  for(const s of [-1,1])ivory(g,2,7*s,-15,x*s,h)
  spark(g,c,-x,h-2,n)
  const bottom=raise?-10:0,top=raise?-38:-30
  stroke(g,ink,3,x-2,bottom,x+1,top)
  stroke(g,gold,1,x-2,bottom,x+1,top)
  if(king){
    stamp(g,[
      '...##########........','..#gggsssssiw###.....','.#gegggttttiiiww##...',
      '..#gog####ttssiii##..','...##.....####ttii##.','..............##tti##',
      '................##ti#','..................#t#','...................##',
    ],x-3,top-1,c)
    spark(g,c,x+1,top-1,n)
  }else{
    ivory(g,1,x+1,top+3,x-3,top,x-3,top-3)
    ivory(g,1,x+1,top+3,x+4,top,x+4,top-3)
    spark(g,c,x+1,top-1,n)
  }
  g.restore()
}
function hearse(g:Brush,c:Paint,n:number,moving:boolean,cargo:number){
  const step=moving?sin(n):0
  g.save()
  g.translate(14,0)
  horse(g,c,n,moving,false)
  g.restore()
  const bounce=Math.round(Math.abs(step))
  g.translate(-13,-bounce)
  stroke(g,ink,3,6,-8,23,-10)
  stroke(g,gold,1,6,-8,23,-10)
  rect(g,ink,-15,-20,32,15)
  rect(g,c.l,-13,-19,28,12)
  rect(g,c.k,-12,-17,26,9)
  for(let i=0;i<5;i++){
    if(i<cargo)skull(g,c,10-i*5,-14)
    rect(g,ink,-11+i*6,-18,2,11)
    rect(g,gold,-11+i*6,-18,1,11)
  }
  for(let i=0;i<6;i++){
    rect(g,ink,-17+i,-19-i,36-i*2,2)
    rect(g,i===1?gold:c.b,-16+i,-19-i,34-i*2,1)
  }
  skull(g,c,1,-24)
  for(const s of [-1,1]){
    const x=1+s*10
    oval(g,ink,x,-5,6,6)
    oval(g,shade,x,-5,5,5)
    oval(g,c.k,x,-5,4,4)
    for(let i=0;i<6;i++){
      const a=i*Math.PI/3+n
      stroke(g,c.m,1,x,-5,x+cos(a)*4,-5+sin(a)*4)
    }
    rect(g,gold,x-1,-6,3,3)
    spark(g,c,1+s*15,-21,n)
  }
}
function memorial(g:Brush,c:Paint,n:number,anchor:boolean,ally:boolean){
  if(anchor){
    for(let i=0;i<4;i++){
      rect(g,ink,-14+2*i,-3-i*3,29-4*i,4)
      rect(g,i%2?c.l:c.m,-13+2*i,-3-i*3,27-4*i,2)
      rect(g,i===2?gold:c.k,-13+2*i,-2-i*3,27-4*i,1)
    }
    for(const s of [-1,1]){
      ivory(g,2,s*5,-10,s*10,-16,s*12,-25)
      spark(g,c,s*12,-25,n)
    }
    g.translate(0,-21+Math.round(2*sin(n)))
    for(let i=-11;i<=11;i++){
      const w=Math.round(Math.min(7,(12-Math.abs(i))*.75))
      rect(g,ink,-w-1,i,w*2+3,1)
      rect(g,c.d,-w,i,w*2+1,1)
      rect(g,c.t,-w,i,w,1)
      rect(g,c.e,-w,i,1,1)
    }
    skull(g,c,0,0)
    diadem(g,c,0,-9)
    for(let i=0;i<12;i++){
      const a=i*Math.PI/6+n/8
      rect(g,gold,cos(a)*15,sin(a)*13,2,2)
    }
  }else{
    for(let i=0;i<16;i++){
      const y=-30+Math.round(sin(n+i*.45)*1.6)
      rect(g,ink,-i,y,2,18-i%4)
      rect(g,i===14||i===1?gold:ally?c.b:c.l,-i,y+1,1,16-i%4)
      rect(g,c.b,-i,y+1,1,2)
    }
    skull(g,c,-7,-22)
    stroke(g,ink,3,1,-33,1,0)
    stroke(g,gold,1,1,-33,1,0)
    spark(g,c,1,-34,n)
  }
}

function ossuary(g:Brush,c:Paint,n:number,step:number,cast:boolean,lost:number){
  const bob=Math.round(sin(n)*2)
  for(const s of [-1,1]){
    const x=s*9+step*4*s,y=Math.min(0,s*step*6)
    ivory(g,6,s*5,-25+bob,x+1,-15+y,x,-5+y)
    oval(g,ink,x,-14+y,5,5)
    oval(g,c.l,x,-15+y,4,3)
    rect(g,gold,x-2,-15+y,5,1)
    rect(g,ink,x-4,-6+y,12,7)
    for(let i=0;i<3;i++)rect(g,i===2?shade:bone,x-3+i*4,-5+y,3,5)
  }
  g.translate(0,bob)
  oval(g,ink,0,-38,17,16)
  oval(g,c.d,0,-38,13,13)
  for(let i=0;i<6;i++)spark(g,c,sin(n+i)*7,-38+cos(n+i)*7,n+i)
  for(const s of [-1,1]){
    for(let i=0;i<4;i++){
      ivory(g,3,0,-44+i*5,s*(16-i),-44+i*5,s*(11-i),-39+i*5,s*(5-i),-38+i*5)
    }
    for(let i=0;i<3;i++)ivory(g,3,s*(13+i*3),-45,s*(17+i*5),-60+i*4)
    oval(g,ink,19*s,-45,8,7)
    oval(g,c.l,19*s,-46,7,5)
    skull(g,c,s*19,-45)
    if(lost>0 && (s===-1 || lost>1)){
      spark(g,c,s*20,-38,n)
      continue
    }
    const x=(cast?30:26+sin(n)*3)*s,y=cast?-63:-18+3*cos(n+s)
    ivory(g,5,s*19,-42,s*29,cast?-47:-32,x,y)
    ivory(g,2,s*31,cast?-47:-32,x+3*s,y)
    oval(g,ink,x,y,9,8)
    oval(g,c.l,x,y-1,8,6)
    stroke(g,gold,2,x-6,y-3,x+6,y-3)
    for(let i=0;i<4;i++){
      const t=x-6+i*4
      ivory(g,2,t,y,t,y+5,t+2,y+7)
    }
    if(cast)spark(g,c,x,y-9,n)
  }
  for(let i=0;i<4;i++)rect(g,c.e,-1,-43+i*5,3,3)
  for(const s of [-1,1]){
    ivory(g,3,s*7,-56,s*11,-62,s*9,-69)
    stroke(g,gold,2,s*9,-60,s*13,-61)
  }
  stamp(g,[
    '.....###########.....','...##wwiiiiisiii##...','..#wwiiiiiisiiiiii#..',
    '.#wwiiiiiiissiiiiis#.','#siiiiiiiisiiiiiiisi#','#si##iiiiiisiiii##is#',
    '#si#####iiiiii####is#','#si#ttkk#####kktt#is#','#si#teetk###kteet#is#',
    '#si##ee#iiiii#ee##is#','.#siiiiii###iiiiisi#.','..#ssiis#####isiis#..',
    '...#siisii#iisisi#...','...#si#i#i#i#i#is#...','....#i#i#i#i#i#i#....',
  ],-10,-61,c)
}
// Five knuckles define four bays of torn sail. Draw the shorter, shaded
// far wing with the same fold so the tips follow the wrist on each beat.
function wing(g:Brush,c:Paint,n:number,far:boolean){
  const lift=cos(n),sweep=sin(n),wrist=far?-4:-23
  const high=(far?-71:-64)+Math.round((far?12:15)*lift)
  const x=(u:number)=>wrist-Math.round(u*(far ? .8 : 1))
  const tip=[46,34,20,5,-18],torn=[0,9,5,8]
  const low=[
    high+(far?5:14)+Math.round(sweep*5-lift*4),
    -42+Math.round(sweep*6+lift*7),
    -37+Math.round(sweep*5+lift*3),
    -33+Math.round(sweep*3+lift*2),
    -31,
  ]
  const rim=far?c.d:c.t,dark=far?'#262141':'#263053',light=far?c.l:c.i
  const arch=(a:number,b:number,t:number,bend:number)=>Math.round(a+(b-a)*t-bend*4*t*(1-t))
  for(let i=0;i<4;i++){
    const len=tip[i]-tip[i+1]
    for(let j=0;j<len;j++){
      const u=tip[i]-j,column=x(u),t=j/len
      if(far&&column===x(u-1))continue
      const top=arch(high,u>0?low[0]:low[4],u>0?u/tip[0]:u/tip[4],u>0?5:6)
      const edge=arch(low[i],low[i+1],t,i===3?6:8)
      const tear=far||i===0?0:Math.max(0,7-Math.abs(j-torn[i])*3)
      const end=edge-tear,h=end-top
      if(h<1)continue
      rect(g,ink,column,top,1,h+1)
      if(h>2)rect(g,dark,column,top+1,1,h-2)
      if(!far&&h>5)rect(g,c.d,column,top+1,1,Math.floor(h*.61))
      if(h>7)rect(g,rim,column,top+1,1,Math.floor(h*(far ? .29 : .23)))
      if(h>5&&t>.36)rect(g,rim,column,end-2,1,2)
    }
  }
  for(let i=1;i<4;i++){
    const m=x(tip[i]*.6),y=arch(high,low[i],.6,2)
    stroke(g,ink,3,wrist,high,m,y,x(tip[i]),low[i])
    stroke(g,light,1,wrist,high,m,y,x(tip[i]),low[i])
  }
  const outer=[x(46),low[0],x(34),arch(high,low[0],34/46,5),x(20),arch(high,low[0],20/46,5),
    wrist,high,x(-12),arch(high,low[4],12/18,6),x(-18),low[4]]
  stroke(g,ink,5,...outer)
  stroke(g,far?c.l:shade,3,...outer)
  stroke(g,far?c.m:bone,1,...outer)
  if(!far)stamp(g,['...####','..#iiis#','.#wiiss#','#wi####','#i#','##'],x(46)-3,low[0]-2,c)
  stamp(g,[
    '.........##','.......##i#','......#wi#','.....#wi#','...##ii#','..#siis#','.#is##si#',
    '#is#tt#i#','#is#ee#s#','.#ss##s#','..#####',
  ],wrist-4,high-8,far?{...c,w:c.m,i:c.m,s:c.l,t:c.d,e:c.t}:c)
}
function wyrmTail(g:Brush,c:Paint,n:number){
  // Fix the tail root at the pelvis throughout the wave.
  const wave=(i:number)=>-27+Math.round((1+sin(n-i*.34))*7*Math.min(1,(13-i)/5))
  for(let i=0;i<13;i++){
    const x=-64+i*4,y=wave(i),next=wave(i+1),w=i<4?2:i<9?3:5
    stroke(g,ink,w+2,x,y,x+4,next)
    if(i%2===0)stamp(g,['##','#i#','#si#','.#ii#','.#ss#'],x-3,y-6,c)
    stroke(g,shade,w,x,y,x+3,next)
    stroke(g,bone,i<9?1:2,x,y-1,x+2,next-1)
    rect(g,i%2?c.d:c.t,x+1,y+(w>>1),2,1)
  }
  stamp(g,[
    '##','#w##','#iwi##','.#iwi###','.#siiett##','..#siiss##','...#iss#','...#s##',
    '...##',
  ],-73,wave(0)-5,c)
}
function wyrmClaws(g:Brush,c:Paint,n:number){
  for(const s of [-1,1]){
    const x=s*12,y=-8+Math.round(cos(n+s)*3)
    const k=x-(s>0?5:8)
    ivory(g,3,x,-24,k,y-6,x+1,y)
    stamp(g,['..###','.#wii#','#wiis#','#isl#','.###'],k-2,y-8,c)
    stamp(g,[
      '..######','.#iwwiii####','#iiisiiisiii#','#si##sii##si#','.#i#.#i#..#i#','.#si#.#i#..##',
      '..##...##',
    ],x-3,y-1,c)
  }
}
function wyrm(g:Brush,c:Paint,n:number,cast:boolean,broken:boolean,vesper:boolean){
  const p={...c,a:'#dfbc92',r:vesper?'#9c2349':c.l,f:vesper?'#ee4852':shade}
  if(broken){
    // The wing spar and ribs fold flat while the summoner rebuilds her.
    ivory(g,3,-48,4,-32,-6,-23,-7,-11,1)
    ivory(g,2,-34,5,-15,-2,8,3,19,1)
    for(let i=0;i<5;i++){
      const x=-22+i*6,y=-10+Math.abs(i-2)
      ivory(g,2,x-3,-1,x,y,x+4,y+2,x+7,1)
    }
    ivory(g,2,-21,4,-7,0,2,2)
    ivory(g,2,10,6,19,2,34,5)
    for(let i=0;i<4;i++)spark(g,c,-32+i*15,1+Math.round(sin(n+i)*2),n+i)
    g.translate(27,-7)
  }else{
    g.translate(0,Math.round(sin(n)*4))
    wing(g,c,n,true)
    wyrmTail(g,c,n)
    wyrmClaws(g,c,n)
    const nx=cast?36:30,ny=cast?-27:-41+Math.round(cos(n)*3)
    stroke(g,ink,12,8,-29,16,-34,nx,ny)
    stroke(g,c.d,9,8,-29,16,-34,nx,ny)
    // Fit the neck vertebrae between the shoulder and the jaw pivot.
    for(let i=0;i<4;i++){
      const x=14+i*5,y=-33+Math.round((ny+33)*i*5/(nx-14))
      stamp(g,[
        '##','#i#','.#i##','.#swi#','..#sii#','..#awii#','...#wii#','...#iia#','...#saad',
        '...#sisd','...#sitt','....#ait','....#ais#','.....#ia#','......#ii#','.......#as#',
        '........##',
      ],x-5,y-10,p)
    }
    stamp(g,[
      '.........................########',
      '...............##########wwiiiiii###',
      '..........#####wwiiiiiiaaaaiiaaaaiiw##',
      '.......###iiiiiiaaaaisiikk##isssaaaiii#',
      '....###wiiiaasssii#k#iikk##ia#dd##iiaii#',
      '...#iiaaa##ii#k#ia##iikd##ia#tttd##iaii#',
      '..#ais##si#ia#k#ia##ia#d#ii#tttttd#iiaa#',
      '.#siatk#ik#ia#d#ii#ditd#ii#tteeett#iias#',
      '#sia#kk#ik#ia#d#iit#itd#ia#teweetd#iiis#',
      '#ias#kk#ik#ia#dd#ia#itd#ia#teweetd#ais#',
      '#ais#kk#ak#ia#dd#ia#itd#ia#tteett#iiis#',
      '#sis#kk#sk#ia#dd#ia#itd#ia#dtttd#iiis#',
      '.#as#kk#sik#ia#dd#ia#tt#ia#dddd#iias#',
      '..#ss###siak#ia#d#ii#tt#ia#ddd#iias#',
      '...#ss###sia##ia#d#ia#td#ia##iaaas#',
      '....##ss###sa##ia#d#ia#d#ia#iaas##',
      '......###k##ia##ia###ia##iaaas##',
      '.........###ssii#ii###iaaiiss#',
      '............##ssaaiiiiiiaass#','..............####ssaaass##','..................#######',
    ],-20,-36,p)
    wing(g,c,n,false)
    if(vesper){
      // Fragments of Vesper's red and gold mantle still trail from her shoulder.
      stamp(g,[
        '...............##gg##','............###ogwwgo#','..........##orrgowwgo#',
        '........##orfffrgggo#','......##ogffrrroo##','.....#gorfrhhffrr#','...##gffrhhrfrrh#',
        '..#rffrhrrfrhh#','.#rrrhhrffhh##','#rhh##rfrh##','##..#rrhh#','...#rfh#',
        '..#rh##','.#rh#','#h##','##',
      ],-23,-31+Math.round(sin(n)),{...c,h:'#691c41',r:'#b1214b',f:'#f64656'})
    }
    g.translate(nx,ny)
  }
  wyrmSkull(g,p,n,cast&&!broken)
}

function wyrmSkull(g:Brush,p:Paint & {a:string,r:string,f:string},n:number,cast:boolean){
  // The paired horns and the cheek spurs are the last traces of the living profile.
  stamp(g,[
    '.............##','.............#i#','.............#ia#','##...........#sia#',
    '#wi##.........#sia#','.#wii##.......#ssia#','..#wiaa###.....#ssia##',
    '...#wiiaaa###..#ssiiia##','....#wwiiiaaa####saiiiia#','.....#iwwiiiffggo#oagggaas#',
    '......#aiiiffggro#ogggossl#','.......#saffgrrg#goossll#','........#srrrggossll####',
    '.........#llgosll###','..........######',
  ],-15,-21,p)
  if(cast){
    stamp(g,[
      '##kk##','#sikdd##','#iiakddd##','.#wiakddtd##','.#siaakdtttd##','..#siiakdttttd##',
      '...#siaakdteettddd#','....#siiakdteeeeetd#','.....#siiakdteeeeeed#','......#siiakddddttdd#',
      '.......#siiak#i#kk#i##','........#siiaki#i#ii#','.........#siaaiiiii#','..........#ssaaaaa#',
      '...........#######',
    ],3,2,p)
    // Keep the flame at hollowJaw's projected origin.
    spark(g,p,22,8,n)
  }else{
    stamp(g,[
      '..####################','.#llskkkkkkkkkkkkkks#','#siiaaakkkikkkik#ki#',
      '.#siiiiaaaiiaaiiaii#','..#ssaiiiiiiiiiiaa#','...##lssaaaaaaaaa#','.....############',
    ],4,3,p)
  }
  stamp(g,[
    '................#######','.............###wwiiiii##','............#wwwiiiiiaiii##',
    '......######iiwiiiiiiiiaiwi#',
    '...###wwiiiiias##siiiiiiiaii#..........##',
    '....#siiaaassl#####saiiiiaii#.........#i#',
    '.....##asssl##ddttd###siisaii###....##wi#',
    '.......####l#ktteweetd##iiiiiiww####iwia#',
    '....###iiail##ddteeeee##aiiiiiiiaiwiiaaa#',
    '..##iiiaaaiiis###ddttt##saiia##aiiiiiaaii#',
    '...#aaasssaaiiiis#####saiiis###iiiia##iai#',
    '....###llslssaiiiiiissaiiiia##saiiia##aas#',
    '.......##llssaaiiiaaaaiiiiiiaaaaaaiiiiiis#',
    '.........###sssaaiiaas####siiiiiaaaaaiis#',
    '............###saaaa##iia#i####is#ia#ii#',
    '...............#####..#i#.i#..#a#..#.#i#',
    '......................#i#.....##.....#i#',
    '.......................#..............#',
  ],-15,-10,p)
  rect(g,white,3,-3,cos(n)>0?2:1,1)
}

function deadFrame(tick:number,phase:number,moving:boolean,still:boolean){
  return still?0:Math.floor((tick+phase)/(moving?4:7))%8
}
export function hollowJaw(m:Mob,tick:number,still:boolean){
  const n=deadFrame(tick,m.id*7,!!m.undead?.moving,still)*Math.PI/4
  return {x:(cos(m.dir)<0?-58:58)*1.5,y:(-19+Math.round(sin(n)*4))*1.5}
}

export function deadScale(k:DeadRole){
  return k==='king'?1.82:k==='giant'||k==='dragon'?1.5:k==='anchor'||k==='standard'||k==='wagon'?1.36:1
}

// Fixed, finite pose keys keep Pixi textures reusable across the whole army.
// Every frame shares the same foot anchor as the ordinary battlefield atlas.
export function deadFigure(role:DeadRole,tick=0,d:Partial<DeadMark>={},phase=0,still=false,loan?:Loan,duo=false){
  const {ally=false,memory,rank=0,cargo=0}=d
  const seat=ally?d.captain??0:undefined
  const moving=!!d.moving&&!still
  const cast=role==='dragon'?d.cast!==undefined:(d.cast??0)>tick,broken=!!d.broken||(d.shattered??0)>tick
  const actor=role==='knight'||role==='wagon'?'graveKnight':role==='ghoul'?'zombie':role==='revenant'?'warrior':role==='caller'?'caller':undefined
  const frame=actor?gait(actor,phase,tick*1000/60,moving,still):deadFrame(tick,phase,moving,still)
  const wind=role==='revenant'&&(d.cast??0)>tick+9
  const kit=role==='knight'||role==='revenant'
  const key=[role,ally,duo,seat,frame,moving,cast,wind,broken,loan?.id,loan?.pose,loan?.pitch,Math.min(3,rank),Math.min(5,cargo),
    kit&&equipment(memory),kit&&memory?.color!==undefined,kit&&!!memory?.name,kit&&!!memory?.gear,!!memory?.vesper].join('/')
  const old=frames.get(key)
  if(old)return old
  const g=role==='dragon'?canvas(152,132):role==='giant'?canvas(88,108)
    :role==='wagon'||role==='knight'?canvas(84,68):role==='revenant'?canvas(72,72)
    :role==='king'||role==='caller'||role==='anchor'||role==='standard'?canvas(68,72):canvas(60,44)
  const c=deadLivery(seat??'enemy')
  if(seat!==undefined)g.palette=companyCloth[seat]
  const n=frame*Math.PI/4,step=moving?sin(n):0
  g.translate(g.canvas.width/2,g.canvas.height*.75)
  const w=role==='giant'||role==='dragon'?28:role==='wagon'?26:role==='knight'?15:role==='king'||role==='anchor'?12:8
  if(role!=='revenant')oval(g,'#14153555',0,1,w,Math.round(w*.32))
  g.save()
  switch(role){
    case 'ghoul':ghoul(g,c,n,moving,cast);break
    case 'revenant':revenant(g,c,frame,ally,moving,cast,wind,memory);break
    case 'knight':
      horse(g,c,n,moving,cast)
      g.translate(-2,-10-Math.round(Math.abs(step)*2)-(cast?2:0))
      rider(g,c,n,cast,memory,loan)
      if(!broken)spark(g,c,-6,-23,n)
      break
    case 'king':case 'caller':herald(g,c,n,cast,role==='king',rank);break
    case 'wagon':hearse(g,c,n,moving,cargo);break
    case 'anchor':case 'standard':memorial(g,c,n,role==='anchor',ally);break
    case 'giant':ossuary(g,c,n,step,cast,rank);break
    case 'dragon':wyrm(g,c,n,cast,broken,!!memory?.vesper);break
  }
  g.restore()
  if(duo)companyMark(g,seat??'enemy')
  frames.set(key,g.canvas)
  return g.canvas
}
