import test from 'node:test'
import assert from 'node:assert/strict'
import {Battle} from '../src/game/battle'
import {defaultPlan} from '../src/game/content'
import {sendFieldOrder} from '../src/game/fieldCommand'
import {dist2} from '../src/game/model'
import {region} from '../src/game/regions'
import {pack,unpackSolo} from '../src/game/wire'
import {deployTrial} from '../src/game/warTrial'
import {wildPlaces} from '../src/game/wilderness'
import type {WorldTrial} from '../src/game/worldTrial'

function field(mode?:WorldTrial){
  const g=new Battle(40,1,{seed:351,growth:true,adventure:true,plans:[defaultPlan(),defaultPlan()]},true)
  if(mode)deployTrial(g,mode)
  const b=g.basin!,j=b.journey!,h=g.heroes[0],bow=j.relic.bow
  const step=(n:number)=>{for(let i=0;i<n;i++)g.advance()}
  return {b,j,h,bow,g,step}
}

test('A distant chest sends the original by courier. Neither the find nor delivery changes your loadout',()=>{
  const {b,j,h,bow,g,step}=field()
  const chest=wildPlaces().find((_,i)=>j.treasures.cache(i).includes('glacier'))!
  assert.ok(dist2(chest,h)>3000**2)
  assert.ok(j.join(chest,'shield'))
  const u=b.units(0)[0]
  sendFieldOrder(b,0,[u.slot],{x:chest.x,y:chest.y,mission:'guard',site:-1,post:-1})
  const weapon=h.weapon
  step(6)
  assert.equal(bow.holder,'courier')
  assert.equal(bow.serial,u.serial)
  assert.equal(u.group,1)
  assert.deepEqual(j.hoard.found,['wisp'])
  assert.deepEqual(j.hoard.worn,{})
  assert.ok(j.hoard.latest?.stored)
  assert.equal(j.treasures.award('glacier',h),false)
  assert.equal(h.weapon,weapon)
  Object.assign(h,{x:u.x,y:u.y})
  step(6)
  const kit=unpackSolo(pack(g)).basin!.journey!.hoard
  assert.equal(bow.holder,'you')
  assert.equal(h.weapon,weapon)
  assert.deepEqual(kit.worn,{})
  assert.deepEqual(kit.latest?.items,['glacier'])
  assert.ok(kit.latest?.stored)
  assert.equal(kit.origins?.glacier,region(chest.x,chest.y))
  j.treasures.equip('weapon','glacier')
  assert.equal(h.weapon,'bow')
})

test('A courier drops the original on death, even if the roster slot is immediately reused',()=>{
  const {b,j,h,bow,g,step}=field()
  const chest=wildPlaces().find((_,i)=>j.treasures.cache(i).includes('glacier'))!
  j.join(chest,'shield')
  step(6)
  const u=b.units(0)[0],at={x:u.x,y:u.y}
  g.fallen(Object.assign(u,{hp:0}))
  b.arrive(u,0,h)
  step(6)
  assert.equal(bow.holder,'ground')
  assert.equal(dist2(bow,at),0)
  Object.assign(h,at)
  assert.ok(j.relics.use())
  assert.ok(!j.relics.use())
  assert.equal(j.hoard.worn.weapon,'glacier')
})

test('Rivals beat Vika to Winterglass. The wisp remains in the chest and the bow drops exactly once',()=>{
  const {b,j,h,bow,g,step}=field()
  const i=wildPlaces().findIndex((_,i)=>j.treasures.cache(i).includes('glacier'))
  const {x,y}=wildPlaces()[i],u=b.units(1)[0]
  j.relics.seek()
  const vika=b.creatures.find(m=>m.id===j.relic.seeker)!
  Object.assign(u,{x,y})
  step(60)
  assert.equal(b.wilderness[i].owner,1)
  assert.equal(bow.holder,'enemy')
  assert.equal(bow.enemy?.serial,u.serial)
  assert.deepEqual(j.treasures.cache(i),['wisp'])
  Object.assign(vika,{x,y})
  step(6)
  assert.equal(bow.holder,'enemy')
  assert.equal(j.treasures.award('glacier',h),false)
  b.fight.hurt(u,5000,h,true)
  assert.equal(bow.holder,'ground')
  assert.equal(dist2(u,bow),0)
  Object.assign(h,{x,y})
  step(12)
  assert.equal(j.supplies,undefined)
  assert.deepEqual(j.hoard.found,['wisp'])
  assert.deepEqual(j.treasures.cache(i),[])
  Object.assign(h,{x:bow.x,y:bow.y})
  assert.ok(j.relics.use())
  assert.ok(!j.relics.use())
  assert.equal(j.hoard.worn.weapon,'glacier')
  assert.equal(unpackSolo(pack(g)).basin!.journey!.relic!.bow.past.at(-1)?.holder,'enemy')
})

