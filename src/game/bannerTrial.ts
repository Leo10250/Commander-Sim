import type { Basin } from './basin'
import { kindIndex, MILESTONES, type Kind } from './content'
import { SETTLEMENTS } from './kingdom'
import { linkRoad, placeWagon, roadPoint } from './kingsRoad'
import { CAMPS, MID } from './model'
import { ground } from './raids'
import { deployTrial } from './warTrial'
import { rescueEscort, startsPass, type TownStart } from './worldTrial'
import { maxHealth } from './vitals'
import { openPass,passOrder } from './mountainPass'
import { survey } from './passExplore'
import { PASS_ROAD, SITES } from './passRegion'
import { frontierRank } from './frontier'

// A local checkpoint in the same campaign as the council rehearsal.
function crownedParty(b:Basin){
  const g=b.game,j=b.journey!,f=b.frontier!,h=g.heroes[0],ash=f.towns[1]
  deployTrial(g,'council')
  delete j.heart.trial
  j.found(kindIndex.orcHunter)

  // End the ambush, let the actual wagon enter Ashwick, then accept
  // the two guards through the ordinary fellowship.
  const w=f.view.escape!.wagon
  const scout=b.creatures.find(m=>m.id===f.view.rescue!.scout)
  if(scout)scout.hp=0
  rescueEscort(b)
  placeWagon(w,Infinity)
  Object.assign(h,{x:ash.x,y:ash.y})
  for(let i=0;i<14;i++)g.advance()
  f.roadsfolk!.acceptEscort()
}

