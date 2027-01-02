import {worldTrial,startWorld,startsTown,type WorldTrial} from './worldTrial'
import { Kingsford } from './ford'
import { startFirstAge, type AgePath } from './firstAge'
import { startStarAge, type StarStart } from './starAge'
import { startBanners, startCaptain } from './bannerTrial'
import { startAssault } from './assaultTrial'
import { startTitans } from './titanTrial'
import { startSkyguard } from './skyguard'
import { startGauntlet } from './gauntlet'
import { startOnslaught } from './onslaught'
import { RivalLevy } from './rivalLevy'
import type { Battle } from './battle'
import {heartTrial,type HeartTrial} from './heart'
import {startHeart} from './heartTrial'
import {startPatrol} from './patrolTrial'
import {wealthTrial,type WealthTrial} from './wealth'
import {roadTrial,type RoadTrial} from './crossing'
import { wildPlaces } from './wilderness'
import { TYPES, kindIndex, type Kind } from './content'
import { ground } from './raids'
import { CAMPS, dist2, facing } from './model'

export type DragonTrial = 'nest' | 'roost' | 'crater' | 'hatch' | 'rider'
export type FormationTrial = 'line'|'forge'|'orchard'|'tusks'|'wings'|'heir'
export type DeadTrial='coach'|'siege'|'knight'|'black'|'hollow'|'crown'
export const deadTrial=(s:string|null):s is DeadTrial=>s==='coach'||s==='siege'||s==='knight'||s==='black'||s==='hollow'||s==='crown'
export type WalkingTrial='citadel'|'haven'|'exodus'|'rampart'|'parade'|'spire'|'ossuary'
export const walkingTrial=(s:string|null):s is WalkingTrial=>
  s==='citadel'||s==='haven'||s==='exodus'||s==='rampart'||s==='parade'||s==='spire'||s==='ossuary'
export const harvestStarts=['abduction','prison','mirror','foundry','fuse','uprising'] as const
export type HarvestTrial=typeof harvestStarts[number]
export const harvestTrial=(s:string|null):s is HarvestTrial=>harvestStarts.some(id=>id===s)
export const godStarts=['glass','glassblades','stone','lightning','veil','eclipse','ascension'] as const
export type GodTrial=typeof godStarts[number]
export const godTrial=(s:string|null):s is GodTrial=>godStarts.some(id=>id===s)
export const armyStarts=['road','witness','skyaxe','wolves','heirs','forgewing','convergence','teacher'] as const
export type ArmyTrial=typeof armyStarts[number]
export const armyTrial=(s:string|null):s is ArmyTrial=>armyStarts.some(id=>id===s)
export type Trial = WorldTrial | HeartTrial | WealthTrial | RoadTrial | ArmyTrial | GodTrial | 'den' | 'camp' | 'stockade' | 'company' | 'ford' | DragonTrial | FormationTrial | DeadTrial | WalkingTrial | HarvestTrial
export const formationTrial=(s:string|null):s is FormationTrial=>
  s==='line'||s==='forge'||s==='orchard'||s==='tusks'||s==='wings'||s==='heir'

