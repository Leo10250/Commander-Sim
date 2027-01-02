import type { StarAge } from '../game/starAge'
import { bridge, field, lamps, river } from '../game/streetMap'
import { canvas, oval, random, rect, type Brush } from './art'
import { roads, streetBase } from './streetLand'
import { crop as art } from './moonArt'
import { hasSite, workSites } from '../game/starStreet'

const {sin,cos,round,abs,PI,floor}=Math
const gold='#da9640',sun='#ffda77',ivory='#fff5d6'
const {x:bx,y:by,halfLength:bw}=bridge
const plaza={x:493,y:350}
const garden={x:425,y:400}
const watch={x:654,y:362}
const {x:fx,y:fy,w:fw,d:fd}=field
const pave=(v:StarAge)=>v.era===2?3:v.coreBy?2:v.mentorBy||v.tech.includes('bell')?1:0
const span=(v:StarAge)=>v.era===2?2:v.tech.includes('seal')?1:0
const water=(v:StarAge)=>v.tech.includes('flow')
const crop=(v:StarAge)=>!v.tech.includes('leaf')?0:v.era===2||v.live&&v.plan==='garden'?2:1

// Leave timers and pulse counts out of the terrain key: water and research
// animate on a separate pass, and a change of route needn't repaint the road.
export function growthKey(v:StarAge):string{
  return [pave(v),span(v),crop(v),...workSites.map(s=>Number(hasSite(v,s.kind))),Number(hasSite(v,'farm')),Number(water(v)),Number(!!art('paving',0)),Number(!!art('river',0))].join('/')
}

function tracks(x:number,y:number){
  const worn=roads(x,y)+6+sin(x*.081+y*.11)*2
  return Math.min(worn,Math.hypot((x-plaza.x)*.54,y-plaza.y)-32)
}
// Take individual stones from inside the atlas. A lane ends between pavers,
// never halfway across a repeated texture. Keep each row in the same space
// all the way across the bridge so the approaches line up with the deck.
const cobbles=[
  [3,2,47,24],[55,3,49,24],[109,3,57,24],[172,2,47,24],
  [26,30,39,23],[71,30,36,23],[114,30,33,23],[158,31,42,23],
  [3,59,54,27],[62,60,48,26],[112,59,27,27],[146,59,52,27],
]
const marble=Array.from({length:36},(_,i)=>[
  Math.floor(i/6)%2?20+Math.round(i%6*52.4):Math.round(i%6*52.4),
  Math.round(Math.floor(i/6)*51),52,50,
])
const samples=new Map<string,HTMLCanvasElement[]>()
function pavers(tile:HTMLCanvasElement,royal:boolean){
  const key=royal?'ivory':'sandstone'
  let sheets=samples.get(key)
  if(sheets)return sheets
  sheets=(royal?marble:cobbles).map(([x,y,w,h])=>{
    const b=canvas(48,30)
    b.beginPath()
    b.roundRect(0,0,48,30,royal?4:9)
    b.fillStyle=royal?'#856e61':'#724631'
    b.fill()
    b.beginPath()
    b.roundRect(1,0,46,27,royal?4:8)
    b.clip()
    b.drawImage(tile,x+1,y+1,w-2,h-2,1,0,46,27)
    if(royal)rect(b,'#7e82a51a',0,0,48,30)
    rect(b,'#fffadc8a',2,0,42,2)
    rect(b,'#ab602930',2,24,43,3)
    return b.canvas
  })
  samples.set(key,sheets)
  return sheets
}