// A young orchard town, with the same two companions earned on the road.
// Leave the appointment itself and every building milestone to the player.
export function startCaptain(b:Basin,mode:TownStart='aldric'){
  if(mode==='aldric'){
    delete b.journey!.stewardService!.townLife
    b.frontier!.settlements.length=0
    for(const t of b.frontier!.towns)delete t.life
  }
  crownedParty(b)
  const g=b.game,j=b.journey!,army=j.banners!,ash=b.frontier!.towns[1],h=g.heroes[0]
  ash.population=12
  ash.prosperity=74
  ash.rank=frontierRank(ash.prosperity)
  b.sites[ash.site].prosperity=ash.prosperity
  if(startsPass(mode)){
    openPass(b)
    const f=b.frontier!,red=f.towns[0],gate=j.pass!.gate
    const aldric=f.view.fellowship!.find(c=>c.name==='Aldric')!
    if(mode!=='beneath'&&mode!=='skadi'){
      army.order({action:'captain',town:ash.id,slot:aldric.index})
      j.stewardService!.established(ash,'oath',34)
    }
    f.settlements[0].preview(30)
    delete red.life!.trial
    red.population=13
    if(mode==='letters'||mode==='frozen'||mode==='explore'){
      const mara=f.view.fellowship!.find(c=>c.name==='Mara')!
      army.order({action:'captain',town:red.id,slot:mara.index})
      j.stewardService!.established(red,'volley',65)
      // Mara keeps her reserves at the gate. Ashwick supplies the expedition.
      army.order({action:'home',town:red.id})
    }
    Object.assign(h,ground(b,{x:gate.x,y:gate.y+132}),{hp:maxHealth(h),dir:-Math.PI/2})
    const ranks:Kind[]=['shield','pike','archer','pike','archer','shield','knight','healer','shield','pike',
      'archer','pike','archer','shield','knight','pike','archer','shield','pike']
    if(mode==='frozen'||mode==='explore'||mode==='beneath'||mode==='skadi'){
      // The exploration company starts on the beacon road. Only the siege
      // checkpoint has already liberated the village on a previous crossing.
      if(mode==='frozen')j.pass!.foothold={ruins:false}
      if(mode==='beneath'){
        j.pass!.foothold={ruins:false,works:{mine:true,ridge:false,plan:'ram',built:'ram'}}
        j.pass!.atMine=true
      }
      if(mode==='explore')j.pass!.scouting=true
      if(mode==='skadi')j.pass!.atBeacon=true
      const team=b.teams[0]
      team.era=mode==='frozen'||mode==='skadi'?2:1
      team.points=MILESTONES[team.era]
      team.cap=b.fieldLimit(0)
      const companies=mode==='frozen'?8:mode==='skadi'?6:3
      for(let i=0;i<companies;i++)ranks.push('shield','pike','armored','knight','archer','archer','cavalry',i%4?'pike':'healer')
    }
    for(const role of ranks)j.join(h,role)
    for(const town of [ash,red])for(const kind of ['shield','pike','archer'] as const){
      if(j.join(town,kind))army.post(b.units(0)[b.teams[0].muster!.entered-1],town.id)
    }
    if(mode!=='pass'){
      for(const kind of ['archer','archer'] as const)
        if(j.join(ash,kind))army.post(b.units(0)[b.teams[0].muster!.entered-1],ash.id)
      // The checkpoint starts at the gate. Keep the relief column in town
      // while the player reads the opening prompt and decides who rides out.
      j.pass!.staging=true
    }
    army.refresh()
    const columns=mode==='frozen'?13:mode==='skadi'?11:mode==='explore'||mode==='beneath'?9:7
    for(const u of b.units(0))if(u.hp){
      const n=u.slot
      Object.assign(u,army.target(u)??ground(b,{x:h.x+(n%columns-(columns-1)/2)*38,y:h.y+60+Math.floor(n/columns)*40}))
    }
    g.army.refreshRoster(b)
    if(mode==='frontier'){
      // Run the real homecoming and forge handoff, including a survivor's
      // promotion. The checkpoint skips only the fights on the far side.
      passOrder(b,'prepare')
      passOrder(b,'field')
      const p=j.pass!.expedition!
      p.outpost=p.bridge=p.pen=p.village=true
      p.outcome='won'
      p.explore!.used.refuge=true
      p.explore!.used.lake=true
      // This party has already marched the main road. Keep the side
      // trails unexplored for the visit after the siege.
      const march=[...PASS_ROAD,SITES.village,SITES.line,SITES.gate,SITES.boss]
      for(const [i,q] of march.entries()){
        const prev=march[i-1]??q
        for(let step=1;step<=4;step++){
          p.hero.x=prev.x+(q.x-prev.x)*step/4
          p.hero.y=prev.y+(q.y-prev.y)*step/4
          survey(p)
        }
      }
      p.troops.find(u=>!u.name)!.kills=7
      passOrder(b,'return')
      passOrder(b,{forge:ash.id})
    }
    b.survey[0].refresh(b,0)
    j.reports.length=0
    return
  }
  if(mode==='connected'){
    const f=b.frontier!,red=f.towns[0]
    const mara=f.view.fellowship!.find(c=>c.name==='Mara')!
    army.order({action:'captain',town:red.id,slot:mara.index})
    j.stewardService!.established(red,'volley',65)
    f.settlements[1].previewApprentice(120)
    delete ash.life!.successionTrial
    const add=(town:typeof ash,roles:Kind[])=>{
      for(const role of roles)if(j.join(town,role))army.post(b.units(0)[b.teams[0].muster!.entered-1],town.id)
    }
    add(red,['shield','pike','outrider','cavalry','hunter','cavalry','horseBow','outrider'])
    add(ash,['pike','shield','archer','archer','healer','archer'])
  }else if(mode==='apprentices'){
    const f=b.frontier!,red=f.towns[0],mara=f.view.fellowship!.find(c=>c.name==='Mara')!
    f.settlements[1].previewApprentice(120)
    red.life!.successionTrial=true
    delete red.life!.visited
    army.order({action:'captain',town:red.id,slot:mara.index})
    j.stewardService!.established(red,'volley',55)
  }else if(mode==='settlements'){
    const [red,orchard]=b.frontier!.settlements
    red.preview(60)
    orchard.preview(145)
  }
  else if(j.memory)j.memory.trial=true
  else j.captainTrial=true
  h.hp=maxHealth(h)
  Object.assign(h,ground(b,mode==='connected'?roadPoint(linkRoad(ash.id,0),640):{x:ash.x+88,y:ash.y+60}))
  if(mode!=='connected')for(const role of ['shield','pike','shield','pike'] as const){
    if(j.join(ash,role))army.post(b.units(0)[b.teams[0].muster!.entered-1],ash.id)
  }
  if(mode==='homecoming'){
    const aldric=b.frontier!.view.fellowship!.find(c=>c.name==='Aldric')!
    army.order({action:'captain',town:ash.id,slot:aldric.index})
    j.stewardService!.established(ash)
    const m=j.heart.mira,lodge=j.memory!.lodge!
    if(j.memory!.successor===m.name){
      Object.assign(m,{x:lodge.x-48,y:lodge.y+36,stage:'medic',trained:g.tick,lessons:2})
      delete m.moving
    }
    Object.assign(h,ground(b,{x:ash.x+165,y:ash.y+20}))
  }
  army.refresh()
  for(const u of b.units(0))if(u.hp){
    Object.assign(u,army.target(u)??ground(b,{x:h.x+(u.slot%2?-72:72),y:h.y+55}))
  }
  g.army.refreshRoster(b)
  b.survey[0].refresh(b,0)
  j.reports.length=0
  if(mode==='connected'){
    // The first company is already assembling. No script drives the
    // departures, patrol or deliveries after the checkpoint.
    for(let i=0;i<460;i++)g.advance(true)
    // The independent traveler has already made it through to Ashwick.
    // Give the player time to decide how to handle the next ambush.
    for(const u of b.frontier!.view.folk??[])if(u.role==='wanderer'&&u.home===0){
      u.x=ash.x
      u.y=ash.y
    }
    const road=linkRoad(ash.id,0)
    for(const d of [995,1030,1065])b.wild.guardRoad(ground(b,roadPoint(road,d)))
    for(let i=0;i<35;i++)g.advance(true)
    army.supply!.trial=army.support!.trial=true
    h.hp=Math.max(1,maxHealth(h)-100)
    b.survey[0].refresh(b,0)
  }
}