function formations(g:Battle,trial:FormationTrial){
  const b=g.basin!, f=b.frontier!, j=b.journey!, h=g.heroes[0]
  const move=(x:number,y:number)=>Object.assign(h,ground(b,{x,y}))
  const enlist=(kind:Kind,x:number,y:number,wounded=false)=>{
    const i=b.teams[0].muster!.entered
    if(!j.join({x:h.x+x,y:h.y+y},kind))return
    const u=b.units(0)[i]
    if(wounded)u.hp=Math.floor(TYPES[kind].hp*.32)
    return u
  }
  h.dir=0
  if(trial==='heir'){
    // Enter a routed company's story a moment after the standard fell.
    const t=wildPlaces().findLast(p=>p.kind==='stockade')!
    move(t.x-365,t.y)
    const captain=enlist('knight',133,0)!
    for(const s of [-1,1]){
      enlist('armored',48,18*s)
      enlist('shield',43,46*s)
      enlist('pike',24,26*s)
      enlist('rifle',-31,19*s)
      enlist('fireBow',-34,57*s)
      enlist('wolfRider',20,107*s)
    }
    enlist('healer',-68,21)
    enlist('giant',-39,-92)
    j.legion.feat(captain,'impale')
    j.legion.feat(captain,'giant')
    j.legion.view!.sparks.length=0
    captain.hp=0
    g.fallen(captain)
  }else if(trial==='forge'){
    const t=f.towns.find(t=>t.site===5)!
    move(t.x-300,t.y)
    for(const s of [-1,1])enlist('wolfRider',-28,88*s)
    j.stand.challengeForge()
  }else if(trial==='orchard'){
    // Start just after the first wagon made it through. Divert a
    // real stockade expedition up the orchard road as it unloads.
    const t=f.towns[1],escort=f.view.escape!
    for(const m of b.creatures)if(escort.foes.includes(m.id))m.hp=0
    escort.wagon.x=t.x;escort.wagon.y=t.y
    move(t.x+75,t.y+52)
    const from=f.towns.filter(q=>q.culture==='orc').sort((a,c)=>dist2(a,t)-dist2(c,t))[0]
    const group=f.horde!.send(b,from,t)
    group.forEach((m,i)=>{
      m.x=t.x+260+(i%2)*44
      m.y=t.y-100+i*39
      m.dir=facing(m,t)
    })
    const hurt=enlist('knight',75,-80,true)!
    enlist('healer',-25,-80)
    enlist('archer',-51,-36)
    b.fight.warn('fire',-1,hurt,hurt,48,1.75,3)
  }else if(trial==='tusks'){
    const d=f.horde!.packs[0],t=f.towns[d.to]
    const a=facing(t,d)
    for(const m of b.creatures)if(f.horde!.destination(m)===t.id){
      m.x-=Math.cos(a)*565
      m.y-=Math.sin(a)*565
      ground(b,m)
    }
    move(t.x+205*Math.cos(a),t.y+205*Math.sin(a)+145)
    h.dir=a
    enlist('archer',-30,35)
    enlist('archer',-46,10)
    enlist('healer',-20,50)
  }else{
    const t=trial==='line'?wildPlaces().findLast(q=>q.kind==='stockade')!:wildPlaces().find(q=>q.kind==='roost')!
    move(t.x-294,t.y)
    for(let i=0;i<6;i++)enlist(i%3?'shield':'knight',71,(i-2.5)*25)
    for(let i=0;i<5;i++)enlist('pike',43,(i-2)*25)
    for(let i=0;i<5;i++)enlist('archer',-32,(i-2)*33)
    for(const s of [-1,1])enlist('healer',-63,52*s)
    if(trial==='wings')for(const s of [-1,1])enlist('wolfRider',12,108*s)
  }
  b.survey[0].refresh(b,0)
}

function dragons(g:Battle,trial:DragonTrial) {
  const b=g.basin!, j=b.journey!, v=j.dragon, h=g.heroes[0], sites=wildPlaces()
  const p=trial==='nest' ? v.nest :
    trial==='rider' ? sites.findLast(q=>q.kind==='stockade') :
    sites.find(q=>q.kind===(trial==='hatch'?'camp':trial==='crater'?'caldera':'roost'))
  if(!p)return
  h.x=p.x-(trial==='nest'?115:trial==='rider'?360:trial==='hatch'?480:225)
  h.y=p.y
  if(trial==='nest')v.hunting=true
  if(trial==='roost'||trial==='crater'){
    for(let n=0;n<4;n++)j.join({x:h.x+10+(n%2)*27,y:h.y-74+n*36},n===0?'shield':'archer')
  }
  if(trial==='hatch'){
    v.stage='carried'
    v.egg={x:h.x,y:h.y}
    v.heat=.94
  }
  if(trial==='rider'){
    v.stage='grown'
    v.heat=v.growth=1
    v.temper='tempest'
    const dam=b.creatures.find(m=>m.id===v.mother)
    if(dam)Object.assign(dam,{x:h.x-785,y:h.y-284})
    v.ally={x:h.x-66,y:h.y-42,dir:h.dir}
    for(let n=0;n<4;n++)j.join({x:h.x+28,y:h.y-78+n*52},n%2?'archer':'shield')
    j.roost.rider.toggle()
  }
  b.survey[0].refresh(b,0)
}

