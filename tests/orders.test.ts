import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Battle } from '../src/game/battle'
import { Button, CAMPS, CAMP_HP, HERO_HP, MARCH_SPEED, MID, ORDERS, RUN_SPEED, SIDES, SIEGE_RADIUS, SOLDIER_HP,
  TROOP_SIEGE_DAMAGE, dist2, foe, guardRadius, neutral, sign, type Army, type Input, type Side, type Vec } from '../src/game/model'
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
  test(n+' escorts follow a marching commander, fall behind a dash, then regroup on either team',()=>{
    for(const s of SIDES) {
      const g=quiet(n,s)
      const h=g.heroes[s], dir=sign(s), march=MARCH_SPEED/RUN_SPEED*dir
      command(g,{order:'follow'},s)
      step(g,180)
      command(g,{dx:march},s)
      step(g,300)
      command(g,{dy:-march},s)
      step(g,190)
      const moving=ranges(g,s,h)
      assert(moving[2] < 80,'close escorts must be in reach of a threat')
      assert(moving[Math.floor(n*.9)] < guardRadius(n)*1.23,'the rear can keep up at a walk')
      command(g,{dx:dir,press:Button.dash | Button.horn},s)
      step(g,100)
      assert(ranges(g,s,h)[2] > 100,'a dash and a run must open a gap even with the horn')
      command(g,{},s)
      step(g,360)
      const still=ranges(g,s,h)
      assert(still[n-1] < guardRadius(n)*1.27)
      assert(g.army.troops[s].filter(u=>u.moving).length < n*.17,'formation should settle when we stop')
    }
  })
}
test('orders, distance to the commander and horn never increase infantry speed',()=>{
  for(const order of ORDERS) {
    const g=quiet(40), u=g.army.troops[0][0]
    for (const other of g.army.troops[0].slice(1)) { other.hp=0;other.rest=200 }
    Object.assign(u,{x:340,y:MID.y})
    command(g,{order,dx:1,press:Button.horn})
    const start={x:u.x,y:u.y}
    for(let i=0;i<60;i++) {
      g.advance()
      assert(Math.hypot(u.vx,u.vy)<=u.speed+1e-6)
    }
    assert(Math.abs(Math.sqrt(dist2(u,start))-u.speed)<.1,order+' should cover a normal second of travel')
  }
})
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
    step(g,600)
    assert(ranges(g,s,h)[99] < 250,'no stragglers should keep dueling our old target')
  }
})
test('a follower swings at a unit in reach while walking out of an old battle',()=>{
  const g=quiet(40)
  const u=g.army.troops[0][0], v=g.army.troops[1][0]
  const hero=g.heroes[0]
  // Keep the enemy behind the retreating soldier, in reach but outside collision pressure.
  Object.assign(u,{x:MID.x,y:hero.y,wait:0})
  Object.assign(v,{x:u.x+26,y:u.y,hp:SOLDIER_HP,wait:10})
  const before=dist2(u,hero)
  command(g,{order:'follow'})
  step(g,2)
  assert(v.hp < SOLDIER_HP)
  assert(u.moving && u.x < MID.x && dist2(u,hero) < before)
})
test('a commander dashing ahead cannot pull a follower through a defender',()=>{
  const g=quiet(40)
  const [u]=g.army.troops[0], [v]=g.army.troops[1]
  Object.assign(u,{x:MID.x+190,y:MID.y,wait:0})
  Object.assign(v,{x:MID.x+240,y:MID.y,hp:SOLDIER_HP,wait:5,stun:2})
  Object.assign(g.heroes[0],{x:CAMPS[1].x-95,y:MID.y})
  command(g,{order:'follow'})
  step(g,60)
  assert(v.hp<SOLDIER_HP)
  assert(u.x<v.x-20)
  assert.equal(g.exposed[1],false)
})
test('a full speed Follow rush against the AI gives defenders time to intercept',()=>{
  const g=new Battle(100), camp=CAMPS[1], h=g.heroes[0]
  let arrived=false
  for(let i=0;i<60*15;i++) {
    const dx=camp.x-94-h.x, dy=camp.y-h.y
    const d=Math.hypot(dx,dy)
    if (d<12) arrived=true
    const press = (!i ? Button.horn : 0) | (!h.dash && h.stamina>=25 && d>175 ? Button.dash : 0)
    command(g,{dx:d>6?dx/d:0,dy:d>6?dy/d:0,auto:true,order:!i?'follow':undefined,press})
    g.advance(true)
    g.fx.length=0
    assert.equal(g.camps[1],CAMP_HP)
  }
  assert(arrived,'the commander remains free to outrun the infantry')
  assert(g.summary().count[0] < 100,'the army has to fight on the way')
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
  step(g,600)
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
// Bound travel by the distance the lead soldier still has to walk to camp.
function marchTicks(g:Battle) {
  return Math.ceil(ranges(g,0,CAMPS[1])[0]*60/MARCH_SPEED)
}
function expectInfantryHit(g:Battle) {
  const limit=marchTicks(g)
  for(let i=0;i<limit && g.camps[1]===CAMP_HP;i++) g.advance()
  assert(g.camps[1]<CAMP_HP)
  const attacking=g.army.troops[0].filter(u=>u.swing>0 && dist2(u,CAMPS[1])<SIEGE_RADIUS**2)
  assert(attacking.length>0)
  assert.equal(g.camps[1],CAMP_HP-attacking.length*TROOP_SIEGE_DAMAGE)
}
test('Follow helps siege a camp when you lead the army into its perimeter',()=>{
  const g=quiet(40), hero=g.heroes[0], camp=CAMPS[1]
  Object.assign(hero,{x:camp.x-SIEGE_RADIUS-10,y:camp.y})
  command(g,{order:'follow'})
  step(g,marchTicks(g))
  assert(ranges(g,0,camp)[0]<SIEGE_RADIUS)
  assert(dist2(hero,camp)>SIEGE_RADIUS**2)
  assert.equal(g.camps[1],CAMP_HP)
  command(g,{dx:1})
  expectInfantryHit(g)
  assert(dist2(hero,camp)<SIEGE_RADIUS**2)
})
test('Charge advances and attacks independently when the commander stays at home',()=>{
  const g=quiet(40), hero=g.heroes[0]
  const home={x:CAMPS[0].x+100,y:CAMPS[0].y}
  Object.assign(hero,home)
  command(g,{order:'hold'})
  step(g,2)
  assert.equal(hero.order,'hold')
  command(g,{order:'charge'})
  step(g,60*8)
  assert(g.army.troops[0].some(u=>u.x>MID.x))
  assert(hero.x<MID.x)
  assert.equal(g.camps[1],CAMP_HP)
  expectInfantryHit(g)
  assert.equal(dist2(hero,home),0)
})
