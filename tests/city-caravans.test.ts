import assert from 'node:assert/strict'
import test from 'node:test'
import { guestOrder } from '../src/game/adventureOrders'
import { Battle } from '../src/game/battle'
import { CampaignSave } from '../src/game/campaignSave'
import { cityRelation, diplomacy, provokeCity } from '../src/game/cityStates'
import { defaultPlan, type Scenario } from '../src/game/content'
import { estate, estateOrder } from '../src/game/estates'
import { startRaid } from '../src/game/highway'
import { placeWagon, roadLength, trips } from '../src/game/kingsRoad'
import { merchantOffers } from '../src/game/merchantTrade'
import { MID, type Side } from '../src/game/model'
import { MERCHANT_LIMIT, raidWagon, type Merchant } from '../src/game/princes'
import { isEmbargoed, routeEmbargoed } from '../src/game/reprisals'
import { stock } from '../src/game/wealth'
import { pack, unpackExpedition, unpackSolo } from '../src/game/wire'
import type { FieldAction } from '../src/view/fieldActions'
import { highwayChoices } from '../src/view/highwayChoices'
import { closedToYou, embargoAdvice } from '../src/view/highwayStatus'

function world(mode:'solo'|'shared'|'peace'='solo',seed=351){
  const scenario:Scenario={seed,growth:true,adventure:true,opening:true,borderlands:true,look:981,otherLook:756,
    plans:[defaultPlan(),defaultPlan()],expedition:mode==='solo'?undefined:true,kingdoms:mode==='peace'?'peace':undefined}
  const g=new Battle(40,1,scenario,true),b=g.basin!,f=b.frontier!,j=b.journey!,n=j.nations,p=n.princes,v=p.view
  const save=new CampaignSave(g,scenario)
  g.advance(true)
  g.advance(true)
  const cities=v.merchants.filter(w=>w.city!==undefined)
  const road=(ticks:number)=>{for(let i=0;i<ticks;i+=2){g.tick+=2;p.advance()}}
  const frame=(seat:Side=0)=>g.asCaptain(seat,()=>g.partner?unpackExpedition(pack(g)):unpackSolo(pack(g)))
  const move=(w:Merchant,seat:Side=0)=>g.asCaptain(seat,()=>{
    Object.assign(g.heroes[0],{x:w.x-12,y:w.y,invuln:999})
    b.survey[0].refresh(b,0)
  })
  const meet=(w:Merchant)=>{
    placeWagon(w,roadLength(w.from,w.to)!*.35)
    move(w)
    if(g.partner)move(w,1)
  }
  const buy=(w:Merchant,seat:Side=0)=>{
    const view=frame(seat)
    return merchantOffers(view,view.basin!.journey!.wealth!.princes.merchants[w.id])
      .find(({order})=>order.action==='caravanBuy')
  }
  const raid=(w:Merchant,seat:Side=0)=>{
    const choices:FieldAction[]=[]
    highwayChoices(frame(seat),choices)
    const selected=choices.find(c=>c.id.startsWith('raid/'+w.id+'/'))
    assert.ok(selected?.message?.type==='highway'&&selected.message.order.action==='raid')
    return {order:selected.message.order,warning:selected.context!,confirm:selected.confirm!}
  }
  return {g,b,f,j,n,p,v,save,cities,road,frame,move,meet,buy,raid}
}

test('Every city exports its own stock on a navigable road even on banks otherwise cut off by orc camps',()=>{
  for(const seed of [351,353,355,360,31297]){
    const {f,n,v,cities}=world('solo',seed)
    assert.equal(v.merchants.length,MERCHANT_LIMIT)
    assert.deepEqual(cities.map(w=>w.name),['Nerina','Halvar'])
    for(const w of cities){
      const t=f.towns[w.city!],dest=f.towns[w.to],q=n.view.stores[t.id]
      assert.equal(t.owner,-1)
      assert.equal(w.from,t.id)
      assert.equal(w.origin,t.id)
      assert.equal(w.load,1)
      assert.equal(w.good,q.specialty)
      assert.equal(w.spares?.[t.city!.kind==='harbor'?'fruit':'steel'],t.id)
      assert.equal(stock(q,q.specialty)+q.exports,4)
      assert.equal(q.exports,2)
      assert.equal(!!dest.orcs,false)
      assert.equal(t.x<MID.x,dest.x<MID.x)
      assert.ok(roadLength(w.from,w.to)!>0&&roadLength(w.to,w.from)!>0)
      assert.ok(trips.has(w))
    }
  }
})

