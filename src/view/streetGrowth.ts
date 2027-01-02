import type { StarAge } from '../game/starAge'
import { bridge, field, lamps, river, streetSize } from '../game/streetMap'
import { canvas, oval, random, rect, type Brush } from './art'
import { roads, streetBase } from './streetLand'
import { crop as art } from './moonArt'

const {sin,cos,round,abs,PI}=Math
const gold='#da9640',sun='#ffda77',ivory='#fff5d6'
const {width,height}=streetSize
const {x:bx,y:by,halfLength:bw,halfWidth:bh}=bridge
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
  return [pave(v),span(v),crop(v),Number(water(v)),Number(!!art('paving',0)),Number(!!art('river',0))].join('/')
}

function tracks(x:number,y:number){
  const worn=roads(x,y)+6+sin(x*.081+y*.11)*2
  return Math.min(worn,Math.hypot((x-plaza.x)*.54,y-plaza.y)-32)
}
// Carve a mask from the walking routes, including branches and rear lanes.
// The stone texture is drawn at full detail and the mask at map resolution.
function streets(g:Brush,stage:number){
  if(!stage)return
  const royal=stage===3
  const tile=art('paving',royal?1:0),medallion=art('paving',royal?3:2)
  if(!tile||!medallion)return
  const mask=canvas(width,height)
  const rand=random(712)
  const gaps=Array.from({length:Math.ceil(height/6)},()=>Array.from({length:Math.ceil(width/11)},()=>rand()))
  for(let y=102;y<600;y++){
    const bank=river(y)
    let start=-1
    for(let x=100;x<=996;x++){
      const d=roads(x,y)
      const verge=stage===1?5:stage===2?2:0
      const gap=stage===1&&gaps[Math.floor(y/6)][Math.floor((x+(Math.floor(y/6)%2)*5)/11)]<(d<-9?.27:.6)
      const edge=stage===3?0:sin(x*.31+y*.28)+cos(x*.41-y*.15)
      const inRoad=!gap&&d+verge<edge&&x<996&&
        (x<bank.left-7||x>bank.right+7||abs(y-by)<bh&&abs(x-bx)>bw-4)
      if(inRoad){
        if(start===-1)start=x
      }else if(start!==-1){
        mask.fillRect(start,y,x-start,1)
        start=-1
      }
    }
  }
  const paved=canvas(3*width,3*height)
  const w=royal?360:318,h=royal?222:198
  for(let j=0;j<height*3;j+=h)for(let i=0;i<width*3;i+=w)
    paved.drawImage(tile,i,j,w,h)
  paved.globalCompositeOperation='destination-in'
  paved.drawImage(mask.canvas,0,0,width*3,height*3)
  g.drawImage(paved.canvas,0,0,width,height)
  if(stage>=2)g.drawImage(medallion,plaza.x-76,plaza.y-41,152,82)
}

// Stretch only the clear centre between the railings to match the navigable
// width. Keep the lanterns at the ends of the span at their original aspect.
function crossing(g:Brush,stage:number){
  const rear=art('river',stage),deck=art('river',3+stage)
  if(!rear||!deck)return
  const w=136,x=bx-w/2
  const h=w*rear.height/rear.width
  const tile=art('paving',stage===2?1:0)
  if(stage&&tile)g.drawImage(tile,0,0,tile.width,215,x+3,by-20,w-6,42)
  else g.drawImage(deck,x,by-20,w,41)
  g.drawImage(rear,x,by-19-h,w,h)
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
  streets(g,pave(v))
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
