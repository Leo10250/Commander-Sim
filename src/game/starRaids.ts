import type { Basin } from './basin'
import type { Mob } from './content'
import { dist2, facing, type Vec } from './model'
import type { StarAge } from './starAge'
import { containStreet, fromStreet, streetWaypoint, toStreet } from './starStreet'
import { defenseSites, isGate, note, setHP, siteBuilt, siteHP, type Building, type Front, type Site } from './starDefense'
import type { StarWorks } from './starWorks'

// Raiders enter on the trade road, turn at a clear lane and attack from the
// doorstep. Keeping the final approach outside the footprint avoids having
// to disable collision for large enemies or give them attacks through walls.
const doors:Record<Building,Vec>={
  tower:{x:659,y:322},farm:{x:288,y:441},hall:{x:490,y:320},
  barracks:{x:618,y:235},academy:{x:350,y:237},shrine:{x:221,y:237},
}
const objectives:Record<Front,Building[]>={
  east:['tower','barracks','academy','hall','farm','shrine'],
  west:['farm','shrine','academy','hall','tower','barracks'],
}

function target(v:StarAge,w:StarWorks){
  const d=w.defense!
  const choices=objectives[d.front].filter(s=>siteBuilt(v,s)&&siteHP(w,s)>0)
  // Vary the target on repeat visits, but always go after a live service.
  const works=choices.filter(s=>s!=='hall')
  return works.length?works[Math.floor((d.wave-1)/2)%works.length]:'hall'
}

function arrive(b:Basin,v:StarAge,w:StarWorks,now:number){
  const d=w.defense!, side=d.front, gate=defenseSites[side], sign=side==='east'?1:-1
  const giant=siteBuilt(v,side)&&siteHP(w,side)>0
  const g=d.guard
  d.battle={wave:d.wave,front:side,target:d.target,captain:g.captain,guard:g.count,
    losses:g.losses,kills:g.kills,lost:0,breach:false,damage:0,down:false,cleared:false}
  for(const lane of giant?[0]:[-1,1]){
    const p=fromStreet(v,{x:gate.x+sign*(112+lane*8),y:gate.y+lane*10})
    const m=b.journey!.unliving.spawn(giant?'giant':'revenant',p,b.journey!.seat)
    Object.assign(m,p)
    m.hp=m.max=giant?900:210
    m.undead.pause=now+46*60
    if(giant)w.sieger=m.id
    w.raiders.push(m.id)
  }
  note(w,{event:'assault',at:now,amount:w.raiders.length,front:side,site:d.target})
  b.game.signal(fromStreet(v,gate),'raid')
}

function endWave(w:StarWorks,now:number){
  const d=w.defense!,r=d.battle!
  r.losses=d.guard.losses-r.losses
  r.kills=d.guard.kills-r.kills
  r.cleared=!w.fleeing
  if(r.cleared)w.saved++
  d.last=r
  note(w,{at:now,event:r.cleared?'held':r.lost?'plunder':'escaped',amount:r.lost,front:r.front,site:r.target})
  delete w.sieger
  delete w.gateStrike
  w.fleeing=false
  delete d.attacking
  delete d.battle
  d.strikes={}
  d.front=d.front==='east'?'west':'east'
  d.wave++
  w.nextRaid=now+48*60
}

function damage(w:StarWorks,site:Site,now:number){
  const d=w.defense!,r=d.battle!
  const gate=isGate(site)
  const hp=siteHP(w,site), remaining=Math.max(0,hp-(gate?20:25))
  if(hp){
    setHP(w,site,remaining,now)
    d.hit={site,at:now}
    if(gate){
      w.gateHitAt=now
      r.wardLeft=remaining
    }
    else r.damage+=hp-remaining
    if(!remaining){
      if(gate){w.breaches++;r.breach=true}
      else {d.disabled++;r.down=true}
    }
    note(w,{at:now,event:remaining?'damaged':gate?'broken':'disabled',amount:remaining,site,front:d.front})
  }
  if(!remaining&&!gate){
    // An undefended ruin can still be looted. Never charge twice for a pair.
    r.lost=Math.min(2,w.kit)
    w.kit-=r.lost
    w.lost+=r.lost
    w.fleeing=true
    delete d.attacking
  }
}

