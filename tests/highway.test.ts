import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { CampaignSave } from '../src/game/campaignSave'
import { defaultPlan, type Scenario } from '../src/game/content'
import { volume } from '../src/game/estateRules'
import { startRaid } from '../src/game/highway'
import type { RaidOrder } from '../src/game/highwayRules'
import { placeWagon, roadLength } from '../src/game/kingsRoad'
import { Button, dist2, facing, neutral, type Kingdoms, type Side } from '../src/game/model'
import { patron, raidCoins, raidGift, raidWagon, type Merchant } from '../src/game/princes'
import { stock } from '../src/game/wealth'
import { pack, unpackExpedition, unpackSolo } from '../src/game/wire'

function orderFor(w:Merchant):RaidOrder{
  return {action:'raid',merchant:w.id,voyage:w.voyage??0,from:w.from,town:w.to,cargo:w.good!}
}
function world(guards:number[]=[],kingdoms?:Kingdoms){
  const scenario:Scenario={seed:351,growth:true,adventure:true,opening:true,plans:[defaultPlan(),defaultPlan()],
    expedition:kingdoms?true:undefined,kingdoms}
  const g=new Battle(40,1,scenario,true),b=g.basin!,j=b.journey!,f=b.frontier!,n=j.nations,p=n.princes,v=p.view
  const save=new CampaignSave(g,scenario)
  const w=v.merchants[0],h=g.heroes[0]
  // Use Darya's actual first export, on a quiet stretch away from both gates.
  g.tick=60
  p.advance()
  assert.equal(w.good,'steel')
  placeWagon(w,roadLength(w.from,w.to)!*.35)
  Object.assign(w,{guards,tier:guards.length,purse:10})
  Object.assign(h,{x:w.x-22,y:w.y,invuln:0})
  const step=(ticks:number)=>{for(let i=0;i<ticks;i++)g.advance()}
  const road=(ticks:number)=>{for(let i=0;i<ticks;i+=2){g.tick+=2;p.advance()}}
  road(2)
  const order=orderFor(w)
  const start=(seat:Side=0)=>g.asCaptain(seat,()=>startRaid(b,order))
  const mob=(id:number)=>b.creatures.find(m=>m.id===id)!
  const kill=(id:number)=>b.wild.damage(mob(id),999,0,true,true)
  const news=()=>j.reports.filter(e=>e.kind==='robbery')
  return {g,b,j,f,n,p,v,h,w,order,save,start,step,road,mob,kill,news}
}

test('only the matching live voyage can be attacked, never a reserved, domestic or escorted load',()=>{
  const {b,j,f,v,h,w,p,start,order}=world()
  const count=b.creatures.length
  for(const override of [{merchant:99},{town:w.from},{from:w.to},{cargo:'spores' as const},{voyage:0}])
    assert.equal(startRaid(b,{...order,...override}),false)
  const original={...w}
  for(const change of [{stopped:true},{wait:2},{load:0},{good:undefined},{good:'quiver'},{hiring:true},{contract:0},
    {requested:true},{requestedBy:0},{blue:true},{underFire:0},{thief:0},{domestic:true},{returning:true}]){
    const edited=Object.assign({...w},change)
    assert.equal(raidWagon(v,edited,f.towns),false)
    Object.assign(w,change)
    assert.equal(start(),false)
    for(const key of Object.keys(change))Reflect.deleteProperty(w,key)
    Object.assign(w,original)
  }
  h.x=w.x+156
  assert.equal(start(),false)
  h.x=w.x
  h.back=1
  assert.equal(start(),false)
  h.back=0
  const supplier=f.towns[w.from],banner=b.sites[supplier.site]
  banner.owner=0
  assert.equal(start(),false)
  banner.owner=-1
  w.origin=w.to
  f.towns[w.to].owner=0
  assert.equal(start(),false)
  w.origin=w.from
  assert.equal(raidWagon(v,w,f.towns),true)
  assert.equal(b.creatures.length,count)
  assert.ok(p.sign(w.id,w.to,w.good))
  assert.equal(start(),false)
  assert.equal(w.contract,b.game.tick)
  assert.ok(!v.raids)
  assert.equal(j.reports.at(-1)?.kind,'contract')
})

