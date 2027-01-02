import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { CampaignSave } from '../src/game/campaignSave'
import { defaultPlan, type Scenario } from '../src/game/content'
import type { Dispute, DisputeOrder, RaidView } from '../src/game/highwayRules'
import { dist2 } from '../src/game/model'
import { advanceDisputes, isEmbargoed, reportCrime, settleDispute } from '../src/game/reprisals'

function world(mode?:'shared'|'peace'){
  const s:Scenario={seed:351,growth:true,adventure:true,opening:true,plans:[defaultPlan(),defaultPlan()],
    ...(mode?{expedition:true as const,kingdoms:mode==='shared'?undefined:mode}:{})}
  const g=new Battle(40,1,s,true),b=g.basin!,j=b.journey!,v=j.nations.princes.view
  const raid:RaidView={id:1,captain:0,merchant:0,at:g.tick,from:1,town:2,cargo:'fruit',guards:[],looted:true}
  return {s,g,b,j,v,raid,treasury:j.nations.crown.view}
}
const order=({id,price}:Dispute,action:DisputeOrder['action']='pay'):DisputeOrder=>({id,price,action})

test('The host binds a claim to one report, checks its quote and charges the treasury only once',()=>{
  const {b,g,j,v,raid,treasury}=world()
  advanceDisputes(b)
  assert.equal(Object.hasOwn(v,'disputes'),false)
  v.merchants[0].tier=2
  reportCrime(b,raid)
  reportCrime(b,raid)
  const d=v.disputes![0],pay=order(d)
  assert.equal(v.disputes!.length,1)
  assert.equal(d.state,'claim')
  assert.equal(d.price,10)
  assert.equal(d.until,g.tick+60*60)
  assert.equal(d.town,raid.from)
  assert.ok(!isEmbargoed(b,d.town))
  treasury.coins=d.price-1
  assert.ok(!settleDispute(b,{...pay,price:1}))
  assert.ok(!settleDispute(b,{...pay,id:42,action:'refuse'}))
  settleDispute(b,pay)
  assert.equal(treasury.coins,d.price-1)
  assert.equal(d.state,'claim')
  g.tick=d.until-1
  treasury.coins++
  assert.ok(settleDispute(b,pay))
  assert.ok(!settleDispute(b,pay))
  assert.ok(!settleDispute(b,{...pay,action:'refuse'}))
  reportCrime(b,raid)
  assert.equal(treasury.coins,0)
  assert.deepEqual(j.reports.filter(r=>r.kind==='reprisal').map(r=>r.state),['claim','poor','paid'])
  g.tick=d.until
  advanceDisputes(b)
  assert.equal(Object.hasOwn(v,'disputes'),false)
  reportCrime(b,{...raid,id:2,looted:false})
  assert.equal(v.disputes![0].state,'claim')
  assert.equal(v.disputes![0].price,2)
})

test('A delayed report from the co-ruler still counts once after a faster second raid',()=>{
  const {b,v,raid}=world('shared')
  const later={...raid,id:8,captain:1 as const,merchant:1}
  reportCrime(b,later)
  reportCrime(b,raid)
  reportCrime(b,later)
  reportCrime(b,raid)
  assert.equal(v.disputes!.length,1)
  const claim=v.disputes![0]
  assert.equal(claim.state,'war')
  assert.equal(claim.offenses,2)
  assert.equal(claim.hunters?.length,3)
})

test('A missed deadline sends a real party after the culprit. Killing the last guard ends the embargo early',()=>{
  const {b,g,v,raid,treasury}=world(),h=g.heroes[0]
  reportCrime(b,raid)
  const d=v.disputes![0]
  treasury.coins=d.price
  g.tick=d.until
  assert.ok(!settleDispute(b,order(d)))
  advanceDisputes(b)
  assert.equal(d.state,'war')
  assert.equal(treasury.coins,d.price)
  assert.equal(d.until,g.tick+90*60)
  assert.ok(isEmbargoed(b,raid.from))
  assert.ok(!isEmbargoed(b,raid.town))
  const party=b.creatures.filter(m=>d.hunters!.includes(m.id))
  assert.equal(party.length,2)
  h.invuln=0
  const start=dist2(h,party[0]),hp=h.hp
  for(let i=0;i<50&&hp===h.hp;i++){g.tick+=6;advanceDisputes(b)}
  assert.ok(dist2(h,party[0])<start)
  assert.ok(h.hp<hp)
  for(const m of party){
    assert.ok(isEmbargoed(b,raid.from))
    assert.ok(b.wild.damage(m,m.hp,0))
    advanceDisputes(b)
  }
  assert.ok(!isEmbargoed(b,raid.from))
  assert.ok(!d.hunters)
  assert.equal(treasury.coins,d.price)
})

