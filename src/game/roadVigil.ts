import type { Infantry } from './army'
import type { Basin } from './basin'
import { machine, TYPES, type Dispatch, type Kind } from './content'
import { roadPoint } from './kingsRoad'
import { dist2, type Side, type Vec } from './model'
import type { MountainPass } from './mountainPass'
import { ground } from './raids'
import { rivalStation } from './initiativeTypes'
import { center, disband } from './squads'

type Choice='delegate'|'lead'|'stay'
type Soldier={slot:number;serial:number}
type Detachment={group:number;ordered:number;ranks:Soldier[]}
export type VigilReport={
  kind:'vigil';town:number;name:string;role:Kind;event:'sent'|'held'|'lost'|'cleared'|'delivery'
  sent:number;left:number;foes:number;keeper?:boolean;assisted?:boolean;fallen?:boolean
}
export type RoadVigil=Vec&Soldier&{
  town:number;name:string;kind:Kind;deed:'pass'|'banner';kills:number;owner?:Side
  phase:'offer'|'march'|'battle'|'held'|'lost';order?:Choice
  available:number;reason?:'busy'|'few'|'squad'
  sent:number;left:number;startFoes:number;foes:number
  tactic?:'rally'|'hold'|'intercept'|'withdraw'
  point?:Vec;column?:Vec;meeting?:Vec;assisted?:boolean;fallen?:boolean;keeper?:boolean
  ended?:number;cleared?:number;delivery?:number
  raid:Detachment;watch?:Detachment;contact?:boolean;occupied:number;elapsed:number
}

const xy=({x,y}:Vec)=>({x,y})
const identity=({slot,serial}:Infantry)=>({slot,serial})
const alive=(u:Infantry,s:Soldier)=>u.serial===s.serial&&u.hp>0
const limit=20
export const vigilInterval=10
export const blockadeTicks=12*60

function record(b:Basin,v:RoadVigil,event:VigilReport['event']){
  const {town,name,kind:role,sent,left,startFoes:foes,keeper,assisted,fallen}=v
  b.journey!.report({kind:'vigil',event,town,name,role,sent,left,foes,keeper,assisted,fallen})
}

// Reserve a normal guard order. A later command can always replace it.
// The campaign graph saves just the original identities, never copies of soldiers.
export function sendDetachment(b:Basin,side:Side,group:number,units:Infantry[],to:Vec,captain?:number):Detachment{
  const ordered=b.game.tick
  const q:Dispatch={...xy(to),mission:'guard',site:-1,post:-1,captain,
    start:units.length,left:units.length,center:center(units,to),state:'march',ordered,changed:ordered}
  if(captain!==undefined)q.banner={}
  b.teams[side].squads[group-1]=q
  for(const u of units){
    if(!side)b.journey!.banners!.borrow(u)
    u.group=group
    u.guard=false
    u.rotation=undefined
  }
  return {group,ordered,ranks:units.map(identity)}
}

function command(b:Basin,side:Side,d:Detachment){
  const q=b.teams[side].squads[d.group-1]
  if(q?.ordered===d.ordered&&q.mission==='guard')return q
}

function survivors(b:Basin,side:Side,d:Detachment){
  const roster=b.units(side)
  return d.ranks.filter(s=>alive(roster[s.slot],s)).map(s=>roster[s.slot])
}

export function freeForRoad(b:Basin,u:Infantry,allowEngine=false){
  if(!u.side&&b.game.partner&&u.captain!==b.game.seatId)return false
  const team=b.teams[u.side]
  return u.hp>0&&!u.away&&!u.group&&!u.duty&&!u.captive&&!u.recovering&&!TYPES[u.kind].major&&
    (allowEngine||!machine(u.kind))&&!TYPES[u.kind].air&&u.slot!==team.crew&&u.slot!==team.assetSlot
}

function muster(b:Basin,v:RoadVigil){
  const j=b.journey!,army=j.banners!,captain=b.units(0)[v.slot]
  const ready=(u:Infantry)=>{
    if(!freeForRoad(b,u)||army.stationed(u)||b.frontier!.view.comrades?.[u.slot])return false
    const stance=army.tactics.directive(u)
    return !stance||stance==='follow'
  }
  const troops=b.units(0).filter(u=>u!==captain&&ready(u))
    .sort((a,c)=>dist2(a,captain)-dist2(c,captain))
  // Bring a field medic when one is available. Leave the town watch,
  // companions and units holding another position where the player put them.
  const medic=troops.findIndex(u=>TYPES[u.kind].attack==='heal')
  if(medic>=limit-1)troops.unshift(...troops.splice(medic,1))
  const present=alive(captain,v)&&ready(captain)
  const group=present?[captain,...troops.slice(0,limit-1)]:[]
  v.available=group.length
  v.reason=!present?'busy':group.length<6?'few':
    !b.teams[0].squads.includes(null)?'squad':undefined
  return group
}

