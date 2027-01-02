import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { sendFieldOrder } from '../src/game/fieldCommand'
import { starOrder } from '../src/game/starAge'
import { advanceGuard, type GuardOrder } from '../src/game/starGuard'
import { fromStreet, toStreet } from '../src/game/starStreet'
import { deployTrial } from '../src/game/warTrial'

function start() {
  const game=new Battle(40,1,{
    seed:351,growth:true,opening:true,adventure:true,staged:true,plans:[defaultPlan(),defaultPlan()],
  },true)
  const step=deployTrial(game,'starAge',undefined,{
    street:true,auto:false,consent:false,construction:true,defense:true,
  })
  if(typeof step!=='function')throw Error('missing trial')
  const b=game.basin!,v=b.starAge!,w=v.works!,d=w.defense!,g=d.guard
  const order=(command:GuardOrder)=>starOrder(b,command)
  const run=(ticks:number)=>{for(let i=0;i<ticks;i++){game.advance(true);step()}}
  const members=()=>g.slots.map(slot=>b.units(0)[slot])
  return {game,b,v,w,d,g,order,run,members}
}

test('a real detachment marches between gates, stays out of delegated expeditions, and can be recalled',()=>{
  const {b,v,d,g,order,run,members}=start()
  const free=g.available,total=b.units(0).filter(u=>u.hp).length
  assert.ok(free>=4)
  order('guard:2')
  assert.equal(g.count,2)
  assert.equal(g.available,free-2)
  order('guard:captain')
  assert.ok(g.captain)
  assert.equal(g.captain,g.candidate)
  const captain=g.captain
  order('guard:4')
  assert.equal(g.count,4)
  assert.equal(g.captain,captain)
  assert.equal(b.units(0).filter(u=>u.hp).length,total)
  assert.equal(new Set(g.serials).size,4)
  order('guard:2')
  const before=[...g.serials]
  starOrder(b,'realm')
  run(240)
  assert.ok(v.quest.group)
  assert.ok(v.quest.group.serials.every(s=>!g.serials.includes(s)))
  assert.deepEqual(g.serials,before)
  assert.equal(g.posted,2)
  assert.ok(members().every(u=>toStreet(v,u).x>600))
  d.front='west'
  run(750)
  assert.ok(members().every(u=>toStreet(v,u).x<293)) // 112 world units from the west post
  assert.equal(g.posted,2)
  order('guard:dismiss')
  assert.equal(g.captain,undefined)
  assert.equal(g.count,2)
  order('guard:captain')
  const guards=members()
  order('guard:release')
  assert.equal(g.captain,undefined)
  assert.equal(g.count,0)
  assert.ok(guards.every(u=>!u.group))
})

test('map orders override the posted watch and a reused slot never inherits command',()=>{
  const {b,v,g,order,members}=start()
  order('guard:4')
  order('guard:captain')
  const [captain,second]=members()
  const id=sendFieldOrder(b,0,[second.slot],{x:v.x,y:v.y+310,mission:'guard',site:-1,post:-1})
  advanceGuard(b,v)
  assert.equal(g.count,3)
  assert.equal(g.losses,0)
  assert.equal(second.group,id)
  captain.serial+=100
  captain.group=0
  advanceGuard(b,v)
  assert.equal(g.count,2)
  assert.equal(g.captain,undefined)
  assert.equal(g.losses,1)
  order('guard:release')
  assert.equal(second.group,id)
  assert.equal(g.losses,1)
})

