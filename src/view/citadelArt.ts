import type {PassActor, PassBattle, PassEffect, PassHero} from '../game/passBattle'
import {canvas, oval, random, rect, stamp, type Brush, type Pose} from './art'
import {shaft} from './frontierPeople'
import {brazier, column, flag, glow, spire} from './passTerrain'

const ink='#181a36',night='#2c345b',stone='#4b6088',snow='#f7feff',ice='#a6dbfb'
const fire='#ff5326',gold='#ffbf50',brass='#ad5932',sun='#fff7aa',aqua='#63fafa'
const shadow='#28366659',tau=2*Math.PI
const palette={k:ink,d:night,b:brass,g:gold,y:sun,w:snow,i:ice,r:'#dd2842',a:aqua}
type Siege=NonNullable<PassBattle['siege']>

// Stone, snow and masonry share the pass's 2:1 grid. Build each skyline
// once so a hundred moving soldiers don't compete with hundreds of bricks.
const tiles=new Map<string,HTMLCanvasElement>()
function cached(g:Brush,id:string,paint:(c:Brush)=>void,w=260,h=158){
  let tile=tiles.get(id)
  if(!tile){
    const c=canvas(w,h)
    c.translate(w/2,h-50)
    paint(c)
    tile=c.canvas
    tiles.set(id,tile)
  }
  g.drawImage(tile,-w/2,50-h)
}

function ledge(g:Brush,x:number,y:number,w:number){
  rect(g,ink,x-1,y,w+2,7)
  rect(g,'#476999',x,y+1,w,4)
  rect(g,ice,x,y+1,w,2)
  for(let i=1;i<w-4;i+=5){
    const h=(i*7)%11
    rect(g,'#7eadd5',x+i,y+1,3,h+1)
    rect(g,ice,x+i,y+1,2,h)
    rect(g,snow,x+i,y,1,h*.68)
  }
  rect(g,snow,x,y-1,w,3)
}

function wall(g:Brush,x:number,y:number,w:number,h:number){
  rect(g,ink,x,y-h,w,h)
  for(let j=0;j<h-6;j+=7){
    for(let i=2;i<w-3;){
      const a=x+i,b=y-j-7
      const width=Math.min(i===2&&j%2?6:13,x+w-1-a)
      rect(g,(i+j)%3?stone:'#415078',a,b,width,6)
      rect(g,'#768fb6',a,b,width-2,1)
      i+=width+1
    }
  }
  rect(g,night,x,y-h+3,w,6)
  ledge(g,x,y-h,w)
  for(let i=x+4;i<x+w-10;i+=18){
    rect(g,ink,i,y-h-9,12,13)
    rect(g,stone,i+1,y-h-8,9,11)
    rect(g,'#7395bb',i+1,y-h-8,3,10)
    ledge(g,i,y-h-12,12)
  }
}

function banner(g:Brush,x:number,y:number,peace:boolean){
  for(let i=-9;i<=9;i++){
    const len=38-Math.abs(i)
    rect(g,ink,x+i,y,1,len)
    if(Math.abs(i)<9)rect(g,gold,x+i,y+1,1,len-3)
    if(Math.abs(i)<8)rect(g,peace?(i<0?'#226ed1':'#134388'):(i<0?'#d53155':'#8e1944'),x+i,y+2,1,len-6)
  }
  stamp(g,['....g....','g..gyg..g','yg.gyg.gy','.ygyyygy.','..gyyyg..','...gyg...','....y....','....g....','....g....'],x-4,y+11,palette)
  shaft(g,x-11,y,22,0,gold)
}

