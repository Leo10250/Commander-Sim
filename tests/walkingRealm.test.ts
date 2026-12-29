import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { Button, MID, dist2, neutral } from '../src/game/model'
import { contain } from '../src/game/map'
import { repairTicks } from '../src/game/walkingRealm'
import { sendFieldOrder } from '../src/game/fieldCommand'
import { pack,unpackSolo } from '../src/game/wire'

function scene(id:string){
  const g=new Battle(40,1,{seed:351,growth:true,adventure:true,plans:[defaultPlan(),defaultPlan()]},true)
  const b=g.basin!,j=b.journey!,h=g.heroes[0],w=j.citadel
  w.trial(id)
  const v=w.view, step=(n:number)=>{for(let i=0;i<n;i++)g.advance()}
  const mob=(name:string)=>b.creatures.find(m=>m.citadel===name)!
  return {g,b,j,h,w,v,step,mob}
}

test('A broken chain interrupts a windup and leaves a boardable, wounded citadel',()=>{
  const {b,h,w,v,step,mob,g}=scene('citadel')
  step(4)
  assert.ok(v.cues.some(c=>c.wind))
  assert.equal(w.act(false),false)
  b.wild.damage(mob('body'),499,0,false,true)
  const chain=mob('left')
  b.wild.damage(chain,chain.hp,0,false,true)
  step(2)
  assert.ok(v.knee && !v.ally && v.arms[0]===0 && v.legs[0]===0)
  Object.assign(h,{x:v.x-70,y:v.y})
  assert.equal(w.act(false),true)
  step(6)
  assert.ok(v.aboard && v.ally && v.hp<v.max)
  assert.equal(v.arms[0],0)
  assert.ok(!b.creatures.some(m=>m.citadel))
  const x=v.x
  g.input(0,{...neutral(),dx:1,press:Button.attack,aim:0})
  step(22)
  assert.ok(v.x>x+32 && dist2(v,h)<4)
  assert.ok(v.cues.some(c=>c.kind==='throw'))
  g.input(0,{...neutral(),press:Button.bash})
  step(2)
  assert.ok(v.cues.some(c=>c.kind==='stomp'))
  assert.ok(unpackSolo(pack(g)).basin!.journey!.walking!.aboard)
  assert.equal(w.act(false),true)
  assert.ok(!v.aboard && dist2(v,h)>45**2)
})

test('The autonomous rescue takes the actual cart and delivers its passengers exactly once',()=>{
  const {b,w,v,j,step}=scene('exodus')
  const cart=b.frontier!.wagons.find(t=>t.x===v.trail!.x && t.y===v.trail!.y)!
  assert.ok(v.aboard && cart.load>0)
  assert.ok(w.act(true))
  step(32)
  assert.equal(v.families?.load,cart.load)
  assert.ok(!b.frontier!.wagons.includes(cart))
  step(213)
  assert.equal(v.escorted,cart.load)
  assert.ok(!v.families)
  const port=j.walking!.refuges.find(p=>p.town===cart.to)!
  assert.equal(port.people,cart.load)
  assert.equal(port.from,cart.from)
  assert.equal(v.culture,'orchard')
  assert.ok(w.act(true))
  assert.equal(v.roaming,false)
  assert.equal(v.escorted,cart.load)
})

test('The whole village boards in waves. Its school survives a change at the source',()=>{
  const {b,w,v,j,step}=scene('haven')
  const town=b.frontier!.towns.find(t=>t.site===4)!
  const initial=town.population
  w.act(true)
  step(12)
  const convoy=v.families!
  assert.ok(town.danger && convoy.load>0 && convoy.waiting)
  assert.equal(town.population+convoy.load,initial)
  assert.equal(convoy.manifest.leader,'Rowan')
  j.guilds.receive(town,'storm','Leon')
  step(140)
  assert.equal(v.families?.load,initial)
  assert.equal(v.escorted,0)
  step(195)
  const home=j.guilds.house(convoy.to)!
  assert.ok(home.crafts.includes('giant') && home.crafts.includes('wolf') && !home.crafts.includes('storm'))
  assert.equal(home.legacy,'Rowan')
  assert.equal(v.refuges[0].people,initial)
  assert.equal(v.escorted,initial)
  assert.ok(!v.families)
})

