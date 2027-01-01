import type { Basin } from './basin'
import { passVictory } from './companies'
import { departHome, returnHome } from './expeditionAway'
import { joinPass, leavePass, openTrade, otherPass } from './passParties'
export { advancePasses, syncPassRelations } from './passParties'
import { advanceRivalEconomy } from './rivalEconomy'
import type { Infantry } from './army'
import type { FrontierTown } from './frontier'
import { dist2, type Order, type Vec } from './model'
import { machine, TYPES, type Kind } from './content'
import { createPass, makePassTroop, orderPass, startSally, stepPass, type PassBattle } from './passBattle'
import { SITES } from './passRegion'
import { configureLeader, restoreLeader } from './passSkills'
import { mountGear, passTraining, restoreGear, restoreTraining } from './passGear'
import { advanceDepth, ascend, below, canDescend, descend, resolveWatch, type Descent, type WatchOrder } from './foundry'
import { citadel, muster, musterHost, planSiege, type ExpeditionWorks, type SiegePlan } from './passSiege'
import { advanceRelief, useDressings } from './passRelief'
import { explorePass, present, trailNearby, trails, visitTrail, type FieldBook, type Trail } from './passExplore'
import { advanceLetters, finishLetters, LETTER_REACH, type HomeDuty, type HomeLetter } from './passLetters'
import { ground } from './raids'
import { plot } from './townWorks'
import { maxHealth, maxStamina } from './vitals'
import type { Calling } from './settlementTypes'
import { advanceRoad, mountainRoad, startRoad, type MountainRoad } from './mountainRoad'
import { decideVigil, ownsVigil, type RoadVigil } from './roadVigil'

export const PASS_REACH=190
export type PassChoice='field'|'friends'|'all'
export type PassOrder={shipment:'runa'|'ivar'|'trade';protection:import('./convoy').Protection}|'council'|'delegate'|'lead'|'stay'|'prepare'|'visit'|'market'|'runa'|'ivar'|'trade'|'cancel'|PassChoice|SiegePlan|'withdraw'|'news'|'route'|'resume'|'return'|'finish'|
  'command'|'descent'|'ascend'|{captain:number}|{watch:WatchOrder}|
  'meet'|'accept'|'notes'|'guide'|'supplyRoad'|{track:Trail}|
  'medicine'|'request'|'north'|'road'|'tova'|'sally'|{forge:number}|{letter:number}|{order:Order;kind?:Kind}
type Lineup={slot:number;serial:number;kind:Kind;name?:string;town?:number;field:boolean;guard:boolean}
type TownRecord={
  town:number;rank:number;population:number;recruits:number;prosperity:number;captain?:string;stage:number
  hall?:import('./stewards').StewardView['gift'];heir?:string;remaining?:number
  districts?:import('./townMemory').District['kind'][]
  projects:{kind:Calling;name:string;left:number;heir?:string}[]
}
export type TravelLog={
  started:number;before:TownRecord[];after:TownRecord[]
  outcome:'won'|'lost'|'retreat';took:number;returned:number;village:boolean
  veteran?:{name:string;kind:Kind;kills:number;slot?:number;serial?:number}
  aid?:{town:number;count:number;treated?:number}
  siege?:{locals:number;survivors:number;heart:number;built?:'ram'|'mortar';valleyLosses?:number;intercepted?:boolean}
}
export type MountainPass={
  gate:Vec;revealed:number;invited?:true
  panel?:'prepare'|'withdraw'|'news'|'home'|'route'|'tova'|'archive'|'encounter'|'notes'|'command'|'descent'|'market'|'veteran'
  road?:MountainRoad
  vigil?:RoadVigil
  depth?:Descent; atMine?:true; atBeacon?:true
  scouting?:true; book?:FieldBook
  duty?:HomeDuty;letters?:HomeLetter[];reading?:number
  north?:boolean
  staging?:true;requested?:true;companionsOnly?:true;delay?:'home'|'danger'|'watch'
  foothold?:{ruins:boolean;works?:ExpeditionWorks;bridge?:boolean;outpost?:boolean}
  news?:TownRecord[]
  lineup?:Lineup[];before?:TownRecord[];started?:number
  expedition?:PassBattle;log?:TravelLog
  forge?:Vec&{town:number;trained:number;built:number}
  tradeOnly?:true
  charged?:boolean
}

