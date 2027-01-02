import { canvas, oval, random, rect, type Brush } from './art'
import { person } from './frontierPeople'
import { SITES, RIVER, INFIRMARY, WAGON_STOP, PASS_ROAD, PASS_WIDTH, PASS_HEIGHT, type PassSite } from '../game/passRegion'
import { TRAILS } from '../game/passExplore'
import type { Vec } from '../game/model'

// Scenery is painted once at half resolution. Use the same 2:1 pixel grid
// as the characters, with a generous mountain apron outside the play area.
const ice='#fafcff', ink='#20203c', stone='#4b5576', shadow='#41548249'
type Dice=()=>number

export function brazier(g:Brush,x:number,y:number,t:number,lit=true){
  rect(g,ink,x-4,y,9,3)
  rect(g,ink,x-3,y+2,7,2)
  rect(g,'#f7ac50',x-3,y+1,6,1)
  rect(g,'#c05536',x,y+2,2,1)
  if(!lit)return
  const u=t+x*y
  glow(g,x,y-2,26+Math.sin(u*6)*2,'#ff7437ac')
  for(let i=-3;i<=3;i++){
    const h=2*(4-Math.abs(i))+2*Math.sin(u*8+i*2)
    rect(g,'#f45434',x+i,y-h,1,h)
    rect(g,'#ffad36',x+i,y-h*.72,1,h*.72)
    if(Math.abs(i)<2)rect(g,'#fff7ac',x+i,y-h*.42,1,h*.42)
  }
  for(let i=0;i<4;i++){
    const f=(t*.66+i*.25)%1
    rect(g,f>.65?'#f76239':'#fff383',x+3*Math.sin(u*3+i*7)+7*f,y-4-f*16,1,1)
  }
}

export function glow(g:Brush,x:number,y:number,r:number,color:string){
  const light=g.createRadialGradient(x,y,0,x,y,r)
  light.addColorStop(0,color)
  light.addColorStop(1,color.slice(0,7)+'00')
  g.fillStyle=light
  g.fillRect(x-r,y-r,r*2,r*2)
}

// Terraced dark basalt with a broken, overhanging lip of snow.
function crag(g:Brush,x:number,y:number,w:number,h:number,r:Dice){
  oval(g,shadow,x+5,y+2,w+5,6+h*.14)
  const cols=Math.ceil(w/4)
  for(let i=-cols;i<=cols;i++){
    const k=1-(i/(cols+.5))**2
    const a=x+8*i,b=y+Math.round(4*r()-4*(1-k)),high=Math.max(1,Math.round(h*k*(.55+r()*.45)))
    rect(g,'#333e62',a,b-high,9,high)
    rect(g,i>0?'#44557a':'#627699',a,b-high,6,high-1)
    rect(g,i>0?'#637aa1':'#94adca',a,b-high,2,high-4)
    rect(g,'#3a4b70',a,b-high*.45,3,high*.35)
    rect(g,'#354164',a+4,b-high*.7,3,high*.33)
    rect(g,'#7696b6',a,b-high+1,9,3)
    rect(g,'#b6d4e6',a-1,b-high,10,4)
    rect(g,'#b2d7ed',a+5,b-high+2,2,r()*6)
    rect(g,ice,a-1,b-high,10,2)
    if(i<cols)oval(g,ice,a+4,b-high,5,1+r()*2)
  }
}

export function pine(g:Brush,x:number,y:number,h:number,r:Dice){
  const w=h*.32
  oval(g,shadow,x+w*.4,y+1,w*1.28,w*.44)
  rect(g,'#483450',x-2,y-h*.4,5,h*.44)
  rect(g,'#915c52',x-1,y-h*.2,2,h*.22)
  const deep=r()<.4?'#16334c':'#163c4d'
  for(let i=0;i<3;i++){
    const radius=Math.ceil(w*(1-i*.18))
    const base=y-h*(.14+i*.21)
    for(let j=-radius;j<=radius;j++){
      const f=Math.abs(j/radius)
      const d=2+Math.round(2*Math.sin(j*1.32+i))
      const low=base+2*Math.sin(f*3)+.6*d,high=base-2-(1-f)*h*.42
      rect(g,deep,x+j,high,1,low-high)
      const light=j<0?'#3e8f91':'#276278'
      rect(g,light,x+j,high,1,low-high-2-d*.53)
      if(i===0&&r()<.23)continue
      rect(g,j>0?'#8ebbd9':'#b1d6e6',x+j,high,1,(low-high)*.56)
      if(j<radius*.62)rect(g,j<1?ice:'#d7f3fa',x+j,high,1,(low-high)*.39)
    }
  }
}

function ripple(g:Brush,x:number,y:number,w:number,h:number,r:Dice){
  oval(g,'#c5deef',x,y,w+2,h+4)
  oval(g,'#82afcb',x,y,w,h)
  oval(g,'#83c6db',x,y+2,w-3,h-3)
  for(let i=0;i<w*1.2;i++){
    const t=r()*Math.PI*2,d=Math.sqrt(r()),u=x+Math.cos(t)*w*d,v=y+Math.sin(t)*h*d
    rect(g,i%2?'#67b2ca':'#9ce5ec',u,v,3+10*r(),1)
    if(d>.89)oval(g,i%3?'#deeff8':ice,u,v,5+8*r(),2+r()*4)
  }
  for(let i=0;i<7;i++){
    const d=r()*Math.PI*2, n=.3+r()*.38
    let u=x+Math.cos(d)*n*w,v=y+Math.sin(d)*n*h
    for(let j=0;j<12;j++){
      u+=j<6?1:-1
      v++
      rect(g,'#cbf3fc',u,v,2,1)
    }
  }
}

