import { clamp,type Frame,type Vec } from '../game/model'
import type { SkyCue } from '../game/dragonFlight'
import { matriarch } from '../game/wilderness'
import type { WarMotion } from './warArt'

const progress=(tick:number,c:SkyCue)=>clamp((tick-c.at-c.wind)/Math.max(1,c.live),0,1)

// Lift is a purely vertical displacement in projected pixels. Dragon,
// passenger, health bar and flame all use the same flight path.
function bank(c:SkyCue,tick:number,quiet:boolean){
  const t=progress(tick,c),rise=quiet?0:Math.sin(Math.PI*t)
  const wind=quiet?0:clamp((tick-c.at)/Math.max(1,c.wind),0,1)
  const flip=c.tx<c.x?-1:1
  switch(c.kind){
    case 'fall':return {lift:wind*58*(1-t*t),tilt:quiet?0:flip*(t*.48-.13)}
    case 'snatch':case 'rescue':return {lift:rise*76+19,tilt:-flip*rise*.13}
    case 'strafe':return {lift:wind*29+rise*11,tilt:quiet?0:flip*(.32*wind-.29*t)}
    case 'stagger':return {lift:-13,tilt:0}
    case 'tail':return {lift:-7,tilt:-.12*flip*rise}
    case 'sweep':return {lift:0,tilt:.1*flip*rise}
    default:return {lift:0,tilt:0}
  }
}

export function skyMotions(f:Frame,tick:number,quiet:boolean,existing?:Map<number,WarMotion>){
  const story=f.basin?.journey,cues=story?.skyCues
  for(const m of story?.harvest?.machines??[]){
    if(m.tag===undefined||!m.loaded||m.cast?.kind!=='lift')continue
    const rise=clamp((tick-m.cast.at)/m.cast.wind,0,1)
    existing??=new Map<number,WarMotion>()
    existing.set(m.tag===-1?-1000001:m.tag,{lift:rise*32,tilt:quiet?0:Math.sin(tick*.11)*.27,pose:'recoil'})
  }
  for(const c of story?.walking?.cues??[]){
    if(c.victim===undefined || tick>=c.at+c.wind+c.live || !c.live)continue
    const a=clamp((tick-c.at-c.wind)/c.live,0,1)
    const up=clamp((tick-c.at)/c.wind,0,1)
    const lift=quiet?0:142*up*(1-a)+97*Math.sin(a*Math.PI)
    existing??=new Map<number,WarMotion>()
    existing.set(c.victim,{lift,tilt:quiet?0:a*Math.PI*2,pose:'recoil'})
  }
  if(!cues?.length)return existing
  const result=existing??new Map<number,WarMotion>()
  for(const c of cues){
    if(tick>=c.at+c.wind+c.live)continue
    if(!['strafe','snatch','rescue','fall','sweep','stagger','tail'].includes(c.kind))continue
    const move=bank(c,tick,quiet)
    const pose=c.kind==='stagger'?'recoil':tick<c.at+c.wind?'lift':'cut'
    result.set(c.source,{...move,pose})
    if(c.victim!==undefined && (c.kind==='snatch'||c.kind==='rescue'))
      result.set(c.victim,{lift:move.lift+3,tilt:quiet?0:Math.sin(progress(tick,c)*8)*.56,pose:'recoil'})
  }
  return result
}

// A boost lasts 26 simulation ticks. Start and finish the climb inside
// that window so crossing a packet boundary never drops the rider 20 px.
function boostLift(until:number, tick:number) {
  const left=until-tick
  const t=clamp(Math.min(26-left,left)/7,0,1)
  return t*t*(3-2*t)
}

export function dragonPose(f:Frame,source:number,quiet:boolean,visualTick=f.tick){
  const j=f.basin!.journey!,v=j.dragon
  const friendly=source===-1, mounted=friendly && !!(v.mounted || v.partnerMounted)
  const c=j.skyCues?.find(q=>q.source===source && f.tick<q.at+q.wind+q.live &&
    ['strafe','snatch','rescue','fall','sweep','stagger','tail'].includes(q.kind))
  const {lift,tilt}=c?bank(c,visualTick,quiet):{lift:0,tilt:0}
  const young=friendly&&v.stage==='hatched'
  const resting=friendly&&!mounted&&!c&&!!j.heart?.dragons.guest
  const elapsed=visualTick-v.changed
  const hatch=young&&!quiet?clamp((elapsed-7)/23,0,1):1
  const scale=friendly?(young?.31+.41*hatch+.61*v.growth:mounted?1.91:1.59):2.08
  const beat=young?2:mounted?3:4
  // Wings use discrete art frames. The weight they carry rises smoothly
  // between those beats, including the mounted rider and the fire origin.
  const phase=resting?6:quiet?0:visualTick/beat
  // Three cached wing positions per beat give one drawing per simulation
  // tick in flight, without making a texture for each display timestamp.
  // A 60 Hz RAF timestamp is quantized. Rounding to the nearest flight
  // tick avoids alternating skipped and repeated frames on a steady display.
  const frame=mounted ? Math.max(0,Math.ceil(phase*3-.5))%36/3 : Math.floor(phase)%12
  const bob=quiet?0:(4+4*Math.cos(phase*Math.PI/6))*scale
  const up=mounted && !quiet && v.boost!==undefined ? boostLift(v.boost,visualTick) : 0
  const grounded=resting||c?.kind==='stagger'
  const height=mounted?35+20*up+bob*.52:grounded?0:Math.max(0,14+lift+bob)
  const labelHeight=grounded?0:Math.max(0,14+lift+(quiet?0:4*scale))
  const open=!!(c && ['strafe','sweep','tail'].includes(c.kind)) || (friendly && !!v.jet)
  return {height,labelHeight,scale,frame,open,tilt:up?-.06*up:tilt,down:c?.kind==='stagger',mounted}
}

// Apply the body transform to the jaw, including the same rounded origin.
// Both the sustained jet and individual breath cues start on this pixel.
export function wingMuzzle(p:Vec, flip:number, z:number, pose:Pick<ReturnType<typeof dragonPose>,'scale'|'height'|'tilt'>):Vec {
  const {scale,height,tilt}=pose
  const x=flip*43*scale,y=-28*scale
  return {x:Math.round(p.x)+(x*Math.cos(tilt)-y*Math.sin(tilt))*z,
    y:Math.round(p.y-height*z)+(x*Math.sin(tilt)+y*Math.cos(tilt))*z}
}

export function dragonMuzzle(f:Frame,c:SkyCue,screen:(p:Vec)=>Vec,z:number,quiet:boolean,visualTick=f.tick):Vec{
  const b=f.basin!,j=b.journey!
  const actor=c.source===-1?j.dragon.ally:c.source<0?
    (j.dragon.mother===-2-c.source && j.dragon.warden || b.creatures.find(m=>m.id===-2-c.source)):f.armies[0][c.source]
  if(!actor)return screen(c)
  const flip=Math.cos(actor.dir)<0?-1:1
  const p=screen(actor)
  if(c.source===-1 || (j.dragon.mother!==undefined && c.source===-2-j.dragon.mother)){
    return wingMuzzle(p,flip,z,dragonPose(f,c.source,quiet,visualTick))
  }
  const size=c.source>=0?.9:matriarch(-2-c.source)?1.94:1.16
  return {x:p.x+flip*size*26*z,y:p.y-(31*size+bank(c,f.tick,quiet).lift)*z}
}
