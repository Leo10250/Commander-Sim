import { dist2, facing, type Vec } from './model'
import { TRAILS } from './passExplore'
import { SITES } from './passRegion'
import type { PassActor, PassBattle, PassFoe } from './passBattle'

export type FieldOrder='bridge'|'ferry'|'ford'|'pen'|'village'|'mine'|'ridge'|'guard'|'recall'
type Tactic='ram'|'mortar'|'flank'|'breach'|'rally'
export type Dispatch=FieldOrder|Tactic|'burned'|'delivered'|'broken'|'bell'|'below'|'ambush'|'beacon'
type Wagon=PassActor & {phase:'moving'|'delivered'|'destroyed';route:Vec[];next:number}
export type SkadiCommand={
  reports:{key:Dispatch;at:number}[]
  force?:{order:FieldOrder;goal:Vec}
  train?:Wagon
  ambushed?:number
  sent?:true
  raided?:true
  valleyLosses?:number
  tactic?:Tactic
}

export function hostCount(p:PassBattle){
  let away=0,alive=0
  for(const f of p.foes)if(f.site==='gate'&&!f.marshal&&f.hp){
    alive++
    if(f.detached)away++
  }
  return {alive,away}
}
function report(p:PassBattle,key:Dispatch){
  const log=p.siege!.command!.reports
  log.push({key,at:p.tick})
  if(log.length>8)log.shift()
}

// home remains the soldier's original file at the gate. Only orders and
// destinations change. No copy of a detached soldier exists in the reserve.
function send(p:PassBattle,order:FieldOrder,goal:Vec,key:Dispatch=order){
  p.siege!.command!.force={order,goal:{x:goal.x,y:goal.y}}
  report(p,key)
}
function detach(p:PassBattle,size:number,wolves=false){
  const force=p.foes.filter(f=>f.hp&&f.detached)
  for(const f of p.foes){
    if(force.length>=size)break
    if(f.site!=='gate'||f.marshal||!f.hp||f.detached||wolves&&f.kind!=='wolfRider')continue
    f.detached=true
    force.push(f)
  }
  return force
}

export function answerBell(p:PassBattle){
  const force=detach(p,22)
  for(const f of force)f.sortie=true
  send(p,'village',SITES.village,'bell')
}

export function marchTo(p:PassBattle,f:PassFoe){
  const dest=p.siege!.command!.force!
  if(dest.order==='recall')return f.home
  // Leave the center open for the wagon. The mounted files need room
  // for the whole wolf, even when both wings converge on a narrow crossing.
  const dx=f.home.x-SITES.gate.x
  if(f.kind==='wolfRider'){
    const wing=Math.sign(dx)*(Math.abs(dx)>515?164:96)
    return {x:dest.goal.x+wing,y:dest.goal.y+f.home.y-SITES.gate.y-148}
  }
  const file=dx/43+7.5
  return {x:dest.goal.x+(file%8-3.5)*42,y:dest.goal.y+94+Math.floor(file/8)*42}
}

function convoy():Wagon{
  return {...SITES.ridge,phase:'moving',route:[{x:5650,y:2750},SITES.line,SITES.gate],next:0,
    hp:1650,max:1650,dir:Math.PI,moving:true,hurt:0,swing:0,cooldown:0}
}
function supply(p:PassBattle,t:Wagon){
  if(t.phase!=='moving')return
  if(!t.hp){
    t.phase='destroyed'
    t.moving=false
    report(p,'burned')
    p.effects.push({kind:'breach',x:t.x,y:t.y,to:{x:t.x,y:t.y},radius:170,enemy:true,at:p.tick,until:p.tick+74})
    return
  }
  if(t.hurt)t.hurt--
  const next=t.route[t.next]
  t.dir=facing(t,next)
  t.x+=Math.cos(t.dir)*1.35
  t.y+=Math.sin(t.dir)*1.35
  if(dist2(t,next)<4&&++t.next===t.route.length){
    t.phase='delivered'
    t.moving=false
    report(p,'delivered')
  }
}