function path(g:Brush,points:Vec[],r:Dice,tracks:boolean|'wolf'|'bell'=false){
  const samples:Vec[]=[]
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i],dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy)
    for(let j=0;j<d;j+=3){
      const q=j/d
      const bend=Math.sin(q*Math.PI)*Math.sin(q*Math.PI*2+i)*Math.min(24,d*.045)
      samples.push({x:(a.x+q*dx+bend*dy/d)/2,y:(a.y+q*dy-bend*dx/d)/2})
    }
  }
  // Broken pairs of large paw prints tumble downhill towards the lake.
  if(tracks==='wolf'){
    for(let i=112;i<samples.length-6;i+=9){
      const p=samples[i],a=samples[i+2],side=i%2?1:-1
      const x=p.x+side*(a.y-p.y)*1.4,y=p.y-side*(a.x-p.x)*1.4
      oval(g,'#9ebcd676',x+1,y+1,6,4)
      oval(g,'#f4ffff',x,y+1,3,2)
      oval(g,'#4e698e',x,y,3,2)
      for(const [dx,dy] of [[4,-1],[4,2],[2,4],[-1,4]])rect(g,'#6989a4',x+dx-1,y+dy-1,2,2)
    }
    return samples
  }
  // Half-buried footprints lead to the ruins and the ford off the main road.
  if(tracks){
    for(let i=0;i<samples.length-1;i+=4){
      const p=samples[i],a=samples[i+1],side=i%8===0?1:-1
      const x=p.x+side*(a.y-p.y)*1.4,y=p.y-side*(a.x-p.x)*1.4
      rect(g,'#7595bb',x,y,3,3)
      rect(g,'#f8fcff',x,y+2,3,1)
      if(i%20===0)oval(g,'#a7c3d994',x+r()*9-5,y+r()*10-5,6,2)
    }
    // Crystal seams mark the ascent when footprints disappear in snow.
    for(let i=86;i<samples.length-76;i+=91){
      const p=samples[i],a=samples[i+1],side=i%2?1:-1
      const x=p.x+side*(a.y-p.y)*16,y=p.y-side*(a.x-p.x)*16
      if(Math.abs(x-riverX)<bank+30)continue
      if(tracks==='bell'){
        // Pilgrims hung little gold bells under the snowy crossbars.
        oval(g,shadow,x,y,12,3)
        rect(g,ink,x-3,y-28,6,28)
        rect(g,'#bc734e',x-2,y-26,3,25)
        rect(g,ink,x-15,y-26,31,5)
        rect(g,'#cc8555',x-14,y-25,29,3)
        rect(g,ice,x-15,y-27,30,2)
        for(const n of [-1,1]){
          const u=x+n*10,v=y-15+n*2
          rect(g,ink,u,v-8,1,17)
          rect(g,ink,u-3,v-2,7,7)
          rect(g,'#ffc457',u-2,v-1,5,5)
          rect(g,'#fffdb7',u-2,v-1,1,5)
          rect(g,ink,u-5,v+4,11,3)
          rect(g,'#ffc457',u-4,v+5,9,1)
          rect(g,'#985236',u-1,v+7,3,2)
        }
        continue
      }
      oval(g,shadow,x,y,16,3)
      for(const n of [0,1,-1]){
        const h=n===0?18:10
        for(let j=0;j<h;j++){
          const w=Math.min(3,h-j)
          const u=x+n*(6+j*.37)
          rect(g,'#487fa7',u-w,y-j,2*w+1,1)
          rect(g,'#8ee8ef',u-w+1,y-j,w,1)
          if(j>h-6)rect(g,ice,u-w+1,y-j,1,1)
        }
      }
    }
    return samples
  }
  for(const [i,shade] of ['#99b5c7','#e1c4a4','#c7a487','#dab796'].entries()){
    const stamps=new Map<number,HTMLCanvasElement>()
    for(let j=0;j<samples.length;j+=2){
      const {x,y}=samples[j]
      const w=Math.round(22+Math.sin(j*.07)*1.6-i*2+r()*1.5)
      let stamp=stamps.get(w)
      if(!stamp){
        const tile=canvas(55,55)
        oval(tile,shade,27,27,w,w*.84)
        stamps.set(w,stamp=tile.canvas)
      }
      g.drawImage(stamp,Math.round(x)-27,Math.round(y)-27)
    }
  }
  for(const [i,p] of samples.entries()){
    const a=samples[Math.min(i+1,samples.length-1)]
    const dx=(a.x-p.x)/1.5,dy=(a.y-p.y)/1.5
    const sign=r()<.5?-1:1,off=r()*24*sign
    const x=p.x-dy*off,y=p.y+dx*off*.85
    if(Math.abs(off)<15){
      if(i%6===0)rect(g,'#aa856c',x,y,4,2)
      rect(g,i%3===0?'#c49e80':'#eecaa3',x,y,3+r()*3,1)
    }else if(i%5===0)oval(g,'#daebf3',x,y,2+r()*5,1+r())
    if(i%29<18){
      rect(g,'#bf9c82',p.x-dy*8,p.y+dx*7,2,2)
      rect(g,'#ecc59f',p.x+dy*8,p.y-dx*7,2,2)
    }
  }
  return samples
}

function arena(g:Brush,x:number,y:number,r:Dice){
  for(const [i,c] of ['#7892b1','#414462','#acbbc9','#5a6282','#747e97','#434a68','#8496af'].entries()){
    const rad=180-i*4
    oval(g,c,x,y,rad,rad*.8)
  }
  for(let i=0;i<80;i++){
    const a=i*Math.PI/40
    const cx=x+Math.cos(a)*170,cy=y+Math.sin(a)*136
    oval(g,'#515672',cx,cy,5,4)
    oval(g,i%5===0?'#ffae3f':'#7986a6',cx,cy,3,2)
  }
  for(let i=0;i<940;i++){
    const u=r()*Math.PI*2,k=Math.sqrt(r())*143
    const cx=x+k*Math.cos(u),cy=y+k*Math.sin(u)*.8
    rect(g,i%2?'#8f9eb3':'#7a8aa5',cx,cy,1+r()*8,1+r()*3)
    if(i%12===0&&k>124)oval(g,'#afccde',cx,cy,3+r()*8,1+r()*4)
  }
  for(let j=0;j<56;j++){
    const a=j*Math.PI/28
    oval(g,'#687798',x+88*Math.cos(a),y+68*Math.sin(a),3,3)
  }
}

// A vertical gorge splits the valley. The snow lips, deck and ford share
// exactly the same bounds as movement. All distances here are art pixels.
const riverX=RIVER.x/2,bank=RIVER.half/2,deck=Math.round(RIVER.width/2),ford=RIVER.ice/2
const bridgeY=RIVER.bridge/2,fordY=RIVER.ford/2
const piers=[-90,-30,30,90]

