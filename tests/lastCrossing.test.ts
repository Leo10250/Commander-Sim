import test from 'node:test'
import assert from 'node:assert/strict'
import {Battle} from '../src/game/battle'
import {defaultPlan} from '../src/game/content'
import {deployTrial} from '../src/game/warTrial'
import type {LastCrossing} from '../src/game/lastCrossing'
import {MID} from '../src/game/model'

function start(mode?:LastCrossing|'exile'){
  const g=new Battle(40,1,{seed:351,growth:true,adventure:true,plans:[defaultPlan(),defaultPlan()]},true)
  if(mode)deployTrial(g,mode)
  const b=g.basin!,j=b.journey!,f=b.frontier!,rowan=b.units(0)[0],bow=j.relic.bow
  const step=(n:number)=>{for(let i=0;i<n;i++)g.advance()}
  return {g,b,j,f,rowan,bow,step}
}

test('The two volleys belong to one archer. The black cart physically carries Rowan and his bow',()=>{
  const {step,j,rowan,bow}=start('lost')
  const serial=rowan.serial
  step(74)
  assert.ok(rowan.hp&&bow.shot?.ends.length===5)
  assert.ok(bow.shot.ends[2].x<bow.shot.source.x)
  step(85)
  assert.ok(!rowan.hp&&j.afterlife.graves.some(a=>a.serial===serial&&a.name==='Rowan'))
  step(360)
  assert.equal(bow.holder,'hearse')
  assert.ok(j.unliving.carriage(serial))
  step(132)
  assert.equal(bow.holder,'knight')
  assert.equal(bow.serial,serial)
  assert.ok(bow.shot&&bow.shot.ends[2].x>bow.shot.source.x)
  assert.ok(!j.afterlife.graves.some(a=>a.serial===serial))
})

test('Ice spends a real quiver. Lantern wolves and an early bridge repair save it',()=>{
  for(const mode of ['iceRescue','wolfRescue','lost'] as const){
    const {step,j,rowan,bow}=start(mode)
    const serial=rowan.serial
    step(40)
    if(mode==='lost')j.crossing.act()
    let crossed=false
    for(let i=0;i<580;i++){
      step(1)
      const medic=j.civilization.gardens.patientPosition(serial)
      if(medic&&Math.abs(medic.x-MID.x)<33){
        assert.equal(bow.holder,'medic')
        if(mode!=='lost')assert.ok(Math.abs(medic.y-j.road.log!)<57)
        crossed=true
      }
    }
    assert.ok(crossed&&rowan.hp&&rowan.serial===serial)
    assert.equal(bow.holder,'captain')
    assert.equal(j.legion.view!.captain,rowan.slot)
    assert.equal(j.wealth.frost.stores.length,mode==='wolfRescue'?1:0)
    assert.equal(!!j.wealth.frost.ice,mode==='iceRescue')
    assert.ok(!j.unliving.carriage(serial))
  }
})

test('A field officer can teach the orchard without the player discovering Winterglass',()=>{
  const {j,f,b,step}=start()
  const garden=f.towns[1]
  j.join(garden,'archer')
  const officer=b.units(0)[0]
  j.relics.entrust(officer,'Rowan')
  step(42)
  assert.equal(j.hoard.found.includes('glacier'),false)
  assert.ok(j.wealth.stores[garden.id].teacher)
  assert.equal(j.relic.bow.serial,officer.serial)
  assert.equal(f.wagons.filter(w=>w.blue).length,1)
})

test('A stranded fletcher can take another wagon and still open the original workshop',()=>{
  const {j,f,step}=start('exile')
  const iris=j.heart.travelers.find(a=>a.kind==='glass')!
  const index=f.wagons.findIndex(w=>w.from===iris.from&&w.to===iris.to&&w.kind==='refugees')
  assert.ok(index>=0)
  const [wreck]=f.wagons.splice(index,1)
  step(12)
  assert.ok(iris.stranded)
  const ride={...wreck,kind:'trade' as const,cargo:'fruit' as const}
  f.wagons.push(ride)
  step(12)
  assert.equal(iris.stranded,undefined)
  const dest=f.towns[ride.to]
  ride.x=dest.x
  ride.y=dest.y
  step(20)
  assert.equal(j.heart.fletchers.find(a=>a.town===dest.id)?.name,iris.name)
  assert.ok(!j.heart.travelers.includes(iris))
})
