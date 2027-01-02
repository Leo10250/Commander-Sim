import type { Infantry } from './army'
import type { Basin } from './basin'
import { machine, TYPES } from './content'
import { companyPriority, watchName } from './enemyCompanies'
import { RELIEF_RESERVE, type Initiative, type Response, type ResponseOption } from './initiativeTypes'
import { canReachWagon, onRoad } from './ironConvoy'
import { hasAlarm } from './kingdom'
import { CAMPS, dist2, type Vec } from './model'
import { ground } from './raids'
import type { RivalView } from './rivalEconomy'
import { watchPlan } from './rivalry'
import { freeForRoad } from './roadVigil'

export { watchName }

// One battlefield handoff per sortie. Only the soldiers who really
// served in this column can carry its orders back to the watch.
export function watchSuccessor(b:Basin,a:Initiative,r:Response){
  const prior=a.officer
  if(r.handoff||prior?.slot!==r.slot||prior.serial!==r.serial)return
  const roster=b.units(1),captain=roster[r.slot],team=b.teams[1]
  if(captain.hp||captain.serial!==r.serial||b.game.heroes[1].slot===r.slot)return
  let best=0,next:Infantry|undefined
  const deputy=b.journey?.enemyCompanies?.find(c=>c.color===0)?.lieutenant
  for(const {slot,serial} of r.ranks){
    const u=roster[slot],post=a.watch?.[slot]
    if(!u.hp||u.serial!==serial||post?.serial!==serial||post.town!==r.home||
       u.group!==r.group||u.captive||u.recovering||u.duty||u.guard||u.stun>0||
       slot===team.crew||slot===team.assetSlot||slot===b.game.heroes[1].slot||
       dist2(u,captain)>220**2)continue
    const spec=TYPES[u.kind]
    if(spec.attack==='heal'||spec.air||spec.major||machine(u.kind))continue
    const experience=u.merit+u.stands+u.rescues*2+Number((u.actionAt??-1)>=r.ordered)
    if(!experience)continue
    const score=experience+u.hp/spec.hp+(deputy?.serial===u.serial?1000:0)
    if(score>best){next=u;best=score}
  }
  if(next)return {soldier:next,index:prior.index+1}
}

export function postRivalWatch(b:Basin,town:number,units:Infantry[]){
  const state=b.journey!.conquest!.rival!.initiative!,watch=state.watch??={}
  for(const u of units)if(u.side&&freeForRoad(b,u)&&!u.guard){
    watch[u.slot]={serial:u.serial,town,target:{x:u.x,y:u.y}}
    u.rotation=undefined
  }
}

function ready(b:Basin,u:Infantry){
  return freeForRoad(b,u)&&!u.guard&&u.stun<=0&&!b.fight.locked(u)&&
    u.slot!==b.game.heroes[1].slot&&b.game.army.chops[1]?.slot!==u.slot&&
    !b.bites.some(q=>q.side===1&&q.slot===u.slot)
}

