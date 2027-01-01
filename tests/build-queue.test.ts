import assert from 'node:assert/strict'
import test from 'node:test'
import { guestOrder } from '../src/game/adventureOrders'
import { Battle } from '../src/game/battle'
import { queueOrder, type BuildItem, type QueueOrder } from '../src/game/buildQueue'
import { CampaignSave } from '../src/game/campaignSave'
import { defaultPlan, type Scenario } from '../src/game/content'
import { estateOrder } from '../src/game/estates'
import { stock } from '../src/game/wealth'
import { pack, unpackSolo } from '../src/game/wire'

function setup(expedition=false){
  const s:Scenario={seed:351,growth:true,adventure:true,opening:true,expedition:expedition?true:undefined,plans:[defaultPlan(),defaultPlan()]}
  const g=new Battle(40,1,s,true),save=new CampaignSave(g,s)
  const b=g.basin!,j=b.journey!,o=j.opening!,[t,other]=b.frontier!.towns,town=t.id
  const step=(n:number)=>{for(let i=0;i<n;i++)g.advance()}
  step(6)
  Object.assign(g.heroes[0],{x:t.x,y:t.y})
  for(const u of b.wild.militia(t.wild))b.wild.damage(u,3000,0,true,true)
  j.win(t)
  assert.ok(j.found(-1))
  step(18)
  for(const a of b.frontier!.towns)a.orcs=false
  const store=j.nations.view.stores[town]
  const issue=(item:BuildItem,action:QueueOrder['action']='add',id=town)=>
    queueOrder(b,{action,town:id,...item,revision:o.queue?.towns[id]?.revision??0})
  const queue=()=>o.queue?.towns[town]?.items
  // Keep jobs deterministic while the test controls production and sieges.
  const run=(seconds:number)=>{for(let i=0;i<seconds*10;i++){g.tick+=6;o.advance()}}
  return {g,b,j,o,t,town,other,store,save,issue,queue,step,run}
}

test('A remote first grant stays unique. Reordering, cancelling and waiting never spend stock.',()=>{
  const {g,j,o,town,store,issue,queue,run}=setup()
  assert.equal(o.queue,undefined)
  assert.ok(!issue({kind:'farm'}))
  Object.assign(g.heroes[0],j.home)
  assert.ok(o.build('tower',town))
  store.stock={steel:1,timber:1,fruit:1}
  assert.ok(issue({kind:'barracks'}))
  assert.ok(!issue({kind:'barracks'}))
  assert.ok(!issue({kind:'tower'}))
  assert.ok(issue({kind:'farm'}))
  assert.ok(issue({kind:'infirmary'}))
  assert.ok(!issue({kind:'infirmary'},'down'))
  assert.ok(issue({kind:'farm'},'up'))
  assert.ok(issue({kind:'barracks'},'cancel'))
  assert.deepEqual(queue(),[{kind:'farm'},{kind:'infirmary'}])
  run(5.9)
  assert.deepEqual(store.stock,{steel:1,timber:1,fruit:1})
  run(.1)
  assert.equal(o.estate?.farms[0].start,g.tick)
  assert.equal(stock(store,'timber'),0)
  assert.equal(stock(store,'fruit'),1)
  run(6)
  assert.equal(o.works[1].kind,'infirmary')
  assert.equal(o.works[1].start,g.tick)
  assert.equal(stock(store,'fruit'),0)
  assert.equal(stock(store,'steel'),1)
  assert.deepEqual(queue(),[])
})

test('Jobs check ownership, danger, reservations and live stock. A blocked head holds its place.',()=>{
  const {b,o,t,town,store,j,issue,queue,run}=setup()
  assert.ok(o.build('tower'))
  run(6)
  store.stock={timber:1,fruit:1}
  assert.ok(issue({kind:'tower',target:'tower'}))
  assert.ok(!issue({kind:'tower',target:'volley'}))
  assert.ok(issue({kind:'infirmary'}))
  run(.2)
  assert.equal(o.project!.job,undefined)
  assert.equal(queue()!.length,2)
  assert.ok(!o.build('infirmary',town))
  assert.ok(!estateOrder(b,{action:'place',town,serial:0}))
  o.estate!.pack.steel=1
  run(.2)
  assert.equal(o.estate!.pack.steel,1)
  store.stock.steel=1
  j.nations.crown.view.gate={town,ordered:1}
  run(1)
  delete j.nations.crown.view.gate
  t.danger=true
  run(1)
  t.danger=false
  const banner=b.wilderness[t.wild]
  banner.owner=1
  run(1)
  assert.ok(!issue({kind:'farm'}))
  assert.deepEqual(store.stock,{timber:1,fruit:1,steel:1})
  banner.owner=0
  run(.1)
  assert.equal(stock(store,'steel'),0)
  assert.equal(stock(store,'timber'),0)
  assert.equal(stock(store,'fruit'),1)
  run(8)
  assert.equal(o.project!.level,'tower')
  assert.equal(o.works[1].kind,'infirmary')
  assert.ok(issue({kind:'tower',target:'volley'}))
  assert.ok(!issue({kind:'tower',target:'marksman'}))
})

