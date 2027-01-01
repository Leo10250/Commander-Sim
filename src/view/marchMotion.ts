import { clamp, dist2, STEP, type Vec } from '../game/model'

const beat=STEP*1000
type Foot=Vec&{dir:number}
type Track={from:Foot;to:Foot;start:number;interval:number;previous?:Foot;previousInterval?:number;coasting:boolean;heading:number}
type March={body:Foot;track:Track}

// The two armies and the walking dead step every even simulation tick.
// A packet may span one, two or three steps, or repeat the last one. Draw
// a fixed step behind the simulation so switching send rates cannot move
// the formation several pixels back and forth relative to its captain.
export class MarchMotion{
  private tracks=new Map<number,Track>()
  private active:March[]=[]
  private previous=new Map<number,Track>()
  private start=0

  begin(tick:number,now:number,continuous:boolean){
    this.start=now-(tick%2)*beat
    const scratch=this.previous
    this.previous=this.tracks
    this.tracks=scratch
    this.tracks.clear()
    this.active.length=0
    if(!continuous)this.previous.clear()
  }

  follow<T extends Foot>(key:number,unit:T,moving:boolean,before?:Foot,elapsed=0){
    const start=this.start
    const last=this.previous.get(key)??(before&&elapsed>0?{from:before,to:before,start:start-elapsed*beat,
      interval:0,coasting:false,heading:before.dir}:undefined)
    if(!last||dist2(last.to,unit)>=100**2||start<last.start){
      this.tracks.set(key,{from:unit,to:unit,interval:0,start,coasting:false,heading:unit.dir})
      return unit
    }
    const dx=unit.x-last.to.x,dy=unit.y-last.to.y
    let leg=last
    if(start>last.start){
      const interval=start-last.start
      const oldX=last.to.x-last.from.x,oldY=last.to.y-last.from.y
      const dot=dx*oldX+dy*oldY
      // Bounded look-ahead covers a skipped snapshot on a steady
      // march. Never predict a turn, attack, stop, warp or first step.
      const coasting=moving&&dot>0&&dot*dot>.85*(dx*dx+dy*dy)*(oldX*oldX+oldY*oldY)
      // Tiny left/right errors while walking north are not a turn.
      const heading=dx*dx+dy*dy<.25?unit.dir:
        Math.abs(dx)<Math.abs(dy)*.08?last.heading:Math.atan2(dy,dx)
      leg={start,interval,to:unit,from:last.to,previous:last.from,previousInterval:last.interval,coasting,heading}
    }else if(dx||dy){
      // An order can replace the body on a paused tick.
      leg={from:unit,to:unit,start,interval:0,coasting:false,heading:unit.dir}
    }
    this.tracks.set(key,leg)
    if(!leg.interval||!dx&&!dy&&leg.from.x===leg.to.x&&leg.from.y===leg.to.y)return unit
    const body={...unit}
    this.active.push({body,track:leg})
    return body
  }

  draw(now:number,alpha:number,headings:WeakMap<Vec,number>,residual?:Vec){
    for(const {body,track:t} of this.active){
      const age=now-t.start-2*beat
      let a=t.from,b=t.to,phase=1+age/t.interval
      // An early packet can arrive before the previous stride is over.
      if(phase<0&&t.previous&&t.previousInterval){
        b=a;a=t.previous
        phase=1+(t.interval+age)/t.previousInterval
      }
      // On the first step there isn't a preceding sample. The frame clock
      // can already provide its exact fractional phase for that first pair.
      if(!t.previousInterval&&Math.abs(t.interval-2*beat)<1&&Math.abs(phase-alpha)<.05)phase=alpha
      const k=clamp(phase,0,1+(t.coasting?4*beat/t.interval:0))
      body.x=a.x+(b.x-a.x)*k+(residual?.x??0)
      body.y=a.y+(b.y-a.y)*k+(residual?.y??0)
      headings.set(body,t.heading)
    }
  }
}
