import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { priceAt } from '../src/game/estateRules'
import { estateOrder } from '../src/game/estates'
import { SIDES, foe, type Kingdoms, type Vec } from '../src/game/model'
import { advancePeople, peopleOrder, peopleView } from '../src/game/people'
import { adults, bond, requestTarget, type PeopleOrder } from '../src/game/peopleRules'
import { pack, unpackExpedition } from '../src/game/wire'
import { hireTarget, trainingOptions, trainingTarget } from '../src/game/workshop'
import { canMeet, meetingDelay, peopleTrail, visitTarget } from '../src/view/peopleRoad'
import { TrailTracker } from '../src/view/trails'

type Command<T=PeopleOrder>=T extends PeopleOrder?Omit<T,'serial'>:never
function kingdoms(mode:Kingdoms='peace'){
  const g=new Battle(40,1,{seed:351,growth:true,adventure:true,opening:true,expedition:true,
    kingdoms:mode,plans:[defaultPlan(),defaultPlan()]},true)
  const b=g.basin!,j=b.journey!,towns=b.frontier!.towns
  const move=({x,y}:Vec)=>Object.assign(g.heroes[0],{x,y})
  b.creatures=[]
  // The two guild masters live under different kinds of flags.
  for(const seat of SIDES)g.asCaptain(seat,()=>{
    const t=towns[foe(seat)]
    if(t.wild>=0)b.wilderness[t.wild].guards=0
    move(t)
    assert.ok(j.found(-1))
    j.opening!.estate!.pack={fruit:seat+2,timber:1,steel:1}
    j.wealth.crown.coins=10+seat
  })
  const frame=()=>unpackExpedition(pack(g))
  const family=()=>peopleView(b)!.family
  const act=(command:Command)=>peopleOrder(b,{...command,serial:family()?.serial??0})
  const clock=(seconds:number)=>{g.tick+=seconds*60;advancePeople(b)}
  return {g,b,j,towns,move,frame,family,act,clock}
}

for(const seat of SIDES)test('Allied captain '+(seat+1)+' can follow a guild master and court them using a private pack',()=>{
  const {g,b,j,towns,move,frame,family,act,clock}=kingdoms()
  const town=seat,t=towns[town],person=adults(t,[]).find(r=>r.role==='guild')!.id
  const tracker=new TrailTracker(),owner=foe(seat)
  g.asCaptain(seat,()=>{
    tracker.follow(frame(),visitTarget(person))
    assert.equal(tracker.tracked?.request?.person,person)
    assert.equal(tracker.tracked?.place?.x,t.x)
    assert.ok(!canMeet(frame(),t))
    assert.ok(!act({action:'visit',person}))
    move(t)
    const f=frame()
    tracker.update(f)
    assert.equal(tracker.tracked?.action,'residents')
    assert.ok(canMeet(f,f.basin!.frontier!.towns[town]))
    assert.ok(act({action:'visit',person}))
    assert.ok(act({action:'gift',person}))
    assert.ok(!act({action:'gift',person}))
    assert.equal(j.opening!.estate!.pack.fruit,seat+1)
    assert.equal(bond(family(),person).favor,55)
    assert.ok(act({action:'date',person}))
    assert.ok(!act({action:'propose',person}))
    clock(20)
    assert.ok(act({action:'visit',person}))
    assert.equal(bond(family(),person).favor,75)
    if(seat)clock(1)
    const action=seat?'yes':'propose'
    t.danger=true
    assert.ok(!act({action,person}))
    t.danger=false
    assert.ok(act({action,person}))
    assert.equal(family()!.spouse?.person.id,person)
    assert.ok(!act({action:'birth',town}))
    assert.ok(!act({action:'adopt',town}))
    move(towns[owner])
    assert.ok(act({action:'adopt',town:owner}))
    clock(110)
    assert.ok(!act({action:'govern',town,child:0}))
    assert.ok(act({action:'govern',town:owner,child:0}))
    assert.equal(b.realms!.owner(t),owner)
  })
  g.asCaptain(owner,()=>{
    const view=frame().basin!.journey!
    assert.equal(view.people!.family,undefined)
    assert.equal(view.people!.otherSpouse,person)
    assert.ok(!view.reports!.some(e=>e.kind==='family'))
    assert.equal(view.opening!.estate!.pack.fruit,owner+2)
    assert.ok(j.opening!.construction.held(t))
  })
})

