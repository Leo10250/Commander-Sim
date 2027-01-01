import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { CampaignSave } from '../src/game/campaignSave'
import { defaultPlan, type Scenario } from '../src/game/content'
import { advanceRivalEconomy } from '../src/game/rivalEconomy'
import { deployTrial } from '../src/game/warTrial'
import { pack, unpackSolo } from '../src/game/wire'

function start(scene:'westforge'|'ashwick'='westforge'){
  const config:Scenario={growth:true,adventure:true,opening:true,plans:[defaultPlan(),defaultPlan()],seed:351}
  const g=new Battle(40,1,config,true)
  const save=new CampaignSave(g,config,scene)
  deployTrial(g,scene)
  const b=g.basin!,war=b.journey!.conquest!
  const west=b.frontier!.towns.find(t=>t.site===4)!
  return {b,g,save,west,war,v:war.rival!}
}

test('the same holdings pay for the same soldiers regardless of the player roster',()=>{
  const run=(losses:boolean)=>{
    const {b,g,v}=start()
    if(losses)for(const u of b.units(0).filter(u=>u.hp).slice(-35))g.army.hitTroop(g,u,5000)
    const first=b.teams[1].muster!.entered
    g.tick=v.next
    advanceRivalEconomy(b)
    const batch=b.units(1).slice(first,b.teams[1].muster!.entered)
    assert.equal(batch.length,v.last!.count)
    assert.equal(batch.filter(u=>u.kind==='knight').length,v.last!.armored)
    assert.equal(v.army,g.army.count(g.heroes[1]))
    assert.ok(batch.every(u=>u.hp>0))
    assert.equal(v.food,10+v.capital+v.sources.reduce((n,s)=>n+s.food,0)-batch.length)
    assert.equal(v.iron,0)
    return {ours:g.army.count(g.heroes[0]),their:{v,roles:batch.map(u=>u.kind)}}
  }
  const full=run(false),light=run(true)
  assert.equal(full.ours-light.ours,35)
  assert.deepEqual(full.their,light.their)
})

test('seizure preserves veterans, spends banked iron once and respects the forecast',()=>{
  const {b,g,west,v}=start()
  const source=v.sources.find(s=>s.town===west.id)!
  v.iron=2
  advanceRivalEconomy(b)
  const without=source.without!
  assert.equal(without.heavy,2)
  const army=v.army,knights=b.units(1).filter(u=>u.hp&&u.kind==='knight')
  west.owner=0
  advanceRivalEconomy(b)
  assert.equal(v.army,army)
  assert.deepEqual({planned:v.planned,heavy:v.heavy},without)
  assert.ok(!source.held&&!source.secure)
  assert.ok(knights.length&&knights.every(u=>u.hp>0&&u.kind==='knight'))
  g.tick=v.next
  advanceRivalEconomy(b)
  assert.equal(v.last!.count,without.planned)
  assert.equal(v.last!.armored,2)
  assert.equal(v.iron,0)
  assert.equal(v.heavy,0)
  west.owner=1
  west.changed=g.tick
  advanceRivalEconomy(b)
  assert.equal(source.alert,'settling')
  g.tick+=20*60
  advanceRivalEconomy(b)
  assert.ok(source.secure&&v.heavy>0)
  west.danger=true
  advanceRivalEconomy(b)
  assert.equal(v.heavy,0)
})

test('the normal clock initializes for a crowned save without a ledger and carries through time away',()=>{
  const {b,g,war}=start('ashwick')
  delete war.rival
  advanceRivalEconomy(b)
  const v=b.journey!.conquest!.rival!
  assert.ok(!v.trial)
  assert.equal(v.next-g.tick,60*60)
  g.tick=v.next
  advanceRivalEconomy(b,true)
  assert.equal(v.wave,1)
  assert.equal(v.army,g.army.count(g.heroes[1]))
  assert.ok(!war.invasion)
})

test('the checkpoint preserves its first draft across save and fields a real, paid column',async()=>{
  const {b,g,save,v}=start()
  const before=v.army
  for(let i=0;i<21*60&&!v.wave;i++){g.advance(true);g.fx.length=0}
  assert.equal(v.last!.armored,3)
  assert.ok(v.army>before)
  assert.equal(v.sources.find(s=>s.iron)!.armored,3)
  assert.equal(b.journey!.conquest!.invasion,undefined)
  const {save:resume}=await CampaignSave.read(await save.write({intel:{},feed:{}}))
  const game=resume.battle,world=game.basin!,war=world.journey!.conquest!,ledger=war.rival!
  assert.deepEqual(ledger,v)
  const end=ledger.next+5*60
  while(game.tick<end&&ledger.wave===1){game.advance(true);game.fx.length=0}
  const stock=ledger.food
  while(game.tick<end&&!war.invasion){game.advance(true);game.fx.length=0}
  assert.equal(war.invasion?.stage,'muster')
  const column=world.units(1).filter(u=>u.hp&&u.group===3)
  assert.ok(column.length>=24&&column.length<=ledger.army-ledger.reserve)
  assert.equal(war.invasion.count,column.length)
  assert.equal(stock-ledger.food,Math.ceil(column.length/8))
  assert.equal(unpackSolo(pack(game)).basin!.journey!.conquest!.rival!.food,ledger.food)
})

test('riding south and holding Westforge cuts iron before the first class arrives',()=>{
  const {b,g,west,v}=start()
  g.inputs[0].dy=1
  for(let i=0;i<21*60;i++){
    if(g.heroes[0].y>=west.y-3)g.inputs[0].dy=0
    g.advance(true)
    g.fx.length=0
  }
  assert.equal(west.owner,0)
  assert.ok(b.journey!.reports.some(r=>r.kind==='rivalSupply'&&!r.held&&r.town===west.id))
  assert.ok(v.last!.count>0)
  assert.equal(v.last!.armored,0)
  assert.equal(v.sources.find(s=>s.town===west.id)!.sent,0)
})
