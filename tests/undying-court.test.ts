import assert from 'node:assert/strict'
import test from 'node:test'
import { attemptFieldAction } from '../src/game/actionFeedback'
import { Battle } from '../src/game/battle'
import { CampaignSave } from '../src/game/campaignSave'
import { defaultPlan, kindIndex, TYPES, type Scenario } from '../src/game/content'
import { traditions } from '../src/game/founding'
import { answerDecision, decisionView, requestConversion, updateDecision } from '../src/game/sharedDecision'
import { volunteer } from '../src/game/frontierRule'
import { deployTrial } from '../src/game/warTrial'
import { pack, unpackExpedition, unpackSolo } from '../src/game/wire'
import { fieldActions } from '../src/view/fieldActions'
import { fieldGroups, fieldMenu, isRite } from '../src/view/fieldEvents'
import { isUndying } from '../src/view/basinArt'
import { withEscorts } from './fieldParty'

function scene(mode:'solo'|'shared'|'peace'|'war'='solo'){
  const g=new Battle(40,1,{seed:351,growth:true,adventure:true,opening:true,
    kingdoms:mode==='peace'||mode==='war'?mode:undefined,expedition:mode==='solo'?undefined:true,
    plans:[defaultPlan(),defaultPlan()]},true)
  if(g.partner)withEscorts(g)
  const b=g.basin!,j=b.journey!,u=j.unliving
  u.view.graves.length=0
  const frame=()=>mode==='solo'?unpackSolo(pack(g)):unpackExpedition(pack(g))
  const offers=()=>fieldActions(frame()).filter(isRite)
  const fill=(leave=0)=>{
    while(u.vacancies()>leave)assert.ok(j.join(g.heroes[0],'shield'))
  }
  const take=()=>{
    u.crown.take(g.heroes[0])
    assert.ok(u.rite(false,'throne'))
  }
  return {b,g,j,u,frame,offers,fill,take}
}

test('A sealed Crown is inert. Mercy leaves the culture intact and cannot be bypassed by a caller or another bell',()=>{
  const {b,g,u,j,frame,offers}=scene()
  const h=g.heroes[0],grave=u.remember(h,'archer')
  u.view.relic={x:h.x,y:h.y}
  u.advance()
  assert.equal(u.crown.path,'sealed')
  const menu=fieldMenu(frame(),offers())
  assert.equal(menu.initial,-1)
  assert.equal(menu.choices.length,2)
  assert.match(menu.choices[0].context!,/Permanent|不可逆/)
  assert.equal(u.crown.assist([grave],1,-1),false)
  assert.equal(u.crown.cast(false),false)
  assert.equal(u.rite(false,'crown',[grave.id]),false)
  assert.equal(u.crown.view.cooldown,0)
  assert.ok(u.rite(true,'throne'))
  assert.equal(u.rite(false,'throne'),false)
  assert.equal(u.crown.path,'mercy')
  assert.equal(j.founding?.undying,undefined)
  assert.equal(u.crown.assist([grave],1,-1),false)
  assert.equal(offers().length,1)
  assert.equal(attemptFieldAction(b,{type:'rite',round:1,mercy:false,expect:'crown'}),'mercy')
  h.hp=70
  assert.ok(u.rite(true,'crown',[grave.id]))
  assert.ok(h.hp>70)
  assert.equal(u.crown.view.freed,1)
  const bell=u.parish.bell(h,-1)
  bell.state='black'
  assert.equal(u.rite(false,bell.id,undefined,true),false)
  assert.equal(u.parish.take(bell,false),false)
  assert.equal(bell.state,'black')
  assert.equal(u.view.allies.length,0)
})

