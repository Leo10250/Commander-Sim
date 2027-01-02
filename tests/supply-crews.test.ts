import assert from 'node:assert/strict'
import test from 'node:test'
import { guestOrder } from '../src/game/adventureOrders'
import { Battle } from '../src/game/battle'
import { CampaignSave } from '../src/game/campaignSave'
import { defaultPlan, type Scenario } from '../src/game/content'
import { priceAt, type Ware } from '../src/game/estateRules'
import { estateOrder } from '../src/game/estates'
import { landmarks, original } from '../src/game/landscape'
import { MID, dist2, type Vec } from '../src/game/model'
import { crewPosition, crewSeconds, supplyQuote } from '../src/game/supplyCrews'
import { visibility } from '../src/game/vision'
import { stock, STORE_LIMIT } from '../src/game/wealth'
import { pack, unpackExpedition, unpackSolo } from '../src/game/wire'

function world(mode?:'shared'|'war'){
  const scenario:Scenario={seed:351,growth:true,adventure:true,opening:true,plans:[defaultPlan(),defaultPlan()],
    expedition:mode?true:undefined,kingdoms:mode==='war'?mode:undefined}
  const g=new Battle(40,1,scenario,true),save=mode?undefined:new CampaignSave(g,scenario)
  const b=g.basin!,j=b.journey!,o=j.opening!,towns=b.frontier!.towns,t=towns[1],shop=towns[0]
  const w=j.wealth,store=w.stores[t.id],seller=w.stores[shop.id]
  const move=(p:Vec)=>{
    g.heroes[0].x=p.x
    g.heroes[0].y=p.y
    b.survey[0].refresh(b,0)
  }
  b.land.occupy(t.site,0)
  b.realms?.occupiedSite(t.site,0)
  t.owner=0
  j.seat=t.id
  move(t)
  const frame=()=>mode?unpackExpedition(pack(g)):unpackSolo(pack(g))
  const quote=(good:Ware)=>supplyQuote(frame(),t.id,good)
  const crew=()=>o.estate!.crews![0]
  const collect=()=>advance(g,(crew().start+crew().done)/2)
  return {g,b,j,o,w,t,shop,store,seller,move,save,frame,quote,crew,collect}
}
// Exercise only the six-tick town clock, keeping unrelated traffic out of the stores.
function advance(g:Battle,until:number){
  while(g.tick<until){g.tick+=6;g.basin!.journey!.opening!.advance()}
}

test('The nearest known tree is cut once at pickup. A laden private pack and the bridge log stay untouched',()=>{
  const {g,b,o,j,t,store,quote,crew,collect}=world()
  o.estate={serial:0,farms:[],rocks:{},pack:{glass:8}}
  const {order,seconds}=quote('timber')
  assert.ok(order&&seconds&&seconds>=3)
  assert.equal(order.source,'tree')
  const tree=original(order.id)
  assert.ok(b.survey[0].known(tree))
  assert.ok(!estateOrder(b,{...order,id:landmarks().find(p=>p.kind==='tree'&&!b.survey[0].known(p))!.id}))
  assert.ok(estateOrder(b,order))
  assert.ok(!estateOrder(b,order))
  assert.equal(quote('steel').blocked,'busy')
  const c=crew(),mid=(c.done+c.start)/2
  assert.equal(crewSeconds(c,g.tick),seconds)
  assert.equal(dist2(crewPosition(c,c.start),t),0)
  assert.ok(dist2(crewPosition(c,mid/2),t)>0)
  assert.equal(j.road.felled.length,0)
  collect()
  assert.ok(c.loaded)
  assert.ok(dist2(crewPosition(c,g.tick),tree)<1)
  assert.equal(j.road.felled[0].id,tree.id)
  assert.equal(j.road.timber,false)
  assert.equal(stock(store,'timber'),0)
  advance(g,c.done+60)
  assert.equal(stock(store,'timber'),1)
  assert.deepEqual(o.estate.pack,{glass:8})
  assert.ok(!crew())
  assert.ok(!estateOrder(b,{...order,serial:1}))
  assert.deepEqual(j.reports.flatMap(e=>e.kind==='supplyCrew'?[e.phase]:[]),['sent','loaded','delivered'])
})

test('A mine pauses on danger or a lost banner. A full warehouse keeps its parcel and releases the team',()=>{
  const {g,b,t,o,store,quote,crew,collect}=world()
  const q=quote('steel').order!
  assert.equal(q.source,'rock')
  assert.ok(estateOrder(b,q))
  const c=crew()
  t.danger=true
  advance(g,6)
  const stopped=crewPosition(c,g.tick)
  advance(g,c.done+60)
  assert.deepEqual(crewPosition(c,g.tick),stopped)
  assert.equal(o.estate!.rocks[q.id],undefined)
  t.danger=false
  advance(g,g.tick+6)
  collect()
  assert.equal(o.estate!.rocks[q.id],g.tick+24*60)
  b.sites[t.site].owner=1
  advance(g,c.done+60)
  assert.equal(stock(store,'steel'),0)
  assert.ok(c.paused)
  b.sites[t.site].owner=0
  store.stock.steel=STORE_LIMIT
  advance(g,g.tick+6)
  advance(g,c.done+120)
  assert.ok(c.full)
  assert.equal(quote('steel').blocked,'full')
  assert.equal(stock(store,'steel'),STORE_LIMIT)
  assert.equal(quote('timber').order?.source,'tree')
  store.stock.steel=7
  advance(g,g.tick+60)
  assert.equal(stock(store,'steel'),8)
  assert.ok(!crew())
})