function gorge(g:Brush,r:Dice){
  const bottom=mapH+margin
  g.save()
  g.translate(riverX,0)
  rect(g,'#1b416a',-bank,-margin,2*bank,bottom+margin)
  for(let y=-margin;y<bottom;y+=3){
    const bend=14*Math.sin(y*.024)+4*Math.cos(y*.047)
    for(const [i,c] of ['#173559','#1c547c','#1a7e99'].entries()){
      const w=70-i*19+r()*5
      rect(g,c,bend-w,y,2*w,3)
    }
    for(let k=0;k<3;k++){
      const a=bend+r()*104-52
      rect(g,k?'#79e5fc4f':'#1e3d6e77',a,y+r()*4,2+r()*5,2+r()*6)
    }
  }
  // Floating shards, pockets of spindrift and veins of basalt along both banks.
  for(let i=0;i<270;i++){
    const x=(i%2?1:-1)*(16+r()*54),y=r()*bottom,w=3+Math.floor(r()*9),h=2+r()*5
    const lean=r()*1.2-.6
    for(let j=-w;j<=w;j++){
      const a=h*(1-Math.abs(j)/w),b=y+j*lean
      rect(g,'#15274f',x+j,b-a,1,2*a+4)
      rect(g,'#4ca4c9',x+j,b-a,1,2*a+2)
      rect(g,j<0?'#d0f8fa':'#8fd5e8',x+j,b-a,1,2*a)
      rect(g,ice,x+j,b-a,1,1)
    }
  }
  for(const s of [-1,1]){
    g.save()
    g.scale(s,1)
    for(let y=-margin;y<bottom;y+=8){
      const depth=25+9*Math.cos(y*.015)+6*Math.sin(y*.057)+r()*7
      const a=bank-depth
      rect(g,'#152446',a,y,depth+3,12)
      rect(g,'#353865',a+2,y,depth+1,9)
      rect(g,'#505880',a+4,y+1,depth*.64,4)
      rect(g,'#28325a',a+depth*.32,y+3,depth*.65,2)
      rect(g,'#7687aa',a+depth*.58,y,depth*.5,5)
      const rim=bank-6+3*Math.sin(y*.041)+r()*5
      rect(g,'#8babc4',rim-4,y,16,9)
      rect(g,ice,rim,y-1,10+r()*9,8)
      if(r()<.3){
        rect(g,'#99cee2',rim-5,y,2,16)
        rect(g,ice,rim-4,y,2,9)
      }
    }
    g.restore()
  }
  // A cracked, continuous shelf of pale ice spans the upstream channel.
  for(let i=-bank-17;i<=bank+17;i++){
    const w=ford+Math.round(4*Math.sin(i*.058)+2*Math.cos(i*.16)+3*r())
    rect(g,'#173e66',i,fordY-w,1,2*w+8)
    rect(g,'#63b0cd',i,fordY-w,1,2*w+4)
    rect(g,ice,i,fordY-w,1,2*w)
    rect(g,'#9cdcfa',i,fordY-w+2+r()*3,1,2*w-9)
    if(r()<.2)rect(g,'#c6edfa',i,fordY+w,1,3+r()*7)
  }
  for(let i=0;i<230;i++)rect(g,i%4?'#dffaff':'#70c0de',r()*198-99,fordY+r()*62-31,r()*9+1,1)
  for(let i=0;i<12;i++){
    let x=i*16-94+r()*8
    const sign=i%2?1:-1, length=14+r()*20, slope=r()*2-1
    for(let j=0;j<length;j++){
      const y=fordY+sign*(ford-4-j)
      rect(g,'#448daf',x,y,2,1)
      rect(g,ice,x+2,y,1,1)
      x+=Math.sign(Math.sin(j*.6+i))+slope
    }
  }
  for(const side of [-1,1])for(let y=-ford-3;y<=ford+3;y+=3){
    const w=4+14*Math.abs(Math.sin(y*.117+side))+r()*10
    rect(g,'#d1f0fd',side*118-w,fordY+y,w*2,4)
    rect(g,ice,side*118-w*.68,fordY+y,w*1.36,3)
  }
  for(let i=-16;i<=16;i++)rect(g,'#5da6bf',i*7,fordY+2*(i%2),3,2)
  g.translate(0,bridgeY)
  shatteredBridge(g,r)
  g.restore()
}

function shatteredBridge(g:Brush,r:Dice){
  // A temporary timber deck covers the shattered middle arch.
  for(const x of [-60,0,60]){
    for(let i=-30;i<30;i++){
      if(!x&&Math.abs(i)<19)continue
      const h=13+Math.floor(26*(1-Math.sqrt(1-(i/30)**2)))
      rect(g,ink,x+i,deck,1,h+4)
      rect(g,stone,x+i,deck,1,h)
      rect(g,x?slate:stone,x+i,deck+h-5,1,4)
      if(i%6===0)rect(g,'#303955',x+i,deck+h-5,1,5)
    }
  }
  rect(g,ink,-105,-deck,210,2*deck+1)
  for(let i=-deck;i<deck;i+=9){
    const start=i%2?-105:-113
    for(let x=start;x<98;x+=18){
      const c=['#969bb0','#838da8','#9199b1'][Math.floor(r()*3)]
      rect(g,'#596781',x,i,18,9)
      rect(g,c,x+1,i,17,8)
      rect(g,'#b9c1cf',x+1,i,16,1)
      rect(g,'#58608199',x+r()*13,i+r()*6+2,4,1)
    }
  }
  for(let j=-deck;j<deck;j++){
    const x=Math.round(-19+j*.15+Math.cos(j*.17)*5)
    rect(g,ink,x-r()*5,j,44,1)
    rect(g,'#514355',x,j,39,1)
  }
  for(let j=-deck;j<deck;j+=8){
    const x=Math.round(-23+j*.15+Math.cos(j*.17)*5)
    const w=48+Math.floor(r()*9)
    rect(g,ink,x-1,j,w+2,9)
    rect(g,'#8c513b',x,j+1,w,7)
    rect(g,'#bd8150',x,j+1,w,5)
    rect(g,'#eaba7f',x,j+1,w,1)
    rect(g,'#956140',x+10+r()*10,j+4,3+r()*9,1)
    for(const k of [3,w-6]){
      rect(g,ink,x+k,j+3,3,3)
      rect(g,'#d8e2e7',x+k,j+3,2,1)
    }
  }
  for(const s of [-1,1]){
    // Snow drifts and chips in the stonework soften the hard abutments.
    for(let i=0;i<55;i++){
      const x=s*(75+r()*40),y=(i%2?1:-1)*(22+r()*30)
      oval(g,i%3?'#cedeeb':ice,x,y,2+r()*6,1+r()*2)
    }
    let x=s*55
    for(let i=0;i<33;i++){
      const y=s*(deck-8-i)
      rect(g,'#494e70',x,y,2,1)
      x+=Math.sign(Math.cos(i*.475))-.72*s
    }
  }
  for(const side of [-1,1]){
    const y=side*deck
    for(const x of [-75,-60,-45,45,60,75]){
      rect(g,ink,x-8,y-7,16,13)
      rect(g,stone,x-7,y-5,14,9)
      rect(g,slate,x-7,y-5,14,5)
      rect(g,ice,x-8,y-8,15,4)
      if(side>0)for(let i=0;i<4;i++)rect(g,'#d5f3fc',x+r()*14-7,y+6,1,3+r()*7)
    }
    for(let i=-29;i<=29;i++){
      const dy=y+Math.round(12*(1-(i/30)**2))
      rect(g,ink,i,dy,1,3)
      if(i%3)rect(g,brass,i,dy,1,1)
    }
    for(const x of piers){
      const bottom=y+(side>0?45:5)
      column(g,x,bottom,8,side>0?60:21)
      rect(g,ice,x-9,y-16,18,3)
      if(side>0){
        rect(g,ink,x-4,y+11,9,17)
        rect(g,bronze,x-3,y+12,7,15)
        rect(g,sun,x-1,y+14,3,10)
      }
    }
  }
}

