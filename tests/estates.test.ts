import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan, type Scenario } from '../src/game/content'
import { CampaignSave } from '../src/game/campaignSave'
import { dist2, facing, type Vec } from '../src/game/model'
import { landmarks } from '../src/game/landscape'
import { estate, estateOrder, strikeResource } from '../src/game/estates'
import { options, priceAt, specs, volume, type EstateOrder, type FarmTask, type Upgrade } from '../src/game/estateRules'
import { maxHealth } from '../src/game/vitals'
import { stock } from '../src/game/wealth'
import { pack, unpackSolo } from '../src/game/wire'
import type { ProjectKind } from '../src/game/townWorks'
import { combineNearbyHarvest } from '../src/view/nearbyWork'
import type { FieldAction } from '../src/view/fieldActions'

type Order<T=EstateOrder> = T extends EstateOrder ? Omit<T,'serial'> : never
const scenario:Scenario={seed:351,growth:true,adventure:true,opening:true,plans:[defaultPlan(),defaultPlan()]}
function world(kind:ProjectKind='tower'){
  const g=new Battle(40,1,structuredClone(scenario),true)
  const save=new CampaignSave(g,scenario)
  const b=g.basin!,h=g.heroes[0],j=b.journey!,o=j.opening!,f=b.frontier!,n=j.nations,t=f.towns[0]
  const move=(p:Vec)=>{h.x=p.x;h.y=p.y;b.survey[0].refresh(b,0)}
  const step=(ticks:number)=>{for(let i=0;i<ticks;i++)g.advance()}
  step(6)
  move(t)
  for(const m of b.wild.militia(t.wild))b.wild.damage(m,3000,0,true,true)
  j.win(t)
  assert.ok(j.found())
  step(18)
  for(const u of f.towns)u.orcs=false
  const town=t.id,store=n.view.stores[town]
  assert.ok(o.build(kind,town))
  // Exercise the real six-tick town service without unrelated merchant traffic.
  const tick=(seconds:number)=>{for(let i=0;i<seconds*10;i++){g.tick+=6;o.advance()}}
  tick(6)
  assert.equal(o.result,'saved')
  const act=(cmd:Order)=>estateOrder(b,{...cmd,serial:o.estate?.serial??0})
  const work=(task:FarmTask)=>act({action:'work',town,task})
  const upgrade=(target:Upgrade)=>act({action:'upgrade',town,target})
  return {g,b,h,j,o,f,n,t,save,store,town,move,step,tick,act,work,upgrade}
}

test('Only a direct strike earns heartwood or steel. Bridge timber survives spending the log.',()=>{
  const {o,j,move,h,store,town,g}=world('barracks')
  const tree=landmarks().find(p=>p.kind==='tree')!
  move({x:tree.x-tree.r-2,y:tree.y})
  j.crossing.chop(h,facing(h,tree))
  assert.ok(j.road!.timber)
  assert.equal(o.estate!.pack.timber,1)
  assert.ok(j.road!.felled.some(v=>v.id===tree.id))
  const next=landmarks().find(p=>p.kind==='tree')!
  j.crossing.chop(next,0,true)
  assert.equal(o.estate!.pack.timber,1)
  const rock=landmarks().find(p=>p.kind==='rock'&&!landmarks().some(a=>a.kind==='tree'&&dist2(a,p)<190**2))!
  move({x:rock.x-rock.r-2,y:rock.y})
  const mine=()=>j.crossing.chop(h,facing(h,rock))
  mine();mine()
  assert.equal(o.estate!.pack.steel,1)
  g.tick+=24*60
  mine()
  assert.equal(o.estate!.pack.steel,2)
  delete store.stock.timber
  assert.equal(o.build('tower',town),false)
  move(g.basin!.frontier!.towns[town])
  assert.ok(o.build('tower',town))
  assert.equal(o.estate!.pack.timber,undefined)
  assert.ok(j.road!.timber)
})

test('The field must be visible, close and unsealed. Cooldowns prevent replays. A large stack can still grow.',()=>{
  const {g,b,n,h,o,act,move}=world()
  const field=n.riches.view.fields.findIndex(p=>p.sealed===undefined&&dist2(h,p)>500**2)
  const p=n.riches.view.fields[field],order={action:'gather',field,good:p.good} as const
  assert.ok(!act(order))
  move(p)
  p.sealed=0
  assert.ok(!act(order))
  delete p.sealed
  assert.ok(act(order))
  assert.equal(o.estate!.pack[p.good],1)
  assert.ok(!act(order))
  g.tick+=18*60
  assert.ok(!estateOrder(b,{...order,serial:0}))
  assert.ok(act(order))
  o.estate!.pack={[p.good]:16000}
  g.tick+=18*60
  assert.ok(act(order))
  assert.equal(volume(o.estate!.pack),16001)
  assert.ok(!act(order))
})

