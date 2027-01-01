import assert from 'node:assert/strict'
import test from 'node:test'
import { guestOrder } from '../src/game/adventureOrders'
import { Battle } from '../src/game/battle'
import { CampaignSave } from '../src/game/campaignSave'
import { defaultPlan, type Scenario } from '../src/game/content'
import { arms, type Hybrid } from '../src/game/diaspora'
import { volunteer } from '../src/game/frontierRule'
import { pack, unpackExpedition, unpackSolo } from '../src/game/wire'
import { hireTarget, trainingOptions, trainingTarget } from '../src/game/workshop'
import { fieldActions } from '../src/view/fieldActions'
import { fieldMenu } from '../src/view/fieldEvents'
import { needs } from '../src/game/wealth'
import { materialGuide } from '../src/view/materialGuide'
import { supplyTrail } from '../src/view/supplyRoutes'
import { TrailTracker } from '../src/view/trails'
import { kinName, kinSkill } from '../src/view/kinNames'
import { RoadFeed } from '../src/view/roadFeed'
import { notice } from '../src/view/roadReports'
import { goodName } from '../src/view/wealthNames'
import { compareTraining, trainingComparison, trainingGrid } from '../src/view/workshopTraining'

function field(){
  const scenario:Scenario={seed:351,growth:true,adventure:true,opening:true,plans:[defaultPlan(),defaultPlan()]}
  const g=new Battle(40,1,scenario,true),save=new CampaignSave(g,scenario)
  const b=g.basin!,j=b.journey!,guilds=j.guilds,t=b.frontier!.towns.find(t=>t.site===4)!
  b.land.occupy(t.site,0)
  t.owner=0
  Object.assign(g.heroes[0],{x:t.x,y:t.y})
  const q=guilds.open(t)!
  guilds.view.observed=Object.keys(arms) as Hybrid[]
  q.unit='warden'
  delete q.idle
  const frame=()=>unpackSolo(pack(g))
  return {g,b,j,guilds,t,q,frame,save}
}

test('One field entry opens all twelve designs and compares only the selected pair',()=>{
  const {t,q,frame}=field()
  q.lessons=1
  q.mastery={thunder:3}
  const f=frame(),nearby=fieldActions(f)
  const entry=nearby.filter(a=>a.id==='stock')
  assert.equal(entry.length,1)
  assert.equal(entry[0].town,t.id)
  assert.ok(!nearby.some(a=>a.id.startsWith('guilds:')))
  assert.doesNotMatch(fieldMenu(f,nearby).rows,/training-compare/)
  const plans=compareTraining(f,t,q),current=plans[0],next=plans.find(p=>p.training==='thunder')!
  assert.equal(plans.length,12)
  assert.deepEqual(new Set(plans.map(p=>p.training)),new Set(Object.keys(arms)))
  assert.equal(current.action?.id,hireTarget(q,0))
  assert.equal(next.action?.id,trainingTarget(q,'thunder'))
  assert.match(next.status,/Veteran|老兵/)
  assert.match(next.info,/Free switch|改训免费/)
  const grid=trainingGrid(plans)
  assert.equal(grid.match(/data-plan=/g)?.length,12)
  assert.doesNotMatch(grid,/training-compare/)
  const comparison=trainingComparison(current,next)
  assert.ok(comparison.includes(kinSkill('warden',0))&&comparison.includes(kinSkill('thunder',0)))
  assert.ok(comparison.includes(goodName('timber'))&&comparison.includes(goodName('storm')))
  assert.match(comparison,/1\/3/)
  assert.equal(trainingComparison(current,current).match(/training-unit/g)?.length,1)
  assert.equal(q.made,0)
  assert.equal(q.unit,'warden')
})

