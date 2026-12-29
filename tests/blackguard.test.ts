import test from 'node:test'
import assert from 'node:assert/strict'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { dist2 } from '../src/game/model'

function field(){
  const game=new Battle(40,1,{seed:351,growth:true,adventure:true,plans:[defaultPlan(),defaultPlan()]},true)
  const b=game.basin!,j=b.journey!,h=game.heroes[0],u=j.unliving
  Object.assign(h,{x:j.dragon.nest.x-425,y:j.dragon.nest.y,invuln:0})
  const p=(x:number,y=0)=>({x:h.x+x,y:h.y+y})
  const step=(n:number)=>{for(let i=0;i<n;i++)game.advance()}
  return {game,b,j,h,u,p,step}
}

test('A gust can scatter the defenders but leaves the anchor fixed',()=>{
  const {j,u}=field()
  const anchor=u.hostiles.find(m=>m.undead.role==='anchor')!
  const p={x:anchor.x,y:anchor.y}
  j.sky.carry(anchor,{x:p.x+30,y:p.y})
  assert.equal(dist2(anchor,p),0)
  assert.ok(!j.sky.held(anchor))
})

test('A throng drags down a soldier. A bite follows the victim out of the melee',()=>{
  const {b,j,u,p,game,step}=field()
  j.join(p(76),'warrior')
  game.army.refreshRoster(b)
  const soldier=b.units(0)[0]
  for(const y of [-12,0,12])u.spawn('ghoul',p(94,y),0)
  step(20)
  assert.ok((soldier.slowedUntil??0)>game.tick)
  assert.ok(b.bites.some(v=>v.side===0&&v.slot===soldier.slot&&v.bell===0))
})

test('The horn stays a stolen captain. Break his banner and his volley returns on your side',()=>{
  const {u,p,b,step}=field()
  const knight=u.spawn('knight',p(112),0,false,{id:17,kind:'archer',gear:1,side:0,name:'Bryn',drill:'sky'})
  const flag=u.hostiles.find(v=>v.undead.leader===knight.id)!
  step(4)
  assert.ok(knight.undead.cast)
  assert.ok(u.horn())
  step(46)
  assert.equal(knight.undead.cast,undefined)
  assert.equal(knight.x,p(112).x)
  b.wild.damage(flag,500,0)
  step(4)
  assert.ok(knight.undead.broken&&u.horn())
  u.spawn('ghoul',p(95),0,true)
  const foe=b.wild.roamer('invader',p(202),450)
  step(54)
  assert.ok(u.view.cues.some(q=>q.ally&&q.kind==='volley'))
  step(38)
  assert.ok(foe.hp<foe.max)
})

test('Breaking the prayer leaves a real grave for a rival caller, with the old weapons intact',()=>{
  const {u,p,b,step}=field()
  const grave=u.remember(p(113),'archer',{gear:2})
  const first=u.spawn('caller',p(190),0)
  step(6)
  assert.ok(first.undead.cast)
  b.wild.damage(first,28,0)
  step(4)
  assert.equal(first.undead.cast,undefined)
  assert.ok(u.view.graves.includes(grave))
  u.spawn('caller',p(162),0,true)
  step(108)
  const archer=u.view.allies.find(v=>v.undead.memory===grave)!
  assert.equal(archer.undead.role,'revenant')
  assert.equal(archer.undead.memory?.gear,2)
  assert.ok(!u.view.graves.includes(grave))
})

test('A hollow dragon needs a living caller to keep its ribs together',()=>{
  const {u,p,b,step}=field()
  const dragon=u.spawn('dragon',p(-178),0), caller=u.spawn('caller',p(-210),0)
  b.wild.damage(dragon,3000,0)
  step(4)
  assert.ok(dragon.undead.shattered&&caller.undead.cast)
  step(172)
  assert.ok(!dragon.undead.shattered&&dragon.hp>dragon.max/2)
  b.wild.damage(dragon,3000,0)
  step(6)
  assert.ok(dragon.undead.shattered)
  b.wild.stagger(caller)
  step(6)
  assert.equal(dragon.hp,0)
  assert.ok(!u.hostiles.includes(dragon))
})

test('Green flame travels along the original flight path and wakes the fallen it crosses',()=>{
  const {u,p,h,step}=field()
  const dragon=u.spawn('dragon',p(-184),0), grave=u.remember(p(-76),'shield')
  const hp=h.hp
  step(63)
  assert.ok(u.view.cues.some(c=>c.kind==='beam'&&c.source===dragon.id))
  assert.equal(h.hp,hp)
  assert.ok(u.view.graves.includes(grave))
  step(54)
  assert.ok(dragon.x>h.x&&h.hp<hp)
  assert.ok(u.hostiles.some(v=>v.undead.memory===grave))
})

test('Losing both arms cancels the hammer blow. The fallen limbs crawl away and the giant stomps',()=>{
  const {u,p,b,h,step}=field()
  const giant=u.spawn('giant',p(89),0)
  step(4)
  assert.ok(u.view.cues.some(q=>q.kind==='crush'))
  b.wild.damage(giant,570,0)
  step(4)
  assert.equal(giant.undead.rank,2)
  assert.equal(u.hostiles.filter(v=>v.undead.role==='ghoul'&&dist2(v,h)<120**2).length,2)
  assert.ok(!u.view.cues.some(q=>q.kind==='crush'))
  step(47)
  assert.ok(u.view.cues.some(q=>q.kind==='shock'))
})
