import { BANK, CROSSINGS, crossingWidth } from '../game/atlas'
import { wayside } from '../game/crossing'
import { landmarks, original, type Landmark } from '../game/landscape'
import { MID, TILT, type Frame, type Vec } from '../game/model'
import { visibility } from '../game/vision'
import { canvas, oval, random, rect, type Brush } from './art'
import { region, type Region } from './regions'

const sheets=new Map<string,HTMLCanvasElement>()
function sprite(key:string,w:number,h:number,paint:(g:Brush)=>void){
  let sheet=sheets.get(key)
  if(!sheet){
    const g=canvas(w,h)
    paint(g)
    sheet=g.canvas
    sheets.set(key,sheet)
  }
  return sheet
}
const leaves={
  vale:['#183f39','#205c38','#328139','#60a934','#a4d441','#deef72'],
  orchard:['#612f50','#983c58','#d45772','#f58692','#ffc3ac','#fff2cc'],
  badlands:['#563433','#833732','#b44c22','#ea7728','#ffb62f','#ffe470'],
  copper:['#572435','#8b3431','#c04e23','#ee9026','#ffd539','#fff698'],
  taiga:['#172d48','#21455a','#206965','#438a84','#99d0d4','#e6ffff'],
  fen:['#1a2842','#0f464c','#126260','#159579','#49da9a','#c0ffbf'],
}
function tree(g:Brush,kind:Region,id:number){
  const r=random(id*89+512),c=leaves[kind],pine=kind==='taiga'||kind==='vale'&&id===1
  g.translate(30,75)
  oval(g,'#21172959',-4,-1,19,5)
  for(const s of [-1,1]){
    for(let i=0;i<12;i++){
      const x=s*i,lift=Math.round(i*i*.08)
      rect(g,'#342032',x,-11+lift,2,14-lift*.9)
      rect(g,i%5?'#764332':'#a05430',x,-11+lift,1,11-lift*.85)
    }
    for(let j=0;j<14;j++)rect(g,'#462538',s*j-1,-22-j*.65,4,6)
  }
  rect(g,'#432337',-6,-41,12,41)
  rect(g,'#6c352a',-4,-34,5,35)
  rect(g,'#9c5831',0,-26,5,27)
  rect(g,'#eea650',4,-18,1,13)
  rect(g,'#562331',2,-19,1,9)
  for(let j=0;j<8;j++)rect(g,c[j%3+1],r()*22-10,r()*6-4,2,2)
  if(pine){
    for(let i=0;i<5;i++){
      const w=23-i*3.8,y=-19-9*i
      for(let x=-w;x<w;x++){
        const k=1-Math.abs(x/w),edge=y-k*12+r()*3
        rect(g,c[0],x,edge-6,1,9)
        rect(g,c[1],x,edge-7,1,7)
        rect(g,x>1?c[3]:c[2],x,edge-10,1,6+r()*3)
        if(x>-w*.5||r()>.68)rect(g,c[4],x,edge-10,1,4+r()*2)
        if(x>0&&r()<.68)rect(g,c[5],x,edge-10,1,2+r()*2)
      }
    }
    return
  }
  // Dark skirt, then boughs which catch sunlight from the upper right.
  const head=(x:number,y:number,w:number,tone:number)=>{
    oval(g,c[tone],x,y,w,w*.79)
    for(let i=0;i<15;i++){
      const a=i*2.4,u=x+w*.81*Math.cos(a),v=y+w*.57*Math.sin(a)
      oval(g,c[tone],u,v,2+r()*3,2+r()*3)
    }
    oval(g,c[tone+1],x+1,y-2,w*.94,w*.7)
    for(let i=0;i<19;i++){
      const u=r()*2-1,v=(r()-.73)*Math.sqrt(1-u*u)
      const a=x+1+u*w,b=y-2+v*w
      rect(g,c[tone+(v<.18*u?2:1)],a-1,b,2+r()*4,2+r()*3)
      if(v<-.3&&r()<.75)rect(g,c[tone+3],a,b-1,3,2)
    }
  }
  head(0,-32,17,0)
  head(-15,-31,9,0)
  head(14,-31,10,1)
  head(-12,-44,12,1)
  head(10,-48,13,1)
  head(-2,-43,10,1)
  head(id%2?3:-2,-55,12,2)
  if(kind==='fen')for(let i=0;i<14;i++){
    const x=r()*42-21,n=6+r()*14
    rect(g,c[2],x,-33,1,n)
    rect(g,c[4],x,-34+n,1,2)
  }
}
function bluff(g:Brush,kind:Region,id:number){
  const warm=kind==='badlands'||kind==='copper',snow=kind==='taiga'
  const c=warm?['#49283c','#713744','#9b4236','#bb5839','#df7a43','#ffb062','#ffdf96']:
    ['#2d2842','#383454','#4e5066','#6b687b','#958896','#b9a9a2','#eedac2']
  const r=random(id*153+641)
  g.translate(42,83)
  oval(g,'#26304370',-4,-1,37,12)
  // Each taper is a separate column with a shadow face, fault and lit edge.
  function spire(cx:number,cy:number,w:number,h:number){
    const dx=Math.round((r()-.4)*w*.75),flat=warm?.26:.03
    for(let j=0;j<h;j++){
      const t=j/h,s=Math.floor(j/(4+id%3)),crack=Math.sin(s*1.54+cx)
      const a=cx+dx*(1-t),edge=w*(flat+(1-flat)*Math.pow(t,.89))*(.97+crack*.08)
      const left=Math.round(a-edge),right=Math.round(a+edge),y=cy+j-h
      const cut=Math.round(a+edge*(.13+.2*Math.sin(j*.17)+.08*crack))
      const dark=t>.91||crack<-.93&&t>.55?1:0
      rect(g,c[0],left-1,y,right-left+3,2)
      rect(g,c[2-dark],left,y,cut-left,1)
      rect(g,c[1],left+edge*.2,y,edge*(.27+.21*crack),1)
      rect(g,c[4-dark],cut,y,right-cut,1)
      rect(g,c[3-dark],cut+edge*.14,y,edge*(.25+.16*crack),1)
      rect(g,c[5-dark],right-1-Math.max(0,crack*edge*.22),y,2+Math.max(0,crack*edge*.22),1)
      if(t<.06||snow&&t<.19+crack*.045){
        rect(g,snow?'#99bad6':c[4],left,y,cut-left,1)
        rect(g,snow?'#eeffff':c[6],cut-1,y,right-cut+2,1)
      }
      if(r()<.35)rect(g,c[1],left+r()*edge,y,1+r()*3,1)
      if(r()<.42)rect(g,c[5],cut+r()*edge*.4,y,2+r()*2,1)
    }
  }
  spire(-15,-4,15,29+r()*24)
  spire(12,-4,18,38+r()*20)
  spire(-3,3,23,58+r()*20)
  spire(-19,6,11,14+r()*17)
  spire(16,6,13,19+r()*15)
  for(let i=0;i<51;i++){
    const x=r()*64-32,y=11-x*x*.01-r()*7,w=1+r()*5
    rect(g,c[0],x-2,y,w+1,3)
    rect(g,c[3],x-1,y-1,w,2)
    rect(g,c[5],x+w-3,y-1,2,1)
    if(i%6===0)rect(g,leaves[kind][3],x,y+2,2,2)
  }
}