function walk(v:StarAge,m:Mob,goal:Vec,speed:number){
  const next=streetWaypoint(v,m,goal)??goal
  const scale=Math.min(1,speed/60/Math.max(1,Math.sqrt(dist2(m,next))))
  m.dir=facing(m,next)
  m.undead!.moving=true
  m.x+=(next.x-m.x)*scale
  m.y+=(next.y-m.y)*scale
  containStreet(v,m,true)
}

function advanceEnemy(v:StarAge,w:StarWorks,m:Mob,now:number){
  const d=w.defense!,side=d.front, gate=defenseSites[side],sign=side==='east'?1:-1
  const feet=toStreet(v,m),outside=(feet.x-gate.x)*sign
  const big=m.id===w.sieger
  const lane=big?0:m.id%2===0?-9:9
  const returning=w.fleeing
  if(returning&&outside>88)return true
  const blocked=outside>=0&&siteBuilt(v,side)&&siteHP(w,side)>0
  const site=blocked?side:d.target
  const door=doors[d.target]
  let goal:Vec
  if(returning)goal={x:gate.x+sign*108,y:gate.y+lane}
  else if(blocked)goal={x:gate.x+sign*15,y:gate.y+lane}
  else if(outside>-20)goal={x:gate.x-sign*31,y:gate.y+lane}
  else if(Math.abs(feet.x-door.x)>14&&Math.abs(feet.y-gate.y)<23)goal={x:door.x,y:gate.y+lane}
  else goal={x:door.x+lane*.55,y:door.y}
  const at=fromStreet(v,goal)
  if(returning || dist2(at,m)>12**2 || (!blocked&&outside>-20)){
    delete d.strikes[m.id]
    delete m.undead!.cast
    walk(v,m,at,returning?112:big?65:89)
    return false
  }
  m.undead!.moving=false
  m.dir=facing(m,fromStreet(v,defenseSites[site]))
  d.attacking=site
  const strike=d.strikes[m.id]??=now+(big?90:65)
  if(big&&blocked)w.gateStrike=strike
  if(now>=strike){
    delete m.undead!.cast
    damage(w,site,now)
    d.strikes[m.id]=now+(blocked?138:118)
    if(big)delete w.gateStrike
  }else if(now>=strike-47)m.undead!.cast=strike
  return false
}

export function townRaid(b:Basin,v:StarAge,w:StarWorks,now:number){
  const d=w.defense!
  if(!w.raiders.length){
    d.target=target(v,w)
    if(now>=w.nextRaid)arrive(b,v,w,now)
    else{
      if(w.nextRaid-now<=12*60&&d.alarm!==d.wave){
        d.alarm=d.wave
        note(w,{event:'alarm',at:now,front:d.front,site:d.target,amount:d.wave})
      }
      return
    }
  }
  const r=d.battle!
  if(d.guard.count>r.guard)r.guard=d.guard.count
  r.captain??=d.guard.captain
  delete d.attacking
  for(let i=w.raiders.length-1;i>=0;i--){
    const m=b.creatures.find(c=>c.id===w.raiders[i])
    if(!m?.hp||!m.undead){w.raiders.splice(i,1);continue}
    // A pinned invader cannot hold the repair crew hostage indefinitely.
    const age=now-m.undead.born
    if(age>=38*60)w.fleeing=true
    if(age>=45*60 || (b.wild.free(m)&&advanceEnemy(v,w,m,now))){
      b.wild.retireRoamer(m)
      w.raiders.splice(i,1)
    }
  }
  if(!w.raiders.length){
    endWave(w,now)
    d.target=target(v,w)
  }
}
