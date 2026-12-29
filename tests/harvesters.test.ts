import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { panel, type Hardware } from '../src/game/harvesters'
import { Button, dist2, neutral } from '../src/game/model'
import { deployTrial, type HarvestTrial } from '../src/game/warTrial'
import { pack, unpackSolo } from '../src/game/wire'

function scene(id?:HarvestTrial) {
  const game=new Battle(40,1,{seed:351,growth:true,adventure:true,plans:[defaultPlan(),defaultPlan()]},true)
  if(id)deployTrial(game,id)
  const b=game.basin!,j=b.journey!,w=j.harvesters,v=w.view,h=game.heroes[0]
  const step=(ticks:number)=>{for(let i=0;i<ticks;i++)game.advance()}
  const all=(k:Hardware)=>v.machines.filter(m=>m.hp && m.role===k)
  return {game,b,j,w,v,h,step,all}
}

test('The forge works in an ordinary adventure before the player discovers it',()=>{
  const {j,h,v,step,all}=scene()
  step(410)
  assert.ok(!j.discoveries.includes('harvest'))
  assert.ok(v.delivered>=2 && all('walker').length)
  Object.assign(h,{x:v.forge.x,y:v.forge.y+75})
  step(12)
  assert.ok(j.discoveries.includes('harvest') && v.foundry && !v.fleet)
})

test('A beam can be escaped in flight, or used to reach the prison',()=>{
  const {game,v,h,step,all}=scene('abduction')
  step(148)
  const ship=all('harvester')[0]
  assert.equal(ship.cast?.kind,'lock')
  step(70)
  assert.equal(v.flight,ship.id)
  game.input(0,{...neutral(),press:Button.dash})
  step(6)
  assert.ok(v.flight===undefined && !ship.loaded)
  assert.ok(dist2(h,v.mother)>300**2)

  const ride=scene('abduction')
  ride.step(18)
  ride.w.act(false)
  ride.step(40)
  const frame=unpackSolo(pack(ride.game))
  assert.equal(frame.basin!.journey!.harvest!.flight,ride.all('harvester')[0].id)
  ride.step(96)
  assert.equal(ride.v.flight,undefined)
  assert.ok(dist2(ride.h,ride.v.mother)<160**2)
  assert.notEqual(panel(ride.v,ride.h)?.role,'harvester')
})

test('A saucer delivers a real soldier. Destroying the mothership releases every pod once',()=>{
  const {v,b,h,step,all}=scene('abduction')
  h.invuln=8
  step(220)
  const ship=all('harvester')[0],unit=b.units(0)[ship.tag!]
  assert.ok(unit.captive && ship.loaded)
  step(120)
  const pod=all('cage').find(m=>m.prisoner?.slot===unit.slot)
  assert.ok(pod && pod.prisoner?.serial===unit.serial)
  const count=all('cage').length
  b.wild.damage(v.mother,12000,0,true,true)
  step(8)
  assert.ok(v.liberated && !unit.captive && !all('cage').length)
  assert.equal(v.freed,count)
})

test('Rowan cannot lead from a pod. Opening it returns the same living captain',()=>{
  const {b,j,h,v,w,step,all}=scene('prison')
  step(10)
  const cage=all('cage').find(m=>m.prisoner?.name==='Rowan')!
  const slot=cage.prisoner!.slot!,u=b.units(0)[slot],serial=u.serial
  assert.ok(u.captive)
  assert.notEqual(b.game.army.closest(0,cage),u)
  const count=b.units(0).filter(s=>s.hp).length
  Object.assign(h,{x:cage.x,y:cage.y})
  j.legion.horn()
  assert.equal(j.legion.view!.sounded,undefined)
  w.act(false)
  step(4)
  assert.ok(!u.captive && u.hp && u.serial===serial)
  assert.equal(v.freed,1)
  assert.equal(j.legion.view!.captain,slot)
  assert.equal(b.units(0).filter(s=>s.hp).length,count)
  j.legion.horn()
  assert.equal(j.legion.view!.sounded,b.game.tick)
})

test('An actual bow shot reflects back at the release point. Sidestepping beats it',()=>{
  for(const dodge of [false,true]){
    const {game,h,v,step,all}=scene('mirror')
    const hp=h.hp,mirror=all('sentinel')[0]
    game.input(0,{...neutral(),press:Button.attack,aim:0})
    step(14)
    assert.ok(v.effects.some(c=>c.kind==='reflect'))
    assert.equal(mirror.hp,mirror.max)
    if(dodge)h.y+=82
    step(30)
    assert.equal(h.hp<hp,!dodge)
  }
})

test('Breaking the relays lets you steal a walker while it is being assembled',()=>{
  const {h,w,b,v,j,step,all}=scene('foundry')
  step(65)
  const forge=v.forge
  assert.equal(forge.cast?.product,'walker')
  Object.assign(h,{x:forge.x,y:forge.y+24})
  w.act(false)
  assert.ok(!v.forge.ally)
  for(const m of all('relay'))b.wild.damage(m,500,0,true,true)
  step(4)
  w.act(false)
  assert.ok(v.forge.ally && v.forge.cast?.product==='walker')
  step(130)
  assert.ok(all('walker').some(m=>m.ally))
  assert.ok(all('drone').some(m=>m.ally))
  assert.ok(!b.creatures.includes(forge))
  assert.ok(j.schools.includes('repairDrone'))
})

test('A ruptured walker dies once and its two drones fly free',()=>{
  const {step,all,v}=scene('fuse')
  step(6)
  const walker=all('walker').find(m=>m.cast?.kind==='fuse')!
  const drones=all('drone').length
  step(130)
  assert.equal(walker.hp,0)
  assert.ok(v.effects.some(c=>c.kind==='split' && c.id===walker.id))
  assert.equal(all('drone').length,drones+2)
})

test('Orders redirect the stolen army and the horn calls fire from each fighting machine',()=>{
  const {game,w,v,step,all}=scene('uprising')
  w.act(true)
  assert.equal(v.mode,'guard')
  w.act(true)
  assert.equal(v.mode,'hunt')
  game.input(0,{...neutral(),press:Button.horn})
  step(4)
  assert.equal(v.effects.filter(c=>c.kind==='recall' && c.wind>0).length,3)
  step(44)
  assert.ok(all('sentinel').some(m=>m.hp<m.max))
})