test('The rival commander fires Winterglass and leaves it at the defeat site when taking over another soldier',()=>{
  const {j,h,bow,g,step}=field()
  const {x,y}=wildPlaces().find((_,i)=>j.treasures.cache(i).includes('glacier'))!
  const rival=g.heroes[1]
  Object.assign(rival,{x,y})
  step(60)
  assert.equal(bow.holder,'enemy')
  Object.assign(h,{x:rival.x+181,y:rival.y})
  step(68)
  assert.equal(bow.shot?.ends.length,5)
  const defeat={x:rival.x,y:rival.y}
  rival.invuln=0
  g.hitHero(rival,h,9000,0,'special')
  step(6)
  assert.ok(rival.slot>=0)
  assert.equal(bow.holder,'ground')
  assert.ok(dist2(bow,defeat)<5**2)
})

test('An enemy wearing Phoenix Plate survives once and drops both relics on the next lethal hit',()=>{
  const {b,j,h,step}=field()
  const {x,y}=wildPlaces().find((_,i)=>j.treasures.cache(i).includes('phoenix'))!
  const u=b.units(1)[0],{sword,plate}=j.relic
  Object.assign(u,{x,y})
  step(60)
  assert.equal(plate.holder,'enemy')
  assert.equal(sword.holder,'enemy')
  b.fight.hurt(u,5000,h,true)
  assert.ok(u.hp>0)
  b.fight.hurt(u,5000,h,true)
  assert.equal(plate.holder,'ground')
  assert.equal(sword.holder,'ground')
  Object.assign(h,{x:u.x,y:u.y})
  assert.ok(j.relics.use())
  assert.ok(j.relics.use())
  assert.ok(!j.relics.use())
  assert.deepEqual(j.hoard.worn,{weapon:'sunfall',armor:'phoenix'})
})

test('A loan takes the original off your back. No remote returns or copies from the collection',()=>{
  const {b,j,h,bow,step}=field('bequest')
  const captain=b.units(0)[0],give=()=>j.relics.exchange('glacier',captain.serial)
  step(12)
  assert.equal(j.hoard.worn.weapon,'glacier')
  give()
  assert.equal(bow.holder,'captain')
  assert.equal(j.hoard.worn.weapon,undefined)
  j.treasures.equip('weapon','glacier')
  assert.equal(j.treasures.award('glacier',h),false)
  assert.equal(j.hoard.worn.weapon,undefined)
  h.x+=550
  give()
  assert.equal(bow.holder,'captain')
  h.x-=550
  give()
  assert.equal(j.hoard.worn.weapon,'glacier')
  assert.deepEqual(j.hoard.found,['glacier'])
  assert.equal(bow.past.at(-1)?.name,'Rowan')
})

test('Breaking the standard and sounding the horn brings the same bow back, marked by the dead',()=>{
  const {b,j,bow,h,step}=field('five')
  step(6)
  const flag=j.unliving.hostiles.find(q=>q.undead.leader===bow.mob)!
  const serial=bow.serial!
  assert.equal(bow.holder,'knight')
  b.wild.damage(flag,10000,0,true,true)
  step(10)
  assert.ok(j.unliving.horn())
  step(4)
  assert.equal(bow.holder,'ally')
  assert.equal(bow.serial,serial)
  Object.assign(h,{x:bow.x,y:bow.y})
  j.relics.exchange('glacier',serial)
  assert.equal(j.hoard.worn.weapon,'glacier')
  assert.ok(bow.tainted)
  assert.equal(bow.serial,undefined)
  assert.equal(bow.holder,'you')
})