function vanguard(p:PassBattle,c:SkadiCommand){
  const {hero:h}=p
  const order=p.pen?'village':p.bridge?'pen':p.explore?.east&&h.x>SITES.ford.x?'ferry':
    h.x>SITES.ford.x-200&&h.y<2200?'ford':p.outpost||h.x>SITES.ford.x?'bridge':undefined
  if(!order||c.force?.order===order)return
  if(!c.sent){
    c.sent=true
    detach(p,12,true)
  }else if(!c.force||order==='bridge')return
  const goal=order==='ferry'?TRAILS.landing:order==='ford'?{x:SITES.bridge.x,y:SITES.ford.y}:SITES[order]
  send(p,order,goal,order==='bridge'&&p.outpost?'beacon':order)
}

// A signal can draw the riders away from their original post. They have
// to cover the distance even when the player cuts across by ferry.
export function advanceSkadi(p:PassBattle,below=false){
  const s=p.siege,c=s?.command
  if(!s||!c||s.fallen!==undefined)return
  if(c.train)supply(p,c.train)
  if(s.started!==undefined){
    const tactic=!s.gate.hp?'breach':s.gate.hp<s.gate.max*.4?'rally':s.engine?.hp?s.engine.kind:'flank'
    if(c.tactic!==tactic){
      c.tactic=tactic
      report(p,tactic)
    }
    return
  }
  if(p.village&&!c.train){
    c.train=convoy()
    detach(p,16)
    send(p,'guard',c.train)
    return
  }
  if(!p.village&&!c.sent)return vanguard(p,c)
  if(below&&!c.raided){
    c.raided=true
    detach(p,10,true)
    return send(p,'mine',SITES.mine,'below')
  }
  const force=c.force
  if(!force)return
  if(p.sally&&!p.sally.won)return
  const live=p.foes.filter(f=>f.hp&&f.detached)
  if(!live.length){
    delete c.force
    if(!p.sally?.won)report(p,'broken')
    return
  }
  if(force.order==='recall'){
    for(const f of live)if(dist2(f,f.home)<25){
      delete f.detached
      f.moving=false
    }
    if(live.every(f=>!f.detached))delete c.force
    return
  }
  if(live.length<=4)return send(p,'recall',SITES.gate)
  if(!p.village)return vanguard(p,c)
  const t=c.train!
  if(below&&force.order==='mine')return
  const threatened=(!s.mine&&dist2(p.hero,SITES.mine)<680**2)?'mine':
    !s.ridge&&dist2(p.hero,SITES.ridge)<680**2?'ridge':undefined
  // Once committed, defend that post until it falls or the enemy leaves.
  const post=force.order==='mine'||force.order==='ridge'?force.order:undefined
  const guard=t.phase==='moving'
  if(guard&&t.hurt)c.ambushed=p.tick
  const next=guard&&c.ambushed!==undefined&&p.tick-c.ambushed<210?'guard':threatened??
    (post&&!s[post]&&dist2(p.hero,SITES[post])<970**2?post:guard?'guard':'recall')
  if(next!==force.order)send(p,next,next==='guard'?t:next==='recall'?SITES.gate:SITES[next],
    next==='guard'&&t.hurt?'ambush':next)
  else if(next==='guard')Object.assign(force.goal,{x:t.x,y:t.y})
}

// The ram meets a shield wall. A mortar draws the surviving wings around
// the line. Once the gate is in danger, the infantry falls back to it.
export function siegeTarget(p:PassBattle,f:PassFoe){
  const s=p.siege!,tactic=s.command?.tactic
  if(!tactic||s.fallen!==undefined)return
  if(tactic==='breach')return p.hero
  if(f.marshal)return
  if(tactic==='rally'&&f.kind!=='wolfRider')return s.gate
  if(s.engine?.hp){
    if(tactic==='ram'&&f.kind==='shield')return s.engine
    if(tactic==='mortar'&&f.kind==='wolfRider'&&p.tick-s.started!>=300){
      s.flank??=p.tick
      return s.engine
    }
  }
}

