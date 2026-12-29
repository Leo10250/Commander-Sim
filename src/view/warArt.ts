import { TILT, clamp, type Frame, type Side } from '../game/model'
import { visibility } from '../game/vision'
import type { WarCue } from '../game/war'
import type { Brush } from './art'
import { huntArt } from './huntArt'
import { ambushArt } from './ambushArt'
import { breachArt } from './breachArt'

export type WarMotion = {
  pose?: WarCue['pose']
  lift?: number
  tilt?: number
  fade?: number
  beat?: number
}

// Wild actors use negative ids. Each army has its own slot numbers.
export const soldierId = (side:Side, slot:number) => side ? 10000+slot : slot

export function warMotions(f:Frame,tick:number,quiet:boolean) {
  const cues=f.basin?.journey?.warCues
  if(!cues?.length)return
  const motions=new Map<number,WarMotion>()
  const motion=(id:number)=>{
    let m=motions.get(id)
    if(!m)motions.set(id,m={})
    return m
  }
  for(const c of cues){
    if(!c.pose)continue
    const m=motion(c.source)
    m.pose=c.pose
    if(quiet)continue
    const t=clamp((tick-c.at)/c.ticks,0,1)
    if(c.kind==='wolfLeap')m.lift=15*Math.sin(t*Math.PI)
    if(c.kind==='wolfCrouch')m.lift=-3*t
    if(c.kind==='raidSmoke')m.fade=1-.72*Math.min(1,t*8,(1-t)*3)
    if(c.kind==='orcDrum')m.beat=Math.floor(t*24)%8
    if(c.kind==='orcToss'){
      const victim=motion(c.size<0 ? c.size : soldierId(c.ally?1:0,c.size))
      victim.lift=4*t*(1-t)*51
      victim.tilt=(c.tx<c.x?-1:1)*Math.sin(t*Math.PI)*1.7
      victim.pose='recoil'
    }
  }
  return motions
}

export function warArt(g:Brush,f:Frame,side:Side,quiet:boolean) {
  const cues=f.basin?.journey?.warCues
  if(!cues)return
  for(const c of cues){
    if(visibility(f,side,c)!==2 || visibility(f,side,{x:c.tx,y:c.ty})!==2)continue
    const draw=c.kind.startsWith('wolf')?huntArt:c.kind.startsWith('orc')?breachArt:ambushArt
    g.save()
    g.translate(c.x,c.y*TILT)
    g.imageSmoothingEnabled=false
    draw(g,c,clamp((f.tick-c.at)/c.ticks,0,1),quiet)
    g.restore()
  }
}
