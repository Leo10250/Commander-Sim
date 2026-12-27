import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Battle } from '../src/game/battle'
import { Button, CAMPS, CAMP_HP, HERO_HP, MID, SIDES, SOLDIER_HP, dist2, foe, guardRadius,
  neutral, sign, type Army, type Input, type Side, type Vec } from '../src/game/model'
import { pack, unpack } from '../src/game/wire'

function step(g:Battle, ticks:number) { for(let i=0;i<ticks;i++) g.advance() }
function command(g:Battle, cmd: Partial<Input>, s:Side=0) { g.input(s,{...neutral(),...cmd}) }
function quiet(n:Army,s:Side=0) {
  const g = new Battle(n)
  // Isolate formation movement from combat, then introduce specific threats.
  for(const u of g.army.troops[foe(s)]) { u.hp=0; u.rest=200 }
  Object.assign(g.heroes[foe(s)],{x:s ? 90 : 2030,y:100})
  return g
}
function ranges(g:Battle,s:Side,a:Vec) {
  return g.army.troops[s].filter(u=>u.hp).map(u=>Math.sqrt(dist2(u,a))).sort((a,b)=>a-b)
}

for (const n of [40,100,250] as const) {
  test(n+' escorts keep up with continuous running, a dash and a reversal on either team',()=>{
    for(const s of SIDES) {
      const g=quiet(n,s)
      const h=g.heroes[s], dir=sign(s)
      command(g,{order:'follow',dx:dir},s)
      step(g,110)
      command(g,{dx:dir,dy:-dir,press:Button.dash},s)
      step(g,72)
      command(g,{dx:-dir,dy:dir},s)
      step(g,115)
      const moving=ranges(g,s,h)
      assert(moving[2] < 80,'close escorts must be in reach of a threat')
      assert(moving[Math.floor(n*.9)] < guardRadius(n)*1.23,'the rear should not fall behind')
      command(g,{},s)
      step(g,120)
      const still=ranges(g,s,h)
      assert(still[n-1] < guardRadius(n)*1.27)
      assert(g.army.troops[s].filter(u=>u.moving).length < n*.17,'formation should settle when we stop')
    }
  })
}
test('Follow intercepts an enemy beside the commander and then disengages on a retreat',()=>{
  for (const s of SIDES) {
    const g=quiet(100,s)
    const h=g.heroes[s], enemy=g.heroes[foe(s)]
    command(g,{order:'follow'},s)
    step(g,120)
    Object.assign(enemy,{x:h.x+sign(s)*85,y:h.y})
    step(g,60)
    assert(enemy.hp < HERO_HP,'escorts should attack before their commander is hit')
    command(g,{dx:-sign(s),dy:0.5,press:Button.dash},s)
    step(g,116)
    command(g,{},s)
    step(g,120)
    assert(ranges(g,s,h)[99] < 250,'no stragglers should keep dueling our old target')
  }
})
test('a follower swings at a unit in reach while sprinting out of an old battle',()=>{
  const g=quiet(40)
  const u=g.army.troops[0][0], v=g.army.troops[1][0]
  Object.assign(u,{x:1300,y:600,wait:0})
  Object.assign(v,{x:1324,y:600,hp:48,wait:10})
  command(g,{order:'follow'})
  step(g,2)
  assert(v.hp < SOLDIER_HP)
  assert(u.x < 1300)
})
test('Hold guards the point where it was issued and a second press moves that point',()=>{
  const g=quiet(100), h=g.heroes[0]
  command(g,{order:'hold'})
  step(g,140)
  const original = {x:h.x,y:h.y}
  command(g,{dx:1})
  step(g,150)
  assert.deepEqual(h.post,original)
  assert(ranges(g,0,original)[99] < guardRadius(100))
  const second = {x:h.x,y:h.y}
  command(g,{order:'hold'})
  step(g,210)
  const remote=unpack(pack(g))
  assert(dist2(remote.heroes[0].post!,second)<.001**2)
  assert.equal(remote.heroes[0].orderTick,291)
  assert(ranges(g,0,second)[99] < guardRadius(100))
  command(g,{order:'charge'})
  step(g,100)
  assert.equal(h.post,null)
  assert(g.army.troops[0].some(u=>u.x>second.x+200))
})
test('Hold intercepts intruders, refuses to chase outside the ring and returns to the post',()=>{
  const g=quiet(40), h=g.heroes[0], enemy=g.heroes[1]
  command(g,{order:'hold',dx:-1})
  step(g,120)
  command(g,{})
  const flag=h.post!
  const r=guardRadius(40)
  Object.assign(enemy,{x:flag.x+r-6,y:flag.y})
  step(g,90)
  assert(enemy.hp < HERO_HP)
  Object.assign(enemy,{x:flag.x+r+66,y:flag.y})
  const oldHp=enemy.hp
  step(g,120)
  assert.equal(enemy.hp,oldHp)
  assert(ranges(g,0,flag)[39] < r)
})
test('only soldiers inside a defended ring receive protection from troop strikes',()=>{
  const g=quiet(40)
  const h=g.heroes[0]
  for (const unit of g.army.troops[0]) {unit.hp=0;unit.rest=10}
  for(const i of [0,1]) {
    Object.assign(g.army.troops[0][i],{x:h.x+60+i*240,y:h.y,hp:48,wait:3})
    Object.assign(g.army.troops[1][i],{x:h.x+83+i*240,y:h.y,hp:48,wait:0})
  }
  command(g,{order:'hold'})
  step(g,2)
  assert.equal(g.army.troops[0][0].hp,34.4)
  assert.equal(g.army.troops[0][1].hp,31)
  assert.equal(h.hp,HERO_HP)
})
test('Follow helps siege a camp when you lead the army into its perimeter',()=>{
  const g=quiet(40)
  g.heroes[0].x=CAMPS[1].x-100
  command(g,{order:'follow'})
  step(g,60*12)
  assert(g.camps[1]<CAMP_HP)
})
test('Charge advances and attacks independently when the commander stays at home',()=>{
  const g=quiet(40)
  command(g,{order:'charge'})
  step(g,60*8)
  assert(g.army.troops[0].some(u=>u.x>MID.x))
  assert(g.heroes[0].x<MID.x)
  step(g,60*32)
  assert(g.camps[1]<CAMP_HP)
})
