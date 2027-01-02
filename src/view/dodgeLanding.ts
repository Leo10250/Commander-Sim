import { alliedZone } from './playerColors'
import { GROVE_RADIUS } from '../game/chronicle'
import { TYPES } from '../game/content'
import { contain, hasCamp } from '../game/map'
import { CAMPS, CAMP_RADIUS, DASH, SIDES, bounds, dist2, foe, inChop, type Frame, type Side, type Vec } from '../game/model'
import { SKILLS } from '../game/skillRules'
import { affected, breathFan, flight } from '../game/skirmish'
import { inShape } from '../game/weapons'
import { strikeTiming } from './attackCue'

const diagonal=Math.SQRT1_2
const directions=[
  [0,-1],[-1,0],[1,0],[0,1],
  [-diagonal,-diagonal],[diagonal,-diagonal],[-diagonal,diagonal],[diagonal,diagonal],
] as const

// Rolling is invulnerable across the path, but terrain or a large ground
// unit can stop or deflect it. Never point through a blocked stretch.
function reachable(f:Frame,me:Side,end:Vec){
  const v=f.basin!,h=f.heroes[me],edge=bounds(false)
  if(end.x<edge.x||end.x>edge.right||end.y<edge.y||end.y>edge.bottom)return false
  const steps=Math.ceil(DASH/8),p={x:0,y:0}
  for(let i=1;i<=steps;i++){
    const x=p.x=h.x+(end.x-h.x)*i/steps, y=p.y=h.y+(end.y-h.y)*i/steps
    contain(p,v,me)
    if(p.x!==x||p.y!==y)return false
    for(const s of SIDES){
      const major=f.armies[s][v.teams[s].major]
      if(major?.hp&&major.kind&&!TYPES[major.kind].air&&dist2(major,p)<34**2)return false
      if(hasCamp(v,s)&&dist2(CAMPS[s],p)<(CAMP_RADIUS+7)**2)return false
    }
  }
  return true
}

// One WASD roll clear of every current warning. Recheck the previous
// heading each frame so a new attack can veto it immediately.
export function dodgeLanding(f:Frame,me:Side,preferred?:Vec):Vec|undefined{
  const v=f.basin,h=f.heroes[me]
  if(!v||!h.hp)return
  const side=foe(me),enemy=f.heroes[side],chop=f.chops[side],axe=chop&&f.armies[side][chop.slot]
  const strike=enemy.hp&&strikeTiming(enemy,v.teams[side].bashStyle)
  const threats=v.zones.filter(z=>!alliedZone(f,me,z)&&z.kind!=='ward'&&!flight(z.kind))
  const embers=threats.flatMap(z=>z.kind==='shell'&&z.trail==='fireDrake'?breathFan(z):[])
  const wards=v.zones.filter(z=>alliedZone(f,me,z)&&z.kind==='ward'&&z.left>SKILLS.dodgeTime)
  const groves=me===0&&!h.back?v.journey?.history?.sites.filter(a=>a.stage==='grove'):undefined
  const length=preferred?Math.hypot(preferred.x,preferred.y):0
  let best:Vec|undefined,score=-Infinity
  for(const [dx,dy] of directions){
    const p={x:h.x+dx*DASH,y:h.y+dy*DASH}
    if(chop&&axe?.hp&&inChop(axe,chop.dir,p))continue
    const crowded=(pad:number)=>
      (strike&&inShape(enemy,enemy.dir,p,strike.spec,pad+3))||
      threats.some(z=>affected(z,p,pad))||embers.some(e=>dist2(e,p)<=(e.radius+pad)**2)
    if(crowded(6))continue
    // A wide gap is preferable to grazing an edge on the way into a
    // buff. Small shifts in clearance shouldn't flip the key prompt.
    let value=crowded(20)?0:crowded(40)?3:5
    if(wards.some(z=>affected(z,p,-6)))value+=2
    if(groves?.some(a=>dist2(a,p)<(GROVE_RADIUS-6)**2))value+=1
    if(preferred&&dx*preferred.x+dy*preferred.y>.99*length)value+=2.5
    if(value>score&&reachable(f,me,p)){
      best=p
      score=value
    }
  }
  return best
}
