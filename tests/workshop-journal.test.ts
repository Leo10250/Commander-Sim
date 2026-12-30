import test from 'node:test'
import assert from 'node:assert/strict'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { pack, unpackSolo } from '../src/game/wire'
import type { Caravan, Workshop } from '../src/game/diaspora'
import { teacherTarget } from '../src/game/workshop'
import { FieldIntel, visibility } from '../src/game/vision'
import { kinName, lessonName } from '../src/view/kinNames'
import { kinTrail } from '../src/view/kinBook'
import { lessonTowns, trainingLine } from '../src/view/lessonTowns'

function trip(){
  const g=new Battle(40,1,{seed:351,growth:true,adventure:true,opening:true,plans:[defaultPlan(),defaultPlan()]},true)
  const f=unpackSolo(pack(g)),b=f.basin!,v=b.journey!.diaspora!,towns=b.frontier!.towns
  const forge=towns.find(t=>t.culture==='forge')!,orchard=towns[1]
  orchard.owner=0
  v.houses=[]
  const w:Caravan={id:123,x:towns[0].x,y:towns[0].y,craft:'dragon',leader:'Suri',from:0,to:forge.id,
    at:f.tick,waiting:true,known:true,hp:130,rescued:false,dir:0,halt:0}
  v.wagons=[w]
  return {f,v,w,forge,orchard}
}

test('A known teacher reports a hostile destination through fog without scouting the square',()=>{
  const {f,w}=trip()
  const towns=f.basin!.frontier!.towns
  const remote=towns.find(t=>!visibility(f,0,t))!
  w.to=remote.id
  remote.owner=1
  remote.orcs=true
  const target=teacherTarget(w,remote)
  new FieldIntel().project(f,0)
  const projected=f.basin!.frontier!.towns[w.to]
  assert.equal(teacherTarget(w,projected),target)
  assert.equal(visibility(f,0,projected),0)
  assert.equal(projected.population,0)
})

test('Tracking a lesson previews local training without rerouting the teacher',()=>{
  const {f,w,forge,orchard}=trip()
  assert.equal(kinTrail(f).place,w)
  assert.equal(lessonTowns(f,w)[0],forge)
  assert.ok(!lessonTowns(f,w).some(t=>t.id===w.from))
  w.waiting=false
  w.guided=w.rescued=true
  const planned=kinTrail(f)
  assert.equal(planned.place,forge)
  assert.ok(planned.story.includes(kinName('ironwing')))
  const town='caravan/'+w.id+'/'+orchard.id
  const other=kinTrail(f,town)
  assert.equal(other.place,orchard)
  assert.ok(other.story.includes(kinName('skyaxe')))
  assert.equal(other.action,teacherTarget(w,orchard))
  assert.equal(w.to,forge.id)
  w.hit=f.tick
  assert.equal(kinTrail(f,town).place,w)
  delete w.hit
  assert.equal(kinTrail(f,town).place,orchard)
  w.guided=false
  assert.equal(kinTrail(f,town).place,w)
  assert.equal(kinTrail(f,town).target,planned.target)
})

test('Only the wagon that actually arrived hands its pin to the workshop',()=>{
  const {f,v,w,forge}=trip()
  const pin=kinTrail(f).target
  const shop:Workshop={town:forge.id,crafts:['dragon'],unit:'ironwing',arrived:15,established:0,known:true,
    owner:forge.owner,made:0,lessons:0,next:0,routes:[{at:15,craft:'dragon',wagon:w.id+1}]}
  v.houses=[shop]
  v.wagons=[]
  assert.equal(kinTrail(f,pin).place,undefined)
  shop.routes!.push({at:20,craft:'dragon',wagon:w.id})
  const arrival=kinTrail(f,pin)
  assert.equal(arrival.place,forge)
  assert.equal(arrival.target,'workshop/'+forge.id)
})

test('A craft arriving later does not take credit for an earlier combination',()=>{
  const {orchard}=trip()
  const shop:Workshop={town:orchard.id,crafts:['wolf','machine','dragon'],unit:'ironwing',arrived:15,
    established:40,known:true,owner:0,made:0,lessons:0,next:0}
  const line=trainingLine(orchard,shop,'stone')
  assert.ok(line.includes(lessonName('machine')))
  assert.ok(line.includes(lessonName('dragon')))
  assert.ok(!line.includes(lessonName('wolf')))
  assert.ok(!line.includes(lessonName('stone')))
})
