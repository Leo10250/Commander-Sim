import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { deployTrial } from '../src/game/warTrial'
import { pack, unpackSolo } from '../src/game/wire'

function town(trial:'ashwick'|'homecoming'='homecoming'){
  const g=new Battle(40,1,{seed:351,growth:true,adventure:true,opening:true,plans:[defaultPlan(),defaultPlan()]},true)
  deployTrial(g,trial)
  const b=g.basin!,j=b.journey!,f=b.frontier!,t=f.towns[1],h=g.heroes[0],m=j.memory!
  const [aldric,mara]=f.view.fellowship!
  const appoint=(slot:number)=>assert.ok(j.banners!.order({action:'captain',town:t.id,slot}))
  if(trial==='ashwick')appoint(aldric.index)
  const lodge=j.stewards![0]
  // Run the frontier service in isolation so trade, threats and trips are explicit.
  function work(seconds:number){
    for(let i=0;i<seconds*10;i++){
      g.tick+=6
      j.stewardService!.advance()
    }
  }
  return {g,j,t,h,m,aldric,mara,lodge,appoint,work}
}

test('Aldric needs time on duty to teach Mira. An early recall keeps the dispensary and pauses lessons',()=>{
  const {t,h,m,aldric,lodge,appoint,work}=town('ashwick')
  work(74)
  assert.equal(lodge.stage,0)
  work(1)
  assert.equal(lodge.stage,1)
  work(75)
  assert.equal(m.apprentice,'Mira')
  appoint(-1)
  Object.assign(h,m.lodge)
  const wounded=h.hp-=80
  work(180)
  assert.ok(h.hp>wounded)
  assert.equal(m.reason,'captain')
  assert.equal(m.successor,undefined)
  appoint(aldric.index)
  work(119)
  assert.equal(m.successor,undefined)
  work(1)
  assert.equal(m.successor,'Mira')
  assert.equal(m.independent,undefined)
  assert.equal(t.rank,1)
  appoint(-1)
  assert.ok(m.independent)
})

test('Cottages have a visible construction phase and an honest homecoming after Aldric leaves',()=>{
  const {g,j,t,h,m,lodge,appoint,work}=town()
  appoint(-1)
  const people=t.population
  h.x=t.x+850
  work(89)
  assert.equal(m.districts.length,0)
  work(2)
  assert.equal(m.districts[0].kind,'homes')
  assert.equal(m.districts[0].done,undefined)
  t.danger=true
  work(90)
  assert.equal(m.seconds,91)
  t.danger=false
  work(59)
  assert.ok(m.districts[0].done)
  assert.equal(t.population,people+4)
  Object.assign(h,{x:lodge.x,y:lodge.y})
  const wounded=h.hp-=100
  work(6)
  assert.ok(m.treated>0&&h.hp>wounded)
  const view=unpackSolo(pack(g)).basin!.journey!
  assert.equal(view.memory!.successor,'Mira')
  assert.equal(view.memory!.districts[0].done,m.districts[0].done)
  const report=view.reports!.find(e=>e.kind==='memory'&&e.event==='return')
  assert.ok(report?.kind==='memory')
  assert.deepEqual(report.changes,['homes'])
  assert.equal(report.before,people)
  assert.equal(report.population,people+4)
  assert.equal(j.reports.filter(e=>e.kind==='steward'&&e.event==='return').length,0)
})

test('Even a long wait for supplies cannot collapse the orchard, sanctuary and medicine route into one event',()=>{
  const {g,j,t,m,appoint,work}=town()
  appoint(-1)
  const stock=j.wealth.stores[t.id].stock
  stock.fruit=0
  work(780)
  assert.equal(m.reason,'fruit')
  assert.equal(m.seconds,300)
  stock.fruit=4
  work(59)
  assert.equal(m.districts[1].done,undefined)
  work(1)
  assert.ok(m.districts[1].done)
  work(320)
  assert.equal(m.reason,'trade')
  assert.equal(m.seconds,600)
  t.visits++
  work(1)
  assert.equal(m.reason,'trade')
  t.lastTrade=g.tick
  work(60)
  assert.ok(m.districts[2].done)
  assert.equal(m.delivered,0)
  work(30)
  assert.equal(m.cart?.to,0)
  work(60)
  assert.equal(m.delivered,1)
  assert.equal(m.history.at(-1)?.event,'delivered')
})

test('Occupation suspends growth. A different captain can build alongside Mira without duplicating the lodge',()=>{
  const {j,t,m,aldric,mara,lodge,appoint,work}=town()
  appoint(mara.index)
  assert.equal(lodge.persisted,true)
  assert.ok(m.independent)
  work(80)
  assert.equal(j.stewards![0].stage,1)
  t.orcs=true
  work(180)
  assert.equal(m.reason,'lost')
  assert.equal(m.seconds,80)
  t.orcs=false
  work(70)
  assert.ok(m.districts[0].done)
  assert.equal(m.successor,'Mira')
  const people=t.population
  appoint(aldric.index)
  work(1)
  assert.equal(j.stewards![0],lodge)
  assert.equal(j.stewards!.length,2)
  assert.equal(t.population,people)
  assert.equal(m.history.filter(e=>e.event==='successor').length,1)
})
