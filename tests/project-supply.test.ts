import assert from 'node:assert/strict'
import test from 'node:test'
import { guestOrder } from '../src/game/adventureOrders'
import { CROSSINGS } from '../src/game/atlas'
import { Battle } from '../src/game/battle'
import { queueOrder, type BuildItem, type QueueOrder } from '../src/game/buildQueue'
import { CampaignSave } from '../src/game/campaignSave'
import { defaultPlan, type Scenario } from '../src/game/content'
import { estate, estateOrder } from '../src/game/estates'
import { landmarks } from '../src/game/landscape'
import { dist2, MID } from '../src/game/model'
import { SQUARE_REACH } from '../src/game/estateRules'
import { incoming, supplyQuote } from '../src/game/supplyCrews'
import { stock, STORE_LIMIT } from '../src/game/wealth'
import { pack, unpackSolo } from '../src/game/wire'
import { queuedMaterials, materialNeed } from '../src/view/marketLedger'
import { crewButton } from '../src/view/supplyCrewDesk'

// Keep town clocks live but leave unrelated traffic and production out.
function advance(g:Battle,until:number){
  while(g.tick<until){g.tick+=6;g.basin!.journey!.opening!.advance()}
}
const eagle:BuildItem={kind:'tower',target:'marksman'}
function setup(mode?:'shared'|'war'){
  const s:Scenario={seed:351,growth:true,adventure:true,opening:true,plans:[defaultPlan(),defaultPlan()],
    expedition:mode?true:undefined,kingdoms:mode==='war'?mode:undefined}
  const g=new Battle(40,1,s,true),save=mode?undefined:new CampaignSave(g,s)
  const b=g.basin!,j=b.journey!,o=j.opening!,[shop,t]=b.frontier!.towns,town=t.id
  const w=j.wealth,store=w.stores[town],seller=w.stores[shop.id]
  const move=(p:{x:number;y:number})=>{
    Object.assign(g.heroes[0],{x:p.x,y:p.y})
    b.survey[0].refresh(b,0)
  }
  b.land.occupy(t.site,0)
  b.realms?.occupiedSite(t.site,0)
  t.owner=0
  j.seat=o.town=town
  move(t)
  assert.ok(o.build('tower',town))
  o.project!.level='tower'
  b.frontier!.wagons.length=0
  for(const st of w.stores)st.stock={}
  w.crown.coins=9
  const q=()=>o.queue!.towns[town]
  const issue=(action:QueueOrder['action'],item=eagle,budget?:number)=>
    queueOrder(b,{action,town,...item,budget,revision:o.queue?.towns[town]?.revision??0})
  assert.ok(issue('add'))
  const a=estate(b)
  const crew=()=>a.crews?.[0]
  const run=(seconds:number)=>advance(g,g.tick+seconds*60)
  const market=(across=false)=>{
    if(across)shop.x=2*MID.x-t.x
    move(shop)
    for(const p of landmarks())if(p.kind==='rock')a.rocks[p.id]=999999
    for(const p of w.riches.fields)if(p.good==='steel')p.pickedUntil=999999
    seller.stock={steel:5,timber:5}
    seller.specialty='steel'
  }
  return {g,b,j,o,a,shop,t,town,w,store,seller,q,issue,crew,run,market,save}
}

test('One free order collects matching materials across queued jobs and never takes a private pack',()=>{
  const {j,o,a,store,w,q,issue,run}=setup()
  a.pack={steel:2,timber:1}
  assert.ok(issue('add',{kind:'farm'}))
  assert.ok(!issue('gather',{kind:'farm'}))
  assert.ok(issue('gather'))
  assert.ok(!issue('buy',eagle,6))
  run(60)
  assert.equal(o.project!.level,'marksman')
  assert.equal(q().supply,undefined)
  assert.deepEqual(q().items,[])
  assert.equal(a.farms.length,1)
  assert.deepEqual(a.pack,{steel:2,timber:1})
  assert.equal(a.serial,0)
  assert.equal(w.crown.coins,9)
  assert.equal(stock(store,'timber'),0)
  assert.equal(stock(store,'steel'),0)
  // Two local trees, just one known ore seam. Wait for that seam to recover.
  assert.deepEqual(j.reports.flatMap(e=>e.kind==='supplyCrew'&&e.phase==='delivered'?[[e.good,e.count??1]]:[]),
    [['timber',2],['steel',1],['steel',1]])
  assert.ok(j.reports.some(e=>e.kind==='supplyCrew'&&e.phase==='delivered'&&e.good==='steel'&&e.remaining===1))
})

