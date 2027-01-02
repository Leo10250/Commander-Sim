import type { Infantry } from './army'
import type { Basin } from './basin'
import { TYPES, ranged, type Mob } from './content'
import { sendFieldOrder } from './fieldCommand'
import { rankName } from './memorial'
import { dist2, facing, type Vec } from './model'
import { reserved } from './selection'
import type { StarAge } from './starAge'
import { defenseSites, note } from './starDefense'
import type { FortPart, TownFort } from './starFort'
import { fromStreet, toStreet } from './starStreet'

export type GuardOrder = 'guard:2' | 'guard:4' | 'guard:release' | 'guard:captain' | 'guard:dismiss'
  | 'guard:hold' | 'guard:patrol'
export type StarGuard = {
  id:number; ordered:number; slots:number[]; serials:number[]
  count:number; available:number; posted:number; hp:number; max:number
  captain?:string; candidate?:string; losses:number; kills:number
  mode:'hold'|'patrol'; status:'idle'|'march'|'watch'|'fight'|'regroup'
  volley:number; counter:number; rest:number; rallyWave?:number; rallyAt?:number
}

export function createGuard(): StarGuard {
  return {id:0,ordered:0,slots:[],serials:[],count:0,available:0,posted:0,hp:0,max:0,
    losses:0,kills:0,mode:'hold',status:'idle',volley:0,counter:0,rest:0}
}

const post = (v:StarAge) => ({x:v.works!.defense!.front==='west'?233:650,y:345})
const canJoin = (b:Basin,u:Infantry) => u.hp && !u.group && !u.captive && !TYPES[u.kind].major &&
  !reserved(b,u) && !b.journey?.banners?.captainHome(u)

// The dispatch owns the soldiers. A replacement in a fallen soldier's slot
// and a squad sent elsewhere from the map both belong to their new orders.
function roster(b:Basin,g:StarGuard) {
  const q=b.teams[0].squads[g.id-1],units=b.units(0)
  const ranks=g.slots.map(slot=>units[slot]).filter((u,i)=>{
    if(u.serial!==g.serials[i] || !u.hp){
      if(b.game.heroes[0].slot!==u.slot)g.losses++
      return false
    }
    return u.group===g.id && q?.ordered===g.ordered && q.mission==='guard' && !q.banner && !u.away && !u.captive
  })
  if(ranks[0]?.serial!==g.serials[0])delete g.captain
  g.count=ranks.length
  g.slots=ranks.map(u=>u.slot)
  g.serials=ranks.map(u=>u.serial)
  g.candidate=ranks.length ? b.frontier?.view.comrades?.[ranks[0].slot]??rankName(ranks[0].serial) : undefined
  g.available=(ranks.length || b.teams[0].squads.includes(null)) ? units.filter(u=>canJoin(b,u)).length : 0
  g.hp=ranks.reduce((n,u)=>n+u.hp,0)
  g.max=ranks.reduce((n,u)=>n+TYPES[u.kind].hp,0)
  g.posted=Math.min(g.posted,g.count)
  if(!ranks.length){
    g.id=g.posted=0
    g.status='idle'
  }
  return ranks
}

// A town under alarm musters behind the threatened section, even if it is
// not a gate. Other watches continue to hold their own local entrances.
function watchPart(v:StarAge,town:TownFort) {
  const forts=v.forts!
  if(forts.focus===town.id && town.parts[forts.part])return town.parts[forts.part]
  return town.parts.find(p=>p.gate&&p.built&&p.hp)??town.parts.find(p=>p.gate)??town.parts[0]
}

function watchPost(p:FortPart,g:StarGuard,tick:number,alarm:boolean) {
  const sweep=g.mode==='patrol'&&!alarm ? (Math.floor(tick/270)%2?1:-1)*Math.min(55,p.len*.35) : 0
  return {x:p.x+p.nx*65+p.dx*sweep,y:p.y+p.ny*65+p.dy*sweep}
}

function postWatch(b:Basin,g:StarGuard,chosen:Infantry[],goal:Vec) {
  if(!chosen.length)return
  // Keep this separate from a field banner planted beside the gate.
  while(b.teams[0].squads.some(q=>q?.banner&&dist2(q,goal)<36**2))goal.y+=40
  const id=sendFieldOrder(b,0,chosen.map(u=>u.slot),{...goal,mission:'guard',site:-1,post:-1})
  if(typeof id!=='number'||!id)return
  const q=b.teams[0].squads[id-1]!
  // The watch earns its own volley, not the field banner's chain lightning.
  delete q.banner
  g.id=id
  g.ordered=q.ordered
  g.slots=chosen.map(u=>u.slot)
  g.serials=chosen.map(u=>u.serial)
  if(g.status==='idle')g.status='march'
}