function bastion(g:Brush,open:boolean,peace:boolean){
  oval(g,shadow,0,-2,246,20)
  const r=random(2248)
  for(const side of [-1,1]){
    wall(g,side<0?-223:51,-11,172,44)
    for(let i=0;i<4;i++){
      const x=side*(95+31*i)
      column(g,x,-7,6,42)
      if(i%2===0)banner(g,x,-54,peace)
      else{
        rect(g,ink,x-2,-42,5,15)
        rect(g,'#f57644',x,-40,2,11)
      }
    }
    spire(g,side*219,-9,14,69)
    column(g,side*219,-5,18,14)
    ledge(g,side*219-16,-19,32)
    spire(g,side*109,-59,11,43)
    spire(g,side*34,-73,12,47)
  }
  // The lintel is deliberately high enough to see the door shatter
  // even with the ram and the entire front rank beneath it.
  wall(g,-55,0,110,89)
  for(let i=-46;i<=46;i++){
    const d=Math.abs(i),h=79-Math.floor(d*d/56)
    rect(g,ink,i,-h,1,h+1)
    if(d>43)continue
    rect(g,brass,i,-h+2,1,h-2)
    rect(g,gold,i,-h+3,1,3)
    if(d>38)continue
    rect(g,ink,i,-h+7,1,h-6)
    if(d>34)continue
    if(open){
      rect(g,night,i,-h+11,1,h-11)
      rect(g,'#582e40',i,-35+d*.6,1,35-d*.6)
      rect(g,'#994437',i,-22+d*.59,1,22-d*.59)
      rect(g,brass,i,-9+d*.22,1,10-d*.22)
      const tooth=2+r()*8
      rect(g,stone,i,-h+10,1,tooth)
    }else{
      rect(g,'#1a436f',i,-h+10,1,h-10)
      if(i%8===0){
        rect(g,ink,i-1,-h+9,3,h-9)
        rect(g,'#5386a5',i-1,-h+10,1,h-10)
      }
      if(i%8===3)rect(g,'#3c6289',i,-h+11,1,h-11)
    }
  }
  if(!open){
    for(const y of [-45,-18]){
      rect(g,ink,-35,y,70,6)
      rect(g,'#486692',-34,y+1,68,3)
      for(let i=-32;i<=32;i+=8)rect(g,ice,i-1,y+1,2,2)
    }
    // Interlocked spokes of the ice ward.
    for(let i=0;i<6;i++){
      const a=i*tau/6+Math.PI/2
      shaft(g,0,-31,32*Math.cos(a),30*Math.sin(a),aqua)
      for(const k of [-1,1])shaft(g,25*Math.cos(a),-31+24*Math.sin(a),
        9*Math.cos(a+k*.94),9*Math.sin(a+k*.94),aqua)
    }
    for(let i=-14;i<=14;i++){
      const d=15-Math.abs(i)
      rect(g,ink,i,-31-d,1,2*d)
      if(d>2)rect(g,gold,i,-29-d,1,2*d-4)
      if(d>4)rect(g,night,i,-27-d,1,2*d-8)
      if(d>6)rect(g,i<0?snow:aqua,i,-25-d,1,2*d-12)
    }
  }else{
    for(let i=0;i<16;i++){
      const y=-21+2*i
      const w=9+i*.85
      rect(g,i%2?'#e3833a':'#f59d45',-w,y,w*2,2)
      rect(g,sun,-w,y,2,2)
      rect(g,sun,w,y,2,2)
    }
    for(let i=0;i<36;i++){
      const x=(i%2?1:-1)*(17+r()*26),y=r()*13
      rect(g,ink,x-5,y-5,11,6)
      rect(g,stone,x-4,y-4,9,4)
      rect(g,i%3?ice:gold,x-4,y-5,8,2)
    }
    for(const s of [-1,1])for(let i=0;i<3;i++)
      shaft(g,s*(15+i*8),0,s*(3-i*6),-10+i%2*5,ice)
  }
  for(const side of [-1,1]){
    const x=side*64
    spire(g,x,-5,20,108)
    column(g,x,0,24,21)
    ledge(g,x-24,-21,48)
    ledge(g,x-21,-113,42)
    banner(g,x,-90,peace)
  }
}

export function gatehouse(g:Brush,gate:Pick<PassActor,'hp'|'hurt'|'x'|'y'>,t:number,peace=false){
  const open=!gate.hp
  g.save()
  g.translate(gate.x,gate.y)
  g.scale(2,2)
  cached(g,peace?'peace':'gate'+open,c=>bastion(c,open,peace),512,240)
  for(const side of [-1,1]){
    flag(g,side*144,-59,t+side,open)
    brazier(g,side*48,-95,t)
    brazier(g,side*44,-9,t+side)
    if(open)brazier(g,side*25,1,t)
  }
  glow(g,0,open?-13:-31,41+3*Math.sin(t*4),gate.hurt?'#ffffffed':open?'#ff732caf':'#45faffb5')
  for(let i=0;i<12;i++){
    const q=(i/12+t*.43)%1
    rect(g,open?sun:aqua,Math.sin(i*3.84+q)*30,-53*q,1,3)
  }
  g.restore()
}