test('The ledger, click and save agree on a two-tree batch. A second player cannot reserve the same crew',async()=>{
  const {b,g,j,a,town,t,issue,crew,store,save}=setup()
  assert.ok(issue('add',{kind:'farm'}))
  a.pack={timber:21}
  const frame=()=>unpackSolo(pack(g))
  const f=frame(),order=supplyQuote(f,town,'timber').order!
  assert.deepEqual(queuedMaterials(f,t,'timber'),{total:2,missing:2})
  assert.deepEqual(order.load,{goal:2,count:2,queued:true})
  assert.match(crewButton(f,'timber',town),/Send crew ×2|派人取 ×2/)
  assert.ok(estateOrder(b,order))
  assert.ok(!estateOrder(b,{...order,serial:1}))
  assert.equal(crew()!.extras?.length,1)
  const ids=[order.id,crew()!.extras![0].id]
  assert.notEqual(ids[0],ids[1])
  assert.deepEqual(queuedMaterials(frame(),t,'timber'),{total:2,missing:0})
  assert.equal(materialNeed(frame(),'timber',t).missing,false)
  assert.equal(stock(store,'timber'),0)
  assert.equal(j.road.felled.length,0)
  const {save:restored}=await CampaignSave.read(await save!.write({intel:{},feed:{}}))
  const copy=restored.battle,cj=copy.basin!.journey!
  advance(copy,crew()!.done+60)
  assert.deepEqual(cj.road.felled.map(p=>p.id),ids)
  assert.equal(stock(cj.wealth.stores[town],'timber'),2)
  assert.deepEqual(cj.opening!.estate!.pack,{timber:21})
  assert.equal(cj.opening!.estate!.crews!.length,0)
  assert.equal(cj.reports.filter(e=>e.kind==='supplyCrew'&&e.phase==='delivered'&&e.count===2).length,1)
})

test('Named cargo counts at its real destination, lost cargo never counts, and deposits supersede pickup',()=>{
  const {b,g,j,a,town,t,issue,crew,store}=setup()
  assert.ok(issue('add',{kind:'farm'}))
  const carts=b.frontier!.wagons
  const cart={x:0,y:0,from:0,to:town,dir:0,kind:'trade',load:3,cargo:'timber'} as const
  carts.push(cart,{...cart,from:town,to:0,returning:true},{...cart,load:0})
  assert.equal(incoming(carts,a,town,'timber',j.wealth),1)
  assert.equal(incoming(carts,a,0,'timber',j.wealth),1)
  const frame=()=>unpackSolo(pack(g))
  const order=supplyQuote(frame(),town,'timber').order!
  assert.equal(order.load?.count,1)
  assert.deepEqual(queuedMaterials(frame(),t,'timber'),{total:2,missing:1})
  carts.push({...cart})
  assert.equal(supplyQuote(frame(),town,'timber').blocked,'incoming')
  assert.ok(!estateOrder(b,order))
  carts.pop()
  assert.ok(estateOrder(b,order))
  store.stock.timber=1
  advance(g,crew()!.done)
  assert.equal(j.road.felled.length,0)
  assert.equal(crew(),undefined)
})

test('Loaded field workers and a returning royal courier cover real shortages without counting future harvests',()=>{
  const {g,w,town,issue}=setup()
  assert.ok(issue('add',{kind:'farm'}))
  const p=w.riches.fields.find(f=>f.good==='timber')!
  p.town=town
  const quote=()=>supplyQuote(unpackSolo(pack(g)),town,'timber')
  p.load=false
  assert.equal(quote().order!.load!.count,2)
  p.load=p.returning=true
  assert.equal(quote().order!.load!.count,1)
  w.crown.expedition={town,good:'timber',x:0,y:0,dest:0,dir:0,load:true}
  assert.equal(quote().blocked,'incoming')
})

