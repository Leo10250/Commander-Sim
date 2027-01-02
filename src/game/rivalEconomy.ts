import { activity } from './activity'
import type { Basin } from './basin'
import { diagnostics } from './diagnosticHooks'
import { TYPES, type Kind } from './content'
import { specialty, volunteer } from './frontierRule'
import { hasAlarm } from './kingdom'
import { CAMPS } from './model'
import { baseLimit } from './muster'
import { advanceConvoys, dispatchIron, launchConvoy, onRoad, type IronConvoy } from './ironConvoy'
import type { Vec } from './model'
import { advanceCaptainRaid, type RaidOrders } from './captainRaid'
import { advanceInitiative } from './initiative'
import { advanceSiege } from './captainSiege'
import { advanceOccupation } from './occupation'
import { prepareRetreat } from './counterattack'
import { advanceEnemyCompanies } from './enemyCompanies'
import { advanceOffensive } from './offensive'
import { reinforceTide } from './tide'
import { rememberRoad } from './rivalry'
import { rivalStation } from './initiativeTypes'

type Forecast = {planned:number; heavy:number}
export type RivalSource = {
  town:number; kind:Kind; food:number; iron:number; people:number
  held:boolean; secure:boolean; known:boolean; alert?:'unsafe'|'settling'|'depleted'
  without?:Forecast; sent?:number; armored?:number; at?:number
  dispatched?:number; reinforce?:boolean; reported?:boolean; lostAt?:number
}
export type RivalView = Forecast & RaidOrders & {
  tide?:import('./tide').Tide
  offensive?:import('./offensive').Offensive
  companies?:import('./enemyCompanies').EnemySighting[]
  siege?:import('./captainSiege').SiegeFront
  initiative?:import('./initiativeTypes').Initiative
  marshal?:import('./marshal').Marshal
  army:number; capacity:number; reserve:number
  food:number; iron:number; foodCap:number; ironCap:number
  next:number; period:number; wave:number; sources:RivalSource[]
  last?:{at:number; count:number; armored:number; denied?:number; captain?:string}
  convoys?:IronConvoy[]; raidTrial?:boolean
  capital:number; waveLimit:number; mobilize:number; marchCost:number
  launching?:boolean; trial?:boolean
}
export type RivalReport =
  | import('./enemyCompanies').EnemyReport
  | import('./initiativeTypes').InitiativeReport
  | import('./captainSiege').SiegeReport
  | import('./marshal').MarshalReport
  | import('./captainRaid').RaidReport
  | import('./ironConvoy').ConvoyReport
  | {kind:'rivalDraft';count:number;armored:number;army:number;town?:number;denied?:number;captain?:string}
  | {kind:'rivalSupply';town:number;held:boolean;iron:number;food:number;stock:number}

const second=60
function start(now:number,trial=false):RivalView {
  return {
    army:0,capacity:0,reserve:0,food:trial?10:4,iron:0,foodCap:36,ironCap:12,
    next:now+(trial?20:60)*second,period:(trial?45:60)*second,wave:0,sources:[],
    planned:0,heavy:0,capital:0,waveLimit:0,mobilize:0,marchCost:0,trial
  }
}

// Both the displayed cost of a campaign and the actual order use these ranks.
export function rivalRanks(b:Basin){
  const t=b.teams[1]
  return b.units(1).filter(u=>u.hp&&!u.duty&&!u.recovering&&!u.captive&&
    u.slot!==t.crew&&u.slot!==t.assetSlot&&!TYPES[u.kind].major&&
    !rivalStation(b,u)&&(!u.group||u.group===3||u.group===1&&t.squads[0]?.convoy===undefined&&
      t.squads[0]?.ironConvoy===undefined&&t.squads[0]?.captain===undefined))
}