function streets(g:Brush,v:StarAge){
  const stage=pave(v),royal=stage===3
  const tile=art('paving',royal?1:0),medallion=art('paving',royal?3:2)
  if(!tile||!medallion)return
  const stones=pavers(tile,royal)
  const sites=workSites.filter(s=>hasSite(v,s.kind)),farm=hasSite(v,'farm')
  const stoneDeck=span(v)>0
  if(!stage&&!farm&&!sites.length)return
  const sh=royal?6.8:5.7
  function distance(x:number,y:number){
    let branch=100
    for(const site of sites)if(y>=site.y-5&&y<248){
      branch=Math.min(branch,abs(x-site.x)-9)
      if(site.kind==='shrine'&&x>site.x-6&&x<396)branch=Math.min(branch,abs(y-240)-9)
    }
    if(farm&&x>=316&&x<=389)branch=Math.min(branch,abs(y-488)-8)
    if(!stage)return branch
    if(abs(x-bx)<bw+19)return abs(y-by)-22
    return Math.min(roads(x,y),branch)
  }
  // A mottled bed of packed earth under the stone breaks up the seam
  // against the grass. Thin side streets share the same footprint.
  const grit=random(611)
  const bed=royal?['#b59371','#bba382','#c6aa86','#d3bb95']:['#a17246','#bb8d57','#d6a76a','#dfb675']
  g.save()
  for(let y=106;y<606;y+=2){
    const bank=river(y)
    for(let x=85;x<1000;x+=2){
      if(x>bank.left-4&&x<bank.right+4||abs(x-bx)<bw+6)continue
      const d=distance(x,y)
      if(d>10||d<-11)continue
      const grain=grit()
      const edge=d+sin(x*.17+y*.16)*1.6+sin(y*.53-x*.39)+grain*3
      if(edge>8)continue
      g.globalAlpha=Math.min(.95,(8-edge)/10)
      rect(g,bed[floor(grain*4)],x,y,2,2)
    }
  }
  g.restore()
  if(!stage)return
  // Keep each row stable as individual side roads open up.
  for(let row=-42;row<=44;row++){
    const y=by+row*sh,bank=river(y)
    const sizes=random(712+row*27361)
    let cursor=85+(row%2)*5
    while(cursor<1000){
      const w=royal?9+floor(sizes()*6):7+floor(sizes()*7)
      const x=cursor+w/2
      cursor+=w
      const mouth=abs(x-bx)<bw+19
      const deck=abs(x-bx)<bw+5
      if(deck&&(!stoneDeck||abs(y-by)>21))continue
      if(!deck&&x>bank.left-5&&x<bank.right+5)continue
      const d=distance(x,y)
      if(d>5)continue
      const rand=random(cursor*149893+row*11937)
      const verge=stage===1?3:royal?1:2
      const margin=d+verge+(rand()-.5)*4+sin(x*.07+y*.04)*1.4
      const edge=!mouth&&margin>-4
      const worn=stage===1&&!mouth&&rand()<(d<-10?.10:.19)
      if(!mouth&&(margin>0||worn)){
        if(margin<3&&!worn){
          for(let j=0;j<4;j++){
            const sx=x+(rand()-.5)*w,sy=y+(rand()-.5)*sh
            rect(g,'#73553375',sx,sy,2,1.5)
            rect(g,royal?'#e3d1a0':'#d7a466',sx,sy-.3,1.6,.9)
          }
        }
        continue
      }
      const stone=stones[floor(rand()*stones.length)]
      const inset=edge ? .55+rand()*1.65 : 0
      const l=x-w/2+inset,top=y-sh/2+(edge?(rand()-.5)*1.35:0)
      if(edge)oval(g,'#83603768',x,y+1,w*.56,sh*.58)
      g.drawImage(stone,l,top,w+.45-2*inset,sh+.32-inset*.45)
      if(edge&&rand()<.62){
        const u=x+rand()*w*.66-w*.33,t=top+sh
        rect(g,'#485934',u,t-1,2,1.5)
        rect(g,'#7c9d43',u-1,t-2,1.4,2.3)
        rect(g,'#b6bf59',u+1,t-1.5,1.6,1.3)
      }
    }
  }
  if(stage>=2){
    oval(g,'#56412b6b',plaza.x,plaza.y+2,77,42)
    g.drawImage(medallion,plaza.x-76,plaza.y-41,152,82)
  }
}

function crossing(g:Brush,stage:number){
  const rear=art('river',stage),deck=art('river',3+stage)
  if(!rear||!deck)return
  const w=136,x=bx-w/2
  const h=w*rear.height/rear.width
  // The whole walkable strip belongs below people's feet.
  if(!stage)g.drawImage(deck,x,by-21,w,45)
  g.drawImage(rear,x,by-20-h,w,h)
}

// The source is the river. The canal follows the southern verge, with
// recessed, walkable glass at the road crossings instead of a second river.
const inlet=river(392).left
const channelY=(x:number)=>393+sin((x-400)*.041)*5
function canal(g:Brush){
  // One continuous silver-lined trough, with shallow flumes for the outlets.
  const path=new Path2D()
  path.moveTo(garden.x,channelY(garden.x))
  for(let x=garden.x+1;x<=inlet;x++)path.lineTo(x,channelY(x))
  for(const [x,y] of [[watch.x,watch.y],[fx,fy-fd],[garden.x,garden.y]]){
    path.moveTo(x,channelY(x))
    path.lineTo(x,y)
  }
  g.save()
  g.lineCap='round'
  g.lineJoin='round'
  for(const [w,c,dy] of [[13,'#2215295c',2],[12,'#452d46',1],[11,'#b5753d',.5],
    [10,'#fff1bd',0],[8,'#387098',0],[6,'#167fb2',.5],[4,'#35c7dc',.8],[1,'#affffa',1.8]] as const){
    g.save()
    g.translate(0,dy)
    g.lineWidth=w
    g.strokeStyle=c
    g.stroke(path)
    g.restore()
  }
  for(let x=garden.x+14;x<inlet;x+=6){
    const y=channelY(x)
    if(x>440&&x<483||x>688&&x<715){
      g.fillStyle='#dbffff6e'
      g.fillRect(x-3,y-5,6,11)
      g.fillStyle='#ad6933'
      g.fillRect(x-3,y-6,1,13)
      g.fillStyle='#fff2a6'
      g.fillRect(x-2,y-6,.5,13)
    }else for(const d of [-1,1]){
      const a=y+d*5
      g.fillStyle='#885534'
      g.fillRect(x,a-1,1,2)
      if(x%18===7){
        g.fillStyle=gold
        g.fillRect(x-1,a-1.5,3,3)
        g.fillStyle=ivory
        g.fillRect(x-1,a-1.5,2,1)
      }
    }
  }
  const plate=art('paving',3)
  for(const {x,y} of [garden,watch]){
    if(plate)g.drawImage(plate,x-20,y-12,40,24)
    g.beginPath()
    g.ellipse(x,y,13,7.5,0,0,PI*2)
    g.fillStyle='#164474'
    g.fill()
    g.lineWidth=.75
    g.strokeStyle=sun
    g.stroke()
  }
  g.restore()
  // The green leaf and silver shield also identify the two routes at rest.
  for(let i=-6;i<=6;i++){
    const h=round((6-abs(i))*.65)
    rect(g,'#58c482',garden.x+i,garden.y-h-round(i*.35),1,1+2*h)
    rect(g,'#eff8a0',garden.x+i,garden.y-round(i*.35),1,1)
    rect(g,'#79b9f3',watch.x+i,watch.y-3,1,8-abs(i)*.55)
    rect(g,ivory,watch.x+i,watch.y-3,1,1)
  }
  rect(g,ivory,watch.x-3,watch.y-1,7,1)
  rect(g,ivory,watch.x,watch.y-2,1,5)
}

