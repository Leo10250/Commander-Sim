import { riverRoutes } from './atlas'
import type { Infantry } from './army'
import type { Basin } from './basin'
import { battleRecord, fieldCompany } from './enemyCompanies'
import { rivalStation } from './initiativeTypes'
import { CAMPS, dist2, MID, type Vec } from './model'
import { offensiveReport, type Offensive, type Operation } from './offensive'
import { ground } from './raids'
import type { RivalView } from './rivalEconomy'
import { freeForRoad, sendDetachment } from './roadVigil'
import { disband } from './squads'

export type Relief=ReturnType<typeof sendDetachment>&{
  town:number;from:number;sentAt:number;arrived?:number;standard?:number
  seen?:number;resisted?:number;commander?:number;lastBattle?:number;lastContact?:number
}
const point=({x,y}:Vec)=>({x,y})
const distance=(a:Vec,b:Vec)=>Math.sqrt(dist2(a,b))

export function upstream(b:Basin,main:number){
  const t=b.frontier!.towns[main]
  const y=riverRoutes().filter(y=>y<t.y-500).at(-1)
  return y===undefined?undefined:ground(b,{x:MID.x-240,y})
}

// The scouts can predict a crossing from known flags. No enemy unit or
// hidden order is read to position the screen.
export function interception(b:Basin,o:Offensive,id=o.main){
  const towns=b.frontier!.towns,t=towns[id]
  const origin=b.journey!.conquest!.rival!.sources.filter(s=>s.known&&s.held&&s.town!==o.main&&s.town!==o.flank)
    .map(s=>towns[s.town]).sort((a,z)=>dist2(a,t)-dist2(z,t))[0]??CAMPS[1]
  if((origin.x<MID.x)!==(t.x<MID.x)){
    const cost=(p:Vec)=>distance(origin,p)+distance(t,p)
    const bridge=riverRoutes().map(y=>({x:MID.x,y})).sort((a,z)=>cost(a)-cost(z))[0]
    if(bridge)return ground(b,{x:bridge.x+Math.sign(origin.x-MID.x)*140,y:bridge.y})
  }
  return ground(b,{x:t.x+(origin.x-t.x)*.45,y:t.y+(origin.y-t.y)*.45})
}

// Rank threats by the force the garrison can actually see, relative to
// the defenders still on site. A feint can draw away the only reserve.
function priority(b:Basin,o:Offensive){
  const sight=b.survey[1],hero=b.game.heroes[0],towns=b.frontier!.towns
  const threats=[o.main,o.flank].map(id=>{
    const town=towns[id]
    const enemies=b.units(0).filter(u=>u.hp&&!u.captive&&dist2(u,town)<840**2&&sight.live(u)).length
    const friends=b.units(1).filter(u=>u.hp&&!u.captive&&dist2(u,town)<490**2).length
    const lead=hero.hp&&dist2(hero,town)<800**2&&sight.live(hero)?8:0
    return {town,need:(enemies+lead)/(friends+6),called:enemies+lead>=6}
  })
  return threats.filter(t=>t.called).sort((a,z)=>z.need-a.need)[0]?.town
}

function dispatch(b:Basin,v:RivalView,o:Offensive,op:Operation){
  const now=b.game.tick,team=b.teams[1],units=b.units(1)
  if(now%30||v.food<1||b.game.exposed[1]||op.elapsed>75*60)return
  const target=priority(b,o)
  if(!target)return
  let from=-1
  let group=team.squads.indexOf(null)+1
  let row:Infantry[]=[]
  // The checkpoint begins with a paid guard at the third flag. In the
  // campaign only free levy troops near a friendly base can be sent.
  const posted=team.squads[0]
  if(o.trial&&posted?.mission==='guard'&&posted.captain===undefined){
    from=b.frontier!.towns.find(t=>t.site===1)!.id
    group=1
    row=units.filter(u=>u.hp&&u.group===group)
  }else{
    if(!group)return
    const free=units.filter(u=>freeForRoad(b,u)&&!u.guard&&!rivalStation(b,u)&&!u.hurt&&!u.swing&&
      !b.fight.locked(u)&&u.slot!==b.game.heroes[1].slot)
    const bases=b.frontier!.towns.filter(t=>t.owner===1&&!t.orcs&&!t.danger&&t.id!==o.main&&t.id!==o.flank)
    const posts=[...bases,{...CAMPS[1],id:-1}].sort((p,q)=>dist2(p,target)-dist2(q,target))
    for(const post of posts){
      const available=free.filter(u=>dist2(u,post)<760**2)
      if(available.length<8)continue
      from=post.id
      row=available.slice(0,Math.max(0,Math.min(32,free.length-v.reserve,v.food*8)))
      break
    }
  }
  if(row.length<8||v.food<Math.ceil(row.length/8))return
  v.food-=Math.ceil(row.length/8)
  const c=fieldCompany(b,v,from,row)
  const officer=c?.captain&&row.find(u=>u.serial===c.captain!.serial)
  const column=sendDetachment(b,1,group,row,target,officer?.slot)
  op.reserve={...column,town:target.id,from,sentAt:op.elapsed,standard:officer?c?.color:undefined,commander:officer?.serial}
}

