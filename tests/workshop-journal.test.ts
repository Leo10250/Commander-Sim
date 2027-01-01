import test from 'node:test'
import assert from 'node:assert/strict'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { pack, unpackSolo } from '../src/game/wire'
import { hireTarget, trainingTarget } from '../src/game/workshop'
import { FieldIntel, visibility } from '../src/game/vision'
import { kinName } from '../src/view/kinNames'
import { kinHint, kinTrail } from '../src/view/kinBook'
import { goodName } from '../src/view/wealthNames'

function trip(){
  const g=new Battle(40,1,{seed:351,growth:true,adventure:true,opening:true,plans:[defaultPlan(),defaultPlan()]},true)
  const b=g.basin!,j=b.journey!,forge=b.frontier!.towns.find(t=>t.site===4)!
  b.land.occupy(forge.site,0)
  forge.owner=0
  const shop=j.guilds.open(forge)!
  j.guilds.view.observed=['ironwolf','ironwing']
  const frame=()=>unpackSolo(pack(g))
  return {g,j,shop,forge,frame,pin:'workshop/'+forge.id}
}

test('The journal tracks a town across a remote switch and opens the same roster during cooldown',()=>{
  const {j,shop,frame,pin,forge}=trip()
  const first=kinTrail(frame(),pin)
  assert.equal(first.target,pin)
  assert.equal(first.action,'stock')
  assert.ok(first.title.includes(kinName(shop.unit)))
  assert.match(first.hint,/B → /)
  shop.call=120
  j.guilds.act(false,trainingTarget(shop,'ironwing'))
  const f=frame(),next=kinTrail(f,pin)
  assert.equal(next.place,f.basin!.frontier!.towns[forge.id])
  assert.equal(next.target,first.target)
  assert.equal(next.action,'stock')
  assert.ok(next.title.includes(kinName('ironwing')))
  assert.match(next.hint,/2s|2 秒/)
})

test('Only a safe town under your control offers recruitment and reports your material shortage',()=>{
  const {frame,pin,shop,g,j,forge}=trip()
  shop.unit='ironwing'
  shop.made=2
  delete j.nations.view.stores[forge.id].stock.scrap
  Object.assign(g.heroes[0],{x:forge.x,y:forge.y})
  const f=frame(),t=f.basin!.frontier!.towns[forge.id]
  const hint=kinTrail(f,pin).hint
  assert.ok(hint.includes(goodName('scrap')))
  assert.deepEqual(kinHint(f),[kinName('ironwing'),hint])
  t.danger=true
  assert.equal(kinTrail(f,pin).action,undefined)
  t.danger=false
  t.owner=1
  const enemy=kinTrail(f,pin)
  assert.equal(enemy.action,undefined)
  assert.ok(!enemy.hint.includes(goodName('scrap')))
})

test('A deployed unit keeps its own profile after a switch and stays out of the other ruler’s roster',()=>{
  const {frame,shop,j}=trip()
  const pin='company/'+shop.unit
  j.guilds.act(false,hireTarget(shop,0))
  j.guilds.act(false,trainingTarget(shop,'ironwing'))
  const f=frame(),v=f.basin!.journey!
  const troop=kinTrail(f,pin)
  assert.equal(troop.target,pin)
  assert.ok(troop.title.includes(kinName('ironwolf')))
  assert.equal(shop.unit,'ironwing')
  v.company=[]
  assert.equal(kinTrail(f,pin).place,undefined)
})

test('Retired wagon pins cannot reveal an unseen destination or redirect to a different town',()=>{
  const {frame,pin}=trip()
  const f=frame(),b=f.basin!
  const remote=b.frontier!.towns.find(t=>!visibility(f,0,t))!
  remote.owner=1
  remote.orcs=true
  new FieldIntel().project(f,0)
  const projected=b.frontier!.towns[remote.id]
  assert.equal(visibility(f,0,projected),0)
  assert.equal(projected.owner,-1)
  assert.equal(projected.population,0)
  assert.equal(kinTrail(f,'caravan/3/'+remote.id).place,undefined)
  assert.equal(kinTrail(f,'workshop/'+remote.id).place,undefined)
  assert.equal(kinTrail(f,pin).target,pin)
  assert.ok(!('wagons' in b.journey!.diaspora!))
})
