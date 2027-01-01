import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { CampaignSave } from '../src/game/campaignSave'
import { defaultPlan, type Scenario } from '../src/game/content'
import { estateOrder } from '../src/game/estates'
import { visibility } from '../src/game/vision'
import { original } from '../src/game/landscape'
import type { Vec } from '../src/game/model'
import { advancePeople, peopleOrder } from '../src/game/people'
import { adults, bond, guildGender, isRoyal, nextRequest, requestTarget, treaties, type PeopleOrder, type Royal } from '../src/game/peopleRules'
import { royalGift } from '../src/game/royalGifts'
import { rewardChanges } from '../src/view/rewardChanges'
import { guestOrder } from '../src/game/adventureOrders'
import { pack, unpackSolo, unpackExpedition } from '../src/game/wire'
import { ADVENTURE_RANKS } from '../src/game/skillRules'
import { TrailTracker } from '../src/view/trails'
import { collectTarget, peopleTrail, visitTarget } from '../src/view/peopleRoad'
import { requestSupply, supplyTrail } from '../src/view/supplyRoutes'

type Command<T=PeopleOrder>=T extends PeopleOrder?Omit<T,'serial'>:never
function fixture(mode?:'shared'|'war'|'peace'){
  const scenario:Scenario={seed:351,growth:true,adventure:true,opening:true,expedition:mode?true:undefined,
    kingdoms:mode==='shared'?undefined:mode,plans:[defaultPlan(),defaultPlan()]}
  const g=new Battle(40,1,scenario,true),b=g.basin!,j=b.journey!,t=b.frontier!.towns[1]
  const save=mode?undefined:new CampaignSave(g,scenario)
  const move=(p:Vec)=>{
    const h=g.heroes[0]
    h.x=p.x;h.y=p.y
    b.survey[0].refresh(b,0)
  }
  const claim=()=>{
    b.land.occupy(t.site,0)
    b.realms?.occupiedSite(t.site,g.seatId)
    t.owner=0
    j.seat=t.id
    assert.ok(j.opening!.construction.held(t))
  }
  const clock=(seconds:number)=>{
    for(let i=0;i<seconds;i++){g.tick+=60;advancePeople(b)}
  }
  const people=()=>j.view.people!
  const act=(o:Command)=>peopleOrder(b,{...o,serial:people().family?.serial??0})
  const roster=adults(t,people().specialists),princess=roster.find(p=>p.role==='princess')!,merchant=roster.find(p=>p.role==='guild')!
  const stock=()=>{
    const a=j.opening!.estate??={pack:{},serial:0,farms:[],rocks:{}}
    a.pack={fruit:3,timber:3,steel:2}
    return a
  }
  const date=(person:number)=>{
    move(b.frontier!.towns[Math.floor(person/100)]);stock()
    assert.ok(act({action:'visit',person}))
    assert.ok(act({action:'gift',person}))
    assert.ok(act({action:'date',person}))
    assert.ok(!act({action:'propose',person}))
    clock(20)
    assert.ok(act({action:'visit',person}))
    assert.ok(!act({action:'visit',person}))
  }
  move(t)
  return {g,b,j,t,save,move,claim,clock,people,act,princess,merchant,stock,date}
}