function riverMotion(g:Brush,t:number,view:View){
  if(view.x>RIVER.x+RIVER.half+50||view.x+view.width<RIVER.x-RIVER.half-50)return
  g.save()
  g.translate(RIVER.x,0)
  g.scale(2,2)
  // The fast current under the ice is visible from the cliff edge.
  const drift=Math.floor(t*30)
  const y0=Math.floor((view.y/2-drift)/40)-1,y1=Math.ceil(((view.y+view.height)/2-drift)/40)+1
  for(let i=y0;i<=y1;i++)for(let j=0;j<7;j++){
    const x=Math.sin(i*100+j*173)*51
    const y=i*40+drift+j*19%40
    if(Math.abs(y-fordY)<ford+16||y>bridgeY-deck-26&&y<bridgeY+deck+46)continue
    rect(g,j%2?'#d8f6ff88':'#6bdcf499',x,y,2,3)
    rect(g,'#8adfff77',x+1,y+4,1,3)
  }
  if(Math.abs((view.y+view.height*.5)/2-bridgeY)<view.height*.25+125)
    for(const x of piers)for(const side of [-1,1])brazier(g,x,bridgeY+side*deck-19,t)
  g.restore()
}

function villageSquare(g:Brush,r:Dice){
  const x=SITES.village.x/2,y=SITES.village.y/2
  for(let i=0;i<4;i++)
    oval(g,['#a6bed2','#e0e6e8','#998e92','#baa69b'][i],x,y,150-i*3,104-i*3)
  // Weathered paving is warm enough to read as a lived-in square even
  // when all the shutters are closed. Keep contrast low under the troops.
  for(let j=-12;j<=12;j++)for(let i=-10;i<=10;i++){
    const a=i*13+j%2*6,b=j*7
    if((a/133)**2+(b/89)**2>1)continue
    const c=['#c6b4ab','#cdb9a7','#d7c4ae'][Math.floor(r()*3)]
    rect(g,c,x+a-6,y+b-3,12,6)
    rect(g,'#ecd6b766',x+a-6,y+b-3,11,1)
  }
  for(let i=0;i<56;i++){
    const angle=i*Math.PI/28
    rect(g,i%7?'#a99586':'#e4c685',x+70*Math.cos(angle)-3,y+46*Math.sin(angle)-2,7,4)
  }
  for(const s of [-1,1]){
    for(let i=0;i<3;i++){
      const a=x+s*195,b=y+147+i*13
      oval(g,'#9fa4b6',a,b,43,5)
      oval(g,'#957260',a,b-2,44,5)
      oval(g,'#cfdfe8',a,b-4,44,4)
      for(let j=-34;j<=34;j+=8){
        rect(g,'#4a624a',a+j,b-7,3,6)
        rect(g,'#789061',a+j-1,b-6,5,2)
        rect(g,ice,a+j-1,b-8,4,2)
      }
    }
    for(let i=0;i<8;i++){
      const a=x+s*198-56+i*14
      rect(g,'#6b4c4a',a,y+177,15,3)
      rect(g,'#9f7758',a,y+176,15,2)
      rect(g,ice,a,y+175,15,1)
      if(i%2===0){
        rect(g,'#624751',a,y+172,4,12)
        rect(g,ice,a,y+172,4,2)
      }
    }
  }
}

// The same approaches are inked on the map and cut through the snow. The
// middle road is also a direct route for an army skipping both side trips.
export const siegeSites:readonly PassSite[]=['mine','ridge','line','gate']
export const siegeRoads={
  mine:[SITES.village,{x:4630,y:2490},SITES.mine,SITES.line],
  ridge:[SITES.village,{x:6240,y:3020},SITES.ridge,{x:6510,y:2570},SITES.line],
  line:[SITES.village,{x:5980,y:2460},SITES.line],
  gate:[SITES.line,SITES.gate],
  boss:[SITES.gate,SITES.boss],
}

export const wildRoads={
  refuge:[SITES.camp,{x:1060,y:4460},TRAILS.refuge,{x:1620,y:4350},{x:1930,y:4480},{x:2410,y:4480},TRAILS.ferry],
  landing:[TRAILS.landing,{x:3880,y:4320},{x:4230,y:4060},SITES.pen],
  chapel:[SITES.ruins,{x:1750,y:1720},{x:1870,y:1300},{x:2040,y:1240},TRAILS.chapel],
  lake:[SITES.village,TRAILS.orrin,{x:5740,y:3760},{x:6220,y:3890},TRAILS.lake],
}

function highlands(g:Brush,r:Dice){
  const x=TRAILS.chapel.x/2,y=TRAILS.chapel.y/2
  for(let i=-3;i<=3;i++)crag(g,x+i*53,y-70-i*7,30+r()*8,52+r()*67,r)
  for(const side of [-1,1])for(let i=0;i<3;i++)
    pine(g,x+side*(74+i*18),y-24+r()*36,44+r()*30,r)
  // The chapel terrace and short flight of steps above the last chimes.
  for(let i=0;i<6;i++){
    const w=56-i*4
    rect(g,stone,x-w,y+26-i*5,w*2,6)
    rect(g,'#96b6cc',x-w+1,y+26-i*5,w*2-2,3)
    rect(g,ice,x-w+2,y+26-i*5,w*2-6,1)
  }
  for(const [u,v,side] of [[456,2249,1],[913,2220,1],[1340,2164,1],[1983,2102,-1]]){
    // Teal blue and gold boards echo the livery of the rope ferry.
    oval(g,shadow,u,v,11,3)
    rect(g,ink,u-2,v-28,5,28)
    rect(g,'#bc734e',u-1,v-26,2,24)
    rect(g,ink,u-13,v-25,27,12)
    rect(g,'#18758a',u-12,v-24,25,10)
    rect(g,ice,u-13,v-26,27,2)
    for(let i=-6;i<7;i++){
      const h=7-Math.abs(i)
      rect(g,ink,u+(i+12)*side,v-19-h,1,2*h)
      if(h>1)rect(g,'#18758a',u+(i+12)*side,v-18-h,1,2*h-2)
    }
    for(let i=0;i<3;i++)rect(g,'#ffdf94',u-9+i*2,v-19+i,18-i*4,1)
    rect(g,'#ffdf94',u-1,v-23,2,5)
    rect(g,'#ffdf94',u+1,v-23,5,2)
  }
}

function lamplit(g:Brush,points:Vec[],r:Dice){
  const road=path(g,points,r)
  // Edda tells the rider to follow the lanterns. Line the actual route
  // from the camp to the ferry and up the opposite bank to the cages.
  for(let i=73;i<road.length-60;i+=86){
    const a=road[i],b=road[i+1]
    const x=a.x+(a.y-b.y)*20,y=a.y+(b.x-a.x)*20
    if((x-TRAILS.refuge.x/2)**2+(y-TRAILS.refuge.y/2)**2<94**2)continue
    oval(g,shadow,x+2,y,9,3)
    rect(g,ink,x-2,y-28,5,28)
    rect(g,'#b87a5b',x-1,y-27,2,25)
    rect(g,ink,x-5,y-32,11,15)
    rect(g,'#fa7f27',x-4,y-30,9,11)
    rect(g,'#fff7aa',x-2,y-29,5,8)
    rect(g,ice,x-5,y-33,11,2)
    glow(g,x,y-25,23,'#ffa438a6')
  }
  return road
}

