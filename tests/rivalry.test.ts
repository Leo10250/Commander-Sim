import assert from 'node:assert/strict'
import test from 'node:test'
import type { RaidBend } from '../src/game/bannerRules'
import { Battle } from '../src/game/battle'
import { CampaignSave } from '../src/game/campaignSave'
import { defaultPlan, TYPES, type Scenario } from '../src/game/content'
import { dist2 } from '../src/game/model'
import { postRivalWatch, rivalOptions } from '../src/game/rivalRelief'
import { rematch, watchPlan } from '../src/game/rivalry'
import { deployTrial } from '../src/game/warTrial'

function start(mode:'rurik'|'initiative'='rurik'){
  const config:Scenario={growth:true,adventure:true,opening:true,plans:[defaultPlan(),defaultPlan()],seed:351}
  const g=new Battle(40,1,config,true)
  const save=new CampaignSave(g,config,mode)
  deployTrial(g,mode)
  return {save,...field(g)}
}

function field(g:Battle){
  const b=g.basin!,j=b.journey!,v=j.conquest!.rival!,a=v.initiative!,cart=v.convoys![0]
  const order=(bend:RaidBend)=>j.banners!.order({action:'raid',wagon:cart.id,standing:false,bend})
  const patrol=()=>a.active.find(r=>r.side===1&&r.wagon===cart.id)
  const advance=(seconds:number,done:()=>boolean)=>{
    for(let i=0;i<seconds*60&&!done();i++){g.advance(true);g.fx.length=0}
    assert.ok(done(),JSON.stringify({tick:g.tick,cart:cart.state,raid:v.raid?.phase,
      patrol:patrol()?.phase,battles:a.experience?.map(e=>e.result)}))
  }
  return {g,b,v,a,cart,order,patrol,advance}
}

test('Rurik guards the old bend before Noll receives orders, and a downstream ambush changes his next lesson',async()=>{
  const {a,b,v,cart,advance,patrol,order,save}=start()
  const warning=rematch(v,cart)!
  assert.equal(warning.name,'Rurik')
  assert.equal(warning.raider,'Noll')
  assert.equal(warning.lesson,'picket')
  assert.equal(warning.losses,2)
  assert.deepEqual(a.rivalries!.map(e=>e.result),['seized','seized'])
  assert.ok(warning.downstream&&dist2(warning.crossing,warning.downstream)>500**2)

  advance(4,()=>!!patrol())
  const guard=patrol()!
  assert.equal(v.raid?.name,undefined)
  assert.equal(guard.name,'Rurik')
  assert.equal(guard.lesson,'picket')
  assert.ok(dist2(guard.target,warning.crossing)<40**2)
  assert.notEqual(guard.group,cart.group)
  assert.ok(guard.ranks.every(m=>b.units(1)[m.slot].serial===m.serial&&b.units(1)[m.slot].group===guard.group))
  assert.ok(order('downstream'))
  assert.equal(v.raid!.name,'Noll')
  assert.ok(dist2(v.raid!.target,warning.downstream)<40**2)
  const {save:loaded}=await CampaignSave.read(await save.write({intel:{},feed:{}}))
  const next=field(loaded.battle)
  assert.deepEqual(next.a,a)
  assert.deepEqual(next.v.raid,v.raid)
  next.advance(54,()=>next.a.experience!.length>2)
  assert.equal(next.cart.state,'captured')
  assert.equal(next.cart.raider?.name,'Noll')
  const memory=next.a.experience!.at(-1)!,report=next.a.rivalries!.at(-1)!
  assert.equal(memory.result,'seized')
  assert.equal(memory.lesson,'picket')
  assert.equal(report.result,'seized')
  // The downstream raiders took the iron but never saw the old picket.
  assert.ok(report.unseen)
  assert.equal(report.lesson,undefined)
  const escort=()=>next.a.active.find(r=>r.side===1&&r.lesson==='escort')
  next.advance(55,()=>!!escort())
  const guardAgain=escort()!
  const load=next.v.convoys!.find(c=>c.id===guardAgain.wagon)!
  assert.notEqual(load.id,next.cart.id)
  assert.equal(guardAgain.serial,guard.serial)
  assert.equal(guardAgain.slot,guard.slot)
  assert.equal(rematch(next.v,load)?.lesson,'escort')
  assert.ok(dist2(guardAgain.target,load)<20**2)
})