export function ownsVigil(b:Basin,v:RoadVigil){
  return !b.game.partner||(v.owner??b.units(0)[v.slot]?.captain??0)===b.game.seatId
}

function volunteer(b:Basin,s:MountainPass){
  const flag=b.journey!.legion.view
  if(!flag||flag.captain<0)return
  const u=b.units(0)[flag.captain]
  if(!u?.hp||u.away||b.game.partner&&(u.captain??0)!==b.game.seatId)return
  const old=s.log?.veteran
  // Old campaign saves recorded a name before they recorded roster IDs.
  const pass=old?.name===flag.name&&(old.serial===undefined||old.serial===u.serial&&old.slot===u.slot)
  return {u,name:flag.name,veteran:pass?old:undefined}
}

// The pass survivor gets first refusal. If both officers have the same
// claim, ask the ruler who commissioned the wagon. There is only one raid.
function begin(b:Basin,s:MountainPass){
  const r=s.road!,team=b.teams[1],g=b.game
  if(!r.trips||r.phase!=='rest'||r.progress<12*60||r.stopped||
    team.squads[1]&&!team.squads[1].scout||g.exposed[1])return
  const local=volunteer(b,s)
  if(g.partner&&!b.realms){
    const other=g.withPartner(()=>volunteer(b,b.journey!.pass!))
    if(other&&(!local||other.veteran&&!local.veteran||
      !!other.veteran===!!local.veteran&&r.bannerSeat===other.u.captain))
      return g.withPartner(()=>launch(b,b.journey!.pass!,other))
  }
  if(local)launch(b,s,local)
}

// Muster on the enemy's side of the map and march the whole distance,
// using the rival's recon slot.
function launch(b:Basin,s:MountainPass,officer:NonNullable<ReturnType<typeof volunteer>>){
  const {u,name,veteran}=officer,r=s.road!,team=b.teams[1]
  const site=ground(b,xy(roadPoint(r.path,Math.min(320,r.length*.35))))
  const rivals=b.units(1).filter(m=>freeForRoad(b,m)&&!rivalStation(b,m)&&TYPES[m.kind].attack!=='heal')
    .sort((a,c)=>dist2(a,site)-dist2(c,site)).slice(0,16)
  if(rivals.length<6)return
  if(team.squads[1])disband(b,1,2)
  const raid=sendDetachment(b,1,2,rivals,site)
  const v:RoadVigil={...site,...identity(u),name,kind:u.kind,town:r.town,
    ...(b.game.partner&&{owner:b.game.seatId}),
    deed:veteran?'pass':'banner',kills:veteran?.kills??0,phase:'offer',available:0,
    sent:0,left:0,startFoes:rivals.length,foes:rivals.length,point:xy(u),
    column:center(rivals,site),raid,occupied:0,elapsed:0}
  muster(b,v)
  // A nearby officer steps clear of the massed ranks to speak. This
  // never teleports a distant officer or overrides a field order.
  const h=b.game.heroes[0]
  if(!v.reason&&dist2(h,u)<280**2&&h.order==='follow'&&!b.game.army.closest(1,h,400))
    v.meeting=ground(b,{x:h.x+176,y:h.y-40})
  s.vigil=v
}

export function decideVigil(b:Basin,v:RoadVigil,order:Choice){
  if(v.phase!=='offer'||!ownsVigil(b,v))return false
  if(order==='delegate'){
    const group=muster(b,v)
    if(v.reason)return false
    v.watch=sendDetachment(b,0,b.teams[0].squads.indexOf(null)+1,group,v,v.slot)
    v.sent=v.left=group.length
    v.tactic='rally'
    record(b,v,'sent')
  }
  v.phase='march'
  delete v.meeting
  v.order=order
  return true
}

function release(b:Basin,v:RoadVigil){
  const q=v.watch&&command(b,0,v.watch)
  if(q&&q.captain===v.slot)b.journey!.banners!.resumeOrder(q)
}

function lift(b:Basin,v:RoadVigil){
  const q=command(b,1,v.raid)
  if(q)q.mission='return'
  delete v.column
  if(v.phase==='lost'){
    v.cleared=b.game.tick
    record(b,v,'cleared')
    return
  }
  v.phase='held'
  v.ended=b.game.tick
  if(v.watch&&v.contact&&!v.assisted&&!v.fallen&&v.tactic!=='withdraw'&&
    command(b,0,v.watch)&&b.units(0)[v.slot].group===v.watch.group)v.keeper=true
  release(b,v)
  record(b,v,'held')
}

