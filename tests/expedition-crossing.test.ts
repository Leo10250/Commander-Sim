import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { sendFieldOrder } from '../src/game/fieldCommand'
import { trunk } from '../src/game/kingsRoad'
import { MID, type Side } from '../src/game/model'

function raid(patrol:boolean){
  const game=new Battle(40,1,{staged:true,seed:351,growth:true,adventure:true,opening:true,expedition:true,
    plans:[defaultPlan(),defaultPlan()]},true)
  const b=game.basin!,j=b.journey!,v=j.road,road=trunk()!
  const step=(ticks:number)=>{for(let i=0;i<ticks;i++)game.advance()}
  const renown=(id:Side)=>game.asCaptain(id,()=>b.teams[0].renown)
  const cart=b.frontier!.wagons.find(w=>w.from===road.from&&w.to===road.to)!
  if(patrol)assert.ok(j.crossing.patrol(road.bridge,true))
  else j.crossing.trial('crossing')
  const load=cart.load
  for(let i=0;i<540&&!v.watch?.thief;i++)game.advance()
  const thief=b.creatures.find(m=>m.id===v.watch?.thief)!
  assert.ok(thief?.hp && !cart.load)
  return {game,b,v,cart,load,thief,step,renown}
}

for(const carrier of ['guest','guest squad']){
  test('the '+carrier+' earns the reward for returning stolen cargo when the host killed the thief',()=>{
    const {game,b,v,cart,load,thief,step,renown}=raid(true)
    if(carrier==='guest squad')assert.ok(game.asCaptain(1,()=>b.journey!.join(game.heroes[0],'shield')))
    step(204)
    b.wild.damage(thief,999,0,true,true)
    step(6)
    const cargo=v.cargo!,host=renown(0),guest=renown(1)
    assert.ok(cargo && cart.stopped)
    const bearer=carrier==='guest'?game.captain(1):b.units(0).find(u=>u.hp&&u.captain===1&&u.kind==='shield')!
    Object.assign(bearer,{x:cargo.x,y:cargo.y})
    if(bearer.slot>=0)game.asCaptain(1,()=>sendFieldOrder(b,0,[bearer.slot],
      {x:MID.x,y:cargo.yBridge,post:-1,site:-1,mission:'guard'}))
    step(6)
    assert.equal(cargo.carrier,bearer.slot)
    Object.assign(game.captain(0),{x:cart.x,y:cart.y})
    step(6)
    assert.equal(cart.load,0)
    Object.assign(bearer,{x:cart.x,y:cart.y})
    step(12)
    assert.equal(v.outcome?.kind,'recovered')
    assert.equal(cart.load,load)
    assert.equal(renown(0),host)
    assert.equal(renown(1),guest+load)
  })
}

test('automatic cargo recovery credits the guest who stopped the thief despite an idle host standing closer',()=>{
  const {game,b,v,cart,load,thief,step,renown}=raid(false)
  Object.assign(game.captain(0),{x:thief.x,y:thief.y,invuln:99})
  Object.assign(game.captain(1),{x:thief.x+75,y:thief.y,invuln:99})
  game.asCaptain(1,()=>b.wild.damage(thief,999,0,true,true))
  const host=renown(0),guest=renown(1)
  step(6)
  assert.equal(v.cargo,undefined)
  assert.equal(cart.load,load)
  assert.equal(renown(0),host)
  assert.equal(renown(1),guest+load)
})
