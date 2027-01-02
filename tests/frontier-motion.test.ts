import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { pack, unpackSolo } from '../src/game/wire'
import { FrontierMotion, followAxis, sampleTime, soldierPosition, strideHeading, wheelTravel } from '../src/view/frontierMotion'
import { dragonPose } from '../src/view/dragonPose'

function adventure() {
  const g = new Battle(40, 1, {
    seed: 351, growth: true, adventure: true, plans: [defaultPlan(), defaultPlan()],
  }, true)
  const f = unpackSolo(pack(g))
  f.basin!.journey!.dragon.ally = { x: 100, y: 100, dir: 0 }
  return f
}

test('Frontier movement spans repeated snapshots, leaving combat geometry and simulation positions intact', () => {
  const motion = new FrontierMotion(), first = adventure()
  motion.accept(first, undefined, 0)
  const next = structuredClone(first), v = next.basin!, world = v.frontier!
  next.tick = 6
  v.journey!.dragon.ally!.x += 36
  v.journey!.dragon.strike = { x: 135, y: 150, radius: 100, at: 42 }
  const guard = world.folk![0], beast = v.creatures.find(m => m.id === world.horde!.mountain)!
  guard.y += 12
  beast.x += 24
  motion.accept(next, first, 100)
  assert.equal(motion.draw(next, 125, .75).basin!.journey!.dragon.ally!.x, 109)
  const repeated = structuredClone(next)
  repeated.tick = 8
  repeated.basin!.frontier!.folk!.reverse()
  motion.accept(repeated, next, 133)
  const halfway = motion.draw(repeated, 150, .5).basin!
  assert.equal(halfway.journey!.dragon.ally!.x, 118)
  assert.equal(halfway.frontier!.folk!.find(u => u.id === guard.id)!.y, guard.y - 6)
  assert.equal(halfway.creatures.find(m => m.id === beast.id)!.x, beast.x - 12)
  assert.deepEqual(halfway.journey!.dragon.strike, v.journey!.dragon.strike)
  assert.equal(repeated.basin!.journey!.dragon.ally!.x, 136)
  assert.equal(motion.draw(repeated, 220, 1).basin!.journey!.dragon.ally!.x, 136)
})

test('Garrick, his riders and Mira interpolate independently even when the parties change order',()=>{
  const motion=new FrontierMotion(),first=adventure()
  const j=first.basin!.journey!
  j.heart!.mira.stage='apprentice'
  const leader=j.wanderers!.parties.find(p=>p.name==='Garrick')!
  motion.accept(first,undefined,0)
  const next=structuredClone(first),v=next.basin!.journey!
  next.tick=6
  const g=v.wanderers!.parties.reverse().find(p=>p.name==='Garrick')!
  g.x+=12
  g.escort[0].x-=16
  v.heart!.mira.y+=10
  motion.accept(next,first,100)
  const halfway=motion.draw(next,150,.5).basin!.journey!
  const group=halfway.wanderers!.parties.find(p=>p.name==='Garrick')!
  assert.equal(group.x,leader.x+6)
  assert.equal(group.escort[0].x,leader.escort[0].x-8)
  assert.equal(halfway.heart!.mira.y,j.heart!.mira.y+5)
  assert.equal(g.x,leader.x+12)
})

test('An envoy faces its trip until the last stride, then idles without altering simulation state',()=>{
  const motion=new FrontierMotion(),first=adventure()
  first.basin!.journey!.envoy={x:130,y:210,from:2,arrived:false}
  motion.accept(first,undefined,0)
  const next=structuredClone(first)
  next.tick=6
  const envoy=next.basin!.journey!.envoy!
  envoy.x-=18
  envoy.arrived=true
  motion.accept(next,first,100)
  const at=(ms:number)=>motion.draw(next,ms,.5).basin!.journey!.envoy!
  assert.equal(strideHeading(at(150)),Math.PI)
  assert.equal(at(150).x,121)
  assert.equal(strideHeading(at(208)),undefined)
  assert.equal(strideHeading(envoy),undefined)
})

test('A cart’s hoof and wheel cycles follow distance around corners, stop at rest and reset after teleporting',()=>{
  const motion=new FrontierMotion()
  let f=adventure()
  const cart=(s:typeof f)=>s.basin!.journey!.wealth!.princes.merchants[0]
  motion.accept(f,undefined,0)
  let now=0
  const ride=(dx:number,dy:number)=>{
    const next=structuredClone(f)
    next.tick+=6
    cart(next).x+=dx
    cart(next).y+=dy
    now+=100
    motion.accept(next,f,now)
    f=next
    assert.equal(wheelTravel(cart(f)),undefined)
    return wheelTravel(cart(motion.draw(f,now+50,.5)))
  }
  assert.equal(ride(10,0),5)
  assert.equal(ride(0,20),20)
  assert.equal(ride(0,0),30)
  assert.equal(ride(-10,0),35)
  assert.equal(ride(300,0),0)
})