test('A guild master can marry only once even if both rulers are dating them',()=>{
  const {g,towns,move,act,clock,family}=kingdoms()
  const t=towns[1],person=adults(t,[]).find(r=>r.role==='guild')!.id
  for(const seat of SIDES)g.asCaptain(seat,()=>{
    move(t)
    for(const action of ['visit','gift','date'] as const)assert.ok(act({action,person}))
  })
  clock(20)
  for(const seat of SIDES)g.asCaptain(seat,()=>assert.ok(act({action:'visit',person})))
  g.asCaptain(1,()=>assert.ok(act({action:'propose',person})))
  assert.equal(family()!.dating,undefined)
  assert.ok(!act({action:'propose',person}))
  assert.ok(!act({action:'date',person}))
  assert.ok(act({action:'accept',person}))
})

test('Only a personal delivery changes allied stores. Requests cannot assign a local project or spend allied funds',()=>{
  const {g,b,j,towns,move,act,frame,family}=kingdoms()
  const town=1,t=towns[town],store=j.wealth.stores[town],person=adults(t,[])[0].id
  const ownerCoins=j.wealth.crown.coins,ownerPoints=b.teams[0].points,ownerBag={...j.opening!.estate!.pack}
  store.stock={fruit:2,timber:3,steel:3}
  g.asCaptain(1,()=>{
    move(t)
    const a=j.opening!.estate!,points=b.teams[0].points,coins=j.wealth.crown.coins
    assert.ok(!act({action:'accept',person,good:'steel'}))
    assert.ok(act({action:'accept',person,good:'fruit'}))
    const q=family()!.requests[0]
    assert.equal(q.offer,'ally')
    delete a.pack.fruit
    assert.ok(!act({action:'submit',person}))
    assert.equal(store.stock.fruit,2)
    a.pack.fruit=1
    store.stock.fruit=9
    assert.ok(!act({action:'submit',person}))
    assert.equal(a.pack.fruit,1)
    const route=peopleTrail(frame(),requestTarget(person))!
    assert.doesNotMatch(route.story+route.hint,/9\/9|库存|stock/i)
    store.stock.fruit=2
    move(towns[0])
    assert.ok(!act({action:'submit',person}))
    move(t)
    assert.ok(act({action:'submit',person}))
    assert.equal(g.seatId,1)
    assert.equal(g.actingCaptain,1)
    assert.ok(!act({action:'submit',person}))
    assert.equal(a.pack.fruit,undefined)
    assert.deepEqual(store.stock,{fruit:3,timber:3,steel:3})
    assert.equal(t.life!.backing,undefined)
    assert.equal(bond(family(),person).favor,40)
    assert.equal(j.wealth.crown.coins,coins+q.coins)
    assert.equal(b.teams[0].points,points+q.points)
    const notices=frame().basin!.journey!.reports!.filter(e=>e.kind==='request')
    assert.equal(notices.length,2)
    for(const e of notices)assert.ok(e.kind==='request'&&e.stock===undefined&&e.help===undefined)
  })
  assert.equal(g.actingCaptain,undefined)
  assert.equal(j.wealth.crown.coins,ownerCoins)
  assert.equal(b.teams[0].points,ownerPoints)
  assert.deepEqual(j.opening!.estate!.pack,ownerBag)
  assert.ok(!j.reports.some(e=>e.kind==='request'))
  assert.equal(family(),undefined)
})

test('An allied town never offers a visitor the owner’s road orders',()=>{
  const {g,b,j,towns,move,act,family,frame}=kingdoms()
  const t=towns[1],person=adults(t,[])[0].id
  move(t)
  assert.ok(act({action:'visit',person}))
  family()!.bonds[person].done=2
  j.opening!.estate!.crews=[{town:t.id,captain:0,from:{x:t.x,y:t.y},to:{x:500,y:400},source:'field',
    id:2,price:0,start:0,done:90,good:'steel',full:true,loaded:true}]
  assert.ok(act({action:'accept',person,route:'crew/steel'}))
  b.realms!.occupiedSite(t.site,1)
  const delivery=()=>j.report({kind:'supplyCrew',town:t.id,good:'steel',phase:'delivered',paid:0})
  g.asCaptain(1,delivery)
  delivery()
  assert.equal(family()!.requests[0].arrived,undefined)
  const path=peopleTrail(frame(),requestTarget(person))!
  assert.match(path.story!,/Another ruler|其他领主/)
  assert.ok(act({action:'abandon',person}))
  assert.ok(!act({action:'accept',person,route:'crew/steel'}))
  assert.ok(act({action:'accept',person,route:'hunt'}))
  const q=family()!.requests[0]
  assert.equal(q.road,undefined)
  assert.equal(q.count,3)
  delivery()
  assert.ok(!act({action:'submit',person}))
  g.heroes[0].kills+=3
  assert.ok(act({action:'submit',person}))
})

