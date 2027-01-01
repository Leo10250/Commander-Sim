import type { Basin } from './basin'
import { kindIndex, machine, MILESTONES, TYPES, type Kind } from './content'
import { SETTLEMENTS } from './kingdom'
import { linkRoad, placeWagon, roadPoint } from './kingsRoad'
import { CAMPS, MID, type Vec } from './model'
import { ground } from './raids'
import { deployTrial } from './warTrial'
import { rescueEscort, startsPass, startsRival, type RivalStart, type TownStart } from './worldTrial'
import { maxHealth } from './vitals'
import { openPass,passOrder } from './mountainPass'
import { advanceRoad, layover, startRoad } from './mountainRoad'
import { RivalLevy } from './rivalLevy'
import { prepareCaptainRaid } from './captainRaid'
import { startInitiative } from './initiativeTrial'
import { rematchRoad, startRurik } from './rurikTrial'
import { stageForgeLodge, startDiversion } from './frontsTrial'
import { stageOffensive } from './offensiveTrial'
import { stageTide } from './tideTrial'
import { beginTide } from './tide'
import { proposeOffensive } from './offensive'
import { convoyTrial, rivalTrial } from './rivalEconomy'
import { stageMarshal } from './marshal'
import { advanceVigil } from './roadVigil'
import { survey } from './passExplore'
import { PASS_ROAD, SITES } from './passRegion'
import { frontierRank } from './frontier'
import { disband, sendSquad } from './squads'
import { wildPlaces, wildRecruits } from './wilderness'
import { reviewed } from './weaponChoice'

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

function startHistory(b:Basin){
  const j=b.journey!,s=j.pass!,road=s.road!,h=b.game.heroes[0],forge=s.forge!
  // Advance only the wagon. The first delivery settles Runa, and the
  // return cargo opens the market. The next shipment still has to get through.
  if(startRoad(b,road,'Runa'))while(!road.trips&&!road.stopped)advanceRoad(b,road)
  road.progress=layover-18*60
  delete road.event

  // Meet the survivor outside the forge, clear of the other F prompts.
  j.banners!.order({action:'home'})
  Object.assign(h,ground(b,{x:forge.x,y:forge.y+185}),{dir:-.66})
  let n=0
  for(const u of b.units(0))if(u.hp&&!j.banners!.posted(u)){
    const captain=u.slot===j.legion.view!.captain
    const at=captain?{x:h.x+64,y:h.y-18}:{x:h.x+(n%9-4)*39,y:h.y+66+Math.floor(n/9)*39}
    Object.assign(u,ground(b,at),{dir:h.dir})
    if(!captain)n++
  }

  // The rival's advance party is already on the eastern approach.
  new RivalLevy(b).seed(37)
  const column=b.units(1).filter(u=>u.hp&&!u.duty&&!u.group&&!machine(u.kind)&&TYPES[u.kind].attack!=='heal').slice(-16)
  for(const [i,u] of column.entries()){
    const at={x:4950+(Math.floor(i/4)-1.5)*50,y:980+(i%4-1.5)*45}
    Object.assign(u,ground(b,at),{guard:false,dir:Math.PI})
  }
  b.game.army.refreshRoster(b)
  advanceVigil(b,s)
}

