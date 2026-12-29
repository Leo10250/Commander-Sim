import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { dist2 } from '../src/game/model'

function fledgling() {
  const g=new Battle(40,1,{seed:351,growth:true,adventure:true,plans:[defaultPlan(),defaultPlan()]},true)
  const b=g.basin!, h=g.heroes[0], j=b.journey!, v=j.dragon
  // The same nest but a quiet clearing, free of wandering soldiers.
  Object.assign(h,{x:v.nest.x-365,y:v.nest.y})
  v.ally={x:h.x-58,y:h.y,dir:0}
  v.stage='hatched'
  v.growth=.36
  const foe=(x:number,y=0)=>b.wild.roamer('invader',{x:h.x+x,y:h.y+y},950)
  const run=(n:number)=>{for(let i=0;i<n;i++)g.advance()}
  return {b,h,j,v,foe,run}
}

test('Ember learns from a skirmish, hunts alone, then strafes and grows into an adult',()=>{
  const {j,v,foe,run}=fledgling()
  const prey=foe(80)
  run(10)
  assert.equal(v.temper,'hunter')
  assert.ok(v.breath && prey.hp<prey.max)
  const start={x:prey.x,y:prey.y}
  run(168)
  assert.ok(dist2(start,prey)>95**2)
  assert.ok(j.sky.cues.some(c=>c.kind==='slam' && c.source===-1))
  v.growth=.92
  run(120)
  assert.ok(j.sky.cues.some(c=>c.kind==='strafe' && c.source===-1))
  assert.equal(v.stage,'grown')
  assert.ok(j.schools.includes('fireDrake'))
})

test('A threatened rider raises a guardian that carries them away, then needs time to recover',()=>{
  const {h,j,v,foe,run}=fledgling()
  const attacker=foe(75)
  h.hp=120
  h.invuln=0
  run(8)
  assert.equal(v.temper,'guardian')
  run(36)
  assert.ok(j.sky.cues.some(c=>c.kind==='rescue' && c.source===-1))
  assert.ok(dist2(attacker,h)>205**2 && h.invuln>0)
  foe(65)
  h.invuln=0
  run(24)
  assert.ok(!j.sky.cues.some(c=>c.kind==='rescue'))
})

test('Raising Ember in a crowd teaches Tempest to leave a trail of fire',()=>{
  const {b,j,v,foe,run}=fledgling()
  foe(70);foe(90,30);foe(90,-30)
  run(10)
  assert.equal(v.temper,'tempest')
  run(180)
  assert.ok(j.sky.cues.some(c=>c.kind==='strafe' && c.source===-1))
  assert.ok(b.zones.some(z=>z.kind==='fire' && z.owner===0))
})