test('Remote switching preserves veterans, cooldown, free hires and mastery in both directions',()=>{
  const {g,b,j,guilds,t,q,frame}=field()
  const stock=j.nations.view.stores[t.id].stock
  stock.storm=stock.timber=1
  q.lessons=3
  g.heroes[0].x+=800
  guilds.act(false,hireTarget(q,0))
  const veteran=guilds.view.members.find(k=>k.town===t.id)!
  const body=guilds.body(veteran)
  assert.ok(veteran.veteran&&body)
  const call=q.call,stale=hireTarget(q,0)
  const plans=compareTraining(frame(),t,q)
  assert.ok(!plans[0].action)
  const next=plans.find(p=>p.training==='thunder')!
  assert.match(next.info,/13s|13 秒/)
  const order=next.action?.message
  assert.ok(order?.type==='guilds')
  guilds.act(order.lead,order.target)
  assert.equal(q.unit,'thunder')
  assert.equal(q.lessons,0)
  assert.equal(q.mastery?.warden,3)
  assert.equal(q.call,call)
  assert.equal(q.made,1)
  assert.equal(stock.storm,1)
  assert.equal(stock.timber,1)
  assert.equal(guilds.body(veteran),body)
  assert.equal(veteran.kind,'warden')
  const receipt=new RoadFeed().update(g.round,g.tick,j.reports,false)
  assert.ok(receipt?.kind==='lesson'&&receipt.step==='switched'&&receipt.role==='thunder')
  assert.ok(notice(frame(),receipt).title.includes(kinName('thunder')))
  guilds.act(false,hireTarget(q,0))
  assert.equal(q.made,1)
  g.tick=q.call!
  guilds.act(false,stale)
  assert.equal(q.made,1)
  guilds.act(false,hireTarget(q,0))
  assert.equal(q.made,2)
  const second=guilds.view.members.filter(k=>k.town===t.id).at(-1)!
  assert.ok(!second.veteran&&second.kind==='thunder')
  q.lessons=2
  guilds.act(false,trainingTarget(q,'warden'))
  assert.equal(q.lessons,3)
  assert.equal(q.mastery?.thunder,2)
  g.tick=q.call!
  guilds.act(false,hireTarget(q,0))
  assert.equal(q.made,3)
  assert.equal(stock.storm,1)
  assert.equal(stock.timber,undefined)
  const third=guilds.view.members.filter(k=>k.town===t.id).at(-1)!
  assert.ok(third.veteran&&third.kind==='warden')
  assert.equal(b.units(0)[veteran.soldier!].serial,veteran.serial)
})

test('Remote recruits use only the selected town’s supplies, and other towns keep their own training',()=>{
  const {g,b,j,guilds,t,q,frame}=field()
  const second=b.frontier!.towns.find(p=>p.id!==t.id&&p.site>=0&&!p.orcs&&!p.danger)!
  b.land.occupy(second.site,0)
  second.owner=0
  const school=guilds.open(second)!
  q.made=school.made=2
  j.nations.view.stores[t.id].stock.storm=4
  j.nations.view.stores[second.id].stock.storm=1
  g.heroes[0].x+=900
  if(school.unit!=='thunder')guilds.act(false,trainingTarget(school,'thunder'))
  const order=compareTraining(frame(),second,school)[0].action!
  assert.equal(order.id,hireTarget(school,0))
  guilds.act(false,order.id)
  assert.equal(school.made,3)
  assert.equal(q.unit,'warden')
  assert.equal(q.made,2)
  assert.equal(j.nations.view.stores[t.id].stock.storm,4)
  assert.equal(j.nations.view.stores[second.id].stock.storm,undefined)
})