// In Solo the rival posts part of its actual reserve to its most important
// supplier. Recruits walk there from the yard and cannot leave to answer a
// call until they arrive. Keep enough ranks for the main invasion.
function staffWatch(b:Basin,v:RivalView){
  const state=v.initiative!,watch=state.watch??={},towns=b.frontier!.towns
  const roster=b.units(1)
  const company=b.journey?.enemyCompanies?.find(c=>c.color===0)
  for(const key of Object.keys(watch)){
    const p=watch[+key],u=roster[+key],t=towns[p.town]
    if(!u?.hp||u.serial!==p.serial){delete watch[+key];continue}
    if(t.owner===1&&!t.orcs&&!b.journey!.unliving.occupied(t))continue
    // Losing the home flag changes a surviving watch's post, not its
    // identity. Temporary orders still take precedence over the walk back.
    const base=company?.members.some(m=>m.serial===u.serial)&&towns
      .filter(q=>q.owner===1&&!q.danger&&!q.orcs&&!b.journey!.unliving.occupied(q))
      .sort((a,z)=>dist2(t,a)-dist2(t,z))[0]
    if(base)watch[+key]={town:base.id,serial:u.serial,target:station(b,u.slot,base)}
    else delete watch[+key]
  }
  if(v.trial||state.trial||state.active.some(r=>r.side)||b.game.exposed[1]||hasAlarm(b.teams[1],b.game.tick))return
  const source=v.sources.filter(s=>s.secure).sort((a,c)=>c.iron-a.iron||c.food-a.food)[0]
  if(!source)return
  const home=Object.values(watch)[0]?.town
  // Keep this company together. Once a forge becomes available, they can
  // relocate from a quieter supplier, but never abandon a town under attack.
  const town=towns[home??source.town]
  if(town.danger)return
  if(source.iron&&town.culture!=='forge'){
    for(const key of Object.keys(watch)){
      const p=watch[+key]
      p.town=source.town
      p.target=station(b,+key,towns[source.town])
    }
    return
  }
  const cap=Math.min(24,Math.floor(v.army/4),v.army-v.reserve-24)
  const needed=cap-Object.keys(watch).length
  if(cap<RELIEF_RESERVE+5||needed<=0)return
  const priority=companyPriority(b,0)
  const recruits=roster.filter(u=>ready(b,u)&&!watch[u.slot]&&!u.hurt&&!u.swing&&
    (dist2(u,town)<430**2||dist2(u,CAMPS[1])<510**2))
    .sort((a,c)=>priority(a)-priority(c)||dist2(a,town)-dist2(c,town)).slice(0,needed)
  postRivalWatch(b,town.id,recruits)
  for(const u of recruits)watch[u.slot].target=station(b,u.slot,town)
}

function station(b:Basin,slot:number,town:Vec){
  const angle=slot*2.4,r=90+slot%4*17
  return ground(b,{x:town.x+Math.cos(angle)*r,y:town.y+Math.sin(angle)*r})
}

// A banner on the horizon is enough to ask a neighboring town for help.
// A lone scout must get close enough to actually threaten the square.
const warningRange=410

// Only the watch still at home can shift to the threatened approach.
// Keep a rear rank on the flag while the rest form just inside the wall.
function defendWatch(b:Basin,a:Initiative,enemies:Vec[]){
  const roster=b.units(1),watch=a.watch!
  for(const id of new Set(Object.values(watch).map(p=>p.town))){
    const town=b.frontier!.towns[id]
    const front=enemies.filter(e=>dist2(town,e)<warningRange**2)
      .sort((x,y)=>dist2(town,x)-dist2(town,y))[0]
    let i=0
    for(const key in watch){
      const p=watch[key],u=roster[+key]
      if(p.town!==id)continue
      if(!front||u.group||p.rear){delete p.defend;continue}
      const angle=Math.atan2(front.y-town.y,front.x-town.x)
      const radius=Math.min(i%3===2?55:137,Math.sqrt(dist2(front,town)))
      const across=(i%7-3)*19
      p.defend=ground(b,{x:town.x+Math.cos(angle)*radius-Math.sin(angle)*across,
        y:town.y+Math.sin(angle)*radius+Math.cos(angle)*across})
      i++
    }
  }
}

// Scouts need two observations of the square to recognize a depleted
// garrison. Neither an unseen dispatch nor a single empty flag is evidence.
function observePosts(b:Basin,a:Initiative,enemies:Vec[]){
  const seen=b.survey[1],now=b.game.tick
  for(const town of b.frontier!.towns){
    const id=town.id,last=a.sightings?.[id]
    if(last&&(town.owner!==0||now-last.at>90*60))delete a.sightings![id]
    if(town.owner!==0||!seen.live(town))continue
    const {x,y}=town
    if(!seen.live({x:x-180,y})||!seen.live({x:x+180,y})||
       !seen.live({x,y:y-180})||!seen.live({x,y:y+180}))continue
    const strength=enemies.filter(u=>dist2(u,town)<225**2).length
    const posts=a.sightings??={},post=posts[id]
    // A departing company can take several sightings to clear the square.
    if(post&&strength<=8&&strength*2<=post.strength)post.open=now
    else if(post&&strength<post.strength)delete post.open
    else if(strength>=8)posts[id]={strength,at:now}
    else delete posts[id]
  }
}

