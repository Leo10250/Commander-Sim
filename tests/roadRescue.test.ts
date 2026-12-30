import assert from 'node:assert/strict'
import test from 'node:test'
import {Battle} from '../src/game/battle'
import {defaultPlan} from '../src/game/content'
import type {FrontierWagon} from '../src/game/frontier'
import {placeWagon,trunk} from '../src/game/kingsRoad'
import {dist2,neutral} from '../src/game/model'

// Put a real band on a generated road with a passing family. No watch
// is posted, and the same encounter runs with or without a defender.
function ambush(){
  const g=new Battle(40,1,{seed:351,growth:true,adventure:true,plans:[defaultPlan(),defaultPlan()]},true)
  const b=g.basin!,j=b.journey!,f=b.frontier!,r=trunk()!,h=g.heroes[0]
  const w:FrontierWagon={x:0,y:0,kind:'refugees',from:r.to,to:r.from,dir:0,load:5}
  placeWagon(w,r.length-r.mid-180)
  f.wagons.push(w)
  j.crossing.intercept(r.bridge)
  const band=j.road.watch!.men.map(id=>b.creatures.find(m=>m.id===id)!)
  band.forEach((m,i)=>Object.assign(m,{x:w.x+40+i*35,y:w.y}))
  function travel(to:number,escort=false){
    while(g.tick<to&&f.wagons.includes(w)){
      if(escort&&g.tick%6===0){
        const d=Math.sqrt(dist2(h,w))
        g.input(0,{...neutral(),dx:d>32?(w.x-h.x)/d:0,dy:d>32?(w.y-h.y)/d:0})
      }
      g.advance()
    }
  }
  return {g,b,j,f,h,w,travel,dest:f.towns[w.to]}
}

test('A raider warns before striking an unguarded family, and survivors continue without founding a sanctuary',()=>{
  const {j,f,w,travel,dest}=ambush()
  travel(18)
  const e=w.escort!
  assert.ok(e.road&&e.originalLoad===5&&e.hunters.length===1)
  assert.ok(j.war.cues.some(c=>c.source===-2-e.hunters[0]&&c.kind==='raidFlare'))
  assert.equal(e.integrity,100)
  travel(60)
  assert.ok(w.stopped)
  assert.equal(e.integrity,50)
  assert.equal(w.load,5)
  travel(120)
  assert.ok(e.lost&&!w.stopped)
  assert.equal(w.load,3)
  travel(1000)
  assert.ok(!f.wagons.includes(w)&&!dest.sanctuary&&!e.helped)
  assert.equal(w.load,3)
  assert.equal(f.towns[w.from].salvage,undefined)
})

test('Running between the raider and wagon interrupts the attack, and sanctuary waits for arrival',()=>{
  const {g,f,h,w,travel,dest}=ambush()
  Object.assign(h,{x:w.x-161,y:w.y})
  travel(18)
  const e=w.escort!
  assert.ok(e.road&&!e.heldOff)
  travel(420,true)
  assert.ok(e.heldOff&&e.helped&&e.saved&&e.integrity===100)
  assert.ok(f.wagons.includes(w)&&!dest.sanctuary)
  travel(1000,true)
  assert.ok(!f.wagons.includes(w))
  assert.equal(dest.sanctuary,g.tick)
  assert.equal(w.load,5)
})

test('A stunned attacker loses the wind-up, and joining after the danger earns no sanctuary',()=>{
  const {b,h,w,travel}=ambush()
  travel(42)
  const e=w.escort!,hunter=b.creatures.find(m=>m.id===e.hunters[0])!
  b.wild.stagger(hunter)
  travel(108)
  assert.equal(e.integrity,100)
  hunter.hp=0
  Object.assign(h,{x:w.x,y:w.y})
  travel(420,true)
  assert.ok(e.saved&&e.close>=90&&!e.helped)
})

test('A passing band leaves the opening flight, existing escorts and other traffic alone',()=>{
  const {w,f,travel}=ambush()
  w.flight=true
  const settlers:FrontierWagon={...w,flight:false,kind:'settlers'}
  const original={at:0,hunters:[-1],hit:-80,integrity:100,close:0}
  const evacuation:FrontierWagon={...w,flight:false,escort:original}
  f.wagons.push(settlers,evacuation)
  travel(120)
  assert.ok(!w.escort&&!settlers.escort)
  assert.equal(evacuation.escort,original)
  assert.equal(original.integrity,100)
})
