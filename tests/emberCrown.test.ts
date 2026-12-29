import assert from 'node:assert/strict'
import test from 'node:test'
import {Battle} from '../src/game/battle'
import {defaultPlan} from '../src/game/content'
import {trunk} from '../src/game/kingsRoad'
import {MID,dist2,facing} from '../src/game/model'
import {deployTrial} from '../src/game/warTrial'

function field(trial:'ember'|'skycall'|'rival'){
  const g=new Battle(40,1,{seed:351,growth:true,adventure:true,plans:[defaultPlan(),defaultPlan()]},true)
  deployTrial(g,trial)
  const b=g.basin!,j=b.journey!,f=b.frontier!,h=g.heroes[0]
  const step=(ticks:number)=>{for(let i=0;i<ticks;i++)g.advance()}
  return {g,b,j,f,h,step,v:j.heart.dragons}
}

test('A broken span lifts the actual loaded wagon and resumes its itinerary on the far shore',()=>{
  const {f,j,step,v}=field('ember'),r=trunk()!
  const cart=f.wagons.find(w=>w.from===r.from&&w.to===r.to)!
  const {load,cargo}=cart
  step(70)
  j.crossing.act()
  step(200)
  const keeper=v.keepers.find(k=>k.town===r.from)!
  const wing=v.wings.find(w=>w.town===r.from)!
  assert.ok(wing.sling&&cart.stopped&&cart.lift!>40&&dist2(wing,cart)<1)
  j.civilization.dragons.horn()
  assert.equal(wing.called,undefined)
  step(145)
  assert.ok(f.wagons.includes(cart)&&cart.x<MID.x&&!cart.stopped)
  assert.deepEqual([cart.load,cart.cargo,cart.lift],[load,cargo,undefined])
  assert.equal(keeper.saved,1)
})

test('A horn draws the existing siege drake and two armored wings from different towns',()=>{
  const {b,h,v,step}=field('skycall')
  step(60)
  const wings=v.wings.filter(w=>w.owner===0)
  assert.deepEqual(wings.map(w=>w.gear).sort(),['infernal','skyforge','skyforge'])
  assert.ok(wings.every(w=>dist2(w,h)>500**2))
  assert.ok(b.horn(h))
  step(300)
  assert.ok(wings.every(w=>v.wings.includes(w)&&w.called!==undefined&&dist2(w,h)<310**2))
  assert.ok(wings.some(w=>w.fire?.landed))
})

test('Breaking a rival roost grounds its patrol and interrupts the next volley',()=>{
  const {j,h,v,step}=field('rival')
  step(12)
  const roost=j.heart.homes.find(a=>a.owner===1&&a.kind==='fireDrake')!
  const wing=v.wings.find(w=>w.town===roost.town)!
  h.x=roost.x+66;h.y=roost.y;h.dir=facing(h,roost)
  j.civilization.dragons.strike(h,'heavy',640)
  step(120)
  assert.equal(v.keepers.find(k=>k.town===roost.town)!.hp,0)
  assert.ok(wing.hp>0&&wing.alt<5&&!wing.fire)
})

test('Grown Ember rests at a friendly roost and follows the rider away from it',()=>{
  const {j,h,v,step}=field('ember')
  const roost=j.heart.homes.find(a=>a.owner===0&&a.kind==='fireDrake')!
  h.x=roost.x;h.y=roost.y+67
  const ally={x:h.x,y:h.y+99,dir:0}
  Object.assign(j.dragon,{stage:'grown',growth:1,ally})
  step(154)
  assert.ok(v.guest&&dist2(v.guest,ally)<2)
  h.x-=62
  step(2)
  assert.equal(v.guest,undefined)
})