test('One harvest gathers both nearby resources and keeps non-harvest decisions separate',()=>{
  const {g,b,n,o,move,act}=world()
  const field=n.riches.view.fields.findIndex(p=>p.good==='fruit')
  const fruit=n.riches.view.fields[field],tree=landmarks().find(p=>p.kind==='tree')!
  move({x:tree.x-tree.r-2,y:tree.y})
  Object.assign(fruit,{x:tree.x-50,y:tree.y,sealed:undefined,pickedUntil:undefined})
  const f=unpackSolo(pack(g)),serial=estate(b).serial
  const actions:FieldAction[]=[
    {id:'tree',label:'Tree',message:{type:'estate',round:f.round,order:{action:'extract',kind:'tree',id:tree.id,serial}}},
    {id:'fruit',label:'Fruit',message:{type:'estate',round:f.round,order:{action:'gather',field,good:'fruit',serial}}},
  ]
  const mixed=[...actions,{id:'supplies',label:'Buy supplies'}]
  assert.equal(combineNearbyHarvest(f,mixed),mixed)
  const [batch,...rest]=combineNearbyHarvest(f,actions)
  assert.equal(rest.length,0)
  const message=batch.message
  assert.ok(message?.type==='estate'&&message.order.action==='harvestNearby')
  assert.ok(estateOrder(b,message.order))
  assert.equal(o.estate!.pack.timber,1)
  assert.equal(o.estate!.pack.fruit,1)
  assert.equal(o.estate!.serial,serial+1)
  assert.ok(!estateOrder(b,message.order))
  // A co-ruler took one source first. The others still yield resources.
  const other=n.riches.view.fields.findIndex(p=>p.good==='glass')
  Object.assign(n.riches.view.fields[other],{x:fruit.x,y:fruit.y,sealed:undefined,pickedUntil:undefined})
  assert.ok(act({action:'harvestNearby',sources:[{action:'gather',field,good:'fruit'},
    {action:'gather',field:other,good:'glass'}]}))
  assert.equal(o.estate!.pack.glass,1)
  assert.equal(o.estate!.pack.fruit,1)
})

test('A visit to another town buys a real unit at the displayed price. Overflow remains in the pack.',()=>{
  const {n,o,act,move,t,town,store,f}=world()
  const other=f.towns.find(u=>u.id!==town&&u.owner===-1)!
  other.danger=false
  const q=n.view.stores[other.id],c=n.crown.view,good='steel'
  q.stock.steel=3;c.coins=5
  const price=priceAt(good,q.specialty)
  const buy={action:'buy',town:other.id,good,price} as const
  assert.ok(!act(buy))
  move(other)
  assert.ok(!act({...buy,price:0}))
  other.danger=true
  assert.ok(!act(buy))
  other.danger=false
  c.embargo=other.id
  assert.ok(!act(buy))
  delete c.embargo
  assert.equal(c.coins,5)
  assert.ok(act(buy))
  assert.ok(act(buy))
  assert.equal(c.coins,5-2*price)
  assert.equal(q.stock.steel,1)
  assert.equal(o.estate!.pack.steel,2)
  assert.ok(!act({action:'deposit',town}))
  assert.ok(!act({action:'deposit',town:other.id}))
  move(t)
  store.stock.steel=8
  assert.ok(act({action:'deposit',town}))
  assert.equal(stock(store,'steel'),9)
  assert.equal(o.estate!.pack.steel,1)
  assert.ok(!act({action:'deposit',town}))
  assert.equal(c.coins,5-2*price)
})

test('Upgrade costs are atomic. Reserved stock is protected and a distant pack cannot pay.',()=>{
  const {b,n,o,j,store,upgrade,town,move,t,tick,act}=world()
  store.stock={timber:1,steel:1}
  const price=priceAt('steel',store.specialty)
  n.crown.view.coins=10
  assert.ok(!act({action:'buy',town,good:'steel',price}))
  n.crown.view.gate={town,ordered:0}
  assert.ok(!upgrade('tower'))
  strikeResource(b,'tree',1,t)
  assert.ok(!upgrade('tower'))
  assert.equal(o.estate!.pack.timber,1)
  strikeResource(b,'rock',2,t)
  move(j.home)
  assert.ok(!upgrade('tower'))
  move(t)
  assert.ok(upgrade('tower'))
  assert.ok(!act({action:'place',town}))
  assert.equal(volume(o.estate!.pack),0)
  assert.deepEqual(store.stock,{timber:1,steel:1})
  tick(8)
  assert.equal(o.project!.level,'tower')
})

