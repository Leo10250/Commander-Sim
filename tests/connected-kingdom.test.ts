import assert from 'node:assert/strict'
import test from 'node:test'
import { advanceColumns } from '../src/game/armySupport'
import { Battle } from '../src/game/battle'
import { CampaignSave } from '../src/game/campaignSave'
import { defaultPlan, type Scenario } from '../src/game/content'
import { deployTrial } from '../src/game/warTrial'
import { pack, unpackSolo } from '../src/game/wire'

function connected(){
  const s:Scenario={seed:351,growth:true,adventure:true,opening:true,plans:[defaultPlan(),defaultPlan()]}
  const g=new Battle(40,1,s,true),save=new CampaignSave(g,s,'connected')
  deployTrial(g,'connected')
  return {g,save,army:g.basin!.journey!.banners!}
}
function run(g:Battle,ticks:number){
  for(let i=0;i<ticks;i++){g.advance(true);g.fx.length=0}
}

test('A real patrol and a medicine delivery survive a restart while both are on the road',async()=>{
  const {g,save,army}=connected()
  const road=army.support!.blocks[0],waiting=road.count
  assert.equal(road.town,0)
  assert.ok(road.canPatrol&&road.patrolSize)
  const patrol=road.patrolSize
  run(g,120)
  assert.ok(army.order({action:'patrol',town:0}))
  assert.equal(road.patrol,patrol)
  assert.equal(road.count+patrol,waiting)
  assert.ok(!army.order({action:'patrol',town:0}))
  run(g,140)
  assert.ok(army.support!.columns.some(c=>c.town===1&&c.medicine&&c.teacher==='Oona'))
  const data=await save.write({intel:{},feed:{}})
  const {save:restored}=await CampaignSave.read(data)
  const next=restored.battle,b=next.basin!,a=b.journey!.banners!
  assert.deepEqual(unpackSolo(pack(next)),unpackSolo(pack(g)))
  const team=b.teams[0]
  assert.equal(a.supply!.roads[0].order,team.squads.find(q=>q?.roadPatrol===0))
  const sent=b.units(0).filter(u=>u.group&&team.squads[u.group-1]?.roadPatrol===0)
  assert.equal(sent.length,patrol)
  run(next,60*22)
  const events=b.journey!.reports.filter(e=>e.kind==='reinforce')
  const deliveries=events.filter(e=>e.state==='joined'&&e.town===1&&e.medicine)
  assert.equal(deliveries.length,1)
  assert.ok(deliveries[0].healed!>0)
  assert.ok(events.some(e=>e.town===0&&e.state==='clear'))
  assert.ok(events.some(e=>e.town===0&&e.state==='joined'&&e.teacher==='Mara'))
  assert.equal(a.support!.blocks.length,0)
  const survivors=sent.filter(u=>u.hp)
  assert.ok(survivors.length>0&&survivors.every(u=>!u.group&&a.arrived(u)))
  assert.equal(events.find(e=>e.town===0&&e.state==='clear')!.losses,patrol-survivors.length)
  assert.equal(events.find(e=>e.town===0&&e.state==='joined')!.count,waiting-(patrol-survivors.length))
  assert.ok(a.posts.every(p=>p.guards>0))
  assert.equal(a.posts.find(p=>p.town===0)?.captain,'Mara')
})

test('Standing down cancels a real patrol and an incoming delivery immediately, with no free healing',()=>{
  const {g,army}=connected()
  run(g,250)
  const before=g.heroes[0].hp
  assert.ok(army.support!.columns.some(c=>c.medicine))
  assert.ok(army.order({action:'patrol',town:0}))
  assert.ok(army.order({action:'home'}))
  assert.equal(army.support!.blocks.length,0)
  assert.equal(army.support!.columns.length,0)
  assert.equal(army.marching,0)
  assert.equal(g.heroes[0].hp,before)
  assert.ok(!g.basin!.teams[0].squads.some(q=>q?.roadPatrol!==undefined))
  assert.ok(army.order({action:'call'}))
  assert.ok(!army.support!.columns.some(c=>c.medicine))
  assert.equal(army.support!.blocks[0].town,0)
})

test('a nearby straggler gets one extra second, without holding up the delivery indefinitely',()=>{
  for(const near of [false,true]){
    const {g,army}=connected()
    run(g,250)
    const b=g.basin!,hero=g.heroes[0],trip=army.supply!.trips.find(t=>t.view.town===1)!
    const members=trip.members.map(m=>m.u),tail=members.at(-1)!
    assert.ok(members.length>1)
    for(const u of members)Object.assign(u,{x:hero.x,y:hero.y})
    tail.x+=206+tail.speed*(near?.5:2)
    army.refresh()
    advanceColumns(b,army)
    assert.equal(trip.first,g.tick)
    const joined=()=>b.journey!.reports.filter(e=>e.kind==='reinforce'&&e.state==='joined'&&e.town===1)
    // Hold the last rider in place to model a roadblock.
    g.tick+=5*60
    advanceColumns(b,army)
    assert.equal(joined().length,near?0:1)
    g.tick+=60
    advanceColumns(b,army)
    assert.equal(joined().length,1)
    const receipt=joined()[0]
    assert.ok(receipt.kind==='reinforce')
    assert.equal(receipt.count,members.length-1)
    assert.ok(!army.arrived(tail))
  }
})
