import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { CampaignSave } from '../src/game/campaignSave'
import { defaultPlan, type Scenario } from '../src/game/content'
import { sendFieldOrder } from '../src/game/fieldCommand'
import { passOrder } from '../src/game/mountainPass'
import { advanceRoad, layover, startRoad } from '../src/game/mountainRoad'
import { advanceVigil } from '../src/game/roadVigil'
import { deployTrial } from '../src/game/warTrial'

function campaign(trial:'history'|'frontier'='history'){
  const scenario:Scenario={growth:true,adventure:true,opening:true,plans:[defaultPlan(),defaultPlan()],seed:351}
  const g=new Battle(40,1,scenario,true)
  const save=new CampaignSave(g,scenario,trial)
  deployTrial(g,trial)
  return {g,b:g.basin!,s:g.basin!.journey!.pass!,save}
}

test('a pass survivor fights the raid in the overworld and brings the watch home across a save',async()=>{
  const {g,b,s,save}=campaign()
  const first=s.vigil!,soldier=s.log!.veteran!
  assert.equal(first.deed,'pass')
  assert.equal(first.name,soldier.name)
  assert.equal(first.serial,soldier.serial)
  assert.equal(first.kills,7)
  assert.equal(passOrder(b,'delegate'),false)
  assert.ok(passOrder(b,'council'))
  const start=g.tick
  g.advance(true)
  assert.equal(g.tick,start)
  assert.ok(passOrder(b,'cancel')&&passOrder(b,'council')&&passOrder(b,'delegate'))
  assert.equal(passOrder(b,'council'),false)
  assert.equal(first.sent,20)
  assert.equal(first.foes,16)
  const group=first.watch!.group
  const roster=b.units(0).filter(u=>u.group===group)
  assert.equal(roster.length,20)
  assert.ok(roster.includes(b.units(0)[first.slot]))
  assert.ok(!roster.some(u=>b.frontier!.view.comrades?.[u.slot]||b.journey!.banners!.homeSlots.includes(u.slot)))
  for(let i=0;i<40*60&&first.phase!=='battle';i++)g.advance(true)
  assert.equal(first.phase,'battle')
  const {save:resume}=await CampaignSave.read(await save.write({intel:{},feed:{}}))
  const game=resume.battle,world=game.basin!,j=world.journey!,v=j.pass!.vigil!,r=j.pass!.road!
  assert.deepEqual(v,first)
  for(let i=0;i<50*60&&!v.ended;i++)game.advance(true)
  assert.equal(v.phase,'held')
  assert.ok(v.contact&&v.keeper&&!v.assisted&&!v.fallen)
  assert.ok(v.foes<v.startFoes&&v.left>0)
  assert.equal(world.teams[0].squads[group-1],null)
  assert.ok(v.watch!.ranks.every(m=>world.units(0)[m.slot].group!==group))
  assert.equal(j.reports.filter(e=>e.kind==='vigil'&&e.event==='held').length,1)
  for(let i=0;i<45*60&&!v.delivery;i++)game.advance(true)
  assert.equal(r.deliveries,2)
  assert.equal(v.delivery,2)
  assert.equal(j.reports.filter(e=>e.kind==='vigil'&&e.event==='delivery').length,1)
  assert.ok(!j.reports.some(e=>e.kind==='front'&&e.foe==='rival'&&e.town===0),
    'skirting Redwake on the way to the gate is not another siege')
  const after=await CampaignSave.read(await resume.write({intel:{},feed:{}}))
  assert.equal(after.save.battle.basin!.journey!.pass!.vigil?.keeper,true)
})

test('a real blockade holds the same wagon at the gate until the raiders are defeated',()=>{
  const {g,b,s}=campaign()
  const v=s.vigil!,r=s.road!
  assert.ok(passOrder(b,'council')&&passOrder(b,'stay'))
  assert.equal(v.watch,undefined)
  for(let i=0;i<60*60&&r.stopped!=='raid';i++)g.advance(true)
  assert.equal(v.phase,'lost')
  assert.equal(r.stopped,'raid')
  assert.equal(r.deliveries,1)
  const progress=r.progress
  for(let i=0;i<60;i++)g.advance(true)
  assert.equal(r.progress,progress)
  for(const m of v.raid.ranks){
    const u=b.units(1)[m.slot]
    if(u.serial===m.serial&&u.hp)g.army.hitTroop(g,u,100000)
  }
  for(let i=0;i<20;i++)g.advance(true)
  assert.ok(v.cleared&&!v.keeper)
  assert.ok(!r.stopped&&r.progress>progress)
  for(let i=0;i<20*60&&!v.delivery;i++)advanceRoad(b,r)
  assert.equal(v.delivery,2)
  assert.equal(r.guest,'Runa')
  assert.equal(b.frontier!.towns[r.town].life!.residents.filter(m=>m.name==='Runa').length,1)
})

test('ordinary trade unlocks one watch, handles older saves and refuses a replacement captain',()=>{
  const {b,s}=campaign('frontier')
  const old=s.log!.veteran!,r=s.road!
  delete old.serial
  delete old.slot
  assert.ok(startRoad(b,r))
  for(let i=0;i<160*60&&!r.trips;i++)advanceRoad(b,r)
  advanceVigil(b,s)
  assert.equal(s.vigil,undefined)
  r.progress=layover-30*60
  advanceVigil(b,s)
  const v=b.journey!.pass!.vigil!
  assert.equal(v.deed,'pass')
  assert.equal(v.name,old.name)
  assert.ok(passOrder(b,'council'))
  b.units(0)[v.slot].serial++
  assert.equal(passOrder(b,'delegate'),false)
  assert.equal(v.reason,'busy')
  assert.ok(passOrder(b,'lead'))
  assert.equal(v.sent,0)
  assert.equal(passOrder(b,'stay'),false)
  advanceVigil(b,s)
  assert.equal(s.vigil,v)
})

test('a new command belongs to the player, and a relieved guard cannot claim an independent victory',()=>{
  const {g,b,s}=campaign()
  const v=s.vigil!
  assert.ok(passOrder(b,'council')&&passOrder(b,'delegate'))
  const watch=v.watch!,ranks=watch.ranks.map(m=>m.slot)
  const hero=g.heroes[0]
  const order={x:hero.x+400,y:hero.y,site:-1,post:-1,mission:'guard' as const}
  g.advance(true)
  const group=sendFieldOrder(b,0,ranks,order)
  assert.ok(typeof group==='number'&&group>0)
  advanceVigil(b,s)
  assert.equal(v.tactic,'withdraw')
  for(const m of v.raid.ranks)g.army.hitTroop(g,b.units(1)[m.slot],100000)
  advanceVigil(b,s)
  assert.equal(v.phase,'held')
  assert.equal(v.keeper,undefined)
  assert.equal(b.teams[0].squads[group-1]?.x,order.x)
  assert.ok(ranks.every(slot=>b.units(0)[slot].group===group))
})