test('a protected relic cannot be taken, even with a fresh command after the sale',()=>{
  const {j,v,w,start}=world()
  j.relics.shipment(w)
  assert.equal(start(),false)
  assert.equal(j.relics.view.bow.merchant,w.id)
  assert.equal(v.raids,undefined)
})

test('real guards fight back, keep their wounds and rejoin the same load if the captain flees',()=>{
  const {h,p,v,w,start,step,mob,kill,news,n}=world([86,0,39])
  const pos={x:w.x,y:w.y},hp=h.hp
  assert.ok(start())
  assert.equal(start(),false)
  assert.equal(p.sign(w.id,w.to,w.good),false)
  assert.equal(patron(v,h),undefined)
  const r=v.raids![0]
  assert.deepEqual(w.guards,[])
  assert.deepEqual(r.guards.map(id=>mob(id).hp),[86,39])
  step(94)
  assert.ok(h.hp<hp)
  assert.equal(dist2(w,pos),0)
  assert.equal(w.load,1)
  assert.ok(kill(r.witness!))
  assert.ok(kill(r.guards[0]))
  const survivor=mob(r.guards[1])
  n.princes.advance()
  assert.equal(n.crown.view.coins,0)
  survivor.hp=23
  h.x=w.x+460
  step(2)
  assert.deepEqual(w.guards,[23])
  assert.equal(survivor.hp,0)
  assert.equal(w.good,'steel')
  assert.ok(!w.stopped&&!v.raids)
  assert.equal(v.disputes?.length,1)
  assert.equal(news().at(-1)?.state,'aborted')
  h.x=w.x
  assert.equal(start(),false)
})

test('a real swing can silence the runner, the last guard gates loot and a stripped load cannot arrive',()=>{
  const {g,b,n,p,v,w,h,start,mob,kill,news,step,road,order}=world([86])
  const coins=raidCoins(w),gift=raidGift(w),dest=n.view.stores[w.to],before=stock(dest,'steel')
  assert.equal(gift,'fox')
  assert.ok(start())
  const r=v.raids![0],runner=mob(r.witness!)
  runner.hp=1
  Object.assign(h,{x:runner.x-22,y:runner.y,dir:0})
  g.input(0,{...neutral(),aim:facing(h,runner),press:Button.attack})
  step(34)
  assert.equal(runner.hp,0)
  assert.equal(w.load,1)
  assert.equal(n.crown.view.coins,0)
  h.x=w.x+220
  kill(r.guards[0])
  step(4)
  assert.equal(w.load,1)
  Object.assign(h,{x:w.x,y:w.y})
  step(4)
  assert.equal(w.load,0)
  assert.equal(n.crown.view.coins,coins)
  assert.equal(w.purse,2)
  assert.equal(b.journey!.opening!.estate!.pack.steel,1)
  assert.equal(b.journey!.hoard.found.filter(id=>id===gift).length,1)
  assert.deepEqual(news().map(e=>e.state),['attack','loot','secret'])
  assert.equal(v.disputes,undefined)
  assert.equal(start(),false)
  placeWagon(w,roadLength(w.from,w.to)!-1)
  road(2)
  assert.equal(stock(dest,'steel'),before)
  assert.equal(w.sales,0)
  road(170)
  assert.equal(w.voyage,order.voyage+1)
  assert.equal(w.challenged,undefined)
  assert.equal(p.view.raids,undefined)
  assert.equal(n.crown.view.coins,coins)
})

