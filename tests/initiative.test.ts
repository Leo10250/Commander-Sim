import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { CampaignSave } from '../src/game/campaignSave'
import { defaultPlan, type Scenario } from '../src/game/content'
import { sendFieldOrder } from '../src/game/fieldCommand'
import { fieldForce } from '../src/game/fieldRoles'
import type { Response } from '../src/game/initiativeTypes'
import { advanceConvoys } from '../src/game/ironConvoy'
import { dist2 } from '../src/game/model'
import { rivalRanks } from '../src/game/rivalEconomy'
import { deployTrial } from '../src/game/warTrial'
import { pack, unpackSolo } from '../src/game/wire'

const scenario=():Scenario=>({growth:true,adventure:true,opening:true,plans:[defaultPlan(),defaultPlan()],seed:351})

function start(){
  const config=scenario()
  const g=new Battle(40,1,config,true)
  const save=new CampaignSave(g,config,'initiative')
  deployTrial(g,'initiative')
  return {save,...field(g)}
}

function field(g:Battle){
  const b=g.basin!,j=b.journey!,v=j.conquest!.rival!,army=j.banners!,state=v.initiative!
  const ash=army.posts.find(p=>p.captain==='Aldric')!
  const advance=(seconds:number,done:()=>boolean)=>{
    for(let i=0;i<seconds*60&&!done();i++){g.advance(true);g.fx.length=0}
    assert.ok(done(),JSON.stringify({tick:g.tick,events:state.history,active:state.active.map(r=>[r.name,r.phase])}))
  }
  const checkRanks=(r:Response)=>{
    const units=b.units(r.side)
    assert.equal(new Set(r.ranks.map(m=>m.slot)).size,r.sent)
    assert.ok(r.ranks.some(m=>m.slot===r.slot&&m.serial===r.serial))
    assert.equal(b.teams[r.side].squads[r.group-1]?.ordered,r.ordered)
    for(const {slot,serial} of r.ranks){
      const u=units[slot]
      assert.equal(u.serial,serial)
      assert.ok(u.hp>0&&!u.duty&&!u.recovering)
      assert.equal(u.group,r.group)
    }
  }
  return {g,b,j,v,army,state,ash,advance,checkRanks}
}

test('Aldric and a rival captain march to separate alarms without emptying their posts or taking assigned soldiers',async()=>{
  const {g,b,j,v,state,ash,army,save,advance,checkRanks}=start()
  const cart=v.convoys![0],raid=v.raid!
  assert.equal(raid.name,'Noll')
  assert.equal(raid.wagon,cart.id)
  const escort=new Set(b.units(1).filter(u=>u.hp&&u.group===cart.group).map(u=>u.slot))
  assert.ok(escort.size>0)
  const forge=Object.keys(state.watch!).map(Number).filter(slot=>state.watch![slot].town===cart.from)
  const posted=[...ash.slots]
  advance(12,()=>state.active.some(r=>r.side===0)&&state.active.some(r=>r.side===1))
  assert.equal(state.active.length,2)
  const ally=state.active.find(r=>r.side===0)!,enemy=state.active.find(r=>r.side===1)!
  assert.equal(ally.name,'Aldric')
  assert.equal(ally.crisis,'town')
  assert.equal(ally.home,ash.town)
  assert.equal(ally.town,0)
  assert.equal(ally.slot,ash.captainSlot)
  checkRanks(ally)
  const main=new Set(fieldForce(unpackSolo(pack(g))))
  assert.ok(main.size>0&&[...ally.ranks,...raid.ranks].every(m=>!main.has(m.slot)))
  assert.ok(ally.ranks.every(m=>posted.includes(m.slot)&&!raid.ranks.some(n=>n.slot===m.slot)))
  assert.ok(posted.filter(slot=>army.stationed(b.units(0)[slot])).length>=ash.guards)
  assert.equal(enemy.crisis,'convoy')
  assert.equal(enemy.name,'Rurik')
  assert.equal(enemy.home,cart.from)
  assert.equal(enemy.wagon,cart.id)
  checkRanks(enemy)
  const available=new Set(rivalRanks(b).map(u=>u.slot))
  assert.ok(enemy.ranks.every(m=>forge.includes(m.slot)&&!escort.has(m.slot)&&!available.has(m.slot)))
  assert.ok(forge.filter(slot=>!b.units(1)[slot].group).length>=Math.ceil(forge.length/3))
  assert.ok(dist2(g.heroes[0],ally.target)>1000**2)
  assert.ok(dist2(g.heroes[0],enemy.target)>1000**2)
  assert.ok(j.reports.some(e=>e.kind==='initiative'&&e.name==='Aldric'&&e.event==='sent'))
  if(enemy.seen===undefined)assert.ok(!j.reports.some(e=>e.kind==='initiative'&&e.side===1))

  const {save:loaded}=await CampaignSave.read(await save.write({intel:{},feed:{}}))
  const resumed=field(loaded.battle)
  assert.deepEqual(resumed.state,state)
  for(const r of resumed.state.active)resumed.checkRanks(r)
  resumed.advance(35,()=>!resumed.state.active.some(r=>r.side===0))
  const history=resumed.state.history
  const sighting=history.find(e=>e.side===1&&e.event==='sighted')!
  assert.equal(sighting.name,enemy.name)
  assert.equal(sighting.sent,0)
  assert.equal(sighting.left,0)
  assert.equal(sighting.foes,undefined)
  assert.ok(history.some(e=>e.side===0&&e.event==='contact'))
  // The captain can be wounded or driven back before the raid is over.
  const result=history.filter(e=>e.side===0).at(-1)!
  assert.ok(['held','lost','withdraw','wounded'].includes(result.event))
  assert.equal(result.sent,ally.sent)
  assert.ok(result.left>0&&result.left<=result.sent&&!result.assisted)
  if(result.event==='held')assert.equal(resumed.b.frontier!.towns[ally.town].owner,0)
  const survivors=ally.ranks.flatMap(m=>{
    const u=resumed.b.units(0)[m.slot]
    return u.hp&&u.serial===m.serial?[u]:[]
  })
  assert.equal(survivors.length,result.left)
  assert.ok(survivors.every(u=>resumed.army.stationed(u)))
})

