import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { RoadRecord } from '../src/game/roadRecord'
import type { MemoryReport } from '../src/game/townMemory'
import type { SettlementReport } from '../src/game/settlementTypes'
import { RoadFeed, Spotlight } from '../src/view/roadFeed'

const payment:RoadRecord={id:1,at:50,kind:'escort',name:'Miko',town:2,closed:false,price:6,renown:6,gift:'moth',equipped:true,banked:true}
const promotion:RoadRecord={id:2,at:50,kind:'promotion',rank:1,source:'escort',gain:6}

test('The victory banner retires siege orders without replaying them on load',()=>{
  const feed=new RoadFeed()
  const siege:RoadRecord={id:2,at:60,kind:'siege',state:'sighted'}
  const victory:RoadRecord={id:3,at:70,kind:'victory',town:7,freed:1}
  assert.equal(feed.update(1,60,[payment,siege],false),siege)
  assert.equal(feed.update(1,70,[victory],true),undefined)
  assert.equal(feed.update(1,340,[],false),payment)
  assert.deepEqual(feed.entries,[payment,siege,victory])
  const resumed=new RoadFeed()
  resumed.restore({...feed,pending:[victory,siege,payment]})
  assert.equal(resumed.update(1,350,[],false),payment)
  assert.deepEqual(resumed.entries,feed.entries)
})

const story=(id:number,event:MemoryReport['event']):RoadRecord=>({
  id,at:id*60,kind:'memory',town:1,name:'Mira',founder:'Aldric',population:21,event
})

const local=(id:number,event:'started'|'opened'|'served'|'return',town=0):RoadRecord=>({
  id,at:id*60,kind:'settlement',town,event,work:'watch',reason:{why:'defenses',count:2},
  lead:{name:'Ilya',craft:'watch'},uses:event==='served'||event==='return'?1:0,
})

function pupil(id:number,event:'lesson'|'inherited'|'legacy'|'home',gift?:SettlementReport['gift']):RoadRecord{
  const reason={why:'refugees' as const,count:3,from:1}
  const mentor=gift?'Mara':'Ilya',uses=event==='legacy'||event==='home'?24:0
  return {id,at:id*60,kind:'settlement',town:0,event,work:'watch',gift,lead:{name:mentor,craft:'watch'},reason,uses,
    line:{mentor,heir:{name:gift?'Nessa':'Oona',craft:'refuge'},reason,seconds:event==='lesson'?0:180,
      total:180,start:1,inherited:event==='lesson'?undefined:id*60,generation:1,uses}}
}
function yard(id:number,event:'recalled'|'return'):RoadRecord{
  return {id,at:id*60,kind:'steward',event,town:0,name:'Mara',gift:'volley',stage:2,apprentice:'Nessa',
    after:{at:id*60,rank:1,stage:2,residents:5,prosperity:100,population:18,trained:1,healed:0,damage:0,defenses:0,guards:3}}
}

test('The Gate Watch and the Archery Yard keep distinct pupils when an alert covers both handovers',()=>{
  const feed=new RoadFeed(),localLesson=pupil(1,'lesson'),yardLesson=pupil(2,'lesson','volley')
  const handoff=pupil(3,'inherited'),hall=pupil(4,'inherited','volley')
  const first=pupil(5,'legacy'),back=pupil(6,'home')
  feed.update(1,120,[localLesson,yardLesson],true)
  feed.update(1,300,[handoff,hall,first],true)
  assert.equal(feed.update(1,360,[back],false),back)
  assert.equal(feed.update(1,850,[],false),hall)
  assert.equal(feed.update(1,1340,[],false),undefined)
  assert.deepEqual(feed.entries,[localLesson,yardLesson,handoff,hall,first,back])
})

test('The first independent contribution gets a readable window. A covered recall cancels the obsolete lesson.',()=>{
  const feed=new RoadFeed(),first=pupil(1,'legacy'),lesson=pupil(2,'lesson','volley'),recalled=yard(3,'recalled')
  assert.equal(feed.update(1,60,[first],false),first)
  assert.equal(feed.update(1,530,[],false),first)
  assert.equal(feed.update(1,550,[lesson],true),undefined)
  assert.equal(feed.update(1,590,[recalled],false),recalled)
  assert.equal(feed.update(1,970,[],false),first)
  assert.equal(feed.update(1,1460,[],false),undefined)
  assert.deepEqual(feed.entries,[first,lesson,recalled])
})

test('The hall homecoming takes the place of the same captain’s routine return in either order',()=>{
  for(const first of [true,false]){
    const feed=new RoadFeed(),captain=yard(first?1:2,'return'),home=pupil(first?2:1,'home','volley')
    const both=first?[captain,home]:[home,captain]
    assert.equal(feed.update(1,120,both,false),home)
    assert.equal(feed.update(1,610,[],false),undefined)
    assert.deepEqual(feed.entries,both)
  }
})

