import type { Weapon } from '../game/content'
import { CHARGE_PREVIEW, CHARGE_TIME, MOVES, TILT, clamp, type Effect, type Fighter } from '../game/model'
import { attackShape } from '../game/weapons'
import type { Brush } from './art'

type Swing = Effect & { weapon:Weapon; crown?:boolean }
const paper='#fffbe0', brass='#ffba42', ice='#75ecff', ink='#172341'

// The first half of a press is just a lifted weapon. Gather light at
// the hand before committing. Leave the full danger shape to the enemy.
export function gather(g:Brush,h:Fighter,crown:boolean,reduced:boolean) {
  const load=h.act==='windup' ? (h.time-CHARGE_PREVIEW)/(CHARGE_TIME-CHARGE_PREVIEW) :
    h.act==='heavy' ? 1+h.time/MOVES.heavy.wind : -1
  if(load<0 || load>=2)return
  const p=load/2, bow=h.weapon==='bow', spear=h.weapon==='spear'
  const rim=crown?ice:brass, spec=attackShape(h,'heavy')
  g.save()
  g.translate(h.x,h.y*TILT-8)
  g.scale(1,TILT);g.rotate(h.dir)
  if(!crown){
    // Use open brackets and a glint to show the reach. No filling sector.
    g.globalAlpha=Math.min(.78,.14+p)
    g.strokeStyle='#fff6bc';g.lineWidth=1.6
    if(bow || spear){
      const w=spec.lane||8
      g.setLineDash([5,9]);g.beginPath();g.moveTo(30,0);g.lineTo(spec.reach,0);g.stroke();g.setLineDash([])
      for(const sign of [-1,1]){
        g.beginPath();g.moveTo(spec.reach-9,sign*w);g.lineTo(spec.reach,sign*w);g.lineTo(spec.reach,sign*(w-6));g.stroke()
      }
    } else {
      for(const a of [-spec.arc/2,0,spec.arc/2]){
        g.beginPath();g.arc(0,0,spec.reach,a-.074,a+.074);g.stroke()
      }
    }
  }
  g.globalAlpha=.28+p*.72
  g.translate(bow?16:5,0)
  for(let i=0;i<7;i++){
    const t=reduced?.62:(p*1.8+i*.413)%1
    const a=i*2.4, r=12+(1-t)*34
    g.fillStyle=i%2?paper:rim
    g.fillRect(Math.round(Math.cos(a)*r),Math.round(Math.sin(a)*r),2+p,2+p)
  }
  if(p>.46){
    const k=2+(p-.46)*15
    g.fillStyle=rim;g.fillRect(16-k,-1,2*k,3);g.fillRect(15,-k,3,2*k)
    g.fillStyle=paper;g.fillRect(14,-2,5,5)
  }
  g.restore()
}

// Sweep the cutting edge through the actual attack arc. The inner edge
// lags the tip, leaving a short tapered ribbon rather than a static disc.
function edge(g:Brush,r:number,arc:number,t:number,width:number,color:string){
  const start=Math.max(0,t*1.55-.68),end=Math.min(1,.3+t*1.54)
  if(end<=start)return
  for(const [w,c] of [[width+2,ink],[width,color],[width*.39,paper]] as const){
    g.beginPath()
    for(const s of [1,-1])for(let i=0;i<=18;i++){
      const p=s===1?i/18:1-i/18
      const a=(start+p*(end-start)-.5)*arc
      const thickness=Math.sin(Math.PI*p)**.65*(.45+p*.75)
      const extent=r*(.86+.14*Math.sin(p*2))-(s===1?0:w*thickness)
      g.lineTo(Math.cos(a)*extent,Math.sin(a)*extent)
    }
    g.fillStyle=c;g.fill()
  }
}

// The Crown and ranged weapons already have a projectile pass. Never lay a
// second melee sweep over those shots, even if the base kit is a sword.
export function weaponArc(g:Brush,e:Swing,ms:number,reduced:boolean,ours:boolean) {
  if(e.weapon==='bow'||e.crown)return
  const heavy=e.kind==='heavy', spec=attackShape({weapon:e.weapon,back:0},heavy?'heavy':'light')
  const t=clamp(ms/(heavy?260:186),0,1)
  if(t>=1)return
  const finisher=!heavy && e.amount===2
  const r=spec.reach
  const c=ours ? heavy || finisher ? brass : ice : '#ff7060'
  const u=reduced?.36:1-(1-t)**1.65
  g.save()
  g.translate(e.x,e.y*TILT-7);g.scale(1,TILT);g.rotate(e.dir)
  if(e.amount===1)g.scale(1,-1)
  g.globalAlpha=clamp((1-t)*1.8,0,1)
  if(e.weapon==='spear'){
    const tip=(.7+.3*Math.sin(Math.min(1,u*3)*Math.PI*.5))*r
    for(const [width,color] of [[8,ink],[6,c],[3,paper]] as const){
      g.beginPath()
      g.moveTo(12+u*r*.7,0);g.lineTo(tip-23,-width)
      g.lineTo(tip+2,0);g.lineTo(tip-23,width);g.closePath();g.fillStyle=color;g.fill()
    }
    for(const s of [-1,1]){
      g.fillStyle=paper;g.fillRect(17+u*r*.46,s*9,32,2)
    }
  }else if(e.weapon==='hammer'){
    // Throw chips away from the head of the hammer.
    const x=r*.76
    g.fillStyle='#ffdb8b';g.fillRect(17,-4,x-12,8)
    for(let i=0;i<12;i++){
      const a=i*2.4,d=(.28+u*.79)*(10+(i%5)*7)
      g.fillStyle=i%3?c:paper
      g.fillRect(Math.round(x+Math.cos(a)*d),Math.round(Math.sin(a)*d),4+i%3,5)
    }
    g.translate(x,0);g.rotate(.68)
    g.fillStyle=ink;g.fillRect(-10,-10,20,20)
    g.fillStyle=brass;g.fillRect(-8,-8,16,16)
    g.fillStyle=paper;g.fillRect(-5,-5,10,10)
  }else{
    const width=e.weapon==='greatsword'?22:e.weapon==='axes'?10:14
    edge(g,r,spec.arc,u,width*(heavy?1.45:1),c)
    if(e.weapon==='axes'){
      g.scale(1,-1);edge(g,r*.75,spec.arc*.93,Math.max(0,u-.18),9,c)
    }else if(heavy || finisher)edge(g,r*.81,spec.arc,Math.max(0,u-.12),4,paper)
  }
  g.restore()
}
