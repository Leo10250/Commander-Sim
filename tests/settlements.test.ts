import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { DAY_SECONDS } from '../src/game/campaignTime'
import { defaultPlan } from '../src/game/content'
import { nearResidents, residentFocus } from '../src/game/settlementTypes'
import { serveTown } from '../src/game/settlementService'
import { deployTrial } from '../src/game/warTrial'
import { pack, unpackSolo } from '../src/game/wire'
import { MOUNTAIN_SOURCE } from '../src/game/wealth'

function campaign(trial=false){
  const g=new Battle(40,1,{seed:351,growth:true,adventure:true,opening:true,plans:[defaultPlan(),defaultPlan()]},true)
  if(trial)deployTrial(g,'settlements')
  const b=g.basin!,j=b.journey!,f=b.frontier!,h=g.heroes[0]
  const [red,ash]=f.towns,people=f.settlements[1],life=ash.life!
  // Exercise local time and real event inputs separately from combat AI.
  function work(seconds:number,id=1){
    for(let i=0;i<seconds;i++){
      g.tick+=60-g.tick%60
      f.settlements[id].advance()
    }
  }
  return {g,b,j,f,h,red,ash,people,life,work}
}

test('Different histories in the same captain-free village produce different landmarks and actual services',()=>{
  const quiet=campaign()
  assert.equal(quiet.ash.owner,-1)
  assert.ok(quiet.f.towns.every(t=>t.life!.residents.length===2))
  assert.equal(quiet.j.stewards!.length,0)
  quiet.work(265)
  assert.equal(quiet.life.projects.length,0)
  quiet.work(450)
  const mill=quiet.life.projects[0]
  assert.equal(mill.kind,'harvest')
  assert.equal(mill.reason.why,'peace')
  assert.ok(mill.done)
  const pop=quiet.ash.population
  quiet.work(120)
  assert.equal(quiet.ash.population,pop+1)

  const {work,life,people,red,ash,b,g}=campaign()
  people.arrival(red,5,true,true)
  work(715)
  const house=life.projects[0]
  assert.equal(house.kind,'refuge')
  assert.equal(house.reason.from,0)
  assert.equal(house.reason.helped,true)
  assert.ok(life.residents.some(p=>p.from===red.id))
  assert.ok(house.done)
  ash.owner=1
  const rival=g.heroes[1]
  Object.assign(rival,{x:ash.x,y:ash.y,hp:150})
  work(7)
  assert.ok(rival.hp>150&&house.uses>0)
  assert.ok(life.history.some(r=>r.event==='changed'&&r.owner===1))
  assert.deepEqual(unpackSolo(pack(g)).basin!.frontier!.towns[ash.id].life!.projects[0].lead,house.lead)
  assert.equal(b.journey!.stewards!.length,0)
})

test('The same refugee wave can mean shelter to a healer and food to a grower',()=>{
  const healer=campaign(),grower=campaign()
  grower.red.life!.residents[1].craft='harvest'
  for(const {f,red,work} of [healer,grower]){
    f.settlements[red.id].arrival(f.towns.find(t=>t.culture==='forge')!,12,true)
    work(715,red.id)
    const project=red.life!.projects[0]
    assert.equal(project.reason.why,'refugees')
    assert.equal(project.reason.helped,undefined)
    assert.equal(project.lead.name,red.life!.residents[1].name)
  }
  assert.equal(healer.red.life!.active,'refuge')
  assert.equal(grower.red.life!.active,'harvest')
})

test('Real rescue and raid in the checkpoint are credited once. A trip back explains who did the work',()=>{
  const {j,f,h,ash,red,work,life}=campaign(true)
  const [gate]=red.life!.projects,[house]=life.projects
  assert.equal(gate.reason.why,'defenses')
  assert.equal(house.reason.why,'refugees')
  assert.equal(house.reason.count,5)
  assert.ok(gate.reason.helped&&house.reason.helped)
  assert.equal(j.stewards!.length,0)
  assert.ok(nearResidents(h,ash))
  work(1)
  Object.assign(h,{x:red.x,y:red.y})
  work(160)
  assert.equal(life.active,'refuge')
  assert.ok(house.done)
  Object.assign(h,{x:house.x,y:house.y})
  work(3)
  const report=j.reports.filter(e=>e.kind==='settlement'&&e.event==='return')
  assert.equal(report.length,1)
  assert.ok(report[0].kind==='settlement'&&report[0].lead.name===house.lead.name)
  assert.equal(f.towns[1].life?.active,'refuge')
})