test('A siege and a lost banner pause work. Reclaiming resumes it once, and the final choice cannot be swapped.',()=>{
  const {b,t,o,n,store,upgrade,tick}=world()
  const tower=o.project!
  store.stock={timber:6,steel:6}
  assert.ok(!upgrade('volley'))
  assert.ok(upgrade('tower'))
  assert.ok(!upgrade('tower'))
  tick(2)
  t.danger=true
  tick(20)
  assert.equal(tower.level,undefined)
  assert.ok(tower.job?.paused)
  t.danger=false
  b.wilderness[t.wild].owner=1
  tick(12)
  assert.equal(tower.level,undefined)
  b.wilderness[t.wild].owner=0
  tick(6)
  assert.equal(tower.level,'tower')
  assert.deepEqual(options(tower),['marksman','volley'])
  assert.ok(upgrade('marksman'))
  tick(12)
  assert.equal(tower.level,'marksman')
  assert.ok(!upgrade('volley'))
  assert.deepEqual(store.stock,{timber:4,steel:3})
  assert.equal(n.view.stores[t.id],store)
})

test('An eagle eye targets only the strongest enemy. A volley hits the whole group.',()=>{
  for(const level of ['marksman','volley'] as const){
    const {g,b,j,t,o,store,upgrade,tick}=world()
    store.stock={timber:6,steel:6}
    assert.ok(upgrade('tower'))
    tick(8)
    assert.ok(upgrade(level))
    tick(11.9)
    const targets=[3,8,14].map(dx=>j.unliving.spawn('ghoul',{x:t.x+dx,y:t.y},0))
    for(const [i,m] of targets.entries())m.hp=m.max=500+(i===1?100:0)
    tick(.1)
    assert.equal(o.project!.level,level)
    assert.equal(b.zones.filter(z=>z.kind==='towerShot').length,level==='marksman'?1:3)
    for(let i=0;i<26;i++){g.tick++;b.fight.update()}
    const damage=targets.map(m=>m.max-m.hp)
    if(level==='marksman')assert.deepEqual(damage,[0,210,0])
    else assert.ok(damage.every(x=>x>0),String(damage))
  }
})

test('Both barracks branches change live guard strength, and the infirmary can choose reach or triage.',()=>{
  for(const target of ['muster','bastion'] as const){
    const {o,f,t,store,tick,upgrade}=world('barracks')
    store.stock={fruit:6,steel:6,timber:6}
    assert.ok(upgrade('barracks'))
    tick(9)
    assert.ok(upgrade(target))
    tick(12)
    assert.equal(o.project!.level,target)
    const watch=f.view.folk!.filter(u=>u.posted&&u.home===t.id&&u.hp)
    assert.equal(watch.length,target==='muster'?5:3)
    assert.ok(watch.every(u=>u.max===(target==='muster'?250:430)))
  }
  for(const target of ['hospice','rescue'] as const){
    const {h,t,store,tick,upgrade,move}=world('infirmary')
    store.stock={fruit:6,steel:6,timber:6}
    assert.ok(upgrade('infirmary'))
    tick(7)
    assert.ok(upgrade(target))
    tick(9.9)
    move({x:t.x+390,y:t.y});h.hp=1
    tick(.1)
    if(target==='hospice')assert.ok(h.hp>1)
    else{
      assert.equal(h.hp,1)
      move(t)
      tick(.4)
      assert.ok(h.hp>1)
    }
  }
})

test('Residents grow food and tend the coop while away. Orders, meals and sales remain explicit.',()=>{
  const {store,act,town,o,n,tick,work,t,h,move}=world()
  store.stock={timber:1}
  assert.ok(act({action:'place',town}))
  assert.ok(!work('henhouse'))
  tick(6)
  const farm=o.estate!.farms[0]
  assert.equal(farm.crop?.plant,'greens')
  assert.ok(work('henhouse'))
  assert.ok(!work('henhouse'))
  assert.ok(work('fruit'))
  assert.ok(!work('fruit'))
  // Switching the preference cannot discard the growing greens.
  assert.deepEqual(farm.crop,{plant:'greens',total:1200,left:1200,yield:2})
  const serial=o.estate!.serial
  move({x:t.x+800,y:t.y})
  t.danger=true;tick(30);t.danger=false
  assert.equal(farm.crop?.left,1200)
  tick(20)
  assert.equal(farm.greens,1)
  assert.equal(farm.crop?.plant,'fruit')
  assert.equal(farm.coop?.left,1800)
  tick(15)
  assert.equal(farm.hen,true)
  tick(15)
  assert.equal(farm.eggs,1)
  assert.equal(farm.greens,0)
  tick(6)
  assert.equal(stock(store,'fruit'),1)
  assert.equal(farm.crop?.plant,'greens')
  tick(20)
  assert.equal(farm.eggs,2)
  assert.equal(farm.greens,1)
  assert.equal(o.estate!.serial,serial)
  h.hp=1
  assert.ok(!work('meal'))
  move(t)
  h.hp=maxHealth(h)
  assert.ok(!work('meal'))
  h.hp=1
  assert.ok(work('meal'))
  assert.equal(h.hp,1+Math.round(maxHealth(h)*.45))
  assert.equal(farm.eggs,1)
  const before=n.crown.view.coins
  n.crown.view.embargo=town
  assert.ok(!work('sell'))
  delete n.crown.view.embargo
  assert.ok(work('sell'))
  assert.equal(n.crown.view.coins,before+2)
  assert.ok(!work('sell'))
})

