import type { Sprite } from 'pixi.js'
import { CHARGE_TIME, MOVES, TILT, clamp, type Contact, type Fighter, type Frame } from '../game/model'
import type { Brush } from './art'

type Blow=Contact & { at:number; seed:number }
const weight=(c:Contact)=>c.force==='heavy'?1.65:c.force==='shield'?1.25:c.force==='arrow'?.68:1
const flight=(c:Blow)=>c.killed ? (c.force==='heavy'?420:280) : 180
const ink='#201628'

// A short visual follow-through at the feet never changes the collision
// origin, facing or reach. Use the same strike clock that deals the hit.
export function bodyMotion(h:Fighter, sprite:Pick<Sprite,'x'|'y'|'rotation'>, z:number, ahead:number) {
  if(h.back || (h.act!=='light' && h.act!=='heavy' && h.act!=='windup'))return
  const bow=h.weapon==='bow', heavy=h.act==='heavy', side=Math.cos(h.dir)<0?-1:1
  const t=h.time+ahead
  const wind=h.act==='windup'?CHARGE_TIME:h.wind??MOVES[h.act].wind
  const age=t-wind
  const load=Math.min(1,heavy?.5+.5*t/wind:h.act==='windup'?.5*t/wind:t/wind)
  const follow=clamp(1-Math.max(0,age-.044)/(heavy?.28:.16),0,1)**2
  const forward=bow?-3:h.weapon==='spear'?11:heavy?10:6
  const pull=bow?1:heavy||h.act==='windup'?5:2.5
  const drag=h.act==='windup'||h.time<wind
  const offset=drag?-pull*load:forward*follow
  const lift=drag?load:Math.sin(Math.PI*follow)
  sprite.x+=Math.round(Math.cos(h.dir)*offset*z)
  sprite.y+=Math.round((Math.sin(h.dir)*TILT*offset+lift*(heavy?2:.75))*z)
  sprite.rotation=side*(drag?-.12*load:(bow?-.1:heavy?.23:h.chain===1?-.07:.13)*follow)
}

function spark(g:Brush,c:Blow,ms:number,reduced:boolean) {
  const heavy=c.force==='heavy', blade=c.force==='blade', hard=c.hard||c.force==='shield'
  const tint=blade?'#8ffcff':hard?'#fbd67b':heavy?'#ffaf56':'#fff1ac'
  const t=clamp(ms/(heavy?300:206),0,1)
  const s=weight(c)
  if(t<1){
    g.save()
    g.translate(0,-12)
    g.scale(s,s)
    g.rotate(Math.atan2(Math.sin(c.dir)*TILT,Math.cos(c.dir)))
    // Bright contact frame, then the chips fan out past the victim.
    if(t<.48){
      g.save()
      const k=(reduced?.65:1)*(1-t)
      g.scale(k,k)
      g.rotate(c.seed*.77)
      for(const [color,width] of [[ink,3],[tint,1.8],['#fffff1',0]] as const){
        g.fillStyle=color
        for(let i=0;i<4;i++){
          const r=i%2?11:19
          g.beginPath();g.moveTo(-5,-3-width);g.lineTo(r+width,0)
          g.lineTo(-5,3+width);g.fill();g.rotate(Math.PI/2)
        }
      }
      g.restore()
    }
    if(!reduced){
      g.globalAlpha=1-t*t
      const n=hard||heavy?11:7
      for(let i=0;i<n;i++){
        const a=(i%2?1:-1)*(.15+(i*17+c.seed)%13*.172)
        const l=(12+(i*31+c.seed)%32)*(1-(1-t)**3)
        g.save()
        g.translate(Math.cos(a)*l,Math.sin(a)*l)
        g.rotate(a+t*.42)
        const d=2+Math.floor((i%4+1)*2.6*(1-t))
        g.fillStyle=ink;g.fillRect(-d,-1,d+2,4)
        g.fillStyle=i%3?tint:'#fff';g.fillRect(-d+1,0,d,2)
        g.restore()
      }
    }
    g.restore()
  }
  if(reduced)return
  const phase=ms/flight(c), sign=Math.cos(c.dir)<0?-1:1
  if(c.killed && (c.mob||c.troop) && phase<1.8){
    const q=Math.min(1,phase), arc=4*q*(1-q)
    const dx=Math.cos(c.dir)*q*36*s, dy=Math.sin(c.dir)*q*30*s
    g.save()
    g.globalAlpha=clamp((1.8-phase)*2.3,0,.48)
    g.fillStyle=ink;g.beginPath();g.ellipse(dx,dy,12-arc*5,4,0,0,Math.PI*2);g.fill()
    if(phase>1){
      for(let i=0;i<8;i++){
        const p=phase-1
        g.fillStyle=i%2?'#fada91':'#9e7953'
        g.fillRect(dx+Math.sin(i*19)*(p*30+6),dy+Math.cos(i)*7-p*(10+i),6-p*4,5-p*4)
      }
    }
    g.restore()
    if(c.mob==='guard'||c.mob==='raider'||c.mob==='invader'||c.troop==='shield'){
      // A broken piece of the shield bounces away from the body.
      const b=Math.min(1,phase*.79)
      g.save();g.translate(dx+sign*b*22,dy-4-4*b*(1-b)*44*s)
      g.globalAlpha=Math.min(1,(1.8-phase)*3)
      g.rotate(b*sign*8);g.fillStyle=ink;g.fillRect(-4,-6,8,11)
      g.fillStyle='#d09152';g.fillRect(-3,-5,6,9);g.fillStyle='#fffac4';g.fillRect(-3,-4,6,2)
      g.restore()
    }
  }
}

