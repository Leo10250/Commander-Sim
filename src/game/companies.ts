import type { Infantry } from './army'
import type { Basin } from './basin'
import { holdsTown } from './captainFront'
import { machine, TYPES, type Kind } from './content'
import type { Drill, LegionView } from './legion'
import { correctRoll,recordLoss } from './memorial'
import { dist2, type Vec } from './model'

type Soldier={slot:number;serial:number}
type Officer=Soldier & {name:string;role:Kind}
type Tenure={name:string;role:Kind;since:number;victories:number;ended?:number}
type Honour={battle:'capture'|'defense'|'convoy'|'pass';town:number;at:number;captain?:string;served:number}
export type MilitaryCompany={
  primary:boolean;color:number;drill:Drill;home:number;rebuildingFrom?:number
  members:(Soldier & {generation:number;name?:string})[];captain?:Officer;lineage:Tenure[]
  founded:number;joined:number;lost:number;victories:number;honours:Honour[]
  fallen?:Vec & {at:number}
}
export type CompanyReport={kind:'company';event:'formed'|'inherited'|'lost';color:number;name:string;town:number;size:number;previous?:string}

const same=(u:Infantry,m:Soldier)=>u.slot===m.slot&&u.serial===m.serial
const identity=({slot,serial}:Infantry)=>({slot,serial})
const tradition:Drill[]=['iron','root','mountain','sky']
const worthy=(u:Infantry)=>u.merit>=3||u.rescues>0||u.stands>0
const score=(u:Infantry)=>u.merit+u.rescues*2+u.stands+u.hp/TYPES[u.kind].hp
const best=(row:Infantry[])=>row.sort((a,b)=>score(b)-score(a)||a.slot-b.slot)[0]
const free=(b:Basin,u:Infantry)=>(!b.game.partner||u.captain===b.game.seatId)&&!!u.hp&&!u.away&&!u.captive&&!u.duty&&!u.recovering&&!u.guard&&
  !b.frontier!.view.comrades?.[u.slot]&&!TYPES[u.kind].major&&!TYPES[u.kind].air&&u.slot!==b.game.heroes[0].slot

export function companyOf(l:LegionView|undefined,u:Infantry){
  return l?.companies?.find(c=>c.members.some(m=>same(u,m)))
}

// Deployment is a temporary order. The roll follows a soldier's life,
// regardless of squad number, posting, promotion or the order currently held.
export function enlist(b:Basin,c:MilitaryCompany,u:Infantry){
  const member:MilitaryCompany['members'][number]={...identity(u),generation:Math.max(1,c.lineage.length)}
  if(!machine(u.kind))member.name=b.journey!.legion.trainCompany(u,c.drill,c.captain&&same(u,c.captain)?c.captain.name:undefined)
  c.members.push(member)
  c.joined++
}

function notice(b:Basin,c:MilitaryCompany,event:CompanyReport['event'],previous?:string){
  b.journey!.report({kind:'company',event,color:c.color,town:c.home,size:c.members.length,
    name:c.lineage.at(-1)!.name,previous})
}

function command(b:Basin,c:MilitaryCompany,u:Infantry,name:string){
  if(c.captain&&same(u,c.captain))return
  c.captain={...identity(u),name,role:u.kind}
  c.lineage.push({name,role:u.kind,since:b.game.tick,victories:0})
  if(!c.members.some(m=>same(u,m)))enlist(b,c,u)
  delete c.fallen
}

export function foundCompany(b:Basin,color:number,home:number,leader:Infantry,name:string,row:Infantry[],staged=false){
  const l=b.journey!.legion.view!,all=l.companies??=[]
  if(all.some(c=>c.color===color)||companyOf(l,leader))return
  const c:MilitaryCompany={color,primary:color===l.color,home,drill:tradition[color],members:[],lineage:[],
    founded:b.game.tick,joined:0,lost:0,victories:0,honours:[]}
  all.push(c)
  command(b,c,leader,name)
  for(const u of row)if(u.hp&&!companyOf(l,u))enlist(b,c,u)
  if(!staged)notice(b,c,'formed')
  return c
}

// The Legion owns the physical founding banner and its recovery rules.
// Record its transfer here once, including handoffs outside an active siege.
export function inheritCompany(b:Basin,l:LegionView,u:Infantry){
  const c=l.companies?.find(c=>c.primary)
  if(!c)return
  const prior=c.lineage.at(-1)!
  command(b,c,u,l.name)
  const war=b.journey!.conquest?.rival
  if(!war?.siege?.active?.handoff&&!war?.raid?.handoff)notice(b,c,'inherited',prior.name)
}