test('Separate free patches use a single instruction and report the remaining quantity between trips',()=>{
  const {g,b,j,a,t,town,issue,crew,store,w}=setup()
  assert.ok(issue('add',{kind:'farm'}))
  for(const p of w.riches.fields)if(p.good==='timber')p.pickedUntil=999999
  const trees=landmarks().filter(p=>p.kind==='tree'&&b.survey[0].known(p)).sort((x,y)=>dist2(x,t)-dist2(y,t))
  const first=trees[0],second=trees.find(p=>dist2(p,first)>SQUARE_REACH**2)!
  assert.ok(second)
  for(const p of trees)if(p!==first&&p!==second)j.road.felled.push({id:p.id,at:0,dir:0})
  const f=unpackSolo(pack(g)),quote=supplyQuote(f,town,'timber')
  assert.equal(quote.order!.load!.count,1)
  assert.equal(quote.remaining,1)
  assert.match(crewButton(f,'timber',town),/Still need ×1|仍缺 ×1/)
  assert.ok(estateOrder(b,quote.order!))
  advance(g,crew()!.done)
  assert.equal(stock(store,'timber'),1)
  assert.equal(crew()!.id,second.id)
  advance(g,crew()!.done)
  assert.equal(stock(store,'timber'),2)
  assert.equal(crew(),undefined)
  assert.equal(a.serial,1)
  assert.equal(w.crown.coins,9)
})

test('Buyers quote two units together, then charge only for the balance on pickup',()=>{
  for(const reason of ['full','seller','deposit','treasury'] as const){
    const {b,g,town,w,j,crew,market,store,seller}=setup()
    market()
    seller.specialty='timber'
    const {order,price}=supplyQuote(unpackSolo(pack(g)),town,'steel')
    assert.equal(price,4)
    assert.equal(order!.price,2)
    assert.equal(order!.load?.count,2)
    assert.ok(estateOrder(b,order!))
    if(reason==='seller')seller.stock.steel=1
    if(reason==='deposit')store.stock.steel=1
    if(reason==='treasury')w.crown.coins=3
    const before=w.crown.coins,count=reason==='full'?2:1
    advance(g,crew()!.done)
    assert.equal(w.crown.coins,before-2*count)
    assert.equal(seller.exports,count)
    assert.equal(stock(store,'steel'),count+Number(reason==='deposit'))
    assert.ok(j.reports.some(e=>e.kind==='supplyCrew'&&e.phase==='loaded'&&e.paid===2*count))
    assert.ok(!crew())
  }
})

test('A capped order protects the first job, then combines matching tail materials only when funded',()=>{
  for(const budget of [4,8]){
    const {b,j,w,market,seller,issue,crew,run,q}=setup()
    market()
    seller.specialty='timber'
    for(const p of landmarks())if(p.kind==='tree'&&b.survey[0].known(p))j.road.felled.push({id:p.id,at:0,dir:0})
    for(const p of w.riches.fields)if(p.good==='timber')p.pickedUntil=999999
    assert.ok(issue('add',{kind:'farm'}))
    assert.ok(!issue('buy',eagle,9))
    assert.ok(issue('buy',eagle,budget))
    assert.equal(crew()!.source,'market')
    assert.equal(crew()!.good,'timber')
    assert.equal(crew()!.load!.count,budget===4?1:2)
    run(90)
    assert.equal(w.crown.coins,budget===4?6:3)
    assert.equal(seller.stock.timber,budget===4?4:3)
    assert.equal(seller.stock.steel,budget===4?4:3)
    assert.equal(q().supply?.blocked,budget===4?'budget':undefined)
  }
})

test('Selected upgrades can request two units before queueing and never double-count a matching queue',()=>{
  const {g,town,issue,store}=setup()
  const quote=()=>supplyQuote(unpackSolo(pack(g)),town,'timber',2)
  assert.equal(quote().order!.load!.count,2)
  assert.ok(issue('add',{kind:'farm'}))
  assert.equal(quote().order!.load!.count,2)
  store.stock.timber=1
  assert.equal(supplyQuote(unpackSolo(pack(g)),town,'timber',1).order!.load!.count,1)
})

test('A partly full warehouse accepts one unit, retains the balance outside and never duplicates paid goods',async()=>{
  const {b,g,town,w,crew,market,store,seller,save}=setup()
  market()
  assert.ok(estateOrder(b,supplyQuote(unpackSolo(pack(g)),town,'steel').order!))
  const c=crew()!
  advance(g,(c.start+c.done)/2)
  assert.equal(w.crown.coins,7)
  store.stock.steel=STORE_LIMIT-1
  advance(g,c.done+60)
  assert.equal(store.stock.steel,STORE_LIMIT)
  assert.equal(c.load!.count,1)
  assert.ok(c.full)
  assert.equal(seller.exports,2)
  const {save:restored}=await CampaignSave.read(await save!.write({intel:{},feed:{}}))
  const copy=restored.battle,j=copy.basin!.journey!,s=j.wealth.stores[town]
  s.stock.steel=0
  advance(copy,copy.tick+60)
  assert.equal(stock(s,'steel'),1)
  assert.equal(j.wealth.crown.coins,7)
  assert.equal(j.opening!.estate!.crews!.length,0)
  assert.equal(j.reports.filter(e=>e.kind==='supplyCrew'&&e.phase==='delivered'&&e.count===2).length,1)
})

