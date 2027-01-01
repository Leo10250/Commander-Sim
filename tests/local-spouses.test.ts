import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { CampaignSave } from '../src/game/campaignSave'
import { defaultPlan, type Scenario } from '../src/game/content'
import type { Estate } from '../src/game/estateRules'
import { SIDES, foe, type Vec } from '../src/game/model'
import { advancePeople, peopleOrder, peopleView } from '../src/game/people'
import { adults, bond, favorite, type Adult, type personalActions } from '../src/game/peopleRules'
import { maxHealth } from '../src/game/vitals'
import { pack, unpackExpedition, unpackSolo } from '../src/game/wire'
import { townName } from '../src/view/frontierText'
import { rewardChanges } from '../src/view/rewardChanges'

function village(allied=false){
  const scenario:Scenario={seed:allied?351:342,growth:true,adventure:true,opening:true,
    expedition:allied||undefined,kingdoms:allied?'peace':undefined,plans:[defaultPlan(),defaultPlan()]}
  const g=new Battle(40,1,scenario,true),b=g.basin!,j=b.journey!,towns=b.frontier!.towns
  const [port,home]=towns
  const move=({x,y}:Vec)=>Object.assign(g.heroes[0],{x,y})
  const family=()=>peopleView(b)!.family
  const act=(action:typeof personalActions[number],person:number)=>
    peopleOrder(b,{action,person,serial:family()?.serial??0})
  const clock=(seconds:number)=>{
    for(let i=0;i<seconds;i++){g.tick+=60;advancePeople(b)}
  }
  const frame=()=>allied?unpackExpedition(pack(g)):unpackSolo(pack(g))
  const claim=()=>{
    b.land.occupy(home.site,0)
    home.owner=0
    j.seat=home.id
    assert.ok(j.opening!.construction.held(home))
  }
  const date=(who:Adult)=>{
    assert.ok(who.role==='local'&&who.age>=18)
    move(towns[who.town])
    const bag:Estate=j.opening!.estate??={pack:{},serial:0,rocks:{},farms:[]}
    const good=favorite[who.craft]
    bag.pack[good]=1
    assert.ok(act('visit',who.id))
    assert.ok(!act('date',who.id))
    assert.ok(act('gift',who.id))
    assert.equal(bag.pack[good],undefined)
    assert.ok(act('date',who.id))
    assert.ok(!act('propose',who.id))
  }
  const marry=(who:Adult)=>{
    date(who)
    clock(20)
    assert.ok(act('visit',who.id))
    assert.equal(bond(family(),who.id).favor,75)
    assert.ok(act('propose',who.id))
    const spouse=family()!.spouse!
    assert.deepEqual(spouse.person,who)
    assert.equal(spouse.grant,undefined)
    assert.equal(spouse.service,0)
    const news=j.reports.at(-1)
    assert.ok(news?.kind==='family'&&news.state==='married'&&news.craft===who.craft&&news.name===who.name)
    return spouse
  }
  return {g,b,j,scenario,port,home,towns,move,family,act,clock,frame,claim,date,marry}
}

for(const [craft,job,gain] of [
  ['harvest','farmer',[1,0,0,0]], ['forge','smith',[0,1,0,0]],
  ['market','trader',[0,0,2,0]], ['watch','scout',[0,0,0,3]],
] as const)
  test('Marrying a local '+job+' gives one benefit every 30 seconds and skips turns under siege',()=>{
    const {j,b,home,port,towns,claim,marry,frame,clock}=village()
    claim()
    const town=craft==='forge'?towns.find(t=>t.site===4)!:craft==='watch'?port:home
    const who=adults(town,[]).find(p=>p.role==='local'&&p.craft===craft)!
    const stock=j.wealth.stores[home.id].stock
    stock.fruit=stock.steel=0
    const balance=()=>[stock.fruit??0,stock.steel??0,j.wealth.crown.coins,b.teams[0].points]
    const start=balance()
    const spouse=marry(who)
    const check=(n:number)=>{
      assert.deepEqual(balance(),start.map((v,i)=>v+n*gain[i]))
      assert.equal(spouse.service,n*Math.max(...gain))
      assert.deepEqual(j.opening!.estate!.pack,{})
    }
    clock(29)
    check(0)
    const before=frame()
    clock(1)
    check(1)
    const after=frame()
    const rows=rewardChanges(before,after,0).filter(r=>r.source.includes(who.name))
    assert.deepEqual(rows.map(r=>r.amount),[spouse.service])
    assert.ok(!rows[0].ambient)
    home.danger=true
    clock(30)
    check(1)
    home.danger=false
    clock(29)
    check(1)
    clock(1)
    check(2)
  })

