import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { CampaignSave } from '../src/game/campaignSave'
import { defaultPlan, type Scenario } from '../src/game/content'
import { advanceRivalEconomy, rivalRanks } from '../src/game/rivalEconomy'
import { deployTrial } from '../src/game/warTrial'
import { stock } from '../src/game/wealth'
import { RoadFeed } from '../src/view/roadFeed'

test('the draft result stays on screen when a second forge changes hands',()=>{
  const feed=new RoadFeed()
  const draft={kind:'rivalDraft',id:1,at:60,army:68,count:10,armored:0,denied:3} as const
  const forge={kind:'rivalSupply',id:2,at:90,town:13,held:true,iron:3,food:2,stock:0} as const
  assert.equal(feed.update(1,60,[draft],false),draft)
  assert.equal(feed.update(1,90,[draft,forge],false),draft)
  assert.equal(feed.update(1,420,[draft,forge],false),forge)
})

function start(scene:'convoy'|'westforge'='convoy'){
  const config:Scenario={growth:true,adventure:true,opening:true,plans:[defaultPlan(),defaultPlan()],seed:351}
  const g=new Battle(40,1,config,true)
  const save=new CampaignSave(g,config,scene)
  deployTrial(g,scene)
  const b=g.basin!,war=b.journey!.conquest!
  return {g,b,save,war,v:war.rival!}
}

function advance(g:Battle,until:number){
  for(let i=g.tick;i<until;i++){
    g.advance(true)
    g.fx.length=0
  }
  assert.equal(g.tick,until)
}

function checkDraft(g:Battle,first:number,knights:number){
  const b=g.basin!,v=b.journey!.conquest!.rival!
  const fresh=b.units(1).slice(first,b.teams[1].muster!.entered)
  assert.equal(fresh.length,10)
  assert.equal(fresh.filter(u=>u.hp&&u.kind==='knight').length,knights)
  assert.equal(v.last!.count,fresh.length)
  assert.equal(v.last!.armored,knights)
  assert.equal(v.iron,0)
}

test('a guarded wagon delivers iron before the draft and releases its surviving escort',()=>{
  const {g,b,v}=start()
  const c=v.convoys![0],first=b.teams[1].muster!.entered
  const guards=b.units(1).filter(u=>u.hp&&u.group===c.group)
  const available=rivalRanks(b)
  assert.equal(guards.length,8)
  assert.ok(guards.every(u=>!available.includes(u)))
  assert.equal(v.heavy,3)
  assert.equal(c.denied,3)
  advance(g,g.tick+20*60)
  assert.equal(c.state,'moving')
  assert.ok(c.near>0)
  assert.equal(v.iron,0)
  advance(g,c.due-60)
  assert.equal(c.state,'delivered')
  assert.equal(v.iron,3)
  assert.ok(guards.some(u=>u.hp&&rivalRanks(b).includes(u)))
  advance(g,c.due)
  checkDraft(g,first,3)
})

test('an ambush resumed mid-capture pays once and changes the real draft without taking Westforge',async()=>{
  const {g,b,save,v}=start()
  const first=b.teams[1].muster!.entered
  g.inputs[0].dx=1
  advance(g,g.tick+180)
  g.inputs[0].dx=0
  advance(g,g.tick+8*60)
  // The front rank stops the cart north of the player. Step into the
  // circle before they regroup so the hold continues through the save.
  g.inputs[0].dy=-1
  advance(g,g.tick+60)
  g.inputs[0].dy=0
  const before=v.convoys![0]
  assert.equal(before.state,'contested')
  assert.ok(before.progress>0&&before.progress<1)
  const {save:resume}=await CampaignSave.read(await save.write({intel:{},feed:{}}))
  const game=resume.battle,world=game.basin!,j=world.journey!,ledger=j.conquest!.rival!
  const c=ledger.convoys![0],ashwick=j.wealth!.stores[1]
  assert.deepEqual(c,before)
  const steel=stock(ashwick,'steel')
  advance(game,game.tick+3*60-c.heldTicks!)
  assert.equal(c.state,'captured')
  assert.equal(c.reward,ashwick.town)
  assert.equal(stock(ashwick,'steel'),steel+1)
  assert.equal(ledger.heavy,0)
  advance(game,c.due)
  assert.equal(world.frontier!.towns[c.from].owner,1)
  assert.equal(j.reports.filter(e=>e.kind==='ironConvoy'&&e.event==='captured').length,1)
  assert.ok(j.reports.some(e=>e.kind==='rivalDraft'&&e.denied===3))
  assert.equal(ledger.last!.denied,3)
  checkDraft(game,first,0)
  const next=ledger.convoys!.find(q=>q.from===c.from&&q.id!==c.id)!
  assert.ok(next.start>c.start)
  assert.equal(world.units(1).filter(u=>u.hp&&u.group===next.group).length,next.start)
})

test('losing the forge leaves cargo on the road but losing the depot stops delivery',()=>{
  const {b,war}=start('westforge')
  // Simulate an older crowned Solo save that has no rival ledger yet.
  delete war.rival
  advanceRivalEconomy(b)
  const v=b.journey!.conquest!.rival!,c=v.convoys![0]
  assert.ok(!v.trial)
  assert.equal(c.iron,3)
  assert.equal(v.iron,0)
  b.frontier!.towns[c.from].owner=0
  advanceRivalEconomy(b)
  assert.equal(c.state,'moving')
  assert.ok(c.remaining>0)
  assert.equal(v.convoys!.length,1)
  b.frontier!.towns[c.to].owner=0
  advanceRivalEconomy(b)
  assert.equal(c.state,'lost')
  assert.equal(v.iron,0)
  assert.equal(v.heavy,0)
})

test('the raid forecast discounts stock already in storage and excludes late deliveries',()=>{
  const {g,b,v}=start()
  const c=v.convoys![0]
  v.iron=9
  advanceRivalEconomy(b)
  assert.equal(v.heavy,10)
  assert.equal(c.denied,1)
  // The cart has not advanced during this interval.
  g.tick=v.next-60
  advanceRivalEconomy(b)
  assert.ok(c.due>v.next)
  assert.equal(v.heavy,9)
  assert.equal(c.denied,0)
})