const grove=new WeakMap<Landmark,HTMLCanvasElement>()
function art(o:Landmark){
  let picture=grove.get(o)
  if(!picture){
    const kind=region(o.x,o.y),v=o.id%5
    picture=o.kind==='tree'?sprite('oak'+kind+v,60,84,g=>tree(g,kind,v)):
      sprite('crag'+kind+v,84,100,g=>bluff(g,kind,v))
    grove.set(o,picture)
  }
  return picture
}
function pine(){
  return sprite('pine'+BANK,BANK+66,48,g=>{
    const w=g.canvas.width,r=random(43)
    oval(g,'#16243973',w/2-3,28,w*.46,7)
    for(const d of [-1,1])for(let i=0;i<13;i++){
      rect(g,'#52303b',11-i*.66,21+i*d,5,4)
      rect(g,'#916040',12-i*.66,21+i*d,2,2)
      rect(g,'#442e38',w-24+i,21+i*d,3,2)
    }
    for(let x=9;x<w-5;x++){
      const h=8-3*x/w
      rect(g,'#382132',x,24-h,1,2*h+2)
      rect(g,'#8a5130',x,25-h,1,2*h-2)
      rect(g,'#be7837',x,26-h,1,h)
      rect(g,'#ffcd71',x,25-h,1,r()*2)
      if(r()<.27)rect(g,'#64332c',x,23+h*.5,4,1)
    }
    for(let i=0;i<34;i++){
      const x=r()*(w-30)+12
      rect(g,i%4?'#d69857':'#fadd92',x,21+r()*4,1+r()*5,1)
    }
    for(let i=0;i<18;i++){
      const x=i<7?7+r()*15:w-3-r()*19,y=i%2?16-r()*4:30+r()*4
      oval(g,'#224834',x,y,4,3)
      rect(g,'#5c963c',x-2,y-3,5,3)
      rect(g,'#b1d955',x,y-3,2,1)
    }
  })
}
function capstan(broken:boolean,beat:number){
  return sprite('wheel'+broken+beat,36,48,g=>{
    const dark='#321f30',sun='#ffcd68'
    oval(g,'#28223577',16,41,14,4)
    rect(g,dark,15,3,4,38)
    rect(g,'#e29746',16,4,2,34)
    rect(g,sun,15,2,4,4)
    for(let i=0;i<=14;i++){
      const y=6+Math.sin(i*.33+beat*1.5)*1.6
      rect(g,dark,18+i,y,1,12-i*.36)
      rect(g,broken?'#27938f':'#c23834',18+i,y+1,1,10-i*.36)
      rect(g,sun,18+i,y+1,1,1)
    }
    rect(g,dark,5,32,24,10)
    rect(g,'#844732',6,33,22,7)
    rect(g,sun,6,33,22,2)
    for(const [i,c] of [dark,'#9d4c2c',sun,dark].entries())oval(g,c,16,30,10-i,10-i)
    for(let j=0;j<8;j++){
      const a=j*Math.PI/4+beat*.24
      for(let d=1;d<9;d++)rect(g,j%2?'#bb6937':sun,15+Math.cos(a)*d,29+Math.sin(a)*d,2,2)
    }
    oval(g,dark,16,30,4,4)
    oval(g,broken?'#70ebc7':'#ff433a',16,30,3,3)
    rect(g,'#fff5bf',16,28,2,2)
  })
}