test('The guest buys only a spare and escorts the original load. The empty wagon returns before loading again',()=>{
  const {g,b,j,n,p,v,f,cities,meet,buy,road}=world('shared',360)
  const w=cities[0],home=w.city!,target=w.to,store=n.view.stores[home]
  meet(w)
  n.crown.view.coins=10
  const deal=buy(w,1)!
  assert.ok(deal&&!deal.blocked)
  assert.ok(guestOrder({type:'estate',round:g.round,order:deal.order},g))
  assert.ok(g.asCaptain(1,()=>estateOrder(b,deal.order)))
  assert.equal(g.asCaptain(1,()=>estate(b).pack.fruit),1)
  assert.equal(buy(w),undefined)
  assert.equal(w.load,1)
  assert.equal(w.good,'fruit')
  assert.equal(raidWagon(v,w,f.towns),false)
  assert.ok(g.asCaptain(1,()=>p.sign(w.id,w.to,w.good)))
  // Drive both actual itineraries. No goods or rewards are manufactured by
  // turning around at the customer's gate.
  for(let i=0;!w.wait&&i<1200;i+=2){Object.assign(g.captain(1),{x:w.x,y:w.y});road(2)}
  assert.equal(w.sales,1)
  assert.equal(w.load,0)
  assert.equal(w.contract,undefined)
  assert.equal(n.view.stores[target].last?.from,home)
  assert.ok(g.asCaptain(1,()=>j.reports.some(r=>r.kind==='escort'&&r.name===w.name)))
  const exports=store.exports
  road(166)
  assert.equal(w.from,target)
  assert.equal(w.to,home)
  assert.equal(w.good,undefined)
  assert.equal(store.exports,exports)
  for(let i=0;!w.wait&&i<1200;i+=2)road(2)
  assert.ok(w.wait)
  assert.equal(store.exports,exports)
  road(166)
  assert.equal(w.good,'fruit')
  assert.equal(w.from,home)
  assert.equal(w.load,1)
  assert.equal(store.exports,exports+1)
  assert.ok(!w.traded)
})

test('A confirmed guest raid has one shared city claim and real guards. Restoring the fight never creates a second offense',async()=>{
  const {g,b,v,f,cities,meet,raid,save}=world('shared')
  const w=cities[1],town=w.city!,t=f.towns[town],terms=cityRelation(t,0)!
  meet(w)
  const {order,warning}=raid(w,1)
  assert.match(warning,/shared kingdom|共治的王国/)
  assert.match(warning,/8 .*60.*120.*(war|开战)/)
  const message={type:'highway',round:g.round,order}
  assert.ok(guestOrder(message,g))
  assert.ok(!guestOrder({...message,order:{...order,revision:-1}},g))
  assert.equal(order.city,town)
  assert.equal(order.revision,0)
  const send=(quote=order)=>g.asCaptain(1,()=>startRaid(b,quote))
  assert.equal(send({...order,city:undefined,revision:undefined}),false)
  assert.equal(send({...order,city:cities[0].city}),false)
  assert.equal(send({...order,revision:1}),false)
  assert.equal(terms.state,'neutral')
  assert.ok(send())
  assert.equal(send(),false)
  assert.equal(terms.state,'claim')
  assert.equal(terms.price,8)
  assert.equal(terms.until,g.tick+60*60)
  const r=v.raids![0]
  assert.equal(r.captain,1)
  assert.equal(r.city,town)
  assert.equal(r.witness,undefined)
  assert.equal(r.guards.length,1)
  assert.equal(v.disputes,undefined)
  const data=await save.write({intel:{},feed:{}},'expedition')
  const restored=await CampaignSave.read(data,false,'expedition')
  const loaded=restored.save.battle,basin=loaded.basin!,n=basin.journey!.nations
  const caravan=n.princes.view.merchants[w.id],fight=n.princes.view.raids![0]
  assert.equal(caravan.city,town)
  assert.equal(fight.city,town)
  assert.equal(fight.guards.length,1)
  const defender=basin.creatures.find(m=>m.id===fight.guards[0])!
  assert.ok(defender.hp>0)
  assert.ok(basin.wild.damage(defender,999,0,true,true))
  for(let i=0;i<30;i+=2){loaded.tick+=2;n.princes.advance()}
  assert.equal(caravan.load,0)
  assert.equal(loaded.asCaptain(1,()=>estate(basin).pack.steel),1)
  assert.equal(n.princes.view.raids,undefined)
  assert.equal(n.princes.view.disputes,undefined)
  const same=cityRelation(basin.frontier!.towns[town],0)!
  assert.equal(same.revision,1)
  assert.equal(same.state,'claim')
  n.crown.view.coins=18
  const pay={town,action:'pay' as const,revision:same.revision,price:8}
  assert.ok(diplomacy(basin,pay))
  assert.equal(same.state,'neutral')
  assert.equal(n.crown.view.coins,10)
  loaded.asCaptain(1,()=>diplomacy(basin,pay))
  assert.equal(n.crown.view.coins,10)
})