test('Walking away early saves only the people who reached the ramp',()=>{
  const {g,b,v,step}=scene('haven')
  const town=b.frontier!.towns.find(t=>t.site===4)!,initial=town.population
  step(12)
  g.input(0,{...neutral(),dx:-1})
  step(72)
  const aboard=v.families!.load
  assert.ok(!v.families?.waiting && aboard>0 && aboard<initial)
  assert.ok(town.population>=initial-aboard)
  step(90)
  assert.equal(v.families!.load,aboard)
})

test('The pilot throws the actual attacker across the battlefield',()=>{
  const {g,b,v,step}=scene('exodus')
  const foe=b.wild.roamer('invader',{x:v.x+99,y:v.y+10},300)
  const target={x:v.x+333,y:v.y-32}
  g.input(0,{...neutral(),press:Button.block,ground:target})
  step(4)
  assert.ok(v.cues.some(c=>c.kind==='cast' && c.victim===-2-foe.id))
  step(56)
  assert.ok(dist2(foe,target)<20**2)
  assert.ok(foe.hp<200)
})

test('A direct boulder strike cuts off a timber crossing until the deck is rebuilt',()=>{
  const {g,b,w,v,step}=scene('parade')
  assert.ok(w.act(false))
  const target={x:MID.x,y:v.y}
  g.input(0,{...neutral(),press:Button.attack,ground:target})
  step(75)
  assert.equal(v.breaches.length,1)
  const p={...target}
  contain(p,b,1)
  assert.notEqual(p.x,target.x)
  step(repairTicks)
  assert.equal(v.breaches.length,0)
  Object.assign(p,target)
  contain(p,b,1)
  assert.equal(p.x,target.x)
})

test('A forge crew reforges lost arms, while dragon and bell crews call their own allies',()=>{
  const forge=scene('rampart')
  assert.deepEqual(forge.v.arms,[0,0])
  const hull=forge.v.hp
  forge.g.input(0,{...neutral(),press:Button.horn})
  forge.step(2)
  assert.ok(forge.v.hp>hull && forge.v.arms.every(x=>x>0))
  const spire=scene('spire')
  spire.w.horn()
  assert.ok(spire.j.dragon.ally && spire.v.cues.some(c=>c.kind==='flame'))
  spire.step(45)
  const bone=scene('ossuary')
  const dead=bone.j.unliving.view.graves.length
  bone.w.horn()
  bone.step(12)
  assert.ok(bone.j.unliving.view.graves.length<dead)
  assert.ok(bone.j.unliving.view.allies.some(m=>m.undead.role==='giant'))
})

test('Field orders attach the citadel to a company and recall releases it',()=>{
  const {b,v,step}=scene('parade')
  step(2)
  const slots=b.units(0).filter(u=>u.hp).map(u=>u.slot)
  const dest={x:v.x+480,y:v.y,site:-1,post:-1}
  assert.ok(v.captain)
  assert.equal(sendFieldOrder(b,0,slots,{...dest,mission:'guard'}),1)
  step(10)
  assert.equal(v.squad,1)
  assert.ok(v.captain)
  sendFieldOrder(b,0,slots,{...dest,mission:'return'})
  step(2)
  assert.equal(v.squad,undefined)
})

test('The falling tower crushes creatures in the direction of the fall and leaves one grave',()=>{
  const {b,j,v,mob,step}=scene('citadel')
  const target=b.wild.roamer('guard',{x:v.x+129,y:v.y},163)
  b.wild.damage(mob('body'),12000,0,false,true)
  step(4)
  assert.ok(v.fall!==undefined && target.hp && !v.hp)
  step(108)
  assert.equal(target.hp,0)
  assert.equal(j.unliving.view.graves.filter(g=>g.kind==='titan' && dist2(g,v)<182**2).length,1)
})
