import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { sendFieldOrder } from '../src/game/fieldCommand'
import { dist2, neutral, type Side } from '../src/game/model'
import { deployTrial } from '../src/game/warTrial'
import { fieldForce } from '../src/game/fieldRoles'
import { pack, unpackExpedition } from '../src/game/wire'

function expedition() {
  const g=new Battle(40,1,{seed:351,growth:true,adventure:true,opening:true,expedition:true,
    plans:[defaultPlan(),defaultPlan()]},true)
  const b=g.basin!, j=b.journey!, army=j.banners!, units=b.units(0)
  const step=(n:number)=>{for(let i=0;i<n;i++)g.advance()}
  const own=(id:Side)=>units.filter(u=>u.hp&&u.captain===id)
  const slots=(id:Side)=>own(id).map(u=>u.slot)
  const order=(id:Side,tactic:'follow'|'hold'|'charge')=>g.asCaptain(id,()=>{
    assert.equal(army.tactics.issue({tactic,whole:true,slots:slots(id)}),'tactic')
  })
  return {g,b,j,army,units,step,own,slots,order,h:g.captain(0),p:g.captain(1)}
}

test('the two field armies walk after their own captains and obey independent Hold, Charge and Follow',()=>{
  const {g,h,p,step,own,order}=expedition()
  for(const id of [0,1] as const)assert.deepEqual(own(id).map(u=>u.kind),['shield','archer'])
  g.input(0,{...neutral(),dx:-1})
  g.asCaptain(1,()=>g.input(0,{...neutral(),dx:1}))
  step(132)
  g.input(0,neutral())
  g.asCaptain(1,()=>g.input(0,neutral()))
  assert.ok(dist2(h,p)>600**2)
  for(const id of [0,1] as const)for(const u of own(id))
    assert.ok(dist2(u,g.captain(id))<180**2,'troops must keep up on the road')
  order(1,'hold')
  const post={x:p.x,y:p.y}
  p.y+=460
  order(0,'charge')
  const start=own(0)[0].x
  step(110)
  assert.equal(p.order,'hold')
  assert.equal(h.order,'charge')
  assert.ok(own(0)[0].x>start+40)
  for(const u of own(1))assert.ok(dist2(u,post)<100**2)
  order(1,'follow')
  step(156)
  assert.equal(h.order,'charge')
  for(const u of own(1))assert.ok(dist2(u,p)<150**2)
})

test('a draft, a selected order, and two squads at the same flag cannot take the other army',()=>{
  const {g,b,h,j,army,units,slots}=expedition()
  g.asCaptain(1,()=>assert.ok(j.join(h,'pike')))
  assert.deepEqual(slots(1),[2,3,4])
  const tactic=army.tactics
  assert.equal(tactic.issue({tactic:'hold',whole:false,slots:[0,3]}),'tactic')
  assert.equal(tactic.directive(units[3]),undefined)
  g.asCaptain(1,()=>{
    assert.equal(tactic.issue({tactic:'follow',whole:true,slots:slots(0)}),'empty')
    assert.equal(tactic.issue({tactic:'follow',whole:true,slots:slots(1)}),'tactic')
  })
  assert.equal(tactic.directive(units[0]),'hold')
  const goal={mission:'guard' as const,post:-1,site:-1,x:h.x+400,y:h.y}
  assert.equal(sendFieldOrder(b,0,[0,2],goal),1)
  assert.equal(units[2].group,0)
  g.asCaptain(1,()=>{
    assert.equal(sendFieldOrder(b,0,[0],goal),'empty')
    assert.equal(sendFieldOrder(b,0,[2],goal),2)
    b.recall(0)
  })
  assert.equal(units[0].group,1)
  assert.equal(units[2].group,0)
})

test('an enemy outside the defended area does not pull a guest shield line out of Hold',()=>{
  const {g,b,p,step,own,j,order}=expedition()
  g.asCaptain(1,()=>j.join({x:p.x+70,y:p.y+40},'shield'))
  order(1,'hold')
  const post={x:p.x,y:p.y}
  p.y+=420
  b.wild.roamer('invader',{x:post.x+210,y:post.y+30},900)
  step(156)
  assert.equal(own(1).length,3)
  for(const u of own(1))assert.ok(dist2(u,post)<100**2)
})

test('national garrisons answer only the calling captain, even when both summon them',()=>{
  const {g,j,army,units,h,p}=expedition()
  j.founded=true
  p.y+=500
  army.post(units[0],-1)
  army.post(units[2],-1)
  army.refresh()
  assert.deepEqual(army.view!.homeSlots,[0])
  g.asCaptain(1,()=>{
    assert.deepEqual(army.view!.homeSlots,[2])
    assert.ok(army.order({action:'all'}))
  })
  assert.ok(army.stationed(units[0]))
  assert.ok(!army.stationed(units[2]))
  assert.ok(army.order({action:'all'}))
  assert.ok(!army.stationed(units[0]))
  assert.ok(army.order({action:'home'}))
  assert.ok(army.stationed(units[0]))
  assert.ok(!army.stationed(units[2]))
  assert.equal(g.armyLeader(0,units[2]),p)
  assert.equal(g.armyLeader(0,units[0]),h)
})

test('after founding, a crowded garrison goes home, stays on station during field orders and can be called back',()=>{
  const {g,b,h,army,units,step}=expedition()
  deployTrial(g,'banners')
  const roster=()=>fieldForce(unpackExpedition(pack(g)))
  const slots=army.view!.posts.find(p=>p.town===0)!.slots
  assert.ok(slots.length>=20)
  assert.ok(army.order({action:'all'}))
  for(const [i,slot] of slots.entries())Object.assign(units[slot],{x:h.x+(i%6)*30,y:h.y+Math.floor(i/6)*30})
  step(6)
  const summoned=roster()
  assert.ok(slots.every(s=>summoned.includes(s)))
  assert.ok(army.order({action:'home'}))
  const field=roster()
  assert.ok(!slots.some(s=>field.includes(s)))
  assert.equal(army.tactics.issue({slots:field,tactic:'follow',whole:true}),'tactic')
  const town=b.frontier!.towns[0]
  const before=slots.map(s=>dist2(units[s],town))
  step(114)
  assert.ok(slots.every((s,i)=>dist2(units[s],town)<before[i]))
  assert.ok(slots.every(s=>army.stationed(units[s])))
  assert.equal(army.tactics.issue({slots:slots.slice(0,3),tactic:'follow',whole:false}),'tactic')
  assert.ok(slots.slice(0,3).every(s=>roster().includes(s)))
  assert.ok(slots.slice(3).every(s=>army.stationed(units[s])))
  assert.ok(army.order({action:'all'}))
  const after=roster()
  assert.ok(slots.every(s=>after.includes(s)))
  step(114)
  assert.ok(slots.filter(s=>dist2(units[s],h)<280**2).length>slots.length*.8)
})
