import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { starOrder, type StarOrder } from '../src/game/starAge'
import { repairQuote, setHP } from '../src/game/starDefense'
import { advanceNetwork, localCost, localInterval } from '../src/game/starNetwork'
import { containStreet, streetWaypoint } from '../src/game/starStreet'
import { deployTrial } from '../src/game/warTrial'
import { stock } from '../src/game/wealth'

function start(network=true){
  const game=new Battle(40,1,{
    seed:351,growth:true,opening:true,adventure:true,staged:true,plans:[defaultPlan(),defaultPlan()],
  },true)
  const step=deployTrial(game,'starAge',undefined,{street:true,auto:false,consent:false,construction:true,defense:true,network})
  if(typeof step!=='function')throw Error('trial unavailable')
  const b=game.basin!,v=b.starAge!,w=v.works!,n=v.network!
  const order=(o:StarOrder)=>starOrder(b,o)
  // Drive just the road and work clocks for precise arrival boundaries.
  const run=(ticks=1)=>{for(let i=0;i<ticks;i++){game.tick++;advanceNetwork(b,v)}}
  return {b,v,w,n,game,step,order,run}
}

test('5B-2 stays single-city. Three-town orders start manual and spend real fruit only once',()=>{
  assert.equal(start(false).v.network,undefined)
  const {b,n,v,w,game,step,order}=start()
  assert.equal(n.auto||n.trade,false)
  assert.equal(n.routes.length,6)
  const [home,ash,forge]=n.towns
  const store=b.journey!.nations.view.stores[ash.id]
  const fruit=stock(store,'fruit')
  order('net:work:1:garden')
  order('net:work:1:garden')
  assert.equal(ash.pending,undefined)
  order('net:work:1:garden')
  order('net:work:12:foundry')
  order('net:ship:1:0:fruit')
  order('net:ship:1:12:fruit')
  assert.equal(n.trips.length,1)
  assert.equal(stock(store,'fruit'),fruit-1)
  assert.equal(w.kit,10)
  assert.equal(home.kit,10)
  assert.equal(v.nectar,0)
  assert.equal(ash.kit,4)
  for(let i=0;i<16*60;i++){game.advance(true);step()}
  assert.equal(n.delivered,1)
  assert.equal(v.nectar,1)
  assert.ok(n.log.find(e=>e.event==='delivered'&&e.amount===2&&e.amountDew))
  assert.deepEqual(ash.built,['garden'])
  assert.deepEqual(forge.built,['foundry'])
  assert.equal(w.done.length,0)
  assert.equal(ash.population,b.frontier!.towns[ash.id].population)
  assert.equal(ash.tech[0],'graft')
  assert.equal(forge.tech[0],'rivets')
  assert.deepEqual(home.tech,[])
})

test('manual repairs and freight draw from one capital stock even before resuming',()=>{
  const {w,n,order,game}=start()
  w.kit=5
  setHP(w,'hall',0,game.tick)
  order('repair:hall')
  assert.equal(w.kit,2)
  assert.equal(n.towns[0].kit,2)
  assert.equal(n.towns[0].canExport,false)
  order('net:ship:0:1:kit')
  assert.equal(n.trips.length,0)
  assert.equal(w.kit,2)
})

test('a student can pass on the skill after the workshop and the 8s lesson, not before',()=>{
  const {n,w,order,run,game}=start()
  const [home,ash,forge]=n.towns
  order('net:work:12:foundry')
  run(14*60+1)
  order('net:ship:12:1:rivets')
  assert.equal(n.trips[0].teacher,forge.master)
  run(n.trips[0].remaining+5)
  assert.equal(ash.lesson?.tech,'rivets')
  order('net:ship:12:0:rivets')
  order('net:ship:1:0:rivets')
  assert.equal(n.trips.length,0)
  assert.equal(localCost(ash),4)
  run(ash.lesson!.end-game.tick)
  assert.equal(localCost(ash),3)
  assert.equal(forge.activeTeacher,false)
  order('net:ship:1:0:rivets')
  order('net:ship:12:0:rivets')
  assert.equal(n.trips.length,1)
  setHP(w,'hall',0,game.tick)
  assert.equal(repairQuote(w,'hall').cost,3)
  run(25*60)
  assert.equal(n.taught,2)
  assert.equal(home.tech[0],'rivets')
  assert.equal(repairQuote(w,'hall').cost,2)
  order('net:ship:1:0:rivets')
  assert.equal(n.trips.length,0)
})

test('local building, transit and automation are independent, including when the ruler is away',()=>{
  const {n,order,run,v,b,w}=start()
  const [home,ash,forge]=n.towns
  Object.assign(b.game.heroes[0],{x:v.x+1700,y:v.y+1200})
  order('net:work:1:clinic')
  order('net:auto')
  run(1)
  assert.equal(ash.job?.kind,'clinic')
  assert.equal(forge.job?.kind,'foundry')
  assert.equal(w.auto,false)
  assert.equal(n.trips.length,0)
  v.tech.push('flow')
  order('net:trade')
  run(46*60)
  assert.ok(n.taught>0)
  assert.ok(n.delivered>0)
  assert.equal(localInterval(ash),6)
  assert.ok(home.kit>=10)
  assert.equal(n.log.some(e=>e.event==='sent'&&e.cargo==='kit'),false)
  order('net:manual')
  order('net:stop')
  const seq=n.seq
  run(45*60)
  assert.equal(n.seq,seq)
  assert.equal(n.trips.length,0)
  assert.equal(n.towns.some(t=>t.activeTeacher),false)
})

test('supply through Ashwick costs materials and requires friendly control of the relay',()=>{
  const {b,n,order,run,w}=start()
  const [,ash,forge]=n.towns
  order('net:ship:0:12:kit')
  assert.equal(n.trips[0].via,ash.id)
  assert.equal(w.kit,7)
  b.frontier!.towns[ash.id].owner=1
  run()
  assert.equal(n.trips.length,0)
  assert.equal(n.log[0].event,'recalled')
  order('net:ship:0:12:kit')
  assert.equal(w.kit,7)
  assert.equal(forge.kit,4)
})

test('a fruit wagon supplies a depot, and only solid village plots block walkers',()=>{
  const {n,v,order,run}=start()
  const [,ash,forge]=n.towns
  const p={x:ash.x,y:ash.y-80}
  containStreet(v,p)
  assert.ok(p.y>ash.y-72)
  assert.ok(streetWaypoint(v,p,{x:p.x,y:p.y-190}))
  const field={x:ash.x-170,y:ash.y+80}
  const initial={...field}
  order('net:work:1:garden')
  order('net:work:12:depot')
  order('net:ship:1:12:fruit')
  run(18*60)
  assert.equal(n.log.find(e=>e.event==='delivered')?.amount,3)
  assert.equal(forge.kit,4)
  containStreet(v,field)
  assert.deepEqual(field,initial)
})
