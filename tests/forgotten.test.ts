import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { Button, dist2, neutral, type Vec } from '../src/game/model'
import { deployTrial, type GodTrial } from '../src/game/warTrial'
import { pack, unpackSolo } from '../src/game/wire'
import type { Divine, God } from '../src/game/forgotten'

function field(id?:GodTrial){
  const g=new Battle(40,1,{seed:351,growth:true,adventure:true,plans:[defaultPlan(),defaultPlan()]},true)
  const h=g.heroes[0],b=g.basin!,j=b.journey!,w=j.gods,v=w.view
  if(id)deployTrial(g,id)
  const step=(n:number)=>{for(let i=0;i<n;i++)g.advance()}
  const shrine=(k:God)=>v.shrines.find(s=>s.kind===k)!
  const mob=(k:Divine)=>b.creatures.find(m=>m.divinity===k&&m.hp)!
  const move=(to:Vec,dx=0)=>Object.assign(h,{x:to.x+dx,y:to.y})
  const press=(button:number)=>g.input(0,{...neutral(),aim:h.dir,press:button})
  return {g,b,j,h,v,w,step,shrine,mob,move,press}
}

test('A regular adventure leaves the shrines asleep. Four real drops reveal the last seal',()=>{
  const {j,b,w,v,shrine,mob,move,step}=field()
  step(12)
  assert.ok(!j.discoveries.includes('gods'))
  assert.equal(v.shrines.length,5)
  const gate=shrine('overlord')
  assert.ok(!gate.seen)
  for(const k of ['storm','sorcerer','architect','mirror'] as const){
    const altar=shrine(k)
    move(altar,-138)
    step(8)
    assert.ok(altar.seen && !mob(k))
    w.act()
    const guardian=mob(k)
    assert.ok(guardian && !gate.seen)
    b.wild.damage(guardian,9000,0,false,true)
    step(4)
    assert.ok(altar.loot && altar.earned===undefined)
    move(altar.loot)
    step(4)
    assert.ok(!altar.loot && altar.earned!==undefined)
    if(k!=='mirror')assert.ok(v.guide && !gate.seen)
  }
  assert.ok(gate.seen && v.focus==='overlord')
  move(gate,-150)
  w.act()
  assert.ok(mob('overlord'))
  assert.ok(j.discoveries.includes('gods'))
})

test('A committed sword cut creates a parryable echo and shatters the Mirror Knight',()=>{
  const {g,h,v,w,step,shrine,mob,press}=field('glass')
  w.act()
  step(25)
  const mirror=mob('mirror')
  press(Button.attack)
  step(34)
  const echo=v.signs.find(q=>q.kind==='echo')!
  assert.ok(!echo.ally && echo.weapon===h.weapon && echo.move==='light')
  const hp=mirror.hp,before=h.hp
  g.input(0,{...neutral(),press:Button.block,held:Button.block,aim:h.dir})
  step(14)
  assert.ok(shrine('mirror').stagger!>g.tick && mirror.hp<hp)
  assert.equal(h.hp,before)
  assert.equal(unpackSolo(pack(g)).basin!.creatures.find(m=>m.id===mirror.id)?.divinity,'mirror')
})

test('Breaking the linked pillar starves the Architect mid-repair',()=>{
  const {b,v,g,step,shrine,mob}=field('stone')
  step(106)
  const body=mob('architect')
  b.wild.damage(body,240,0,false,true)
  step(39)
  const rebuild=v.signs.find(q=>q.kind==='rebuild')!
  const meal=b.creatures.find(m=>m.divinity==='pillar' && dist2(m,rebuild)<6**2)!
  const hp=body.hp
  b.wild.damage(meal,500,0,false,true)
  step(6)
  assert.ok(!v.signs.includes(rebuild) && shrine('architect').stagger!>g.tick)
  step(90)
  assert.ok(body.hp<=hp)
})

test('An armored company conducts a storm, but a grounded player can return the bolt',()=>{
  for(const grounded of [false,true]){
    const {g,h,v,step,mob,move,shrine}=field('lightning')
    step(93)
    const before=h.hp,body=mob('storm'),hp=body.hp
    if(grounded)move(v.rods[0])
    step(35)
    const bolts=v.signs.filter(s=>s.kind==='bolt'&&s.god==='storm')
    if(grounded){
      assert.ok(bolts.some(q=>q.ally)&&body.hp<hp-140 && shrine('storm').stagger!>g.tick)
      assert.equal(h.hp,before)
    }else assert.ok(bolts.length>1 && h.hp<before)
  }
})

test('The Magus uses living soldiers. Sounding the horn severs their strings',()=>{
  const {b,v,step,press}=field('veil')
  step(76)
  const taken=v.puppets.map(p=>b.units(0)[p.slot])
  const lives=taken.map(u=>u.serial)
  assert.ok(taken.length>0 && taken.every(u=>u.stun>0))
  assert.equal(b.creatures.filter(m=>m.divinity==='illusion').length,3)
  press(Button.horn)
  step(6)
  assert.ok(!v.puppets.length && taken.every((u,i)=>u.hp&&u.serial===lives[i]&&u.stun<=0))
})

test('Surviving in the ring turns the eclipse against the Overlord',()=>{
  const {v,step,move,h,g,shrine,mob}=field('eclipse')
  step(178)
  const sun=v.signs.find(q=>q.kind==='eclipse')!,body=mob('overlord')
  const hp=body.hp,before=h.hp
  move(sun,-155)
  step(10)
  assert.equal(h.hp,before)
  assert.ok(shrine('overlord').stagger!>g.tick && body.hp<hp-170)
})

test('All five relics work together against a live undead army',()=>{
  const {v,step,press,b}=field('ascension')
  const living=()=>b.creatures.filter(m=>m.hp&&m.undead).length
  const before=living()
  press(Button.dash)
  step(26)
  assert.ok(v.signs.some(q=>q.ally&&q.kind==='decoy'))
  press(Button.rush)
  step(52)
  assert.ok(v.signs.some(q=>q.ally&&q.kind==='echo'))
  assert.ok(v.signs.some(q=>q.ally&&q.kind==='bolt'&&q.god==='storm'))
  press(Button.horn)
  step(6)
  assert.equal(v.towers.length,2)
  assert.ok(v.signs.some(q=>q.ally&&q.kind==='meteor'))
  step(90)
  assert.ok(living()<before)
})