function survey(b:Basin,v:RivalView,away:boolean){
  const g=b.game,j=b.journey!,team=b.teams[1]
  const safe=!g.exposed[1]&&!hasAlarm(team,g.tick)&&activity(team.evacuation,g.tick)==='productive'
  v.army=g.army.count(g.heroes[1])
  v.capital=safe?2:0
  v.waveLimit=6+2*team.era
  for(const t of b.frontier!.towns){
    const held=t.owner===1&&!t.orcs&&!j.unliving.occupied(t)
    let s=v.sources.find(p=>p.town===t.id)
    const changed=s?.held!==held
    if(!s){
      if(!held)continue
      s={town:t.id,kind:specialty[t.culture],food:0,iron:0,people:0,secure:false,held,known:false}
      v.sources.push(s)
    }
    s.kind=specialty[t.culture]
    if(changed)s.lostAt=!held&&t.owner===0?g.tick:undefined
    s.held=held
    s.known ||= !!v.trial||t.owner===0||b.survey[0].known(t)
    s.iron=t.culture==='forge'?2+t.rank:0
    s.food=t.culture==='orchard'?5+t.rank:2+Math.floor(t.rank/2)
    s.alert=!held?undefined:t.danger?'unsafe':g.tick-t.changed<20*second?'settling':
      t.population<=8?'depleted':undefined
    s.secure=held&&!s.alert
    s.people=s.secure?Math.min(t.population-8,2+Math.min(t.rank,2)):0
    if(changed&&s.known&&!away&&(v.wave||!held))
      j.report({kind:'rivalSupply',town:t.id,held,iron:s.iron,food:s.food,stock:v.iron})
  }
  // Intercept one supply manifest. This reveals the source, never the
  // surrounding land, garrison, or location of a marching column.
  const lead=v.sources.filter(s=>s.held).sort((a,c)=>c.iron-a.iron||c.food-a.food)[0]
  if(lead)lead.known=true
}

// Project one collection and one draft. The journal's "if taken" numbers
// run this exact calculation with a single source removed. Surviving
// soldiers and stored iron remain even if the last forge changes hands.
function budget(b:Basin,v:RivalView,omit?:RivalSource){
  const t=b.teams[1],m=t.muster!,base=baseLimit(t.era)
  let food=v.food+v.capital,iron=v.iron,people=v.capital,capacity=24+12*t.era
  for(const s of v.sources){
    if(s===omit||!s.held)continue
    const town=b.frontier!.towns[s.town]
    capacity+=12+5*town.rank+Math.floor(Math.min(24,town.population)/4)
    if(!s.secure)continue
    food+=s.food
    // The original Westforge rehearsal measures the effect of taking
    // a flag. In the campaign only a delivered load enters the stores.
    if(!v.convoys)iron+=s.iron
    people+=s.people
  }
  capacity=Math.min(b.fieldLimit(1),capacity)
  food=Math.min(v.foodCap,food)
  iron=Math.min(v.ironCap,iron)
  const slots=Math.max(0,base-m.entered)+Math.min(m.eligible,b.game.army.reserves[1])
  const planned=Math.max(0,Math.min(capacity-v.army,slots,food,people,v.waveLimit))
  return {planned,heavy:Math.min(iron,planned),food,iron,capacity,slots,people}
}

function draft(b:Basin,v:RivalView,away:boolean){
  const g=b.game,plan=budget(b,v),m=b.teams[1].muster!
  v.food=plan.food
  v.iron=plan.iron
  let count=0,armored=0,forge:number|undefined
  const camp={...CAMPS[1],recruits:m.entered}
  const raise=(s?:RivalSource)=>{
    if(count>=plan.planned)return
    const town=s&&b.frontier!.towns[s.town],point=town??camp
    const u=volunteer(b,point,1,true)
    if(!u)return
    if(v.iron){
      b.train(u,'knight')
      armored++
      v.iron--
      if(s)s.armored=(s.armored??0)+1
    }else if(!town||!b.journey!.guilds.enlist(u,town)){
      const local=s&&s.kind!=='knight'&&point.recruits%3===0?s.kind:undefined
      b.train(u,local??(['archer','warrior','pike','shield'] as const)[point.recruits%4])
    }
    if(town&&s){
      town.population--
      town.enlisted=g.tick
      if(v.tide?.phase==='rally')reinforceTide(b,u,town.id)
      s.sent=(s.sent??0)+1
    }
    point.recruits++
    v.food--
    count++
  }
  for(const s of [...v.sources].sort((a,c)=>c.iron-a.iron)){
    s.sent=s.armored=0
    s.at=g.tick
    if(!v.convoys&&s.secure&&s.iron&&s.known)forge??=s.town
    for(let i=0;i<s.people;i++)raise(s)
  }
  for(let i=0;i<v.capital;i++)raise()
  if(count){
    b.strengths[1]=g.army.count(g.heroes[1])
    b.teams[1].ground=b.onGround(1)
    g.army.refreshRoster(b)
    m.at=g.tick
    m.sent=count
  }
  // Compare the actual number of soldiers raised with the armor we
  // could have issued had the missing cargo arrived. Banked iron counts.
  const loads=v.convoys?.filter(c=>c.due===v.next)??[]
  const raids=loads.filter(c=>c.state==='captured')
  const missing=raids.reduce((sum,c)=>sum+c.iron,0)
  const denied=Math.max(0,Math.min(count,v.ironCap,plan.iron+missing)-armored)
  // Attribute a draft only if a single captain caused the entire shortfall.
  const first=raids[0]?.raider,history=first&&g.partner?g.asCaptain(first.owner??0,()=>v.raidHistory):v.raidHistory
  const captain=first&&raids.every(c=>c.raider?.serial===first.serial&&c.raider.slot===first.slot&&!c.raider.assisted)
    ?first.name:undefined
  if(captain&&first&&history?.serial===first.serial&&history.slot===first.slot)history.denied+=denied
  if(v.convoys&&armored)forge=loads.find(c=>c.known&&c.state==='delivered')?.from
  if(!away&&(missing||count&&(!v.last||!!armored!==!!v.last.armored||v.army<100&&v.army+count>=100)))
    b.journey!.report({kind:'rivalDraft',count,armored,army:v.army+count,town:forge,denied:missing?denied:undefined,captain})
  v.last={at:g.tick,count,armored,denied,captain}
  // The council only announces a change in composition. Keep every draft
  // here, including empty waves and the ones while both captains are away.
  diagnostics.get(g)?.add('events',{tick:g.tick,kind:'draft',wave:v.wave+1,
    count,armorCount:armored,denied,army:v.army,planned:plan.planned,capacity:plan.capacity,
    food:plan.food,iron:plan.iron,people:plan.people,slots:plan.slots,waveLimit:v.waveLimit})
  v.wave++
  v.next=g.tick+v.period
}

