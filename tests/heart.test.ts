import assert from 'node:assert/strict'
import test from 'node:test'
import {Battle} from '../src/game/battle'
import {defaultPlan,kindIndex} from '../src/game/content'
import type {FrontierWagon} from '../src/game/frontier'
import {chosen,foundingSeason} from '../src/game/heart'
import {dist2,FIELD,neutral} from '../src/game/model'
import {deployTrial} from '../src/game/warTrial'
import {pack,unpackSolo} from '../src/game/wire'

function field(trial?:'assembly'|'exile'){
  const g=new Battle(40,1,{seed:351,growth:true,adventure:true,plans:[defaultPlan(),defaultPlan()]},true)
  if(trial)deployTrial(g,trial)
  const b=g.basin!,j=b.journey!,f=b.frontier!,h=g.heroes[0]
  const step=(ticks:number)=>{for(let i=0;i<ticks;i++)g.advance()}
  return {g,b,j,f,h,step,v:j.heart}
}

test('The council waits in the square, between banners and when a different oath was previewed',()=>{
  const {g,h,j,step,v}=field('assembly')
  const [wolf,garden]=v.delegates
  assert.equal(dist2(h,garden),245**2)
  assert.equal(j.ready,false)
  g.input(0,{...neutral(),interact:true})
  step(2)
  assert.equal(j.founded,false)
  h.x=(wolf.x+garden.x)/2
  h.y=wolf.y
  assert.equal(j.found(),false)
  h.x=garden.x
  assert.equal(j.ready,true)
  g.input(0,{...neutral(),interact:true,expect:{action:'rally',target:kindIndex.wolfRider,raised:0,serial:0}})
  step(2)
  assert.equal(j.founded,false)
  assert.equal(v.coronation,undefined)
  assert.ok(j.envoy?.arrived)
  assert.equal(v.delegates.length,3)
  assert.deepEqual(j.schools,['wolfRider','healer','fireDrake'])
})

test('The player can take any of the three oaths beside its banner and keep every school',()=>{
  for(const kind of ['wolfRider','healer','fireDrake'] as const){
    const {g,j,h,step,v}=field('assembly')
    step(10)
    const banner=v.delegates.find(d=>d.kind===kind)!
    h.x=banner.x
    h.y=banner.y+62
    assert.ok(j.ready)
    g.input(0,{...neutral(),interact:true,expect:{action:'rally',target:kindIndex[kind],raised:0,serial:0}})
    step(8)
    assert.ok(j.founded)
    assert.equal(j.schools[0],kind)
    assert.equal(new Set(j.schools).size,3)
    const heart=unpackSolo(pack(g)).basin!.journey!.heart!
    assert.equal(heart.delegates.length,0)
    assert.equal(heart.homes.find(a=>a.town===j.seat&&a.capital)?.kind,kind)
  }
})

test('A large council offers every banner on walkable ground at a frontier settlement',()=>{
  const {b,j,f,v}=field()
  const t=f.towns.filter(q=>q.wild>=0).sort((a,c)=>c.y-a.y)[0]
  assert.ok(t.y+237>FIELD.height)
  j.seat=t.id
  j.envoy={x:t.x,y:t.y,from:1,arrived:true}
  j.schools.push('wolfRider','healer','fireDrake','pike','armored','fireBow','spellblade','demolisher','orcHunter')
  j.civilization.gather()
  assert.equal(v.delegates.length,j.schools.length)
  for(const d of v.delegates){
    const p={x:d.x,y:d.y}
    b.constrain(p,0)
    assert.ok(d.y<=FIELD.height-34)
    assert.equal(dist2(p,d),0)
    assert.equal(chosen(v.delegates,p)?.kind,d.kind)
  }
})

test('The oath shapes the guard and both towns without changing veterans or forgetting other schools',()=>{
  for(const kind of ['wolfRider','healer','fireDrake'] as const){
    const {g,b,j,f,h,v}=field('assembly')
    const banner=v.delegates.find(d=>d.kind===kind)!
    Object.assign(h,{x:banner.x,y:banner.y})
    assert.ok(j.join(h,'pike'))
    const veteran=b.units(0)[0],serial=veteran.serial
    veteran.merit=4
    assert.ok(j.found())
    assert.equal(b.teams[0].horn,100)
    assert.deepEqual([veteran.kind,veteran.serial,veteran.merit],['pike',serial,4])
    const guard=b.units(0).filter(a=>a.hp).map(a=>a.kind)
    assert.equal(guard.filter(k=>k===kind).length,2)
    assert.ok(guard.includes(kind==='healer'?'knight':kind==='wolfRider'?'outrider':'drakeGuard'))
    const town=f.towns[j.seat]
    town.recruits=5
    assert.equal(j.student(town),kind)
    for(const tick of [540,1080,1140,foundingSeason-60]){
      g.tick=tick
      j.civilization.advance()
      const local=v.homes.filter(a=>a.owner===0)
      assert.equal(local.length,2)
      assert.ok(local.every(a=>a.kind===kind&&!a.lantern))
    }
    g.tick=foundingSeason
    assert.equal(j.student(town),j.schools[1])
    town.recruits=11
    assert.equal(j.student(town),j.schools[2])
  }
})

test('The Lantern lesson reaches another garden only with its teacher and preserves the local master',()=>{
  const {j,f,h,v,step}=field('assembly')
  const banner=v.delegates.find(d=>d.kind==='healer')!
  Object.assign(h,{x:banner.x,y:banner.y})
  assert.ok(j.found())
  const from=j.seat,to=j.pledged.find(i=>i!==from)!
  const origin=v.homes.find(a=>a.town===from&&a.kind==='healer')!
  const host=j.civilization.build(f.towns[to],'healer'),master=host.name
  origin.deeds=2
  step(6)
  const student=origin.student
  assert.ok(student)
  j.civilization.teachLantern(origin,'relay','Fen','Aldric')
  const w:FrontierWagon={from,to,load:3,kind:'settlers',dir:0,x:origin.x,y:origin.y,stopped:true}
  f.wagons.push(w)
  j.civilization.board(w)
  step(12)
  assert.equal(v.travelers.find(a=>a.name===student)?.lantern?.partner,'Fen')
  assert.equal(host.lantern,undefined)
  assert.ok(!j.history.chapters?.some(a=>a.chapter==='teaching'))
  Object.assign(h,{x:f.towns[to].x,y:f.towns[to].y})
  Object.assign(w,{x:f.towns[to].x,y:f.towns[to].y,stopped:false})
  step(16)
  assert.equal(host.name,master)
  assert.equal(host.student,student)
  assert.equal(v.homes.find(a=>a===host)?.lantern?.teacher,student)
  assert.ok(v.gardens.teams.find(a=>a.town===to)?.lantern)
  assert.equal(origin.lantern?.patient,'Aldric')
  const story=j.history.chapters?.find(a=>a.chapter==='teaching')
  assert.ok(story&&story.town===to&&story.en.includes(student)&&story.en.includes(origin.lantern.teacher))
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
  const {j,f,v,h,step}=field('assembly')
  h.x=v.delegates[0].x
  h.y=v.delegates[0].y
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