function scree(g:Brush,high:number){
  const r=random(63)
  oval(g,shadow,0,-1,76,16)
  for(let x=-61;x<=61;x+=8){
    const h=12+(high-20*r())*(1-(x/64)**2)
    const y=-h+Math.abs(x)*.19
    rect(g,ink,x-6,y,12,h+1)
    rect(g,stone,x-5,y,9,h)
    rect(g,'#8dadd1',x-5,y,3,h*.78)
    rect(g,night,x-1,y+h*.21,3,h*.61)
    ledge(g,x-6,y,12)
  }
}

export function mine(g:Brush,t:number,held:boolean){
  cached(g,'mine'+held,c=>{
    scree(c,51)
    for(let i=-30;i<=30;i++){
      const h=58-Math.floor(i*i/40)
      rect(c,ink,i,-h,1,h+1)
      if(Math.abs(i)<23)rect(c,held?'#a53725':'#36334c',i,-h+12,1,h-12)
    }
    for(let i=0;i<13;i++){
      const x=4*i,y=3*i
      shaft(c,x-16,y,32,0,brass)
    }
    for(const s of [-1,1]){
      column(c,s*27,2,5,45)
      shaft(c,s*10,-43,s*14,17,gold)
      shaft(c,s*10,0,49,37,held?gold:ice)
      for(let i=0;i<4;i++){
        const x=s*(39+5*i),y=6-i%2*6
        stamp(c,['...k...','..kyk..','.kyggk.','kygggbk','kggbbbk','.kbbbk.','..kkk..'],x-3,y-8,palette)
      }
    }
    if(!held)for(let x=-19;x<=19;x+=6)shaft(c,x,-38,0,37,brass)
    else glow(c,0,-13,32,'#ff9a18ef')
    rect(c,ink,-34,-51,68,9)
    rect(c,brass,-33,-50,66,6)
    rect(c,gold,-33,-50,66,2)
    ledge(c,-34,-54,68)
    for(const s of [-1,1]){
      shaft(c,-s*8,-45,s*16,-14,gold)
      shaft(c,s*2,-64,s*9,10,ice)
    }
  })
  brazier(g,-29,-6,t)
  brazier(g,29,-6,t+1)
  if(held)flag(g,39,-31,t,true)
  const u=held?(.5-.5*Math.cos(t*1.2)):.8
  g.save()
  g.translate(Math.round(44*u),Math.round(33*u))
  for(const x of [-7,7]){
    oval(g,ink,x,-2,4,4)
    oval(g,stone,x,-2,3,3)
    rect(g,ice,x-1,-3,2,2)
  }
  rect(g,ink,-12,-14,24,12)
  rect(g,stone,-11,-13,22,8)
  rect(g,ice,-10,-12,20,2)
  for(const x of [-9,-1,7])rect(g,ink,x,-10,2,4)
  rect(g,brass,-14,-7,28,2)
  if(held){
    for(const x of [-7,0,7])stamp(g,['..y..','.yyg.','yyggg','gggbb'],x-2,-17-Math.floor((7-Math.abs(x))*.4),palette)
    glow(g,0,-16,18,'#ff8b30de')
  }
  g.restore()
}

export function signal(g:Brush,t:number,held:boolean){
  cached(g,'ridge',c=>{
    scree(c,23)
    for(let i=0;i<6;i++)rect(c,i%2?stone:ink,-18-i,-16+i*5,36+2*i,5)
    column(c,0,-14,25,12)
    column(c,0,-25,16,17)
    column(c,0,-39,23,11)
    ledge(c,-25,-52,50)
    for(const s of [-1,1])spire(c,s*40,-10,7,32)
  })
  flag(g,35,-40,t,held)
  glow(g,0,-54,51,held?'#29fffcdb':'#ff5440db')
  for(let i=-13;i<=13;i++){
    const h=(14-Math.abs(i))*(1.7+.36*Math.sin(t*6+i*.6))+(i*i)%5
    rect(g,held?'#2a72fd':fire,i,-53-h,1,h)
    rect(g,held?aqua:gold,i,-53-h*.7,1,h*.7)
    rect(g,snow,i,-53-h*.3,1,h*.3)
  }
  for(let i=0;i<13;i++){
    const u=(t*.4+i/13)%1
    rect(g,held?aqua:sun,Math.cos(i*8)*15+u*u*11,-54-u*41,2,3)
  }
}

