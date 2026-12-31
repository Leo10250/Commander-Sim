import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { deployTrial } from '../src/game/warTrial'
import { pack, unpackSolo } from '../src/game/wire'
import { RoadFeed } from '../src/view/roadFeed'

function ashwick(){
  const g=new Battle(40,1,{seed:351,growth:true,adventure:true,opening:true,plans:[defaultPlan(),defaultPlan()]},true)
  deployTrial(g,'aldric')
  const b=g.basin!,t=b.frontier!.towns[1],h=g.heroes[0],j=b.journey!,army=j.banners!
  const [aldric,mara]=b.frontier!.view.fellowship!
  assert.equal(aldric.name,'Aldric')
  assert.ok(j.founded && j.captainTrial)
  assert.equal(j.stewards?.length,0)
  const appoint=(slot:number)=>assert.ok(army.order({action:'captain',town:t.id,slot}))
  appoint(aldric.index)
  const hall=j.stewards![0]
  // Isolate time on duty from normal trade, births and world encounters.
  function work(seconds:number){
    for(let i=0;i<seconds*10;i++){
      g.tick+=6
      j.stewardService!.advance()
    }
  }
  return {b,g,j,t,h,army,hall,work,appoint,aldric,mara}
}

test('The lodge brings real residents, trains a local soldier and reports only what happened during the trip',()=>{
  const {b,g,j,t,h,army,hall,work}=ashwick()
  const guards=army.posts.find(p=>p.town===t.id)!.slots.map(i=>b.units(0)[i])
  const serials=guards.map(u=>u.serial)
  const population=t.population, start=t.prosperity
  work(19)
  assert.equal(t.population,population)
  h.x=t.x+700
  work(1)
  assert.equal(hall.stage,1)
  assert.equal(t.population,population+2)
  assert.equal(t.prosperity,start+15)
  assert.equal(hall.trained,0)
  work(25)
  assert.equal(hall.trained,1)
  assert.ok(guards.some(u=>u.kind==='healer'))
  assert.deepEqual(guards.map(u=>u.serial),serials)
  assert.equal(t.population,population+5)
  Object.assign(h,{x:hall.x,y:hall.y})
  h.hp-=80
  const hp=h.hp
  work(4)
  assert.ok(h.hp>hp && hall.healed>=h.hp-hp)
  const view=unpackSolo(pack(g)).basin!.journey!
  assert.equal(view.stewards![0].stage,2)
  const report=view.reports!.find(e=>e.kind==='steward'&&e.event==='return')
  assert.ok(report?.kind==='steward')
  assert.equal(report.before?.population,population)
  assert.equal(report.after.population,population+5)
  assert.equal(report.after.trained,1)
  const feed=new RoadFeed()
  assert.equal(feed.update(g.round,g.tick,view.reports!,true),undefined)
  assert.equal(feed.update(g.round,g.tick+1,[],false)?.id,report.id)
  assert.equal(feed.entries.length,view.reports!.length)
  work(40)
  assert.equal(hall.stage,3)
  assert.equal(t.population,population+10)
  assert.equal(t.prosperity,start+100)
  assert.equal(j.reports.filter(e=>e.kind==='steward'&&e.event==='return').length,1)
})

test('A siege, a recall and a change of captain preserve the town’s work without paying twice',()=>{
  const {j,t,hall,work,appoint,aldric,mara}=ashwick()
  work(12)
  t.danger=true
  work(15)
  assert.equal(hall.seconds,8)
  t.danger=false
  work(8)
  assert.equal(hall.defenses,1)
  assert.equal(hall.stage,1)
  const population=t.population
  appoint(-1)
  work(40)
  assert.equal(hall.state,'vacant')
  assert.equal(hall.seconds,25)
  appoint(mara.index)
  work(1)
  assert.equal(hall.gift,'volley')
  assert.equal(hall.slot,mara.index)
  assert.equal(aldric.rank,0)
  assert.equal(j.stewards!.length,1)
  assert.equal(t.population,population)
  assert.equal(hall.seconds,24)
})

test('Short boundary crossings do not generate repeated homecomings and an all-in order pauses service',()=>{
  const {h,t,j,hall,work,army,appoint,aldric}=ashwick()
  for(let n=0;n<3;n++){
    h.x=t.x+620
    work(1)
    h.x=t.x
    work(1)
  }
  assert.ok(!j.reports.some(e=>e.kind==='steward'&&e.event==='return'))
  assert.ok(army.order({action:'all'}))
  work(35)
  assert.equal(hall.state,'away')
  assert.equal(hall.seconds,14)
  appoint(-1)
  appoint(aldric.index)
  assert.equal(army.all,false)
  work(14)
  assert.equal(hall.stage,1)
})
