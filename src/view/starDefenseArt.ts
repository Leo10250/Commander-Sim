import { Texture } from 'pixi.js'
import type { StarAge } from '../game/starAge'
import type { Mob } from '../game/content'
import { streetUnits, toStreet } from '../game/starStreet'
import { TILT, type Vec } from '../game/model'
import { mark as fortMark, percent, type TownFort } from '../game/starFort'
import { defenseSites, siteHP, siteBuilt, isGate, sites, type Site } from '../game/starDefense'
import { say } from '../i18n'
import { canvas, oval, rect, type Brush } from './art'
import { line } from './streetLand'

const {max,min,round,floor,sin,cos,PI}=Math
const worn=new WeakMap<HTMLCanvasElement,Map<number,HTMLCanvasElement>>()

// Paint damage into a copy of the real sprite. Preserve the silhouette and
// the original alpha so roofs still cut away, and fields remain walkable.
export function weathered(v:StarAge,site:Site,art:HTMLCanvasElement){
  if(!v.works?.defense)return art
  return scorched(art,siteHP(v.works,site))
}
export function scorched(art:HTMLCanvasElement,hp:number){
  if(hp>=100)return art
  const severity=hp<=0?3:hp<=50?2:1
  let cache=worn.get(art)
  if(!cache)worn.set(art,cache=new Map())
  const saved=cache.get(severity)
  if(saved)return saved
  const {width,height}=art,g=canvas(width,height)
  if(!hp)g.filter='saturate(28%) brightness(66%)'
  g.drawImage(art,0,0)
  g.filter='none'
  g.globalCompositeOperation='source-atop'
  rect(g,severity===1?'#40173526':'#37173250',0,0,width,height)
  const scale=max(1,min(width,height)/92)
  g.scale(scale,scale)
  for(let i=0;i<severity;i++){
    const x=width/scale*[.67,.31,.5][i],y=height/scale*[.41,.58,.25][i]
    oval(g,'#29162a5e',x,y,13,11)
    oval(g,'#2415287e',x+2,y-3,10,8)
    const fault=[[1,-14],[-2,-7],[3,-4],[-3,2],[0,5],[-6,16]]
    for(let j=1;j<fault.length;j++){
      const [a,b]=fault[j-1],[u,v]=fault[j]
      line(g,'#1e1427',x+a-1,y+b-1,x+u-1,y+v-1,3)
      line(g,j%2?'#ad4e34':'#ffb660',x+a,y+b,x+u,y+v)
    }
    line(g,'#201325',x+3,y-4,x+11,y+1,2)
    rect(g,'#ffe18e',x+1,y-7,2,2)
  }
  cache.set(severity,g.canvas)
  return g.canvas
}

// A shield follows each real squad member. The captain carries a winged
// gold badge. Neither participates in roof cutaways or troop collisions.
const badges=new Map<boolean,Texture>()
export function watchBadge(captain:boolean){
  let badge=badges.get(captain)
  if(badge)return badge
  const g=canvas(32,22)
  if(captain)for(const s of [-1,1])for(let i=0;i<4;i++){
    const x=16+s*(12-i),y=3+i*3
    line(g,'#311d39',x-2,y-1,x+s*2-2,y-3,5)
    line(g,'#f19434',x-1,y,x+s*2-1,y-2,3)
    rect(g,'#ffe996',x-1,y-1,3,2)
  }
  for(let i=0;i<19;i++){
    const r=i<3?i*2+4:i<11?8:19-i
    rect(g,'#14203c',15-r,i,2*r+3,1)
    if(i>1&&i<17)rect(g,captain?'#ffc94f':'#95fff1',17-r,i,2*r-1,1)
    if(i>3&&i<15&&r>3)rect(g,captain?'#753163':'#246684',19-r,i,2*r-5,1)
  }
  rect(g,'#fffadd',15,4,3,10)
  if(captain)rect(g,'#fffadd',12,7,9,3)
  badge=Texture.from(g.canvas)
  badge.source.scaleMode='nearest'
  badges.set(captain,badge)
  return badge
}

