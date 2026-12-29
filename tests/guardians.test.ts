import test from 'node:test'
import assert from 'node:assert/strict'
import { Battle } from '../src/game/battle'
import { TYPES, defaultPlan } from '../src/game/content'
import { dist2 } from '../src/game/model'

function field(){
  const g=new Battle(40,1,{seed:351,growth:true,adventure:true,plans:[defaultPlan(),defaultPlan()]},true)
  const b=g.basin!,h=g.heroes[0],j=b.journey!
  Object.assign(h,{x:j.dragon.nest.x-375,y:j.dragon.nest.y})
  const step=(ticks:number)=>{for(let i=0;i<ticks;i++)g.advance()}
  return {g,b,h,j,step}
}

test('An orchard healer catches one blow, drags the injured out of fire and treats them',()=>{
  const {b,h,j,step}=field()
  j.join({x:h.x,y:h.y-25},'healer')
  j.join({x:h.x+105,y:h.y},'warrior')
  const [medic,casualty]=b.units(0)
  const wound={x:casualty.x,y:casualty.y}
  casualty.hp=13
  b.fight.warn('fire',-1,wound,wound,55,1.85,1)
  step(8)
  assert.ok(j.stand.cues.some(c=>c.kind==='shelter'))
  const before=casualty.hp
  b.fight.hurt(casualty,99,wound)
  assert.equal(casualty.hp,before)
  b.fight.hurt(casualty,2,wound)
  assert.ok(casualty.hp<before)
  step(34)
  assert.ok(j.stand.cues.some(c=>c.kind==='drag' && c.victim===casualty.slot))
  step(46)
  assert.ok(j.stand.cues.some(c=>c.kind==='mend'))
  assert.ok(dist2(wound,casualty)>80**2)
  assert.ok(casualty.hp>TYPES.warrior.hp*.55 && medic.rescues===1)
  assert.ok(!j.grove.held(casualty))
})

test('A hedge catches ground attackers and gives archers a sanctuary shot',()=>{
  const {b,h,j,step}=field()
  j.join({x:h.x+12,y:h.y},'healer')
  j.join({x:h.x-16,y:h.y-42},'archer')
  const raider=b.wild.roamer('invader',{x:h.x+120,y:h.y},950)
  step(10)
  const line=j.stand.cues.find(c=>c.kind==='thorns')!
  assert.ok(line)
  const mid={x:(line.tx+line.x)/2,y:(line.ty+line.y)/2}
  Object.assign(raider,mid)
  const hp=raider.hp
  step(14)
  assert.ok(dist2(mid,raider)>12**2 && raider.hp<hp)
  assert.ok(j.stand.cues.some(c=>c.kind==='thornshot'))
  const giant=b.wild.roamer('colossus',mid,900)
  step(4)
  assert.ok(!j.stand.cues.includes(line))
  assert.ok(giant.hp<900)
})

test('A colossus tears through an independent orchard hedge and takes the impact',()=>{
  const {b,h,j,step}=field()
  const t=b.frontier!.towns[1]
  Object.assign(h,{x:t.x-105,y:t.y})
  const giant=b.wild.roamer('colossus',{x:t.x+118,y:t.y},900)
  j.stand.raise(t,true,giant)
  step(10)
  const hedge=j.stand.cues.find(c=>c.kind==='thorns')!
  assert.ok(hedge && hedge.source<0)
  Object.assign(giant,{x:(hedge.tx+hedge.x)/2,y:(hedge.ty+hedge.y)/2})
  const hp=giant.hp
  step(12)
  assert.ok(!j.stand.cues.includes(hedge))
  assert.ok(hp-giant.hp>=36)
})

test('A practiced rescue protects the rear guard and the healer on the way out',()=>{
  const {b,h,j,step}=field()
  for(const kind of ['healer','warrior','shield'] as const)j.join({x:h.x,y:h.y},kind)
  const [medic,patient,guard]=b.units(0)
  j.legion.feat(medic,'rescue')
  patient.hp=9
  b.fight.warn('fire',-1,h,h,65,2,1)
  step(14)
  assert.ok(j.stand.cues.some(c=>c.kind==='drag'))
  for(const v of [medic,patient,guard]){
    const hp=v.hp
    b.fight.hurt(v,20,h)
    assert.equal(v.hp,hp)
  }
})

test('Orchard militia screen the adventurer against invaders and turn their bows on an invading army',()=>{
  const {b,h,j,step}=field()
  const t=b.frontier!.towns.find(t=>t.culture==='orchard' && t.owner===-1)!
  Object.assign(h,{x:t.x+105,y:t.y})
  h.hp=270
  const invader=b.wild.roamer('invader',{x:t.x+138,y:t.y},700)
  j.stand.raise(t,true,invader)
  step(10)
  const volley=j.stand.cues.filter(c=>c.kind==='thornshot')
  assert.ok(volley.length>0 && volley.every(c=>c.ally===0 && c.tx===invader.x))
  assert.ok(j.stand.cues.some(c=>c.kind==='shelter' && c.ally===0))
  step(28)
  assert.ok(invader.hp<invader.max && h.hp>=270)
  j.stand.raise(t,false,h)
  step(10)
  assert.ok(j.stand.cues.some(c=>c.kind==='thornshot' && c.ally===-1))
})