// Exposed seams of ember ore in the spoil heaps. Keep the mouth of the mine
// and the track leading southeast clear for the cart and the garrison.
function workings(g:Brush,r:Dice){
  const x=SITES.mine.x/2,y=SITES.mine.y/2
  for(let i=0;i<74;i++){
    const a=r()*Math.PI*2,range=40+136*r()
    const u=x+Math.cos(a)*range,v=y+Math.sin(a)*range*.64
    if(v>y&&Math.abs(u-x-(v-y)*.6)<44)continue
    oval(g,'#53628629',u,v,9+r()*29,5+r()*12)
    for(let j=0;j<12;j++)rect(g,j%3?'#8698b6':'#be947c',u+r()*50-25,v+r()*16-8,2+r()*4,1+r()*2)
  }
  for(const s of [-1,1])for(let i=0;i<6;i++){
    if(s===1&&(i===3||i===4))continue
    const a=x+s*(108+r()*67),b=y-98+i*31
    crag(g,a,b,11+r()*15,23+r()*21,r)
    for(let j=0;j<5;j++){
      const u=a+r()*20-10,v=b-j*2
      rect(g,'#773f42',u-1,v-1,8,4)
      rect(g,'#ff7436',u,v,6,2)
      rect(g,'#ffe593',u,v,3,1)
    }
    glow(g,a,b-6,21,'#f47a353f')
  }
  // A stepped outcrop frames the beacon on the opposite ridge.
  for(let i=-2;i<=3;i++)crag(g,SITES.ridge.x/2+i*47,SITES.ridge.y/2-134+i*23,
    22+r()*8,29+r()*40,r)
}

function musterGround(g:Brush,r:Dice){
  const x=SITES.line.x/2,y=SITES.line.y/2,top=SITES.gate.y/2
  // Frost-worn paving running straight through the killing field. The
  // gaps and low-contrast colors keep the two battle lines easy to read.
  for(let j=0;top+j*8<y;j++){
    const v=top+j*8
    rect(g,'#8599b4',x-57,v,115,8)
    for(let i=-3;i<=3;i++){
      const u=x+i*15-7+j%2*4
      rect(g,['#a1b6c8','#afbfce','#9eadc5'][Math.floor(r()*3)],u,v,14,7)
      rect(g,'#c3d3df',u,v,13,1)
      if(r()<.45)rect(g,'#89a2bc',u+4,v+4,2+r()*5,1)
    }
    for(const side of [-1,1]){
      const u=x+side*55
      rect(g,'#637b9a',u-4,v,9,8)
      rect(g,'#d5b07e',u-2,v,5,7)
      rect(g,'#f3d9a7',u-1,v,2,7)
      if(r()<.64)oval(g,'#d7e8f4',u+side*9,v,6+r()*26,3+r()*5)
    }
  }
  for(const s of [-1,1])for(let i=0;i<19;i++){
    const a=x+s*(94+r()*213),b=top+39+i*21+r()*25
    oval(g,'#7192b334',a,b,21+r()*18,6+r()*8)
    for(let j=0;j<13;j++)rect(g,'#9eaec3',a+r()*57-28,b+r()*15-7,2+r()*6,2)
    // Abandoned shields with half-buried spears at the edge of the field.
    if(r()>.32)continue
    for(let j=-14;j<=13;j++)rect(g,'#816b67',a+j,b-j*s*.43,2,2)
    rect(g,'#8396b5',a+12,b-s*6,6,3)
    oval(g,'#5f657e',a,b,9,6)
    oval(g,i%2?'#8d5467':'#48628c',a,b,7,5)
    oval(g,'#e1bc91',a,b,3,2)
    oval(g,'#dfedf6',a-3,b+4,10,2)
  }
  for(const [i,c] of ['#a1bcd1','#687392','#e7b769','#ffdf95','#635a76','#788eae','#9cafc3'].entries()){
    const rad=101-i*3
    oval(g,c,x,y,rad,rad*.68)
  }
  for(let i=0;i<40;i++){
    const a=i*Math.PI/20,u=x+Math.sin(a)*89,v=y+Math.cos(a)*60
    oval(g,'#3d506b',u,v,4,3)
    oval(g,i%5?'#bacada':'#ffd967',u,v,3,2)
  }
  // Nested spearheads pointing north through the arch.
  for(let i=0;i<3;i++)for(let j=-47;j<=47;j++){
    const v=y-45+i*22+Math.abs(j)*.55
    rect(g,'#687b9a',x+j,v,1,10)
    rect(g,'#f2c574',x+j,v+2,1,5)
    rect(g,'#ffe4a8',x+j,v+2,1,2)
  }
}