test('Levies and direct recruitment share the selected design and quote. A missing good never blocks switching',()=>{
  const {b,j,guilds,t,q,frame}=field()
  q.made=4
  t.recruits=8
  const stock=j.nations.view.stores[t.id].stock
  stock.timber=1
  delete stock.storm
  const plans=compareTraining(frame(),t,q),plan=plans.find(p=>p.training==='thunder')!
  assert.ok(plan.missing&&plan.status.includes(goodName('storm'))&&plan.action)
  assert.equal(plan.need,'storm')
  assert.match(trainingComparison(plans[0],plan),/data-short="false".+data-short="true"/s)
  const unit=volunteer(b,t,0)!
  const trained=guilds.enlist(unit,t)
  assert.equal(trained?.kind,'warden')
  assert.equal(stock.timber,undefined)
  guilds.act(false,plan.action.id)
  assert.equal(q.unit,'warden')
  guilds.act(false,trainingTarget(q,'thunder'))
  assert.equal(q.unit,'thunder')
  guilds.act(false,hireTarget(q,0))
  const issue=j.reports.at(-1)
  assert.ok(issue?.kind==='changed'&&issue.hireIssue==='supplies')
  assert.equal(q.made,5)
})

test('Every workshop material can be tracked without hiring, trading or disclosing hidden stores',()=>{
  const {t,q,frame}=field()
  q.made=2
  const f=frame(),b=f.basin!,j=b.journey!,w=j.wealth!,school=j.diaspora!.houses.find(p=>p.town===t.id)!
  const supplier=b.frontier!.towns.find(u=>u.id!==t.id)!
  Object.assign(supplier,{owner:0,danger:false,orcs:false})
  j.opening!.offers.push({...j.opening!.offers[0],town:supplier.id})
  for(const store of w.stores)store.stock={}
  w.crown.coins=10
  w.riches.fields=[]
  for(const plan of compareTraining(f,t,school)){
    const cargo=needs[plan.training!]
    assert.ok(plan.need&&plan.need===cargo)
    w.stores[supplier.id].stock={[cargo]:5}
    const route=materialGuide(f,plan.need,t.id).action
    assert.ok(route&&!route.message&&route.track,plan.label)
    const path=supplyTrail(f,route.track)!
    assert.ok(path.action==='supplies'||path.action?.startsWith('extract/'))
    if(cargo==='scrap'||cargo==='scale')assert.equal(path.place,supplier)
    assert.equal(w.crown.coins,10)
    assert.equal(w.stores[supplier.id].stock[cargo],5)
    assert.equal(school.made,2)
  }
})

test('Missing materials lead to a gathering site and explain pack, reservation and army limits',()=>{
  const {t,q,frame}=field()
  q.made=2
  const f=frame(),j=f.basin!.journey!,w=j.wealth!,o=j.opening!
  for(const store of w.stores)store.stock={}
  const fieldSite=w.riches.fields[0]
  Object.assign(fieldSite,{x:t.x+40,y:t.y,good:'storm',sealed:undefined})
  w.riches.fields=[fieldSite]
  const plans=()=>compareTraining(f,t,q)
  const thunder=()=>plans().find(p=>p.training==='thunder')!
  const guide=()=>materialGuide(f,thunder().need!,t.id)
  assert.equal(guide().action?.track,'supply/gather/field/0')
  const tracker=new TrailTracker()
  tracker.follow(f,guide().action!.track!)
  assert.equal(tracker.tracked?.place,fieldSite)
  assert.equal(tracker.tracked?.action,'gather/0')
  fieldSite.pickedUntil=f.tick+120
  assert.match(guide().source,/2s|2 秒/)
  o.estate={serial:0,farms:[],pack:{timber:1,fruit:14},rocks:{}}
  assert.match(plans()[0].info,/Deposit|存入仓库/)
  delete fieldSite.pickedUntil
  assert.equal(guide().action?.track,'supply/gather/field/0')
  assert.equal(o.estate.pack.fruit,14)
  o.estate.pack={}
  w.crown.gate={town:t.id,ordered:f.tick}
  assert.equal(plans()[0].need,undefined)
  assert.match(plans()[0].info,/Sun Gate|太阳门/)
  delete w.crown.gate
  w.stores[t.id].stock.timber=1
  f.count[0]=f.basin!.teams[0].cap
  assert.ok(!plans()[0].action&&thunder().action)
  assert.match(thunder().info,/Army full|部队已满/)
})