test('The giver requires a real item, updates the journal and never pays twice',async()=>{
  const {g,b,j,t,save,move,people,act,clock}=fixture()
  const tracker=new TrailTracker(),person=adults(t,[])[0].id
  const trail=()=>{tracker.update(unpackSolo(pack(g)));return tracker.tracked}
  assert.equal(j.peopleBook,undefined)
  assert.ok(act({action:'accept',person}))
  const q=people().family!.requests[0],s=j.nations.riches.view.fields[q.field]
  assert.equal(trail()?.target,'request/'+person)
  // This giver's nominal field is hidden, but a nearby tree is known.
  const first=trail()!,frame=unpackSolo(pack(g))
  assert.equal(visibility(frame,0,s),0)
  assert.equal(visibility(frame,0,first.place!),2)
  assert.match(first.action!,/^extract\//)
  assert.equal(original(Number(first.action!.split('/')[1])).kind,'tree')
  assert.ok(!act({action:'submit',person}))
  // Gathering the same material elsewhere also starts the return trip.
  move(s)
  assert.ok(estateOrder(b,{action:'gather',field:q.field,good:q.good,serial:0}))
  assert.equal(trail()?.place?.x,t.x)
  clock(1)
  assert.equal(j.reports.at(-1)?.kind,'request')
  assert.ok(!act({action:'submit',person}))
  move(t)
  const coins=j.wealth.crown.coins
  assert.ok(act({action:'submit',person}))
  assert.equal(j.opening!.estate!.pack[q.good],undefined)
  assert.equal(j.wealth.crown.coins,coins+q.coins)
  assert.equal(bond(people().family,person).favor,40)
  assert.equal(peopleOrder(b,{action:'submit',serial:1,person}),false)
  assert.equal(act({action:'submit',person}),false)
  assert.notEqual(trail()?.target,'request/'+person)
  assert.ok(act({action:'accept',person}))
  const survey=people().family!.requests[0]
  assert.equal(survey.stage,1)
  assert.ok(!act({action:'survey',person}))
  move(j.wealth.riches.fields[survey.field])
  assert.ok(act({action:'survey',person}))
  assert.ok(!act({action:'survey',person}))
  move(t)
  assert.ok(act({action:'submit',person}))
  assert.ok(act({action:'accept',person}))
  g.heroes[0].kills+=2
  assert.ok(!act({action:'submit',person}))
  g.heroes[0].kills++
  assert.ok(act({action:'submit',person}))
  assert.ok(!act({action:'accept',person}))
  const data=await save!.write({intel:{},feed:{}})
  const restored=(await CampaignSave.read(data)).save.battle.basin!.journey!
  assert.deepEqual(restored.view.people,people())
  assert.equal(restored.view.people?.family?.bonds[person].done,3)
  assert.equal(b.teams[0].renown,3)
  assert.equal(g.heroes[0].growth,1)
})

test('A supply preview is a personal route, never an acceptance, and leads back to the giver',()=>{
  const {g,b,j,t,move,act,people}=fixture(),who=adults(t,[])[0],tracker=new TrailTracker()
  const q=nextRequest(who,0,j.wealth.riches.fields,t,0,j.wealth.stores[t.id])!
  const frame=()=>unpackSolo(pack(g)),target=collectTarget(q)
  tracker.follow(frame(),target)
  const route=tracker.tracked!,id=Number(route.action!.split('/')[1])
  assert.equal(route.target,target)
  assert.ok(tracker.pages(frame()).some(p=>p.target===target))
  assert.equal(people().family,undefined)
  move(route.place!)
  assert.ok(estateOrder(b,{action:'extract',kind:'tree',id,serial:0}))
  tracker.update(frame())
  assert.equal(tracker.tracked?.action,'residents')
  assert.equal(tracker.tracked?.request?.person,who.id)
  assert.equal(tracker.tracked?.place?.x,t.x)
  assert.equal(people().family,undefined)
  move(t)
  assert.ok(act({action:'accept',person:who.id,good:q.good}))
  tracker.update(frame())
  assert.equal(tracker.pinned,'request/'+who.id)
  assert.ok(act({action:'submit',person:who.id}))
  tracker.update(frame())
  assert.equal(tracker.pinned,undefined)
})

test('Supply guidance respects stock, prices, fog and cooldowns even with a large pack',()=>{
  const {g,t}=fixture(),f=unpackSolo(pack(g)),j=f.basin!.journey!,w=j.wealth!
  const source=()=>requestSupply(f,'fruit')
  for(const store of w.stores)store.stock={}
  const hidden=f.basin!.frontier!.towns.find(u=>!visibility(f,0,u))!
  Object.assign(hidden,{owner:-1,orcs:false,danger:false})
  w.stores[hidden.id].stock.fruit=8
  w.crown.coins=4
  assert.equal(source().path,undefined)
  w.stores[t.id].stock.fruit=4
  assert.equal(source().path?.action,'supplies')
  assert.equal(requestSupply(f,'fruit',source().path?.target,t.id).path,undefined)
  assert.equal(w.crown.coins,4)
  assert.equal(w.stores[t.id].stock.fruit,4)
  w.crown.coins=0
  assert.equal(source().path,undefined)
  assert.match(source().label,/1/)
  const field=w.riches.fields.find(p=>p.good==='fruit')!
  Object.assign(field,{x:t.x,y:t.y,pickedUntil:f.tick+120})
  assert.match(source().label,/2/)
  f.tick+=120
  assert.equal(source().path?.place,field)
  field.sealed=0
  assert.equal(source().path,undefined)
  const rock=requestSupply(f,'steel').path!
  assert.match(rock.target!,/rock/)
  const id=Number(rock.target!.split('/').at(-1))
  j.opening!.estate={serial:0,farms:[],pack:{},rocks:{[id]:f.tick+60}}
  assert.notEqual(requestSupply(f,'steel',rock.target).path?.target,rock.target)
  j.opening!.estate.pack={fruit:888}
  assert.match(requestSupply(f,'timber').path?.target??'',/tree/)
  const city=f.basin!.frontier!.towns[t.id],home='supply/return/'+city.id+'/fruit'
  city.owner=0
  j.opening!.offers=[{town:city.id,kind:'tower',seconds:9,stock:0,site:city}]
  assert.equal(supplyTrail(f,home)?.place,city)
  city.danger=true
  assert.equal(supplyTrail(f,home),undefined)
  city.danger=false
  j.opening!.estate.pack={}
  assert.equal(supplyTrail(f,home),undefined)
})

test('Courting is optional, proposals work in both directions, children inherit and govern only after 18',async()=>{
  const {g,b,j,t,save,claim,people,act,clock,date,princess}=fixture()
  claim()
  const person=princess.id
  assert.ok(!act({action:'propose',person}))
  assert.ok(!act({action:'date',person}))
  assert.ok(!act({action:'visit',person:999}))
  date(person)
  clock(1)
  assert.equal(people().family!.dating?.proposal,true)
  assert.ok(!act({action:'propose',person}))
  assert.ok(act({action:'decline',person}))
  assert.ok(!act({action:'yes',person}))
  assert.ok(act({action:'date',person}))
  assert.ok(act({action:'propose',person}))
  assert.ok(!act({action:'date',person:adults(t,[])[0].id}))
  assert.equal(people().family?.spouse?.person.role,'princess')
  g.heroes[0].weapon='bow'
  for(let i=0;i<ADVENTURE_RANKS[3];i++)b.deeds!.achieve('quest','family/'+i)
  assert.equal(g.heroes[0].growth,4)
  assert.equal(b.teams[0].mastery,4)
  const town=t.id
  assert.ok(act({action:'birth',town}))
  assert.ok(!act({action:'adopt',town}))
  clock(20)
  assert.ok(act({action:'adopt',town}))
  const child=people().family!.children[0]
  assert.equal(child.weapon,'bow')
  assert.equal(child.skill,4)
  assert.equal(child.craft,princess.craft)
  clock(89)
  assert.ok(!act({action:'govern',child:0,town}))
  clock(1)
  assert.ok(act({action:'govern',child:0,town}))
  const coins=j.wealth.crown.coins,points=b.teams[0].points
  clock(30)
  assert.ok(j.wealth.crown.coins>coins)
  assert.ok(b.teams[0].points>points)
  assert.ok(b.units(0).some(u=>u.hp&&u.kind===princess.troop))
  assert.equal(child.points,2)
  assert.ok(!act({action:'govern',child:1,town}))
  const data=await save!.write({intel:{},feed:{}})
  const restored=(await CampaignSave.read(data)).save.battle.basin!.journey!
  assert.deepEqual(restored.view.people,people())
  b.sites[t.site].owner=1
  clock(60)
  assert.equal(child.points,2)
  assert.ok(act({action:'recall',child:0,town}))
  assert.ok(!act({action:'govern',child:0,town}))
})

test('The two guild leaders keep their identities and every court can offer each of four gifts',()=>{
  const {b}=fixture()
  const guilds=b.frontier!.towns.flatMap(t=>adults(t,[])).filter(r=>r.role==='guild')
  assert.deepEqual(guilds.map(r=>[r.name,r.gender,guildGender(r.id)]).sort(),[
    ['Neri','female','female'],['Omar','male','male'],
  ])
  const roles=Object.keys(treaties) as Royal[]
  const gifts=['building','gold','learning','rare']
  for(let seed=0;seed<128;seed++){
    const offers=roles.map(role=>royalGift(seed,role))
    assert.deepEqual([...offers].sort(),gifts)
    assert.deepEqual(roles.map(role=>royalGift(seed,role)),offers)
  }
  for(const role of roles)assert.deepEqual([...new Set(Array.from({length:128},(_,i)=>royalGift(i,role)))].sort(),gifts)
})

for(const role of ['princess','prince','queen','king'] as const)
  test(role+' pays the previewed wedding gift once, waits for a safe town and resumes after loading',async()=>{
    const {b,j,g,t,save,date,act,claim,people,clock}=fixture()
    const person=b.frontier!.towns.flatMap(t=>adults(t,[])).find(r=>r.role===role)!.id
    claim()
    date(person)
    const kind=royalGift(b.worldSeed,role)
    const wallet=()=>{
      const pack=j.opening!.estate!.pack
      return [j.wealth.crown.coins,b.teams[0].points,pack.timber??0,pack.steel??0,pack.scale??0,pack.scrap??0]
    }
    const initial=wallet(),expected={
      gold:[8,0,0,0,0,0],learning:[0,6,0,0,0,0],
      building:[0,0,2,2,0,0],rare:[0,0,0,0,1,1],
    }[kind]
    const received=()=>wallet().map((n,i)=>n-initial[i])
    const frame=()=>unpackSolo(pack(g))
    const before=frame()
    assert.ok(act({action:'propose',person}))
    const grant=people().family!.spouse!.grant!
    assert.equal(grant.kind,kind)
    assert.equal(grant.deliveries,1)
    assert.deepEqual(received(),expected)
    assert.equal(act({action:'propose',person}),false)
    assert.deepEqual(received(),expected)
    const rows=rewardChanges(before,frame(),0).filter(r=>r.source.startsWith('Wedding gift'))
    assert.deepEqual(rows.map(r=>r.amount),expected.filter(Boolean))
    clock(59)
    assert.equal(grant.deliveries,1)
    const data=await save!.write({intel:{},feed:{}})
    const restored=(await CampaignSave.read(data)).save.battle
    const own=restored.basin!.journey!.view.people!.family!.spouse!.grant!
    assert.deepEqual(own,grant)
    restored.tick+=60
    advancePeople(restored.basin!)
    assert.equal(own.deliveries,2)
    assert.equal(own.kind,kind)
    t.danger=true
    clock(65)
    assert.equal(grant.deliveries,1)
    t.danger=false
    const waiting=frame()
    clock(1)
    assert.equal(grant.deliveries,2)
    assert.deepEqual(received(),expected.map(n=>2*n))
    const gifts=rewardChanges(waiting,frame(),0).filter(r=>r.source.startsWith('Royal gift'))
    assert.deepEqual(gifts.map(r=>r.amount),expected.filter(Boolean))
    clock(1)
    assert.equal(grant.deliveries,2)
  })

test('A guest royal gift uses the same offer on both screens and only the marrying ruler receives it',()=>{
  const {g,j,b,people,claim,date,act}=fixture('peace')
  const court=b.frontier!.towns.flatMap(t=>adults(t,[])).find(r=>isRoyal(r.role)&&royalGift(b.worldSeed,r.role)==='gold')!
  const coins=j.wealth.crown.coins
  g.asCaptain(1,()=>{
    claim()
    date(court.id)
    const funds=j.wealth.crown.coins
    assert.ok(act({action:'propose',person:court.id}))
    assert.equal(j.wealth.crown.coins,funds+8)
    assert.equal(people().family!.spouse?.grant?.kind,'gold')
  })
  assert.equal(j.wealth.crown.coins,coins)
  assert.equal(people().family,undefined)
  const [host,guest]=([0,1] as const).map(s=>g.asCaptain(s,()=>unpackExpedition(pack(g)).basin!))
  assert.equal(host.worldSeed,guest.worldSeed)
  assert.equal(royalGift(host.worldSeed!,court.role as Royal),'gold')
  assert.equal(guest.journey!.people!.family!.spouse?.grant?.kind,'gold')
  assert.equal(host.journey!.people!.family,undefined)
})

test('A guild proposal can be accepted. Guild shares pay only while a town is held.',()=>{
  const {j,t,claim,people,act,clock,date,merchant}=fixture()
  date(merchant.id)
  clock(1)
  assert.ok(act({action:'yes',person:merchant.id}))
  assert.equal(people().family!.spouse?.person.id,merchant.id)
  const coins=j.wealth.crown.coins
  clock(30)
  assert.equal(j.wealth.crown.coins,coins)
  claim()
  clock(30)
  assert.equal(j.wealth.crown.coins,coins+5)
  t.danger=true
  clock(30)
  assert.equal(j.wealth.crown.coins,coins+5)
})

for(const mode of ['shared','peace','war'] as const)test(mode+' guests have individual jobs and a unique rescue escort',()=>{
  const {g,b,j,t,claim,people,move,act,clock,stock,princess}=fixture(mode)
  const person=princess.id
  assert.ok(act({action:'accept',person}))
  const order={type:'people',round:g.round,order:{action:'accept',person,serial:0}}
  assert.equal(guestOrder(order,g),true)
  for(const invalid of [{person:NaN},{serial:-1},{action:'marry'},{town:1},{person:999999}]){
    assert.ok(!guestOrder({...order,order:{...order.order,...invalid}},g))
  }
  g.asCaptain(1,()=>{
    move(t);stock()
    assert.equal(people().family,undefined)
    assert.ok(act({action:'accept',person}))
    assert.ok(act({action:'submit',person}))
    assert.ok(!act({action:'submit',person}))
    assert.equal(unpackExpedition(pack(g)).basin!.journey!.people!.seat,1)
  })
  assert.equal(people().family?.requests.length,1)
  assert.equal(b.teams[0].renown,0)
  assert.ok(!j.reports.some(e=>e.kind==='request'&&e.state==='paid'))
  const first=people().specialists[0],field=j.nations.riches.view.fields[first.field]
  assert.ok(!act({action:'free',specialist:0}))
  g.asCaptain(1,()=>{
    move(field)
    stock().pack[field.good]=1
    assert.ok(act({action:'free',specialist:0}))
    assert.ok(!act({action:'welcome',specialist:0,town:t.id}))
  })
  move(field)
  stock().pack[field.good]=1
  assert.ok(!act({action:'free',specialist:0}))
  g.asCaptain(1,()=>{
    move(t)
    claim()
    assert.ok(act({action:'welcome',specialist:0,town:t.id}))
    assert.ok(!act({action:'welcome',specialist:0,town:t.id}))
    assert.ok(adults(t,people().specialists).some(r=>r.role==='surgeon'))
  })
  const guest=g.partner!
  guest.hp=100
  clock(6)
  assert.equal(guest.hp,132)
  assert.equal(people().specialists[0].service,32)
  assert.ok(!j.reports.some(e=>e.kind==='rescueTalent'))
})

for(const mode of ['shared','peace','war'] as const)test(mode+' · an outdated town priority never spends another captain’s supplies',()=>{
  const {g,b,j,t,claim,stock,move,act,people}=fixture(mode)
  if(mode==='shared')claim()
  else assert.equal(t.owner,-1)
  const store=j.wealth.stores[t.id]
  store.stock={}
  const locals=adults(t,[]),farmer=locals.find(r=>r.craft==='harvest'&&r.role==='local')!
  const smith=locals.find(r=>r.craft==='forge'&&r.role==='local')!
  stock()
  assert.ok(act({action:'accept',person:farmer.id,offer:'harvest'}))
  const person=smith.id
  g.asCaptain(1,()=>{
    move(t);stock()
    assert.ok(act({action:'accept',person,offer:'forge'}))
    assert.equal(people().family!.requests[0].offer,'forge')
  })
  assert.ok(act({action:'submit',person:farmer.id,offer:'harvest'}))
  assert.equal(t.life!.backing,'harvest')
  g.asCaptain(1,()=>{
    const a=people().family!,q=a.requests[0],bag=j.opening!.estate!.pack
    const n=bag[q.good]!,coins=j.wealth.crown.coins
    assert.equal(act({action:'submit',person,offer:'forge'}),false)
    assert.equal(act({action:'submit',person}),false)
    assert.equal(guestOrder({type:'people',round:g.round,order:{action:'submit',person,offer:'invalid',serial:1}},g),false)
    assert.equal(a.serial,1)
    assert.equal(bag[q.good],n)
    assert.equal(j.wealth.crown.coins,coins)
    assert.equal(a.requests.length,1)
    const trail=peopleTrail(unpackExpedition(pack(g)),'request/'+person)
    assert.match(trail!.story!,/Plans changed|建设计划已变/)
    assert.match(trail!.story!,/Stock only|仅补库存/)
    assert.ok(act({action:'submit',person,offer:'stock'}))
    assert.equal(bag[q.good],n-1)
    assert.equal(j.wealth.crown.coins,coins+q.coins)
    assert.equal(peopleOrder(b,{action:'submit',person,offer:'stock',serial:1}),false)
  })
  assert.equal(t.life!.backing,'harvest')
  assert.deepEqual(t.life!.history.filter(e=>e.event==='supplied').map(e=>e.kind),['harvest',undefined])
})

test('a neutral errand becomes a personal delivery after an ally raises their flag',()=>{
  const {g,b,j,t,claim,stock,move,act,people}=fixture('peace')
  b.creatures=[]
  const person=adults(t,[]).find(r=>r.role==='local'&&r.craft==='forge')!.id
  const store=j.wealth.stores[t.id]
  store.stock={}
  g.asCaptain(1,()=>{
    move(t)
    stock()
    assert.ok(act({action:'accept',person,offer:'forge'}))
  })
  claim()
  const ownerCoins=j.wealth.crown.coins
  g.asCaptain(1,()=>{
    const a=people().family!,q=a.requests[0],bag=j.opening!.estate!.pack
    const count=bag[q.good]!,coins=j.wealth.crown.coins
    assert.equal(act({action:'submit',person}),false)
    assert.equal(act({action:'submit',person,offer:'forge'}),false)
    assert.equal(act({action:'submit',person,offer:'stock'}),false)
    assert.equal(a.serial,1)
    assert.equal(bag[q.good],count)
    assert.equal(j.wealth.crown.coins,coins)
    const trail=peopleTrail(unpackExpedition(pack(g)),requestTarget(person))!
    assert.match(trail.story!,/Plans changed|建设计划已变/)
    assert.match(trail.story!,/allied town|盟友城镇/)
    assert.doesNotMatch(trail.story!,/inventory|stock|库存|优先建设|Prioritize/)
    assert.ok(act({action:'submit',person,offer:'ally'}))
    assert.equal(bag[q.good],count-1)
    assert.equal(j.wealth.crown.coins,coins+q.coins)
    assert.equal(store.stock[q.good],1)
  })
  assert.equal(t.life!.backing,undefined)
  assert.equal(j.wealth.crown.coins,ownerCoins)
})

test('A marriage ends competing courtship without blocking ordinary requests for that visitor',()=>{
  const {g,act,date,people,princess}=fixture('shared')
  const person=princess.id
  date(person)
  g.asCaptain(1,()=>date(person))
  assert.ok(people().family?.dating?.proposal)
  assert.ok(act({action:'yes',person}))
  g.asCaptain(1,()=>{
    assert.equal(people().family?.dating,undefined)
    assert.equal(people().otherSpouse,person)
    assert.ok(!act({action:'propose',person}))
    assert.ok(!act({action:'date',person}))
    assert.ok(act({action:'accept',person}))
    assert.ok(act({action:'abandon',person}))
    assert.ok(!act({action:'submit',person}))
    assert.ok(act({action:'accept',person}))
    assert.ok(act({action:'submit',person}))
  })
})

test('A genuine supply blockage accepts a crew delivery, never a kill or a different cargo',()=>{
  const {g,j,t,people,act,stock,claim,clock}=fixture('shared')
  claim()
  const person=adults(t,[])[0].id
  const estate=stock()
  assert.ok(act({action:'visit',person}))
  people().family!.bonds[person].done=2
  estate.crews=[{town:t.id,captain:0,from:{x:t.x,y:t.y},to:{x:500,y:400},source:'field',
    id:2,price:0,start:0,done:90,good:'steel',full:true,loaded:true}]
  assert.equal(act({action:'accept',person,route:'hunt'}),false)
  assert.ok(act({action:'accept',person,route:'crew/steel'}))
  const q=people().family!.requests[0]
  assert.equal(q.count,1)
  g.heroes[0].kills+=5
  j.report({kind:'supplyCrew',town:t.id,good:'steel',phase:'loaded',paid:0})
  j.report({kind:'supplyCrew',town:t.id,good:'timber',phase:'delivered',paid:0})
  assert.equal(act({action:'submit',person}),false)
  g.asCaptain(1,()=>j.report({kind:'supplyCrew',town:t.id,good:'steel',phase:'delivered',paid:0}))
  clock(1)
  assert.equal(q.arrived,true)
  assert.equal(q.notified,true)
  assert.ok(act({action:'submit',person}))
})

test('A short town requests a real missing material and keeps a fixed order while caravans move',()=>{
  const {b,j,t,act,stock,people,princess}=fixture()
  const store=j.wealth.stores[t.id],estate=stock(),person=princess.id
  store.stock={fruit:4,timber:3,steel:3}
  assert.ok(!act({action:'accept',person}))
  assert.equal(j.peopleBook,undefined)
  b.frontier!.settlements[t.id].arrival(b.frontier!.towns[0],2,true)
  store.stock={fruit:0,timber:0,steel:0}
  assert.ok(!act({action:'accept',person,good:'timber'}))
  assert.ok(act({action:'accept',person,good:'fruit'}))
  const q=people().family!.requests[0]
  assert.equal(q.good,'fruit')
  assert.equal(q.need,'refugees')
  const gold=j.wealth.crown.coins,renown=b.teams[0].renown
  store.stock.fruit=9
  assert.ok(!act({action:'submit',person}))
  assert.equal(estate.pack.fruit,3)
  assert.equal(j.wealth.crown.coins,gold)
  assert.equal(b.teams[0].renown,renown)
  assert.equal(people().family!.requests.length,1)
  store.stock.fruit=8
  assert.ok(act({action:'submit',person}))
  assert.equal(estate.pack.fruit,2)
  assert.equal(store.stock.fruit,9)
  assert.equal(j.wealth.crown.coins,gold+q.coins)
  assert.equal(t.life!.trade,0)
  assert.equal(t.life!.history.at(-1)?.event,'supplied')
  assert.ok(!act({action:'submit',person}))
  assert.equal(estate.pack.fruit,2)
  assert.equal(b.teams[0].renown,renown+1)
})

test('A funded smith takes the next plot. A second delivery helps the crew and the finished armory produces steel',async()=>{
  const {g,b,j,t,claim,act,stock,save}=fixture()
  claim()
  const town=b.frontier!.settlements[t.id],life=t.life!,store=j.wealth.stores[t.id]
  const work=(seconds:number)=>{
    for(let i=0;i<seconds;i++){
      g.tick+=60-g.tick%60
      town.advance()
    }
  }
  life.residents[0].craft='forge'
  const [smith,helper]=adults(t,[])
  store.stock={fruit:3,timber:3}
  stock()
  assert.ok(act({action:'accept',person:smith.id,good:'steel'}))
  assert.ok(act({action:'submit',person:smith.id}))
  assert.equal(life.backing,'forge')
  assert.equal(store.stock.steel,1)
  const data=await save!.write({intel:{},feed:{}})
  const restored=(await CampaignSave.read(data)).save.battle.basin!.frontier!.towns[t.id]
  assert.equal(restored.life!.backing,'forge')
  t.danger=true
  work(18)
  assert.equal(life.projects.length,0)
  t.danger=false
  work(15)
  const project=life.projects[0]
  assert.equal(project.kind,'forge')
  assert.equal(project.reason.why,'supplies')
  assert.equal(life.backing,undefined)
  assert.equal(project.seconds,0)
  assert.ok(act({action:'accept',person:helper.id,good:'steel'}))
  assert.ok(act({action:'submit',person:helper.id}))
  assert.equal(store.stock.steel,2)
  assert.equal(project.seconds,45)
  assert.ok(!act({action:'submit',person:helper.id}))
  assert.equal(project.seconds,45)
  work(project.total-45)
  assert.ok(project.done)
  work(150)
  assert.equal(project.uses,1)
  assert.equal(store.stock.steel,3)
  assert.equal(life.trade,0)
})

for(const role of ['princess','prince','queen','king'] as const)test(role+' sends an independent defense company at full muster',async()=>{
  const {b,g,j,t,date,claim,people,act,move,clock,save}=fixture()
  const person=b.frontier!.towns.flatMap(q=>adults(q,[])).find(r=>r.role===role)!.id
  const pact=treaties[role]
  claim()
  date(person)
  assert.ok(act({action:'propose',person}))
  move(t)
  while(j.join(t,'pike')){ /* fill the real muster */ }
  const roster=b.teams[0].muster!.entered
  const hero=g.heroes[0],rival=g.heroes[1]
  hero.hp=100
  Object.assign(rival,{x:t.x,y:t.y,hp:100})
  t.danger=true
  clock(1)
  assert.equal(people().family!.spouse!.relief,undefined)
  assert.equal(hero.hp,100)
  const immune=j.unliving.spawn('revenant',t,-1)
  immune.undead.captain=1
  const hostiles=Array.from({length:4},()=>j.unliving.spawn('revenant',t,-1))
  const damage=()=>hostiles.reduce((n,m)=>n+m.max-m.hp,0)
  clock(1)
  assert.equal(damage(),pact.power*pact.targets)
  assert.equal(rival.hp,100)
  assert.equal(immune.hp,immune.max)
  assert.equal(hero.hp>100,role==='queen')
  assert.equal(b.teams[0].muster!.entered,roster)
  assert.equal(hero.kills,0)
  const relief=()=>people().family!.spouse!.relief!
  assert.equal(relief().damage,damage())
  assert.equal(relief().sorties,1)
  assert.equal(j.reports.filter(e=>e.kind==='family'&&e.state==='relief').length,1)
  clock(pact.period-1)
  assert.equal(damage(),pact.power*pact.targets)
  clock(1)
  assert.ok(damage()>pact.power*pact.targets)
  assert.equal(relief().sorties,1)
  const data=await save!.write({intel:{},feed:{}})
  const saved=(await CampaignSave.read(data)).save.battle.basin!.journey!
  assert.deepEqual(saved.view.people!.family!.spouse!.relief,relief())
  const before=damage()
  b.sites[t.site].owner=1
  clock(20)
  assert.equal(damage(),before)
})

test('A guest treaty fights a real orc raiding party without annexing its host or affecting the other ruler',()=>{
  const {b,g,j,t,claim,act,clock,date,people,move}=fixture('war')
  const court=b.frontier!.towns.find(p=>p.site===4)!,queen=adults(court,[]).find(r=>r.role==='queen')!
  move(t)
  g.heroes[0].hp=90
  g.asCaptain(1,()=>{
    claim()
    date(queen.id)
    assert.ok(act({action:'propose',person:queen.id}))
    assert.equal(court.owner,-1)
    move(t)
    g.heroes[0].hp=90
  })
  b.frontier!.horde!.retaliate(b,t)
  const orc=b.creatures.find(m=>m.hp&&m.kind==='invader'&&b.frontier!.horde!.destination(m)===t.id)!
  Object.assign(orc,{x:t.x,y:t.y})
  const life=orc.hp
  t.danger=true
  clock(1)
  assert.equal(orc.hp,life-treaties.queen.power)
  assert.equal(g.heroes[0].hp,90)
  assert.ok(g.partner!.hp>90)
  assert.equal(people().family,undefined)
  assert.ok(!j.reports.some(e=>e.kind==='family'))
  assert.equal(b.realms!.owner(t),1)
  assert.equal(court.owner,-1)
})

test('The journal explains gathering delays and defers a visit while the square is unsafe',()=>{
  const {g,j,t,act,princess,people,stock}=fixture()
  const route=(target:string)=>peopleTrail(unpackSolo(pack(g)),target)!
  const target='rescueTalent/0',field=j.wealth.riches.fields[people().specialists[0].field]
  const first=route(target)
  field.pickedUntil=g.tick+240
  const waiting=route(target)
  assert.notEqual(waiting.hint,first.hint)
  assert.match(waiting.hint!,/4/)
  const estate=stock()
  estate.pack=field.good==='timber'?{fruit:88}:{timber:88}
  assert.equal(route(target).hint,waiting.hint)
  estate.pack={[field.good]:1}
  assert.equal(route(target).action,'free/0')
  stock()
  const person=princess.id
  assert.ok(act({action:'accept',person}))
  for(const address of ['request/'+person,visitTarget(person)]){
    const ready=route(address)
    assert.equal(ready.action,'residents')
    t.danger=true
    const delayed=route(address)
    assert.equal(delayed.action,undefined)
    assert.notEqual(delayed.hint,ready.hint)
    t.danger=false
    assert.equal(route(address).action,'residents')
  }
})