test('A changed diplomatic quote cannot declare war silently. A repeat offense after payment is explicit',()=>{
  const {b,g,f,n,cities,meet,raid,frame}=world('shared')
  const w=cities[0],town=w.city!,terms=cityRelation(f.towns[town],0)!
  meet(w)
  n.crown.view.coins=20
  const before=raid(w,1)
  assert.ok(provokeCity(b,town,0))
  assert.ok(diplomacy(b,{town,action:'pay',revision:terms.revision,price:8}))
  assert.equal(terms.state,'neutral')
  assert.equal(g.asCaptain(1,()=>startRaid(b,before.order)),false)
  assert.equal(w.challenged,undefined)
  const next=raid(w,1)
  assert.match(next.warning,/immediate war|立即.*开战/)
  assert.match(next.confirm,/declare war|开战/)
  assert.ok(g.asCaptain(1,()=>startRaid(b,next.order)))
  assert.equal(terms.state,'war')
  for(const seat of [0,1] as const){
    assert.ok(isEmbargoed(b,town,seat))
    assert.ok(closedToYou(frame(seat),town))
  }
})

test('A mid-trip embargo returns a rejected load to its city once, without promising an unpaid escort or taking fresh stock',()=>{
  const {g,b,f,n,p,cities,road,meet,buy}=world('peace',360)
  const w=cities[0],town=w.city!,t=f.towns[town],terms=cityRelation(t,1)!,dest=f.towns[w.to]
  const home=n.view.stores[town],buyer=n.view.stores[w.to]
  const out=stock(home,'fruit'),before=stock(buyer,'fruit'),exports=home.exports
  assert.ok(dest.site>=0)
  b.sites[dest.site].owner=0
  b.realms!.occupiedSite(dest.site,1)
  assert.ok(provokeCity(b,town,1))
  assert.ok(g.asCaptain(1,()=>diplomacy(b,{town,action:'refuse',revision:terms.revision,price:0})))
  placeWagon(w,roadLength(w.from,w.to)!-1)
  road(2)
  assert.equal(w.good,'fruit')
  assert.equal(w.sales,0)
  assert.equal(stock(buyer,'fruit'),before)
  road(166)
  assert.equal(w.to,town)
  assert.ok(w.returning)
  meet(w)
  assert.equal(buy(w),undefined)
  assert.equal(p.sign(w.id,w.to,w.good),false)
  placeWagon(w,roadLength(w.from,w.to)!-1)
  road(2)
  assert.equal(w.load,0)
  assert.equal(stock(home,'fruit'),out+1)
  road(300)
  assert.equal(w.load,0)
  assert.equal(home.exports,exports)
  g.asCaptain(1,()=>{
    n.crown.view.coins=terms.price
    assert.ok(diplomacy(b,{town,action:'truce',revision:terms.revision,price:terms.price}))
  })
  road(122)
  assert.ok(!w.returning)
  assert.equal(w.load,1)
  assert.equal(w.from,town)
  assert.equal(home.exports,exports+1)
})