function stall(visits:number,beat:number,meal:boolean){
  return sprite('inn'+Math.min(3,visits)+beat+meal,76,60,g=>{
    const dark='#382034',r=random(71)
    oval(g,'#43253f66',34,50,32,8)
    rect(g,dark,13,22,47,26)
    rect(g,'#713335',16,23,39,16)
    for(const x of [14,55]){
      rect(g,'#e6a453',x,20,3,29)
      rect(g,'#ffe596',x,20,1,29)
    }
    for(let j=0;j<7;j++){
      const x=8+j*8,c=j%2?'#ffe3a1':'#cc3848'
      rect(g,dark,x-1,13,10,17)
      rect(g,c,x,14,8,14)
      rect(g,j%2?'#fffae3':'#fa7850',x,16,8,6)
      rect(g,j%2?'#e69457':'#942541',x,25,8,3)
      rect(g,c,x+2,28,4,2)
    }
    rect(g,dark,17,11,39,3)
    rect(g,'#ffce68',18,11,37,1)
    const x=32+beat*2
    rect(g,'#4289b1',x,34,10,9)
    rect(g,'#f6a866',x+1,31,8,6)
    rect(g,'#e69035',x,29,10,3)
    rect(g,dark,x+2,33,1,2)
    rect(g,dark,x+6,33,1,2)
    rect(g,dark,12,40,48,11)
    rect(g,'#bc6031',13,41,46,8)
    rect(g,'#ffc370',12,41,48,2)
    if(meal)for(let i=0;i<23;i++)oval(g,i%3?'#ffc22e':'#ef5140',15+r()*41,39-r()*2,2,2)
    for(let i=1;i<Math.min(visits,3);i++){
      const u=i===1?3:56
      rect(g,dark,u,43,14,11)
      rect(g,'#b87335',u+1,44,12,9)
      rect(g,'#fdd893',u+1,44,12,2)
      for(let k=0;k<6;k++)rect(g,'#ffb933',u+r()*10,39+r()*4,4,4)
    }
  })
}