test('Independent town queues survive snapshots and saves without adding seeded services',async()=>{
  const {g,b,j,o,town,other,save,store,issue,step,run}=setup()
  const empty=await CampaignSave.read(await save.write({intel:{},feed:{}}))
  assert.equal(empty.save.battle.basin!.journey!.opening!.queue,undefined)
  b.land.occupy(other.site,0)
  step(12)
  assert.ok(o.build('tower',town))
  store.stock={steel:1}
  j.nations.view.stores[other.id].stock={fruit:1}
  assert.ok(issue({kind:'barracks'}))
  assert.ok(issue({kind:'infirmary'},'add',other.id))
  run(.1)
  assert.equal(o.works[1].town,other.id)
  assert.equal(stock(store,'steel'),1)
  const snapshot=unpackSolo(pack(g)).basin!.journey!.opening!
  assert.deepEqual(snapshot.queue,o.queue)
  const {save:restored}=await CampaignSave.read(await save.write({intel:{},feed:{}}))
  const game=restored.battle,live=game.basin!.journey!.opening!
  assert.deepEqual(live.queue,o.queue)
  for(let i=0;i<59;i++){game.tick+=6;live.advance()}
  assert.equal(live.works[2].kind,'barracks')
  assert.equal(stock(game.basin!.journey!.nations.view.stores[town],'steel'),0)
  assert.equal(live.queue!.towns[town].items.length,0)
})

test('Partners share plans without sharing packs. Stale and malformed guest edits fail.',()=>{
  const {g,b,o,town,store,queue,run}=setup(true)
  assert.ok(o.build('tower',town))
  const order:QueueOrder={town,action:'add',kind:'barracks',revision:0}
  const message={type:'townQueue',round:g.round,order}
  assert.ok(guestOrder(message,g))
  for(const change of [{town:-1},{kind:'castle'},{target:'marksman'},{revision:-1},{action:'start'}]){
    assert.ok(!guestOrder({...message,order:{...order,...change}},g))
  }
  store.stock={}
  o.estate!.pack.steel=1
  g.withPartner(()=>{
    assert.ok(queueOrder(b,order))
    assert.equal(o.estate!.pack.steel,undefined)
  })
  assert.deepEqual(queue(),[{kind:'barracks'}])
  assert.ok(!queueOrder(b,{...order,action:'cancel'}))
  run(6)
  assert.equal(o.estate!.pack.steel,1)
  assert.equal(o.works.length,1)
  store.stock.steel=1
  run(.1)
  assert.equal(o.works.length,2)
  assert.equal(o.estate!.pack.steel,1)
})

test('The desk estimates cumulative work and does not count the same log twice',async()=>{
  const {buildSchedule,queueAction}=await import('../src/view/buildQueueDesk')
  const {g,o,t,town,issue,store}=setup()
  assert.ok(o.build('tower'))
  store.stock={timber:1,steel:1}
  assert.ok(issue({kind:'farm'}))
  assert.ok(issue({kind:'tower',target:'tower'}))
  const f=unpackSolo(pack(g))
  const html=buildSchedule(f,t)
  const summary=html.split('<div class="queue-details"')[0]
  assert.match(summary,/<progress/)
  assert.match(summary,/Next · Farm|下一项 · 农庄/)
  assert.match(summary,/data-queue="toggle" aria-expanded="false"/)
  assert.match(summary,/aria-keyshortcuts="T">(?:Queue|队列) 2/)
  assert.doesNotMatch(summary,/data-row=|data-need=/)
  assert.match(buildSchedule(f,t,true),/data-queue="toggle" aria-expanded="true"/)
  assert.match(html,/12s|12 秒/)
  assert.match(html,/data-need="timber"/)
  assert.match(html,/data-queue="up"/)
  assert.match(html,/data-queue="down"/)
  assert.equal(html.match(/data-queue="cancel"/g)?.length,2)
  const action=queueAction(f,town,{kind:'farm'},'down')
  assert.equal(action.message?.type,'townQueue')
  if(action.message?.type==='townQueue'){
    assert.equal(action.message.order.revision,2)
    assert.ok(queueOrder(g.basin!,action.message.order))
    assert.ok(!queueOrder(g.basin!,action.message.order))
  }
})