test('An existing civilization loses its oath, keeping the actual veterans, ranks, flag and town schools',()=>{
  const {b,g,j,u,take,frame}=scene()
  deployTrial(g,'council')
  assert.ok(j.found(kindIndex.healer,{shape:0,pattern:0,emblem:1}))
  assert.equal(j.heart.coronation?.kind,'healer')
  const h=g.heroes[0],vet=b.units(0).find(a=>a.hp)!
  vet.merit=12
  const history=[vet.kind,vet.serial,vet.merit,vet.group]
  const schools=[...j.schools],flag=j.founding!.flag
  const before=u.ranks().used
  take()
  assert.equal(u.ranks().used,before)
  assert.equal(j.heart.coronation?.kind,'graveKnight')
  assert.equal(j.founding!.flag,flag)
  assert.ok(schools.every(k=>j.schools.includes(k)))
  assert.ok(j.heart.homes.some(a=>a.town===j.seat&&a.kind==='graveKnight'&&a.capital))
  assert.deepEqual([vet.kind,vet.serial,vet.merit,vet.group],history)
  assert.ok(u.converted(vet))
  assert.ok(isUndying(frame(),0,vet.slot))
  assert.ok(j.join(h,'archer'))
  const apprentice=b.units(0)[b.teams[0].muster!.entered-1]
  assert.ok(u.converted(apprentice))
  b.train(apprentice,'pike')
  assert.ok(u.converted(apprentice))
  apprentice.hp=1
  g.army.refreshRoster(b)
  b.teams[0].horn=100
  assert.ok(b.horn(h))
  assert.equal(apprentice.hp,Math.min(33,TYPES.pike.hp))
  const ghoul=u.spawn('ghoul',h,0)
  u.bite(apprentice,ghoul)
  assert.ok(!b.bites.some(q=>q.slot===apprentice.slot&&!q.side))
})

test('Converting before the council prevents a second founding tradition and its royal order',()=>{
  const {g,j,take}=scene()
  deployTrial(g,'council')
  take()
  assert.deepEqual(traditions(j.founding!),['graveKnight'])
  assert.deepEqual(j.heart.delegates.map(a=>a.kind),['graveKnight'])
  assert.ok(!j.found(kindIndex.orcHunter))
  assert.ok(j.found(kindIndex.graveKnight))
  assert.equal(j.heart.coronation?.kind,'graveKnight')
})

test('A rank IV preview reserves no bodies. Recheck capacity at execution and never charge a failed cast',()=>{
  const {b,g,j,u,take,fill,offers,frame}=scene()
  const h=g.heroes[0]
  take()
  u.crown.view.stage=4
  fill(2)
  const graves=Array.from({length:5},()=>u.remember(h,'pike'))
  const raise=offers()[0].message
  assert.ok(raise?.type==='rite'&&!raise.mercy)
  assert.equal(raise.graves?.length,2)
  assert.ok(j.join(h,'shield'))
  assert.equal(attemptFieldAction(b,raise),'graves')
  assert.equal(u.view.graves.length,5)
  const refreshed=offers()[0].message
  assert.ok(refreshed?.type==='rite'&&!refreshed.mercy)
  assert.equal(refreshed.graves?.length,1)
  assert.equal(attemptFieldAction(b,refreshed),undefined)
  assert.equal(u.view.allies.length,1)
  assert.equal(u.ranks().used,u.ranks().limit)
  assert.equal(u.crown.view.raised,1)
  assert.equal(u.view.graves.length,4)
  assert.equal(j.join(h,'shield'),false)
  assert.equal(volunteer(b,b.frontier!.towns[0],0),undefined)
  assert.equal(b.muster!.wildRecruit(h,'archer',0),undefined)
  g.tick=u.crown.view.cooldown
  delete u.crown.view.wall
  assert.equal(u.crown.cast(false),false)
  assert.equal(u.crown.assist(graves,4,-1),false)
  assert.equal(u.crown.recall(),false)
  assert.equal(u.crown.view.cooldown,g.tick)
  assert.equal(u.crown.view.wall,undefined)
  assert.equal(u.view.graves.length,4)
  assert.equal(attemptFieldAction(b,refreshed),'armyFull')
  assert.match(fieldGroups(frame(),offers())[0].intro!,/Army full|兵额已满/)
  u.view.allies[0].hp=0
  assert.ok(u.crown.assist(graves,4,-1))
  assert.equal(u.ranks().summoned,1)
  assert.equal(u.vacancies(),0)
})