function announce(b:Basin,o:Offensive,r:Relief,event:NonNullable<Offensive['relief']>){
  if(o.phase!=='active'||o.relief===event)return
  o.relief=event
  o.reliefTown=r.town
  offensiveReport(b,o,event,r.town)
}

export function advanceRelief(b:Basin,v:RivalView,o:Offensive,op:Operation){
  if(!op.reserve&&o.phase==='active'&&op.left===undefined)dispatch(b,v,o,op)
  const r=op.reserve
  if(!r)return
  const q=b.teams[1].squads[r.group-1],roster=b.units(1)
  const owns=q?.ordered===r.ordered
  const row=r.ranks.map(m=>roster[m.slot]).filter((u,i)=>u.hp&&u.serial===r.ranks[i].serial&&u.group===r.group)
  const t=b.frontier!.towns[r.town],clock=op.elapsed
  if(o.engaging&&clock-(r.lastContact??0)>60)o.engaging=false
  const c=b.journey!.enemyCompanies?.find(c=>c.color===r.standard)
  const visible=row.filter(u=>b.survey[0].live(u))
  if(visible.length){
    r.seen=clock
    op.contact=clock
    const first=visible.sort((p,z)=>dist2(p,t)-dist2(z,t))[0]
    op.observed=point(first)
    if(!o.relief)announce(b,o,r,'spotted')
  }
  if(q?.state==='combat')r.lastBattle=clock
  const close=row.filter(u=>dist2(t,u)<340**2).length
  const beaten=row.length<=r.ranks.length*.25
  const witnessed=r.seen!==undefined&&clock-r.seen<5*60
  const done=r.arrived!==undefined&&clock-r.arrived>15*60&&clock-(r.lastBattle??0)>5*60
  if(!owns||beaten||done||clock-r.sentAt>110*60){
    if(witnessed&&beaten&&!r.arrived)announce(b,o,r,'repelled')
    if(c)battleRecord(b,c,r.town,!!r.arrived&&t.owner===1,witnessed)
    if(owns)disband(b,1,r.group)
    op.left=clock
    delete op.reserve
    return
  }
  if(c?.captain&&c.captain.serial!==r.commander&&row.some(u=>u.serial===c.captain!.serial)){
    q.captain=c.captain.slot
    r.commander=c.captain.serial
  }
  // Reinforce the flag or take it back if the defenders lost it en route.
  if(t.site>=0){
    q.site=t.site
    q.mission=t.owner===1?'guard':'attack'
  }
  if(close>=Math.max(3,Math.ceil(row.length*.25))){
    r.arrived??=clock
    if(witnessed)announce(b,o,r,'arrived')
  }else if(!r.arrived&&visible.length&&o.screening&&o.detachment&&(o.relief==='spotted'||o.relief==='blocked')){
    const allies=b.units(0)
    const fighting=op.wing.ranks.some(m=>{
      const u=allies[m.slot]
      return u.hp&&u.serial===m.serial&&u.group===op.wing.group&&(u.hurt||u.swing)&&visible.some(z=>dist2(z,u)<245**2)
    })
    if(fighting){
      r.lastContact=clock
      o.engaging=true
      r.resisted=(r.resisted??0)+6
      const seconds=Math.floor(r.resisted/60)
      if(seconds>0){
        o.interceptedBy??=o.support
        o.engagedSeconds=seconds
        announce(b,o,r,'blocked')
      }
    }
  }
}