// At this checkpoint the outlying towns already have their own soldiers.
// Only the newly admitted recruits can take these two starting assignments.
export function recruitWatch(b:Basin,v:StarAge) {
  const j=b.journey
  if(!v.forts||!j)return
  for(const town of v.forts.towns){
    if(town.id===j.seat||town.guard.id||!town.parts.length||!b.teams[0].squads.includes(null))continue
    const part=watchPart(v,town),goal=watchPost(part,town.guard,b.game.tick,false)
    const ranks:Infantry[]=[]
    for(const kind of ['shield','archer'] as const){
      const shift=kind==='shield'?-14:14
      const at={x:goal.x+part.dx*shift,y:goal.y+part.dy*shift}
      const slot=b.teams[0].muster!.entered
      if(j.join(at,kind))ranks.push(b.units(0)[slot])
    }
    postWatch(b,town.guard,ranks,goal)
  }
}

export function guardOrder(b:Basin,v:StarAge,order:GuardOrder,townId?:number) {
  const town=v.forts?.towns.find(t=>t.id===(townId??b.journey!.seat))
  const g=v.forts?town?.guard:v.works?.defense?.guard
  if(!g)return
  const ranks=roster(b,g)
  if(order==='guard:captain'){g.captain=g.candidate;return}
  if(order==='guard:dismiss'){delete g.captain;return}
  if(order==='guard:hold'||order==='guard:patrol'){
    g.mode=order==='guard:hold'?'hold':'patrol'
    return
  }
  if(order!=='guard:2'&&order!=='guard:4'&&order!=='guard:release')return
  const n=order==='guard:4'?4:order==='guard:2'?2:0
  if(n<ranks.length){
    sendFieldOrder(b,0,g.slots.slice(n),{x:v.x,y:v.y,mission:'return',site:-1,post:-1})
  }else if(n>ranks.length){
    const pool=b.units(0).filter(u=>canJoin(b,u))
    // Leave the knight free to lead the expedition when a shield is available.
    const priority=(u:Infantry)=>u.kind==='shield'?0:u.kind==='archer'?1:u.kind==='knight'?2:
      TYPES[u.kind].attack==='heal'?4:3
    const remote=(u:Infantry)=>Number(!!town && dist2(u,town)>800**2)
    pool.sort((a,b)=>remote(a)-remote(b)||priority(a)-priority(b)||b.merit-a.merit||a.slot-b.slot)
    const chosen=[...ranks,...pool].slice(0,n)
    if(chosen.length===ranks.length || (town&&!town.parts.length))return
    const alarm=!!town&&v.forts!.focus===town.id&&!!v.works!.defense!.battle
    const goal=town?watchPost(watchPart(v,town),g,b.game.tick,alarm):fromStreet(v,post(v))
    postWatch(b,g,chosen,goal)
  }
  roster(b,g)
  // The player can inspect or issue orders to another town while paused.
  if(v.forts)for(const t of v.forts.towns)if(t!==town)roster(b,t.guard)
}

// Hold protects one entrance. Patrol sweeps the gatehouse and pursues a
// raiding party past the gate into the streets, without chasing it outside.
function station(v:StarAge,g:StarGuard,threat:Mob|undefined,tick:number){
  const gate=post(v)
  if(g.mode==='hold')return fromStreet(v,gate)
  if(!threat)gate.y+=Math.floor(tick/270)%2?42:-25
  else{
    const p=toStreet(v,threat)
    const inside=v.works!.defense!.front==='west'?p.x>gate.x:p.x<gate.x
    if(inside)return threat
  }
  return fromStreet(v,gate)
}

function closest<T extends Vec>(from:Vec,targets:T[],range:number) {
  let best:T|undefined,d=range*range
  for(const t of targets){
    const r=dist2(from,t)
    if(r<d){best=t;d=r}
  }
  return best
}

