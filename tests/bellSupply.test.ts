import assert from 'node:assert/strict'
import test from 'node:test'
import {Battle} from '../src/game/battle'
import {defaultPlan} from '../src/game/content'
import type {FrontierWagon} from '../src/game/frontier'
import {placeWagon,trunk} from '../src/game/kingsRoad'

// Shorten the empty stretches of road. The simulation still handles the
// actual crossing, acceptance or refusal at the gate, and removal of the cart.
function valley(){
  const g=new Battle(40,1,{seed:351,growth:true,adventure:true,plans:[defaultPlan(),defaultPlan()]},true)
  const b=g.basin!,f=b.frontier!,j=b.journey!,r=trunk()!,road=j.road
  const home=f.towns[r.from],dest=f.towns[r.to],houses=road.bells!
  const cart=f.wagons.find(w=>w.from===r.from&&w.to===r.to)!
  const step=(n:number)=>{for(let i=0;i<n;i++)g.advance()}
  function cross(w:FrontierWagon,ambush=false){
    placeWagon(w,(w.from===r.from?r.mid:r.length-r.mid)-5)
    if(ambush){
      j.crossing.intercept(r.bridge)
      for(const id of road.watch!.men){
        const guard=b.creatures.find(m=>m.id===id)!
        Object.assign(guard,{x:w.x+8,y:w.y})
      }
    }
    step(6)
  }
  function gate(w:FrontierWagon){
    placeWagon(w,r.length-2)
    step(6)
  }
  return {g,b,f,j,r,road,home,dest,houses,cart,step,cross,gate}
}

test('Only completed shipments stock the bell house, with room for three packs',()=>{
  const {f,j,r,road,houses,cart,cross,gate,dest}=valley()
  cross(cart)
  assert.equal(road.stops.find(s=>s.y===r.bridge)?.visits,1)
  assert.equal(houses.length,0)
  gate(cart)
  assert.equal(dest.source,r.from)
  assert.equal(dest.received,'trade')
  const h=houses[0]
  assert.equal(h.bridge,r.bridge)
  assert.deepEqual([h.sales,h.stores,h.stage],[1,1,1])
  for(let n=2;n<=4;n++){
    const cargo=j.nations.take(r.from,r.to)
    assert.ok(cargo)
    const next={...cart,cargo}
    f.wagons.push(next)
    cross(next)
    assert.equal(h.sales,n-1)
    gate(next)
    assert.equal(h.sales,n)
    assert.equal(h.stores,Math.min(3,n))
  }
  assert.equal(h.stage,2)
  assert.equal(houses.length,1)
})

test('An empty cart robbed after crossing pays nothing at the destination',()=>{
  const {f,road,houses,cart,step,cross,gate}=valley()
  cross(cart,true)
  assert.ok(cart.load&&road.stops.length)
  step(78)
  assert.ok(road.watch?.thief!==undefined&&!cart.load)
  gate(cart)
  assert.ok(!f.wagons.includes(cart))
  assert.equal(houses.length,0)
})

test('A refused shipment funds no house at either gate, even after the driver gets home',()=>{
  const {j,r,f,houses,cart,cross,gate}=valley()
  cross(cart)
  j.wealth.crown.embargo=r.to
  gate(cart)
  assert.ok(cart.returning&&cart.to===r.from&&cart.load)
  assert.equal(houses.length,0)
  cross(cart)
  gate(cart)
  assert.ok(!f.wagons.includes(cart))
  assert.equal(houses.length,0)
})

test('A replacement wagon cannot claim the original crossing by matching its route and goods',()=>{
  const {f,houses,cart,cross,gate,dest}=valley()
  cross(cart)
  const replacement={...cart}
  f.wagons.splice(f.wagons.indexOf(cart),1,replacement)
  gate(replacement)
  assert.equal(dest.received,'trade')
  assert.ok(!f.wagons.includes(replacement))
  assert.equal(houses.length,0)
})

test('Winterglass deliveries arm the forge without also stocking the bell house',()=>{
  const {j,g,f,dest,home,houses,cross,gate}=valley()
  const hero=g.heroes[0]
  hero.x=dest.x
  hero.y=dest.y
  j.treasures.award('glacier',hero)
  j.nations.act()
  const quiver=f.wagons.find(w=>w.blue)!
  assert.equal(quiver.cargo,'quiver')
  cross(quiver)
  gate(quiver)
  assert.equal(j.wealth.frost.stores[0].town,home.id)
  assert.equal(houses.length,0)
})

test('Settlers moving from a crowded town staff the house on arrival without producing supplies',()=>{
  const {f,home,dest,houses,cart,cross,gate}=valley()
  home.population=38
  dest.population=10
  cross(cart)
  gate(cart)
  const settlers=f.wagons.find(w=>w.kind==='settlers'&&w.from===home.id&&w.to===dest.id)!
  assert.equal(38-home.population,settlers.load)
  cross(settlers)
  const h=houses[0]
  assert.equal(h.families,0)
  gate(settlers)
  assert.equal(dest.population,10+settlers.load)
  assert.deepEqual([h.families,h.sheltered,h.stores,h.stage],[settlers.load,0,1,2])
})

for(const protectedWagon of [true,false])test(protectedWagon?
  'Civilians rescued on the crossing join the house only after reaching sanctuary':
  'Passengers who survive a looted wagon do not grant a rescue',()=>{
  const {b,f,g,home,dest,houses,cross,gate,step}=valley()
  const family:FrontierWagon={x:0,y:0,dir:0,kind:'refugees',from:home.id,to:dest.id,load:5}
  home.population-=family.load
  f.wagons.push(family)
  cross(family,true)
  const hunter=b.creatures.find(m=>m.id===family.escort!.hunters[0])!
  if(protectedWagon){
    Object.assign(g.heroes[0],{x:hunter.x,y:hunter.y})
    b.wild.damage(hunter,hunter.hp+500,0,true,true)
  }else step(120)
  assert.equal(houses.length,0)
  gate(family)
  assert.ok(!f.wagons.includes(family))
  if(protectedWagon){
    assert.ok(family.escort!.helped&&dest.sanctuary)
    const h=houses[0]
    assert.deepEqual([h.families,h.sheltered,h.stores],[5,5,0])
  }else{
    assert.ok(family.escort!.lost&&!dest.sanctuary)
    assert.equal(houses.length,0)
  }
})

test('A named merchant contributes once upon a paid sale, not on entering the port',()=>{
  const {j,houses,cross,gate,step}=valley()
  const merchant=j.wealth.princes.merchants[0]
  step(merchant.wait)
  assert.ok(merchant.good)
  cross(merchant)
  assert.equal(houses.length,0)
  gate(merchant)
  step(18)
  assert.equal(merchant.sales,1)
  assert.ok(merchant.purse>0)
  assert.deepEqual([houses[0].sales,houses[0].stores],[1,1])
})