test('A sealed, unknown or already gathered field cannot be collected, even with a stale quote',()=>{
  const {g,b,w,store,quote,move,collect,crew}=world()
  const q=quote('spores').order!,p=w.riches.fields[q.id]
  assert.equal(q.source,'field')
  const hidden=w.riches.fields.findIndex(v=>v.good==='spores'&&!b.survey[0].known(v))
  assert.ok(hidden>=0&&!estateOrder(b,{...q,id:hidden}))
  p.sealed=0
  assert.ok(!quote('spores').order)
  assert.ok(!estateOrder(b,q))
  delete p.sealed
  assert.ok(estateOrder(b,q))
  move(p)
  assert.ok(estateOrder(b,{action:'gather',field:q.id,serial:1,good:q.good}))
  const until=p.pickedUntil!
  collect()
  assert.equal(stock(store,'spores'),0)
  assert.equal(p.pickedUntil,until)
  assert.ok(!crew())
  advance(g,until)
  assert.ok(estateOrder(b,quote('spores').order!))
  collect()
  assert.equal(p.pickedUntil,g.tick+18*60)
  advance(g,crew().done)
  assert.equal(stock(store,'spores'),1)
})

test('Market orders require a scouted, friendly seller with spare supplies and the exact accepted price',()=>{
  const {b,t,shop,move,w,seller,quote,crew,collect}=world()
  seller.stock.scale=1
  seller.specialty='scale'
  const offer={action:'dispatch',serial:0,town:t.id,source:'market',id:shop.id,good:'scale',price:1} as const
  w.crown.coins=4
  assert.equal(quote('scale').blocked,'unknown')
  assert.ok(!estateOrder(b,offer))
  move(shop)
  w.crown.coins=0
  assert.equal(quote('scale').blocked,'coins')
  assert.ok(!estateOrder(b,offer))
  w.crown.coins=4
  assert.deepEqual(quote('scale').order,offer)
  assert.ok(!estateOrder(b,{...offer,price:0}))
  assert.ok(!estateOrder(b,{...offer,id:t.id}))
  for(const key of ['orcs','danger'] as const){
    shop[key]=true
    assert.ok(!estateOrder(b,offer))
    shop[key]=false
  }
  shop.owner=1
  assert.ok(!estateOrder(b,offer))
  shop.owner=-1
  w.crown.embargo=shop.id
  assert.ok(!estateOrder(b,offer))
  delete w.crown.embargo
  assert.ok(estateOrder(b,offer))
  assert.equal(w.crown.coins,4)
  seller.specialty='steel'
  collect()
  assert.equal(w.crown.coins,4)
  assert.equal(seller.stock.scale,1)
  assert.ok(!crew())
  assert.ok(estateOrder(b,quote('scale').order!))
  delete seller.stock.scale
  collect()
  assert.equal(seller.exports,0)
  assert.equal(w.crown.coins,4)
  assert.ok(!crew())
})

test('Markets cover missing regional wares, respect reserved stocks and never displace free gathering',()=>{
  const {g,b,w,shop,move,seller,store,quote,crew}=world()
  move(shop)
  w.crown.coins=10
  seller.stock={timber:1,fruit:1,glass:1,storm:1}
  assert.equal(quote('timber').price,0)
  w.crown.gate={town:shop.id,ordered:g.tick}
  assert.equal(quote('storm').blocked,'unknown')
  delete w.crown.gate
  seller.teacher=0
  const deposit=quote('glass').order!
  assert.equal(deposit.source,'field')
  w.riches.fields[deposit.id].sealed=0
  assert.equal(quote('glass').blocked,'unknown')
  delete seller.teacher
  let bill=0
  for(const good of ['glass','fruit','storm'] as const){
    const q=quote(good).order!,before=stock(store,good)
    assert.equal(q.source,'market')
    assert.equal(q.id,shop.id)
    assert.ok(estateOrder(b,q))
    advance(g,crew().done)
    assert.equal(stock(store,good),before+1)
    assert.equal(stock(seller,good),0)
    bill+=q.price
  }
  assert.equal(w.crown.coins,10-bill)
})