test('A ripe legacy farm resumes once, holds excess fruit, and does not starve hens when the warehouse fills',async()=>{
  const {o,store,act,town,tick,save}=world()
  store.stock={timber:1,fruit:8}
  assert.ok(act({action:'place',town}))
  tick(6)
  const p=o.estate!.farms[0]
  delete p.preferred
  p.crop={plant:'fruit',left:0,total:1080,yield:2}
  p.coop={left:0,total:1200,yield:1}
  p.hen=true
  const restored=(await CampaignSave.read(await save.write({intel:{},feed:{}}))).save.battle
  const j=restored.basin!.journey!, opening=j.opening!,farm=opening.estate!.farms[0],q=j.wealth.stores[town]
  function run(n:number){for(let i=0;i<n;i++){restored.tick+=6;opening.advance()}}
  run(1)
  assert.equal(farm.eggs,1)
  assert.equal(farm.preferred,'fruit')
  assert.ok(farm.henhouse)
  assert.equal(farm.pendingFruit,1)
  assert.equal(stock(q,'fruit'),9)
  assert.equal(farm.crop?.plant,'greens')
  run(200)
  assert.equal(farm.greens,1)
  assert.equal(farm.eggs,1)
  assert.equal(farm.pendingFruit,1)
  q.stock.fruit=7
  run(200)
  assert.equal(stock(q,'fruit'),8)
  assert.equal(farm.pendingFruit,undefined)
  assert.equal(farm.eggs,2)
  assert.equal(farm.crop?.plant,'fruit')
})

test('Specialization doubles only the chosen output and never reprices a crop in progress.',()=>{
  for(const target of ['orchard','hatchery'] as const){
    const {store,act,town,o,tick,work,upgrade}=world()
    store.stock={timber:8,fruit:6,steel:6}
    assert.ok(act({action:'place',town}))
    tick(6)
    assert.ok(work('fruit')&&upgrade('farm'))
    tick(7)
    assert.ok(upgrade(target))
    tick(specs[target].seconds)
    const farm=o.estate!.farms[0]
    assert.equal(farm.level,target)
    assert.equal(farm.greens,0)
    assert.equal(work('henhouse'),target==='orchard')
    tick(3)
    assert.equal(farm.greens,1)
    assert.equal(farm.crop?.yield,target==='orchard'?2:1)
    assert.equal(farm.coop?.yield,target==='hatchery'?2:1)
    tick(27)
    assert.equal(farm.eggs,target==='hatchery'?4:1)
    assert.equal(stock(store,'fruit'),target==='orchard'?5:6)
  }
})

test('The campaign graph restores a growing crop, a paid upgrade, the pack, a cooldown and its revision.',async()=>{
  const {save,b,g,o,t,town,store,act,work,upgrade,tick}=world()
  const client={intel:{},feed:{}}
  const prior=await save.write(client)
  store.stock={timber:4,fruit:4,steel:4}
  assert.ok(act({action:'place',town}))
  tick(6)
  assert.ok(work('fruit')&&upgrade('tower'))
  strikeResource(b,'rock',7,t)
  tick(3)
  const bytes=await save.write(client)
  const wire=unpackSolo(pack(g)).basin!.journey!.opening!
  assert.deepEqual(wire.estate,o.estate)
  const restored=(await CampaignSave.read(bytes)).save.battle
  const saved=restored.basin!.journey!.opening!
  assert.deepEqual(saved.estate,o.estate)
  assert.deepEqual(saved.project?.job,o.project?.job)
  assert.equal(saved.project,saved.works[0])
  for(let i=0;i<330;i++){restored.tick+=6;saved.advance()}
  assert.equal(saved.project!.level,'tower')
  assert.equal(saved.estate!.farms[0].greens,2)
  assert.equal(saved.estate!.farms[0].crop!.plant,'fruit')
  assert.equal(saved.estate!.farms[0].crop!.left,20*60)
  const untouched=(await CampaignSave.read(prior)).save.battle.basin!.journey!.opening!
  assert.equal(untouched.estate,undefined)
  assert.ok(!untouched.project!.level)
})
