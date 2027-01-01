import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { estateOrder, strikeResource } from '../src/game/estates'
import { pack, unpackExpedition, unpackSolo } from '../src/game/wire'
import { rewardChanges } from '../src/view/rewardChanges'
import { peopleOrder } from '../src/game/people'
import { adults } from '../src/game/peopleRules'
import { goodName } from '../src/view/wealthNames'
import { RoadFeed } from '../src/view/roadFeed'
import { say } from '../src/i18n'

function game(coop=false){
  const g=new Battle(40,1,{
    seed:351,adventure:true,growth:true,opening:true,plans:[defaultPlan(),defaultPlan()],
    ...(coop?{expedition:true,kingdoms:'peace' as const}:{})
  },true)
  for(let i=0;i<6;i++)g.advance()
  const b=g.basin!, j=b.journey!
  return {g,b,j,frame:()=>coop?unpackExpedition(pack(g)):unpackSolo(pack(g))}
}

test('First harvest, repeated same-tick frames and large stacks use the actual quantity',()=>{
  const {g,b,j,frame}=game()
  const first=frame()
  strikeResource(b,'tree',1,g.heroes[0])
  const next=frame()
  assert.deepEqual(rewardChanges(first,next,0),[{source:say('Gathered','采集'),label:say('Heartwood','心木'),amount:1}])
  assert.deepEqual(rewardChanges(next,frame(),0),[])
  for(let i=0;i<12;i++)strikeResource(b,'tree',1,g.heroes[0])
  assert.equal(j.opening!.estate!.pack.timber,13)
  assert.deepEqual(rewardChanges(next,frame(),0).map(e=>e.amount),[12])
  const feed=new RoadFeed()
  feed.update(g.round,g.tick,j.reports,false)
  assert.equal(feed.entries.length,j.reports.length)
  const last=feed.entries.at(-1)
  assert.ok(last?.kind==='forage'&&!last.full&&last.count===13)
  assert.notEqual(feed.routine?.kind,'forage')
})

test('A market purchase reports the paid price and received goods once. Transfer shows both ends.',()=>{
  const {g,b,j,frame}=game()
  const town=b.frontier!.towns[0]
  Object.assign(g.heroes[0],{x:town.x,y:town.y})
  b.survey[0].refresh(b,0)
  for(const m of b.wild.militia(town.wild))b.wild.damage(m,3000,0,true,true)
  j.win(town)
  assert.ok(j.found())
  for(let i=0;i<18;i++)g.advance()
  town.danger=false
  town.orcs=false
  j.wealth.crown.coins=12
  const good='steel'
  const store=j.wealth.stores[0]
  store.stock[good]=3
  const before=frame()
  assert.ok(estateOrder(b,{action:'buy',town:0,good,price:2,serial:0}))
  const after=frame()
  const rows=rewardChanges(before,after,0)
  assert.equal(rows.filter(e=>e.label===say('Coins','金币')).length,1)
  assert.equal(rows.find(e=>e.label===say('Coins','金币'))?.amount,-2)
  assert.deepEqual(rows.filter(e=>e.label===say('Sunsteel','日钢')).map(e=>e.amount),[1,-1])
  assert.ok(estateOrder(b,{action:'deposit',town:0,serial:1}))
  assert.deepEqual(rewardChanges(after,frame(),0).filter(e=>e.label===say('Sunsteel','日钢')).map(e=>e.amount),[-1,1])
  assert.deepEqual(rewardChanges(before,{...after,tick:before.tick+90},0),[])
  assert.deepEqual(rewardChanges(before,{...after,round:before.round+1},0),[])
})

test('A second captain’s soldiers, equipment, points and coins stay on their own screen',()=>{
  const {g,b,j,frame}=game(true)
  const before=frame(),other=g.withPartner(frame)
  const after=g.withPartner(()=>{
    j.wealth.crown.coins+=5
    j.treasures.award('moth',g.heroes[0])
    b.award(0,'capture',50)
    assert.ok(j.join(g.heroes[0],'archer'))
    return frame()
  })
  assert.deepEqual(rewardChanges(before,frame(),0),[])
  const rows=rewardChanges(other,after,0)
  for(const [label,n] of [[say('Coins','金币'),5],[say('Troops','兵力'),1],[say('Jade Moth','流萤玉蛾'),1],
    [say('Civilization points','文明点'),15]] as const)
    assert.equal(rows.find(q=>q.label===label)?.amount,n,label)
})

test('Promotion and earned deeds survive multiple journal records. Normal damage stays quiet.',()=>{
  const {g,b,frame}=game()
  const before=frame()
  g.heroes[0].hp-=20
  assert.deepEqual(rewardChanges(before,frame(),0),[])
  b.deeds!.achieve('roadRescue',1)
  b.deeds!.achieve('tradeRun','0-1')
  const after=frame(),rows=rewardChanges(before,after,0)
  assert.equal(rows.find(q=>q.label===say('Deeds','功绩'))?.amount,2)
  assert.equal(rows.find(q=>q.label===say('Rank','等级'))?.amount,1)
  assert.ok(rows.some(q=>q.label===say('Max HP','生命上限')&&q.amount>0))
  assert.deepEqual(rewardChanges(after,frame(),0),[])
})

test('One paid request uses the actual capped affection, quest cost and personal payout',()=>{
  const {g,b,j,frame}=game()
  const town=b.frontier!.towns[1]
  Object.assign(g.heroes[0],{x:town.x,y:town.y})
  b.survey[0].refresh(b,0)
  const person=adults(town,[])[0].id
  assert.ok(peopleOrder(b,{action:'accept',person,serial:0}))
  const family=j.view.people!.family!,q=family.requests[0]
  family.bonds[person]={favor:90,done:0}
  j.opening!.estate={pack:{[q.good]:1},serial:0,farms:[],rocks:{}}
  const before=frame()
  assert.ok(peopleOrder(b,{action:'submit',person,serial:1}))
  const next=frame()
  const rows=rewardChanges(before,next,0)
  for(const [label,amount] of [[say('Coins','金币'),4],[say('Civilization points','文明点'),3],
    [say('Affection','好感'),10],[goodName(q.good),-1],[say('Prosperity','繁荣'),2]] as const)
    assert.deepEqual(rows.filter(e=>e.label===label).map(e=>e.amount),[amount],label)
  const feed=new RoadFeed()
  feed.update(g.round,g.tick,j.reports,false)
  assert.ok(feed.entries.some(e=>e.kind==='request'&&e.state==='paid'))
  assert.deepEqual(rewardChanges(next,frame(),0),[])
})

test('No cargo gains on orders. A lost wagon, a won gate and newly independent towns are settled once.',()=>{
  const {j,frame}=game()
  const before=frame()
  j.report({kind:'convoy',state:'guard',town:1,from:0,cargo:'steel',amount:2,count:5})
  const guarding=frame()
  assert.deepEqual(rewardChanges(before,guarding,0),[])
  j.report({kind:'convoy',state:'lost',town:1,from:0,cargo:'steel',amount:2,count:5})
  j.report({kind:'pass',result:'won',count:6,losses:4})
  j.report({kind:'victory',freed:3})
  const after=frame()
  const rows=rewardChanges(guarding,after,0)
  assert.deepEqual(rows.map(r=>[r.label,r.amount]),[[goodName('steel'),-2],[say('Forgeheart','熔炉之心'),1],
    [say('Independent towns','独立城镇'),3]])
  assert.deepEqual(rewardChanges(after,frame(),0),[])
})