export function advanceRivalEconomy(b:Basin,away=false){
  const j=b.journey,g=b.game
  if(!j?.memory||!j.conquest||!j.founded||g.outcome!==null||b.kingsford)return
  const v=j.conquest.rival??=start(g.tick)
  if(!v.trial)v.convoys??=[]
  if(!away)advanceConvoys(b,v)
  survey(b,v,away)
  if(g.tick>=v.next){
    draft(b,v,away)
    survey(b,v,away)
  }
  if(!away)dispatchIron(b,v)
  // A partner can be crowned before the host. Give each commander a turn
  // at their own operations, without collecting taxes or drafting twice.
  function eachRuler(act:()=>void){
    act()
    if(g.partner)g.withPartner(()=>{if(b.journey!.founded)act()})
  }
  if(!away&&v.convoys)eachRuler(()=>{
    rememberRoad(b,v)
    advanceCaptainRaid(b,v)
  })
  // Count available attackers only after escorts have taken their posts.
  v.reserve=Math.max(6,Math.ceil(v.army*.18))
  if(!away)advanceInitiative(b,v)
  if(!away){
    advanceEnemyCompanies(b,v)
    eachRuler(()=>{
      if(v.siege?.price&&v.siege.active)prepareRetreat(b,v)
      advanceSiege(b,v)
      const o=v.siege?.occupation
      if(o&&!o.outcome)advanceOccupation(b,v,o)
      advanceOffensive(b,v)
    })
  }
  const ranks=Math.min(158,rivalRanks(b).length-v.reserve,v.food*8)
  v.mobilize=!v.launching&&!v.tide?.trial&&v.capital&&ranks>=24?ranks:0
  v.marchCost=Math.ceil(v.mobilize/8)
  const plan=budget(b,v)
  const loads=v.convoys?.filter(onRoad)??[]
  const inbound=loads.reduce((sum,c)=>sum+(c.due===v.next?c.iron:0),0)
  const knights=(n:number,people:number)=>Math.min(v.ironCap,plan.iron+n,people)
  v.planned=plan.planned
  v.heavy=knights(inbound,v.planned)
  v.capacity=plan.capacity
  for(const c of loads)c.denied=c.due===v.next?v.heavy-knights(inbound-c.iron,v.planned):0
  for(const s of v.sources){
    if(!s.held||!s.known){delete s.without;continue}
    const {planned,heavy}=budget(b,v,s)
    // A wagon already on the road is independent of its home flag.
    s.without={planned,heavy:v.convoys?knights(inbound,planned):heavy}
  }
}

export function convoyTrial(b:Basin,path:Vec[],to:number){
  const v=b.journey!.conquest!.rival=start(b.game.tick,true)
  v.raidTrial=true
  v.convoys=[]
  survey(b,v,false)
  const west=v.sources.find(s=>b.frontier!.towns[s.town].site===4)!
  launchConvoy(b,v,west,path,to,true)
  advanceRivalEconomy(b)
}

export function rivalTrial(b:Basin){
  b.journey!.conquest!.rival=start(b.game.tick,true)
  advanceRivalEconomy(b)
}
