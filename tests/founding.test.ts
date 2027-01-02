import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan, kindIndex } from '../src/game/content'
import { traditions } from '../src/game/founding'
import { PLEDGE_RADIUS } from '../src/game/journey'
import { dist2, type Vec } from '../src/game/model'
import { baseLimit } from '../src/game/muster'
import { deployTrial } from '../src/game/warTrial'
import { wildPlaces } from '../src/game/wilderness'
import { pack, unpackSolo } from '../src/game/wire'

function opening(trial?:'teacher'|'council') {
  const g=new Battle(40,1,{seed:351,growth:true,adventure:true,opening:true,staged:trial ? true : undefined,plans:[defaultPlan(),defaultPlan()]},true)
  if(trial)deployTrial(g,trial)
  const b=g.basin!, f=b.frontier!, h=g.heroes[0], j=b.journey!, v=j.founding!, team=b.teams[0]
  const [red,ash]=f.towns
  const move=(p:Vec)=>Object.assign(h,{x:p.x,y:p.y})
  const step=(n:number)=>{for(let i=0;i<n;i++)g.advance()}
  const second=()=>{
    move(ash)
    j.win(ash)
    assert.ok(j.found())
    step(60)
    assert.equal(j.envoy?.from,ash.id)
    assert.ok(v.progress>0&&v.progress<1)
  }
  return {g,b,f,h,j,v,team,red,ash,move,step,second}
}

test('Two defended towns without a school can form the Free Towns from across the capital square',()=>{
  const {g,j,v,h,red,move,step,second}=opening('teacher')
  second()
  assert.deepEqual(j.schools,[])
  for(let i=0;i<120&&!j.envoy?.arrived;i++)step(6)
  assert.equal(v.progress,1)
  assert.deepEqual(j.heart.delegates.map(d=>d.kind),['pike'])
  move(red)
  h.y-=PLEDGE_RADIUS+1
  assert.ok(!j.ready)
  h.y+=2
  assert.ok(j.ready)
  assert.deepEqual(traditions(unpackSolo(pack(g)).basin!.journey!.founding!),['pike'])
  assert.ok(!j.found()&&!j.found(-1)&&!j.found(kindIndex.healer))
  assert.ok(j.found(kindIndex.pike))
  assert.deepEqual(j.schools,[])
  red.recruits=1
  assert.equal(j.student(red),'pike')
  assert.ok(j.heart.homes.some(q=>q.capital&&q.kind==='pike'&&q.town===red.id))
  assert.equal(j.heart.delegates.length,0)
})

test('A town lost on the road recalls the envoy. New orders require both live flags and a safe capital.',()=>{
  const {b,j,v,ash,red,move,step,second}=opening('teacher')
  second()
  b.sites[ash.site].owner=1
  step(6)
  assert.equal(j.view.envoy,undefined)
  assert.equal(v.blocked,'occupied')
  assert.equal(v.progress,0)
  b.land.occupy(ash.site,0)
  step(6)
  move(red)
  for(let i=0;i<120&&!j.envoy?.arrived;i++)step(6)
  assert.ok(j.ready)
  const enemy=j.unliving.spawn('revenant',red,0)
  j.advance()
  assert.equal(v.blocked,'danger')
  assert.ok(!j.found(kindIndex.pike))
  enemy.hp=0
  j.advance()
  assert.equal(v.blocked,undefined)
  assert.ok(j.ready)
  b.sites[ash.site].owner=1 // Frontier has not updated yet.
  assert.ok(!j.found(kindIndex.pike))
  assert.ok(!j.founded&&!j.heart.coronation)
  j.advance()
  assert.equal(j.heart.delegates.length,0)
})

test('Two pledges still need a defense. A deed earned while the council waits invalidates a stale Free Towns oath.',()=>{
  const {b,j,v,ash,red,move,step}=opening()
  step(6)
  move(red)
  for(const m of b.wild.militia(red.wild))b.wild.damage(m,3000,0,true,true)
  j.win(red)
  assert.ok(j.found())
  step(18)
  move(ash)
  j.win(ash)
  assert.ok(j.found())
  step(12)
  assert.equal(j.pledged.length,2)
  assert.equal(j.view.envoy,undefined)
  assert.ok(j.opening!.build('tower',red.id))
  step(360)
  assert.equal(j.view.envoy,undefined)
  for(const m of b.creatures)if(m.hp&&b.frontier!.horde?.destination(m)===red.id)b.wild.damage(m,3000,0,true,true)
  for(let i=0;i<120&&!j.envoy?.arrived;i++)step(6)
  move(red)
  assert.ok(j.ready)
  assert.deepEqual(traditions(v),['pike'])
  j.earn('healer',ash.id)
  assert.deepEqual(j.heart.delegates.map(d=>d.kind),['healer'])
  assert.ok(!j.found(kindIndex.pike))
  assert.ok(j.found(kindIndex.healer))
  assert.deepEqual(j.schools,[])
  red.recruits=1
  assert.equal(j.student(red),'healer')
})

