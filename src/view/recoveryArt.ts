import type { Loot, Site } from '../game/content'
import { TILT, clamp } from '../game/model'
import { oval, rect, stamp, type Brush } from './art'
import { brokenShell, egg, warming } from './wildheartArt'

const dark='#221930', steel='#516083', silver='#bcd4df', brass='#e38835', hot='#ffed98'
const step=(n:number)=>clamp(n,0,1)
const fire=['#fc511d','#ffa123',hot,'#fffad4']

function sparks(g:Brush,x:number,y:number,time:number,n:number) {
  for (let i=0;i<n;i++) {
    const t=(time/23+i*.37)%1, d=5+i*13%23
    rect(g,fire[i%4],x+(i%2?1:-1)*t*d,y-4*t*(1-t)*d+6*t,3,2+3*t)
  }
}

function pinions(g: Brush, size: number, time: number, tamed: boolean) {
  if(!size)return
  const palette={k:dark,h:hot,b:tamed?'#1a7da4':'#a43636',c:tamed?'#65fffe':'#ff9d33'}
  for (const d of [-1,1]) {
    g.save()
    g.scale(d,1)
    g.translate(8,-21)
    g.rotate(.32*Math.cos(time*.24)-.42*size)
    g.scale(2.3*size,2.3*size)
    stamp(g,[
      '.........h....kkkkkk','.........hhkkkcccck.','........khhccbbcck..',
      '.......kcckccbbck...','......kcccbkcbcck...','.....kcckcbkcbcck...',
      '....kccbkcbkcbcck...','...kccbbkccbkcckk...','..kccbbbkccbkck.....',
      '.kccbbbkccbbkk......','kccbbbkccbbbk.......','kbbkkkcckkbk........',
      '.kk..kkk..kk........',
    ],0,-12,palette)
    g.restore()
  }
}

function shell(g:Brush,n:number,time:number,tamed:boolean) {
  // A ring of coals heats this egg while the worker is tending it.
  oval(g,dark,0,0,23,6)
  for (let i=0;i<13;i++) {
    const x=Math.cos(i*2.4)*21, y=Math.sin(i*2.4)*5
    const flame=tamed ? i%2?'#8efdff':'#357aea' : fire[i%3]
    rect(g,i/13<=n ? flame : '#77515a',x-3,y-3,6,4)
    if(n && time) {
      const t=(time/27+i*.14)%1
      rect(g,flame,x-2,y-21*t*n,3,4)
    }
  }
  pinions(g,step((n-.44)*2),time,tamed)
  g.translate(0,-22-11*n)
  if(n && time) g.rotate(.22*n*n*Math.sin(time*.58)*Math.cos(time*.12))
  g.scale(1.45+n*.5,1.45+n*.5)
  g.translate(-12,-15)
  g.drawImage(egg(),0,0)
  if(n) warming(g,n,time)
}

function salvage(g:Brush,n:number,time:number) {
  // Wheels, armour, then the turret. Weld each joint in turn.
  const plate=step((n-.27)*3.4), turret=step((n-.6)*3.5)
  for (const side of [-1,1]) {
    if(n>.07){
      const x=side*(42-10*plate),y=-21-14*plate
      rect(g,dark,x-3,y,7,24)
      rect(g,brass,x-1,y,3,20)
      for(let i=0;i<4;i++)rect(g,dark,x-2,y+i*5,5,2)
      if(time) {
        const t=(time/31+.4*side+1)%1
        oval(g,'#3941639c',x+side*t*9,y-15*t,2+t*6,3+t*5)
      }
    }
    const x=side*(16+12*(1-step(n*4)))
    rect(g,dark,x-13,-11,27,14)
    for(let i=-1;i<=1;i++) {
      oval(g,steel,x+i*8,-5,3,4)
      rect(g,silver,x+i*8-1,-7,3,3)
    }
    const drop=10*(1-plate)
    rect(g,dark,x-14,-22+drop,29,13)
    rect(g,plate ? '#258ca7' : '#b75a3a',x-12,-20+drop,25,9)
    rect(g,plate ? '#9ae7e3' : brass,x-12,-20+drop,25,3)
  }
  g.translate(0,-18-6*plate)
  if(n<.6) g.rotate(-.3*(1-plate))
  rect(g,dark,9,-6,9+23*turret,8)
  rect(g,silver,12,-4,5+22*turret,3)
  rect(g,dark,-16,-12,33,17)
  rect(g,turret ? '#3574b0':steel,-13,-10,27,12)
  rect(g,silver,-12,-10,21,3)
  rect(g,n>.85?'#adfff9':brass,-7,-5,10,4)
  if(n && time) {
    const x=(n-.5)*51,y=8-15*turret
    rect(g,'#5edaff',x-1,y-13,3,16)
    rect(g,'#d8fffe',x-7,y-1,14,3)
    sparks(g,x,y,time,11)
  }
}

