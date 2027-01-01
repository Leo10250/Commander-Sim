import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { CampaignSave } from '../src/game/campaignSave'
import { DAY_SECONDS } from '../src/game/campaignTime'
import { defaultPlan, type Scenario } from '../src/game/content'
import { marshalPlan, marshalStation } from '../src/game/marshal'
import { dist2, type Order } from '../src/game/model'
import { deployTrial } from '../src/game/warTrial'
import { pack, unpackSolo } from '../src/game/wire'

function start(){
  const config:Scenario={growth:true,adventure:true,opening:true,plans:[defaultPlan(),defaultPlan()],seed:351}
  const g=new Battle(40,1,config,true)
  const save=new CampaignSave(g,config,'marshal')
  deployTrial(g,'marshal')
  return {save,...field(g)}
}

function field(g:Battle){
  const b=g.basin!,j=b.journey!,war=j.conquest!,v=war.rival!,m=v.marshal!
  const issue=(tactic:Order)=>assert.equal(j.banners!.tactics.issue({
    tactic,slots:b.units(0).map(u=>u.slot),whole:true
  }),'tactic')
  const advance=(seconds:number,done:()=>boolean)=>{
    for(let i=0;i<seconds*60&&!done();i++){g.advance(true);g.fx.length=0}
    assert.ok(done(),[war.invasion?.stage,m.plan,m.bouts,m.history.length].join(' '))
  }
  const column=()=>b.units(1).filter(u=>u.hp&&u.group===3)
  return {g,b,j,war,v,m,issue,advance,column}
}

test('Vaska remembers Hold across a save, spends real reserves and calls a warned volley',async()=>{
  const a=start()
  a.advance(2,()=>a.m.bouts===1)
  assert.equal(a.column().length,24)
  assert.equal(a.m.plan,'advance')
  a.issue('hold')
  a.advance(28,()=>!!a.m.rematch)
  assert.equal(a.m.history[0].tactic,'hold')
  assert.equal(a.m.history[0].result,'repelled')
  const {save}=await CampaignSave.read(await a.save.write({intel:{},feed:{}}))
  const {g,b,j,m,column,advance,issue}=field(save.battle)
  assert.deepEqual(m.history,a.m.history)
  // Ashwick's rematch can use levies from the intervening paid draft.
  advance(13,()=>g.tick>=m.rematch!-1)
  const roster=new Set(b.units(1).filter(u=>u.hp).map(u=>u.serial))
  advance(16,()=>m.bouts===2)
  assert.equal(m.plan,'volley')
  assert.ok(column().length>24&&column().every(u=>roster.has(u.serial)))
  const call=j.reports.find(e=>e.kind==='marshalMarch'&&e.plan==='volley')
  assert.ok(call?.kind==='marshalMarch'&&call.previous?.town===m.home)
  advance(22,()=>!!m.line)
  assert.ok(column().filter(u=>u.kind==='archer').length>=8)
  issue('charge')
  advance(5,()=>b.zones.some(z=>z.owner===1&&z.kind==='volley'))
  advance(30,()=>m.history.length===2)
  assert.equal(m.history[1].tactic,'charge')
  assert.equal(marshalPlan(m.history.at(-1)),'brace')
  const view=unpackSolo(pack(g)).basin!.journey!.conquest!.rival!.marshal!
  assert.deepEqual(view.history,m.history)
  assert.ok(!view.line&&!view.rematch)
})

test('charging on the road draws a pike wall, reaching the raven drives Vaska off once',()=>{
  const {g,j,m,advance,issue,column}=start()
  advance(2,()=>m.bouts===1)
  issue('charge')
  advance(30,()=>!!m.rematch)
  issue('follow')
  assert.equal(m.history[0].tactic,'charge')
  advance(36,()=>!!m.line)
  assert.equal(m.plan,'brace')
  const pikes=column().filter(u=>u.kind==='pike')
  assert.ok(pikes.length>=8)
  assert.ok(marshalStation(m,pikes[0],g.tick))
  const {x,y}=m.rider!
  Object.assign(g.heroes[0],{x,y})
  advance(1,()=>m.broken)
  assert.ok(!m.line&&m.rider?.fleeing)
  assert.equal(marshalStation(m,pikes[0],g.tick),undefined)
  advance(5,()=>!m.rider||dist2(m.rider,{x,y})>180**2)
  assert.equal(j.reports.filter(e=>e.kind==='marshalBreak').length,1)
})

test('bow fire draws a wing toward the old archer position, with a chance to move away',()=>{
  const {g,m,advance,column}=start()
  advance(30,()=>!!m.rematch)
  assert.equal(m.history[0].tactic,'bows')
  advance(36,()=>!!m.line)
  assert.equal(m.plan,'flank')
  const {wing,rear}=m.line!
  const units=column().filter(u=>marshalStation(m,u,g.tick)===wing)
  assert.ok(units.length&&units.length<column().length)
  assert.ok(dist2(wing,rear)>120**2)
  assert.equal(marshalStation(m,units[0],g.tick+4*60),rear)
})

test('an older kingdom first meets Vaska on a regular paid invasion, never from a quiet season',()=>{
  const {g,b,j,war,v,advance}=start()
  delete v.marshal
  delete v.trial
  const food=v.food
  for(let i=0;i<120;i++)g.advance()
  assert.equal(war.invasion,undefined)
  assert.equal(v.marshal,undefined)
  g.tick=2*DAY_SECONDS*60-1
  v.next=g.tick+60*60
  for(const town of b.frontier!.towns)town.danger=false
  advance(2,()=>!!war.invasion)
  const first=j.conquest!.rival!.marshal!
  assert.equal(first.plan,'advance')
  assert.ok(!first.trial&&v.food<food)
  assert.equal(j.conquest!.invasion!.ready-j.conquest!.invasion!.since,18*60)
  b.teams[1].squads[2]!.mission='return'
  advance(1,()=>j.conquest!.invasion?.stage==='withdraw')
  assert.equal(first.history.length,0)
  assert.equal(first.rematch,undefined)
})