test('a live messenger must actually escape, and the same witness cannot report twice',()=>{
  const {v,w,n,start,mob,news,step,b}=world()
  assert.ok(start())
  const r=v.raids![0],runner=mob(r.witness!)
  step(98)
  assert.ok(r.looted&&runner.hp>0)
  assert.ok(!w.good&&w.stopped)
  assert.equal(v.disputes,undefined)
  b.wild.stagger(runner)
  const point={x:runner.x,y:runner.y}
  step(30)
  assert.equal(dist2(point,runner),0)
  step(260)
  assert.ok(dist2(point,runner)>200**2)
  assert.equal(runner.hp,0)
  assert.deepEqual(news().map(e=>e.state),['attack','loot','escaped'])
  assert.equal(v.raids,undefined)
  const claim=n.princes.view.disputes?.[0]
  assert.equal(claim?.id,r.id)
  assert.equal(claim?.offenses,1)
  assert.equal(claim?.state,'claim')
})

test('a patrol can witness the fight after it starts, and a dead or friendly patrol cannot',()=>{
  const {v,w,f,start,kill,road,news}=world([40])
  const rider=f.view.folk!.find(u=>u.role==='rider'&&u.home===w.from)!
  Object.assign(rider,{x:w.x,y:w.y,hp:0})
  assert.ok(start())
  const r=v.raids![0]
  assert.ok(r.witness)
  kill(r.witness!)
  rider.hp=100
  rider.side=0
  road(20)
  assert.ok(!r.spotted)
  rider.side=-1
  road(2)
  assert.ok(r.spotted)
  kill(r.guards[0])
  road(4)
  assert.equal(v.disputes?.length,1)
  assert.equal(v.disputes?.[0].id,r.id)
  assert.ok(!news().some(e=>e.state==='secret'))
})

for(const store of [false,true])test('Loot always joins the pack, even '+(store?'beside a warehouse':'on a long journey'),()=>{
  const {j,b,n,w,v,start,road,kill,news}=world()
  const dest=b.frontier!.towns[w.to],q=n.view.stores[dest.id],before=stock(q,'steel'),coins=raidCoins(w)
  if(store)dest.owner=b.sites[dest.site].owner=0
  const estate=j.opening!.estate={pack:{fruit:1000},serial:8,rocks:{},farms:[]}
  assert.ok(start())
  kill(v.raids![0].witness!)
  road(30)
  assert.equal(volume(estate.pack),1001)
  assert.deepEqual(estate.pack,{fruit:1000,steel:1})
  assert.equal(stock(q,'steel'),before)
  assert.equal(n.crown.view.coins,coins)
  const receipt=news().find(e=>e.state==='loot')!
  assert.equal(receipt.delivered,undefined)
  assert.equal(receipt.sold,undefined)
  assert.equal(w.load,0)
})

test('a saved pursuit resumes with the original bodies, active time and one eventual payment',async()=>{
  const {g,j,v,start,save,step,road,mob}=world([62])
  assert.ok(start())
  const r=v.raids![0],m=mob(r.guards[0])
  m.hp=27
  j.pass={gate:{x:300,y:300},revealed:g.tick,panel:'prepare'}
  const now=g.tick
  step(12)
  assert.equal(g.tick,now)
  delete j.pass
  // A pass trip advances the town calendar while road combat is suspended.
  g.tick+=3000
  road(20)
  assert.ok(mob(r.witness!).hp)
  const saved=await save.write({intel:{},feed:{}})
  const next=(await CampaignSave.read(saved)).save.battle
  assert.deepEqual(unpackSolo(pack(next)),unpackSolo(pack(g)))
  const b=next.basin!,n=b.journey!.nations
  const raid=n.princes.view.raids![0]
  assert.equal(raid.id,r.id)
  for(const id of [raid.witness!,raid.guards[0]]){
    const fighter=b.creatures.find(x=>x.id===id)!
    if(id===raid.guards[0])assert.equal(fighter.hp,27)
    assert.ok(b.wild.damage(fighter,999,0))
  }
  for(let i=0;i<10;i++)next.advance()
  assert.equal(n.princes.view.raids,undefined)
  assert.equal(n.princes.view.disputes,undefined)
  assert.equal(b.journey!.opening!.estate!.pack.steel,1)
})