export function openPass(b:Basin){
  const j=b.journey!
  if(!j.memory||!j.founded)return
  if(j.pass){
    if(j.pass.forge&&!j.pass.road)j.pass.road=mountainRoad(b,j.pass)
    if(j.pass.staging&&dist2(b.game.heroes[0],j.pass.gate)>PASS_REACH**2)delete j.pass.staging
    if(!j.pass.invited&&!j.pass.log&&b.game.tick-j.pass.revealed>=120*60&&!j.conquest?.invasion){
      j.pass.invited=true
      j.report({kind:'passSighted'})
    }
    return
  }
  const t=b.frontier!.towns[j.seat]??j.home
  const gate=ground(b,{x:t.x+310,y:t.y>1050?t.y-760:t.y+760})
  j.pass={gate,revealed:b.game.tick}
  if(b.game.partner){
    const other=otherPass(b)
    if(other?.log?.outcome==='won'||other?.expedition?.outcome==='won')openTrade(b,j.pass)
  }
}
export function canCross(b:Basin){
  const j=b.journey!,h=b.game.heroes[0]
  return !!(j.pass&&j.founded&&h.hp&&!h.back&&h.slot<0&&!j.dragon.mounted&&
    !j.walking.aboard&&j.harvest.flight===undefined&&(dist2(j.pass.gate,h)<=PASS_REACH**2||
      j.pass.forge&&dist2(j.pass.forge,h)<145**2&&j.opening!.construction.held(b.frontier!.towns[j.pass.forge.town])))
}
function roster(b:Basin){
  const j=b.journey!,army=j.banners!,team=b.teams[0],hero=b.game.heroes[0]
  const result:Lineup[]=[]
  army.refresh()
  for(const u of b.units(0)){
    if(b.game.partner&&u.captain!==b.game.seatId)continue
    if(!u.hp||u.duty||u.captive||u.recovering||u.group||team.crew===u.slot||team.assetSlot===u.slot)continue
    const directive=army.tactics.directive(u)
    if(directive&&directive!=='follow')continue
    const name=b.frontier!.view.fellowship?.find(c=>c.index===u.slot)?.name
    const field=!army.stationed(u)&&(!army.posted(u)||army.arrived(u))&&dist2(u,hero)<650**2
    result.push({slot:u.slot,serial:u.serial,kind:u.kind,name,field,guard:army.stationed(u),
      town:army.posts.find(p=>p.slots.includes(u.slot))?.town})
  }
  return result
}
export function travels(u:Lineup,choice:PassChoice){
  return choice==='all'||(u.field&&(choice==='field'||!!u.name))
}
function record(b:Basin):TownRecord[]{
  const j=b.journey!
  return b.frontier!.towns.filter(t=>j.opening!.construction.held(t)).map(t=>{
    const post=j.stewards?.find(s=>s.town===t.id&&!s.persisted)
    const {id:town,rank,population,recruits,prosperity}=t
    return {town,rank,population,recruits,prosperity,captain:post?.slot!==undefined?post.name:undefined,
      districts:j.memory?.town===town?j.memory.districts.filter(d=>d.done!==undefined).map(d=>d.kind):undefined,
      stage:post?.stage??0,hall:post?.gift,remaining:post?.slot!==undefined&&post.stage<3?post.seconds:undefined,
      heir:j.memory?.town===town?j.memory.successor:post?.line?.inherited!==undefined?post.line.heir.name:undefined,
      projects:(t.life?.projects??[]).map(p=>({
        kind:p.kind,name:p.lead.name,left:p.done===undefined?p.total-p.seconds:0,
        heir:p.line?.inherited!==undefined?p.line.heir.name:undefined
      }))}
  })
}
function depart(b:Basin,s:MountainPass,choice:PassChoice){
  const h=b.game.heroes[0]
  // The world keeps moving while a captain chooses. Only take soldiers
  // who were offered and remain alive, available and under that captain.
  if(b.game.partner){
    const current=roster(b)
    s.lineup=s.lineup!.filter(row=>current.some(u=>row.serial===u.serial&&row.slot===u.slot&&travels(u,choice)))
  }
  s.lineup=s.lineup!.filter(u=>travels(u,choice))
  const army=b.journey!.banners!
  // Captains who cross cannot keep teaching at home. Do not overwrite
  // their actual postings, which resume when they come back.
  const absent=new Set(s.lineup.map(r=>r.slot))
  army.homeSlots=army.homeSlots.filter(slot=>!absent.has(slot))
  delete s.staging
  if(choice==='friends')s.companionsOnly=true
  const troops=s.lineup.map(({slot,name})=>{
    const {kind,hp}=b.units(0)[slot]
    return {slot,name,kind,hp,max:Math.max(hp,TYPES[kind].hp),...passTraining(b,b.units(0)[slot])}
  })
  s.expedition=createPass({hp:h.hp,max:maxHealth(h),stamina:h.stamina,cap:maxStamina(h),
    weapon:h.weapon??b.teams[0].plan.weapon},troops)
  const p=s.expedition
  if(s.road){
    p.peace=s.road
    p.village=p.outpost=p.bridge=p.pen=p.ruins=true
    p.foes=[]
    p.ballista.hp=p.boss.hp=0
    for(const tower of p.towers)tower.hp=0
    Object.assign(p.hero,{x:SITES.village.x,y:SITES.village.y+129,dir:-Math.PI/2})
    p.troops.forEach((u,i)=>Object.assign(u,{x:p.hero.x+(i%9-4)*32,y:p.hero.y+62+Math.floor(i/9)*34}))
  }else{
    p.siege=citadel(s.foothold?.works)
    p.siege.command={reports:[]}
  }
  if(s.atBeacon){
    const p=s.expedition
    p.outpost=true
    p.foes=p.foes.filter(f=>f.site!=='outpost')
    Object.assign(p.hero,{x:SITES.outpost.x+232,y:SITES.outpost.y-52})
    p.troops.forEach((u,i)=>Object.assign(u,{x:p.hero.x+(i%11-5)*31,y:p.hero.y+54+Math.floor(i/11)*31}))
  }
  // A liberated village gives a defeated expedition somewhere to regroup.
  // Towers and the fortress recover, but the villagers stay free.
  if(s.foothold&&!p.peace){
    p.village=p.pen=true
    p.bridge=s.foothold.bridge??true
    p.outpost=s.foothold.outpost??true
    p.ruins=s.foothold.ruins
    if(p.bridge)p.ballista.hp=0
    p.foes=p.foes.filter(u=>u.site==='west'||u.site==='east'||(u.site==='ruins'&&!p.ruins)||
      (u.site==='outpost'&&!p.outpost)||(u.site==='bridge'&&!p.bridge))
    Object.assign(p.hero,{x:SITES.village.x,y:SITES.village.y+90})
    p.troops=troops.map((u,i)=>makePassTroop(u,{x:p.hero.x+(i%9-4)*27,y:p.hero.y+45+Math.floor(i/9)*28}))
    muster(p)
    if(s.atMine){
      Object.assign(p.hero,SITES.mine,{y:SITES.mine.y+103})
      p.troops.forEach((u,i)=>Object.assign(u,{x:p.hero.x+(i%11-5)*31,y:p.hero.y+54+Math.floor(i/11)*31}))
      if(p.siege?.engine)Object.assign(p.siege.engine,{x:p.hero.x-120,y:p.hero.y+10})
      delete s.atMine
    }
  }
  if(!p.peace)musterHost(p)
  configureLeader(s.expedition,b)
  mountGear(s.expedition,b)
  explorePass(s.expedition,s.book)
  if(s.atBeacon){
    s.expedition.explore!.hints.ferry=true
    s.expedition.explore!.hints.bridge=true
    delete s.atBeacon
  }
  delete s.book
  s.started=b.game.tick
  s.invited=true
  delete s.panel
  if(b.game.partner){
    joinPass(b,s)
    departHome(b,s)
  }
  b.game.release(0)
}

