import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { CampaignSave } from '../src/game/campaignSave'
import { advanceCaptainRaid } from '../src/game/captainRaid'
import { defaultPlan, type Scenario } from '../src/game/content'
import { sendFieldOrder } from '../src/game/fieldCommand'
import { dist2 } from '../src/game/model'
import { deployTrial } from '../src/game/warTrial'

function campaign(){
  const config:Scenario={growth:true,adventure:true,opening:true,plans:[defaultPlan(),defaultPlan()],seed:351}
  const g=new Battle(40,1,config,true)
  const save=new CampaignSave(g,config,'captains')
  deployTrial(g,'captains')
  const b=g.basin!,j=b.journey!,v=j.conquest!.rival!,army=j.banners!,c=v.convoys![0]
  const order=(standing=true)=>army.order({action:'raid',standing,wagon:c.id})
  return {g,b,j,v,army,c,save,order}
}

function run(g:Battle,ticks:number){
  const end=g.tick+ticks
  for(let i=0;i<ticks;i++){g.advance(true);g.fx.length=0}
  assert.equal(g.tick,end)
}

test('a proven survivor inherits the road order and starts an independent record',()=>{
  const {g,b,j,v,army,order}=campaign()
  const soldier=b.units(0)[v.stagedRaid!.ranks[2].slot]
  soldier.merit=7
  run(g,31)
  const next=j.legion.view!.lieutenant!
  assert.equal(next.slot,soldier.slot)
  assert.ok(order())
  const raid=v.raid!,wagon=raid.wagon
  v.raidHistory!.victories=2
  g.fallen(Object.assign(b.units(0)[raid.slot],{hp:0}))
  run(g,18)
  assert.ok(raid.handoff)
  run(g,146)
  assert.equal(raid.predecessor,'Noll')
  assert.equal(raid.decision,'regroup')
  assert.equal(raid.name,next.name)
  assert.equal(raid.wagon,wagon)
  assert.equal(v.raidHistory!.victories,0)
  assert.equal(v.raidHistory!.serial,next.serial)
  assert.equal(b.teams[0].squads[raid.group-1]!.captain,soldier.slot)
  assert.ok(army.order({action:'recallRaid'}))
  assert.equal(b.teams[0].squads[raid.group-1],null)
})

test('Noll secures the road during a separate assault, resumes mid-fight and intercepts the next shipment',async()=>{
  const {b,g,v,c,army,order,save}=campaign()
  const home=[...army.homeSlots]
  assert.equal(v.raider!.name,'Noll')
  assert.equal(v.raider!.available,16)
  assert.ok(order())
  const squad=v.raid!
  assert.equal(order(),false)
  assert.ok(squad.ranks.every(m=>!home.includes(m.slot)))
  g.inputs[0].dx=-1
  run(g,175)
  g.inputs[0].dx=0
  run(g,5)
  // A whole-army Charge must not silently cancel the other front,
  // even if a stale selection included the captain's sixteen slots.
  assert.equal(army.tactics.issue({tactic:'charge',whole:true,slots:b.units(0).map(u=>u.slot)}),'tactic')
  run(g,150)
  assert.equal(c.state,'contested')
  assert.equal(squad.phase,'battle')
  assert.ok(dist2(c,g.heroes[0])>1500**2)
  const {save:resume}=await CampaignSave.read(await save.write({intel:{},feed:{}}))
  const game=resume.battle,world=game.basin!,j=world.journey!,war=j.conquest!.rival!
  assert.deepEqual(war.raid,squad)
  run(game,12*60)
  assert.equal(war.convoys![0].raider?.name,'Noll')
  assert.equal(war.raidHistory?.victories,1)
  assert.equal(war.raidHistory?.iron,3)
  assert.equal(war.raid?.phase,'watch')
  run(game,c.due-game.tick+60)
  assert.equal(war.last?.captain,'Noll')
  assert.equal(war.last?.denied,3)
  assert.equal(war.raidHistory?.denied,3)
  const next=war.convoys!.find(w=>w.from===c.from&&w.id!==c.id)!
  assert.equal(war.raid?.wagon,next.id)
  assert.equal(war.raid?.ordered,squad.ordered)
  assert.ok(j.banners!.order({action:'recallRaid'}))
  assert.ok(!war.raid)
  assert.ok(squad.ranks.every(m=>!world.units(0)[m.slot].group))
  assert.equal(j.banners!.order({action:'recallRaid'}),false)
})

test('ordinary field troops can be borrowed for just one ambush and return to their orders',()=>{
  const {g,b,v,c,order,army}=campaign()
  army.order({action:'recallRaid'})
  delete v.trial
  delete v.captainTrial
  delete v.raidTrial
  const hold=b.units(0)[v.raider!.slot+1]
  army.tactics.holdAt(hold,hold)
  assert.ok(order(false))
  const d=v.raid!
  assert.ok(!d.ranks.some(m=>m.slot===hold.slot))
  run(g,18*60)
  assert.equal(c.state,'captured')
  assert.equal(v.raid,undefined)
  assert.ok(d.ranks.every(s=>!b.units(0)[s.slot].group))
  assert.equal(army.tactics.directive(hold),'hold')
})

test('declining a suicidal interception leaves the route on watch, and a newer map order wins',()=>{
  const {b,v,c,order}=campaign()
  c.guards=22
  assert.equal(order(false),false)
  assert.ok(order())
  assert.equal(v.raid!.wagon,undefined)
  assert.ok(b.journey!.reports.some(e=>e.kind==='captainRaid'&&e.event==='avoided'))
  const d=v.raid!,target={mission:'guard' as const,x:2150,y:4300,site:-1,post:-1}
  const group=sendFieldOrder(b,0,d.ranks.map(m=>m.slot),target)
  assert.ok(typeof group==='number'&&group>0)
  advanceCaptainRaid(b,v)
  assert.equal(v.raid,undefined)
  assert.equal(b.teams[0].squads[group-1]!.x,target.x)
  assert.ok(d.ranks.every(m=>b.units(0)[m.slot].group===group))
})

test('losses force a retreat and the captain cannot inherit a replacement soldier’s identity',()=>{
  for(const fallen of [false,true]){
    const {g,b,v,order,j}=campaign()
    assert.ok(order())
    const d=v.raid!
    if(fallen)b.units(0)[d.slot].serial++
    else for(const m of d.ranks.slice(5))g.army.hitTroop(g,b.units(0)[m.slot],100000)
    advanceCaptainRaid(b,v)
    assert.equal(v.raid,undefined)
    assert.equal(v.raidHistory!.victories,0)
    assert.ok(j.reports.some(e=>e.kind==='captainRaid'&&e.event===(fallen?'fallen':'withdraw')))
    assert.ok(d.ranks.every(s=>!b.units(0)[s.slot].group))
  }
})