test('A bound bell, its stationed caller and giant limbs cannot exceed the same military cap',()=>{
  const {g,u,fill}=scene()
  const h=g.heroes[0],bell=u.parish.bell(h,-1)
  bell.state='black'
  fill(2)
  assert.equal(u.rite(false,bell.id),false)
  assert.ok(u.rite(false,bell.id,undefined,true))
  assert.equal(u.ranks().summoned,2)
  assert.equal(u.vacancies(),0)
  assert.equal(u.view.allies[0].undead.role,'caller')
  const giant=u.view.allies[1]
  giant.undead.role='giant'
  giant.hp=1
  u.guard.act(giant,h)
  assert.equal(giant.undead.rank,2)
  assert.equal(u.ranks().summoned,2)
})

test('Both co-rulers must agree to transform. A rejection spends nothing and cannot be replayed',()=>{
  const {b,g,j,u,fill}=scene('shared')
  const proposal={type:'rite' as const,round:g.round,mercy:false,expect:'throne' as const}
  const propose=()=>g.asCaptain(1,()=>requestConversion(b,proposal))
  g.asCaptain(1,()=>{
    u.crown.take(g.heroes[0])
    assert.equal(u.rite(false,'throne'),false)
  })
  assert.ok(propose())
  const first=decisionView(b)!
  assert.equal(first.from,1)
  assert.equal(g.asCaptain(1,()=>answerDecision(b,first.id,true)),false)
  assert.ok(answerDecision(b,first.id,false))
  assert.equal(j.founding?.undying,undefined)
  assert.equal(g.asCaptain(1,()=>u.crown.path),'sealed')
  assert.ok(propose())
  const next=decisionView(b)!
  assert.equal(answerDecision(b,first.id,true),false)
  assert.ok(answerDecision(b,next.id,true))
  assert.ok(j.founding?.undying)
  assert.ok(b.units(0).filter(a=>a.hp).every(a=>u.converted(a)))
  assert.equal(u.crown.view.stage,0)
  assert.equal(g.asCaptain(1,()=>u.crown.path),'undying')
  assert.equal(j.reports.filter(e=>e.kind==='immortal').length,1)
  assert.equal(answerDecision(b,next.id,true),false)
  fill(1)
  g.asCaptain(1,()=>{
    u.remember(g.heroes[0],'axe')
    assert.ok(u.rite(false,'crown'))
    assert.equal(u.vacancies(),0)
  })
  assert.equal(u.vacancies(),0)
  assert.ok(!j.join(g.heroes[0],'axe'))
})

test('A co-ruler arriving after a bell choice expired cannot inherit a different target',()=>{
  const {g,b,u,j}=scene('shared')
  const h=g.heroes[0],bell=u.parish.bell(h,-1)
  bell.state='black'
  const bind={type:'rite' as const,round:1,mercy:false,convert:true,expect:bell.id}
  assert.ok(requestConversion(b,bind))
  const id=decisionView(b)!.id
  h.x+=390
  g.tick=15
  updateDecision(b)
  assert.equal(decisionView(b)?.result,'changed')
  assert.equal(g.asCaptain(1,()=>answerDecision(b,id,true)),false)
  assert.equal(u.view.allies.length,0)
  assert.equal(j.founding?.undying,undefined)
  assert.equal(bell.state,'black')
  assert.equal(u.crown.view.stage,0)
})