const prisoner=[
  '...#..###..#...', '..#g##lll##g#..','..#gglllllgg#..',
  '..##gddlddg##..','...#gyydyyg#...', '...#lgdgdgl#...',
  '..#wgddddgw#...', '..#gwwggwwg#...', '.##gggllggg##..',
  '#oo#######oo#..','#yoo#ooo#ooy#..','###g#yyy#g###..',
]
function axes(g:Brush,open:number) {
  for (const side of [-1,1]) {
    g.save()
    g.scale(side,1)
    g.rotate(.34+open*.72)
    rect(g,dark,-4,-34,8,49)
    rect(g,brass,-2,-32,4,46)
    g.translate(0,-32)
    g.scale(2,2)
    stamp(g,['..#....#..','.#r####r#.','#srrrrrrs#','#wssssssw#',
      '#ws####sw#','.#w#..#w#.','..#....#..'],-5,-4,{'#':dark,w:hot,r:'#e7312f',s:silver})
    g.restore()
  }
}
function rescue(g:Brush,n:number,time:number,warband:boolean) {
  const raised=step(n*2)
  if(warband) {
    g.save()
    g.translate(0,-19-13*n)
    axes(g,n)
    g.restore()
  }
  g.save()
  g.translate(-13,-24-10*raised)
  g.scale(2,2)
  stamp(g,prisoner,0,0,{'#':dark,g:'#5b9f43',l:'#b1e35d',y:hot,w:'#fff5dc',d:'#253239',o:'#af5836'})
  if(warband) {
    rect(g,'#ff4f2b',1,3,12,2)
    rect(g,hot,5,3,2,2)
  }
  g.restore()
  for (const side of [-1,1]) {
    g.save()
    g.scale(side,1)
    g.translate(21,2)
    g.rotate(1.21*step((n-.52)*2.45))
    for(let i=0;i<3;i++) {
      const x=-i*9
      rect(g,dark,x-3,-37,6,37)
      rect(g,silver,x-1,-35,2,33)
    }
    rect(g,dark,-21,-40,24,7)
    rect(g,steel,-20,-39,22,4)
    rect(g,dark,-21,-7,24,7)
    rect(g,brass,-20,-6,22,3)
    g.restore()
  }
  if(n<.56) {
    rect(g,dark,-7,-23,14,13)
    rect(g,hot,-5,-21,10,9)
    rect(g,dark,-1,-19,3,6)
    if(n && time) sparks(g,0,-21,time,6)
  }
}

export function recoveryCrewArt(g:Brush,l:Loot,tick:number,quiet:boolean) {
  const time=quiet?0:tick
  g.save()
  g.translate(l.x,l.y*TILT-5)
  g.imageSmoothingEnabled=false
  if (l.kind==='egg') shell(g,l.progress,time,!!l.offer?.studying)
  if (l.kind==='survivors') rescue(g,l.progress,time,!!l.offer?.studying)
  if (l.kind==='salvage') salvage(g,l.progress,time)
  g.restore()
}

