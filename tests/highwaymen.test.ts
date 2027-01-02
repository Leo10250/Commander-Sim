import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { trunk } from '../src/game/kingsRoad'
import { MID, dist2 } from '../src/game/model'

function world(trial?:'crossing'|'orchards'|'highroad'){
  const g=new Battle(40,1,{seed:351,growth:true,adventure:true,plans:[defaultPlan(),defaultPlan()]},true)
  const b=g.basin!,j=b.journey!,f=b.frontier!,road=trunk()!
  if(trial)j.crossing.trial(trial)
  const cart=f.wagons.find(w=>w.from===road.from&&w.to===road.to||w.from===road.to&&w.to===road.from)!
  const until=(done:()=>boolean,limit:number)=>{
    for(let i=0;i<limit&&!done();i++)g.advance()
    assert.ok(done())
  }
  return {b,g,f,j,road,cart,until}
}

test('The first ordinary crossing sends real camp defenders even when the camp was asleep',()=>{
  const {b,f,j,road,until}=world()
  assert.equal(j.road.watch,undefined)
  until(()=>!!j.road.watch,390)
  const watch=j.road.watch!,camp=f.towns[watch.from]
  assert.equal(watch.y,road.bridge)
  assert.equal(watch.men.length,3)
  assert.equal(b.wilderness[camp.wild].guards,1)
  assert.equal(b.wild.militia(camp.wild).length,1)
})

test('A moving wagon gives time to intervene. Killing the thief recovers its cargo and market visit',()=>{
  const {g,b,j,cart,road,until}=world('crossing')
  const watch=j.road.watch!
  assert.equal(watch.men.length,3)
  until(()=>!!watch.grab,360)
  const start=g.tick
  assert.equal(cart.load,4)
  until(()=>!!watch.thief,180)
  assert.ok(g.tick-start>=60)
  assert.equal(cart.load,0)
  until(()=>cart.x<MID.x-15,90)
  assert.equal(j.road.stops.length,0)
  const thief=b.creatures.find(m=>m.id===watch.thief)!
  b.wild.damage(thief,thief.hp+10,0,true,true)
  const renown=b.teams[0].renown
  until(()=>cart.load===4,12)
  assert.ok(b.teams[0].renown>renown)
  assert.equal(j.road.stops.find(s=>s.y===road.bridge)?.visits,1)
  assert.equal(watch.thief,undefined)
})

test('Cutting the bridge moves the same ambush upriver. An escaping thief returns to duty alive',()=>{
  const {b,j,f,road,cart,until}=world('crossing')
  const watch=j.road.watch!,ids=[...watch.men],home=f.towns[watch.from]
  j.crossing.act()
  until(()=>watch.y===road.alternate,72)
  assert.deepEqual(watch.men,ids)
  assert.equal(cart.load,4)
  until(()=>!!watch.thief,700)
  const thief=b.creatures.find(m=>m.id===watch.thief)!
  assert.ok(Math.abs(thief.y-road.alternate)<160)
  // The rider can take hits en route. Rejoining the garrison must not heal them.
  const stolenAt=thief.hp
  until(()=>dist2(thief,home)<90**2,720)
  const hp=thief.hp
  assert.ok(hp<=stolenAt)
  until(()=>!j.road.watch,90)
  assert.ok(b.wild.militia(home.wild).includes(thief))
  assert.equal(thief.hp,hp)
  assert.ok(hp>0)
  assert.equal(cart.load,0)
  assert.equal(j.road.stops.length,0)
})

test('Taking the camp interrupts an unfinished robbery without a payout',()=>{
  const {g,b,f,j,cart,until}=world('crossing')
  const watch=j.road.watch!,camp=f.towns[watch.from]
  until(()=>!!watch.grab,360)
  for(const u of b.wild.militia(camp.wild))b.wild.clash(u,u.hp)
  b.wilderness[camp.wild].owner=camp.owner=0
  const renown=b.teams[0].renown
  for(let i=0;i<100;i++)g.advance()
  assert.equal(watch.grab,undefined)
  assert.equal(watch.thief,undefined)
  assert.equal(cart.load,4)
  assert.equal(b.teams[0].renown,renown)
})

test('The city starts reveal the local gate and a departing trade wagon',()=>{
  for(const mode of ['orchards','highroad'] as const){
    const {b,g,f,road,cart}=world(mode)
    const town=f.towns[mode==='orchards'?road.to:road.from]
    assert.equal(cart.from,town.id)
    assert.ok(b.survey[0].live(town)&&b.survey[0].live(cart))
    assert.ok(dist2(g.heroes[0],cart)<90**2)
  }
})