function homecoming(b:Basin,s:MountainPass){
  returnHome(b,s)
  if(below(s))ascend(s)
  const p=s.expedition!,g=b.game,j=b.journey!,h=g.heroes[0]
  restoreLeader(p,b)
  restoreGear(p,b)
  delete s.depth
  finishLetters(b,s)
  const won=p.outcome==='won'&&!s.tradeOnly
  const regulars=p.troops.filter(u=>!u.local)
  const log:TravelLog={before:s.before!,after:record(b),started:s.started!,took:regulars.length,returned:0,
    outcome:p.outcome??'retreat',village:p.village}
  if(p.explore){
    const {seen,hints,used,charted}=p.explore
    s.book={seen,hints,used,charted}
  }
  if(!p.peace&&p.village&&(p.explore||p.outpost&&p.bridge)){
    s.foothold={ruins:p.ruins,bridge:p.bridge,outpost:p.outpost}
    if(p.siege){
      const {mine,ridge,plan,built,heart,ember}=p.siege
      s.foothold.works={mine,ridge,plan,built,ember}
      if(heart)log.siege={locals:p.troops.length-regulars.length,survivors:p.troops.filter(u=>u.local&&u.hp).length,heart,built,
        valleyLosses:p.siege.command?.valleyLosses,intercepted:p.siege.command?.train?.phase==='destroyed'}
    }
  }
  if(p.support?.phase==='arrived'){
    const c=p.support
    log.aid={town:c.town,count:c.crew.length,treated:c.treated}
    // Resume the original policy. A one-off request never changes a town's
    // stay-home order. A standing muster won't dispatch these slots twice.
    if(j.banners!.reinforcing(c.town))j.banners!.mobilize(c.crew.map(q=>b.units(0)[q.slot]))
  }
  h.hp=Math.max(1,Math.min(maxHealth(h),p.hero.hp))
  h.stamina=Math.max(0,Math.min(maxStamina(h),p.hero.stamina))
  h.invuln=Math.max(h.invuln,2)
  let heroism:Infantry|undefined,best=-1
  const living=new Set<number>()
  for(const [i,r] of regulars.entries()){
    const u=b.units(0)[r.slot]
    if(u.serial!==s.lineup![i].serial||!u.hp)continue
    if(!r.hp&&!r.name){
      u.hp=0
      g.fallen(u)
      continue
    }
    // Companions are carried back wounded. Their posts and names survive.
    u.hp=Math.max(1,Math.round(r.hp))
    restoreTraining(b,p,u,r)
    Object.assign(u,ground(b,{x:h.x+Math.cos(i*2.4)*(52+Math.sqrt(i)*21),y:h.y+Math.sin(i*2.4)*(52+Math.sqrt(i)*21)}))
    living.add(r.slot)
    log.returned++
    if(won&&r.hp){
      u.merit+=1+r.kills
      if(!r.name&&r.kills>best&&!machine(u.kind)&&!TYPES[u.kind].air&&!TYPES[u.kind].major){
        heroism=u
        best=r.kills
      }
    }
  }
  g.army.refreshRoster(b)
  if(heroism){
    j.legion.feat(heroism,'giant')
    const flag=j.legion.view
    if(flag&&living.has(flag.captain)){
      const u=b.units(0)[flag.captain]
      log.veteran={name:flag.name,kind:u.kind,slot:u.slot,serial:u.serial,kills:p.troops.find(r=>r.slot===u.slot)!.kills}
    }
  }
  if(won&&!p.peace)passVictory(b,living)
  if(!p.peace)s.log=log
  if(won)s.charged=true
  if(b.game.partner)leavePass(b,s)
  if(p.peace)delete s.panel
  else s.panel='home'
  delete s.expedition
  if(!won||!log.after.length)delete s.lineup
  delete s.before
  delete s.started
  delete s.delay
  delete s.requested
  delete s.companionsOnly
  delete s.north
  j.banners!.refresh()
  g.release(0)
  if(p.peace)return
  j.report({kind:'pass',result:s.tradeOnly?'trade':log.outcome,count:log.returned,losses:log.took-log.returned},
    won?b.deeds?.achieve('hunt','last-forgemaster',true):undefined)
}

