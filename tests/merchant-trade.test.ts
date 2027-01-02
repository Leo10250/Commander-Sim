import assert from 'node:assert/strict'
import test from 'node:test'
import { guestOrder } from '../src/game/adventureOrders'
import { Battle } from '../src/game/battle'
import { CampaignSave } from '../src/game/campaignSave'
import { defaultPlan, type Scenario } from '../src/game/content'
import type { Pack } from '../src/game/estateRules'
import { estateOrder } from '../src/game/estates'
import { placeWagon, roadLength } from '../src/game/kingsRoad'
import { merchantOffers } from '../src/game/merchantTrade'
import { raidWagon } from '../src/game/princes'
import { stock } from '../src/game/wealth'
import { pack, unpackExpedition, unpackSolo } from '../src/game/wire'
import { rewardChanges } from '../src/view/rewardChanges'
import { RoadFeed } from '../src/view/roadFeed'
import { fieldActions } from '../src/view/fieldActions'
import { caravanPrompt } from '../src/view/merchantChoices'
import { say } from '../src/i18n'

function world(mode?:'shared'|'war',supply=4){
  const s:Scenario={seed:351,growth:true,adventure:true,opening:true,plans:[defaultPlan(),defaultPlan()],
    expedition:mode?true:undefined,kingdoms:mode==='war'?mode:undefined}
  const g=new Battle(40,1,s,true),save=mode?undefined:new CampaignSave(g,s)
  const b=g.basin!,j=b.journey!,n=j.nations,p=n.princes,v=p.view,w=v.merchants[0]
  const stores=n.view.stores,source=stores[w.from]
  source.stock.steel=supply
  g.tick=60
  p.advance()
  assert.equal(w.good,'steel')
  placeWagon(w,roadLength(w.from,w.to)!*.35)
  function move(){
    Object.assign(g.heroes[0],{x:w.x-12,y:w.y})
    b.survey[0].refresh(b,0)
  }
  function prepare(){
    move()
    j.wealth.crown.coins=6
    j.opening!.estate={pack:{},serial:0,farms:[],rocks:{}}
  }
  prepare()
  if(mode)g.asCaptain(1,prepare)
  function quote(){
    const f=mode?unpackExpedition(pack(g)):unpackSolo(pack(g))
    return merchantOffers(f,f.basin!.journey!.wealth!.princes.merchants[w.id])
  }
  const raid=()=>raidWagon(v,w,b.frontier!.towns,j.relics.view.bow.merchant)
  const bag=(pack:Pack)=>{j.opening!.estate!.pack=pack}
  return {b,g,j,n,p,v,w,save,source,move,quote,raid,bag}
}

test('The roadside menu quotes a real deal, credits it once on the ticker and retains one history entry',()=>{
  const {g,j,b,bag}=world()
  bag({steel:88})
  const frame=()=>unpackSolo(pack(g))
  const before=frame(),choices=fieldActions(before)
  const buy=choices.find(c=>c.id.startsWith('caravanBuy/'))!
  assert.ok(buy?.message?.type==='estate')
  assert.match(caravanPrompt(choices.filter(q=>q.spot===buy.spot))!.label,/Trade|买卖/)
  assert.ok(estateOrder(b,buy.message.order))
  const after=frame()
  assert.equal(after.basin!.journey!.opening!.estate!.pack.steel,89)
  const receipt=rewardChanges(before,after,0)
  assert.deepEqual(receipt.filter(r=>r.source===say('Caravan','商会马车')).map(r=>r.amount).sort((a,b)=>a-b),[-2,1])
  assert.deepEqual(rewardChanges(after,after,0),[])
  const feed=new RoadFeed()
  const events=j.reports.filter(x=>x.kind==='caravanTrade')
  assert.equal(events.length,1)
  assert.equal(feed.update(g.round,g.tick,events,false),undefined)
  assert.equal(feed.entries.length,1)
})

test('A shortfall offers no purchase command and never sends the player to an unrelated town',()=>{
  const {j,g}=world()
  j.wealth.crown.coins=0
  const a=fieldActions(unpackSolo(pack(g))).find(q=>q.id.startsWith('caravanQuote/'))
  assert.ok(a?.unavailable&&!a.message)
  assert.match(a.confirm!,/2/)
})