export function rivalOptions(b:Basin,v:RivalView):ResponseOption[]{
  const state=v.initiative!,options:ResponseOption[]=[]
  staffWatch(b,v)
  const towns=b.frontier!.towns,roster=b.units(1),watch=state.watch!
  const hero=b.game.heroes[0],seen=b.survey[1]
  const enemies:Vec[]=b.units(0).filter(u=>u.hp&&!u.captive&&!u.recovering&&seen.live(u))
  if(hero.hp&&!hero.back&&seen.live(hero))enemies.push(hero)
  if(!v.trial)observePosts(b,state,enemies)
  defendWatch(b,state,enemies)
  if(state.active.some(r=>r.side))return options
  // The same officer leads subsequent rescues. A wounded or committed
  // officer cannot hand their name to a substitute for a single sortie.
  const prior=state.officer
  if(!prior||watch[prior.slot]?.serial!==prior.serial){
    const company=b.journey?.enemyCompanies?.find(c=>c.color===0)
    const priority=(u:Infantry)=>company?.captain?.serial===u.serial?-2:
      company?.lieutenant?.serial===u.serial?-1:u.kind==='knight'?0:u.kind==='cavalry'?1:2
    const leader=roster.filter(u=>watch[u.slot]&&ready(b,u)&&TYPES[u.kind].attack!=='heal')
      .sort((a,c)=>priority(a)-priority(c)||c.merit-a.merit||a.slot-c.slot)[0]
    if(!leader)return options
    if(company?.captain&&prior?.serial===company.captain.serial&&
      roster[prior.slot]?.serial===prior.serial&&roster[prior.slot].hp)return options
    state.officer={slot:leader.slot,serial:leader.serial,index:prior?prior.index+1:0}
  }
  const {slot,index}=state.officer!,leader=roster[slot],home=watch[slot].town,t=towns[home]
  const local=roster.filter(u=>watch[u.slot]?.town===home&&ready(b,u)&&dist2(u,t)<480**2)
  if(!local.includes(leader))return options
  const leave=Math.max(RELIEF_RESERVE,Math.ceil(local.length/3))
  if(local.length<=leave)return options
  const units=[leader,...local.filter(u=>u!==leader)].slice(0,Math.min(16,local.length-leave))
  const squads=b.teams[1].squads,group=!squads[0]?1:!squads[1]?2:0
  const alarms=new Map<number,number>()
  for(const pack of b.frontier!.horde?.packs??[])if(pack.count&&seen.live(pack)){
    alarms.set(pack.to,(alarms.get(pack.to)??0)+pack.count)
  }
  const reason=t.danger||alarms.has(home)||enemies.some(e=>dist2(e,t)<warningRange**2)?'home':!group?'busy':undefined
  const offer=(town:number,p:Vec,wagon?:number,contested=false)=>{
    const alarm=wagon===undefined
    const foes=enemies.filter(e=>dist2(e,p)<warningRange**2).length+(alarm?alarms.get(town)??0:0)
    if(alarm&&!towns[town].danger&&!alarms.has(town)&&foes<4)return
    // A blocked wagon can signal for help even out of its escorts' sight.
    // The alarm gives a location only, never hidden enemy numbers.
    if(!foes&&!contested)return
    const allies=roster.filter(u=>u.hp&&!u.recovering&&!u.captive&&!units.includes(u)&&dist2(u,p)<235**2).length
    options.push({side:1,name:watchName(index),home,town,crisis:alarm?'town':'convoy',target:{x:p.x,y:p.y},
      units,foes,allies,order:'protect',wagon,group,reason})
  }
  for(const c of v.convoys??[])if(onRoad(c)&&canReachWagon(c,units)){
    const plan=c.from===home&&watchPlan(state,c)
    if(!plan){offer(c.from,c,c.id,c.state==='contested');continue}
    const target=plan.lesson==='picket'?plan.crossing:{x:c.x,y:c.y}
    options.push({side:1,name:plan.name,home,town:c.from,crisis:'convoy',target,
      units,foes:enemies.filter(e=>dist2(e,target)<410**2).length,allies:0,order:'protect',wagon:c.id,group,reason,
      lesson:plan.lesson,raider:plan.raider,passAt:plan.remaining})
  }
  for(const town of towns)if(town.id!==home&&town.owner===1&&!town.orcs)offer(town.id,town)
  return options
}