// The original object breaks apart at its real position while the newly
// trained unit takes over. It may already be moving away from the debris.
export function debris(g:Brush,l:Loot,age:number) {
  const t=step(age/60)
  if (t>=1) return
  g.save()
  g.translate(l.x,l.y*TILT)
  g.globalAlpha*=step((1-t)*3)
  g.imageSmoothingEnabled=false
  if (l.kind==='egg') {
    const study = !!l.offer?.studying
    g.save()
    g.translate(0,-43*t)
    pinions(g,1+t,age,study)
    g.restore()
    for (const [i,piece] of brokenShell().entries()) {
      const dir=i%2?1:-1
      g.save()
      g.translate(dir*t*(33+11*i),-32-(i<2?195:74)*t*(1-t)+36*t*t)
      g.rotate(dir*t*(i+1))
      g.scale(1.95-t,1.95-t)
      g.drawImage(piece,-12,-15)
      g.restore()
    }
  } else if(l.kind==='survivors') {
    if(l.offer?.studying) {
      g.save();g.translate(0,-34-31*t);axes(g,1-t);g.restore()
    }
    for(const dir of [-1,1])for(let i=0;i<5;i++){
      const x=dir*(22+7*i+38*t),y=-17-(i+1)*28*t*(1-t)+19*t
      rect(g,dark,x-5,y-3,10,7)
      rect(g,silver,x-4,y-2,8,5)
      rect(g,dark,x-2,y,4,2)
    }
  } else {
    for(const dir of [-1,1]) {
      const x=dir*(26+t*53)
      for(let i=0;i<5;i++)oval(g,'#a89987ae',x+dir*i*5,-5-t*i*14,7+5*t,6+7*t)
      g.save()
      g.translate(x,-27-128*t*(1-t)+25*t)
      g.rotate(t*dir*8)
      for(let i=0;i<8;i++){g.rotate(Math.PI/4);rect(g,dark,-2,-12,5,6)}
      oval(g,steel,0,0,10,10)
      oval(g,silver,0,0,7,7)
      oval(g,dark,0,0,4,4)
      g.restore()
    }
  }
  const palette=l.kind==='egg'?(l.offer?.studying?['#66cfed','#bcfffe','#42a2ff']:fire):
    l.kind==='survivors'?[silver,steel,l.offer?.studying?'#f93336':dark]:[steel,hot,brass]
  for(let i=0;i<20;i++) {
    const a=i*2.4, d=t*(30+i*19%66), x=Math.sin(a)*d
    const y=-17+Math.cos(a)*d*.48-t*(1-t)*(88+i*37%160)+26*t
    rect(g,palette[i%palette.length],x,y,3+i%5,5)
  }
  g.restore()
}

// Minor expedition sites use the same capture clock as shrines. Show
// what the column is working on and release it when the flag changes.
export function expeditionWork(g:Brush,p:Site,tick:number,quiet:boolean) {
  const age=tick-(p.raisedAt??-99)
  const done=p.owner!==-1 && age>=0 && age<62
  if ((!p.progress && !done) || !['smithy','wagon','mine','den'].includes(p.name)) return false
  if(done && p.name==='den') return false
  g.save()
  g.translate(p.x,p.y*TILT-64)
  const n=done?1:p.progress
  if(done) g.globalAlpha*=step(2-age/31)
  if (p.name==='wagon') {
    for(const dir of [-1,1]) {
      const spread=done && !quiet?age*dir:0
      for(let i=0;i<6;i++) {
        const x=(8+i*7)*dir+spread, y=(6-i)*n+(done && !quiet?age*age*.019:0)
        rect(g,dark,x-5,y-4,10,8)
        rect(g,silver,x-3,y-2,6,4)
        rect(g,dark,x-1,y-1,3,2)
      }
    }
    if(!done) {
      rect(g,dark,-10,-6,20,22)
      rect(g,brass,-8,-4,16,18)
      rect(g,hot,-6,-2,12,5)
      rect(g,dark,-2,5,4,7)
    }
  } else if(p.name==='den') {
    g.save()
    g.scale(1.25,1.25)
    g.drawImage(egg(),-12,-7-11*n)
    g.restore()
  } else {
    const smith=p.name==='smithy'
    const phase=quiet?0:(n*8)%1
    if(!done) {
      g.save()
      g.translate(-16,7)
      g.rotate(-Math.sin(Math.PI*phase)*1.26)
      rect(g,dark,-4,-4,39,8)
      rect(g,brass,-2,-2,35,4)
      rect(g,dark,21,-15,smith?18:9,29)
      rect(g,silver,23,-12,smith?14:5,24)
      g.restore()
    }
    const color=smith ? hot : '#84ffed'
    if (done) {
      for(let i=-3;i<=3;i++) {
        const t=quiet?.42:age/62
        const x=i*26*t, y=-9-155*t*(1-t)+22*t*t
        rect(g,dark,x-6,y-7,12,14)
        rect(g,color,x-4,y-5,8,10)
        rect(g,'#fff',x-3,y-4,3,5)
      }
    } else if (!quiet && phase<.4) sparks(g,16,14,tick,10)
  }
  g.restore()
  return true
}