test('One real spare parcel can be bought without diverting the paid escort or its delivery',()=>{
  const {b,g,j,n,p,w,source,move,quote,raid}=world()
  assert.equal(source.exports,2)
  assert.equal(stock(source,'steel'),2)
  const dest=n.view.stores[w.to],before=stock(dest,'steel'),buy=quote()[0].order
  assert.equal(buy.action,'caravanBuy')
  assert.equal(buy.price,2)
  assert.ok(raid())
  assert.ok(p.sign(w.id,w.to,w.good))
  assert.ok(estateOrder(b,buy))
  assert.equal(w.purse,2)
  assert.equal(j.wealth.crown.coins,4)
  assert.equal(j.opening!.estate!.pack.steel,1)
  assert.equal(w.spares?.steel,undefined)
  assert.equal(stock(source,'steel'),2)
  assert.equal(stock(dest,'steel'),before)
  assert.equal(w.contract,60)
  assert.equal(w.load,1)
  assert.equal(w.sales,0)
  assert.ok(!estateOrder(b,buy)&&!estateOrder(b,{...buy,serial:1}))
  for(let i=0;i<60;i++){g.tick+=2;move();p.advance()}
  placeWagon(w,roadLength(w.from,w.to)!-1)
  move()
  g.tick+=2
  p.advance()
  assert.equal(stock(dest,'steel'),before+1)
  assert.equal(w.sales,1)
  assert.equal(w.load,0)
  assert.equal(j.reports.filter(r=>r.kind==='escort').length,1)
})

test('Large stacks trade one unit at a time. Both limits and the raid lock survive rerouting and saves',async()=>{
  const {g,b,j,p,w,save,quote,bag,raid,move}=world()
  bag({fruit:30,timber:40,steel:10})
  const buy=quote()[0]
  assert.equal(buy.blocked,undefined)
  assert.equal(quote().length,1)
  w.purse=1
  const sale=quote()[1].order
  assert.equal(sale.good,'timber')
  assert.ok(!estateOrder(b,{...sale,good:'fruit'}))
  assert.ok(!estateOrder(b,{...sale,price:2}))
  assert.ok(estateOrder(b,sale))
  assert.ok(!raid())
  assert.equal(w.purse,0)
  assert.equal(j.wealth.crown.coins,7)
  assert.equal(j.opening!.estate!.pack.timber,39)
  assert.ok(!estateOrder(b,buy.order))
  assert.ok(estateOrder(b,quote()[0].order))
  assert.ok(!estateOrder(b,{...sale,serial:2}))
  assert.deepEqual(quote(),[])
  assert.deepEqual(j.reports.flatMap(r=>r.kind==='caravanTrade'?[r.sold]:[]),[true,false])
  const dest=b.frontier!.towns[w.to]
  dest.danger=true
  placeWagon(w,roadLength(w.from,w.to)!-1)
  g.tick+=2
  p.advance()
  assert.ok(w.wait)
  g.tick=w.wait
  p.advance()
  dest.danger=false
  move()
  assert.notEqual(w.voyage,sale.voyage)
  assert.equal(w.load,1)
  assert.deepEqual(quote(),[])
  delete w.origin
  const data=await save!.write({intel:{},feed:{}})
  const next=(await CampaignSave.read(data)).save.battle,f=unpackSolo(pack(next)),j2=f.basin!.journey!
  const m=j2.wealth!.princes.merchants[w.id]
  assert.equal(m.origin,sale.from)
  assert.deepEqual(m.traded,{bought:true,sold:true})
  assert.deepEqual(merchantOffers(f,m),[])
  assert.equal(j2.wealth!.crown.coins,5)
  assert.deepEqual(j2.opening!.estate!.pack,{fruit:30,timber:39,steel:11})
})