// Install once, in a settlement the player still holds. Retrofit local
// infantry now, so a kingdom already at capacity also gets a visible result.
function establish(b:Basin,s:MountainPass,t:FrontierTown){
  const j=b.journey!
  if(!t||!j.opening!.construction.held(t)||s.forge||s.log?.outcome!=='won')return false
  const site=plot(b,t,[...j.opening!.works,...j.stewards!,...j.memory!.districts],true,
    [[-315,181],[50,304],[-338,-140],[299,-239],[388,180],[-402,61]])
  const forge=s.forge={...(site??ground(b,{x:t.x+210,y:t.y+124})),town:t.id,trained:0,built:b.game.tick}
  s.road=mountainRoad(b,s)
  if(s.log.village&&!s.tradeOnly)b.frontier!.settlements[t.id].welcomeSmith()
  // Travel home with exactly the survivors. Orders, including a captain's
  // distant posting, take over again as soon as they enter the square.
  const h=b.game.heroes[0]
  if(!b.game.partner)Object.assign(h,ground(b,{x:forge.x,y:forge.y+114}))
  if(!b.game.partner)for(const [i,r] of (s.lineup??[]).entries()){
    const u=b.units(0)[r.slot]
    if(u.hp&&u.serial===r.serial)Object.assign(u,ground(b,{x:h.x+(i%9-4)*30,y:h.y+38+28*Math.floor(i/9)}))
  }
  delete s.lineup
  b.game.army.refreshRoster(b)
  b.survey[0].refresh(b,0)
  const army=j.banners!
  const refitted=new Set<number>()
  const post=army.posts.find(p=>p.town===t.id)
  for(const slot of s.tradeOnly?[]:post?.slots??[]){
    const u=b.units(0)[slot]
    if(forge.trained>=2)break
    if(!u.hp||b.companion(u)||!army.stationed(u)||!['shield','pike','warrior','archer'].includes(u.kind))continue
    if(b.realms&&!b.realms.mine(u))continue
    if(b.game.partner&&!b.realms&&refitted.has(u.captain??0))continue
    refitted.add(u.captain??0)
    b.train(u,'armored')
    forge.trained++
  }
  j.report({kind:'pass',result:s.tradeOnly?'post':'forge',town:t.id,count:forge.trained,losses:0})
  return true
}

