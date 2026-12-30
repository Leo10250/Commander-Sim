import assert from 'node:assert/strict'
import test from 'node:test'
import {Battle} from '../src/game/battle'
import {defaultPlan,type Mob} from '../src/game/content'
import {sendFieldOrder} from '../src/game/fieldCommand'
import {placeWagon,trunk} from '../src/game/kingsRoad'
import {deployTrial} from '../src/game/warTrial'

test('The watch calls for one real shipment, respecting traffic, danger and merchant stock',()=>{
  const g=new Battle(40,1,{seed:351,growth:true,adventure:true,plans:[defaultPlan(),defaultPlan()]},true)
  const b=g.basin!,j=b.journey!,f=b.frontier!,r=trunk()!
  const origin=f.towns[r.from],stock=j.nations.view.stores[r.from].stock
  const carts=f.wagons,first=carts.find(w=>w.from===r.from&&w.to===r.to)!
  const steel=stock.steel!,count=carts.length
  assert.ok(first.load&&steel)
  j.crossing.signal(r.bridge)
  assert.equal(carts.length,count)
  carts.splice(carts.indexOf(first),1)
  origin.danger=true
  j.crossing.signal(r.bridge)
  assert.equal(carts.length,count-1)
  assert.equal(stock.steel,steel)
  origin.danger=false
  j.crossing.signal(r.bridge)
  assert.equal(carts.length,count)
  assert.equal(carts.at(-1)?.cargo,'steel')
  assert.equal(stock.steel,steel-1)
  carts.pop()
  j.crossing.signal(r.bridge)
  assert.equal(carts.length,count-1)
  assert.equal(stock.steel,steel-1)
})

function crossing(){
  const g=new Battle(40,1,{seed:351,growth:true,adventure:true,plans:[defaultPlan(),defaultPlan()]},true)
  deployTrial(g,'pursuit')
  const b=g.basin!,j=b.journey!,p=j.patrol,road=j.road,r=trunk()!,carts=b.frontier!.wagons
  const step=(n:number)=>{for(let i=0;i<n;i++)g.advance()}
  step(12)
  assert.ok(p.dispatch())
  const watch=p.view.watch!,company=b.units(0).filter(u=>u.hp&&u.group===watch.id)
  // Keep the archers out of range so no earlier arrow tags the cutter.
  for(const u of company)if(u.kind==='horseBow'||u.kind==='archer')u.x+=650
  const guard=company.find(u=>u.kind==='pike')!
  const cart=carts.find(w=>w.kind==='trade'&&w.from===r.from&&w.to===r.to)!
  const band=road.watch!.men.map(id=>b.creatures.find(m=>m.id===id)!)
  function grab(){
    for(let i=0;i<90&&!road.watch?.grab;i++)g.advance()
    const cutter=band.find(m=>m.id===road.watch?.grab?.id)!
    assert.ok(cutter&&cutter.hp===cutter.max&&cart.load)
    return cutter
  }
  function strike(m:Mob,byGuard:boolean){
    Object.assign(byGuard?guard:g.heroes[0],{x:m.x,y:m.y+20})
    b.wild.damage(m,m.hp+500,0,true,!byGuard,byGuard?guard:undefined)
  }
  function stop(cutter:Mob){
    for(const m of band)strike(m,m===cutter)
    step(12)
    assert.ok(!road.watch&&road.peace&&!road.peace.visits)
    assert.ok(!road.outcome&&!watch.conclusion)
  }
  function pass(){
    for(let i=0;i<150&&!road.peace?.visits;i++)g.advance()
    assert.equal(road.peace?.visits,1)
  }
  const order=(x:number)=>sendFieldOrder(b,0,company.map(u=>u.slot),{x,y:watch.y,post:-1,site:-1,mission:'guard'})
  return {g,p,road,r,watch,carts,cart,band,grab,strike,stop,pass,order,step}
}

test('A company that clears the bridge before any merchant is attacked earns peace alone',()=>{
  const {r,cart,band,strike,road,pass,watch,step}=crossing()
  placeWagon(cart,0)
  cart.stopped=true
  step(12)
  assert.ok(!road.watch?.grab)
  for(const m of band)strike(m,true)
  placeWagon(cart,r.mid-135)
  cart.stopped=false
  pass()
  assert.ok(!road.outcome&&!watch.conclusion&&!watch.notes.some(n=>n.kind==='saved'))
})

test('When the ruler stops the theft, guards fighting the other raiders get no cargo credit',()=>{
  const {band,grab,strike,pass,road,watch}=crossing()
  const cutter=grab()
  for(const m of band)strike(m,m!==cutter)
  pass()
  assert.ok(!road.outcome&&!watch.conclusion&&!watch.notes.some(n=>n.kind==='saved'))
})

test('A glancing hit does not count as stopping a theft',()=>{
  const {g,band,grab,strike,pass,road,watch}=crossing()
  const cutter=grab(),b=g.basin!
  const guard=b.units(0).find(u=>u.group===watch.id)!
  b.wild.damage(cutter,1,0,false,false,guard)
  for(const m of band)strike(m,false)
  pass()
  assert.ok(!road.outcome&&!watch.conclusion)
})

test('A guard stops an actual grab, then the same intact shipment confirms the rescue at the bridge',()=>{
  const {grab,stop,pass,cart,road,watch,g}=crossing()
  const load=cart.load
  stop(grab())
  pass()
  assert.equal(cart.load,load)
  assert.equal(road.outcome?.kind,'saved')
  assert.equal(road.outcome?.watchSince,watch.since)
  assert.equal(watch.conclusion,'saved')
  assert.deepEqual(watch.notes.filter(n=>n.kind==='saved').map(n=>n.at),[g.tick])
})

for(const change of ['wagon','quantity','goods'])test('Changing the '+change+' invalidates credit for the shipment Mara defended',()=>{
  const {grab,stop,cart,carts,pass,road,watch}=crossing()
  stop(grab())
  if(change==='wagon')carts.splice(carts.indexOf(cart),1,{...cart})
  if(change==='quantity')cart.load--
  if(change==='goods')cart.cargo=cart.cargo==='fruit'?'steel':'fruit'
  pass()
  assert.ok(!road.outcome&&!watch.conclusion)
})

test('Reassigning the company immediately before the blow revokes credit even if the banner number stays',()=>{
  const {grab,stop,pass,order,road,watch}=crossing()
  const cutter=grab()
  assert.equal(order(watch.x+800),watch.id)
  stop(cutter)
  pass()
  assert.ok(!road.outcome&&!watch.conclusion)
})

test('A new watch on the same bridge cannot inherit an earlier defense',()=>{
  const {grab,stop,pass,order,watch,p,step}=crossing()
  stop(grab())
  assert.equal(order(watch.x+800),watch.id)
  step(12)
  assert.equal(order(watch.x),watch.id)
  const next=p.view.watch!
  assert.ok(next.since>watch.since)
  pass()
  assert.ok(!next.conclusion&&!next.notes.some(n=>n.kind==='saved'))
})