let base:ReturnType<typeof streetBase>|undefined
export function growthLand(v:StarAge,g:Brush){
  const raw=base??=streetBase(tracks)
  g.imageSmoothingEnabled=false
  g.drawImage(raw.g.canvas,0,0)
  g.imageSmoothingEnabled=true
  // The deck undercoat bridges subpixel seams at the two abutments.
  if(span(v))rect(g,'#ae8867',bx-68,by-21,136,44)
  streets(g,v)
  if(water(v))canal(g)
  crossing(g,span(v))
  oval(g,'#34213552',fx,fy-10,67,13)
  return {props:raw.props,span:span(v),crop:crop(v)}
}

export function growthFX(g:Brush,v:StarAge,tick:number):void{
  const t=tick/60
  if(v.tech.includes('ember'))for(const [x,y] of lamps){
    oval(g,'#ffb83828',x,y,18+round(2*sin(t*3+x)),7)
    oval(g,'#ffda643b',x,y,10,4)
  }
  if(v.tech.includes('wind'))for(let i=0;i<9;i++){
    const x=244+(i*67+t*52)%462,y=329+sin(i+t*2)*6+(i%4)*13
    rect(g,'#fff6ddaa',x,y,4,1)
    rect(g,'#b2e961',x+4,y-1,2,2)
  }
  if(v.tech.includes('leaf'))for(let i=0;i<12;i++){
    const u=(i*.16+t*.4)%1
    rect(g,'#f9ef9a',fx-fw+i*11+sin(t+i)*3,fy-fd-u*13,2,2)
  }
  if(v.tech.includes('bell'))for(const d of [-1,1]){
    const k=round((t*.5)%1*12)
    if(k<8)rect(g,ivory,plaza.x+d*(24+k),303+k,3,1)
  }
  if(span(v)===2)for(const y of [by-41,by+7])for(const x of [bx-54,bx,bx+54]){
    oval(g,'#75e5ff42',x,y,5+round(sin(t*3+x)),7)
    rect(g,ivory,x+4*sin(t+x),y-5-(t*5+x)%6,1,2)
  }
  if(!water(v))return
  const guard=v.plan==='watch'
  const target=guard?watch:garden
  for(let i=0;i<52;i++){
    const x=round(inlet-(11*i+t*33)%(inlet-garden.x))
    const bright=v.plan&&x>=target.x
    rect(g,bright?'#d8fffc':'#82dae4',x,channelY(x)+i%3-1,2+i%4,1)
  }
  if(!v.plan)return
  const power=Math.min(1,v.charge/(v.phase==='trial'?420:900))
  const {x,y}=target
  const light=guard?'#78e5ff':'#ceeb8b'
  for(let i=0;i<36;i++){
    const a=i*PI/18-PI/2
    rect(g,i<36*power?ivory:gold,x+cos(a)*17,y+sin(a)*10,2,2)
  }
  oval(g,guard?'#78e5ff40':'#90ee6754',x,y,14,8)
  for(let i=0;i<7;i++){
    const u=(i/7+t*.9)%1
    rect(g,light,x-2+i%4,channelY(x)+(y-channelY(x))*u,2,1)
  }
  for(let i=0;i<9;i++){
    const u=(i*.31+t*.7)%1
    const x0=x+sin(i*4+t)*u*10,y0=y-u*(8+14*power)
    rect(g,i%2?light:ivory,x0,y0,2,2)
  }
  if(v.pulses>0&&v.charge<60){
    const r=round(18+v.charge*.6)
    for(let i=0;i<64;i++){
      const a=i*PI/32
      rect(g,light,x+cos(a)*r,y+sin(a)*r*.55,2,1)
    }
  }
}