for(const mode of ['peace','war'] as const)test(mode+' gives the visiting kingdom its own throne, roster, army identity and soul memories',()=>{
  const {g,b,j,u,fill,frame,take}=scene(mode)
  const host=b.units(0).find(a=>a.hp&&a.captain===0)!
  const guest=b.units(0).find(a=>a.hp&&a.captain===1)!
  const place=u.vacancies()
  g.asCaptain(1,()=>{
    take()
    assert.equal(decisionView(b),undefined)
    assert.ok(u.converted(guest))
    assert.ok(!u.converted(host))
    const f=frame()
    assert.ok(isUndying(f,0,guest.slot))
    assert.ok(!isUndying(f,0,host.slot))
    const grave=u.remember(g.heroes[0],'shield',{name:'Aldric',side:0,captain:0})
    u.crown.view.stage=3
    assert.equal(u.rite(false,'crown'),false)
    assert.equal(u.rite(true,'crown'),false)
    assert.ok(u.view.graves.includes(grave))
    fill(1)
    const own=u.remember(g.heroes[0],'archer',{name:'Mira',side:0,captain:1})
    assert.ok(u.rite(false,'crown',[own.id]))
    assert.ok(u.view.graves.includes(grave))
    assert.equal(u.vacancies(),0)
    assert.equal(b.realms!.canRecruit,false)
    assert.ok(!j.join(g.heroes[0],'axe'))
    assert.equal(frame().basin!.journey!.afterlife!.ranks!.used,b.realms!.limit)
  })
  const f=frame()
  assert.ok(isUndying(f,0,guest.slot))
  assert.ok(!isUndying(f,0,host.slot))
  assert.equal(u.vacancies(),place)
  assert.equal(j.founding?.undying,undefined)
  assert.equal(u.crown.view.stage,0)
  assert.ok(j.join(g.heroes[0],'shield'))
})

test('a guest can defend the square alone and claim the town after silencing its bell',()=>{
  const {g,b,u,j}=scene('peace')
  const t=b.frontier!.towns.find(t=>t.site>=0&&t.owner===-1&&!t.orcs)!
  const bell=u.parish.bell(t,t.id)
  const foe=u.spawn('ghoul',t,bell.id)
  Object.assign(g.captain(1),{x:t.x,y:t.y})
  u.parish.siege(bell,[foe])
  assert.equal(bell.siege,0)
  foe.hp=0
  bell.state='black'
  g.asCaptain(1,()=>{
    assert.ok(u.rite(true,bell.id))
    assert.ok(j.pledged.includes(t.id))
    assert.equal(u.crown.view.sanctuary,bell.id)
  })
  assert.equal(b.realms!.owner(t),1)
  assert.ok(!j.pledged.includes(t.id))
  assert.equal(u.crown.view.stage,0)
})

test('seizing a bell town with one free place grants the promised caller, never an extra pledge recruit',()=>{
  const {g,b,u,fill}=scene('peace')
  const t=b.frontier!.towns.find(t=>t.site>=0&&t.owner===-1&&!t.orcs)!
  const bell=u.parish.bell(t,t.id)
  bell.state='black'
  g.asCaptain(1,()=>{
    Object.assign(g.heroes[0],{x:t.x,y:t.y})
    fill(1)
    const soldiers=b.units(0).filter(s=>s.hp&&s.captain===1).length
    assert.ok(u.rite(false,bell.id,undefined,true))
    assert.equal(u.vacancies(),0)
    assert.equal(b.units(0).filter(s=>s.hp&&s.captain===1).length,soldiers)
    assert.deepEqual(u.view.allies.map(m=>m.undead.role),['caller'])
    assert.equal(b.realms!.owner(t),1)
  })
})

test('one co-ruler may grant rest to the other’s fallen bearer without moving the veteran’s story',()=>{
  const {g,b,j,u}=scene('shared')
  const soldier=b.units(0).find(a=>a.hp&&a.captain===1)!
  j.legion.feat(soldier,'giant')
  const veteran=g.asCaptain(1,()=>j.legion.view!)
  assert.equal(veteran.captain,soldier.slot)
  soldier.hp=0
  g.fallen(soldier)
  const grave=u.view.graves.find(q=>q.name===veteran.name)!
  assert.equal(grave.captain,1)
  u.crown.take(g.heroes[0])
  assert.ok(u.rite(true,'throne'))
  assert.ok(u.rite(true,'crown',[grave.id]))
  assert.equal(veteran.story.at(-1)?.kind,'released')
  assert.equal(j.legion.view,undefined)
})

for(const mode of ['peace','war'] as const)test(mode+' keeps the undead from hurting their own company during a duel',()=>{
  const {g,b,u}=scene(mode)
  b.creatures=[]
  const h=g.heroes[0],ally=b.units(0).find(a=>a.hp&&a.captain===0)!
  const rival=b.units(0).find(a=>a.hp&&a.captain===1)!
  for(const [i,a] of [ally,rival].entries())Object.assign(a,{x:h.x+9+i*6,y:h.y})
  const guard=u.spawn('knight',h,-1,true)
  g.army.refreshRoster(b)
  const ours=ally.hp,theirs=rival.hp
  for(let i=0;i<90;i++){
    g.tick+=2
    u.guard.act(guard,h,h)
  }
  assert.equal(ally.hp,ours)
  assert.equal(rival.hp<theirs,mode==='war')
})

