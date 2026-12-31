import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { sendFieldOrder } from '../src/game/fieldCommand'
import { dist2 } from '../src/game/model'
import { deployTrial } from '../src/game/warTrial'
import { pack, unpackSolo } from '../src/game/wire'

function campaign(){
  const g=new Battle(40,1,{seed:351,growth:true,adventure:true,opening:true,staged:true,plans:[defaultPlan(),defaultPlan()]},true)
  const b=g.basin!,army=b.journey!.banners!
  assert.equal(army.view,undefined)
  deployTrial(g,'banners')
  return {g,b,army,troops:b.units(0),h:g.heroes[0]}
}

test('A call changes orders on living soldiers. They march to join and receive orders back home',()=>{
  const {g,army,troops,h}=campaign()
  const ready=army.available, party=army.party, guard=army.posts.reduce((n,p)=>n+p.guards,0)
  const snapshot=()=>troops.filter(u=>u.hp).map(u=>[u.serial,u.x,u.y,u.hp])
  const before=snapshot()
  assert.ok(ready>=100 && party<10 && guard>0)
  assert.ok(army.order({action:'call'}))
  assert.deepEqual(snapshot(),before)
  assert.equal(army.marching,ready)
  assert.equal(army.joined,0)
  assert.equal(army.posts.reduce((n,p)=>n+p.stationed,0),guard)
  const view=unpackSolo(pack(g)).basin!.journey!.banners!
  assert.equal(view.marching,ready)
  assert.equal(view.party,party)
  const rider=troops[army.posts.find(p=>p.captain)!.captainSlot!]
  const distance=dist2(h,rider)
  for(let i=0;i<240;i++){g.advance();g.fx.length=0}
  assert.ok(dist2(h,rider)<distance)
  assert.ok(army.joined>0 && army.marching>0)
  const mid=snapshot()
  assert.ok(army.order({action:'home'}))
  assert.equal(army.active,false)
  assert.deepEqual(snapshot(),mid)
  assert.ok(army.target(rider))
  assert.ok(army.posts.some(p=>p.returning?.count))
})

test('Independent orders survive a normal call. Bring everyone recalls squads, empties posts and includes new guards',()=>{
  const {b,army,troops,h}=campaign()
  const watch=army.posts.find(p=>p.town===1)!
  const chosen=watch.slots.slice(0,3)
  assert.equal(sendFieldOrder(b,0,chosen,{x:h.x,y:h.y,mission:'guard',site:-1,post:-1}),1)
  army.order({action:'call',town:1})
  assert.ok(chosen.every(i=>troops[i].group===1&&!army.target(troops[i])))
  assert.ok(army.posts.every(p=>p.town===1||!p.marching))
  army.order({action:'home'})
  assert.ok(b.teams[0].squads[0])
  army.order({action:'all'})
  assert.ok(!b.teams[0].squads.some(Boolean))
  assert.ok(army.posts.every(p=>!p.stationed))
  assert.ok(army.joined+army.marching+army.party>=140)
  assert.ok(b.journey!.join(watch.center,'shield'))
  const recruit=troops[b.teams[0].muster!.entered-1]
  army.post(recruit,1)
  army.refresh()
  assert.deepEqual(army.target(recruit),{x:h.x,y:h.y})
  army.order({action:'home'})
  assert.ok(army.posts.every(p=>p.stationed>0))
  assert.equal(army.all,false)
})

test('A flag can be moved and released without taking the guards. A lost town returns its captain and rehomes survivors',()=>{
  const {army,b,troops,h}=campaign()
  const red=army.posts.find(p=>p.town===0)!
  const captain=red.captainSlot!
  assert.equal(red.captain,'Mara')
  assert.equal(army.order({action:'captain',town:0,slot:red.slots.find(i=>i!==captain)!}),false)
  assert.equal(army.order({action:'rally',point:{x:-1,y:0}}),false)
  assert.ok(army.order({action:'rally',point:{x:h.x,y:h.y}}))
  const guard=army.posts.find(p=>p.town===0)!.stationed
  assert.ok(guard>0)
  assert.ok(army.order({action:'rally',point:{...red.center}}))
  assert.equal(army.posts.find(p=>p.town===0)!.stationed,guard)
  army.lead()
  assert.equal(army.rally,undefined)
  assert.equal(army.active,true)
  army.order({action:'home'})
  const survivor=troops[red.slots.find(i=>i!==captain)!]
  b.frontier!.towns[0].owner=1
  army.refresh()
  assert.ok(!army.posts.some(p=>p.town===0))
  assert.ok(!army.posted(troops[captain]))
  assert.ok(army.posted(survivor))
  assert.equal(army.order({action:'call',town:0}),false)
  survivor.serial++
  army.refresh()
  assert.equal(army.posted(survivor),false)
})