for(const kingdoms of ['peace','war'] as const)test(kingdoms+' · guest raid owns the loot, familiar and claim even next to the host',()=>{
  const {g,b,h,j,v,w,n,start,kill,road}=world([86],kingdoms)
  const guest=g.captain(1)
  Object.assign(guest,{x:w.x-75,y:w.y})
  assert.ok(start(1))
  assert.equal(start(0),false)
  const r=v.raids![0]
  assert.equal(r.captain,1)
  const frame=(id:Side)=>g.asCaptain(id,()=>unpackExpedition(pack(g)).basin!.journey!)
  assert.equal(frame(1).wealth!.princes.raids?.[0].witness,r.witness)
  const rival=g.heroes[1]
  Object.assign(rival,{x:w.x+50,y:w.y,hp:300,back:0})
  road(32)
  assert.ok(r.spotted)
  kill(r.guards[0])
  assert.ok(dist2(h,w)<dist2(guest,w))
  road(8)
  assert.equal(v.disputes?.[0].captain,1)
  assert.equal(n.crown.view.coins,0)
  assert.equal(volume(j.opening!.estate?.pack),0)
  assert.ok(!j.hoard.found.includes('fox'))
  assert.ok(!j.reports.some(e=>e.kind==='robbery'||e.kind==='reprisal'))
  assert.equal(frame(1).wealth!.crown.coins,14)
  assert.equal(frame(1).opening!.estate!.pack.steel,1)
  assert.ok(frame(1).hoard.found.includes('fox'))
  assert.equal(g.seatId,0)
  assert.ok(b.realms)
})

test('falling before collection cancels the raid even when the final guard has just fallen',()=>{
  const {h,n,v,w,start,kill,road,news}=world([33])
  assert.ok(start())
  const r=v.raids![0]
  kill(r.guards[0])
  h.hp=0
  road(30)
  assert.deepEqual(news().map(e=>e.state),['attack','aborted'])
  assert.equal(v.raids,undefined)
  assert.equal(v.disputes?.[0].id,r.id)
  assert.equal(n.crown.view.coins,0)
  assert.equal(w.good,'steel')
  assert.equal(w.load,1)
  assert.equal(w.stopped,false)
})

test('a guest can raid another house while the host escorts, but cannot turn on that protected wagon',()=>{
  const {b,g,p,v,w,start,kill,road}=world([25],'peace')
  road(38)
  const host=g.captain(0),guest=g.captain(1),client=v.merchants[1]
  Object.assign(host,{x:client.x,y:client.y})
  assert.ok(p.sign(client.id,client.to,client.good))
  Object.assign(guest,{x:client.x,y:client.y})
  assert.equal(g.asCaptain(1,()=>startRaid(b,orderFor(client))),false)
  Object.assign(guest,{x:w.x,y:w.y})
  assert.ok(start(1))
  const r=v.raids![0],stamp=client.contract
  kill(r.witness!)
  kill(r.guards[0])
  road(20)
  assert.equal(client.contract,stamp)
  assert.equal(client.unguarded,false)
  assert.equal(client.load,1)
  assert.equal(w.load,0)
  assert.equal(v.raids,undefined)
})

test('a relic handoff interrupts an attack and leaves the bow eligible for its original escort',()=>{
  const {j,v,w,start,p,road}=world([55])
  assert.ok(start())
  j.relics.shipment(w)
  road(2)
  assert.equal(v.raids,undefined)
  assert.equal(j.relics.view.bow.merchant,w.id)
  assert.equal(w.load,1)
  assert.deepEqual(w.guards,[55])
  assert.equal(start(),false)
  assert.ok(p.sign(w.id,w.to,w.good))
})