export function leaveCompany(b:Basin,l:LegionView,u:Infantry,name?:string){
  const c=companyOf(l,u)
  if(!c)return
  const member=c.members.find(m=>same(u,m))!
  recordLoss(b,l,c,u,member.name??name)
  const officer=c.captain&&same(u,c.captain)?c.captain.name:undefined
  c.members=c.members.filter(m=>!same(u,m))
  c.lost++
  if(c.captain&&same(u,c.captain)){
    c.lineage.at(-1)!.ended=b.game.tick
    c.fallen={x:u.x,y:u.y,at:b.game.tick}
    delete c.captain
  }
  if(!c.members.length)notice(b,c,'lost')
  return {color:c.color,generation:member.generation,officer,name:member.name??name}
}

export function restoreMember(l:LegionView,u:Infantry,prior:NonNullable<ReturnType<typeof leaveCompany>>){
  const c=l.companies?.find(c=>c.color===prior.color)
  if(!c||companyOf(l,u))return
  // The original life was rescued. Do not count it as a new enlistment.
  correctRoll(l,u)
  c.members.push({...identity(u),generation:prior.generation,...(prior.name?{name:prior.name}:{})})
  c.lost--
  if(!c.captain&&c.fallen&&prior.officer&&c.lineage.at(-1)?.name===prior.officer){
    c.captain={...identity(u),name:prior.officer,role:u.kind}
    delete c.lineage.at(-1)!.ended
    delete c.fallen
  }
}

function honour(b:Basin,c:MilitaryCompany,battle:Honour['battle'],town:number,served:number){
  // The soldiers may finish the capture while the standard is still on the ground.
  if(c.captain)c.lineage.at(-1)!.victories++
  c.victories++
  c.honours.push({battle,town,served,captain:c.captain?.name,at:b.game.tick})
  if(c.honours.length>12)c.honours.splice(1,1)
}

// A distant company's history does not grow when the player wins elsewhere.
export function companyVictory(b:Basin,battle:Honour['battle'],town:number,point:Vec){
  const roster=b.units(0)
  function awards(){
    for(const c of b.journey?.legion.view?.companies??[]){
      const served=c.members.filter(m=>{
        const u=roster[m.slot]
        return u.hp&&same(u,m)&&!u.recovering&&!u.captive&&dist2(u,point)<380**2
      }).length
      if(served>=2)honour(b,c,battle,town,served)
    }
  }
  awards()
  if(b.game.partner&&!b.realms)b.game.withPartner(awards)
}

// Homecoming places the survivors beside everyone who stayed at the gate.
// Credit only the returning lives from this particular expedition.
export function passVictory(b:Basin,survivors:Set<number>){
  const roster=b.units(0)
  for(const c of b.journey!.legion.view?.companies??[]){
    const served=c.members.filter(m=>survivors.has(m.slot)&&same(roster[m.slot],m)).length
    if(served>=2)honour(b,c,'pass',c.home,served)
  }
}

// A new generation does not need a second, competing squad assignment.
// These officers move under precisely the same field orders as their peers.
function raiseColors(b:Basin,c:MilitaryCompany){
  const flag=c.fallen
  if(!flag||c.primary||b.game.tick-flag.at<138)return
  const ranks=c.members.map(m=>b.units(0)[m.slot]).filter(u=>free(b,u)&&!machine(u.kind))
  const close=ranks.filter(u=>dist2(u,flag)<220**2)
  const heir=best(close.filter(worthy))??best(close)
  if(!heir)return
  const prior=c.lineage.at(-1)!.name
  command(b,c,heir,b.journey!.legion.officerName(heir))
  notice(b,c,'inherited',prior)
}

const affinity=(u:Infantry)=>TYPES[u.kind].attack==='heal'?1:TYPES[u.kind].reach>=100?3:
  ['armored','shield','knight'].includes(u.kind)?2:0