test('A quote expires out of sight and range, in a fight or blockade, and on a Winterglass handoff',()=>{
  const {b,g,j,v,w,move,quote}=world()
  const buy=quote()[0].order,coins=j.wealth.crown
  coins.coins=1
  assert.equal(quote()[0].blocked,'coins')
  assert.ok(!estateOrder(b,buy))
  coins.coins=6
  for(const invalid of [{voyage:0},{from:w.to},{town:w.from},{merchant:1},{price:1},{good:'timber' as const}])
    assert.ok(!estateOrder(b,{...buy,...invalid}))
  for(const town of [w.from,w.to]){
    coins.embargo=town
    assert.deepEqual(quote(),[])
    assert.ok(!estateOrder(b,buy))
  }
  delete coins.embargo
  v.disputes=[{captain:0,id:1,merchant:w.id,town:w.from,state:'war',price:2,until:g.tick+50,offenses:1}]
  assert.ok(!estateOrder(b,buy))
  delete v.disputes
  g.heroes[0].x=w.x+156
  assert.ok(!estateOrder(b,buy))
  g.heroes[0].x=w.x+1550
  b.survey[0].refresh(b,0)
  g.heroes[0].x=w.x
  assert.ok(!estateOrder(b,buy))
  move()
  w.underFire=0
  assert.ok(!estateOrder(b,buy))
  delete w.underFire
  assert.equal(quote().length,1)
  j.relics.shipment(w)
  assert.deepEqual(quote(),[])
  assert.ok(!estateOrder(b,buy))
  assert.equal(coins.coins,6)
  assert.equal(w.load,1)
  assert.equal(w.spares?.steel,w.from)
  assert.equal(j.opening!.estate!.serial,0)
})

test('The main consignment takes priority and no one borrows a town’s last unit',()=>{
  const {source,w,quote}=world(undefined,2)
  assert.equal(stock(source,'steel'),1)
  assert.equal(source.exports,1)
  assert.equal(w.load,1)
  assert.deepEqual(quote(),[])
})

test('Miko waits for departure to buy a spare and leaves stock for the next cart and the mountain road',()=>{
  for(const harvest of [0,1]){
    const {g,b,n,p,v}=world()
    const m=v.merchants.find(w=>w.hiring)!,source=n.view.stores[m.from]
    const next=v.merchants.find(w=>w.from===m.from&&w.wait&&!w.load)!
    assert.equal(m.good,'fruit')
    assert.equal(m.spares?.fruit,undefined)
    assert.equal(stock(source,'fruit'),3)
    if(harvest)n.deliver(m.from,'fruit',m.from)
    Object.assign(b.frontier!.view.rescue!,{phase:'company',joined:g.tick})
    Object.assign(g.heroes[0],{x:m.x,y:m.y})
    g.tick+=2
    p.advance()
    assert.ok(p.sign(m.id,m.to,m.good))
    assert.equal(m.spares?.fruit,harvest?m.from:undefined)
    g.tick=next.wait
    p.advance()
    assert.equal(next.good,'fruit')
    assert.equal(next.spares?.fruit,undefined)
    assert.equal(source.exports,2+harvest)
    assert.equal(stock(source,'fruit'),2)
  }
})

for(const mode of ['shared','war'] as const)test(mode+' · two captains cannot buy the same parcel or draw twice on the purse',()=>{
  const {g,b,j,quote,bag}=world(mode)
  const buy=quote()[0].order,control={type:'estate',round:g.round,order:buy}
  assert.ok(guestOrder(control,g))
  for(const override of [{merchant:90},{voyage:0},{cargo:'quiver'},{good:'fruit'},{price:5},{amount:2}]){
    assert.ok(!guestOrder({...control,order:{...buy,...override}},g))
  }
  bag({fruit:2})
  g.asCaptain(1,()=>{
    bag({fruit:2})
    assert.ok(estateOrder(b,quote()[0].order))
    assert.equal(j.opening!.estate!.pack.steel,1)
    assert.equal(j.wealth.crown.coins,4)
  })
  assert.ok(!estateOrder(b,buy))
  assert.equal(j.opening!.estate!.pack.steel,undefined)
  assert.equal(j.wealth.crown.coins,mode==='war'?6:4)
  assert.ok(!j.reports.some(r=>r.kind==='caravanTrade'))
  const sale=quote()[0].order
  assert.equal(sale.action,'caravanSell')
  assert.ok(guestOrder({...control,order:sale},g))
  assert.ok(estateOrder(b,sale))
  assert.equal(j.opening!.estate!.pack.fruit,1)
  g.asCaptain(1,()=>{
    assert.ok(!estateOrder(b,{...sale,serial:1}))
    assert.equal(j.opening!.estate!.pack.fruit,2)
    assert.equal(j.reports.filter(r=>r.kind==='caravanTrade').length,1)
  })
})
