import assert from 'node:assert/strict'
import test from 'node:test'
import { TYPES } from '../src/game/content'
import { guardRadius, dist2 } from '../src/game/model'
import { rotationGoal } from '../src/game/rotation'
import { field } from './fixture'

// Use ordinary live soldiers at the north approach, far from both starting lines.
function skirmish() {
  const fixture=field(40,{},'merchant')
  const {hero,b,left,right,tick}=fixture
  b.creatures=[]
  const point={x:1230,y:532}
  Object.assign(hero,{x:1100,y:532})
  Object.assign(left[0],point)
  Object.assign(left[1],{x:1185,y:531})
  Object.assign(right[0],{x:1272,y:536})
  tick(2)
  return fixture
}
test('wounding a front liner rotates one healthy ally into the opening, never their HP or equipment',()=>{
  const {left:[u,partner],right:[threat],b,tick}=skirmish()
  const first=u.x, spare=partner.hp
  b.fight.hurt(u,TYPES[u.kind].hp*.6,threat)
  const wounded=u.hp
  assert(wounded>0 && wounded<=TYPES[u.kind].hp*.5)
  assert.equal(u.rotation?.task,'withdraw')
  assert(u.rotation!.x < partner.x)
  assert.equal(partner.rotation?.task,'relieve')
  assert.equal(partner.rotation?.x,first)
  threat.x+=600
  tick(38)
  assert(u.x<first-10)
  assert(partner.x>1186)
  assert.equal(u.hp,wounded)
  assert.equal(partner.hp,spare)
})
test('lost screen prompts a reposition, except for pinned support, squad members and workers',()=>{
  const {blue,game,tick,b,left:[u,partner]}=skirmish()
  partner.x-=250
  u.kind='archer'
  u.hp=TYPES.archer.hp
  tick(2)
  game.tick=24
  const avoid=()=>rotationGoal(b,u,false,false)
  blue.pin={x:u.x,y:u.y}
  assert.equal(avoid(),undefined)
  blue.pin=null
  u.group=1
  assert.equal(avoid(),undefined)
  u.group=0
  u.duty={x:u.x,y:u.y}
  assert.equal(avoid(),undefined)
  u.duty=undefined
  assert(avoid()!.x < u.x)
  assert.equal(u.rotation?.task,'evade')
  game.tick=u.rotation!.until+1
  assert.equal(avoid(),undefined)
})
test('Hold bounds wounded movement and a new Charge cancels withdrawal on either side',()=>{
  const {b,game,left,right}=skirmish()
  for(const s of [0,1] as const) {
    const u=(s===0?left:right)[0]
    const from=s===0?right[0]:left[0]
    const h=game.heroes[s]
    const radius=guardRadius(40)
    h.x=u.x+(s?-1:1)*(radius-18)
    h.y=u.y
    game.army.command(h,'hold',game.tick)
    b.fight.hurt(u,TYPES[u.kind].hp*.8,from)
    const goal=rotationGoal(b,u,false,false)
    assert(goal && h.post && dist2(h.post,goal)<radius**2)
    game.army.command(h,'charge',game.tick)
    assert.equal(rotationGoal(b,u,true,false),undefined)
    assert.equal(u.rotation,undefined)
  }
})
test('an isolated group chooses a local safe point behind the line and does not loop',()=>{
  const {b,game,left,right,tick}=skirmish()
  for(const [i,r] of right.slice(0,6).entries()) Object.assign(r,{x:1299,y:515+i*8})
  const u=left[0], v=b.sites[0]
  Object.assign(v,{x:1084,y:536,owner:0,contested:false})
  tick(2)
  game.army.command(game.heroes[0],'charge',game.tick)
  game.tick=96
  const goal=rotationGoal(b,u,true,false)
  assert(goal && goal.x<u.x && dist2(goal,v)<70**2)
  assert.equal(u.rotation?.task,'regroup')
  game.tick=u.rotation!.until+24
  assert.equal(rotationGoal(b,u,true,false),undefined)
})
