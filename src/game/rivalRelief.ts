import type { Infantry } from './army'
import type { Basin } from './basin'
import { TYPES } from './content'
import { RELIEF_RESERVE, type ResponseOption } from './initiativeTypes'
import { canReachWagon, onRoad } from './ironConvoy'
import { hasAlarm } from './kingdom'
import { CAMPS, dist2, type Vec } from './model'
import { ground } from './raids'
import type { RivalView } from './rivalEconomy'
import { freeForRoad } from './roadVigil'

const officers=['Rurik','Edda','Leif','Inga','Vidar','Sigrid']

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
  for(const key of Object.keys(watch)){
    const p=watch[+key],u=roster[+key],t=towns[p.town]
    if(!u?.hp||u.serial!==p.serial||t.owner!==1||t.orcs||b.journey!.unliving.occupied(t))delete watch[+key]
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
  const recruits=roster.filter(u=>ready(b,u)&&!watch[u.slot]&&!u.hurt&&!u.swing&&
    (dist2(u,town)<430**2||dist2(u,CAMPS[1])<510**2))
    .sort((a,c)=>dist2(a,town)-dist2(c,town)).slice(0,needed)
  postRivalWatch(b,town.id,recruits)
  for(const u of recruits)watch[u.slot].target=station(b,u.slot,town)
}

function station(b:Basin,slot:number,town:Vec){
  const angle=slot*2.4,r=90+slot%4*17
  return ground(b,{x:town.x+Math.cos(angle)*r,y:town.y+Math.sin(angle)*r})
}

export function rivalOptions(b:Basin,v:RivalView):ResponseOption[]{
  const state=v.initiative!,options:ResponseOption[]=[]
  staffWatch(b,v)
  const towns=b.frontier!.towns,roster=b.units(1),watch=state.watch!
  if(state.active.some(r=>r.side))return options
  // The same officer leads subsequent rescues. A wounded or committed
  // officer cannot hand their name to a substitute for a single sortie.
  const prior=state.officer
  if(!prior||watch[prior.slot]?.serial!==prior.serial){
    const priority=(u:Infantry)=>u.kind==='knight'?0:u.kind==='cavalry'?1:2
    const leader=roster.filter(u=>watch[u.slot]&&ready(b,u)&&TYPES[u.kind].attack!=='heal')
      .sort((a,c)=>priority(a)-priority(c)||c.merit-a.merit||a.slot-c.slot)[0]
    if(!leader)return options
    state.officer={slot:leader.slot,serial:leader.serial,index:prior?prior.index+1:0}
  }
  const {slot,index}=state.officer!,leader=roster[slot],home=watch[slot].town,t=towns[home]
  const local=roster.filter(u=>watch[u.slot]?.town===home&&ready(b,u)&&dist2(u,t)<480**2)
  if(!local.includes(leader))return options
  const leave=Math.max(RELIEF_RESERVE,Math.ceil(local.length/3))
  if(local.length<=leave)return options
  const units=[leader,...local.filter(u=>u!==leader)].slice(0,Math.min(16,local.length-leave))
  const squads=b.teams[1].squads,group=!squads[0]?1:!squads[1]?2:0
  const hero=b.game.heroes[0],seen=b.survey[1]
  const enemies:Vec[]=b.units(0).filter(u=>u.hp&&!u.captive&&!u.recovering&&seen.live(u))
  if(hero.hp&&!hero.back&&seen.live(hero))enemies.push(hero)
  const alarms=new Map<number,number>()
  for(const pack of b.frontier!.horde?.packs??[])if(pack.count&&seen.live(pack)){
    alarms.set(pack.to,(alarms.get(pack.to)??0)+pack.count)
  }
  const reason=t.danger||alarms.has(home)||enemies.some(e=>dist2(e,t)<300**2)?'home':!group?'busy':undefined
  const offer=(town:number,p:Vec,wagon?:number,contested=false)=>{
    const alarm=wagon===undefined
    const foes=enemies.filter(e=>dist2(e,p)<(alarm?360:410)**2).length+
      (alarm?alarms.get(town)??0:0)
    // A blocked wagon can signal for help even out of its escorts' sight.
    // The alarm gives a location only, never hidden enemy numbers.
    if(!foes&&!contested)return
    const allies=roster.filter(u=>u.hp&&!u.recovering&&!u.captive&&!units.includes(u)&&dist2(u,p)<235**2).length
    options.push({side:1,name:officers[index%officers.length],home,town,crisis:alarm?'town':'convoy',target:{x:p.x,y:p.y},
      units,foes,allies,order:'protect',wagon,group,reason})
  }
  for(const c of v.convoys??[])if(onRoad(c)&&canReachWagon(c,units))offer(c.from,c,c.id,c.state==='contested')
  for(const town of towns)if(town.id!==home&&town.owner===1&&!town.orcs&&(town.danger||alarms.has(town.id)))offer(town.id,town)
  return options
}