const margin=380,mapW=PASS_WIDTH/2,mapH=PASS_HEIGHT/2
type View=Vec & {width:number;height:number}
let ground:{siege:boolean;explore:boolean;peace:boolean;image:HTMLCanvasElement}|undefined
function paintGround(siege:boolean,explore:boolean,peace:boolean){
  const g=canvas(mapW+margin*2,mapH+margin*2),r=random(717722)
  g.translate(margin,margin)
  rect(g,'#d3e6f0',-margin,-margin,g.canvas.width,g.canvas.height)
  // Stamp pre-rendered snowdrifts instead of re-rasterizing tens of
  // thousands of ovals when entering the pass from a save.
  const tones=['#c2dcee','#c8dfef','#daeaf4','#e0eff6','#eefaff']
  const drifts=Array.from({length:48},(_,i)=>{
    const tile=canvas(136,58),w=12+48*r(),c=tones[i%tones.length]
    oval(tile,c,64,29,w,w*(.12+r()*.28))
    oval(tile,c,64+w*.5,29-w*.14,w*.6,w*.26)
    return tile.canvas
  })
  for(let i=0;i<13800;i++)
    g.drawImage(drifts[i%drifts.length],Math.floor(r()*(mapW+200)-150),Math.floor(r()*(mapH+200)-130))
  for(let i=0;i<41000;i++){
    const x=r()*(mapW+180)-90,y=r()*(mapH+200)-100
    rect(g,i%3?'#ffffff9a':'#85aaca66',x,y,2+r()*6,1+r())
    if(i%6===0)rect(g,ice,x-4,y+2,3,1)
  }
  const lakes=[[215,1405,240,72],[565,458,196,89],[329,1851,116,61],[1057,2104,214,71],
    explore?[1340,530,120,76]:[1290,530,176,76],[2440,2177,145,53],...(siege?[]:[[3030,993,156,83]]),[3490,1686,224,78],
    [1970,1170,101,47],[2222,384,124,48],explore?[3205,2140,212,108]:[3240,2093,170,60],[1100,1120,75,34]]
  for(const [x,y,w,h] of lakes)ripple(g,x,y,w,h,r)
  const onIce=(x:number,y:number)=>lakes.some(([a,b,w,h])=>((x-a)/w)**2+((y-b)/h)**2<.95)
  const {camp,outpost,village,pen,ruins,ford,bridge,west,east,boss}=SITES
  // The supply road follows the convoy. The other approaches wind into
  // the village, while only a few tracks cross the ice from the ruins.
  const roads=[
    path(g,[...PASS_ROAD,village],r),
    ...(siege?Object.values(siegeRoads).map(points=>path(g,points,r)):[
      path(g,[village,{x:5010,y:2210},west,boss],r),
      path(g,[village,east,boss],r),
      path(g,[west,east],r),
    ]),
    path(g,[pen,WAGON_STOP,INFIRMARY],r),
    ...(explore?[lamplit(g,wildRoads.refuge,r),lamplit(g,wildRoads.landing,r)]:[]),
  ]
  const trails=[...roads,
    path(g,[outpost,ruins,ford,{x:3730,y:RIVER.ford},{x:3980,y:2810},bridge],r,true),
    path(g,[ford,{x:2950,y:2120},{x:2820,y:RIVER.bridge}],r,true),
    ...(explore?[path(g,wildRoads.chapel,r,'bell'),path(g,wildRoads.lake,r,'wolf')]:[]),
  ]
  // A small occupancy grid avoids searching every road for every tree.
  const cols=Math.ceil(mapW/16),clearance=new Set<number>()
  for(const trail of trails)for(let i=0;i<trail.length;i+=5){
    const {x,y}=trail[i]
    const id=Math.floor(x/16)+Math.floor(y/16)*cols
    for(let u=-3;u<=3;u++)for(let v=-3;v<=3;v++)
      if(u*u+v*v<13)clearance.add(id+u+v*cols)
  }
  const nearPath=(x:number,y:number)=>clearance.has(Math.floor(x/16)+Math.floor(y/16)*cols)
  const sites=(Object.keys(SITES) as PassSite[]).filter(k=>siege||!siegeSites.includes(k)).map(k=>SITES[k])
  if(explore)sites.push(...Object.values(TRAILS))
  const inField=(x:number,y:number)=>siege&&Math.abs(x-SITES.gate.x/2)<330&&
    y>SITES.gate.y/2-105&&y<SITES.line.y/2+115
  const crowded=(x:number,y:number)=>Math.abs(x-riverX)<bank+19||nearPath(x,y)||onIce(x,y)||
    inField(x,y)||
    siege&&Math.abs(x-SITES.ridge.x/2)<209&&Math.abs(y-SITES.ridge.y/2+114)<105||
    sites.some(p=>(x-p.x/2)**2+(y-p.y/2)**2<(p===boss?224:p===village?254:p===camp?162:130)**2)
  const cliffs=Array.from({length:14},(_,i)=>{
    const tile=canvas(240,240)
    crag(tile,120,198,68+28*r(),85+i*8,r)
    return tile.canvas
  })
  const cliff=(x:number,y:number)=>g.drawImage(cliffs[Math.floor(r()*cliffs.length)],Math.round(x)-120,y-198)
  for(let i=-margin;i<mapW+margin;i+=136)
    for(let j=0;j<5;j++)cliff(i+42*r(),j*78-300)
  for(let j=0;j<mapH+margin;j+=47)
    for(const i of [-58,mapW+60])cliff(i+r()*19,j)
  for(let j=0;j<4;j++)
    for(let i=-margin;i<mapW+margin;i+=130)cliff(i+32*r(),mapH+136+j*88)
  // The ancient road periodically emerges from underneath the drifting snow.
  for(const trail of roads)for(let j=35;j<trail.length-24;j+=73){
    const a=trail[j],b=trail[j+2],s=j%2?1:-1
    const x=a.x+s*9*(a.y-b.y),y=a.y+s*8*(b.x-a.x)
    if(!sites.some(v=>(x-v.x/2)**2+(y-v.y/2)**2<170**2)){
      oval(g,shadow,x+2,y,7,3)
      rect(g,'#464861',x-3,y-12,7,12)
      rect(g,'#8085a0',x-2,y-11,4,10)
      rect(g,ice,x-3,y-13,7,3)
      rect(g,'#ffdc77',x-1,y-8,2,4)
    }
  }
  for(let i=0;i<2740;i++){
    const x=r()*mapW,y=r()*mapH
    if(nearPath(x,y)||onIce(x,y)||inField(x,y))continue
    const berry=i%5===0
    for(let j=0;j<4;j++){
      const u=x+13*r(),v=y+7*r()
      oval(g,shadow,u,v,3,1)
      if(berry){
        rect(g,'#805775',u,v-5+j,1,6-j)
        rect(g,j%2?'#ce567a':'#944871',u-1,v-6+j,3,3)
      }else{
        rect(g,'#799abb',u-1,v-3,4,2)
        rect(g,ice,u-1,v-3,3,1)
      }
    }
  }
  const firs=Array.from({length:18},(_,i)=>{
    const tree=canvas(64,64)
    pine(tree,30,54,18+i*2,r)
    return tree.canvas
  })
  // Heavily wooded foothills below, exposed basalt ridges above.
  const scenery:(Vec & {rock:boolean})[]=[]
  for(let i=0;i<520;i++){
    const x=r()*mapW,y=r()*mapH
    const rock=r()<(y<1050?.47:.12)
    if(rock && i%2)continue
    for(let j=0;j<(rock?3:12);j++)scenery.push({x:x+r()*156-78,y:y+r()*86-43,rock})
  }
  for(const {x,y,rock} of scenery.sort((a,b)=>a.y-b.y)){
    if(crowded(x,y))continue
    if(rock)crag(g,x,y,25+r()*29,19+r()*29,r)
    else g.drawImage(firs[Math.floor(r()*firs.length)],Math.round(x)-30,Math.round(y)-54)
  }
  gorge(g,random(71491))
  if(explore)highlands(g,random(854))
  if(siege){
    workings(g,random(463))
    musterGround(g,random(951))
  }
  villageSquare(g,r)
  arena(g,boss.x/2,boss.y/2,r)
  fortress(g,boss.x/2,boss.y/2-129,peace)
  return g.canvas
}
export function drawPassGround(g:Brush,view:View,t:number,siege=false,explore=false,peace=false){
  if(ground?.siege!==siege||ground.explore!==explore||ground.peace!==peace)
    ground={siege,explore,peace,image:paintGround(siege,explore,peace)}
  // Clip to the camera on the native 2:1 pixel grid.
  const x=Math.floor(view.x/2),y=Math.floor(view.y/2)
  const w=Math.ceil(view.width/2)+1,h=Math.ceil(view.height/2)+1
  g.drawImage(ground.image,x+margin,y+margin,w,h,x*2,y*2,w*2,h*2)
  riverMotion(g,t,view)
}

