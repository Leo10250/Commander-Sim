import test from 'node:test'
import assert from 'node:assert/strict'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { Button, neutral } from '../src/game/model'

function company(ally:'wolfRider'|'fireDrake',lanes:number[]){
  const g=new Battle(40,1,{seed:351,growth:true,adventure:true,plans:[defaultPlan(),defaultPlan()]},true)
  const b=g.basin!,j=b.journey!,h=g.heroes[0]
  Object.assign(h,{x:j.dragon.nest.x-425,y:j.dragon.nest.y})
  g.input(0,{...neutral(),held:Button.block,press:Button.block,aim:0})
  for(const y of [-12,12])j.join({x:h.x+57,y:h.y+y},'shield')
  j.join({x:h.x+8,y:h.y},ally)
  j.join({x:h.x+34,y:h.y},'pike')
  const foes=lanes.map(y=>b.wild.roamer('invader',{x:h.x+160,y:h.y+y},360))
  const step=(n:number)=>{for(let i=0;i<n;i++)g.advance()}
  return {b,j,h,foes,unit:b.units(0)[2],step}
}

test('A rider circles behind a packed rank and drives its victim onto friendly weapons',()=>{
  const {j,foes,unit,step}=company('wolfRider',[0,32])
  const [first,other]=foes,front=first.x
  step(56)
  assert.ok(unit.x>front+25)
  assert.ok(j.war.cues.some(c=>c.kind==='wolfCrouch' && c.tx<c.x))
  step(24)
  assert.ok(j.war.cues.some(c=>c.kind==='wolfDrag' && c.tx<c.x))
  const bitten=first.hp
  assert.ok(bitten<first.max)
  step(34)
  assert.ok(first.x<front-50 && first.hp<bitten)
  assert.equal(other.x,front)
})

test('A recruited drake banks across all three files of a pinned rank and spares the shields',()=>{
  const {j,b,foes,unit,step}=company('fireDrake',[-88,0,88])
  const row=b.units(0).filter(u=>u.hp),health=row.map(u=>u.hp)
  step(24)
  const lane=j.sky.cues.find(c=>c.kind==='strafe' && c.source===unit.slot)
  assert.ok(lane && Math.abs(lane.x-lane.tx)<10 && Math.abs(lane.y-lane.ty)>220)
  step(72)
  assert.ok(foes.every(v=>v.hp<v.max))
  assert.deepEqual(row.map(u=>u.hp),health)
})