export function startBanners(b:Basin){
  crownedParty(b)
  const g=b.game,j=b.journey!,f=b.frontier!,h=g.heroes[0],ash=f.towns[1]
  // Both escort veterans promote through the existing captain rules.
  for(const c of f.view.fellowship!)c.rank=1
  f.roadsfolk!.advance()
  const team=b.teams[0],army=j.banners!,red=f.towns[0]
  const forge=f.towns.find(p=>p.culture==='forge'&&(p.x<MID.x)===(ash.x<MID.x))!
  // Westforge has survived the opening horde. Its riders would otherwise
  // meet the tusker while still crossing their own drill yard.
  for(const m of b.creatures)
    if(m.hp&&f.horde?.destination(m)===forge.id)b.wild.damage(m,3000,0,true,true)
  b.land.occupy(forge.site,0)
  forge.owner=0
  for(const town of [red,ash,forge]){
    town.rank=3
    town.prosperity=SETTLEMENTS[3]
    town.population=38
    if(town.site>=0)b.sites[town.site].prosperity=town.prosperity
  }
  team.era=3
  team.points=MILESTONES[3]
  team.cap=b.fieldLimit(0)
  b.earn(h,240)
  const mara=f.view.fellowship!.find(c=>c.name==='Mara')!
  army.order({action:'captain',town:red.id,slot:mara.index})
  Object.assign(h,roadPoint(linkRoad(ash.id,red.id),350))
  j.join(h,'pike')
  j.join(h,'healer')

  // Top up the four existing companies. The posted captain and the
  // shields raised at coronation already occupy places in their ranks.
  function raise(town:number,total:number,roles:Kind[]){
    const home=town<0?CAMPS[0]:f.towns[town]
    const assigned=army.posts.find(p=>p.town===town)!.stationed
    for(let i=assigned;i<total;i++){
      if(!j.join(home,roles[i%roles.length]))break
      army.post(b.units(0)[team.muster!.entered-1],town)
    }
  }
  raise(red.id,36,['outrider','cavalry','hunter','horseBow','cavalry'])
  raise(ash.id,36,['healer','archer','pike','shield','archer','archer'])
  raise(forge.id,36,['knight','armored','shield','pike','knight','catapult'])
  raise(-1,32,['shield','pike','archer','knight'])
  army.refresh()
  let n=0
  for(const u of b.units(0))if(u.hp){
    const at=army.target(u)
    if(at)Object.assign(u,at)
    else{
      Object.assign(u,ground(b,{x:h.x-70+70*(n%3),y:h.y+(n<3?-52:52)}))
      n++
    }
  }
  g.army.refreshRoster(b)
  for(let i=0;i<222;i++)g.advance()
  j.reports.length=0
  b.survey[0].refresh(b,0)
  army.refresh()
}