export function standard(g:Brush,t:number){
  oval(g,shadow,0,0,33,7)
  for(const s of [-1,1])brazier(g,27*s,-2,t+s)
  g.save()
  g.scale(1.7,1.7)
  flag(g,0,-2,t,true)
  g.restore()
  column(g,0,0,7,11)
  glow(g,0,-72,18+4*Math.sin(t*4),'#ffdb54ca')
}

export function silentTower(g:Brush,t:number){
  oval(g,shadow,4,1,37,9)
  column(g,0,0,22,13)
  column(g,0,-9,15,40)
  for(const y of [-40,-32,-24]){
    rect(g,ink,-5,y,10,7)
    rect(g,night,-3,y+1,6,5)
  }
  column(g,0,-44,18,10)
  ledge(g,-18,-55,36)
  for(const x of [-15,15])brazier(g,x,-60,t,false)
  flag(g,0,-52,t,true)
}

export function engine(g:Brush,u:NonNullable<Siege['engine']>,t:number){
  const ram=u.kind==='ram'
  const recoil=u.swing?Math.sin(Math.min(1,u.swing/22)*Math.PI):0
  if(Math.cos(u.dir)<0)g.scale(-1,1)
  oval(g,shadow,0,0,34,9)
  if(u.moving)g.translate(0,Math.round(Math.sin(t*18)))
  if(ram){
    for(const x of [-19,14])shaft(g,x,-32,0,23,brass)
    g.save()
    g.translate(Math.round(recoil*11),0)
    rect(g,ink,-28,-22,54,11)
    rect(g,'#743844',-27,-21,52,9)
    rect(g,brass,-27,-21,52,6)
    rect(g,'#e1914c',-27,-20,52,2)
    for(const x of [-23,-10,3,16]){
      rect(g,ink,x,-22,6,11)
      rect(g,stone,x+1,-21,4,9)
      rect(g,ice,x+1,-21,4,3)
      rect(g,gold,x+2,-17,2,2)
    }
    stamp(g,['........kkk..','..kkkkkkggyk.','.kyyyyygkbkk.','kyyybbbgkkyk.','kggbkkbgkggrk','kgbbykkgkggrk','.kgggggkiggkk','..kkkkkkgggk.','.......kyyk..','.......kkk...'],21,-22,palette)
    g.restore()
    for(let i=-27;i<=27;i++){
      const h=14-Math.abs(i)*.41
      rect(g,ink,i,-26-h,1,h+2)
      rect(g,i<0?'#2346a3':'#326aff',i,-25-h,1,h-1)
      rect(g,i%6?ice:gold,i,-25-h,1,2)
      if(h>5)rect(g,i%6?'#1d3895':aqua,i,-28,1,2)
    }
    rect(g,ink,-26,-26,53,3)
    rect(g,gold,-25,-25,51,1)
    stamp(g,['...k...','..kyk..','.kgygk.','kygwgyk','.kgygk.','..kyk..','...k...'],-3,-36,palette)
  }else{
    const dx=Math.round(-22+35*recoil),dy=Math.round(-30-9*recoil)
    shaft(g,dx,dy-9,16-dx,-1-dy,brass)
    shaft(g,18,-10,0,-27,gold)
    stamp(g,['kkkkkkkk....','kiiiiiibkk..','kibbbbibbbkk','kibbwwbbbbk.','kibbbbibkk..','kkkkkkkk....'],18,-37,
      {...palette,b:'#236bf0'})
    for(let i=-2;i<=2;i++)shaft(g,1+i,-9,dx,dy,i===-2?gold:brass)
    oval(g,ink,dx,-10+dy,10,5)
    oval(g,gold,dx,-11+dy,9,3)
    for(const s of [-1,1])for(let i=0;i<5;i++)shaft(g,i*s,-28,s*17,20,i?i===4?gold:stone:aqua)
    if(!u.swing){
      oval(g,ink,dx,-43,8,8)
      brazier(g,dx,-45,t)
      rect(g,gold,dx-5,-44,10,2)
    }
    oval(g,ink,0,-27,6,6)
    oval(g,gold,0,-27,4,4)
    oval(g,'#2163e7',0,-27,3,3)
    rect(g,ice,-1,-28,2,2)
  }
  rect(g,ink,-25,-12,50,9)
  rect(g,'#2465eb',-24,-11,48,6)
  rect(g,gold,-23,-11,46,1)
  stamp(g,['kkkkkkkkk','kyyyyyyyk','kyddwddyk','kywwwwwyk','kyddwddyk','.kydddky.','..kyyyk..','...kkk...'],-4,-13,palette)
  for(const x of [-17,17]){
    oval(g,ink,x,-6,9,9)
    oval(g,brass,x,-6,7,7)
    for(let i=0;i<6;i++){
      const a=i*tau/6+(u.moving?t*5:0)
      rect(g,gold,x+Math.cos(a)*5-1,Math.sin(a)*5-7,2,2)
    }
    oval(g,ink,x,-6,4,4)
    oval(g,ice,x,-6,2,2)
  }
}