test('Vika takes only the original bow. Her killer can recover it once at the place she fell',()=>{
  const {b,j,h,bow,step}=field('seeker')
  const original=()=>wildPlaces().findIndex((_,i)=>j.treasures.cache(i).includes('glacier'))
  assert.ok(original()>=0)
  step(150)
  assert.equal(bow.holder,'hunter')
  assert.equal(original(),-1)
  const rival=b.creatures.find(m=>m.id===bow.mob)!
  b.wild.damage(rival,5000,0,true,true)
  step(4)
  assert.equal(bow.holder,'ground')
  Object.assign(h,{x:bow.x,y:bow.y})
  assert.ok(j.relics.use())
  assert.ok(!j.relics.use())
  assert.equal(bow.past[0].name,'Vika')
  assert.equal(j.hoard.worn.weapon,'glacier')
})

test('A stolen shipment leaves a trail, and only its captor can use the bow',()=>{
  const {j,bow,step}=field('highway')
  const w=j.wealth.princes.merchants[0]
  assert.equal(bow.merchant,w.id)
  step(260)
  assert.equal(bow.holder,'raider')
  assert.ok(j.history.sites.some(q=>q.frozen))
  j.relics.paid(w)
  assert.equal(j.hoard.found.includes('glacier'),false)
})

test('Mara can win Sunfall, but it arrives only when her actual company comes back',()=>{
  const {b,j,step,h}=field('patrol')
  const {sword,bow}=j.relic
  step(300)
  assert.equal(sword.holder,'courier')
  assert.equal(sword.serial,bow.serial)
  assert.ok(!j.hoard.found.includes('sunfall'))
  const company=b.units(0).filter(u=>u.group===1)
  const mara=company.find(u=>u.serial===sword.serial)!
  assert.ok(mara)
  const start=Math.sqrt(dist2(mara,h))
  const slowest=Math.min(...company.map(u=>u.speed))
  const deadline=Math.ceil((start/slowest+2)*60)
  const before=j.hoard.worn.weapon
  sendFieldOrder(b,0,company.map(u=>u.slot),{x:h.x,y:h.y,mission:'return',site:-1,post:-1})
  // A real recall moves the company at marching speed. The relic must
  // still be in Mara's hands while she is outside the handoff radius.
  step(180)
  assert.ok(dist2(mara,h)>121**2&&dist2(mara,h)<start**2)
  assert.equal(sword.holder,'courier')
  for(let i=180;i<deadline&&sword.holder==='courier';i++)step(1)
  assert.ok(dist2(mara,h)<=121**2)
  assert.equal(sword.holder,'you')
  assert.ok(j.hoard.found.includes('sunfall'))
  assert.equal(j.hoard.worn.weapon,before)
  assert.equal(j.hoard.latest?.stored,true)
  assert.equal(bow.holder,'captain')
  assert.deepEqual(sword.past.map(q=>q.name),['Rowan','Mara'])
})

test('A fallen companion on a relic mission cannot also respawn in the fellowship',()=>{
  const {j,b,bow,step,g}=field('patrol')
  const roster=b.frontier!.view.fellowship!,mara=b.units(0).find(u=>u.serial===bow.serial)!
  assert.equal(bow.name,'Mara')
  mara.hp=0
  g.fallen(mara)
  step(620)
  assert.equal(roster.some(c=>c.name==='Mara'),false)
  assert.notEqual(bow.holder,'captain')
  assert.ok(j.afterlife.graves.some(q=>q.serial===bow.serial&&q.name==='Mara')||bow.holder==='knight')
})

test('The oath saves Rowan first. The next lethal blow spends the Phoenix charge',()=>{
  const {j,b,step}=field('sunbird')
  step(70)
  assert.equal(j.relic.sword.shot?.ends.length,1)
  step(24)
  const u=b.units(0)[0]
  assert.equal(u.hp,1)
  assert.equal(j.hoard.rebirth,0)
  step(90)
  assert.ok(u.hp>13&&j.hoard.rebirth>3000)
  assert.ok(j.hoard.casts.some(c=>c.id==='phoenix'))
  assert.equal(j.relic.plate.serial,u.serial)
  assert.equal(j.hoard.worn.armor,undefined)
})
