import type { Acknowledgement, Packet } from '../game/delivery'
import { clamp, dist2, STEP, type Fighter, type Vec } from '../game/model'
import type { Surge } from './worldMotion'
import { BURST_SPEED } from '../game/dragonRider'

type Sample = {sample:number; at:number; dx:number; dy:number}
const SNAP_DISTANCE=145
const FLIGHT_LIMIT=Math.ceil(BURST_SPEED*.32)
const ms=STEP*1000

// A damage flash lasts several updates on both machines. Smooth small
// knockbacks while running and only snap on a real change of position or body.
export function snapWalk(h:Vec & Pick<Fighter,'act'|'hp'|'hurt'|'back'>,p:Vec,visiting=false,flying=false){
  return dist2(h,p)>(visiting&&flying?FLIGHT_LIMIT:SNAP_DISTANCE)**2 || h.act==='dash' || !h.hp || !!h.back
}

// The host sends a world every two to four ticks. Reconstruct only the local
// captain's walk since that snapshot, including stops and changes of direction.
// This never changes the authoritative position used for gameplay.
export class GuestWalk {
  private inputs:Sample[]=[]
  private from=0
  private until=0
  private arrived?:number
  private anchor?:{tick:number;dx:number;dy:number;at:number}

  reset(){
    this.inputs.length=0
    this.from=this.until=0
    this.arrived=undefined
    this.anchor=undefined
  }

  record({sample,cmd,clear,retry}:Packet,at:number){
    if(retry)return
    const length=Math.max(1,Math.hypot(cmd.dx,cmd.dy))
    this.inputs.push({sample,at,dx:clear?0:cmd.dx/length,dy:clear?0:cmd.dy/length})
    if(this.inputs.length>96)this.inputs.shift()
  }

  accept(ack:Acknowledgement,tick:number,now:number){
    const inputs=this.inputs
    while(inputs.length && inputs[0].sample<ack.sample)inputs.shift()
    const first=inputs[0]
    // Map the host tick back onto the guest's own clock. The acknowledged
    // direction was already applied for part of its interval on the host.
    const matched=first?.sample===ack.sample
    let start=matched?first.at+(tick-(ack.sampleTick??tick))*ms:first?.at??now
    const prior=this.anchor
    if(matched&&first&&(first.dx||first.dy)){
      // Inputs arrive at integer host ticks. Re-anchoring every ACK can
      // change the apparent speed of a steady run by a whole tick each time.
      // Ease only timing noise. A turn or stop must take effect immediately.
      if(prior&&prior.dx===first.dx&&prior.dy===first.dy&&tick>=prior.tick&&tick-prior.tick<=18){
        const expected=prior.at+(tick-prior.tick)*ms
        if(Math.abs(start-expected)<90)start=expected+clamp((start-expected)*.1,-2,2)
      }
      this.anchor={tick,dx:first.dx,dy:first.dy,at:start}
    }else this.anchor=undefined
    this.from=Math.max(now-300,Math.min(now,start))
    // A congested link may deliver worlds 200–250 ms apart. Let a slow
    // cadence bridge the next gap instead of freezing after 180 ms on each
    // update. Still stop promptly on a stalled connection or after rejoin.
    const gap=this.arrived===undefined ? 0 : now-this.arrived
    this.arrived=now
    this.until=now+Math.max(180,Math.min(300,gap+50))
  }

  step(p:Vec,hero:Vec,speed:number,now:number,dt:number,vx:number,vy:number,flying=false,surge?:Surge){
    // During a short boost the normal walk cap would stop the mount
    // before the next snapshot. Bridge one delayed burst, still bounded.
    const until=surge&&this.arrived!==undefined?Math.max(this.until,this.arrived+250):this.until
    const end=Math.min(now,until)
    // The acknowledged snapshot already includes the start of the surge.
    // Replay only its remaining span, then resume the guest's actual input.
    const release=this.from+(surge?.remaining??0)*1000
    const fast=surge?Math.max(0,Math.min(release,end)-this.from)/1000:0
    let x=hero.x+(surge?.vx??0)*fast,y=hero.y+(surge?.vy??0)*fast
    for(let i=0;i<this.inputs.length;i++){
      const input=this.inputs[i]
      const stop=Math.min(end,this.inputs[i+1]?.at??end)
      const length=flying ? Math.hypot(input.dx,input.dy)||1 : 1
      const distance=speed*Math.max(0,stop-Math.max(release,input.at))/1000/length
      x+=input.dx*distance
      y+=input.dy*distance
    }
    const elapsed=Math.max(0,dt-(now-end)/1000)
    const locked=surge?clamp((release-end)/1000+elapsed,0,elapsed):0
    p.x+=vx*(elapsed-locked)+(surge?.vx??0)*locked
    p.y+=vy*(elapsed-locked)+(surge?.vy??0)*locked
    // Hide sub-tick differences in packet timing while running. Settle on
    // the host's exact stop position, including any pushes or terrain limits.
    const error=Math.hypot(x-p.x,y-p.y)
    const tolerance=vx||vy||locked?2:0
    if(error>tolerance){
      const ease=(1-Math.exp(-dt*(error>24?18:9)))*(1-tolerance/error)
      p.x+=(x-p.x)*ease
      p.y+=(y-p.y)*ease
    }
    // A boosted dragon can outrun the teleport threshold between updates.
    // Bound only the rendered lead, never the incoming host displacement.
    const lead=dist2(hero,p)
    const limit=(flying?FLIGHT_LIMIT:SNAP_DISTANCE)-1
    if(lead>limit**2){
      const scale=limit/Math.sqrt(lead)
      p.x=hero.x+(p.x-hero.x)*scale
      p.y=hero.y+(p.y-hero.y)*scale
    }
  }
}
