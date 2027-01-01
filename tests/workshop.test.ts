import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan, type Scenario } from '../src/game/content'
import { sendFieldOrder } from '../src/game/fieldCommand'
import { dist2 } from '../src/game/model'
import { hireTarget, receivingSquad, trainingOptions, trainingTarget, workshopYard } from '../src/game/workshop'
import { arms, type Hybrid } from '../src/game/diaspora'
import { CampaignSave } from '../src/game/campaignSave'
import { needs } from '../src/game/wealth'

function field() {
  const scenario:Scenario = {
    seed: 351, growth: true, adventure: true, opening: true, plans: [defaultPlan(), defaultPlan()],
  }
  const g = new Battle(40, 1, scenario, true), save = new CampaignSave(g,scenario)
  const b = g.basin!, hero = g.heroes[0], j = b.journey!, guilds = j.guilds
  const { towns } = b.frontier!, home = towns[0], forge = towns.find(t => t.site === 4)!
  const advance = (n: number) => { for (let i = 0; i < n; i++) g.advance() }
  const square = (t: typeof home) => Object.assign(hero, {x:t.x,y:t.y})
  return { g, b, j, guilds, home, forge, advance, square, save }
}

test('The first pledge opens a workshop and enlists its volunteer without teaching any new specialty', () => {
  const { b, j, guilds, home, advance, square } = field()
  advance(6)
  square(home)
  for(const m of b.wild.militia(home.wild))b.wild.damage(m,3000,0,true,true)
  j.win(home)
  const known=[...guilds.observed()]
  assert.ok(j.found())
  assert.deepEqual(guilds.observed(),known)
  advance(12)
  const q=guilds.house(home.id)!
  assert.ok(q.established&&q.known&&!j.opening!.project)
  assert.equal(needs[q.unit],j.wealth.stores[home.id].specialty)
  assert.equal(q.made,0)
  assert.equal(j.followers,1)
  assert.equal('wagons' in guilds.view,false)
  const current=q.unit
  assert.ok(guilds.observed().length<12)
  for(const role of trainingOptions(home,q)){
    if(guilds.observed().includes(role))continue
    guilds.act(false,trainingTarget(q,role))
    assert.equal(q.unit,current)
    const event=j.reports.at(-1)
    assert.ok(event?.kind==='changed'&&event.hireIssue==='unseen')
  }
  assert.equal(q.made,0)
})

test('All twelve designs train real units and share exactly two free hires, then use local goods',()=>{
  const {g,b,j,guilds,forge}=field()
  guilds.view.observed=Object.keys(arms) as Hybrid[]
  b.land.occupy(forge.site,0)
  forge.owner=0
  const q=guilds.open(forge)!,store=j.wealth.stores[forge.id]
  for(const [index,role] of (Object.keys(arms) as Hybrid[]).entries()){
    g.tick=q.call??0
    if(q.unit!==role)guilds.act(false,trainingTarget(q,role))
    const good=needs[role]
    store.stock={[good]:1}
    guilds.act(false,hireTarget(q,0))
    const unit=b.units(0)[index]
    assert.ok(unit.hp)
    assert.equal(guilds.member(unit)?.kind,role)
    assert.equal(unit.kind,arms[role])
    assert.equal(q.made,index+1)
    assert.equal(store.stock[good]??0,index<2?1:0)
  }
  assert.equal(j.followers,12)
})

test('Remote orders use only the selected town, even with a closer town and stale duplicate requests',()=>{
  const {g,b,j,guilds,home,forge,square}=field()
  guilds.view.observed=['ironwing']
  b.wilderness[home.wild].owner=home.owner=0
  home.orcs=false
  b.land.occupy(forge.site,0)
  forge.owner=0
  square(home)
  const near=guilds.open(home)!,q=guilds.open(forge)!
  assert.ok(dist2(home,forge)>500**2)
  const local=j.wealth.stores[home.id].stock,remote=j.wealth.stores[forge.id].stock
  local.scrap=3
  remote.scrap=2
  q.made=2
  guilds.act(false,trainingTarget(q,'ironwing'))
  const order=hireTarget(q,0)
  guilds.act(false,order)
  guilds.act(false,order)
  const k=guilds.view.members.find(k=>k.town===forge.id&&k.side===0)!
  assert.equal(k.kind,'ironwing')
  assert.ok(dist2(guilds.body(k)!,workshopYard(forge))<64**2)
  assert.deepEqual([near.made,q.made,local.scrap,remote.scrap],[0,3,3,1])
  assert.equal(j.reports.filter(e=>e.kind==='hire').length,1)
  g.tick=q.call!
  guilds.act(false,order)
  assert.equal(q.made,3)
  const next=hireTarget(q,0)
  b.land.occupy(forge.site,1)
  guilds.act(false,next)
  assert.equal(q.made,3)
  assert.equal(remote.scrap,1)
})