test('A repeat offense against the same town escalates across merchants, without spawning duplicate parties',()=>{
  const {b,g,v,raid,treasury}=world()
  reportCrime(b,raid)
  const d=v.disputes![0],pay=order(d)
  treasury.coins=d.price
  assert.ok(settleDispute(b,pay))
  reportCrime(b,{...raid,from:raid.town,id:2})
  assert.equal(v.disputes!.length,2)
  assert.equal(v.disputes![1].state,'claim')
  reportCrime(b,{...raid,merchant:1,id:3})
  assert.equal(d.state,'war')
  assert.equal(d.offenses,2)
  assert.ok(!settleDispute(b,pay))
  const party=[...d.hunters!]
  reportCrime(b,{...raid,id:4})
  reportCrime(b,{...raid,id:3})
  assert.deepEqual(d.hunters,party)
  assert.equal(d.offenses,3)
  g.tick=d.until
  advanceDisputes(b)
  assert.ok(!isEmbargoed(b,raid.from))
  assert.ok(!b.creatures.some(m=>m.hp&&party.includes(m.id)))
})

for(const mode of ['peace','shared'] as const)test('Claims and embargoes follow the kingdom, pursuit follows the culprit in '+mode+' co-op',()=>{
  const {b,g,j,v,raid,treasury}=world(mode)
  treasury.coins=50
  const guest=g.asCaptain(1,()=>j.nations.crown.view)
  guest.coins=20
  reportCrime(b,{...raid,captain:1})
  const d=v.disputes![0]
  assert.equal(settleDispute(b,order(d)),mode==='shared')
  assert.ok(!settleDispute(b,order(d,'refuse')))
  assert.equal(g.asCaptain(1,()=>settleDispute(b,order(d))),mode==='peace')
  assert.equal(guest.coins,20-d.price)
  assert.equal(treasury.coins,mode==='peace'?50:guest.coins)
  reportCrime(b,{...raid,captain:1,from:raid.town,id:2})
  const claim=v.disputes![1]
  assert.ok(g.asCaptain(1,()=>settleDispute(b,order(claim,'refuse'))))
  assert.equal(guest.coins,20-d.price)
  assert.equal(isEmbargoed(b,claim.town),mode==='shared')
  assert.ok(g.asCaptain(1,()=>isEmbargoed(b,claim.town)))
  const host=g.captain(0),other=g.captain(1)
  const hp=host.hp,theirs=other.hp
  host.invuln=other.invuln=0
  host.x=other.x+8
  host.y=other.y
  for(const m of b.creatures)if(claim.hunters!.includes(m.id)){m.x=host.x;m.y=host.y}
  for(let i=0;i<12;i++){g.tick+=6;advanceDisputes(b)}
  assert.ok(other.hp<theirs)
  assert.equal(host.hp,hp)
  assert.equal(g.seatId,0)
})

test('A shared kingdom cannot reset a town’s previous complaint by switching captains',()=>{
  const {b,g,v,raid,treasury}=world('shared')
  treasury.coins=50
  reportCrime(b,{...raid,captain:1})
  const first=v.disputes![0]
  assert.ok(settleDispute(b,order(first)))
  const coins=treasury.coins
  reportCrime(b,{...raid,id:2})
  assert.equal(v.disputes?.length,1)
  assert.equal(first.state,'war')
  assert.equal(first.offenses,2)
  assert.ok(isEmbargoed(b,first.town)&&g.asCaptain(1,()=>isEmbargoed(b,first.town)))
  assert.equal(treasury.coins,coins)
})

test('Campaign saves preserve a pending demand and later resume the same wounded pursuers',async()=>{
  const {s,b,g,v,raid}=world(),save=new CampaignSave(g,s)
  const client={intel:{},feed:{}}
  reportCrime(b,raid)
  const d=v.disputes![0]
  const loaded=(await CampaignSave.read(await save.write(client))).save
  const next=loaded.battle.basin!,restored=next.journey!.nations.princes.view.disputes![0]
  assert.deepEqual(restored,d)
  assert.ok(settleDispute(next,order(restored,'refuse')))
  const guard=next.creatures.find(m=>m.id===restored.hunters![0])!
  next.wild.damage(guard,25,0)
  const after=(await CampaignSave.read(await loaded.write(client))).save.battle.basin!
  assert.equal(after.creatures.find(m=>m.id===guard.id)!.hp,guard.hp)
  assert.deepEqual(after.journey!.nations.princes.view.disputes![0],restored)
  assert.ok(isEmbargoed(after,d.town))
  after.game.tick=restored.until
  advanceDisputes(after)
  assert.ok(!isEmbargoed(after,d.town))
})