function lead(b:Basin,v:RoadVigil,rivals:Infantry[]){
  const watch=v.watch!
  const survivorsNow=survivors(b,0,watch)
  v.left=survivorsNow.length
  const q=command(b,0,watch)
  const troops=survivorsNow.filter(u=>u.group===watch.group)
  if(!q||q.captain!==v.slot||!troops.some(u=>u.slot===v.slot)||troops.length<=v.sent*.25){
    v.tactic='withdraw'
    release(b,v)
    return
  }
  // Gather the tail before meeting the attackers. A captain who knows
  // the pass can sally down the road instead of waiting at the waypoint.
  const head=b.units(0)[v.slot]
  const nearest=rivals.reduce((a,c)=>dist2(c,head)<dist2(a,head)?c:a)
  const near=dist2(nearest,head)
  const formed=troops.filter(u=>dist2(u,head)<280**2).length>=troops.length*.55
  if(near<290**2&&troops.some(u=>u.hurt>0||u.swing>0))v.contact=true
  if(near<260**2||formed&&dist2(nearest,v)<(v.deed==='pass'?510:340)**2){
    v.tactic='intercept'
    Object.assign(q,xy(nearest))
  }else if(!formed&&dist2(head,v)<380**2){
    v.tactic='rally'
    Object.assign(q,xy(center(troops,head)))
  }else{
    v.tactic=dist2(head,v)<190**2?'hold':'rally'
    Object.assign(q,xy(v))
  }
}

export function advanceVigil(b:Basin,s:MountainPass){
  const v=s.vigil
  if(!v)return begin(b,s)
  const captain=b.units(0)[v.slot]
  v.point=alive(captain,v)?xy(captain):undefined
  if(v.phase==='held'||v.cleared!==undefined)return
  if(!ownsVigil(b,v))return b.game.withPartner(()=>advanceWatch(b,v,captain))
  advanceWatch(b,v,captain)
}

function advanceWatch(b:Basin,v:RoadVigil,captain:Infantry){
  if(v.phase!=='lost'&&!v.point)v.fallen=true
  const h=b.game.heroes[0]
  if(v.phase==='offer'){
    muster(b,v)
    if(v.meeting&&(dist2(v.meeting,h)>265**2||h.order!=='follow'||v.reason||captain.hurt))delete v.meeting
  }
  const raid=command(b,1,v.raid)
  const rivals=raid?survivors(b,1,v.raid).filter(u=>u.group===v.raid.group):[]
  v.foes=rivals.length
  if(v.watch&&v.phase!=='lost'){
    if(v.tactic!=='withdraw'&&rivals.length)lead(b,v,rivals)
    else v.left=survivors(b,0,v.watch).length
  }
  const engaged=rivals.some(u=>u.hurt>0||u.swing>0)
  const heroes=b.game.partner&&!b.realms?[h,b.game.partner]:[h]
  if(v.phase!=='lost'&&(engaged||v.contact)&&heroes.some(p=>p.hp&&!p.away&&rivals.some(u=>dist2(u,p)<440**2)))v.assisted=true
  if(v.foes<=Math.floor(v.startFoes*.2))return lift(b,v)
  v.column=center(rivals,v)
  if(v.phase==='lost')return
  v.elapsed+=vigilInterval
  const onRoad=rivals.some(u=>dist2(u,v)<170**2)
  if(v.phase==='march'&&(onRoad||engaged&&v.contact))v.phase='battle'
  const defended=heroes.some(p=>p.hp&&!p.away&&dist2(p,v)<310**2)||!!b.game.army.closest(0,v,310)
  // Occupation requires bodies on the road and time without opposition.
  // Delays while the player is in the pass cannot resolve a frozen battle.
  v.occupied=onRoad&&!defended&&!engaged?v.occupied+vigilInterval:0
  if(v.occupied>=blockadeTicks){
    v.phase='lost'
    v.ended=b.game.tick
    release(b,v)
    record(b,v,'lost')
  }else if(!engaged&&v.elapsed>180*60&&!v.occupied){
    // A stranded column or a standoff outside attack range must not
    // freeze trade forever. No independent victory for a timed retreat.
    delete v.contact
    lift(b,v)
  }
}

export function protectedDelivery(b:Basin,deliveries:number){
  const v=b.journey!.pass?.vigil
  if(v&&v.delivery===undefined&&(v.phase==='held'||v.cleared!==undefined)){
    v.delivery=deliveries
    record(b,v,'delivery')
  }
}