function stageAmbush(b:Basin,to:number){
  const j=b.journey!,f=b.frontier!,h=b.game.heroes[0],army=j.banners!
  // Westforge's wagon has passed the fork by the neutral camp. Its
  // advance guard has already fought off the raiders on this stretch.
  const fork=f.towns[4],path=linkRoad(fork.id,to).slice(6)
  for(const m of b.creatures)if(m.hp&&b.wild.post(m)===fork.wild)b.wild.clash(m,m.hp)
  for(const d of [0,740,1600,2200]){
    const {x,y}=roadPoint(path,d)
    Object.assign(h,{x,y})
    b.survey[0].refresh(b,0)
  }
  // The escort passes within sight but out of bow range. The hero
  // can ride due east and wait on the road, or stay here undetected.
  const bend=roadPoint(path,740)
  Object.assign(h,ground(b,{x:bend.x-430,y:bend.y}),{dir:0,hp:maxHealth(h)})
  for(const kind of ['cavalry','knight','pike','archer','archer','healer','cavalry',
    'armored','pike','archer','knight','cavalry','archer'] as const)j.join(h,kind)
  // Keep the siege engines at home so the next drill doesn't turn
  // the cavalry riding with the hero into battering rams.
  const company:Kind[]=['knight','shield','archer','pike','cavalry','healer',
    'archer','pike','archer','shield','ram','knight']
  for(const home of [f.towns[0],f.towns[1]])for(let i=0;i<2;i++)
    for(const kind of company)
      if(j.join(home,kind))army.post(b.units(0)[b.teams[0].muster!.entered-1],home.id)
  army.order({action:'home'})
  return path
}

function stageCaptains(b:Basin,bramble:Vec,cover?:Vec){
  const j=b.journey!,h=b.game.heroes[0]
  const clearing=cover??{x:h.x,y:h.y}
  // The main army is already across the river facing Bramble's east gate.
  Object.assign(h,ground(b,{x:bramble.x+880,y:bramble.y}),{dir:Math.PI})
  for(let i=0;i<4;i++)for(const kind of ['shield','pike','archer','armored','knight','archer',
    'pike','shield','healer','cavalry','archer',i%2?'ram':'catapult'] as const)j.join(h,kind)
  return clearing
}

function startMarshal(b:Basin){
  const g=b.game,j=b.journey!,army=j.banners!,h=g.heroes[0],ash=b.frontier!.towns[1]
  // Form up just outside the square. Leaving the eastern approach open
  // lets the player defend here or meet the first column on the road.
  Object.assign(h,ground(b,{x:ash.x+300,y:ash.y}),{dir:0,hp:maxHealth(h)})
  for(let i=0;i<4;i++)for(const kind of ['shield','pike','archer','archer','knight',
    'pike','cavalry','archer','shield',i%2?'armored':'healer'] as const)j.join(h,kind)
  for(const item of ['glacier','sunfall','phoenix'] as const)j.treasures.award(item,h,false)
  army.refresh()
  let n=0
  for(const u of b.units(0))if(u.hp){
    const post=army.target(u)
    if(post)Object.assign(u,post)
    else {
      Object.assign(u,ground(b,{x:h.x-55-Math.floor(n/9)*37,y:h.y+(n%9-4)*39}),{dir:0})
      n++
    }
  }

  // The scout has returned. Both attacks draw from the same living
  // reserve on this bank. Leave the smith at the capital on duty.
  const base={x:ash.x+1550,y:ash.y}
  disband(b,1,2)
  new RivalLevy(b).seed(76)
  const ranks=b.units(1).filter(u=>u.hp&&!u.duty)
  for(const [i,u] of ranks.entries()){
    const at={x:base.x+(Math.floor(i/11)-3)*36,y:base.y+(i%11-5)*35}
    Object.assign(u,ground(b,at),{guard:false,dir:Math.PI})
  }
  g.army.refreshRoster(b)
  b.survey[0].refresh(b,0)
  b.survey[1].refresh(b,1)
  j.reports.length=0
  rivalTrial(b)
  stageMarshal(b,ash.id,base)
}

