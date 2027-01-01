import type { Infantry } from './army'
import type { Basin } from './basin'
import { hasAlarm } from './kingdom'
import { CAMPS, dist2, type Vec } from './model'
import { rivalStation } from './initiativeTypes'
import type { RivalView } from './rivalEconomy'
import { watchName } from './rivalRelief'
import { freeForRoad, sendDetachment } from './roadVigil'
import { disband } from './squads'
import { musterAtFlag } from './enemyCompanies'
import { ground } from './raids'

export type Counterattack=ReturnType<typeof sendDetachment>&{
  town:number;base:number;slot:number;serial:number;name:string
  phase:'muster'|'march'|'battle'|'repelled'|'taken'|'withdraw'
  sent:number;left:number;ready:number;seen?:number;lastSeen?:Vec;fallen?:boolean
  standard?:number;forming?:number;approach?:Vec;predecessor?:string
}

function fallback(b:Basin,town:number){
  const towns=b.frontier!.towns,t=towns[town]
  return towns.filter(p=>p.id!==town&&p.owner===1&&!p.orcs&&!p.danger&&!b.journey!.unliving.occupied(p))
    .sort((a,c)=>dist2(a,t)-dist2(c,t))[0]
}

// In the playtest the watch has orders to fall back on the next town if
// its commander is wounded. He still has to fight his way out on foot.
export function prepareRetreat(b:Basin,v:RivalView){
  const siege=v.siege?.active,a=v.initiative,o=a?.officer
  if(!v.siege?.price||v.siege.stags||!siege||!o)return
  const u=b.units(1)[o.slot],post=a?.watch?.[o.slot]
  if(!post||post.serial!==o.serial||post.town!==siege.town||u.serial!==o.serial||
     !freeForRoad(b,u)||u.struckAt===undefined||u.struckAt<siege.ordered)return
  const t=fallback(b,siege.town)
  if(!t)return
  post.town=t.id
  post.target={x:t.x,y:t.y}
  delete post.defend
}

function free(b:Basin,u:Infantry){
  return freeForRoad(b,u,true)&&!u.swing&&!u.hurt&&u.stun<=0&&!b.fight.locked(u)&&
    u.slot!==b.game.heroes[1].slot&&b.game.army.chops[1]?.slot!==u.slot&&
    !b.bites.some(q=>q.side===1&&q.slot===u.slot)
}

export function beginCounter(b:Basin,v:RivalView,town:number):Counterattack|undefined{
  const a=v.initiative,o=a?.officer,team=b.teams[1],group=!team.squads[0]?1:!team.squads[1]?2:0
  if(!o||!group||v.launching||b.game.exposed[1]||hasAlarm(team,b.game.tick))return
  const roster=b.units(1),captain=roster[o.slot],base=fallback(b,town),target=base??CAMPS[1]
  const post=a?.watch?.[o.slot]
  if(captain.serial!==o.serial||captain.guard||!free(b,captain)||
     post&&post.town!==town&&b.frontier!.towns[post.town].danger)return
  // As with a full invasion, take idle field ranks and siege engines
  // before spare camp guards. Leave the reserve intact at the capital.
  const company=b.journey!.enemyCompanies?.find(c=>c.captain?.serial===captain.serial)
  const returning=new Set(company?.members.filter(m=>m.served).map(m=>m.serial))
  const reserves=roster.filter(u=>u!==captain&&free(b,u)&&(!rivalStation(b,u)||returning.has(u.serial)))
    .sort((a,c)=>Number(returning.has(c.serial))-Number(returning.has(a.serial))||
      Number(a.guard)-Number(c.guard)||dist2(a,target)-dist2(c,target))
  const size=Math.min(v.siege?.price?44:28,v.food*8,reserves.length+1-v.reserve)
  if(size<10)return
  const squad=sendDetachment(b,1,group,[captain,...reserves.slice(0,size-1)],target,o.slot)
  v.food-=Math.ceil(size/8)
  // The Stags assemble just outside the square rather than feeding
  // their cavalry into the breach before the foot soldiers catch up.
  const flag=b.frontier!.towns[town],d=Math.sqrt(dist2(flag,target))
  const approach=company?.color===0&&d>720?ground(b,{x:flag.x+(target.x-flag.x)*335/d,
    y:flag.y+(target.y-flag.y)*335/d}):undefined
  return {...squad,town,base:base?.id??-1,slot:o.slot,serial:o.serial,name:watchName(o.index),standard:company?.color,approach,
    phase:'muster',sent:size,left:size,ready:(v.siege?.price?55:90)*60}
}