test('holding Ashwick stops automatic relief and recall returns the real detachment to its previous duty',()=>{
  const {g,b,army,ash,state,advance,v}=start()
  const town=ash.town
  assert.ok(army.order({action:'stance',town,order:'hold'}))
  const until=g.tick+2*60
  advance(2,()=>g.tick>=until)
  assert.equal(state.orders[town],'hold')
  assert.ok(state.history.some(e=>e.event==='declined'&&e.reason==='orders'))
  assert.ok(!state.active.some(r=>r.side===0))
  assert.ok(!state.history.some(e=>e.side===0&&e.event==='sent'))
  assert.ok(army.order({action:'stance',town,order:'initiative'}))
  advance(4,()=>state.active.some(r=>r.side===0))
  const relief=state.active.find(r=>r.side===0)!
  const troops=relief.ranks.map(m=>b.units(0)[m.slot])
  // One soldier received a newer map order while the captain was out.
  const sentry=troops.find(u=>u.slot!==relief.slot)!
  const goal={mission:'guard' as const,site:-1,post:-1,x:sentry.x+400,y:sentry.y}
  const group=sendFieldOrder(b,0,[sentry.slot],goal)
  assert.ok(typeof group==='number'&&group>0&&group!==relief.group)
  const positions=troops.map(({x,y})=>({x,y}))
  assert.ok(army.order({action:'recallRelief',town}))
  assert.ok(!state.active.some(r=>r.side===0))
  assert.ok(state.history.some(e=>e.name==='Aldric'&&e.event==='recalled'))
  assert.ok(troops.every((u,i)=>dist2(u,positions[i])===0))
  assert.ok(troops.every(u=>u===sentry||army.stationed(u)))
  assert.equal(sentry.group,group)
  assert.equal(b.teams[0].squads[group-1]?.x,goal.x)
  assert.equal(army.order({action:'recallRelief',town}),false)
  assert.equal(state.history.find(e=>e.event==='recalled')?.reassigned,1)
  assert.equal(v.raid?.name,'Noll')
})

test('a direct map order keeps the captain and the entire selected squad on the new assignment',()=>{
  const {b,state,advance}=start()
  advance(2,()=>state.active.some(r=>r.side===0))
  const r=state.active.find(r=>!r.side)!
  const goal={mission:'guard' as const,site:-1,post:-1,x:r.point.x+300,y:r.point.y}
  const id=sendFieldOrder(b,0,r.ranks.map(m=>m.slot),goal)
  assert.equal(id,r.group)
  const order=b.teams[0].squads[r.group-1]!
  assert.equal(order.captain,undefined)
  advance(1,()=>state.history.some(e=>e.event==='overridden'))
  assert.equal(b.teams[0].squads[r.group-1],order)
  assert.equal(order.x,goal.x)
  assert.ok(r.ranks.every(m=>b.units(0)[m.slot].group===id))
})