test('A farmer supplies the capital first and switches stores immediately when its flag falls',()=>{
  const {b,j,home,port,claim,marry,clock,frame}=village()
  claim()
  port.owner=b.wilderness[port.wild].owner=0
  const farmer=adults(home,[]).find(p=>p.craft==='harvest')!
  const spouse=marry(farmer)
  const capital=j.wealth.stores[home.id],other=j.wealth.stores[port.id]
  capital.stock.fruit=other.stock.fruit=0
  clock(30)
  assert.deepEqual([capital.stock.fruit,other.stock.fruit,spouse.serviceTown],[1,0,home.id])
  clock(29)
  const before=frame()
  // The frontier still shows the old owner between banner and town updates.
  b.land.occupy(home.site,1)
  clock(1)
  assert.deepEqual([capital.stock.fruit,other.stock.fruit,spouse.serviceTown],[1,1,port.id])
  const after=frame(),rows=rewardChanges(before,after,0).filter(r=>r.source.includes(farmer.name))
  assert.equal(rows.length,1)
  assert.ok(rows[0].source.includes(townName(port)))
  other.stock.fruit++ // An unrelated delivery of the same size.
  clock(1)
  assert.ok(!rewardChanges(after,frame(),0).some(r=>r.source.includes(farmer.name)))
})

test('A farmer waits for a flag, skips a full store and resumes the same work clock after loading',async()=>{
  const {g,j,scenario,home,claim,marry,clock,frame}=village()
  const save=new CampaignSave(g,scenario)
  const farmer=adults(home,[]).find(p=>p.craft==='harvest')!
  const spouse=marry(farmer)
  clock(30)
  assert.equal(spouse.worked,0)
  claim()
  const store=j.wealth.stores[home.id]
  store.stock={fruit:8}
  clock(30)
  assert.equal(store.stock.fruit,9)
  clock(29)
  const before=frame()
  clock(1)
  assert.equal(store.stock.fruit,9)
  assert.equal(spouse.service,1)
  assert.ok(!rewardChanges(before,frame(),0).some(r=>r.source.includes(farmer.name)))
  store.stock.fruit=7
  clock(29)
  assert.equal(store.stock.fruit,7)
  const data=await save.write({intel:{},feed:{}})
  const restored=(await CampaignSave.read(data)).save.battle,b=restored.basin!
  const saved=peopleView(b)!.family!.spouse!
  assert.deepEqual(saved,spouse)
  restored.tick+=60
  advancePeople(b)
  assert.equal(saved.service,2)
  assert.equal(b.journey!.wealth.stores[home.id].stock.fruit,8)
})

test('A local healer treats nearby wounded during a siege, counting only HP actually restored',()=>{
  const {g,b,j,home,port,move,claim,marry,clock,frame}=village()
  claim()
  const healer=adults(port,[]).find(p=>p.craft==='refuge')!
  const spouse=marry(healer)
  move({x:home.x+330,y:home.y})
  home.danger=true
  const h=g.heroes[0],cap=maxHealth(h)
  h.hp=cap-35
  assert.ok(j.join(home,'pike'))
  const u=b.units(0)[b.teams[0].muster!.entered-1],full=u.hp
  u.hp-=16
  assert.ok(j.join(home,'catapult'))
  const engine=b.units(0)[b.teams[0].muster!.entered-1]
  engine.hp=1
  g.army.refreshRoster(b)
  clock(5)
  assert.equal(spouse.service,0)
  const before=frame()
  clock(1)
  assert.deepEqual([h.hp,u.hp,spouse.service],[cap-3,full-2,46])
  const rows=rewardChanges(before,frame(),0).filter(r=>r.source.includes(healer.name))
  assert.deepEqual(rows.map(r=>r.amount),[46])
  clock(6)
  assert.deepEqual([h.hp,u.hp,spouse.service],[cap,full,51])
  clock(6)
  assert.equal(spouse.service,51)
  h.x++
  h.hp-=20
  clock(6)
  assert.equal(h.hp,cap-20)
  assert.equal(engine.hp,1)
  assert.equal(spouse.service,51)
})

test('2P can marry Ashwick’s farmer while visiting, ending the rival courtship and only supplying Redwake',()=>{
  const {g,b,j,home,port,move,act,family,clock,frame,date}=village(true)
  b.creatures=[]
  b.wilderness[port.wild].guards=0
  const farmer=adults(home,[]).find(p=>p.craft==='harvest')!
  for(const seat of SIDES)g.asCaptain(seat,()=>{
    const town=seat?port:home
    move(town)
    assert.ok(j.found(-1))
    assert.equal(b.realms!.owner(town),seat)
    j.wealth.stores[town.id].stock={fruit:1}
    date(farmer)
  })
  clock(20)
  for(const seat of SIDES)g.asCaptain(seat,()=>assert.ok(act('visit',farmer.id)))
  g.asCaptain(1,()=>assert.ok(act('propose',farmer.id)))
  assert.equal(family()!.dating,undefined)
  assert.ok(!act('date',farmer.id))
  assert.ok(!act('propose',farmer.id))
  assert.ok(act('accept',farmer.id))
  clock(29)
  const before=SIDES.map(seat=>g.asCaptain(seat,frame))
  clock(1)
  for(const seat of SIDES)g.asCaptain(seat,()=>{
    const next=frame(),view=next.basin!.journey!,people=view.people!
    assert.deepEqual(view.pledged,[foe(seat)])
    assert.equal(people.family?.spouse?.service,seat?1:undefined)
    assert.equal(people.otherSpouse,seat?undefined:farmer.id)
    const rows=rewardChanges(before[seat],next,0).filter(r=>r.source.includes(farmer.name))
    assert.deepEqual(rows.map(r=>r.amount),seat?[1]:[])
  })
  assert.equal(j.wealth.stores[home.id].stock.fruit,1)
  assert.equal(j.wealth.stores[port.id].stock.fruit,2)
})