const rise:Record<Site,number>={east:23,west:23,hall:56,tower:78,farm:36,academy:48,barracks:48,shrine:48}
function smoke(g:Brush,x:number,y:number,t:number,heavy:boolean){
  for(let i=6;i>=0;i--){
    const f=(i/7+t*.61)%1, r=round((heavy?5:3)+6*f)
    const u=x+10*f+sin(9*f+i)*3, v=y-f*38
    g.globalAlpha=.87*(1-f)
    oval(g,'#2b2038',u,v,r,r-1)
    oval(g,heavy?'#534257':'#867384',u-2,v-2,r-1,r-2)
    oval(g,heavy?'#756274':'#b59d96',u-3,v-4,r-3,max(1,r-4))
  }
  g.globalAlpha=1
  for(let i=0;i<5;i++){
    const f=(i/5+t*1.25)%1
    rect(g,i%2?'#ffb447':'#ef6644',x+sin(i*6.8+f)*6,y-f*17,2,2)
  }
}

function sparks(g:Brush,site:Site,t:number,active:boolean,repair:boolean,hp:number,hit:number,windup:number){
  const y=-rise[site]
  if(hp<100&&!repair){
    smoke(g,isGate(site)?-3:14,y+5,t,hp<=50)
    if(!hp)smoke(g,isGate(site)?4:-14,isGate(site)?21:y+13,t+.6,true)
  }
  if(repair||active){
    const color=repair?'#65ffe7':'#ff7848'
    const radius=(site==='hall'?55:isGate(site)?22:38)+round(2*sin(t*6))
    for(const side of [-1,1]){
      const x=side*radius
      for(const [i,c] of ['#35162e',color,'#fff8c9'].entries()){
        line(g,c,x-2+i,-16+i,x-2+i-side*6,-10+i,5-2*i)
        line(g,c,x-2+i,-4+i,x-2+i-side*6,-10+i,5-2*i)
      }
    }
    if(repair)for(let i=0;i<10;i++){
      const f=(t*.83+i/10)%1, x=cos(i*3.71)*radius*.72, u=-4+f*(y-4)
      rect(g,'#18465d',x-1,u,4,5)
      rect(g,color,x,u-2,2,7)
      rect(g,'#deffff',x-2,u,6,2)
    }
    if(windup>=0&&windup<1)for(let i=0;i<28;i++){
      const a=PI*i/14+t*2,r=9+windup*24
      rect(g,i%2?'#ffef99':'#ff5c39',cos(a)*r,y+sin(a)*r*.72,2,3)
    }
  }
  if(hit>=0&&hit<1)for(let i=0;i<28;i++){
    const r=(i%4+2)*9*hit
    const a=i*2.4, x=cos(a)*r, u=y+sin(a)*r*.73-11*sin(hit*PI)
    rect(g,i%2?'#ff8040':'#fff7cb',x,u,3-hit*2,4-hit*2)
  }
}

const label=(site:Site)=>({
  east:say('East ward','东门结界'), west:say('West ward','西门结界'), hall:say('Council','议会大厅'),
  farm:say('Fields','魔法农田'), tower:say('Tower','东桥箭塔'), academy:say('Academy','魔法学院'),
  shrine:say('Spring','治疗圣所'), barracks:say('Barracks','法师兵营'),
})[site]

function gauge(g:Brush,site:Site,hp:number,repair:number,seconds:number,giant:number,active:boolean,warning:number,
  name=label(site),down?:string){
  const fixing=repair>=0
  const color=fixing?'#93f6de':hp<=40?'#ff866e':active?'#ffca81':'#ffde9d'
  const compact=!active&&!fixing&&hp>0
  g.clearRect(0,0,300,96)
  const y=compact?77:giant?1:35
  g.fillStyle='#10182af2'
  g.strokeStyle=color+'aa'
  g.lineWidth=2
  g.beginPath()
  g.roundRect(compact?69:1,y,compact?162:298,95-y,compact?6:11)
  g.fill()
  g.stroke()
  const bar=(x:number,y:number,w:number,value:number,c:string)=>{
    rect(g,'#514253',x,y,w,8)
    rect(g,c,x,y,w*value,8)
  }
  if(compact){bar(76,82,148,hp/100,color);return}
  g.font='bold 26px "Microsoft YaHei UI",sans-serif'
  g.fillStyle='#fff2d9'
  g.textAlign='left'
  g.fillText(name,12,y+31,143)
  g.fillStyle=color
  g.textAlign='right'
  const status=fixing?say('Fix ','修复 ')+seconds+'s':warning?say('Raid ','来袭 ')+warning+'s':
    hp?round(hp)+'%':down??(isGate(site)?say('Breached','已破门'):say('Offline','已停用'))
  g.fillText(status,287,y+31,127)
  bar(13,y+42,274,fixing?repair:hp/100,color)
  if(giant){
    g.fillStyle='#ffac96'
    g.textAlign='left'
    g.font='bold 23px "Microsoft YaHei UI",sans-serif'
    g.fillText(say('Giant','攻城巨人'),13,83)
    bar(120,70,167,giant,'#ff9076')
  }
}