test('Companion badges follow army interpolation, and new bodies and teleports appear immediately', () => {
  const motion = new FrontierMotion(), f = adventure()
  f.armies[0][0].hp = 50
  f.basin!.frontier!.fellowship = [{ index: 0, gift: 'oath', name: 'Aldric', rank: 1, down: 0, trained: 0 }]
  motion.accept(f, undefined, 0)
  const next = structuredClone(f)
  next.tick = 2
  next.armies[0][0].x += 8
  next.basin!.journey!.dragon.ally!.x = 500
  motion.accept(next, f, 33)
  const pose = motion.draw(next, 41, .25)
  assert.equal(pose.armies[0][0].x, soldierPosition(next.armies[0][0], f.armies[0][0], .25).x)
  assert.equal(pose.basin!.journey!.dragon.ally!.x, 500)
  assert.equal(soldierPosition(next.armies[0][0], undefined, 0), next.armies[0][0])
})

test('Mounted bodies and their effects use the displayed rider between snapshots without moving the simulation', () => {
  const motion = new FrontierMotion(), f = adventure(), j = f.basin!.journey!
  j.dragon.stage = 'grown'
  j.dragon.mounted = true
  const original = { ...j.dragon.ally! }
  motion.accept(f, undefined, 0)
  const hero = { ...f.heroes[0], x: 212, y: 304, dir: Math.PI }
  for (const dx of [0, 2, 5, 8]) {
    const view = motion.draw(f, dx*3, dx/10, {...hero, x:hero.x+dx})
    assert.deepEqual(view.basin!.journey!.dragon.ally, {x:212+dx,y:304,dir:Math.PI})
    assert.deepEqual(j.dragon.ally, original)
  }
  const a = dragonPose(f,-1,false,6), b = dragonPose(f,-1,false,6.5)
  assert.equal(a.frame,b.frame)
  assert.equal(a.labelHeight,b.labelHeight)
  assert.ok(a.height>b.height && a.height-b.height<1)
  assert.deepEqual(dragonPose(f,-1,true,6),dragonPose(f,-1,true,11))

  delete j.dragon.mounted
  j.walking!.aboard = true
  const cityX = j.walking!.x
  motion.accept(f, undefined, 100)
  assert.equal(motion.draw(f,110,.3,hero).basin!.journey!.walking!.x,hero.x)
  assert.equal(j.walking!.x,cityX)
})

test('Camera keeps the same gap behind a moving rider across uneven refresh intervals', () => {
  let camera = 0, position = 0
  for (const seconds of [.007,.011,.023,.009]) {
    const travel = 365*seconds
    position += travel
    camera = followAxis(camera,position,travel,seconds)
  }
  assert.ok(Math.abs(camera-followAxis(0,position,position,.05))<1e-9)
})

test('Both armies interpolate at the same pace and retain authoritative feet across packet jitter', () => {
  const motion = new FrontierMotion(), first = adventure()
  for (const side of first.armies) side[0].hp=25
  const next = structuredClone(first)
  next.tick = 2
  for (const side of next.armies) side[0].x += 24
  const arrival = sampleTime(0,2,40)
  assert.ok(Math.abs(arrival-1000/30)<1)
  assert.equal(sampleTime(arrival,2,2400),2400)
  motion.accept(next,first,arrival)
  for (const alpha of [0,.25,.5,.75,1]) {
    const draw = motion.draw(next,arrival+alpha*1000/30,alpha)
    for (const side of [0,1]) {
      const x = first.armies[side][0].x
      assert.equal(draw.armies[side][0].x,x+24*alpha)
      assert.equal(next.armies[side][0].x,x+24)
    }
  }
})

test('A visiting pilot and both types of mount use the same displayed position without moving the host snapshot',()=>{
  const motion=new FrontierMotion(), f=adventure(), j=f.basin!.journey!
  f.partner={...f.heroes[0],x:260,y:315,dir:1}
  const pilot={...f.partner,x:275.5,y:301.25,dir:2}
  const original={...j.dragon.ally!}
  j.dragon.partnerMounted=true
  motion.accept(f,undefined,0)
  const wing=motion.draw(f,25,.5,f.heroes[0],pilot).basin!.journey!.dragon.ally!
  assert.deepEqual(wing,{x:pilot.x,y:pilot.y,dir:pilot.dir})
  assert.deepEqual(j.dragon.ally,original)
  delete j.dragon.partnerMounted
  j.walking!.partnerAboard=true
  const before=j.walking!.x
  motion.accept(f,undefined,33)
  const city=motion.draw(f,50,.5,f.heroes[0],pilot).basin!.journey!.walking!
  assert.equal(city.x,pilot.x)
  assert.equal(city.y,pilot.y)
  assert.equal(j.walking!.x,before)
  assert.equal(f.partner.x,260)
})