function startRival(b:Basin,mode:RivalStart){
  const g=b.game,j=b.journey!,army=j.banners!,f=b.frontier!,h=g.heroes[0]
  const forge=f.towns.find(t=>t.site===4)!,bramble=f.towns.find(t=>t.site===1)!,sunder=f.towns[6]
  // The rival has crossed the river and taken the western forge. Sunder
  // is a camp, so its flag lives in the wilderness instead of a site.
  for(const m of b.creatures)
    if(m.hp&&f.horde?.destination(m)===forge.id)b.wild.damage(m,3000,0,true,true)
  // In 9.1 the siege has just ended. In 9.2 the bastion is operational.
  forge.rank=1
  b.sites[forge.site].prosperity=forge.prosperity=90
  b.land.occupy(forge.site,1)
  const bastion=b.buildings.find(p=>p.site===forge.site&&p.kind==='bastion')
  if(bastion&&mode==='westforge')b.land.disable(bastion,20)
  for(const m of b.wild.militia(sunder.wild))b.wild.damage(m,3000,1,true,true)
  Object.assign(b.wilderness[sunder.wild],{owner:1,at:g.tick,claim:-1,progress:1})
  b.teams[1].captures++
  b.award(1,'capture',b.sites.length+sunder.wild)
  for(const town of [forge,sunder,bramble])Object.assign(town,{owner:1,changed:g.tick-20*60})
  for(const team of b.teams){
    team.era=2
    team.points=MILESTONES[2]
    team.advanceAt=g.tick
  }
  b.teams[0].cap=b.fieldLimit(0)
  // The scouts have seen all three flags. Only the approaching army
  // can give the player a live view of the defenders.
  for(const {x,y} of [bramble,sunder,forge]){
    Object.assign(h,{x,y})
    b.survey[0].refresh(b,0)
  }
  if(mode==='marshal')return startMarshal(b)
  if(mode==='tide'){
    stageTide(b,forge.id,sunder.id)
    beginTide(b,j.conquest!.rival!,[forge.id,sunder.id],true)
    return
  }
  if(mode==='offensive'){
    stageOffensive(b,forge.id,sunder.id)
    proposeOffensive(b,j.conquest!.rival!,{main:sunder.id,flank:forge.id})
    return
  }
  if(mode==='brothers'||mode==='remembrance'||mode==='eyes'||mode==='price'||mode==='stags'){
    const defense=mode==='price'||mode==='stags'
    startDiversion(b,forge.id,sunder.id,true,true,defense,mode==='stags')
    if(mode!=='brothers')j.conquest!.rival!.siege!.remembrance=true
    if(mode==='eyes'||defense)j.conquest!.rival!.siege!.eyes=true
    if(defense){
      j.conquest!.rival!.siege!.price=true
      // A full class at home, subject to the same household floor as Solo.
      b.frontier!.towns[1].population=Math.max(20,b.frontier!.towns[1].population)
    }
    return
  }
  if(mode==='diversion'||mode==='standard')return startDiversion(b,forge.id,sunder.id,mode==='standard')
  const path=mode==='westforge'?undefined:stageAmbush(b,sunder.id)
  const rematch=mode==='rurik'&&path?rematchRoad(b,forge.id,path):undefined
  const clearing=mode==='captains'||mode==='initiative'||rematch?stageCaptains(b,bramble,rematch?.clearing):undefined
  if(!path){
    stageForgeLodge(b,forge.id)
    Object.assign(h,ground(b,{x:forge.x,y:forge.y-760}),{dir:Math.PI/2,hp:maxHealth(h)})
    // The vanguard cleared the nearby den on the way to Westforge.
    const den=wildPlaces().findIndex(p=>p.kind==='lair'&&Math.hypot(p.x-h.x,p.y-h.y)<390)
    if(den>=0)Object.assign(b.wilderness[den],{guards:0,owner:0,progress:1,trained:wildRecruits('lair')})
    for(let i=0;i<6;i++)for(const kind of ['knight','shield','archer','armored','pike','cavalry','archer','shield','healer','knight'] as const)
      j.join(h,kind)
  }
  j.treasures.award('sunfall',h,false)
  j.treasures.award('phoenix',h,false)
  army.refresh()
  let n=0
  for(const u of b.units(0))if(u.hp){
    const at=army.target(u)
    if(at)Object.assign(u,at)
    else{
      const p=clearing?{x:h.x+48+Math.floor(n/11)*38,y:h.y+(n%11-5)*38}:
        path?{x:h.x-42-Math.floor(n/6)*38,y:h.y+(n%6-2.5)*38}:
        {x:h.x+(n%11-5)*35,y:h.y+245-Math.floor(n/11)*35}
      Object.assign(u,ground(b,p),{dir:h.dir})
      n++
    }
  }

  if(clearing){
    // Same veteran promotion as the return from the Frozen Citadel.
    // His sixteen riders and foot soldiers have no other duty or town post.
    const first=b.teams[0].muster!.entered
    const company:Kind[]=['knight','shield','knight','archer','armored','pike','archer','healer',
      'cavalry','knight','archer','pike','shield','archer','armored','cavalry']
    // This watch stays out for a second shipment. Bring a second medic
    // for the wolves on the return to cover, still within the sixteen.
    if(mode==='captains')company[9]='healer'
    for(const [i,kind] of company.entries()){
      const at=ground(b,{x:clearing.x-Math.floor(i/4)*36,y:clearing.y+(i%4-1.5)*36})
      j.join(at,kind)
    }
    const noll=b.units(0)[first]
    noll.merit+=8
    j.legion.feat(noll,'giant')
  }

  new RivalLevy(b).seed(68)
  const fort=clearing?bramble:forge
  sendSquad(b,g.heroes[1],{x:fort.x,y:fort.y,share:clearing?50:15,slot:1,op:'create'},0)
  const watch=b.units(1).filter(u=>u.group===1)
  fort.recruits=watch.length
  fort.enlisted=g.tick
  for(const [i,u] of watch.entries())
    Object.assign(u,ground(b,clearing?{x:fort.x+32+Math.floor(i/7)*36,y:fort.y+(i%7-3)*36}:
      {x:fort.x+(i%4-1.5)*36,y:fort.y-28-Math.floor(i/4)*43}),{dir:clearing?0:-Math.PI/2})
  b.teams[1].squads[0]!.center={x:fort.x,y:fort.y}
  g.army.refreshRoster(b)
  b.survey[0].refresh(b,0)
  b.survey[1].refresh(b,1)
  j.reports.length=0
  // Only the rematch starts at the forge. The earlier ambushes pick up
  // the escort past the wolf lodge, with a shorter journey to the depot.
  if(path)convoyTrial(b,rematch?.path??(clearing?path.slice(4):path),sunder.id)
  else rivalTrial(b)
  if(clearing){
    const rival=j.conquest!.rival!
    rival.captainTrial=true
    if(!rematch)rival.next=rival.convoys![0].due=g.tick+rival.period
    prepareCaptainRaid(b)
    if(mode==='initiative')startInitiative(b,forge.id)
    if(rematch)startRurik(b,forge.id)
  }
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
  if(startsRival(mode)){
    startRival(b,mode)
    // These checkpoints simulate the council before issuing the starting
    // kit, so the grant arrives after tick zero. Keep the scripted greatsword
    // equipped and the marshal's spare bow in the bag, as at a fresh spawn.
    if(mode==='marshal')reviewed(j.hoard,'glacier')
    j.treasures.equip('weapon','sunfall')
    if(j.hoard.latest?.at===g.tick)delete j.hoard.latest
    return
  }
  if(startsPass(mode)){
    openPass(b)
    const f=b.frontier!,red=f.towns[0],gate=j.pass!.gate
    const aldric=f.view.fellowship!.find(c=>c.name==='Aldric')!
    if(mode!=='beneath'&&mode!=='skadi'&&mode!=='history'){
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
    if(mode==='frozen'||mode==='explore'||mode==='beneath'||mode==='skadi'||mode==='history'){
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
      const companies=mode==='frozen'?8:mode==='skadi'?6:mode==='history'?2:3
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
    if(mode==='frontier'||mode==='history'){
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
      p.troops.find(u=>!u.name&&(mode!=='history'||u.kind==='knight'))!.kills=7
      passOrder(b,'return')
      passOrder(b,{forge:ash.id})
      if(mode==='history')startHistory(b)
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
  // Mara stays to teach at the hall in these earlier checkpoints. Keep
  // the full marching column available for the player's first patrol.
  if(mode==='connected'||mode==='apprentices')army.order({action:'stance',town:0,order:'hold'})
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
