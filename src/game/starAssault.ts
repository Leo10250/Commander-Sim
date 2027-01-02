import type { Basin } from './basin'
import type { StarAge } from './starAge'
import type { Mob } from './content'
import { dist2, type Vec } from './model'
import { portal, sideOf } from './rampart'
import { containStreet, fromStreet } from './starStreet'
import { changePart, district, fortTown, mark, percent, targetPart } from './starFort'
import { note } from './starDefense'

// A wave visits the next allied district. Scars and gaps take priority
// over intact defences, rotating the tie break around each perimeter.
export function nextFront(v:StarAge){
  const f=v.forts!,wave=v.works!.defense!.wave
  const available=f.towns.filter(t=>district(v,t).owned)
  if(!available.length)return
  const t=available[(wave-1)%available.length]
  const start=Math.floor((wave-1)/available.length)*7%t.parts.length
  const parts=t.parts.slice(start).concat(t.parts.slice(0,start))
  const pick=parts.reduce((a,z)=>percent(a)<=percent(z)?a:z)
  f.focus=t.id
  f.part=pick.index
  f.locked=false
}

export function attackPoint(v:StarAge,depth:number,lane=0){
  const s=targetPart(v),p=portal(s,1,depth)
  p.x+=s.dx*lane
  p.y+=s.dy*lane
  return p
}

// On the river frontage the only dry approach to the masonry is along
// the bank. Gate traffic still uses the centreline of the bridge.
export function arrival(v:StarAge,lane:number){
  const s=targetPart(v)
  if(fortTown(v)===v.forts!.towns[0]&&s.side==='east'&&!s.gate){
    const p=attackPoint(v,-17,s.y<v.y?64:-64)
    containStreet(v,p,true)
    return p
  }
  return attackPoint(v,-160-lane*12,lane*19)
}

export function strikePart(b:Basin,v:StarAge){
  const t=fortTown(v),p=targetPart(v),w=v.works!,r=w.defense!.battle!,now=b.game.tick
  if(!p.built||p.hp<=0)return
  changePart(b,v,t,p,p.hp-Math.ceil(p.max/(p.gate?5:6)))
  t.hit={part:p.index,at:now}
  w.gateHitAt=now
  r.wardLeft=percent(p)
  if(!p.hp){w.breaches++;r.breach=true}
  note(w,{at:now,event:p.hp?'damaged':'broken',mark:mark(t,p),amount:percent(p)})
}

export function approach(v:StarAge,m:Mob,door:Vec,returning:boolean){
  const t=fortTown(v),s=targetPart(v),depth=sideOf(s,m),offset=m.id%2?8:-8
  const blocked=depth<=0&&s.built&&s.hp>0
  if(returning){
    const bank=t===v.forts!.towns[0]&&s.side==='east'&&!s.gate
    const gone=depth<(bank?-14:-105)
    return {goal:attackPoint(v,depth>46?30:-130),gone}
  }
  if(blocked){
    const goal=attackPoint(v,-18)
    // Face the target from the bank even when the dry strip narrows.
    return {goal,wall:true,close:dist2(m,goal)<=16**2}
  }
  // Move past the wall face first. The eastern tower's footing leaves
  // only 19 world units of clearance before a walker needs to turn.
  if(depth<16)return {goal:attackPoint(v,19,offset)}
  const goal=t===v.forts!.towns[0]?fromStreet(v,door):{x:t.x,y:t.y+22}
  return {goal,close:dist2(m,goal)<16**2}
}