test('A paid load survives a save and delivers exactly once, without a second debit',async()=>{
  const {g,b,t,w,shop,move,seller,store,quote,crew,collect,save,frame}=world()
  move(shop)
  seller.stock.scrap=1
  w.crown.coins=5
  const q=quote('scrap').order!
  assert.equal(q.price,priceAt('scrap',seller.specialty))
  assert.ok(estateOrder(b,q))
  move(t)
  collect()
  assert.equal(stock(seller,'scrap'),0)
  assert.equal(seller.exports,1)
  assert.equal(w.crown.coins,5-q.price)
  assert.equal(stock(store,'scrap'),0)
  assert.deepEqual(frame().basin!.journey!.opening!.estate!.crews,[crew()])
  const data=await save!.write({intel:{},feed:{}})
  const restored=(await CampaignSave.read(data)).save.battle
  const j=restored.basin!.journey!
  assert.deepEqual(j.opening!.estate!.crews,[crew()])
  advance(restored,crew().done+60)
  assert.equal(stock(j.wealth.stores[t.id],'scrap'),1)
  assert.equal(j.wealth.crown.coins,5-q.price)
  assert.equal(j.wealth.stores[shop.id].exports,1)
  assert.equal(g.tick,crew().start+(crew().done-crew().start)/2)
})

test('A passing wagon does not discover a market. A scouted trip uses a bridge and waits during repairs',()=>{
  const {g,b,j,t,w,store,move,quote,frame,crew}=world()
  const remote=b.frontier!.towns.find(u=>u.x>MID.x&&u.owner===-1&&!u.orcs)!
  w.stores[remote.id].stock.scrap=1
  w.crown.coins=4
  const report=frame()
  report.basin!.frontier!.wagons.push({x:remote.x,y:remote.y,from:t.id,to:remote.id,kind:'trade',load:1,dir:0,requested:true})
  assert.equal(visibility(report,0,remote),2)
  assert.equal(supplyQuote(report,t.id,'scrap').blocked,'unknown')
  assert.ok(!b.survey[0].known(remote))
  move(remote)
  assert.ok(estateOrder(b,quote('scrap').order!))
  const c=crew()
  assert.ok(c.bridge!==undefined)
  let river:Vec|undefined
  for(let tick=c.start;tick<c.done;tick+=6){
    const p=crewPosition(c,tick)
    if(Math.abs(p.x-MID.x)<20){river=p;break}
  }
  assert.equal(river?.y,c.bridge)
  j.walking.breaches.push({y:c.bridge,at:g.tick})
  advance(g,c.done)
  assert.ok(c.paused)
  assert.equal(w.crown.coins,4)
  j.walking.breaches.pop()
  advance(g,g.tick+6)
  advance(g,c.done)
  assert.equal(stock(store,'scrap'),1)
})

test('Expedition captains share one crew with private packs, while rival rulers cannot dispatch from each other’s towns',()=>{
  for(const mode of ['shared','war'] as const){
    const {g,b,o,j,store,quote,crew,frame}=world(mode)
    o.estate!.pack={steel:2}
    const q=quote('timber').order!,msg={type:'estate',round:g.round,order:q}
    assert.ok(guestOrder(msg,g))
    for(const bad of [{id:-1},{source:'market'},{price:2},{good:'fruit'},{captain:0},{serial:-1}]){
      assert.ok(!guestOrder({...msg,order:{...q,...bad}},g))
    }
    g.asCaptain(1,()=>{
      const guest=j.opening!.estate!
      assert.deepEqual(guest.pack,{})
      if(mode==='war'){
        assert.equal(quote('timber').blocked,'town')
        assert.ok(!estateOrder(b,q))
        return
      }
      guest.pack.fruit=1
      assert.ok(estateOrder(b,q))
      assert.equal(frame().basin!.journey!.opening!.estate!.crews![0].captain,1)
      assert.ok(!estateOrder(b,q))
    })
    if(mode==='shared'){
      assert.ok(!estateOrder(b,q))
      assert.equal(crew().captain,1)
      advance(g,crew().done)
      assert.equal(stock(store,'timber'),1)
      assert.equal(o.estate!.serial,0)
      assert.deepEqual(o.estate!.pack,{steel:2})
      g.asCaptain(1,()=>assert.deepEqual(j.opening!.estate!.pack,{fruit:1}))
    }else assert.ok(!crew())
  }
})

test('An embargo on either co-ruler blocks both supply orders and goods already on the way',()=>{
  const {g,b,w,move,shop,seller,quote,collect,crew}=world('shared')
  move(shop)
  seller.stock.scrap=1
  w.crown.coins=4
  g.asCaptain(1,()=>assert.ok(estateOrder(b,quote('scrap').order!)))
  w.princes.disputes=[{id:1,captain:1,town:shop.id,merchant:0,state:'war',until:crew().done,price:5,offenses:1}]
  collect()
  assert.ok(!crew())
  assert.equal(w.crown.coins,4)
  assert.equal(seller.stock.scrap,1)
  assert.ok(!quote('scrap').order)
  g.asCaptain(1,()=>assert.ok(!quote('scrap').order))
  w.princes.disputes=[]
  assert.ok(quote('scrap').order)
})
