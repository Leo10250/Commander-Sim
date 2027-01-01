import assert from 'node:assert/strict'
import { withEscorts } from './fieldParty'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { guestOrder } from '../src/game/adventureOrders'
import { defaultPlan } from '../src/game/content'
import { dist2, type Side } from '../src/game/model'
import { pack, unpackExpedition } from '../src/game/wire'

function scene(){
  const game=new Battle(40,1,{seed:351,growth:true,adventure:true,opening:true,expedition:true,
    plans:[defaultPlan(),defaultPlan()]},true)
  withEscorts(game)
  const b=game.basin!,w=b.journey!.harvesters,v=w.view
  const step=(ticks:number)=>{for(let i=0;i<ticks;i++)game.advance()}
  const frame=(seat:Side)=>game.asCaptain(seat,()=>unpackExpedition(pack(game)).basin!.journey!)
  const rewards=(seat:Side)=>game.asCaptain(seat,()=>({
    horn:b.teams[0].horn,renown:b.teams[0].renown,
    troops:b.units(0).filter(u=>u.hp&&u.captain===seat).map(u=>u.kind),
  }))
  const bindForge=()=>{
    Object.assign(game.captain(1),{x:v.forge.x+30,y:v.forge.y,invuln:99})
    for(const m of v.machines)if(m.role==='relay')game.asCaptain(1,()=>b.wild.damage(m,500,0,true,true))
    step(6)
    game.asCaptain(1,()=>w.act(false))
    assert.ok(v.forge.ally)
  }
  return {game,b,w,v,step,frame,rewards,bindForge}
}

for(const target of ['forge','mother'] as const){
  const name=target==='forge'?'forge':'mothership'
  test('a guest defeating the '+name+' keeps the horn, renown and recruits even with the host closer',()=>{
    const {game,b,v,step,frame,rewards}=scene(),m=v[target]
    Object.assign(game.captain(0),{x:m.x,y:m.y,invuln:99})
    Object.assign(game.captain(1),{x:m.x+120,y:m.y,invuln:99})
    const idle=rewards(0)
    game.asCaptain(1,()=>b.wild.damage(m,12000,0,true,true))
    step(6)
    assert.deepEqual(rewards(0),idle)
    assert.equal(rewards(1).horn,100)
    assert.equal(rewards(1).renown,1)
    const hunts=(seat:Side)=>frame(seat).reports!.filter(e=>e.kind==='milestone'&&e.source==='hunt')
    assert.equal(hunts(0).length,0)
    assert.equal(hunts(1).length,1)
    assert.deepEqual(rewards(1).troops.slice(2),target==='forge'?['gunner']:['healer','fireDrake','interceptor'])
  })
}

test('a detached soldier earns the forge payout for its own captain',()=>{
  const {game,b,v,step,rewards}=scene(),m=v.forge
  const archer=b.units(0).find(u=>u.hp&&u.captain===1&&u.kind==='archer')!
  Object.assign(game.captain(0),{x:m.x,y:m.y,invuln:99})
  Object.assign(archer,{x:m.x+90,y:m.y})
  const idle=rewards(0)
  b.wild.damage(m,12000,0,false,false,archer)
  step(6)
  assert.deepEqual(rewards(0),idle)
  assert.equal(rewards(1).horn,100)
  assert.ok(rewards(1).troops.includes('gunner'))
})

test('a guest can claim the forge without interrupting the host’s flight',()=>{
  const {game,b,w,v,step}=scene()
  const forge=v.forge
  Object.assign(game.captain(1),{x:forge.x+30,y:forge.y})
  for(const m of v.machines)if(m.role==='relay')game.asCaptain(1,()=>b.wild.damage(m,500,0,true,true))
  step(6)
  v.flight=123
  assert.ok(guestOrder({type:'harvest',round:1,order:false},game))
  game.asCaptain(1,()=>w.act(false))
  assert.ok(v.forge.ally && w.partnerForge)
  assert.equal(v.flight,123)
})

test('only the captain who bound the forge can redirect its escort and call a volley',()=>{
  const {game,w,v,step,frame,bindForge}=scene(),forge=v.forge
  const host=game.captain(0),guest=game.captain(1)
  v.stock=2
  step(66)
  assert.equal(forge.cast?.product,'walker')
  bindForge()
  assert.ok(frame(0).harvest!.partnerForge && !frame(1).harvest!.partnerForge)
  Object.assign(host,{x:forge.x-450,y:forge.y,invuln:99})
  guest.x=forge.x+450
  step(200)
  const walker=v.machines.find(m=>m.ally&&m.role==='walker')!
  assert.ok(walker && dist2(walker,guest)<200**2 && dist2(walker,host)>600**2)
  const volley=()=>v.effects.some(c=>c.kind==='recall'&&c.wind>0)
  w.act(true)
  w.horn()
  assert.equal(v.mode,'escort')
  assert.ok(!volley())
  game.asCaptain(1,()=>{w.act(true);w.horn()})
  assert.equal(v.mode,'guard')
  assert.ok(volley())
})

test('a delayed forge volley credits the captain who called it after the other player hit the mothership',()=>{
  const {game,b,w,v,step,rewards,bindForge}=scene(),m=v.mother
  bindForge()
  Object.assign(game.captain(0),{x:m.x,y:m.y,invuln:99})
  Object.assign(game.captain(1),{x:m.x+40,y:m.y,invuln:99})
  b.wild.damage(m, (m.hp-10)*7,0,true,true)
  assert.equal(m.hp,10)
  const host=rewards(0)
  game.asCaptain(1,()=>{b.teams[0].horn=0;w.horn()})
  step(36)
  assert.ok(v.liberated)
  assert.deepEqual(rewards(0),host)
  assert.equal(rewards(1).horn,100)
  assert.ok(rewards(1).troops.includes('interceptor'))
})