// The watch acts just before raiders each tick. Only a captain already at
// the gate, with a second soldier in formation, can answer the breach.
function rally(b:Basin,v:StarAge,g:StarGuard,ranks:Infantry[],foes:Mob[],tick:number,part?:FortPart){
  const w=v.works!,d=w.defense!
  if(!d.battle?.breach || w.gateHitAt!==tick-1 || g.rallyWave===d.wave)return
  const gate=part??fromStreet(v,defenseSites[d.front])
  if(dist2(ranks[0],gate)>210**2 ||
    !ranks.some((u,i)=>i>0 && !u.recovering && u.stun<=0 && dist2(u,gate)<210**2))return
  const attackers=foes.filter(m=>dist2(m,gate)<95**2)
  if(!attackers.length)return
  for(const m of attackers)b.wild.stagger(m,2)
  g.rallyWave=d.wave
  g.rallyAt=tick
  d.battle.rally=true
  note(w,{at:tick,event:'rally',amount:g.count,...(d.battle.mark?{mark:d.battle.mark}:{front:d.front})})
  b.game.emit('siege',0,ranks[0])
}

function skirmish(b:Basin,v:StarAge,g:StarGuard,ranks:Infantry[],foes:Mob[],tick:number,part?:FortPart){
  const led=!!g.captain && !ranks[0].recovering && ranks[0].stun<=0 &&
    dist2(ranks[0],b.teams[0].squads[g.id-1]!)<112**2
  if(led && g.posted>=2)rally(b,v,g,ranks,foes,tick,part)
  if(tick>=g.volley){
    for(const u of ranks){
      if(u.stun>0 || u.recovering || b.fight.locked(u))continue
      const target=closest(u,foes.filter(m=>m.hp),ranged(u.kind)?245:205)
      if(!target)continue
      u.dir=facing(u,target)
      u.swing=.24
      u.actionAt=tick
      b.fight.tracer('arrow',0,u,target)
      if(b.wild.damage(target,led?24:18,0,false,false,u,false,true)){
        u.merit++
        g.kills++
      }
      g.volley=tick+(led?75:96)
    }
  }
  if(tick<g.counter)return
  for(const m of foes){
    if(!m.hp||!b.wild.free(m))continue
    const giant=m.undead?.role==='giant'
    const u=closest(m,ranks.filter(u=>!b.fight.starBlocked(m,u)),giant?105:56)
    if(!u)continue
    m.dir=facing(m,u)
    if(m.undead)m.undead.cast=tick+16
    b.fight.hurt(u,giant?15:10,m)
    g.counter=tick+150
    break
  }
}

function advanceWatch(b:Basin,v:StarAge,g:StarGuard,town?:TownFort) {
  const ranks=roster(b,g)
  if(!ranks.length)return
  const w=v.works!,q=b.teams[0].squads[g.id-1]!,tick=b.game.tick
  const local=!town||v.forts!.focus===town.id
  const foes=local&&w.raiders.length?b.creatures.filter(m=>m.hp&&w.raiders.includes(m.id)):[]
  const retreat=g.hp<=g.max*(g.status==='regroup' ? .7 : .35)
  const part=town&&watchPart(v,town),home=town??v
  // Patrols intercept intruders. A holding watch keeps the breach covered.
  const inside=part&&g.mode==='patrol'&&!w.fleeing?foes.filter(m=>(m.x-part.x)*part.nx+(m.y-part.y)*part.ny>0):[]
  const goal=retreat?home:part
    ? closest(home,inside,1200)??watchPost(part,g,tick,foes.length>0)
    : station(v,g,closest(v,foes,1200),tick)
  q.x=goal.x
  q.y=goal.y
  g.posted=ranks.filter(u=>dist2(u,q)<112**2).length
  if(retreat){
    g.status='regroup'
    if(tick>=g.rest){
      for(const u of ranks)if(dist2(u,home)<112**2 && !u.hurt)u.hp=Math.min(TYPES[u.kind].hp,u.hp+4)
      g.rest=tick+60
      roster(b,g)
    }
    return
  }
  if(foes.length && ranks.some(u=>closest(u,foes,245))){
    g.status='fight'
    skirmish(b,v,g,ranks,foes,tick,part)
    roster(b,g)
  }else g.status=g.posted?'watch':'march'
}

export function advanceGuard(b:Basin,v:StarAge) {
  if(!v.works?.defense)return
  if(v.forts)for(const town of v.forts.towns)advanceWatch(b,v,town.guard,town)
  else advanceWatch(b,v,v.works.defense.guard)
}