function unliving(g:Battle,trial:DeadTrial){
  const b=g.basin!,j=b.journey!,u=j.unliving,v=u.view,root=v.bells[0],h=g.heroes[0]
  const move=(x:number,y:number)=>Object.assign(h,ground(b,{x,y}))
  const escort=(...types:Kind[])=>types.forEach((k,i)=>j.join(ground(b,{
    x:h.x-32-(i%3)*28,y:h.y+Math.ceil((i+1)/2)*(i%2?-29:29)}),k))
  const road={x:root.x+670,y:root.y+345}
  const at=(x:number,y:number)=>({x:road.x+x,y:road.y+y})
  const king=u.hostiles.find(m=>m.id===v.king)!
  const wagon=u.hostiles.find(m=>m.undead.role==='wagon')!
  h.dir=0
  b.teams[0].horn=100
  if(trial==='coach'){
    for(const [i,grave] of v.graves.entries())Object.assign(grave,at(80+Math.sin(i*2.4)*97,Math.cos(i*2.4)*121))
    Object.assign(wagon,at(-161,-45))
    move(road.x-99,road.y+99)
    h.dir=-.88
    escort('hunter','archer')
    u.spawn('ghoul',v.graves[1],0)
    u.spawn('ghoul',v.graves[3],0)
  }else if(trial==='siege'){
    const town=b.frontier!.towns.find(t=>t.site===4)!
    move(town.x+44,town.y+155)
    const target=u.parish.march(town,town.id)
    target.known=true
    const from={x:town.x+368,y:town.y+7}
    j.stand.raise(town,true,from)
    u.spawn('giant',from,0)
    u.spawn('caller',{x:from.x+86,y:from.y-77},0)
    for(let i=0;i<11;i++)u.spawn(i%3?'ghoul':'revenant',{x:from.x+56+(i%3)*27,y:from.y+31*(i-5)},0)
    escort('shield','archer','healer')
  }else if(trial==='black'){
    move(root.x+241,root.y+78)
    h.dir=-2.7
    Object.assign(king,{x:root.x+111,y:root.y+118})
    escort('shield','shield','pike','pike','healer','rifle','fireBow','knight','archer','mage','giant','medic')
  }else if(trial==='knight'){
    move(road.x-115,road.y)
    const post=at(143,0)
    j.join(at(-52,0),'knight')
    escort('shield','archer','medic')
    const rowan=b.units(0)[0]
    j.legion.feat(rowan,'impale')
    const company=j.legion.view!
    company.name=company.story[0].name='Rowan'
    Object.assign(rowan,post)
    rowan.hp=0
    g.fallen(rowan)
    const body=v.graves.find(q=>q.name==='Rowan')!
    u.raise(body,post,false,0)
    const flag=u.hostiles.find(m=>m.undead.role==='standard')!
    Object.assign(flag,at(61,27))
    for(const side of [-1,1])u.spawn('revenant',at(183,side*67),0)
  }else if(trial==='hollow'){
    move(road.x-148,road.y)
    const mother=b.creatures.find(m=>m.id===j.dragon.mother)
    if(mother){
      // The original body died at the nest, long before its bones reached this road.
      mother.hp=0
      u.death(mother)
    }
    const corpse=v.graves.find(q=>q.vesper)??u.remember(at(165,-39),'dragon',{name:'Vesper',vesper:true})
    u.raise(corpse,at(165,-39),false,0)
    u.spawn('caller',at(246,67),0)
    escort('healer','shield','rifle','archer','fireBow','knight','pike','archer')
  }else{
    move(road.x-89,road.y)
    const shrine=u.parish.bell(at(-339,-46),-1)
    shrine.state='free'
    shrine.known=true
    v.crown.raised=9
    u.crown.conquer(shrine)
    for(const [i,k] of (['wolfRider','pike','giant','archer','knight','healer','axe','shield','dragon','orc','warrior'] as const).entries()){
      const a=i*2.4,d=90+i*12
      u.remember({x:h.x+Math.cos(a)*d,y:h.y+Math.sin(a)*d},k,{gear:1})
    }
    u.spawn('giant',at(200,12),0)
    for(let i=0;i<8;i++)u.spawn('revenant',at(237+(i%2)*42,i*36-126),0)
    escort('shield','pike','archer')
  }
  b.survey[0].refresh(b,0)
}