test('taking initiative clears a blocked road without duplicating the patrol',()=>{
  const g=new Battle(40,1,scenario(),true)
  deployTrial(g,'connected')
  const {army,state,advance}=field(g)
  assert.ok(army.support?.blocks.some(w=>w.town===0&&w.canPatrol))
  assert.ok(army.order({action:'stance',town:0,order:'initiative'}))
  advance(2,()=>state.active.some(r=>r.crisis==='road'))
  const r=state.active.find(r=>r.crisis==='road')!
  assert.equal(r.name,'Mara')
  assert.equal(army.support?.blocks.find(w=>w.town===0)?.patrol,r.sent)
  assert.ok(!army.order({action:'patrol',town:0}))
  advance(20,()=>state.history.some(e=>e.crisis==='road'&&e.event==='held'))
  assert.ok(!army.support?.blocks.some(w=>w.town===0))
  assert.equal(state.orders[0],'initiative')
})

test('only a living responder who reaches the wagon can interrupt the seizure',()=>{
  const {b,state,advance,v}=start()
  advance(12,()=>state.active.some(r=>r.side===1))
  const rescue=state.active.find(r=>r.side===1)!
  const cart=v.convoys!.find(c=>c.id===rescue.wagon)!
  // Leave Noll on the wagon while the original escort and the relief
  // column are beyond the ring. An order alone must not count as a guard.
  const at={x:cart.x,y:cart.y}
  Object.assign(b.units(0)[v.raid!.slot],at)
  for(const u of b.units(1))if(u.group===cart.group||u.group===rescue.group)
    Object.assign(u,{x:cart.x+400,y:cart.y})
  advanceConvoys(b,v)
  assert.equal(cart.state,'contested')
  assert.equal(cart.near,0)
  assert.ok(cart.progress>0)
  const rider=b.units(1)[rescue.slot]
  Object.assign(rider,at)
  rider.serial++
  advanceConvoys(b,v)
  assert.equal(cart.near,0,'a replacement soldier cannot inherit the old captain’s assignment')
  rider.serial=rescue.serial
  const hp=rider.hp
  rider.hp=0
  advanceConvoys(b,v)
  assert.equal(cart.near,0)
  rider.hp=hp
  advanceConvoys(b,v)
  assert.equal(cart.near,1)
  assert.equal(cart.progress,0)
})

test('an older kingdom activates protection without a trial, keeps a minimum watch and honors full mobilization',()=>{
  const g=new Battle(40,1,scenario(),true)
  deployTrial(g,'ashwick')
  const b=g.basin!,j=b.journey!,army=j.banners!,f=b.frontier!,[red,ash]=f.towns
  // Use the young kingdom before a rival ledger or any standing orders.
  delete j.memory!.trial
  delete j.conquest!.rival
  const aldric=f.view.fellowship!.find(c=>c.name==='Aldric')!
  assert.ok(army.order({action:'captain',town:ash.id,slot:aldric.index}))
  assert.ok(army.order({action:'home'}))
  f.horde!.send(b,f.towns[5],red)
  for(let i=0;i<65;i++){g.advance(true);g.fx.length=0}
  const {v,state,advance,checkRanks}=field(g)
  assert.ok(!v.trial&&!state.trial)
  assert.equal(state.active.length,0)
  assert.ok(state.history.some(e=>e.event==='declined'&&e.reason==='watch'&&e.town===red.id))
  for(let i=0;i<6;i++){
    assert.ok(j.join(ash,'archer'))
    army.post(b.units(0)[b.teams[0].muster!.entered-1],ash.id)
  }
  army.refresh()
  advance(2,()=>state.active.some(r=>r.side===0))
  const relief=state.active.find(r=>r.side===0)!
  assert.equal(relief.name,'Aldric')
  assert.equal(relief.town,red.id)
  checkRanks(relief)
  assert.ok(army.order({action:'all'}))
  assert.ok(!state.active.some(r=>r.side===0))
  assert.ok(state.history.some(e=>e.event==='recalled'))
})
