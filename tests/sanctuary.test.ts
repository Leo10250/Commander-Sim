import assert from 'node:assert/strict'
import test from 'node:test'
import {Battle} from '../src/game/battle'
import {defaultPlan} from '../src/game/content'
import {deployTrial} from '../src/game/warTrial'

function ambush(){
  const g=new Battle(40,1,{seed:351,growth:true,adventure:true,plans:[defaultPlan(),defaultPlan()]},true)
  deployTrial(g,'away')
  const b=g.basin!,f=b.frontier!
  assert.ok(b.journey!.founded&&!b.wandering(0))
  assert.ok(b.journey!.patrol.dispatch())
  const soldier=b.units(0).find(u=>u.hp&&u.group&&u.kind==='pike')!
  const wagon=f.wagons.find(w=>w.escort)!,escort=wagon.escort!,dest=f.towns[wagon.to]
  const hunters=b.creatures.filter(m=>m.hp&&escort.hunters.includes(m.id))
  assert.ok(soldier&&hunters.length)
  function arrive(){
    // Skip the journey to isolate the advance guard's contribution. Neither
    // the ruler nor the watch spends time alongside the wagon on the road.
    escort.at-=180
    Object.assign(wagon,{x:dest.x,y:dest.y})
    for(let i=0;i<6;i++)g.advance()
    assert.ok(escort.saved&&!f.wagons.includes(wagon))
    assert.ok(!escort.close&&!escort.guardTicks)
    return !!dest.sanctuary
  }
  return {b,soldier,hunters,escort,arrive}
}

test('After coronation a soldier who clears the assigned hunters earns the wagon a sanctuary',()=>{
  const {b,soldier,hunters,escort,arrive}=ambush()
  for(const m of hunters)b.wild.damage(m,m.hp+500,0,true,false,soldier)
  assert.ok(escort.intercepted)
  assert.equal(arrive(),true)
  assert.ok(escort.helped)
})

test('Fighting another raider nearby earns no credit when someone else kills the wagon hunters',()=>{
  const {b,soldier,hunters,escort,arrive}=ambush()
  const other=b.creatures.find(m=>m.hp&&m.kind===hunters[0].kind&&!escort.hunters.includes(m.id))!
  Object.assign(other,{x:hunters[0].x,y:hunters[0].y})
  b.wild.damage(other,other.hp+500,0,true,false,soldier)
  for(const m of hunters)b.wild.damage(m,m.hp+500,1,true,true)
  assert.ok(!escort.intercepted&&hunters.every(m=>!m.hp))
  assert.equal(arrive(),false)
  assert.ok(!escort.helped)
})