test('Old campaigns keep earned training without gaining the unseen roster on reload',async()=>{
  const {t,q,save,guilds}=field()
  delete guilds.view.observed
  q.crafts=['dragon','stone','storm']
  q.unit='ironwing'
  delete q.origins
  delete q.taught
  delete q.mastery
  const client={intel:{},feed:{}}
  const restored=(await CampaignSave.read(await save.write(client))).save
  const next=restored.battle.basin!.journey!.guilds
  const shop=next.house(t.id)!
  assert.equal(shop.unit,'ironwing')
  assert.deepEqual(next.observed(),['ironwing'])
  assert.equal(trainingOptions(t,shop,next.observed()).length,0)
  next.act(false,trainingTarget(shop,'blink'))
  assert.equal(shop.unit,'ironwing')
  next.observed().push('blink')
  next.act(false,trainingTarget(shop,'blink'))
  assert.equal(shop.unit,'blink')
  const again=(await CampaignSave.read(await restored.write(client))).save.battle.basin!.journey!.guilds
  const final=again.house(t.id)!
  assert.equal(final.unit,'blink')
  again.act(false,trainingTarget(final,'ironwing'))
  assert.equal(final.unit,'ironwing')
})

test('Unknown designs, sieges, stale banners and a different ruler never redirect training',()=>{
  const {b,guilds,t,q,frame}=field()
  const order=trainingTarget(q,'thunder')
  guilds.act(false,order.replace('thunder','unknown'))
  guilds.act(true,order)
  assert.equal(q.unit,'warden')
  t.danger=true
  assert.ok(compareTraining(frame(),t,q).every(p=>!p.action))
  assert.ok(!fieldActions(frame()).some(a=>a.id==='stock'&&a.town===t.id))
  guilds.act(false,order)
  assert.equal(q.unit,'warden')
  t.danger=false
  b.land.occupy(t.site,1)
  guilds.act(false,order)
  assert.equal(q.unit,'warden')
  assert.deepEqual(compareTraining(frame(),t,q),[])
})

for(const id of [0,1] as const)test('Only ruler '+id+' may switch and hire remotely at their town',()=>{
  const g=new Battle(40,1,{seed:351,growth:true,adventure:true,opening:true,expedition:true,
    kingdoms:'peace',plans:[defaultPlan(),defaultPlan()]},true)
  const b=g.basin!,j=b.journey!,guilds=j.guilds,t=b.frontier!.towns[id?12:1]
  for(let i=0;i<6;i++)g.advance(true)
  const hero=g.captain(id)
  Object.assign(hero,{x:t.x,y:t.y})
  assert.ok(g.asCaptain(id,()=>j.found(-1)))
  const q=guilds.open(t)!
  hero.x+=500
  const plans=()=>compareTraining(unpackExpedition(pack(g)),t,q)
  const other=id?0:1
  const role=q.unit==='thunder'?'blink':'thunder'
  guilds.observed(id).push(role)
  const request=g.asCaptain(id,()=>plans().find(p=>p.training===role)!.action!.message!)
  assert.ok(request.type==='guilds'&&guestOrder(request,g))
  const before=q.unit
  g.asCaptain(other,()=>{
    assert.deepEqual(plans(),[])
    guilds.act(request.lead,request.target)
    assert.equal(q.unit,before)
  })
  g.asCaptain(id,()=>guilds.act(request.lead,request.target))
  assert.equal(q.unit,role)
  const hire=g.asCaptain(id,()=>plans()[0].action!.message!)
  assert.ok(hire.type==='guilds'&&guestOrder(hire,g))
  g.asCaptain(other,()=>{
    assert.ok(!j.reports.some(e=>e.kind==='lesson'&&e.step==='switched'))
    guilds.act(hire.lead,hire.target)
    assert.equal(q.made,0)
  })
  g.asCaptain(id,()=>guilds.act(hire.lead,hire.target))
  assert.equal(q.made,1)
})