test('The host cannot use a visit to manage the guest’s town or settle a specialist there',()=>{
  const {b,j,towns,move,act,frame}=kingdoms()
  const town=0,t=towns[town],person=adults(t,[])[0].id
  const specialist=peopleView(b)!.specialists[0],field=j.wealth.riches.fields[specialist.field]
  const a=j.opening!.estate!
  move(field)
  a.pack[field.good]=1
  b.survey[0].refresh(b,0)
  assert.ok(act({action:'free',specialist:specialist.id}))
  move(t)
  assert.ok(act({action:'visit',person}))
  assert.ok(!act({action:'welcome',specialist:specialist.id,town}))
  assert.ok(!j.found(-1))
  assert.ok(!j.opening!.build('tower',town))
  assert.ok(!j.banners!.order({action:'garrison',town,count:1}))
  assert.ok(!frame().basin!.journey!.opening!.offers.some(o=>o.town===town))
  const school=j.guilds.house(town)!,unit=school.unit,made=school.made
  j.guilds.act(false,trainingTarget(school,trainingOptions(t,school)[0]))
  j.guilds.act(false,hireTarget(school,0))
  assert.deepEqual([school.unit,school.made],[unit,made])
  const {serial}=a,store=j.wealth.stores[town]
  store.stock={fruit:5}
  assert.ok(!estateOrder(b,{action:'buy',town,good:'fruit',price:priceAt('fruit',store.specialty),serial}))
  assert.ok(!estateOrder(b,{action:'deposit',town,serial}))
  assert.equal(a.serial,serial)
  assert.deepEqual(store.stock,{fruit:5})
  move(towns[1])
  assert.ok(act({action:'welcome',specialist:specialist.id,town:1}))
})

test('Both flags close to visits during war, even when the town is otherwise safe',()=>{
  const {g,towns,move,act,frame,family}=kingdoms('war')
  for(const seat of SIDES)g.asCaptain(seat,()=>{
    const t=towns[seat],person=adults(t,[]).find(r=>r.role==='guild')!.id
    move(t)
    const f=frame()
    assert.ok(meetingDelay(f,t))
    assert.ok(!canMeet(f,t))
    assert.equal(peopleTrail(f,visitTarget(person))?.action,undefined)
    for(const action of ['visit','gift','date','accept'] as const)assert.ok(!act({action,person}))
    assert.equal(family(),undefined)
  })
})

test('A pinned visit explains how to arrive on foot only near the allied square',()=>{
  const {j,towns,move,act,frame}=kingdoms()
  const t=towns[0],person=adults(t,[])[0].id
  const trail=()=>peopleTrail(frame(),visitTarget(person))!
  j.roost.view.mounted=true
  assert.equal(trail().action,'residents')
  move(t)
  assert.match(trail().hint!,/dragon|龙/)
  assert.equal(trail().action,undefined)
  assert.ok(!act({action:'visit',person}))
  j.roost.view.mounted=false
  j.citadel.view.aboard=true
  assert.match(trail().hint!,/Citadel|巨城/)
  assert.equal(trail().action,undefined)
  assert.ok(!act({action:'visit',person}))
  j.citadel.view.aboard=false
  assert.equal(trail().action,'residents')
  assert.ok(act({action:'visit',person}))
})

test('The worker rechecks a dangerous or changed flag, occupation, and a visitor on foot',()=>{
  const {g,b,j,towns,move,act,frame,family}=kingdoms()
  const t=towns[1],flag=b.sites[t.site],person=adults(t,[])[0].id
  g.asCaptain(1,()=>{
    move(t)
    const blocked=()=>{
      const f=frame()
      assert.ok(!canMeet(f,f.basin!.frontier!.towns[t.id]))
      assert.equal(peopleTrail(f,visitTarget(person))?.action,undefined)
      for(const action of ['visit','gift','accept'] as const)assert.ok(!act({action,person}))
    }
    flag.contested=true
    blocked()
    flag.contested=false
    flag.raising=1
    blocked()
    flag.raising=-1
    flag.owner=1
    blocked()
    flag.owner=0
    t.orcs=true
    blocked()
    t.orcs=false
    t.danger=true
    blocked()
    t.danger=false
    g.heroes[0].back=1
    assert.ok(!act({action:'visit',person}))
    g.heroes[0].back=0
    assert.ok(canMeet(frame(),t))
    j.unliving.parish.bell(t,t.id).state='black'
    blocked()
    assert.equal(family(),undefined)
  })
  const wild=towns[0]
  move(wild)
  b.wilderness[wild.wild].claim=1
  assert.ok(!act({action:'visit',person:adults(wild,[])[0].id}))
  assert.ok(!canMeet(frame(),wild))
})
