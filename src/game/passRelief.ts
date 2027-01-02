import type { Basin } from './basin'
import type { MountainPass } from './mountainPass'
import { departHome } from './expeditionAway'
import { packForPass, supplyBlocked } from './armySupport'
import { passTraining } from './passGear'
import { makePassTroop, type PassBattle } from './passBattle'
import { PASS_ROAD, SITES, type PassSupport } from './passRegion'
import { TYPES, machine } from './content'
import { STEP, dist2, type Vec } from './model'
import { movementLimit, troopSpeed } from './troopMovement'

// Pick up graduates from the home clock, then exclude both travelers and
// wagon escorts. Refreshing the posts alone would put them back on duty.
export function refreshHome(b:Basin,s:MountainPass){
  const a=b.journey!.banners!
  a.refresh()
  const away=new Set(s.lineup!.map(v=>v.slot))
  for(const u of s.expedition!.support?.crew??[])away.add(u.slot)
  a.homeSlots=a.homeSlots.filter(i=>!away.has(i))
  return away
}

// One relief column per crossing. Only a town's surplus can come. Leave the
// watch, the teacher, active road columns and every tactical assignment alone.
function candidates(b:Basin,s:MountainPass){
  const a=b.journey!.banners!,units=b.units(0)
  const away=refreshHome(b,s)
  return a.posts.filter(post=>post.town>=0&&post.reason!=='danger'&&!supplyBlocked(a,post.town)).map(post=>{
    const home=b.frontier!.towns[post.town]
    // Bring everyone can include the previous watch. Reserve replacements
    // from new classes before allowing any of them to cross the pass.
    const present=post.slots.filter(i=>a.homeSlots.includes(i)).length
    const watch=post.guards-Number(post.captainSlot!==undefined&&away.has(post.captainSlot))
    const slots=a.surplus(post).filter(i=>{
      const u=units[i]
      return (!b.game.partner||u.captain===b.game.seatId)&&!u.captive&&!away.has(i)&&!b.companion(u)&&!machine(u.kind)&&!TYPES[u.kind].major&&
        !TYPES[u.kind].air&&dist2(u,home)<480**2
    }).slice(0,Math.max(0,Math.min(4,present-watch)))
    const healer=home.culture==='orchard'||home.life?.projects.some(t=>t.done!==undefined&&t.kind==='refuge')||
      b.journey!.stewards?.some(v=>v.town===home.id&&v.gift==='oath'&&v.stage)
    return {town:home.id,slots,priority:slots.length+(healer?4:0),send:a.reinforcing(home.id)}
  }).sort((a,b)=>b.priority-a.priority)
}

const road=PASS_ROAD.slice(1).map((to,i)=>{
  const from=PASS_ROAD[i]
  return {from,to,dir:Math.atan2(to.y-from.y,to.x-from.x),length:Math.sqrt(dist2(from,to))}
})
const distance=road.reduce((sum,q)=>sum+q.length,0)
function position(at:Vec&{dir:number},d:number,offset=0){
  for(const seg of road){
    if(d<=seg.length||seg===road.at(-1)){
      at.x=seg.from.x+d*Math.cos(seg.dir)-offset*Math.sin(seg.dir)
      at.y=seg.from.y+d*Math.sin(seg.dir)+offset*Math.cos(seg.dir)
      at.dir=seg.dir
      return
    }
    d-=seg.length
  }
}

function dispatch(b:Basin,s:MountainPass){
  const p=s.expedition!
  const towns=candidates(b,s)
  const auto=towns.filter(t=>t.send&&!s.companionsOnly||s.requested)
  const source=auto.find(t=>t.slots.length)
  if(!source){
    s.delay=towns.length===0?'danger':auto.length===0?'home':'watch'
    return
  }
  const {teacher,medicine}=packForPass(b,source.town)
  const army=b.journey!.banners!
  army.homeSlots=army.homeSlots.filter(i=>!source.slots.includes(i))
  delete s.delay
  const speed=Math.min(...source.slots.map(slot=>troopSpeed(b.units(0)[slot])))
  p.support={phase:'march',town:source.town,teacher,medicine:!!medicine,speed,
    ...SITES.camp,dir:0,departed:p.tick,eta:Math.ceil(distance/speed),
    crew:source.slots.map(slot=>{
      const {kind,serial}=b.units(0)[slot]
      return {slot,kind,serial,...SITES.camp,dir:0}
    })}
  departHome(b,s)
}

// A traveler is still backed by the original roster slot at home. Never
// copy a soldier onto the pass twice, even across saves and withdrawal.
function arrive(b:Basin,s:MountainPass,c:PassSupport){
  const p=s.expedition!
  c.phase='arrived'
  c.arrived=p.tick
  c.crew=c.crew.filter(q=>{
    const u=b.units(0)[q.slot]
    if(!u.hp||u.serial!==q.serial||s.lineup!.some(r=>r.slot===u.slot))return false
    s.lineup!.push({slot:u.slot,serial:u.serial,kind:u.kind,town:c.town,field:false,guard:true})
    p.troops.push(makePassTroop({slot:u.slot,kind:u.kind,hp:u.hp,max:Math.max(u.hp,TYPES[u.kind].hp),...passTraining(b,u,p.tick)}, {x:q.x,y:q.y}))
    return true
  })
  p.effects.push({kind:'heal',x:c.x,y:c.y,to:{x:c.x,y:c.y},at:p.tick,until:p.tick+54,radius:140,enemy:false})
}

export function advanceRelief(b:Basin,s:MountainPass){
  const p=s.expedition!
  if(!p.village||!p.bridge||!p.outpost||p.outcome)return
  if(!p.support&&(!s.delay||p.tick%120===0))dispatch(b,s)
  const c=p.support
  if(!c||c.phase==='arrived')return
  // Keep the arrival time of a convoy already on the road in an older save.
  const speed=c.speed??=distance/Math.max(1,c.eta+(p.tick-c.departed)/60)
  const d=Math.min(distance,(p.tick-c.departed)*speed/60)
  c.eta=Math.ceil((distance-d)/speed)
  position(c,d)
  for(const [i,v] of c.crew.entries()){
    const {x,y}=v
    position(v,d+(i<2?95:-82),i%2?-42:42)
    // Rotating an offset at a road bend can move it an entire horse
    // length. The escort walks to that spot rather than jumping there.
    if(p.tick!==c.departed){
      const dx=v.x-x,dy=v.y-y
      const k=movementLimit(dx,dy,troopSpeed(b.units(0)[v.slot])*STEP)
      v.x=x+dx*k
      v.y=y+dy*k
      if(dx||dy)v.dir=Math.atan2(dy,dx)
    }
  }
  if(d>=distance)arrive(b,s,c)
}

export function useDressings(p:PassBattle){
  const c=p.support
  if(!c?.medicine||c.phase!=='arrived'||c.usedAt!==undefined)return false
  let total=0
  for(const u of [p.hero,...p.troops]){
    if(!u.hp||u.hp>=u.max)continue
    const amount=Math.min(u.max-u.hp,Math.ceil(u.max*.45))
    u.hp+=amount
    total+=amount
    p.effects.push({kind:'heal',x:u.x,y:u.y,to:{x:u.x,y:u.y},at:p.tick,until:p.tick+42,radius:42,enemy:false})
  }
  if(!total)return false
  c.usedAt=p.tick
  c.treated=Math.round(total)
  return true
}