test('guard volleys use the soldiers at the gate, a captain improves them, and retaliation needs a breach',()=>{
  const {game,b,v,w,g,order,members}=start()
  order('guard:2')
  v.wallProgress=1
  const outside=fromStreet(v,{x:714,y:350})
  const m=b.journey!.unliving.spawn('giant',outside,b.journey!.seat)
  Object.assign(m,outside)
  w.raiders.push(m.id)
  advanceGuard(b,v)
  assert.equal(m.hp,m.max,'a marching guard cannot shoot from across town')
  for(const u of members())Object.assign(u,fromStreet(v,{x:684,y:350}))
  advanceGuard(b,v)
  assert.equal(g.status,'fight')
  assert.equal(g.hp,g.max)
  assert.equal(m.max-m.hp,36)
  assert.equal(g.volley-game.tick,96)
  order('guard:captain')
  game.tick=g.volley
  advanceGuard(b,v)
  assert.equal(g.volley-game.tick,75)
  assert.equal(m.max-m.hp,36+48)
  assert.equal(g.hp,g.max)
  w.gateHp=0
  advanceGuard(b,v)
  assert.ok(g.hp<g.max)
  const hp=g.hp
  advanceGuard(b,v)
  assert.equal(g.hp,hp,'counterattacks have a cooldown')
  m.hp=1
  game.tick=g.volley
  advanceGuard(b,v)
  assert.equal(m.hp,0)
  assert.equal(g.kills,1)
  const [captain]=members()
  // Apply lethal damage after armor. An earlier blocked hit can grant
  // the shield bearer protection even from a large pre-armor hit.
  game.army.hitTroop(game,captain,1000)
  assert.equal(captain.hp,0)
  advanceGuard(b,v)
  assert.equal(g.losses,1)
  assert.equal(g.count,1)
  assert.equal(g.captain,undefined)
  assert.ok(!g.slots.includes(captain.slot))
})

test('patrol follows intruders inside, hold stays at the gate, a wounded watch regroups at the plaza',()=>{
  const {b,v,w,g,order,members,run}=start()
  order('guard:2')
  const pos=fromStreet(v,{x:411,y:345})
  const m=b.journey!.unliving.spawn('revenant',pos,b.journey!.seat)
  Object.assign(m,pos)
  w.raiders.push(m.id)
  const q=b.teams[0].squads[g.id-1]!
  order('guard:patrol')
  advanceGuard(b,v)
  assert.equal(q.x,pos.x)
  order('guard:hold')
  advanceGuard(b,v)
  assert.equal(q.x,fromStreet(v,{x:650,y:345}).x)
  w.raiders.length=0
  b.wild.retireRoamer(m)
  for(const u of members())u.hp=3
  advanceGuard(b,v)
  assert.equal(g.status,'regroup')
  assert.equal(q.x,v.x)
  run(860)
  assert.ok(g.hp>g.max*.7)
  assert.equal(g.status,'watch')
})

test('the whole watch can hold against the first siege while the ruler is away',()=>{
  const {game,b,v,w,d,g,order,run}=start()
  w.done.push('wall')
  w.nextRaid=game.tick+420
  order('guard:4')
  order('guard:captain')
  run(240)
  Object.assign(game.heroes[0],fromStreet(v,{x:518,y:800}))
  run(180)
  assert.equal(w.raiders.length,1)
  assert.equal(g.count,4)
  assert.equal(g.posted,4)
  assert.ok(b.creatures.some(m=>m.id===w.sieger && m.hp>0))
  for(let i=0;!d.last&&i<1500;i++)run(1)
  assert.ok(d.last?.cleared)
  assert.equal(d.last.breach,false)
  assert.equal(d.last.captain,g.captain)
  assert.equal(d.last.guard,4)
  run(840)
  assert.equal(d.front,'west')
  assert.equal(g.posted,4)
  assert.ok(g.slots.every(slot=>toStreet(v,b.units(0)[slot]).x<293))
})

test('a captain at the broken gate rallies once and stops the giant for two seconds',()=>{
  const {game,b,v,w,d,g,order,run}=start()
  w.done.push('wall')
  w.gateHp=20
  w.nextRaid=game.tick+420
  order('guard:2')
  order('guard:captain')
  run(240)
  Object.assign(game.heroes[0],fromStreet(v,{x:518,y:800}))
  for(let i=0;!d.battle?.breach&&i<800;i++)run(1)
  assert.ok(d.battle?.breach)
  const giant=b.creatures.find(m=>m.id===w.sieger)!
  run(1)
  assert.equal(g.rallyWave,d.wave)
  assert.equal(g.rallyAt,game.tick)
  assert.equal(d.battle.rally,true)
  assert.equal(b.wild.free(giant),false)
  const x=giant.x
  run(110)
  assert.equal(giant.x,x)
  run(20)
  assert.ok(giant.x<x)
  assert.equal(w.log.filter(e=>e.event==='rally').length,1)
})