// Only the local playtest build has these starts. The seed, party and
// starting position change. Combat, recruitment and conquest run normally.
export function deployTrial(g:Battle,trial:Trial,firstPath?:AgePath,starStart?:StarStart) {
  const b=g.basin, j=b?.journey
  if(trial==='ford' && b && g.soloGrowth){
    b.kingsford=new Kingsford(b)
    b.kingsford.start()
    return
  }
  if(!b || !j || !g.soloGrowth)return
  if(trial==='skyguard')return startSkyguard(b)
  if(trial==='onslaught')return startOnslaught(b)
  if(trial==='gauntlet'||trial==='allies')return startGauntlet(b,trial==='allies')
  if(trial==='banners'&&j.opening)return startBanners(b)
  if((trial==='titans'||trial==='titanSiege'||trial==='titanRelief')&&j.opening){
    deployTrial(g,trial==='titanSiege'?'assault':'invasion')
    return startTitans(b,trial)
  }
  if(startsTown(trial)&&j.opening)return startCaptain(b,trial)
  if(trial==='invasion'&&j.opening){
    startBanners(b)
    new RivalLevy(b).seed(146)
    for(let i=0;i<60;i++)g.advance()
    return
  }
  if(trial==='assault'&&j.opening)return startAssault(b)
  if(j.opening){
    const lead=trial==='rescue'?'walking':trial==='veyr'?'blades':trial==='glass'?'gods':undefined
    j.opening.trialLead=lead
    if(lead&&!j.discoveries.includes(lead))j.discoveries.push(lead)
  }
  if(trial==='rescue')return j.citadel.trial('exodus')
  if(trial==='veyr')return j.hunt.trial()
  if((trial==='teacher'||trial==='council'||trial==='fronts'||trial==='bloodMoon'||trial==='longNight'||trial==='breach'||trial==='firstAge'||trial==='starAge') && j.opening){
    // Local playtest checkpoint. Resolve the first raid through the normal
    // town and combat rules, leaving the next recruitment order untouched.
    const f=b.frontier!,t=f.towns[0],h=g.heroes[0]
    const advance=(n:number)=>{for(let i=0;i<n;i++)g.advance()}
    advance(6)
    Object.assign(h,{x:f.towns[1].x,y:f.towns[1].y})
    b.survey[0].refresh(b,0)
    Object.assign(h,{x:t.x,y:t.y})
    for(const m of b.wild.militia(t.wild))b.wild.damage(m,3000,0,true,true)
    j.win(t)
    j.found()
    advance(18)
    j.opening.build('tower')
    advance(360)
    for(const m of b.creatures)if(m.hp&&f.horde?.destination(m)===t.id)b.wild.damage(m,3000,0,true,true)
    j.reports.length=0
    advance(130)
    // Allow a choice between an immediate order and a guarded delivery.
    j.nations.view.stores[t.id].stock.fruit=1
    j.nations.view.stores[1].stock.steel=3
    if(trial!=='teacher'){
      // Two histories, one battlefield. The local rehearsal skips the
      // ride back, then uses the same council and orders as a normal run.
      const orchard=f.towns[1]
      b.land.occupy(orchard.site,0)
      orchard.owner=0
      orchard.orcs=false
      if(trial==='council')j.heart.trial=trial
      j.founding!.progress=1
      j.guilds.open(orchard)
      j.earn('healer',orchard.id)
      j.earn('orcHunter',t.id)
      j.envoy={x:t.x-50,y:t.y-45,from:orchard.id,arrived:true}
      j.civilization.gather()
      Object.assign(j.nations.view.stores[t.id].stock,{fruit:4,steel:4})
      j.reports.length=0
      if(trial!=='council'){
        // Same two oaths and troops as the regular campaign. Put the
        // column a short march from Ashwick and leave its defense to you.
        const moon=trial==='bloodMoon'||trial==='longNight'
        if(trial==='starAge')return startStarAge(b,starStart)
        j.found(kindIndex[moon?'healer':'orcHunter'])
        if(trial==='firstAge')return startFirstAge(b,firstPath)
        for(const [i,kind] of (['knight','shield','archer','orcHunter','archer','pike','healer','orcHunter','knight','shield'] as const).entries())
          j.join(ground(b,{x:t.x-32*(i%5),y:t.y+62+34*Math.floor(i/5)}),kind)
        j.reports.length=0
        if(trial==='breach'){
          // Start on the western approach, just outside sight. The rival
          // keeps the real core, defenders, buildings and reinforcements.
          const camp=CAMPS[1]
          const start=ground(b,{x:camp.x-735,y:camp.y})
          Object.assign(h,{x:start.x,y:start.y,dir:0})
          // Bring a siege train for this late-game checkpoint. The crews
          // must still reach the ring and survive the defenders.
          for(const kind of ['ram','ram','knight','healer','shield','knight','pike','catapult','cavalry','cavalry'] as const)
            j.join(t,kind)
          b.earn(h,240)
          j.reports.length=0
          let i=0
          for(const u of b.units(0))if(u.hp&&dist2(u,t)<500**2){
            Object.assign(u,ground(b,{x:h.x-32*Math.floor(i/5),y:h.y+42*(i%5-2)}))
            i++
          }
          j.treasures.award('sunfall',h,false)
          j.treasures.award('phoenix',h,false)
          const escort=['armored','healer','ram','pike','knight','mage','cavalry','shield','knight','ram','archer'] as const
          escort.forEach((kind,n)=>j.join(ground(b,{x:h.x-90+16*(n%4),y:h.y-140+n*20}),kind))
        }else if(moon){
          Object.assign(h,{x:orchard.x,y:orchard.y})
          if(trial==='longNight'){
            const u=j.unliving
            u.mobilize()
            for(let i=0;i<5;i++)u.remember(ground(b,{x:orchard.x-245+i*12,y:orchard.y-30+i*15}),i%2?'orc':'shield',{side:i%2?-1:1})
          }
          j.unliving.moon(8,orchard.id)
        }else{
          const origin=f.towns.filter(q=>q.orcs&&q.population>6).sort((a,c)=>dist2(a,orchard)-dist2(c,orchard))[0]
          if(origin){
            // The expanded gate now holds off a village raid unaided.
            // Stage a town-sized assault for this two-front exercise.
            if(origin.rank<2)origin.rank=2
            f.horde!.send(b,origin,orchard)
            // The scouts rode through the staging town before returning.
            Object.assign(h,{x:origin.x,y:origin.y})
            b.survey[0].refresh(b,0)
            Object.assign(h,{x:t.x,y:t.y})
          }
        }
        advance(6)
      }
      b.survey[0].refresh(b,0)
    }
    return
  }
  if(worldTrial(trial))return startWorld(b,trial)
  j.relics.legacyTrial()
  j.travelers.legacyTrial()
  if(heartTrial(trial))return startHeart(b,trial)
  if(wealthTrial(trial))return j.nations.trial(trial)
  if(trial==='away'||trial==='pursuit'||trial==='bell')return startPatrol(b,trial)
  if(roadTrial(trial))return j.crossing.trial(trial)
  if(armyTrial(trial))return j.guilds.trial(trial)
  if(godTrial(trial))return j.gods.trial(trial)
  if(harvestTrial(trial))return j.harvesters.trial(trial)
  if(walkingTrial(trial))return j.citadel.trial(trial)
  if(deadTrial(trial))return unliving(g,trial)
  if(formationTrial(trial))return formations(g,trial)
  if(trial==='nest'||trial==='roost'||trial==='crater'||trial==='hatch'||trial==='rider')
    return dragons(g,trial)
  const h=g.heroes[0],sites=wildPlaces()
  const p=trial==='den' ? sites.find(q=>q.kind==='lair') :
    trial==='camp' ? sites.find(q=>q.kind==='camp') : sites.findLast(q=>q.kind==='stockade')
  if(!p)return
  h.x=p.x-(trial==='den'?181:trial==='camp'?265:trial==='company'?345:200)
  h.y=p.y+(trial==='den'?120:0)
  if(trial==='stockade'){
    for(let n=1;n<=4;n++)j.join({x:h.x+35+(n%2)*43,y:h.y-95+n*42},'knight')
  }
  if(trial==='company'){
    for(const flank of [-1,1]){
      j.join({x:h.x+18,y:h.y+flank*52},'giant')
      j.join({x:h.x+85,y:h.y+flank*30},'outrider')
      j.join({x:h.x-34,y:h.y+flank*102},'wolfRider')
    }
    j.join({x:h.x+26,y:h.y},'outrider')
  }
  b.survey[0].refresh(b,0)
}