export function advanceCompanies(b:Basin,l:LegionView){
  const j=b.journey!,roster=b.units(0)
  for(const c of l.companies??[]){
    // Also handle conversion or reassignment of a roster slot without a death callback.
    for(const m of c.members){
      const u=roster[m.slot]
      if(!same(u,m)||!u.hp&&b.game.heroes[0].slot!==m.slot){
        if(same(u,m))leaveCompany(b,l,u)
        else{
          c.members=c.members.filter(other=>other!==m)
          c.lost++
          if(c.captain?.slot===m.slot){
            c.lineage.at(-1)!.ended=b.game.tick
            const p=l.fallen&&c.primary?l.fallen:roster[c.members[0]?.slot]??u
            c.fallen={x:p.x,y:p.y,at:b.game.tick}
            delete c.captain
          }
          if(!c.members.length)notice(b,c,'lost')
        }
      }
    }
    raiseColors(b,c)
  }
  if(!j.founded||j.conquest?.rival?.trial||!j.opening||b.game.tick%60)return
  delete l.muster
  const captain=roster[l.captain]
  const available=(u:Infantry)=>free(b,u)&&!u.group&&!machine(u.kind)
  const veteran=(u:Infantry)=>worthy(u)||j.legion.tested(u)
  // Membership does not issue a movement order. Guards can swear together
  // at a post without being recalled to the hero or abandoning the town.
  const unbound=roster.filter(u=>available(u)&&!companyOf(l,u))
  const home=(u:Infantry)=>j.legion.hometown(u)??l.origin??j.seat
  if(!l.companies?.length){
    if(!captain||!available(captain)){
      l.muster={present:0,veteran:false,waiting:'flag'}
      return
    }
    const sworn=unbound.filter(u=>l.members.includes(u.slot)&&u!==captain&&dist2(captain,u)<460**2)
    l.muster={present:sworn.length+1,veteran:sworn.some(veteran)}
    if(sworn.length<5||!l.muster.veteran)return
    const deputy=l.lieutenant?.slot
    sworn.sort((a,z)=>Number(z.slot===deputy)-Number(a.slot===deputy)||score(z)-score(a))
    // Leave a cadre for the next standard instead of enrolling every veteran.
    const size=Math.min(sworn.length,15,Math.max(11,sworn.length-6))
    const next=sworn.findLast(u=>u.slot!==deputy&&veteran(u))
    if(next&&size<sworn.length&&sworn.some(u=>u!==next&&veteran(u)))sworn.push(...sworn.splice(sworn.indexOf(next),1))
    foundCompany(b,l.color,home(captain),captain,l.name,sworn.slice(0,size))
    l.muster={present:sworn.length-size,veteran:sworn.slice(size).some(veteran),waiting:'win'}
    return
  }
  // A second company can assemble around its own veteran on the other
  // frontier, even if the original captain is out on a siege.
  const last=l.companies.findLast(c=>c.members.length)
  const recruits=unbound.filter(u=>u.slot!==l.lieutenant?.slot)
  if(last&&l.companies.length<4){
    const leaders=recruits.filter(veteran).sort((a,z)=>score(z)-score(a))
    const nearby=(leader:Infantry)=>recruits.filter(u=>dist2(leader,u)<460**2)
    const leader=leaders.find(u=>nearby(u).length>=6)??leaders[0]
    const row=leader?nearby(leader):recruits
    l.muster={present:row.length,veteran:!!leader,waiting:last.victories?undefined:'win'}
    if(last.victories&&leader&&row.length>=6){
      const colors=[0,1,2,3].filter(color=>!l.companies!.some(c=>c.color===color))
      const color=colors.includes(affinity(leader))?affinity(leader):colors[0]
      row.sort((a,z)=>Number(affinity(z)===color)-Number(affinity(a)===color))
      foundCompany(b,color,home(leader),leader,j.legion.officerName(leader),row.filter(u=>u!==leader).slice(0,15))
      delete l.muster
    }
  }
  // A captured hometown remains on the colours and in the memorials.
  // An heir can bring fellow townspeople until the original flag returns.
  for(const c of l.companies){
    delete c.rebuildingFrom
    if(!c.captain)continue
    const leader=roster[c.captain.slot]
    const towns=b.frontier!.towns,origin=towns[c.home],birth=j.legion.hometown(leader)
    if(origin&&!holdsTown(b,origin)&&birth!==undefined&&birth!==c.home&&towns[birth]&&holdsTown(b,towns[birth]))
      c.rebuildingFrom=birth
    if(c.members.length>=16||!available(leader))continue
    // Keep enough soldiers for a 12-person siege before reserving a cadre.
    if(c===last&&c.members.length>=12&&l.muster?.veteran)continue
    const near=unbound.filter(u=>!companyOf(l,u)&&dist2(leader,u)<210**2)
    const recruit=near.find(u=>j.legion.hometown(u)===c.home)??
      (c.rebuildingFrom===undefined?undefined:near.find(u=>j.legion.hometown(u)===c.rebuildingFrom))
    if(recruit)enlist(b,c,recruit)
  }
}

export function companyHistory(b:Basin,guard:MilitaryCompany,hunters:MilitaryCompany){
  // Checkpoint backstory only. Later entries come from actual fighting.
  hunters.lineage.unshift({name:'Rowan',role:'archer',since:0,ended:hunters.founded,victories:1})
  for(const m of hunters.members.slice(8))m.generation=2
  hunters.victories++
  hunters.honours.push({battle:'defense',town:hunters.home,served:8,captain:'Rowan',at:0})
  honour(b,guard,'pass',guard.home,guard.members.length)
}