type Place=(img:HTMLCanvasElement,x:number,y:number,size:number,anchor:number,tint?:number,alpha?:number,angle?:number)=>void
export function drawRoadLandmarks(f:Frame,hero:Vec,ox:number,oy:number,z:number,w:number,h:number,clock:number,reduced:boolean,place:Place){
  const road=f.basin!.journey!.road!,x=(p:number)=>ox+p*z,y=(p:number)=>oy+p*TILT*z
  const beat=reduced?0:Math.floor(clock/18)%3
  const near=(o:Vec)=>x(o.x)>-115*z&&x(o.x)<w+115*z&&y(o.y)>-42*z&&y(o.y)<h+230*z
  const draw=(o:Landmark,tilt=0,alpha=1)=>{
    const bark=o.kind==='tree',s=o.r/(bark?8.2:29)
    const covered=Math.abs(o.x-hero.x)<(bark?22:29)*s&&hero.y<o.y&&y(o.y)-y(hero.y)<(bark?75:83)*s*z
    place(art(o),x(o.x),y(o.y),s,bark?75/84:.83,0xffffff,alpha*(covered?.48:1),tilt)
  }
  for(const o of landmarks().filter(near).sort((a,b)=>a.y-b.y))draw(o)
  for(const t of road.felled){
    const o=original(t.id)
    if(!o||!near(o))continue
    const age=f.tick-t.at
    const stump=sprite('stump',26,20,g=>{
      oval(g,'#422238',12,15,10,3)
      rect(g,'#593136',5,7,15,9)
      rect(g,'#aa5d31',10,6,9,9)
      oval(g,'#ffda87',12,6,8,4)
      oval(g,'#aa643f',12,6,5,2)
      rect(g,'#ffca58',10,5,4,2)
    })
    place(stump,x(o.x),y(o.y),o.r/8.2,.75)
    if(age<45&&!reduced)draw(o,Math.sign(Math.cos(t.dir))*1.51*Math.min(1,(age/34)**2),Math.min(1,(45-age)/13))
  }
  const mid=x(MID.x)
  if(mid<-340*z||mid>w+340*z)return
  if(road.log!==undefined)place(pine(),mid,y(road.log),2,.5)
  for(const cross of CROSSINGS){
    if(crossingWidth(cross)!==64)continue
    const broken=!!f.basin!.journey!.walking?.breaches.some(p=>p.y===cross)
    for(const side of [-1,1])place(capstan(broken,beat),mid+side*(BANK+29)*z,y(cross-58),1.65,.83)
  }
  for(const s of road.stops){
    if(!visibility(f,0,{x:MID.x,y:s.y}))continue
    const shop=wayside(s.y)
    const build=reduced?1:Math.min(1,.35+(f.tick-s.at)/29)
    place(stall(s.visits,beat,s.meal),x(shop.x),y(shop.y),1.7*(s.visits===1?build:1),.82)
    if(s.visits>2)place(stall(2,2-beat,false),mid-(BANK+85)*z,y(shop.y),1.45*(s.visits===3?build:1),.82)
  }
}