test('An orc-held town earns a vote. Learning the same school or a healing unit alone does not.',()=>{
  const {b,f,j,v,move,step}=opening('teacher')
  j.schools.push('orcHunter','healer','graveKnight')
  assert.deepEqual(traditions(v),['pike'])
  const fort=f.towns.find(t=>t.orcs)!
  move(fort)
  for(const m of b.creatures)if(m.hp&&dist2(m,fort)<620**2)b.wild.damage(m,3000,0,true,true)
  step(12)
  j.win(fort)
  assert.ok(j.found())
  assert.equal(v.deeds.orcHunter?.town,fort.id)
  assert.deepEqual(traditions(v),['orcHunter'])
  j.earn('orcHunter',0)
  assert.equal(j.reports.filter(e=>e.kind==='deed').length,1)
  assert.equal(v.deeds.orcHunter?.town,fort.id)
})

for(const escorted of [false,true])test('A protected arrival, not the opening fight, earns the Orchard Crown · escort '+escorted,()=>{
  const {b,f,v,ash,step,move}=opening()
  step(6)
  const w=f.view.escape!.wagon, r=f.view.rescue!
  move(w)
  step(6)
  for(const m of b.creatures)if(m.hp&&r.foes.includes(m.id))b.wild.damage(m,3000,0,true,true)
  step(6)
  assert.equal(r.phase,'escort')
  assert.deepEqual(traditions(v),['pike'])
  for(let i=0;i<150&&f.wagons.includes(w);i++){
    if(escorted)move(w)
    step(6)
  }
  assert.ok(!f.wagons.includes(w))
  assert.equal(!!v.deeds.healer,escorted)
  if(escorted)assert.equal(v.deeds.healer?.town,ash.id)
})

for(const oath of ['healer','orcHunter'] as const)test('The '+oath+' oath preserves veterans and schools. The last slot goes to its recruit.',()=>{
  const {b,j,h,red,team,step}=opening('council')
  j.schools.push('wolfRider','fireBow','graveKnight')
  const schools=j.schools.slice()
  const house=j.guilds.receive(red,'spirit','Suri')
  const roster=b.units(0), veteran=roster[0]
  veteran.merit=5
  const life=[veteran.kind,veteran.serial,veteran.merit]
  const limit=baseLimit(team.era)
  while(team.muster!.entered<limit-1)assert.ok(j.join(h,'axe'))
  team.horn=0
  h.horn=4
  assert.ok(!j.found(kindIndex.wolfRider))
  assert.ok(j.found(kindIndex[oath]))
  assert.ok(!j.found(kindIndex[oath]))
  assert.equal(j.heart.coronation?.kind,oath)
  assert.equal(team.horn,100)
  assert.equal(h.horn,0)
  assert.deepEqual([veteran.kind,veteran.serial,veteran.merit],life)
  assert.equal(j.guilds.house(red.id),house)
  assert.deepEqual(j.schools,schools)
  assert.equal(roster[limit-1].kind,oath)
  const event=j.reports.find(e=>e.kind==='founded')
  assert.equal(event?.recruit,oath)
  assert.equal(team.muster!.entered,limit)
  const nearbyGiant=()=>b.creatures.find(m=>m.hp&&m.undead?.role==='giant'&&dist2(m,h)<420**2)
  step(178)
  assert.equal(nearbyGiant(),undefined)
  step(6)
  const giant=nearbyGiant()
  assert.ok(giant&&giant.hp<giant.max&&!b.blocked(h,giant,0))
})

test('A full roster is kept intact. No recruit is claimed. Wolf and Ember require their actual deeds.',()=>{
  const {b,v,h,j,team}=opening('council')
  j.schools.push('wolfRider','fireDrake')
  assert.deepEqual(traditions(v),['orcHunter','healer'])
  const lair=wildPlaces().findIndex(p=>p.kind==='lair')
  b.wilderness[lair].owner=0
  j.dragon.stage='grown'
  j.advance()
  b.wilderness[lair].owner=-1
  assert.deepEqual(traditions(v),['orcHunter','healer','wolfRider','fireDrake'])
  assert.deepEqual(j.heart.delegates.map(d=>d.kind),traditions(v))
  while(j.join(h,'axe')){ /* fill the roster */ }
  assert.equal(team.muster!.entered,baseLimit(team.era))
  assert.ok(v.full)
  const lives=()=>b.units(0).filter(u=>u.hp).map(u=>[u.kind,u.serial])
  const before=lives()
  assert.ok(j.found(kindIndex.wolfRider))
  assert.deepEqual(lives(),before)
  assert.ok(j.reports.some(e=>e.kind==='founded'&&e.oath==='wolfRider'&&!e.recruit))
})
