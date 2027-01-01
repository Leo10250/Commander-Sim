import type { WorldEvent } from '../game/content'
import { FIELD, TILT, clamp, dist2, type Vec } from '../game/model'
import { SEAL_RADIUS } from '../game/stormRules'
import { say } from '../i18n'
import type { Brush } from './art'

const ice='#7de9ff',night='#071731',white='#f6feff'
const tau=2*Math.PI
const disk=(g:Brush,r:number,color:string)=>{
  g.beginPath()
  g.arc(0,0,r,0,tau)
  g.fillStyle=color
  g.fill()
}

// A solid lightning bolt is distinguishable from army pips, danger rings
// and objective flags even when the map is too small to show a label.
function lightning(g:Brush,r:number,active:boolean,progress:number){
  g.save()
  g.scale(r/16,r/16)
  disk(g,18,night)
  disk(g,16,ice)
  disk(g,14,active?'#1550a3':'#18385e')
  if(progress){
    g.beginPath()
    g.arc(0,0,15,-Math.PI/2,tau*progress-Math.PI/2)
    g.strokeStyle='#fff39f'
    g.lineWidth=4
    g.stroke()
  }
  g.beginPath()
  g.moveTo(1,-11)
  for(const [x,y] of [[8,-11],[2,-2],[8,-2],[-5,12],[-2,2],[-8,2]])g.lineTo(x,y)
  g.closePath()
  g.fillStyle=active?white:ice
  g.fill()
  g.restore()
}

function tag(g:Brush,label:string,x:number,y:number,width:number){
  g.save()
  g.font='800 12px Barlow,"Microsoft YaHei",sans-serif'
  g.textAlign='center'
  g.textBaseline='middle'
  const w=Math.ceil(g.measureText(label).width/2)+7
  g.translate(clamp(x,w+1,width-w-1),y)
  g.fillStyle=night
  g.fillRect(-w,-10,w*2,20)
  g.fillStyle=ice
  g.fillRect(-w,8,w*2,2)
  g.fillStyle=white
  g.fillText(label,0,0)
  g.restore()
}

export function stormHit(e:WorldEvent|null,at:Vec,w:number,h:number){
  if(e?.name!=='storm')return
  let best=21,hit:Vec|undefined
  for(const p of e.points){
    const d=Math.hypot((p.x-at.x)*w/FIELD.width,(p.y-at.y)*h/FIELD.height)
    if(d<best){best=d;hit=p}
  }
  return hit
}

export function stormMap(g:Brush,e:WorldEvent,sx:number,sy:number,selected?:Vec){
  const w=sx*FIELD.width,h=sy*FIELD.height,mini=!selected
  g.save()
  g.lineJoin='round'
  g.lineCap='round'
  for(const r of e.storm??[]){
    g.beginPath()
    for(let i=0;i<r.path.length;i++){
      const p=r.path[i]
      if(i)g.lineTo(p.x*sx,p.y*sy)
      else g.moveTo(p.x*sx,p.y*sy)
    }
    g.setLineDash([])
    g.strokeStyle=night
    g.lineWidth=mini?3:5
    g.stroke()
    g.strokeStyle=ice
    g.lineWidth=mini?1:2.5
    g.setLineDash(mini?[4,3]:[9,5])
    g.stroke()
  }
  g.setLineDash([])
  for(const [i,p] of e.points.entries()){
    const x=p.x*sx,y=p.y*sy,progress=e.hold?.[i]??0
    const chosen=selected&&dist2(selected,p)<1
    const radius=mini?9:w<490?12:16
    g.save()
    g.translate(x,y)
    if(!mini){
      g.beginPath()
      g.ellipse(0,0,SEAL_RADIUS*sx,SEAL_RADIUS*sy,0,0,tau)
      g.fillStyle='#43c8ff4d'
      g.fill()
      g.strokeStyle=ice
      g.lineWidth=2
      g.stroke()
      if(chosen)disk(g,radius+5,'#fff39f')
    }
    lightning(g,radius,e.active,progress)
    g.restore()
    if(!mini){
      const label=e.active?say('Seal ','封印 ')+Math.floor(100*progress)+'%':say('Storm','风暴预警')
      const offset=radius+14
      tag(g,label,x,y+offset+12<h?y+offset:y-offset,w)
    }
  }
  g.restore()
}

// Unlike a fixed-size map icon, this footprint must match the simulation
// exactly at all zoom levels. Keep the bolt above the actors' feet.
export function stormField(g:Brush,e:WorldEvent,z:number){
  for(const [i,p] of e.points.entries()){
    const progress=e.hold?.[i]??0
    g.save()
    g.translate(p.x,p.y*TILT)
    g.save()
    g.scale(1,TILT)
    disk(g,SEAL_RADIUS,'#4daaff35')
    g.beginPath()
    g.arc(0,0,SEAL_RADIUS,0,tau)
    g.strokeStyle=night
    g.lineWidth=7/z
    g.stroke()
    g.lineWidth=3/z
    if(!e.active)g.setLineDash([10,6])
    g.strokeStyle=ice
    g.stroke()
    if(progress){
      g.beginPath()
      g.arc(0,0,SEAL_RADIUS,-Math.PI/2,tau*progress-Math.PI/2)
      g.strokeStyle='#fff39f'
      g.lineWidth=5/z
      g.stroke()
    }
    g.restore()
    g.translate(0,-SEAL_RADIUS*TILT)
    g.scale(1/z,1/z)
    lightning(g,16,e.active,progress)
    const label=e.active?say('Seal ','封印 ')+Math.floor(progress*100)+'%':say('Storm warning','风暴预警')
    g.translate(-100,-30)
    tag(g,label,100,0,200)
    g.restore()
  }
}
