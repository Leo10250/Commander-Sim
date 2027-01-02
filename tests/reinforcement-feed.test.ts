import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { ArmySupport, Company } from '../src/game/bannerRules'
import type { RoadRecord } from '../src/game/roadRecord'
import { RoadFeed } from '../src/view/roadFeed'
import { companyCenter } from '../src/view/reinforcementMap'

type Event=Extract<RoadRecord,{kind:'reinforce'}>
const event=(id:number,state:Event['state'],town=1):Event=>({
  kind:'reinforce',id,at:id*60,state,town,count:3,units:{archer:2,healer:1}
})

test('Road closures interrupt the march. A patrol replaces the warning, then gives way to the outcome',()=>{
  const feed=new RoadFeed()
  const march=event(1,'march'),block=event(2,'blocked',2),patrol=event(3,'patrol',2),clear=event(4,'clear',2)
  assert.equal(feed.update(1,60,[march],false),march)
  assert.equal(feed.update(1,120,[march,block],false),block)
  assert.equal(feed.update(1,180,[patrol],false),patrol)
  assert.equal(feed.update(1,240,[clear],false),clear)
  assert.equal(feed.update(1,500,[],false),march)
  assert.deepEqual(feed.entries,[march,block,patrol,clear])
})

test('Arrivals replace obsolete departures. Repeat groups are quiet until the first field treatment',()=>{
  const feed=new RoadFeed()
  const march=event(1,'march'),joined=event(2,'joined')
  const more=event(3,'march'),another=event(4,'joined')
  const treated={...event(5,'joined'),medicine:true,healed:41}
  assert.equal(feed.update(1,60,[march],true),undefined)
  assert.equal(feed.update(1,120,[joined],false),joined)
  assert.equal(feed.update(1,180,[more],false),joined)
  assert.equal(feed.routine,more)
  assert.equal(feed.update(1,240,[another],false),joined)
  assert.equal(feed.routine,another)
  assert.equal(feed.update(1,380,[treated],false),treated)
  assert.deepEqual(feed.entries,[march,joined,more,another,treated])
})

test('Sending the troops home while the screen is covered retires stale route advice',()=>{
  const feed=new RoadFeed(),home:ArmySupport={columns:[],blocks:[]}
  feed.update(1,180,[event(1,'march'),event(2,'blocked',3)],true)
  assert.equal(feed.update(1,240,[],false,undefined,undefined,home),undefined)
  assert.equal(feed.entries.length,2)
})

test('Camp replacements cannot hide another town’s first contribution or flood a mass call',()=>{
  const feed=new RoadFeed(),camp=event(1,'joined',-1),first=event(2,'joined',0),next=event(3,'joined',1)
  assert.equal(feed.update(1,60,[camp],false),undefined)
  assert.equal(feed.update(1,120,[first],false),first)
  assert.equal(feed.update(1,180,[next],false),first)
  assert.equal(feed.routine,next)
  assert.equal(feed.update(1,390,[],false),undefined)
  const more=event(4,'joined',1)
  assert.equal(feed.update(1,430,[more],false),more)
  assert.deepEqual(feed.entries,[camp,first,next,more])
})

test('The field marker follows the displayed soldiers rather than the older route position',()=>{
  const units=[{x:65,y:30,hp:10},{x:0,y:0,hp:0},{x:85,y:50,hp:15}]
  const c:Company={town:1,count:2,slots:[0,1,2],units:{archer:2},eta:14,x:20,y:0}
  assert.deepEqual(companyCenter(units,c),{x:75,y:40})
  units[0].x+=1
  assert.deepEqual(companyCenter(units,c),{x:75.5,y:40})
  units[0].hp=units[2].hp=0
  assert.equal(companyCenter(units,c),undefined)
})