test('The host refuses forged quantities and rechecks a shared queue before accepting a batch',()=>{
  for(const mode of ['shared','war'] as const){
    const {b,g,town,issue,crew}=setup(mode)
    assert.ok(issue('add',{kind:'farm'}))
    const order=supplyQuote(unpackSolo(pack(g)),town,'timber').order!
    const guest=(load:unknown)=>guestOrder({type:'estate',round:g.round,order:{...order,load}},g)
    assert.ok(guest(order.load))
    for(const bad of [null,{}, {goal:2,count:3},{goal:3,count:2},{goal:2,count:1.1},
      {goal:2,count:-1},{goal:2,count:2,queued:'true'},{goal:2,count:2,other:true}])assert.ok(!guest(bad))
    assert.ok(!estateOrder(b,{...order,load:{count:3,goal:3,queued:true}}))
    assert.equal(g.asCaptain(1,()=>estateOrder(b,order)),mode==='shared')
    if(mode==='shared'){
      assert.equal(crew()!.load!.count,2)
      assert.ok(!estateOrder(b,order))
    }else assert.ok(!crew())
  }
})

test('A project takes a known free source before the market and cannot spend past its explicit total cap',()=>{
  const {g,w,store,seller,q,issue,crew,market,run,j}=setup()
  market()
  for(const amount of [undefined,-1,0,1.5,7,NaN,Infinity])assert.ok(!issue('buy',eagle,amount))
  assert.ok(!issue('gather',eagle,1))
  assert.ok(issue('buy',eagle,1))
  assert.equal(crew()!.source,'tree')
  advance(g,crew()!.done+6)
  assert.equal(crew()!.source,'market')
  assert.equal(w.crown.coins,9)
  advance(g,crew()!.done+6)
  assert.equal(w.crown.coins,8)
  assert.equal(q().supply?.spent,1)
  assert.equal(q().supply?.blocked,'budget')
  run(15)
  assert.equal(seller.stock.steel,4)
  assert.equal(j.reports.filter(e=>e.kind==='supplyCrew'&&e.phase==='budget').length,1)
  store.stock.steel=2
  run(.1)
  assert.equal(q().supply,undefined)
  assert.equal(q().items.length,0)
  assert.equal(w.crown.coins,8)
})

test('Editing the tail keeps the authorization. A different head or a deposit before pickup prevents a late debit',()=>{
  const {g,store,seller,w,q,issue,crew,market,run}=setup()
  market()
  store.stock={timber:1,steel:1}
  assert.ok(!issue('buy',eagle,3))
  assert.ok(issue('buy',eagle,2))
  assert.ok(issue('add',{kind:'farm'}))
  assert.equal(crew()!.price,1)
  assert.ok(issue('up',{kind:'farm'}))
  assert.equal(q().supply,undefined)
  assert.equal(crew(),undefined)
  assert.ok(issue('down',{kind:'farm'}))
  assert.ok(issue('buy',eagle,1))
  const arrival=crew()!.done
  advance(g,(g.tick+arrival)/2-6)
  store.stock.steel=2
  run(20)
  assert.equal(crew(),undefined)
  assert.equal(w.crown.coins,9)
  assert.equal(seller.stock.steel,5)
  assert.equal(q().supply,undefined)
})

test('A paid return survives a save. Stopping the plan still delivers the paid unit exactly once',async()=>{
  const {g,store,town,shop,issue,crew,market,save}=setup()
  market()
  store.stock.timber=1
  assert.ok(issue('buy',eagle,1))
  advance(g,(crew()!.start+crew()!.done)/2)
  const {save:restored}=await CampaignSave.read(await save!.write({intel:{},feed:{}}))
  const game=restored.battle,b=game.basin!,j=b.journey!,q=j.opening!.queue!.towns[town]
  assert.deepEqual(unpackSolo(pack(game)).basin!.journey!.opening!.queue!.towns[town],q)
  assert.equal(q.supply!.spent,1)
  assert.ok(queueOrder(b,{action:'stop',...eagle,town,revision:q.revision}))
  advance(game,game.tick+3600)
  assert.equal(stock(j.wealth.stores[town],'steel'),1)
  assert.equal(stock(j.wealth.stores[shop.id],'steel'),4)
  assert.equal(j.wealth.crown.coins,8)
  assert.equal(q.supply,undefined)
})