test('Only the offending kingdom loses new orders, direct trade and escort rights. Captured stock obeys normal banner protection',()=>{
  const {g,b,f,p,v,cities,meet,raid,buy,frame}=world('peace')
  const w=cities[1],town=w.city!,t=f.towns[town],terms=cityRelation(t,1)!
  meet(w)
  for(const seat of [0,1] as const)g.asCaptain(seat,()=>{b.journey!.nations.crown.view.coins=20})
  const quote=raid(w,1)
  assert.doesNotMatch(quote.warning,/shared kingdom|共治/)
  const guestBuy=buy(w,1)!.order
  assert.ok(provokeCity(b,town,1))
  assert.ok(g.asCaptain(1,()=>diplomacy(b,{town,action:'refuse',revision:terms.revision,price:0})))
  assert.equal(terms.state,'war')
  assert.equal(cityRelation(t,0)!.state,'neutral')
  assert.ok(isEmbargoed(b,town,1)&&!isEmbargoed(b,town,0))
  assert.ok(closedToYou(frame(1),town)&&!closedToYou(frame(0),town))
  assert.match(embargoAdvice(frame(1),w)!,/P → W/)
  assert.equal(embargoAdvice(frame(0),w),undefined)
  assert.equal(buy(w,1),undefined)
  assert.ok(buy(w)&&!buy(w)!.blocked)
  assert.equal(g.asCaptain(1,()=>estateOrder(b,guestBuy)),false)
  assert.equal(g.asCaptain(1,()=>p.sign(w.id,w.to,w.good)),false)
  const dest=f.towns[w.to]
  assert.equal(routeEmbargoed(b,t,dest),false)
  assert.ok(dest.wild>=0)
  b.wilderness[dest.wild].owner=0
  b.realms!.occupiedWild(dest.wild,1)
  assert.equal(routeEmbargoed(b,t,dest),true)
  b.realms!.occupiedWild(dest.wild,0)
  assert.equal(routeEmbargoed(b,t,dest),false)
  assert.equal(g.asCaptain(1,()=>startRaid(b,quote.order)),false)
  assert.ok(p.sign(w.id,w.to,w.good))
  const other=cities[0],owner=f.towns[other.city!]
  meet(other)
  const prior=raid(other,1)
  b.wilderness[owner.wild].owner=0
  assert.equal(g.asCaptain(1,()=>startRaid(b,prior.order)),false)
  owner.owner=0
  assert.equal(raidWagon(v,other,f.towns),false)
  assert.equal(cityRelation(owner,0),undefined)
})

test('Conquest appends a domestic capital road after both cities. A storm pauses that cart and pays the visiting defender there',()=>{
  const {g,b,j,f,n,v,cities}=world('peace')
  const step=(ticks:number)=>{for(let i=0;i<ticks;i++)g.advance(true)}
  step(4)
  g.exposed[1]=true
  g.campHit(1,90000,g.captain(1))
  step(100)
  const capital=f.towns.find(t=>t.royalCamp)!,market=f.towns.find(t=>t.site===1)!
  assert.ok(cities.every(w=>w.city!<capital.id&&f.towns[w.city!].city))
  assert.equal(v.merchants.length,MERCHANT_LIMIT)
  const cart=f.wagons.find(w=>w.to===capital.id&&w.from===market.id)!
  assert.ok(cart?.cargo&&trips.has(cart))
  const others=[...f.wagons,...v.merchants].filter(w=>w!==cart&&!w.stopped)
  for(const w of others)w.stopped=true
  b.wild.schedule('storm',1)
  for(const w of others)w.stopped=false
  const event=b.event!
  assert.deepEqual(event.storm!.map(r=>[r.from,r.town]),[[market.id,capital.id]])
  step(66)
  assert.ok(cart.storm)
  const at=trips.get(cart)!.at,q=n.view.stores[capital.id],before=stock(q,'storm')
  Object.assign(g.captain(1),event.points[0],{invuln:999})
  step(230)
  assert.equal(trips.get(cart)!.at,at)
  step(24)
  assert.ok(!cart.storm&&trips.get(cart)!.at>at)
  assert.equal(stock(q,'storm'),before+1)
  assert.ok(g.asCaptain(1,()=>j.reports.some(r=>r.kind==='roadStorm'&&r.reward===capital.id&&r.captain===1)))
  assert.ok(!j.reports.some(r=>r.kind==='roadStorm'&&r.reward!==undefined))
})