type Put=(art:HTMLCanvasElement,x:number,y:number,w:number,anchor:number,depth:number,soft?:boolean)=>void
type Mark={fx:Brush;gauge:Brush;frame:number;key:string}
const newMark=():Mark=>({fx:canvas(156,174),gauge:canvas(300,96),frame:-1,key:''})

export function fortAlert(v:StarAge,t:TownFort){
  const f=v.forts!,w=v.works!
  if(t.id!==f.focus||w.fleeing||!f.locked&&!w.raiders.length)return -1
  const p=t.parts[f.part]
  return !p||w.raiders.length&&(!p.built||!p.hp||w.defense!.battle?.breach)?-1:p.index
}

// Same units as Moonwell, relative to each surveyed town centre.
export function fortPoint(t:TownFort,p:Vec){
  return {x:(p.x-t.x)/streetUnits,y:(p.y-t.y)*TILT/streetUnits}
}

// Read and draw the exact span the giant is hitting, even when the
// player is looking at a village while the capital is offscreen.
export class FortSignals{
  private marks=new Map<number,Mark>()
  draw(v:StarAge,t:TownFort,tick:number,quiet:boolean,giant:number,put:Put){
    const w=v.works!,target=fortAlert(v,t)
    const warning=!w.raiders.length?max(0,Math.ceil((w.nextRaid-tick)/60)):0
    for(const p of t.parts){
      const active=p.index===target
      const job=t.repair?.part===p.index?t.repair:undefined
      const hp=p.built?percent(p):0
      const ago=t.hit?.part===p.index?tick-t.hit.at:Infinity
      if(!active&&!job&&(hp>=100||!hp&&ago>210))continue
      const {x,y}=fortPoint(t,p)
      const progress=job?max(0,min(1,(tick-job.start)/max(1,job.end-job.start))):-1
      const seconds=job?max(0,Math.ceil((job.end-tick)/60)):0
      const enemy=active?giant:0
      let m=this.marks.get(p.index)
      if(!m)this.marks.set(p.index,m=newMark())
      const frame=floor(tick/(quiet?15:4))
      const paused=job&&w.raiders.length>0&&v.forts!.focus===t.id
      const working=job&&!paused
      const windup=!quiet&&active&&w.gateStrike!==undefined?(w.gateStrike-tick)/54:-1
      const name=({north:say('North','北'),south:say('South','南'),east:say('East','东'),west:say('West','西')})[p.side]
        +(!p.built?say(' approach','侧入口'):p.gate?say(' gate','门'):say(' wall ','墙 ')+fortMark(t,p).number)
      const key=[name,hp,active,round(progress*100),seconds,round(enemy*100),active&&warning,!!paused].join('/')
      if(m.frame!==frame||m.key!==key){
        const g=m.fx
        g.clearRect(0,0,156,174)
        g.save()
        g.translate(78,128)
        if(!quiet&&ago<11){
          g.globalAlpha=.75*(1-ago/11)
          oval(g,'#ff6926',0,-16,24,21)
          oval(g,'#fff5ba',0,-16,17,14)
          g.globalAlpha=1
        }
        sparks(g,'east',quiet?0:tick/60,active,!!working,p.built?hp:100,quiet?-1:ago/36,windup)
        g.restore()
        Texture.from(g.canvas).source.update()
        m.frame=frame
      }
      put(m.fx.canvas,x,y+46,156,1,700)
      if(m.key!==key){
        gauge(m.gauge,'east',hp,working?progress:-1,seconds,enemy,active,active?warning:0,name,
          p.built?say('Breached','已攻破'):say('Open','未设防'))
        Texture.from(m.gauge.canvas).source.update()
        m.key=key
      }
      // Label inward from the point of impact, clear of a giant's head.
      const inset=(active||ago<=210)?61:0
      put(m.gauge.canvas,x+inset*p.nx,y-(p.gate?54:38)+inset*p.ny,94,1,active?720:710,true)
    }
  }
}