test('A blocked farm shows its shortage, guides carried timber home and clears the strip after completion',async()=>{
  const {buildSchedule}=await import('../src/view/buildQueueDesk')
  const {g,o,t,town,other,issue,store,run}=setup()
  const schedule=()=>buildSchedule(unpackSolo(pack(g)),t)
  assert.equal(schedule(),'')
  assert.ok(o.build('tower'))
  store.stock={}
  assert.ok(issue({kind:'farm'}))
  run(6)
  o.estate={serial:0,farms:[],rocks:{},pack:{timber:1}}
  Object.assign(g.heroes[0],{x:other.x,y:other.y})
  const waiting=schedule()
  assert.doesNotMatch(waiting,/<progress/)
  assert.match(waiting,/queue-next queue-wait">(?:Farm · Paused|农庄 · 暂停)/)
  assert.match(waiting,/data-need="timber"/)
  assert.ok(waiting.includes(`data-guide="timber" data-guide-town="${town}"`))
  store.stock.timber=1
  run(.1)
  const active=schedule()
  assert.match(active,/<progress aria-label="(?:Farm|农庄)"/)
  assert.match(active,/(?:Queue|队列) 0/)
  assert.doesNotMatch(active,/data-row=|data-need=/)
  run(6)
  assert.equal(schedule(),'')
})

test('A confirmed free grant starts while paused and can queue its own upgrade immediately',async()=>{
  const {queueAction}=await import('../src/view/buildQueueDesk')
  const {g,b,j,o,town,store,run,issue}=setup()
  Object.assign(g.heroes[0],j.home)
  const frame=unpackSolo(pack(g)),offer=frame.basin!.journey!.opening!.offers.find(a=>a.town===town&&a.kind==='tower')!
  const {message}=queueAction(frame,town,{kind:'tower'},'add',offer.site)
  assert.ok(message?.type==='townQueue')
  const before=g.tick
  assert.ok(!queueOrder(b,{...message.order,grant:{x:1,y:1}}))
  assert.ok(queueOrder(b,message.order))
  assert.equal(o.project!.cost,undefined)
  assert.equal(o.project!.start,before)
  assert.equal(g.tick,before)
  assert.ok(!queueOrder(b,{...message.order,revision:1,kind:'barracks'}))
  assert.ok(issue({kind:'tower',target:'tower'}))
  assert.ok(issue({kind:'barracks'}))
  store.stock={timber:1,steel:2}
  run(6)
  assert.equal(o.project!.job?.target,'tower')
  run(8)
  assert.equal(o.project!.level,'tower')
  assert.equal(o.works[1].kind,'barracks')
  assert.equal(stock(store,'steel'),0)
})

test('A rival cannot edit another queue. Losing the capital does not lock the replacement grant.',()=>{
  const g=new Battle(40,1,{seed:351,growth:true,adventure:true,opening:true,expedition:true,
    kingdoms:'war',plans:[defaultPlan(),defaultPlan()]},true)
  const b=g.basin!,j=b.journey!,o=j.opening!,towns=b.frontier!.towns
  for(let i=0;i<6;i++)g.advance()
  const move=(side:0|1,id:number)=>{
    const {x,y}=towns[id]
    Object.assign(g.captain(side),{x,y})
    for(const u of b.units(0))if(u.captain===side&&u.hp)Object.assign(u,{x,y})
  }
  const site=towns[13]
  if(site.wild>=0)b.wilderness[site.wild].guards=0
  b.creatures=b.creatures.filter(m=>Math.hypot(m.x-site.x,m.y-site.y)>350)
  move(0,1)
  assert.ok(j.found(-1))
  assert.ok(o.build('tower',1))
  move(0,13)
  assert.ok(j.found(-1))
  assert.ok(queueOrder(b,{action:'add',town:13,kind:'barracks',revision:0}))
  assert.ok(queueOrder(b,{action:'add',town:1,kind:'infirmary',revision:0}))
  move(0,12)
  move(1,1)
  g.asCaptain(1,()=>{
    assert.equal(j.opening!.queue,undefined)
    assert.ok(!queueOrder(b,{action:'cancel',town:1,kind:'infirmary',revision:1}))
    assert.ok(j.found(-1))
    assert.equal(j.opening!.project?.town,1)
    assert.equal(j.opening!.queue,undefined)
  })
  assert.equal(j.seat,13)
  assert.ok(!queueOrder(b,{action:'cancel',town:1,kind:'infirmary',revision:1}))
  assert.ok(o.build('tower',13))
  assert.deepEqual(o.queue!.towns[13].items,[{kind:'barracks'}])
})
