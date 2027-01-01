import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan,kindIndex } from '../src/game/content'
import { traditions } from '../src/game/founding'
import type { Side } from '../src/game/model'
import type { RoadRecord } from '../src/game/roadRecord'
import { pack,unpackExpedition,unpackSolo } from '../src/game/wire'
import { coronationChecklist,coronationProgress } from '../src/view/coronation'
import { RoadFeed } from '../src/view/roadFeed'
import { language,zh } from '../src/i18n'
import { notice } from '../src/view/roadReports'
import { deedText } from '../src/view/foundingText'
import { kingdom,TrailTracker } from '../src/view/trails'

function world(expedition=false,kingdoms?:'peace'|'war') {
  const g=new Battle(40,1,{seed:351,growth:true,adventure:true,opening:true,expedition:expedition||undefined,kingdoms,
    plans:[defaultPlan(),defaultPlan()]},true)
  const b=g.basin!,j=b.journey!,towns=b.frontier!.towns
  for(let i=0;i<6;i++)g.advance()
  const frame=(id:Side=0)=>g.asCaptain(id,()=>expedition?unpackExpedition(pack(g)):unpackSolo(pack(g)))
  const move=(id:Side,index:number)=>{
    const t=towns[index]
    Object.assign(g.captain(id),{x:t.x,y:t.y})
    if(t.wild>=0)b.wilderness[t.wild].guards=0
    b.creatures=b.creatures.filter(m=>Math.hypot(m.x-t.x,m.y-t.y)>350)
  }
  return {g,j,frame,move,towns}
}

test('A pledge is not an oath. Two towns still require the opening defense and a live envoy.',()=>{
  const {frame}=world(),f=frame(),j=f.basin!.journey!,towns=f.basin!.frontier!.towns
  const progress=()=>coronationProgress(j).stages.map(s=>s.done)
  assert.match(coronationChecklist(j),/No renown or deed requirement/)
  assert.deepEqual(progress(),[false,false,false,false,false])
  j.pledged=[0,1]
  towns[0].owner=towns[1].owner=0
  j.seat=j.opening!.town=0
  assert.deepEqual(progress(),[true,false,true,false,false])
  assert.equal(kingdom(f).action,'build')
  j.opening!.result='saved'
  j.envoy={from:1,arrived:false,x:towns[1].x,y:towns[1].y}
  j.founding!.progress=.43
  assert.match(coronationChecklist(j),/43%/)
  j.founding!.blocked='road'
  assert.equal(kingdom(f).place,j.envoy)
  j.envoy.arrived=true
  j.founding!.blocked='danger'
  assert.equal(kingdom(f).urgent,true)
  assert.deepEqual(progress(),[true,true,true,true,false])
  j.pledged=[0]
  j.founding!.blocked='occupied'
  delete j.envoy
  assert.deepEqual(progress(),[true,true,false,false,false])
})

test('The shared campaign records the same pledge and defense requirement for both partners',()=>{
  const {g,move,frame,j,towns}=world(true)
  move(1,1)
  g.asCaptain(1,()=>{
    j.win(towns[1])
    assert.equal(j.found(-1),true)
  })
  for(let i=0;i<6;i++)g.advance()
  for(const id of [0,1] as const){
    const f=frame(id),view=f.basin!.journey!
    assert.match(coronationProgress(view).title,/1\/5/)
    assert.equal(kingdom(f).action,'build')
    assert.equal(kingdom(f).place,f.basin!.frontier!.towns[1])
  }
})

for(const mode of ['peace','war'] as const)test(mode+' crowns only the captain who holds two flags, without waiting for a raid',()=>{
  const {g,move,frame,j}=world(true,mode)
  const tracker=new TrailTracker()
  for(const town of [12,3]){
    move(1,town)
    const before=frame(1)
    assert.equal(kingdom(before).place,before.basin!.frontier!.towns[town])
    g.asCaptain(1,()=>assert.ok(j.found(-1)))
  }
  const host=frame(),guest=frame(1)
  assert.match(coronationProgress(host.basin!.journey!).title,/0\/3/)
  assert.match(coronationProgress(guest.basin!.journey!).title,/2\/3/)
  assert.doesNotMatch(coronationChecklist(guest.basin!.journey!),/Build|Envoy/)
  assert.doesNotMatch(deedText('pike',true,'',true),/Defended/)
  assert.doesNotMatch(deedText('healer',true,'Ashwick',true),/Saved/)
  tracker.update(guest)
  assert.equal(tracker.tracked?.action,'council')
  assert.equal(tracker.pages(guest)[0].place,guest.basin!.frontier!.towns[12])
  move(1,12)
  assert.match(kingdom(frame(1)).hint,/Convene/)
  const occupied=frame(1)
  occupied.heroes[0].slot=1
  occupied.basin!.journey!.ready=false
  assert.match(kingdom(occupied).hint,/on foot/)
  const claim=guest.basin!.journey!.reports!.findLast(e=>e.kind==='pledge')!
  assert.match(notice(guest,claim).extra!,/capital square/)
  assert.doesNotMatch(notice(guest,claim).extra!,/envoy|defense/)
  g.asCaptain(1,()=>assert.ok(j.found(kindIndex[traditions(j.founding!)[0]])))
  assert.match(coronationProgress(frame(1).basin!.journey!).title,/3\/3/)
  assert.equal(frame().basin!.journey!.founded,false)
})

test('A raid outcome takes the field once after a warning, while both awards remain in history',()=>{
  const feed=new RoadFeed()
  const gear:RoadRecord={id:1,at:10,kind:'gear',items:['moth'],stored:true}
  const points:RoadRecord={id:2,at:20,kind:'defenseReward',town:1,points:10}
  const held:RoadRecord={id:3,at:26,kind:'defense',town:1,result:'saved',project:'tower',contribution:5}
  assert.equal(feed.update(1,10,[gear],false),gear)
  assert.equal(feed.update(1,20,[points],true),undefined)
  assert.equal(feed.update(1,26,[held],false),held)
  assert.equal(feed.update(1,400,[],false),gear)
  assert.deepEqual(feed.entries,[gear,points,held])
  assert.equal(feed.update(2,20,[points],false),points)
})

test('Chinese progress and receipts name the actual result, including a full army',t=>{
  const {frame}=world()
  const f=frame(),j=f.basin!.journey!,previous=zh
  Object.defineProperty(globalThis,'document',{value:{documentElement:{}},configurable:true})
  t.after(()=>{language(previous);Reflect.deleteProperty(globalThis,'document')})
  language(true)
  assert.match(coronationChecklist(j),/加冕之路 · 0\/5/)
  assert.match(coronationChecklist(j),/无需声望或功绩/)
  const report=notice(f,{id:1,at:6,kind:'defense',town:1,result:'saved',project:'tower',contribution:4})
  assert.match(report.title,/守城成功/)
  assert.match(report.extra!,/射击次数 × 4/)
  assert.doesNotMatch(report.detail,/加入|功绩/)
  const award=notice(f,{id:2,at:12,kind:'defenseReward',town:1,points:8})
  assert.match(award.title,/成功保卫/)
  assert.match(award.detail,/文明点 \+8/)
  const full=notice(f,{id:3,at:18,kind:'founded',town:1,oath:'healer'})
  assert.match(full.detail,/军队已满/)
  assert.match(full.extra!,/号角已满/)
  assert.doesNotMatch(full.detail,/加入/)
})