test('attacking the same crossing runs into the picket and costs Noll the shipment',()=>{
  const {a,v,cart,advance,patrol,order}=start()
  const crossing=rematch(v,cart)!.crossing
  assert.ok(order('crossing'))
  advance(4,()=>!!patrol())
  assert.ok(dist2(patrol()!.target,crossing)<40**2)
  advance(48,()=>!v.raid)
  assert.equal(a.meeting,undefined)
  assert.equal(a.experience!.at(-1)?.result,'repelled')
  assert.equal(a.rivalries!.at(-1)?.result,'repelled')
  assert.notEqual(cart.state,'captured')
  assert.equal(cart.raider,undefined)
})

test('a wounded captain must regroup before a second attempt, and taking that same wagon counts once',()=>{
  const {g,b,v,a,cart,advance,order}=start()
  assert.ok(order('crossing'))
  const afterClash=g.tick+14*60
  advance(15,()=>g.tick>=afterClash)
  assert.equal(v.raider?.reason,'wounded')
  assert.equal(order('downstream'),false)
  const noll=b.units(0)[v.raider!.slot]
  noll.hp=TYPES[noll.kind].hp
  assert.ok(order('downstream'))
  advance(30,()=>cart.state==='captured')
  assert.equal(v.raidHistory!.victories,3)
  assert.deepEqual(a.rivalries!.filter(e=>e.wagon===cart.id).map(e=>e.result),['repelled','seized'])
  const next={...cart,id:cart.id+1}
  assert.equal(rematch(v,next)?.lesson,'escort')
  assert.equal(rematch(v,next)?.losses,3)
})

test('a first live encounter gives an inexperienced captain an escort plan without seeded memories',()=>{
  const {v,a,cart,advance}=start('initiative')
  const next={...cart,id:cart.id+1}
  assert.ok(!a.rematchTrial&&!a.rivalries?.length&&!a.experience?.length)
  assert.equal(rematch(v,cart),undefined)
  advance(24,()=>!!a.experience?.length)
  assert.equal(a.experience!.length,1)
  const first=a.experience![0]
  assert.equal(first.wagon,cart.id)
  assert.equal(first.name,'Rurik')
  assert.equal(first.raider,'Noll')
  assert.ok(!first.prior&&!first.lesson)
  assert.equal(first.result,'repelled')
  assert.deepEqual(a.rivalries,[first])
  assert.equal(watchPlan(a,next)?.lesson,'escort')
  assert.equal(rematch(v,next)?.lesson,'escort')
  assert.equal(rematch(v,{...next,known:false}),undefined)
})

test('a replacement in the same slot does not inherit the veteran’s patrol or reveal the change through fog',()=>{
  const {b,v,a,cart,advance}=start()
  const original=a.officer!,replacement=b.units(1)[original.slot]
  assert.equal(watchPlan(a,cart)?.lesson,'picket')
  replacement.serial=Math.max(...b.units(1).map(u=>u.serial))+1
  postRivalWatch(b,cart.from,[replacement])
  rivalOptions(b,v)
  assert.equal(a.officer!.slot,original.slot)
  assert.equal(a.officer!.serial,replacement.serial)
  assert.notEqual(a.officer!.index,original.index)
  assert.equal(watchPlan(a,cart),undefined)
  assert.equal(rematch(v,cart)?.name,'Rurik')
  assert.equal(rematch(v,cart)?.lesson,'picket')
  const later=b.game.tick+120
  advance(2,()=>b.game.tick>=later)
  assert.ok(!a.active.some(r=>r.side===1&&r.lesson))
})

test('a cancelled ambush before contact leaves both diaries unchanged',()=>{
  const {g,b,a,order,advance,patrol}=start()
  const history=structuredClone(a.experience)
  assert.ok(order('crossing'))
  advance(2,()=>!!patrol())
  assert.equal(a.meeting,undefined)
  assert.deepEqual(a.experience,history)
  assert.ok(b.journey!.banners!.order({action:'recallRaid'}))
  const later=g.tick+120
  advance(2,()=>g.tick>=later)
  assert.equal(a.meeting,undefined)
  assert.deepEqual(a.experience,history)
  assert.deepEqual(a.rivalries,history)
})