const brass='#e89d51',sun='#ffe494',bronze='#a65839',slate='#7886a1'
function trim(g:Brush,x:number,y:number,w:number){
  rect(g,ink,x-1,y-1,w+2,5)
  rect(g,bronze,x,y,w,3)
  rect(g,brass,x,y,w,2)
  rect(g,sun,x,y,w,1)
}
export function column(g:Brush,x:number,y:number,w:number,h:number){
  rect(g,ink,x-w,y-h,2*w,h)
  rect(g,stone,x-w+2,y-h+2,w*2-4,h-4)
  rect(g,slate,x-w+2,y-h+2,3,h-4)
  rect(g,'#363750',x+w-5,y-h+1,4,h-2)
  for(let j=8;j<h-8;j+=8){
    rect(g,'#313552',x-w+1,y-j,w*2-2,1)
    rect(g,slate,x-w+2,y-j+1,w-2,1)
  }
  trim(g,x-w-1,y-6,w*2+2)
  trim(g,x-w-1,y-h+3,w*2+2)
}
function arch(g:Brush,x:number,y:number,w:number,h:number,lit:string){
  for(let i=-w;i<=w;i++){
    const a=h-Math.abs(i)*.78,d=Math.abs(i)/w
    rect(g,ink,x+i,y-a,1,a)
    if(d<.96)rect(g,brass,x+i,y-a+2,1,a-2)
    if(d<.76)rect(g,ink,x+i,y-a+5,1,a-5)
    if(d<.54)rect(g,lit,x+i,y-a+9,1,a-9)
  }
}
export function spire(g:Brush,x:number,y:number,w:number,h:number){
  column(g,x,y,w,h)
  const roof=y-h
  for(let i=-w-3;i<=w+3;i++){
    const d=w+3-Math.abs(i)
    rect(g,ink,x+i,roof-d*1.7-2,1,d*1.7+3)
    rect(g,i>0?'#304470':'#4a7099',x+i,roof-d*1.7,1,d*1.7)
    if(i<w*.33)rect(g,i<0?ice:'#bcd8ec',x+i,roof-d*1.7,1,1+d*.4)
  }
  rect(g,brass,x-1,roof-2*w-10,2,10)
  rect(g,sun,x-2,roof-2*w-11,4,4)
  for(let d=15;d<h-18;d+=19){
    rect(g,ink,x-4,roof+d,8,13)
    rect(g,'#f26332',x-3,roof+d+2,6,9)
    rect(g,sun,x-2,roof+d+4,4,7)
    rect(g,ink,x,roof+d+2,1,9)
  }
}

function fortress(g:Brush,x:number,y:number,peace:boolean){
  oval(g,shadow,x,y,188,24)
  spire(g,x,y-17,24,103)
  for(const i of [-1,1]){
    spire(g,x+i*57,y-10,21,89)
    spire(g,x+i*142,y-8,17,64)
  }
  column(g,x,y,123,51)
  for(let i=-7;i<=7;i++){
    rect(g,ink,x+i*16-5,y-55,12,7)
    rect(g,ice,x+i*16-5,y-56,11,3)
    rect(g,ink,x+i*16-4,y-36,8,22)
    rect(g,'#fa6731',x+i*16-2,y-35,4,20)
    rect(g,sun,x+i*16-2,y-32,3,14)
  }
  for(const i of [-1,1]){
    spire(g,x+i*102,y+4,16,57)
    spire(g,x+i*42,y+6,13,69)
    for(const j of [61,78]){
      const u=x+i*j
      rect(g,ink,u-5,y-46,11,42)
      rect(g,peace?'#226ed1':'#8a2843',u-4,y-45,9,38)
      for(let k=-4;k<=4;k++)rect(g,sun,u+k,y-31+Math.abs(k),1,10-2*Math.abs(k))
    }
  }
  arch(g,x,y+2,32,74,peace?'#2462c9':'#a4312f')
  arch(g,x,y+2,19,49,peace?'#64f5ff':'#ff7c2b')
  glow(g,x,y-12,40,peace?'#68fff1de':'#ff792bde')
  for(let i=0;i<4;i++){
    const w=36+i*4
    rect(g,ink,x-w,y+2+i*3,w*2,3)
    rect(g,slate,x-w,y+2+i*3,w*2,2)
  }
}

// Draw at the foot of the gate, in a 150 × 135 world-pixel footprint.
export function drawGate(g:Brush,time:number){
  g.save()
  g.scale(2,2)
  oval(g,shadow,1,0,36,6)
  arch(g,0,0,23,58,'#254474')
  for(const side of [-1,1]){
    const x=side*23
    column(g,x,0,8,39)
    for(let j=0;j<4;j++)rect(g,ice,x-8+j*4,-39,4,2+j%2)
    rect(g,ink,x-3,-33,6,23)
    rect(g,'#21c6e4',x-1,-31,2,18)
    rect(g,'#ecfff9',x-1,-27,2,6)
    brazier(g,x,-39,time)
    for(let k=0;k<6;k++){
      const y=(time*14+k*7+side*4)%34
      rect(g,'#89f7ff',side*(2+Math.sin(k)*7),-y,1,2)
    }
    for(let k=0;k<18;k++)
      rect(g,ice,side*(k+1),-58+k*.78,1,2)
  }
  for(let i=-5;i<=5;i++){
    rect(g,ink,i,-64+Math.abs(i),1,13-2*Math.abs(i))
    if(Math.abs(i)<5)rect(g,'#38d2ed',i,-62+Math.abs(i),1,9-2*Math.abs(i))
  }
  glow(g,0,-56,14,'#6ef8ffee')
  rect(g,'#e3ffff',-1,-60,3,5)
  glow(g,0,-11,29,'#47f9ffe3')
  for(let i=0;i<4;i++)
    rect(g,'#a1ffff',-11,-i*2,22,1)
  g.restore()
}

export function forgeWorker(g:Brush,t:number){
  for(let i=0;i<4;i++)rect(g,ink,-9+i*2,-7+i,19-i*4,1)
  rect(g,ink,-5,-4,10,4)
  rect(g,ink,-8,-2,16,2)
  rect(g,'#afc1ce',-8,-6,16,1)
  rect(g,slate,-4,-4,6,3)
  rect(g,'#ffa94a',-4,-8,7,2)
  g.save()
  g.translate(-15,0)
  person(g,'smith','work',Math.floor(t*8))
  g.restore()
}

// The same illuminated core and masonry as the northern fortress.
export function drawPassForge(g:Brush,t:number){
  g.save()
  g.scale(2,2)
  oval(g,shadow,0,0,37,8)
  for(const side of [-1,1]){
    const x=24*side
    column(g,x,-12,7,38)
    brazier(g,x,-50,t)
    for(let i=0;i<5;i++){
      const q=(t*.54+i/5)%1
      oval(g,'#64527175',x+q*10,-58-q*10,2+q*3,2)
    }
  }
  column(g,0,0,32,31)
  for(const side of [-1,1]){
    const x=side*23
    for(let i=-1;i<=1;i++){
      rect(g,ink,x+i*4-2,-22,4,14)
      rect(g,'#f0572d',x+i*4-1,-21,2,12)
      rect(g,sun,x+i*4-1,-18,2,9)
    }
  }
  arch(g,0,-1,18,45,'#e65630')
  for(let i=-9;i<=9;i++){
    const h=12-Math.abs(i)*1.3
    rect(g,ink,i,-44-h,1,2*h)
    if(h>2)rect(g,i<0?sun:brass,i,-42-h,1,2*h-4)
    if(h>4)rect(g,i<0?'#ffad30':'#ed572d',i,-40-h,1,2*h-8)
  }
  rect(g,'#fff9a9',-1,-49,3,10)
  glow(g,0,-44,19,'#ff8416ad')
  brazier(g,0,-5,t)
  glow(g,0,-11,21,'#ffbd39af')
  g.translate(0,2)
  forgeWorker(g,t)
  g.restore()
}