test('A closed crossing and the Sun Gate explain their hold. Interrupted trips resume without double charging',()=>{
  const {j,w,store,issue,q,crew,market,run,town,g}=setup()
  market(true)
  store.stock={timber:1,steel:1}
  for(const y of CROSSINGS)j.walking.breaches.push({y,at:0})
  assert.ok(issue('buy',eagle,1))
  assert.equal(q().supply?.blocked,'bridge')
  j.walking.breaches.length=0
  w.crown.gate={town,ordered:0}
  run(1)
  assert.equal(q().supply?.blocked,'reserved')
  delete w.crown.gate
  run(.1)
  const trip=crew()!
  assert.ok(trip.bridge!==undefined)
  j.walking.breaches.push({y:trip.bridge,at:g.tick})
  advance(g,trip.done+60)
  assert.equal(q().supply?.blocked,'bridge')
  assert.ok(trip.paused)
  assert.equal(w.crown.coins,9)
  j.walking.breaches.length=0
  run(.1)
  advance(g,trip.done)
  assert.equal(w.crown.coins,8)
  assert.equal(q().items.length,0)
})

test('A partner can authorize or stop supply. Stale commands, adversaries and lost banners cannot spend',()=>{
  for(const mode of ['shared','war'] as const){
    const {g,b,j,o,a,t,town,q,crew,run}=setup(mode)
    const order:QueueOrder={town,action:'buy',budget:2,...eagle,revision:q().revision}
    const guest=(cmd:QueueOrder)=>guestOrder({type:'townQueue',round:g.round,order:cmd},g)
    assert.ok(guest(order))
    assert.ok(!guest({...order,budget:25}))
    assert.ok(!queueOrder(b,{...order,budget:9}))
    a.pack={timber:3}
    g.asCaptain(1,()=>{
      assert.equal(queueOrder(b,order),mode==='shared')
      assert.deepEqual(j.opening!.estate!.pack,{})
    })
    if(mode==='shared'){
      assert.equal(crew()!.captain,1)
      assert.ok(!queueOrder(b,order))
      assert.ok(queueOrder(b,{...order,action:'stop',revision:q().revision,budget:undefined}))
    }else assert.equal(q().supply,undefined)
    assert.ok(queueOrder(b,{...order,revision:q().revision}))
    b.sites[t.site].owner=1
    run(.1)
    assert.equal(q().supply,undefined)
    assert.equal(crew(),undefined)
    assert.ok(j.reports.some(e=>e.kind==='supplyCrew'&&e.phase==='lost'))
    assert.deepEqual(o.estate!.pack,{timber:3})
    assert.equal(j.wealth.crown.coins,9)
  }
})

test('Ordinary one-trip dispatches are independent of preparation and keep their private serial',()=>{
  const {g,b,a,town,q,issue,crew,run}=setup()
  const direct=supplyQuote(unpackSolo(pack(g)),town,'timber').order!
  assert.ok(estateOrder(b,direct))
  assert.ok(issue('gather'))
  assert.ok(issue('cancel'))
  assert.equal(q().supply,undefined)
  assert.equal(crew()!.id,direct.id)
  run(12)
  assert.equal(a.serial,1)
  assert.equal(crew(),undefined)
})

test('A co-ruler’s embargo and a later treasury shortfall suspend repeat purchases without overdrawing',()=>{
  const {g,store,w,shop,seller,issue,crew,market,q,run}=setup('shared')
  market()
  store.stock={timber:1,steel:1}
  g.asCaptain(1,()=>assert.ok(issue('buy',eagle,1)))
  const first=crew()!
  assert.equal(first.captain,1)
  w.princes.disputes=[{id:1,captain:1,town:shop.id,merchant:0,state:'war',until:999999,price:5,offenses:1}]
  advance(g,(first.start+first.done)/2+6)
  assert.equal(crew(),undefined)
  assert.equal(q().supply?.blocked,'embargo')
  w.princes.disputes=[]
  run(1)
  const next=crew()!
  assert.equal(next.captain,1)
  w.crown.coins=0
  advance(g,(next.start+next.done)/2+6)
  assert.equal(w.crown.coins,0)
  assert.equal(seller.stock.steel,5)
  assert.equal(q().supply?.blocked,'coins')
  assert.equal(q().supply?.spent,0)
  w.crown.coins=1
  run(1)
  advance(g,crew()!.done)
  assert.equal(seller.stock.steel,4)
  assert.equal(w.crown.coins,0)
  assert.equal(q().supply,undefined)
})
