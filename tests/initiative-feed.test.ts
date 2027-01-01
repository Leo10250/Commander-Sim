import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Frame } from '../src/game/model'
import type { RoadRecord } from '../src/game/roadRecord'
import { captainAlarm, RoadFeed } from '../src/view/roadFeed'
import { initiativeNotice } from '../src/view/initiativeText'

const sent:Extract<RoadRecord,{kind:'initiative'}>={
  kind:'initiative',event:'sent',name:'Aldric',role:'knight',side:0,town:0,home:1,
  id:1,at:50,sent:16,left:16,foes:21,eta:19,crisis:'town'
}

test('Dispatch and result run beside the siege, danger ends immediately, and the journal keeps every step',()=>{
  const feed=new RoadFeed()
  const contact={...sent,id:2,at:160,event:'contact'} as const
  const danger={...sent,id:3,at:240,event:'danger',left:8} as const
  const result={...sent,id:4,at:300,event:'held',left:7} as const
  const held={kind:'front',state:'held',foe:'orc',id:5,at:300,town:0} as const
  assert.equal(feed.update(1,50,[sent],true),undefined)
  assert.equal(feed.dispatch,sent)
  const alerts=[sent,contact,danger]
  assert.equal(feed.update(1,240,alerts,true),undefined)
  assert.equal(feed.dispatch,undefined)
  assert.equal(captainAlarm(241,alerts),danger)
  assert.equal(captainAlarm(600,alerts),undefined)
  const all=[...alerts,result,held]
  assert.equal(captainAlarm(300,all),undefined)
  assert.equal(feed.update(1,300,all,false),undefined)
  assert.equal(feed.dispatch,result)
  assert.equal(feed.update(1,660,all,false),undefined)
  assert.equal(feed.dispatch,undefined)
  assert.deepEqual(feed.entries,all)
})

test('Losing sight replaces a sighting without disclosing the rival’s roster or home',()=>{
  const feed=new RoadFeed()
  const sighted={...sent,side:1,home:999,event:'sighted',name:'Rurik'} as const
  const missing={...sighted,id:2,at:60,lastSeenAt:50,event:'missing'} as const
  feed.update(1,50,[sighted],false)
  feed.update(1,60,[sighted,missing],false)
  assert.equal(feed.dispatch,missing)
  const f={tick:350,basin:{frontier:{towns:[{id:0}]}}} as Frame
  const note=initiativeNotice(f,missing)
  assert.match(note.title,/Rurik/)
  assert.match(note.detail,/5/)
  assert.doesNotMatch(JSON.stringify(note),/16|21|19/)
  feed.update(2,1,[],false)
  assert.equal(feed.dispatch,undefined)
})

test('A captain wounded just before victory gets one updated dispatch, without a second toast',()=>{
  const feed=new RoadFeed()
  const wounded={...sent,id:2,at:300,event:'wounded',left:11} as const
  const held={kind:'front',state:'held',foe:'orc',id:3,at:360,town:0} as const
  feed.update(1,300,[sent,wounded],false)
  assert.equal(feed.consequence(wounded),undefined)
  assert.equal(feed.update(1,360,[sent,wounded,held],false),undefined)
  assert.equal(feed.dispatch,wounded)
  assert.equal(feed.consequence(wounded),'held')
})

test('Reassigned soldiers count as survivors but do not return to their post',()=>{
  const f={tick:350,basin:{frontier:{towns:[{id:0},{id:1}]}}} as Frame
  const report=initiativeNotice(f,{...sent,event:'recalled',left:14,reassigned:3})
  assert.deepEqual(report.detail.match(/\d+/g),['2','11','3'])
})