export class DefenseArt {
  private marks=new Map<Site,Mark>()
  private fire?:Brush
  draw(v:StarAge,tick:number,quiet:boolean,giant:number,put:Put,mobs:readonly Mob[]){
    const w=v.works!, d=w.defense!
    const gateUp=siteBuilt(v,d.front)&&siteHP(w,d.front)>0
    const countdown=d.alarm===d.wave&&!w.raiders.length?max(0,Math.ceil((w.nextRaid-tick)/60)):0
    const target=v.forts?d.attacking:
      (countdown||w.raiders.length)&&!w.fleeing?(d.attacking??(gateUp?d.front:d.target)):undefined
    // Follow the actual attacker and strike tick, including diagonal hits
    // across the courtyard. A dead or interrupted enemy leaves no projectile.
    if(!quiet&&target&&d.attacking)for(const id of w.raiders){
      const remaining=d.strikes[id]-tick
      if(!(remaining>0&&remaining<=24))continue
      const enemy=mobs.find(m=>m.id===id&&m.hp)
      if(!enemy)continue
      if(!this.fire){
        const g=this.fire=canvas(12,12)
        oval(g,'#cf303b9a',6,6,5,5)
        oval(g,'#ff7a35',6,6,4,4)
        oval(g,'#fff6ac',6,6,2,2)
      }
      const p=toStreet(v,enemy), q=defenseSites[target]
      for(let i=0;i<7;i++){
        const f=1-(remaining+i)/24
        if(f<0)continue
        const x=p.x+(q.x-p.x)*f
        const y=(p.y-(id===w.sieger?31:14))*(1-f)+(q.y-rise[target])*f-12*sin(f*PI)
        put(this.fire.canvas,x,y,10-i,.5,701)
      }
    }
    for(const site of sites){
      if(v.forts&&isGate(site)||!siteBuilt(v,site))continue
      const gate=isGate(site)
      const hp=siteHP(w,site), active=site===target, job=d.repair?.site===site?d.repair:undefined
      if(hp>=100&&!active&&!job)continue
      let mark=this.marks.get(site)
      if(!mark){
        mark=newMark()
        this.marks.set(site,mark)
      }
      const {x,y}=defenseSites[site]
      const hit=d.hit?.site===site?d.hit.at:undefined
      const frame=floor(tick/(quiet?15:4))
      if(mark.frame!==frame){
        const g=mark.fx
        g.clearRect(0,0,156,174)
        g.save()
        g.translate(78,128)
        sparks(g,site,quiet?0:tick/60,active,!!job,hp,quiet||hit===undefined?-1:(tick-hit)/36,
          !quiet&&w.gateStrike!==undefined?(w.gateStrike-tick)/54:-1)
        g.restore()
        Texture.from(g.canvas).source.update()
        mark.frame=frame
      }
      put(mark.fx.canvas,x,y+46,156,1,700)
      const progress=job?max(0,min(1,(tick-job.start)/max(1,job.end-job.start))):-1
      const seconds=job?max(0,Math.ceil((job.end-tick)/60)):0
      const enemy=active?giant:0
      const warning=active?countdown:0
      const key=[hp,active,round(progress*100),seconds,round(enemy*100),warning].join('/')
      if(key!==mark.key){
        gauge(mark.gauge,site,hp,progress,seconds,enemy,active,warning)
        Texture.from(mark.gauge.canvas).source.update()
        mark.key=key
      }
      // The west wall is close to the left edge at maximum panorama zoom.
      const offset=gate?(site==='east'?64:-12):0
      // Leave the archer and roof visible while the tower is under fire.
      const height=gate?61:site==='tower'?110:rise[site]+7
      put(mark.gauge.canvas,x+offset,y-height,100,1,active?720:710,true)
    }
  }
}