// The wolf rider's cloak and crown share the mount's gait and recoil.
export function marshal(g:Brush,pose:Pose,frame:number,crown:boolean){
  const phase=frame*tau/8,hit=pose==='cut'
  const lean=hit?3:pose==='recoil'?-3:Number(pose==='follow')
  const step=pose==='walk'||pose==='stride'?Math.round(-Math.sin(2*phase)):Number(frame>=5)
  const x=-4+lean+Math.round(lean*.6),y=-15+step-3*Number(hit)+Number(pose==='follow')
  if(crown){
    stamp(g,['......k......','k....kyk....k','kyk..kgk..kyk','kgkkkgygkkkgk','.kygggrgggyk.','.kggrryrrggk.','.kyyyyyyyyyk.','..kkkkkkkkk..'],x-6,y-21,palette)
  }else{
    for(let i=0;i<28;i++){
      const a=y-7+Math.sin(i*.4+phase)*i*.11
      const h=i<23?9:9-(i-22)*1.4
      rect(g,ink,x-i,a-1,1,h+2)
      rect(g,'#a5214d',x-i,a,1,h)
      rect(g,'#ee324a',x-i,a,1,h*.6)
      rect(g,gold,x-i,a,1,1)
    }
  }
}

export function aura(g:Brush,h:PassHero,s:Siege,t:number){
  const full=!!s.charged
  const x=Math.round(h.x),y=Math.round(h.y)
  if(full){
    glow(g,x,y-23,65,'#ff9435da')
    oval(g,ink,x,y,37,12)
    oval(g,gold,x,y,35,10)
    oval(g,'#b93c2f',x,y,32,8)
  }
  for(let i=0;i<s.heart*(full?6:2);i++){
    const u=(i*.317+t*.92)%1
    const a=t*1.6+i*2.4
    rect(g,i%2?fire:gold,x+Math.cos(a)*32,y+Math.sin(a)*13-49*u,full?4:3,full?10:4)
  }
}

export function forgeEffect(g:Brush,f:PassEffect,q:number){
  if(f.kind==='shell'){
    const x=f.x+(f.to.x-f.x)*q,y=f.y+(f.to.y-f.y)*q-85*(1-q)-Math.sin(q*Math.PI)*166
    glow(g,x,y,43,'#ff762afd')
    oval(g,ink,x,y,12,12)
    oval(g,fire,x,y,10,10)
    oval(g,sun,x,y,7,7)
    return
  }
  const radius=f.radius*(1-(1-q)**3)
  const breach=f.kind==='breach'
  g.save()
  g.translate(f.x,f.y)
  g.globalAlpha=Math.min(1,(1-q)*2.5)
  glow(g,0,0,Math.max(16,radius),breach?'#e6faffda':'#ffa831cc')
  for(const [i,c] of [breach?ice:fire,gold,sun].entries()){
    g.strokeStyle=c
    g.lineWidth=18-6*i
    g.beginPath()
    g.arc(0,0,radius*(1-i*.035),0,tau)
    g.stroke()
  }
  for(let i=0;i<72;i++){
    const a=i*tau/72,d=radius*(.8+.4*Math.sin(i*45))
    const x=Math.cos(a)*d,y=Math.sin(a)*d
    const height=(1-q)*(9+i%7*6)
    rect(g,breach?'#3e76a6':fire,x,y-height,7,height)
    rect(g,breach?ice:gold,x,y-height*.7,7,height*.7)
    rect(g,snow,x,y-height-12*q,3,6)
  }
  g.restore()
}
