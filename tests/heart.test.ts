import assert from 'node:assert/strict'
import test from 'node:test'
import {Battle} from '../src/game/battle'
import {defaultPlan} from '../src/game/content'
import type {FrontierWagon} from '../src/game/frontier'
import {neutral} from '../src/game/model'
import {deployTrial} from '../src/game/warTrial'
import {pack,unpackSolo} from '../src/game/wire'

function field(trial?:'assembly'|'exile'){
  const g=new Battle(40,1,{seed:351,growth:true,adventure:true,plans:[defaultPlan(),defaultPlan()]},true)
  if(trial)deployTrial(g,trial)
  const b=g.basin!,j=b.journey!,f=b.frontier!,h=g.heroes[0]
  const step=(ticks:number)=>{for(let i=0;i<ticks;i++)g.advance()}
  return {g,b,j,f,h,step,v:j.heart}
}

test('The player can take any of the three oaths beside its banner and keep every school',()=>{
  for(const kind of ['wolfRider','healer','fireDrake'] as const){
    const {g,j,h,step,v}=field('assembly')
    step(10)
    const banner=v.delegates.find(d=>d.kind===kind)!
    h.x=banner.x
    h.y=banner.y+62
    assert.ok(j.ready&&j.found())
    step(8)
    assert.equal(j.schools[0],kind)
    assert.equal(new Set(j.schools).size,3)
    const heart=unpackSolo(pack(g)).basin!.journey!.heart!
    assert.equal(heart.delegates.length,0)
    assert.equal(heart.homes.find(a=>a.town===j.seat&&a.capital)?.kind,kind)
  }
})

test('The fletcher moves her actual Winterglass production with the refugees',()=>{
  const {j,step,v}=field('exile')
  const iris=v.travelers.find(a=>a.kind==='glass')!
  const {from,to}=iris
  assert.equal(j.wealth.stores[from].teacher,undefined)
  assert.equal(j.wealth.stores[to].teacher,undefined)
  step(430)
  assert.equal(v.fletchers.find(a=>a.town===to)?.name,iris.name)
  assert.ok(j.wealth.stores[to].teacher)
  assert.equal(j.wealth.stores[from].teacher,undefined)
  assert.ok(v.court.remains.some(a=>a.town===from))
})

test('An apprentice leaves home, reserves a branch in the receiving town and inherits their mentor’s craft',()=>{
  const {j,f,v,step}=field('assembly')
  assert.ok(j.found())
  const lodge=v.homes.find(a=>a.owner===0)!
  const from=lodge.town,to=j.pledged.find(a=>a!==from)!
  lodge.deeds=2
  step(6)
  const pupil=lodge.student
  assert.ok(pupil)
  const w:FrontierWagon={from,to,load:3,kind:'settlers',dir:0,x:lodge.x,y:lodge.y,stopped:true}
  f.wagons.push(w)
  j.civilization.board(w)
  assert.equal(lodge.student,undefined)
  step(560)
  assert.ok(!v.homes.some(a=>a.town===to&&a.kind===lodge.kind))
  assert.ok(v.travelers.some(a=>a.name===pupil))
  w.x=f.towns[to].x
  w.y=f.towns[to].y
  w.stopped=false
  step(14)
  assert.equal(v.homes.find(a=>a.name===pupil)?.mentor,lodge.name)
  assert.ok(!v.travelers.some(a=>a.name===pupil))
})

test('Ordinary adventures already have a rival capital and an independent district',()=>{
  const {b,j,f,v,step}=field()
  step(16)
  assert.equal(j.founded,false)
  assert.ok(v.homes.some(h=>h.owner===1&&h.capital&&h.kind===v.rival))
  const town=v.homes.find(h=>h.owner===-1)!
  assert.ok(town)
  const local=f.towns[town.town],culture=local.culture
  Object.assign(b.wilderness[local.wild],{owner:0,guards:0,claim:-1,progress:1})
  step(16)
  assert.equal(town.owner,0)
  assert.equal(local.culture,culture)
  assert.ok(v.homes.includes(town))
})

test('The walking city keeps the fletcher aboard until the real evacuation lands',()=>{
  const {j,f,v,step}=field()
  j.citadel.trial('exodus')
  const city=j.walking
  const w=f.wagons.find(a=>a.x===city.trail!.x&&a.y===city.trail!.y)!
  j.wealth.stores[w.from].teacher=0
  v.fletchers.push({town:w.from,name:'Iris',at:0})
  j.citadel.act(true)
  step(40)
  assert.ok(city.families)
  assert.equal(v.travelers.find(a=>a.name==='Iris')?.to,w.to)
  assert.equal(j.wealth.stores[w.from].teacher,undefined)
  step(215)
  assert.equal(v.fletchers.find(a=>a.name==='Iris')?.town,w.to)
  assert.equal(v.travelers.some(a=>a.name==='Iris'),false)
})

test('A wandering sanctuary takes medicine from a real orchard and returns both veterans',()=>{
  const {g,b,v,step}=field()
  deployTrial(g,'pilgrim')
  const wounded=b.units(0).filter(u=>u.merit===5&&!u.hp)
  assert.equal(wounded.length,2)
  step(65)
  assert.ok(v.gardens.deck?.patient)
  g.input(0,{...neutral(),dx:-1})
  step(111)
  g.input(0,neutral())
  step(100)
  assert.ok(wounded.every(u=>u.hp&&u.merit===5))
  assert.equal(v.gardens.deck?.doses,1)
})