for(const mode of ['peace','war'] as const)test(mode+' respects the two kingdoms at a guest ruler’s bone wall',()=>{
  const {g,b,u,take}=scene(mode)
  b.creatures=[]
  const h=g.captain(1)
  const own=b.units(0).find(a=>a.hp&&a.captain===1)!
  const rival=b.units(0).find(a=>a.hp&&a.captain===0)!
  const rivalGuard=u.spawn('knight',h,-1,true)
  g.asCaptain(1,()=>{
    take()
    const ownGuard=u.spawn('knight',h,-1,true)
    const wall={x:h.x,y:h.y,dir:0,until:g.tick+120}
    for(const m of [own,rival,ownGuard,rivalGuard])Object.assign(m,{x:h.x,y:h.y})
    const before=[own.hp,ownGuard.hp,rival.hp,rivalGuard.hp]
    g.army.refreshRoster(b)
    Object.assign(u.crown.view,{stage:4,wall})
    u.crown.advance()
    assert.equal(own.hp,before[0])
    assert.equal(ownGuard.hp,before[1])
    assert.equal(rival.hp<before[2],mode==='war')
    assert.equal(rivalGuard.hp<before[3],mode==='war')
  })
})

test('A legacy Crown keeps its progress and counts existing summons while awaiting an explicit path',()=>{
  const {u,g,j,frame}=scene()
  Object.assign(u.crown.view,{stage:3,raised:5,freed:2})
  const prior=u.spawn('knight',g.heroes[0],-1,true)
  const grave=u.remember(g.heroes[0],'axe')
  assert.equal(frame().basin!.journey!.afterlife!.crown.path,'sealed')
  assert.equal(u.crown.assist([grave],1,-1),false)
  assert.equal(u.ranks().summoned,1)
  assert.ok(u.rite(false,'throne'))
  assert.equal(u.crown.view.stage,3)
  assert.equal(u.crown.view.raised+u.crown.view.freed,7)
  assert.equal(u.view.allies[0],prior)
  assert.ok(j.founding?.undying)
})

for(const mode of [undefined,'peace','war'] as const)test((mode??'shared')+' · reloading keeps the new oath, the actual bearer, and exactly one summoned company',async()=>{
  const s:Scenario={seed:351,growth:true,adventure:true,opening:true,expedition:true,kingdoms:mode,
    plans:[defaultPlan(),defaultPlan()],look:981,otherLook:756}
  const g=new Battle(40,1,s,true),save=new CampaignSave(g,s),u=g.basin!.journey!.unliving
  g.asCaptain(1,()=>{
    u.crown.take(g.heroes[0])
    if(mode)assert.ok(u.rite(false,'throne'))
    else assert.ok(requestConversion(g.basin!,{type:'rite',round:1,mercy:false,expect:'throne'}))
  })
  if(!mode)assert.ok(answerDecision(g.basin!,decisionView(g.basin!)!.id,true))
  g.asCaptain(1,()=>{
    u.view.graves.length=0
    u.remember(g.heroes[0],'shield')
    assert.ok(u.rite(false,'crown'))
  })
  const file=await save.write({intel:{},feed:{}},'expedition')
  const loaded=(await CampaignSave.read(file,false,'expedition')).save.battle
  const b=loaded.basin!,j=b.journey!
  assert.equal(decisionView(b),undefined)
  assert.equal(!!j.founding?.undying,!mode)
  assert.equal(j.unliving.crown.view.stage,0)
  loaded.asCaptain(1,()=>{
    assert.ok(j.founding?.undying)
    assert.equal(j.unliving.crown.path,'undying')
    assert.equal(j.unliving.crown.view.raised,1)
    assert.equal(j.unliving.ranks().summoned,1)
    assert.equal(j.unliving.view.allies[0].undead.captain,1)
  })
})