export function cabin(g:Brush,x:number,y:number,t:number,lit:boolean,roof:string){
  oval(g,shadow,x+2,y+1,37,9)
  const wall=lit?'#bb6a49':'#656582',glass=lit?sun:'#aab9d7'
  rect(g,ink,x-28,y-32,56,32)
  rect(g,wall,x-26,y-30,52,28)
  for(let i=0;i<6;i++)
    rect(g,'#372a4666',x-26,y-27+i*5,52,1)
  for(const i of [-1,1]){
    const a=x+17*i
    rect(g,ink,a-6,y-19,12,13)
    rect(g,glass,a-5,y-18,10,10)
    rect(g,ink,a-1,y-18,2,10)
    rect(g,ink,a-5,y-14,10,1)
    rect(g,ice,a-6,y-7,12,2)
    if(lit)glow(g,a,y-13,16,'#ff994e8f')
  }
  rect(g,ink,x-7,y-18,14,18)
  rect(g,'#854342',x-5,y-16,10,15)
  rect(g,brass,x+2,y-8,2,2)
  rect(g,ink,x+16,y-51,9,22)
  rect(g,bronze,x+17,y-50,7,18)
  rect(g,ice,x+15,y-52,11,3)
  if(lit)for(let i=0;i<6;i++){
    const q=(t*.41+i/6)%1
    oval(g,'#ffffff77',x+20+q*11+Math.sin(q*8),y-52-q*20,2+q*3,2+q*2)
  }
  for(let i=-32;i<=32;i++){
    const h=24-Math.abs(i)*.64
    rect(g,ink,x+i,y-27-h,1,h+3)
    rect(g,roof,x+i,y-25-h,1,h)
    rect(g,'#b3d6ed',x+i,y-27-h,1,h*.25+2)
    rect(g,ice,x+i,y-27-h,1,h*.16+2)
    if(i%5===0)rect(g,'#f4c19a66',x+i,y-22-h*.72,1,h*.58)
  }
  trim(g,x-31,y-26,62)
}

export function flag(g:Brush,x:number,y:number,t:number,held:boolean){
  rect(g,ink,x-1,y-39,3,41)
  rect(g,brass,x,y-39,1,38)
  rect(g,sun,x-2,y-42,5,4)
  for(let i=0;i<26;i++){
    const n=y-36+Math.round(Math.sin(t*3-i*.27)*2)
    const d=Math.abs(i-22)*.75
    rect(g,ink,x+i,n,1,Math.min(18,d+14))
    rect(g,held?'#3269f7':'#b03750',x+i,n+1,1,Math.min(15,d+11))
    rect(g,held?'#9df4ff':'#ff9c6e',x+i,n+1,1,2)
    const k=5-Math.abs(i-10)
    if(k>0)rect(g,sun,x+i,n+9-k,1,k*2)
  }
}

export function camp(g:Brush,t:number){
  g.save()
  g.translate(-59,-19)
  g.scale(.5,.5)
  drawGate(g,t)
  g.restore()
  cabin(g,-120,54,t,true,'#244878')
  flag(g,-86,57,t,true)
  oval(g,shadow,-54,61,13,5)
  for(let i=0;i<12;i++){
    const a=i*Math.PI/6
    oval(g,stone,-54+10*Math.cos(a),60+4*Math.sin(a),3,2)
  }
  g.save()
  g.translate(-54,59)
  g.scale(1.7,1.7)
  brazier(g,0,0,t)
  g.restore()
  for(let i=0;i<6;i++){
    const x=51+7*i,y=48-i*4
    rect(g,ink,x,y-13,7,15)
    rect(g,'#ae6e46',x+1,y-13,4,13)
    rect(g,ice,x,y-14,6,3)
    rect(g,ink,x,y-8,7,3)
  }
}

export function habitation(g:Brush,outpost:boolean,t:number,held:boolean){
  if(outpost){
    oval(g,shadow,2,-3,55,9)
    for(const i of [-1,1]){
      spire(g,i*28,-4,13,39)
      brazier(g,i*44,-4,t,held)
    }
    arch(g,0,-2,19,44,held?'#ff963d':'#35304c')
  }else{
    for(const side of [-1,1])cabin(g,side*62,-17,t,held,held?'#bf4540':'#6d445b')
    cabin(g,0,0,t,held,held?'#bb4937':'#6d445b')
    if(held){
      for(const i of [-1,1]){
        g.save()
        g.translate(i*50,-8)
        g.scale(-i,1)
        forgeWorker(g,t+i*.25)
        g.restore()
      }
      rect(g,ink,-7,-42,14,12)
      rect(g,sun,-6,-40,12,2)
      rect(g,brass,-4,-38,8,1)
      rect(g,brass,-2,-37,4,3)
      rect(g,sun,-5,-34,10,2)
    }
  }
  flag(g,-19,-31,t,held)
}

export function tower(g:Brush,t:number,hp:number,hurt:number){
  oval(g,shadow,4,1,37,9)
  if(!hp){
    for(let i=0;i<40;i++){
      const x=28*Math.cos(i*5.2)*(i%5+1)/5,y=7*Math.sin(i*.7)
      rect(g,ink,x-6,y-4,12,8)
      rect(g,i%3?stone:slate,x-5,y-4,10,6)
      rect(g,i%4?ice:brass,x-5,y-5,10,2)
    }
    brazier(g,0,-5,t)
    return
  }
  column(g,0,0,22,13)
  column(g,0,-9,15,40)
  for(let j=0;j<3;j++){
    const y=j*8-40
    rect(g,ink,-5,y,10,7)
    rect(g,'#e94f45',-3,y+1,6,5)
    rect(g,sun,-1,y+2,2,3)
  }
  column(g,0,-44,18,10)
  for(const i of [-1,1]){
    rect(g,ink,i*15-3,-66,6,17)
    rect(g,bronze,i*15-2,-64,4,12)
    brazier(g,i*15,-66,t)
  }
  const y=-65+2*Math.sin(t*3)
  glow(g,0,y,35,hurt?'#ffffdb':'#ff5654cf')
  for(let i=-9;i<=9;i++){
    const h=15-1.45*Math.abs(i)
    rect(g,ink,i,y-h,1,h*2)
    if(h>2)rect(g,i<0?'#ff8842':'#cc2842',i,y-h+2,1,h*2-4)
    if(h>6)rect(g,i<0?'#fff9a7':'#ffbf35',i,y-h+6,1,h*2-12)
  }
}