function command(b:Basin,r:Counterattack){
  const q=b.teams[1].squads[r.group-1]
  if(q?.ordered===r.ordered&&q.captain===r.slot)return q
}

export function advanceCounter(b:Basin,_v:RivalView,r:Counterattack,elapsed:number){
  const q=command(b,r),roster=b.units(1),leader=roster[r.slot]
  const t=b.frontier!.towns[r.town],site=b.sites[t.site]
  const troops=r.ranks.map(m=>roster[m.slot]).filter((u,i)=>u.hp&&u.serial===r.ranks[i].serial&&u.group===r.group)
  r.left=troops.length
  if(site.owner===1){r.phase='taken';return}
  if(!leader.hp||leader.serial!==r.serial){
    const heir=b.journey!.enemyCompanies?.find(c=>c.color===r.standard)?.captain
    const next=heir&&troops.find(u=>u.serial===heir.serial&&u.slot===heir.slot)
    if(q&&heir&&next&&!r.predecessor&&r.left>r.sent*.5&&dist2(next,q.center)<310**2){
      r.predecessor=r.name
      r.slot=q.captain=next.slot
      r.serial=next.serial
      r.name=heir.name
      delete r.seen
      delete r.lastSeen
      return
    }
    r.fallen=true
  }
  if(r.fallen||r.left<=r.sent*.25){r.phase='repelled';return}
  if(!q||leader.group!==r.group){r.phase='withdraw';return}
  if(b.survey[0].live(leader)){
    r.seen=b.game.tick
    r.lastSeen={x:leader.x,y:leader.y}
  }
  if(r.phase==='muster'){
    const base=b.frontier!.towns[r.base]
    if(base&&(base.owner!==1||base.orcs||b.journey!.unliving.occupied(base))){r.phase='withdraw';return}
    if(dist2(leader,q)<280**2)musterAtFlag(b,r.group,leader,troops)
    if(elapsed<r.ready)return
    if(r.approach)Object.assign(q,r.approach,{state:'march',changed:b.game.tick})
    else Object.assign(q,{x:site.x,y:site.y,mission:'attack',site:t.site,state:'march',changed:b.game.tick})
    r.phase='march'
  }
  if(r.approach&&r.phase==='march'){
    const arrived=troops.filter(u=>dist2(u,q)<170**2).length
    if(arrived)r.forming??=elapsed
    if(elapsed-r.ready<50*60&&(!r.forming||elapsed-r.forming<6*60)&&
      arrived<r.left*.85&&(leader.struckAt??0)<r.ordered+r.ready)return
    Object.assign(q,{x:site.x,y:site.y,mission:'attack',site:t.site,state:'march',changed:b.game.tick})
    delete r.approach
  }
  if(r.phase==='march'&&troops.some(u=>dist2(u,site)<340**2))r.phase='battle'
  if(elapsed>r.ready+150*60&&q.state!=='combat')r.phase='withdraw'
}

export function endCounter(b:Basin,_v:RivalView,r:Counterattack){
  if(b.sites[b.frontier!.towns[r.town].site].owner===1)r.phase='taken'
  else if(r.phase!=='repelled')r.phase='withdraw'
  if(command(b,r))disband(b,1,r.group)
}
