import test from 'node:test'
import assert from 'node:assert/strict'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { Button, neutral } from '../src/game/model'
import { deployTrial } from '../src/game/warTrial'

function flight(){
  const g=new Battle(40,1,{seed:351,growth:true,adventure:true,plans:[defaultPlan(),defaultPlan()]},true)
  const b=g.basin!,h=g.heroes[0],j=b.journey!,v=j.dragon
  const advance=(n:number)=>{for(let i=0;i<n;i++)g.advance()}
  return {g,b,h,j,v,advance}
}

test('A mounted rider aims a jet and can land and take flight again',()=>{
  const {g,b,h,j,v,advance}=flight()
  deployTrial(g,'rider')
  const target={x:h.x+135,y:h.y}
  const foe=b.wild.roamer('invader',target,450)
  g.input(0,{...neutral(),held:Button.attack,press:Button.attack,aim:0,ground:target})
  advance(12)
  assert.ok(v.jet && foe.hp<foe.max)
  assert.equal(v.ally!.x,h.x)
  j.roost.rider.toggle()
  assert.ok(!v.mounted && !v.jet && v.ally)
  g.input(0,neutral())
  advance(8)
  j.roost.rider.toggle()
  const x=h.x
  g.input(0,{...neutral(),dx:1,press:Button.dash})
  advance(6)
  assert.ok(v.mounted && h.x>x+60)
})

test('The spared mother crosses the battlefield on a horn call and attacks the rider’s enemies',()=>{
  const {g,h,b,v,j,advance}=flight()
  deployTrial(g,'rider')
  advance(8)
  const target=b.wild.roamer('invader',{x:h.x+20,y:h.y},1500)
  assert.ok(v.warden)
  assert.ok(!b.creatures.some(m=>m.hp && m.id===v.mother))
  const origin=v.warden.x
  g.input(0,{...neutral(),press:Button.horn})
  advance(72)
  assert.ok(v.warden.x>origin)
  assert.ok(j.sky.cues.some(c=>c.kind==='strafe' && c.source===-2-v.mother!))
  assert.ok(target.hp<target.max)
})

test('Hatching after slaying Vesper does not summon her back',()=>{
  const {g,b,v,advance}=flight()
  deployTrial(g,'hatch')
  b.creatures.find(m=>m.id===v.mother)!.hp=0
  v.heat=1
  advance(8)
  assert.ok(v.ally && !v.warden && v.mother===undefined)
})