test('A siege, a new ruler and new trade cannot rewrite the original reason or fast-forward a second project',()=>{
  const {h,red,g,work,b,f,j}=campaign(true)
  const first=red.life!.projects[0],seconds=first.seconds
  red.danger=true
  work(240,0)
  assert.equal(first.seconds,seconds)
  red.danger=false
  red.owner=1
  work(60,0)
  assert.equal(red.life!.active,'watch')
  Object.assign(h,{x:red.x,y:red.y})
  red.danger=true
  assert.equal(serveTown(b,red,first,0,0),0)
  g.tick+=360
  assert.equal(serveTown(b,red,first,0,0),1)
  red.danger=false
  const reason={...first.reason}
  for(let i=0;i<20;i++)j.nations.deliver(red.id,'steel',1)
  work(DAY_SECONDS*2-7,0)
  assert.equal(red.life!.projects.length,1)
  work(340,0)
  const second=red.life!.projects[1]
  assert.equal(second.kind,'forge')
  assert.ok(second.done)
  assert.deepEqual(first.reason,reason)
  assert.equal(first.lead.name,red.life!.residents[0].name)
  assert.notDeepEqual([first.x,first.y],[second.x,second.y])
  const store=j.wealth.stores[0]
  store.stock.steel=0
  work(150,0)
  assert.equal(store.stock.steel,1)
  assert.equal(f.towns[0].life!.active,'forge')
})

test('Highlanders settle once, keep their own trades and work only while the town is safe',()=>{
  for(const [name,good] of [['Runa','steel'],['Ivar','fruit']] as const){
    const {people,life,ash,work,j,f,g}=campaign()
    const population=ash.population,store=j.wealth.stores[ash.id]
    store.stock[good]=0
    assert.ok(people.welcomeHighlander(name))
    assert.equal(people.welcomeHighlander(name),false)
    assert.equal(f.settlements[0].welcomeHighlander(name),false)
    assert.equal(ash.population,population+1)
    assert.equal(life.settlers,1)
    assert.equal(life.history.filter(e=>e.event==='highlander'&&e.name===name).length,1)
    const resident=life.residents.at(-1)!
    assert.equal(residentFocus(ash,ash).resident,resident)
    assert.equal(resident.from,MOUNTAIN_SOURCE)
    assert.equal(resident.craft,good==='steel'?'forge':'harvest')
    work(179)
    ash.danger=true
    work(10)
    assert.equal(store.stock[good],0)
    ash.danger=false
    work(1)
    assert.equal(store.stock[good],1)
    assert.equal(life.trade,0)
    assert.equal(resident.highland?.made,1)
    assert.deepEqual(unpackSolo(pack(g)).basin!.frontier!.towns[ash.id].life!.residents.at(-1),resident)
    store.stock[good]=9
    work(210)
    assert.equal(store.stock[good],9)
    store.stock[good]=6
    work(2)
    assert.equal(store.stock[good],7)
    assert.equal(life.history.filter(e=>e.event==='firstBatch').length,1)
    people.mountainDelivery()
    assert.equal(life.trade,1)
    assert.equal(life.history.at(-1)?.from,MOUNTAIN_SOURCE)
  }
})

test('An actual trader can tip a close decision. Market supply is earned by later outside deliveries',()=>{
  const village=campaign()
  const {life,ash,j,work,people}=village
  const other=campaign()
  // Both villages take in the same nine shipments. One has a trader
  // among its founders and one has a smith.
  life.residents[1].craft='market'
  for(let i=0;i<9;i++){
    people.delivery(0,'fruit')
    other.people.delivery(0,'fruit')
  }
  work(715)
  other.work(715)
  assert.equal(other.life.active,'harvest')
  assert.equal(life.active,'market')
  const store=j.wealth.stores[ash.id]
  store.stock[store.specialty]=1
  people.delivery(0,'glass')
  people.delivery(0,'glass')
  people.delivery(ash.id,'glass')
  work(3)
  assert.equal(store.stock[store.specialty],1)
  people.delivery(0,'glass')
  work(2)
  assert.equal(store.stock[store.specialty],2)
  assert.equal(life.projects[0].uses,1)
})
