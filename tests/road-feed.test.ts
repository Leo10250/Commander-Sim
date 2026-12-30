import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { RoadRecord } from '../src/game/roadRecord'
import { RoadFeed, Spotlight } from '../src/view/roadFeed'

const payment:RoadRecord={id:1,at:50,kind:'escort',name:'Miko',town:2,closed:false,price:6,renown:6,gift:'moth',equipped:true,banked:true}
const promotion:RoadRecord={id:2,at:50,kind:'promotion',rank:1,source:'escort',gain:6}

test('Each invasion phase gets six seconds of visible time even with an overlapping danger cue',()=>{
  const alert=new Spotlight()
  assert.equal(alert.update(1,0,'',false),false)
  assert.equal(alert.update(1,10,'muster',false),true)
  assert.equal(alert.update(1,370,'muster',false),false)
  assert.equal(alert.update(1,375,'march',true),true)
  assert.equal(alert.update(1,900,'march',false),true)
  assert.equal(alert.update(1,1259,'march',false),true)
  assert.equal(alert.update(1,1260,'march',false),false)
  assert.equal(alert.update(1,1300,'battle',false),true)
  assert.equal(alert.update(1,1360,'',false),false)
})

test('Live invasion results go to history once and let pending rewards resume',()=>{
  const held:RoadRecord={kind:'front',town:2,foe:'rival',state:'held',id:2,at:65}
  const lost:RoadRecord={kind:'territory',town:2,flag:'rival',home:true,id:2,at:65}
  for(const result of [held,lost]){
    const feed=new RoadFeed()
    const invasion={town:2,start:120,count:15,since:65,ready:40}
    feed.update(1,50,[payment],false)
    assert.equal(feed.update(1,65,[result],true,undefined,
      {...invasion,stage:result===held?'repelled':'captured'}),undefined)
    assert.equal(feed.update(1,480,[result],false),payment)
    assert.deepEqual(feed.entries,[payment,result])
  }
})

test('Coronation takes the stage immediately, then the live horn result replaces the prompt without losing rewards',()=>{
  const feed=new RoadFeed()
  const arrived:RoadRecord={id:2,at:55,kind:'envoy',from:1,town:0,state:'arrived'}
  const crown:RoadRecord={id:3,at:80,kind:'founded',town:0,oath:'orcHunter',recruit:'orcHunter'}
  const mark:RoadRecord={id:4,at:285,kind:'pursuit',state:'marked',hunters:1}
  const kill:RoadRecord={...mark,id:5,at:315,state:'slain'}
  assert.equal(feed.update(1,55,[payment,arrived],false),payment)
  assert.equal(feed.update(1,80,[crown],false),crown)
  assert.equal(feed.update(1,285,[mark],false),mark)
  assert.equal(feed.update(1,315,[kill],false),kill)
  assert.equal(feed.update(1,600,[],false),payment)
  assert.deepEqual(feed.entries,[payment,arrived,crown,mark,kill])
})

test('A siege warning interrupted by another front never gives stale orders when sight or shield changes',()=>{
  const breach:RoadRecord={id:2,at:55,kind:'siege',state:'breached'}
  for(const exposed of [undefined,false]){
    const feed=new RoadFeed()
    assert.equal(feed.update(1,55,[payment,breach],false,true),breach)
    feed.update(1,60,[],true,true)
    assert.equal(feed.update(1,125,[],false,exposed),payment)
    assert.deepEqual(feed.entries,[payment,breach])
  }
})

test('A warning just before a reward expires still leaves two seconds to read it afterward',()=>{
  const feed=new RoadFeed()
  feed.update(1,50,[payment],false)
  feed.update(1,409,[],false)
  feed.update(1,410,[],true)
  assert.equal(feed.update(1,750,[],false),payment)
  assert.equal(feed.update(1,870,[],false),payment)
  assert.equal(feed.update(1,890,[],false),undefined)
})

test('One tick can deliver two rewards. An urgent warning suspends the active reward, and history survives skipped frames.',()=>{
  const feed=new RoadFeed(), both=[payment,promotion]
  assert.equal(feed.update(1,50,both,false),payment)
  assert.equal(feed.update(1,60,both,false),payment)
  assert.equal(feed.update(1,65,both,true),undefined)
  assert.equal(feed.update(1,600,both,true),undefined)
  assert.equal(feed.update(1,615,[promotion],false),payment)
  assert.equal(feed.update(1,925,[promotion],false),payment)
  assert.equal(feed.update(1,970,[promotion],false),promotion)
  assert.equal(feed.update(1,1250,[],false),undefined)
  assert.deepEqual(feed.entries,both)
})

test('Routine entries never overwrite a pending reward. A new game starts empty.',()=>{
  const feed=new RoadFeed(), volunteer:RoadRecord={id:3,at:70,kind:'volunteer',town:2,role:'shield',squad:0}
  assert.equal(feed.update(1,70,[payment,promotion,volunteer],true),undefined)
  assert.equal(feed.routine,volunteer)
  assert.equal(feed.update(1,1300,[volunteer],false),payment)
  assert.equal(feed.entries.length,3)
  assert.equal(feed.update(2,1,[],false),undefined)
  assert.equal(feed.entries.length,0)
  assert.equal(feed.routine,undefined)
})

test('A teacher sent ahead replaces her following notice, while the diary keeps both orders',()=>{
  const feed=new RoadFeed()
  const guide:RoadRecord={id:1,at:100,kind:'teacher',town:2,craft:'dragon',name:'Suri',wagon:3,guiding:true}
  const ambient:RoadRecord={id:2,at:120,kind:'lesson',town:1,role:'mercy',craft:'spirit',step:'ready'}
  const sent:RoadRecord={...guide,id:3,at:135,guiding:false}
  assert.equal(feed.update(1,100,[guide],false),guide)
  assert.equal(feed.update(1,140,[guide,ambient,sent],false),sent)
  assert.equal(feed.routine,ambient)
  assert.deepEqual(feed.entries,[guide,ambient,sent])
})

test('After founding, recent levies group by training town and retain each destination',()=>{
  const feed=new RoadFeed()
  const guard:RoadRecord={id:1,at:50,kind:'levy',town:1,role:'pike',squad:2}
  const other:RoadRecord={...guard,id:2,at:75,town:4}
  const medic:RoadRecord={id:3,at:100,kind:'hire',auto:true,town:1,role:'mercy',squad:0}
  assert.equal(feed.update(1,110,[guard,other,medic],false),undefined)
  assert.deepEqual(feed.levies,[guard,medic])
  assert.deepEqual(feed.entries,[guard,other,medic])
})