test('Local news preserves each town’s work and gives a returning player only the latest account',()=>{
  const feed=new RoadFeed()
  const start=local(2,'started'),second=local(3,'started',2),opened=local(4,'opened')
  const used=local(5,'served'),back=local(6,'return'),other=local(7,'opened',2)
  assert.equal(feed.update(1,180,[payment,start,second],false),payment)
  assert.equal(feed.routine,second)
  assert.equal(feed.update(1,360,[opened,used,back],true),undefined)
  assert.equal(feed.update(1,420,[other],false),payment)
  assert.equal(feed.routine,undefined)
  assert.equal(feed.update(1,790,[],false),back)
  assert.equal(feed.update(1,1260,[],false),back)
  assert.equal(feed.update(1,1280,[],false),other)
  assert.equal(feed.update(1,1770,[],false),undefined)
  assert.deepEqual(feed.entries,[payment,start,second,opened,used,back,other])
})

test('Local services stay quiet. A lost town keeps its journal entry without a stale construction notice',()=>{
  const feed=new RoadFeed()
  const used=local(1,'served'),start=local(2,'started',1)
  const lost:RoadRecord={kind:'territory',flag:'rival',home:true,town:1,id:3,at:180}
  assert.equal(feed.update(1,60,[used],false),undefined)
  assert.equal(feed.routine,used)
  assert.equal(feed.update(1,120,[start],true),undefined)
  assert.equal(feed.update(1,180,[lost],false),lost)
  assert.equal(feed.update(1,750,[],false),undefined)
  assert.deepEqual(feed.entries,[used,start,lost])
})

test('Ashwick’s handover replaces the lesson during a warning and a homecoming summarizes the trip once',()=>{
  const feed=new RoadFeed()
  const earned=story(1,'successor'),left=story(2,'independent'),built=story(3,'homes'),back=story(4,'return')
  assert.equal(feed.update(1,120,[earned,left],true),undefined)
  assert.equal(feed.update(1,180,[],false),left)
  assert.equal(feed.update(1,200,[built],true),undefined)
  assert.equal(feed.update(1,240,[back],false),back)
  assert.equal(feed.update(1,660,[],false),back)
  assert.equal(feed.update(1,730,[],false),undefined)
  assert.deepEqual(feed.entries,[earned,left,built,back])
})

test('A concluded medicine trip cancels its stale departure, and regular deliveries stay in history',()=>{
  const feed=new RoadFeed()
  const out=story(1,'sent'),home=story(2,'delivered'),second=story(3,'sent'),again=story(4,'delivered')
  assert.equal(feed.update(1,120,[out,home],false),home)
  assert.equal(feed.update(1,720,[second,again],false),undefined)
  assert.equal(feed.routine,again)
  assert.deepEqual(feed.entries,[out,home,second,again])
})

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

test('Changing the same town twice replaces its pending notice, preserving both choices in the diary',()=>{
  const feed=new RoadFeed()
  const first:RoadRecord={id:1,at:100,kind:'lesson',step:'switched',town:2,role:'ironwolf',previous:'blink',craft:'wolf'}
  const other:RoadRecord={...first,id:2,at:120,town:1}
  const last:RoadRecord={...first,id:3,at:135,role:'ironwing',previous:'ironwolf',craft:'dragon'}
  assert.equal(feed.update(1,100,[first],false),first)
  assert.equal(feed.update(1,140,[first,other,last],false),last)
  assert.equal(feed.update(1,380,[],false),other)
  assert.equal(feed.update(1,620,[],false),undefined)
  assert.deepEqual(feed.entries,[first,other,last])
})

test('Restoring an old feed drops obsolete routes without losing escorts or apprenticeships',()=>{
  const feed=new RoadFeed(),lesson=pupil(3,'lesson')
  const teacher={id:4,at:200,kind:'teacher',town:2,wagon:3}
  const old={id:5,at:220,kind:'lesson',step:'ready',town:2}
  const changed={id:6,at:240,kind:'changed',hireIssue:'teacher'}
  const switched:RoadRecord={id:7,at:260,kind:'lesson',step:'switched',town:2,role:'ironwolf',previous:'blink',craft:'wolf'}
  feed.restore({round:1,tick:280,remaining:50,last:7,teachers:new Set([3]),routine:old,
    entries:[payment,lesson,teacher,old,changed,switched],pending:[teacher,payment,old,changed,switched]})
  assert.deepEqual(feed.entries,[payment,lesson,switched])
  assert.equal(feed.routine,undefined)
  assert.ok(!('teachers' in feed))
  assert.equal(feed.update(1,290,[],false),payment)
  assert.equal(feed.update(1,651,[],false),switched)
})

test('Restored iron wagons stay separate from friendly caravans in the diary and both HUD queues',()=>{
  const feed=new RoadFeed()
  const iron={id:1,at:60,kind:'convoy',town:3,to:4,event:'sighted',iron:3}
  const friendly={id:2,at:80,kind:'convoy',town:3,from:0,state:'guard',cargo:'steel'}
  feed.restore({round:1,tick:80,last:2,remaining:120,entries:[iron,friendly],pending:[{...iron}],
    side:[{...iron}],routine:friendly})
  assert.deepEqual(feed.entries.map(e=>e.kind),['ironConvoy','convoy'])
  assert.equal(feed.dispatch?.kind,'ironConvoy')
  assert.equal(feed.update(1,81,[],false)?.kind,'ironConvoy')
  assert.equal(feed.routine?.kind,'convoy')
  feed.restore({round:1,tick:80,last:2,entries:[friendly],pending:[]})
  assert.equal(feed.dispatch,undefined)
  assert.equal(feed.routine,undefined)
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