test('New towns do not issue a second levy, and shipments and refugee families never switch a town',()=>{
  const {g,b,j,guilds,home,forge}=field()
  b.land.occupy(forge.site,0)
  forge.owner=0
  j.founded=true
  const q=guilds.open(forge)!
  const store=j.wealth.stores[forge.id].stock
  store.storm=1
  g.tick=1200
  guilds.advance()
  assert.equal(q.made,0)
  assert.equal(q.unit,'ironwolf')
  j.nations.deliver(forge.id,'storm',home.id)
  guilds.refugees(forge,home,true,{craft:'dragon'})
  guilds.act(true,'guilds:lead:1')
  guilds.act(false,'guilds:send:1')
  assert.deepEqual([q.made,q.unit,store.storm],[0,'ironwolf',2])
  assert.ok(q.established)
})

test('Legacy training queues and specialists survive a save while obsolete orders and roads disappear',async()=>{
  const {b,save,j,guilds,home,forge}=field()
  b.land.occupy(forge.site,0)
  forge.owner=0
  const q=guilds.receive(forge,'storm','Nora')
  Object.assign(q,{made:4,call:878,lessons:2,mastery:{ironwing:3},destination:2,depart:36,unload:{x:8,y:1}})
  Object.assign(q.routes![0],{wagon:1})
  b.wilderness[home.wild].owner=home.owner=0
  home.orcs=false
  Object.assign(guilds.view,{wagons:[{id:1,guided:true}],trail:{x:0,y:1},focus:2,last:{what:'guiding'}})
  Object.assign(guilds,{offered:true,sources:new Set([1]),captain:new WeakMap()})
  Object.assign(j.reports,[
    {kind:'teacher',wagon:1},{kind:'lesson',step:'offered'},{kind:'changed',hireIssue:'teacher'},
    {kind:'lesson',step:'switched'},{kind:'shipment',town:0}
  ])
  const client={intel:{},feed:{}}
  const restored=(await CampaignSave.read(await save.write(client))).save
  for(const snapshot of [restored,(await CampaignSave.read(await restored.write(client))).save]){
    const next=snapshot.battle.basin!.journey!,v=next.guilds.view,school=next.guilds.house(forge.id)!
    assert.deepEqual(next.reports.map(e=>e.kind),['lesson','shipment'])
    assert.equal(trainingOptions(forge,school).length,11)
    assert.deepEqual([school.unit,school.made,school.call,school.lessons,school.mastery?.ironwing],['thunder',4,878,2,3])
    assert.ok(school.established&&next.guilds.house(home.id)?.established)
    assert.equal(school.routes![0].leader,'Nora')
    assert.ok(!('wagon'in school.routes![0])&&!('destination'in school)&&!('unload'in school))
    assert.ok(!('wagons'in v)&&!('trail'in v)&&!('focus'in v)&&!v.last)
  }
})

test('A squad order invalidates an old hire preview. Only the confirmed workshop consumes stock.', () => {
  const { b, j, guilds, forge, square } = field()
  square(forge)
  b.land.occupy(forge.site, 0)
  forge.owner = 0
  const q = guilds.receive(forge, 'spirit', 'Mara')
  guilds.view.observed=['mercy']
  q.established = -100
  q.made = 2
  const supply = j.nations.view.stores[forge.id].stock
  supply.fruit = 1
  const old = hireTarget(q, 0)
  assert.ok(j.join(forge, 'archer'))
  const squad = sendFieldOrder(b, 0, [0], {x:forge.x,y:forge.y,mission:'guard',site:forge.site,post:-1})
  assert.equal(squad, 1)
  const group = receivingSquad(forge, b.teams[0].squads)
  assert.equal(group, squad)
  guilds.act(false, old)
  assert.ok(!guilds.view.members.some(k => k.kind === 'mercy'))
  assert.equal(supply.fruit, 1)
  guilds.act(false, hireTarget(q, group))
  assert.ok(!supply.fruit)
  const k = guilds.view.members.find(k => k.kind === 'mercy')!
  assert.equal(b.units(0)[k.soldier!].group, group)
  const hire = j.reports.at(-1)
  assert.ok(hire?.kind === 'hire' && hire.squad === group && hire.cost === 'fruit')
})

test('First piercing fire reports actual targets once and retains the original instructor', () => {
  const { g, b, j, guilds, forge, square } = field()
  square(forge)
  b.land.occupy(forge.site, 0)
  forge.owner = 0
  const q = guilds.receive(forge, 'dragon', 'Suri')
  guilds.view.observed=['ironwing']
  q.established = -100
  guilds.receive(forge, 'wolf', 'Edda')
  guilds.receive(forge, 'storm', 'Nora')
  assert.equal(q.unit, 'ironwing')
  guilds.act(false, hireTarget(q, 0))
  const u = b.units(0)[0], k = guilds.member(u)!
  assert.equal(k.leader, 'Suri')
  const foes = [130, 220].map(dx => j.unliving.spawn('revenant', {x:u.x+dx, y:u.y}, 0))
  for (let i=0; i<2; i++) {
    g.tick = k.ready
    guilds.sorties.fight(k, u, forge)
    assert.ok(k.cast)
    g.tick += k.cast.wind
    guilds.sorties.fight(k, u, forge)
  }
  assert.ok(foes.every(m => m.hp < m.max))
  const hits = j.reports.filter(e => e.kind === 'piercing')
  assert.equal(hits.length, 1)
  assert.equal(hits[0].hits, 2)
  assert.equal(hits[0].name, 'Suri')
})