export class HitArt {
  private blows:Blow[]=[]
  private targets=new Map<number,Blow>()
  private tick=-1
  private round=-1
  clear(){ this.blows=[];this.targets.clear();this.tick=-1 }
  add(f:Frame,now:number){
    if(f.round!==this.round || f.tick<this.tick)this.clear()
    if(f.tick===this.tick)return
    this.tick=f.tick
    this.round=f.round
    for(const h of f.contacts??[]){
      const hit={...h,at:now,seed:(this.tick+(h.id??0))%37}
      this.blows.push(hit)
      if(this.blows.length>52)this.blows.shift()
    }
  }
  begin(now:number){
    this.targets.clear()
    if(!this.blows.length)return
    this.blows=this.blows.filter(c=>now-c.at<(c.killed?810:300))
    for(const c of this.blows)
      if(!c.killed && c.id!==undefined && now-c.at<180)
        this.targets.set(c.mob?-1-c.id:c.id,c)
  }
  recoil(id:number,p:Sprite,z:number,now:number,reduced:boolean){
    const hit=this.targets.get(id)
    if(!hit)return
    const time=(now-hit.at)/180
    if(time<.24)p.tint=0xffe7b7
    if(reduced)return
    const push=weight(hit)*Math.min(1,time*8)*(1-time)**2
    p.rotation=(Math.cos(hit.dir)<0?-1:1)*push*.32
    p.x+=Math.round(Math.cos(hit.dir)*push*11*z)
    p.y+=Math.round((Math.sin(hit.dir)*TILT-0.35)*push*9*z)
  }
  fallen(now:number,ox:number,oy:number,z:number,spawn:(c:Contact)=>Sprite){
    for(const c of this.blows)if(c.killed && (c.mob || c.troop)){
      const phase=(now-c.at)/flight(c)
      if(phase>1.8)continue
      const body=spawn(c), t=Math.min(1,phase)
      const s=weight(c), sign=Math.cos(c.dir)<0?-1:1
      const hop=phase<1?4*t*(1-t)*23*s:Math.max(0,Math.sin((phase-1)*10))*4
      body.x=Math.round(ox+(c.x+Math.cos(c.dir)*t*36*s)*z)
      body.y=Math.round(oy+(c.y*TILT+Math.sin(c.dir)*t*30*s-hop-3)*z)
      body.rotation=sign*1.54*(1-(1-t)**2)
      body.scale.set(-sign*z,z)
      body.tint=phase<.18?0xffcfad:0xb7a2af
      body.alpha=clamp((1.8-phase)*2,0,1)
    }
  }
  draw(g:Brush,now:number,ox:number,oy:number,z:number,reduced:boolean){
    for(const c of this.blows) {
      g.save()
      g.translate(Math.round(ox+c.x*z),Math.round(oy+c.y*TILT*z))
      g.scale(z,z)
      spark(g,c,now-c.at,reduced)
      g.restore()
    }
  }
}
