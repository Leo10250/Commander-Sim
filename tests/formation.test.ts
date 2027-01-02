import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { Button, dist2, neutral, type Vec } from '../src/game/model'
import { legion } from '../src/game/stand'
import { deployTrial } from '../src/game/warTrial'
import { pack, unpackSolo } from '../src/game/wire'

function adventure(){
  const g=new Battle(40,1,{seed:351,growth:true,adventure:true,plans:[defaultPlan(),defaultPlan()]},true)
  const b=g.basin!,j=b.journey!,h=g.heroes[0],front=b.frontier!
  const step=(n:number)=>{for(let i=0;i<n;i++)g.advance()}
  return {g,b,h,j,front,step}
}

test('A raised shield holds the company in place until the commander releases it',()=>{
  const {g,j,h,b,step}=adventure()
  deployTrial(g,'line')
  g.input(0,{...neutral(),held:Button.block,press:Button.block,aim:0})
  step(92)
  assert.equal(h.act,'block')
  assert.ok(j.stand.cues.some(q=>q.kind==='lock'))
  assert.ok(!j.stand.cues.some(q=>q.kind==='beat'||q.kind==='rush'))
  assert.ok(b.units(0)[1].x<h.x+76)
  g.input(0,neutral())
  step(38)
  assert.ok(j.stand.cues.some(q=>q.kind==='rush' && q.ally===0))
})

test('A wandering hero can challenge the forge and recruit the entire company after a victory',()=>{
  const {g,b,j,h,front,step}=adventure()
  const t=front.towns.find(t=>t.site===5)!
  assert.equal(j.stand.challenge,undefined)
  h.x=t.x-285;h.y=t.y
  assert.equal(j.view.challenge,t.id)
  j.stand.challengeForge()
  step(12)
  const guards=j.stand.guards(t.id)
  assert.equal(guards.length,8)
  assert.equal(unpackSolo(pack(g)).basin!.creatures.filter(m=>m.militia?.town===t.id).length,8)
  assert.equal(j.found(),false)
  for(const m of guards)b.wild.damage(m,1800,0,true,true)
  step(8)
  h.x=t.x
  assert.equal(j.found(),true)
  step(12)
  assert.equal(t.recruits,1)
  step(96)
  assert.deepEqual(b.units(0).filter(u=>u.hp).map(u=>u.kind),legion)
  assert.equal(j.founded,false)
})

test('Cover the wagon to take the blows, win the pledge and give the refuge a living sanctuary',()=>{
  const {g,b,h,j,front,step}=adventure()
  deployTrial(g,'orchard')
  step(12)
  const w=front.wagons.find(w=>w.escort)!
  assert.ok(w.load && w.stopped)
  assert.equal(j.offers.includes(w.from),false)
  const start=front.towns[w.from]
  const before=h.hp
  function approach(target:Vec){
    const d=Math.sqrt(dist2(h,target))
    g.input(0,{...neutral(),dx:d>40?(target.x-h.x)/d:0,dy:d>40?(target.y-h.y)/d:0})
    g.advance()
  }
  for(let i=0;i<630 && !w.escort!.saved;i++)approach(w)
  assert.ok(w.escort!.helped && w.escort!.integrity>0 && dist2(w,start)>600**2)
  assert.ok(h.hp<before && h.hp>0)
  assert.ok(j.offers.includes(w.from))
  assert.equal(b.teams[0].horn,100)
  assert.ok(j.schools.includes('healer'))
  const dest=front.towns[w.to]
  // Leave the ambush with the families. A fallen captain cannot receive a sanctuary heal.
  for(let i=0;i<540 && !dest.sanctuary;i++)approach(dest)
  g.input(0,neutral())
  assert.ok(dest.sanctuary && !front.wagons.includes(w))
  step(149-g.tick%150)
  assert.ok(h.hp>0 && !h.back && dist2(h,dest)<228**2)
  const wounded=h.hp
  step(1)
  assert.equal(h.hp,wounded+64)
})

test('An unattended wagon is plundered. Recover the dropped medicine to earn a second chance',()=>{
  const {g,h,j,front,step}=adventure()
  deployTrial(g,'orchard')
  step(12)
  const w=front.wagons.find(w=>w.escort)!,people=w.load
  const t=front.towns[w.from]
  step(780)
  assert.ok(w.escort!.lost && w.escort!.integrity===0)
  assert.equal(w.load,people-2)
  assert.ok(t.salvage)
  assert.equal(j.offers.includes(w.from),false)
  assert.equal(j.found(),false)
  Object.assign(h,t.salvage)
  step(6)
  assert.ok(j.offers.includes(w.from))
  assert.ok(!t.salvage && !j.schools.includes('healer'))
  step(300)
  assert.ok(!front.wagons.includes(w) && !front.towns[w.to].sanctuary)
})

test('An advance guard can open the road before the wagon leaves',()=>{
  const {g,b,j,h,front,step}=adventure()
  deployTrial(g,'orchard')
  step(60)
  const w=front.wagons.find(w=>w.escort)!,e=w.escort!
  assert.ok(w.stopped && e.hunters.length===2)
  // The road curves past the starting position. Keep the ruler at the
  // far end so only the advance guard can earn credit for the rescue.
  const refuge=front.towns[w.to]
  Object.assign(h,{x:refuge.x,y:refuge.y})
  const archer=b.units(0).find(u=>u.hp&&u.kind==='archer')!
  assert.ok(archer)
  for(const m of b.creatures.filter(m=>e.hunters.includes(m.id)))b.wild.damage(m,1200,0,true,false,archer)
  assert.ok(e.intercepted)
  step(510)
  assert.ok(!e.close && e.helped && e.integrity===100)
  assert.ok(j.offers.includes(w.from))
})