export function passOrder(b:Basin,order:PassOrder){
  const s=b.journey?.pass
  if(!s||!order||b.game.outcome!==null)return false
  if(order==='council'&&!s.expedition&&!s.panel&&s.vigil?.phase==='offer'&&ownsVigil(b,s.vigil)){
    b.game.release(0)
    s.panel='veteran'
    return true
  }
  if(s.panel==='veteran'){
    if(order!=='cancel'&&!(s.vigil&&(order==='delegate'||order==='lead'||order==='stay')&&decideVigil(b,s.vigil,order)))return false
    delete s.panel
    return true
  }
  const r=below(s)
  if(r&&(typeof order==='string'&&!['ascend','command','withdraw','news','route','resume','return','request'].includes(order)||
    typeof order==='object'&&('track' in order||'forge' in order)))return false
  if(typeof order==='object'&&'letter' in order){
    const l=s.letters?.[order.letter]
    if(!l)return false
    if(!s.panel&&!s.expedition&&dist2(l.site,b.game.heroes[0])<=LETTER_REACH**2){
      s.panel='archive'
      b.game.release(0)
    }
    if(s.panel!=='news'&&s.panel!=='home'&&s.panel!=='archive')return false
    s.reading=order.letter
    l.read=true
  }else if(order==='resume'&&s.panel==='home'&&s.reading!==undefined){
    delete s.reading
  }else if((order==='visit'?!!s.forge:order==='prepare'&&!s.forge)&&!s.panel&&!s.expedition&&canCross(b)){
    if(s.forge&&!s.road)s.road=mountainRoad(b,s)
    if(!s.forge&&s.log?.outcome==='won'){
      s.log.after=record(b)
      s.panel='home'
      b.game.release(0)
      return true
    }
    s.lineup=roster(b)
    s.before=record(b)
    s.panel='prepare'
    b.game.release(0)
  }else if(order==='cancel'&&s.panel==='prepare'){
    delete s.lineup
    delete s.before
    delete s.panel
  }else if((order==='friends'||order==='field'||order==='all')&&s.panel==='prepare'&&canCross(b)){
    depart(b,s,order)
  }else if(order==='market'&&!s.panel&&s.expedition?.peace&&dist2(s.expedition.hero,SITES.village)<=215**2){
    s.panel='market'
    b.game.release(0)
  }else if((order==='runa'||order==='ivar'||order==='trade'||typeof order==='object'&&'shipment' in order)&&
      s.panel==='market'&&s.expedition?.peace){
    const task=typeof order==='object'?order.shipment:order
    const protection=typeof order==='object'?order.protection:'none'
    if(!startRoad(b,s.expedition.peace,task==='runa'?'Runa':task==='ivar'?'Ivar':undefined,protection))return false
    if(protection!=='none')homecoming(b,s)
    else delete s.panel
  }else if(order==='descent'&&s.expedition&&!s.panel&&canDescend(s.expedition)){
    s.panel='descent'
    b.game.release(0)
  }else if(typeof order==='object'&&'captain' in order&&s.panel==='descent'&&s.expedition){
    if(!descend(s,order.captain,otherPass(b)?.depth))return false
    delete s.panel
  }else if(order==='ascend'&&s.panel==='withdraw'&&r){
    ascend(s)
    delete s.panel
  }else if(typeof order==='object'&&'watch' in order&&s.panel==='command'&&r){
    s.depth!.order=order.watch
    delete s.panel
  }else if(typeof order==='object'&&'order' in order&&s.expedition&&(!s.panel||s.panel==='command')&&!s.expedition.outcome){
    orderPass(r??s.expedition,order.order,order.kind)
    delete s.panel
  }else if(order==='medicine'&&s.expedition&&!s.panel&&!s.expedition.outcome){
    return useDressings(s.expedition)
  }else if(order==='request'&&s.expedition&&s.panel==='news'&&s.delay==='home'){
    s.requested=true
    delete s.delay
    delete s.panel
    delete s.news
    delete s.reading
    advanceRelief(b,s)
  }else if(order==='meet'&&!s.panel&&s.expedition&&trailNearby(s.expedition)){
    s.panel='encounter'
    b.game.release(0)
  }else if(order==='accept'&&s.panel==='encounter'&&s.expedition){
    const k=trailNearby(s.expedition)
    if(!k||!visitTrail(s.expedition,k))return false
    delete s.panel
  }else if(order==='notes'&&s.expedition?.explore&&s.panel==='route'){
    s.panel='notes'
  }else if(order==='route'&&s.panel==='notes'){
    s.panel='route'
  }else if(order==='supplyRoad'&&s.panel==='route'&&s.expedition?.explore){
    const p=s.expedition,e=p.explore!
    if(!p.village||p.outpost&&p.bridge||p.siege?.started!==undefined)return false
    if(e.road)delete e.road
    else e.road=true
    delete e.track
    delete s.panel
  }else if(order==='guide'&&s.panel==='route'&&s.expedition?.explore){
    const e=s.expedition.explore
    e.guided=!!e.track||!!e.road||!e.guided
    delete e.track
    delete e.road
    delete s.panel
  }else if(typeof order==='object'&&'track' in order&&s.expedition?.explore&&(s.panel==='notes'||s.panel==='route')){
    const e=s.expedition.explore,k=order.track
    if(!trails.includes(k)||!(e.seen[k]||e.hints[k])||!present(s.expedition,k)||s.expedition.siege?.started!==undefined)return false
    if(e.track===k)delete e.track
    else e.track=k
    delete e.road
    delete s.panel
  }else if((order==='ram'||order==='mortar'||order==='assault')&&s.expedition&&(s.panel==='tova'||s.panel==='route')){
    if(!planSiege(s.expedition,order))return false
    if(s.expedition.explore){
      s.expedition.explore.guided=true
      delete s.expedition.explore.track
      delete s.expedition.explore.road
    }
    delete s.panel
  }else if((order==='north'||order==='road')&&s.panel==='route'){
    s.north=order==='north'
    if(s.expedition?.explore){
      s.expedition.explore.guided=true
      delete s.expedition.explore.track
    }
    delete s.panel
  }else if(order==='tova'&&s.expedition?.village&&!s.expedition.peace&&!s.panel&&!s.expedition.outcome&&
      !s.expedition.siege?.plan&&s.expedition.siege?.started===undefined&&
      !s.expedition.boss.active&&dist2(s.expedition.hero,SITES.village)<350**2){
    s.panel='tova'
    b.game.release(0)
  }else if(order==='sally'&&(s.panel==='tova'||s.panel==='route')&&s.expedition&&startSally(s.expedition)){
    const field=otherPass(b)?.expedition
    if(field&&!field.outcome)field.sally=s.expedition.sally
    delete s.panel
  }else if((order==='withdraw'||order==='news'||order==='route'||order==='command')&&s.expedition&&
      (!s.panel||s.panel==='command'&&order==='news')&&!s.expedition.outcome){
    s.panel=order
    if(order==='news'){
      s.news=record(b)
      if(s.letters?.length){
        const unread=s.letters.findIndex(l=>!l.read)
        s.reading=unread>=0?unread:s.letters.length-1
        s.letters[s.reading].read=true
      }
    }
    b.game.release(0)
  }else if(order==='resume'&&(s.panel==='market'||s.panel==='withdraw'||s.panel==='news'||s.panel==='route'||s.panel==='tova'||s.panel==='archive'||s.panel==='encounter'||s.panel==='notes'||s.panel==='command'||s.panel==='descent')){
    delete s.panel
    delete s.news
    delete s.reading
  }else if(order==='return'&&s.expedition&&(s.panel==='withdraw'||s.panel==='market'||s.expedition.outcome))homecoming(b,s)
  else if(s.panel==='home'&&s.reading===undefined){
    if(typeof order==='object'&&'forge' in order){
      if(!establish(b,s,b.frontier!.towns[order.forge]))return false
    }else if(order!=='finish'||(!b.game.partner&&!s.forge&&s.log?.outcome==='won'&&s.log.after.length))return false
    delete s.lineup
    delete s.panel
  }else return false
  return true
}

// The regional battle runs at 60 Hz. Every other step advances the home
// calendar and civic simulation. Armies on both sides hold their positions,
// so no soldier can fight on two maps and no offscreen siege ends a save.
export function advancePass(b:Basin,s:MountainPass){
  const p=s.expedition!
  if(s.panel||!p||p.outcome)return
  const g=b.game,cmd=g.inputs[0]
  configureLeader(p,b)
  mountGear(p,b)
  if(below(s))advanceDepth(s,cmd)
  else {
    stepPass(p,cmd)
    if(s.depth)resolveWatch(p,s.depth)
  }
  if(p.peace)advanceRoad(b,p.peace)
  else advanceRelief(b,s)
  cmd.order=undefined
  cmd.press=0
  cmd.interact=undefined
  if(p.tick%2===0){
    g.tick++
    if(g.tick%6===0){
      b.frontier!.advanceTowns(b,true)
      if(g.tick%60===0)advanceRivalEconomy(b,true)
      if(!p.peace)advanceLetters(b,s)
    }
  }
}
