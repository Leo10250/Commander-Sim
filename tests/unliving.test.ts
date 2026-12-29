import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { deployTrial, type DeadTrial } from '../src/game/warTrial'
import { dist2 } from '../src/game/model'

function adventure(id?:DeadTrial){
  const g=new Battle(40,1,{seed:351,growth:true,adventure:true,plans:[defaultPlan(),defaultPlan()]},true)
  if(id)deployTrial(g,id)
  const b=g.basin!, j=b.journey!, u=j.unliving, v=u.view, h=g.heroes[0]
  const step=(n:number)=>{for(let i=0;i<n;i++)g.advance()}
  return {g,b,j,u,v,h,step}
}

test('A hearse owns only the bodies it picked up. An intercepted load can be burnt or claimed once',()=>{
  const {b,u,v,h,step}=adventure()
  const cart=u.hostiles.find(m=>m.undead.role==='wagon')!
  const g=u.remember(cart,'archer',{gear:2})
  const second=u.remember({x:cart.x+8,y:cart.y+5},'pike')
  step(50)
  assert.equal(cart.undead.cargo,2)
  assert.equal(u.raise(g,g,true,0),undefined)
  Object.assign(h,{x:cart.x,y:cart.y})
  b.wild.damage(cart,cart.hp,0,true,true)
  step(2)
  assert.equal(v.bells[0].souls,0)
  assert.ok(v.anchorKnown)
  const recovered=v.graves.find(p=>p.id===g.id)!
  assert.equal(recovered.gear,2)
  assert.ok(u.raise(recovered,h,true,0))
  assert.equal(u.raise(recovered,h,false,0),undefined)
  u.burn(cart,60)
  assert.ok(!v.graves.some(p=>p.id===second.id))
})

test('The first expedition grows out of a delivered load, annexes a defended stockade and can be liberated',()=>{
  const {b,j,u,h,v,step}=adventure()
  const root=v.bells[0]
  assert.equal(root.known,false)
  assert.equal(v.target,undefined)
  step(970)
  assert.equal(root.souls,5)
  const bell=v.bells[1]
  assert.equal(bell.state,'blight')
  assert.ok(b.wilderness[bell.wild!].guards>0)
  step(1480)
  const t=b.frontier!.towns[bell.town]
  assert.equal(t.culture,'orc')
  assert.equal(bell.state,'black')
  assert.equal(u.parish.threshold(bell),3)
  assert.equal(b.wilderness[t.wild].guards,0)
  assert.equal(j.discoveries.includes('unliving'),false)
  Object.assign(h,{x:t.x,y:t.y})
  assert.equal(u.parish.choice(),undefined)
  for(const m of u.hostiles)if(dist2(m,t)<260**2)b.wild.damage(m,m.hp,0)
  step(6)
  assert.equal(j.discoveries.includes('unliving'),true)
  assert.ok(u.rite(true))
  assert.equal(t.owner,0)
  assert.equal(b.wilderness[t.wild].owner,0)
  assert.equal(bell.state,'free')
  assert.ok(t.sanctuary && j.schools.includes('warder'))
  assert.equal(u.rite(false),false)
})

test('The King returns through an intact anchor. Severing it ends rebirth and opens the bell to binding',()=>{
  const {b,u,h,v,step}=adventure()
  const root=v.bells[0]
  const king=u.hostiles.find(m=>m.id===v.king)!
  b.wild.damage(king,king.hp,0)
  step(2)
  assert.ok(v.rebirth && v.relic)
  v.rebirth=b.game.tick+2
  step(2)
  assert.ok(v.king!==undefined && v.king!==king.id)
  assert.equal(v.returns,1)
  const next=u.hostiles.find(m=>m.id===v.king)!
  b.wild.damage(next,next.hp,0)
  step(2)
  for(const m of u.hostiles)b.wild.damage(m,m.hp,0)
  Object.assign(h,{x:root.x,y:root.y})
  step(4)
  assert.equal(v.anchor,undefined)
  assert.equal(v.rebirth,undefined)
  assert.equal(v.king,undefined)
  assert.ok(u.rite(false))
  assert.equal(root.state,'bound')
  assert.ok(v.allies.some(m=>m.undead.role==='caller'))
})

test('Rowan is one recorded life. The black standard can give it back without copying the captain',()=>{
  const {b,u,v,j,h,step}=adventure('knight')
  const knight=u.hostiles.find(m=>m.undead.role==='knight')!
  assert.equal(knight.undead.memory?.serial,1)
  assert.equal(knight.undead.memory?.drill,'iron')
  assert.ok(!v.graves.some(g=>g.name==='Rowan'))
  const banner=u.hostiles.find(m=>m.undead.leader===knight.id)!
  b.wild.damage(banner,banner.hp,0,true,true)
  step(2)
  assert.ok(b.horn(h))
  step(2)
  assert.ok(j.legion.view?.story.every(e=>e.name==='Rowan'))
  assert.equal(j.legion.view?.story.at(-1)?.kind,'returned')
  assert.equal(v.allies.filter(m=>m.undead.memory?.name==='Rowan').length,1)
  assert.ok(!u.hostiles.includes(knight))
})
