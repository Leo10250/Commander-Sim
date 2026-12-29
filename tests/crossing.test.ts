import assert from 'node:assert/strict'
import test from 'node:test'
import { BANK } from '../src/game/atlas'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { wayside } from '../src/game/crossing'
import { trunk } from '../src/game/kingsRoad'
import { landmarks, obstaclesNear } from '../src/game/landscape'
import { Button, MID, neutral } from '../src/game/model'
import { deployTrial } from '../src/game/warTrial'

function start(trial=false){
  const g=new Battle(40,1,{seed:351,growth:true,adventure:true,plans:[defaultPlan(),defaultPlan()]},true)
  const b=g.basin!,j=b.journey!,h=g.heroes[0]
  if(trial)deployTrial(g,'crossing')
  const advance=(ticks:number)=>{for(let i=0;i<ticks;i++)g.advance()}
  return {b,j,h,g,advance,bridge:trunk()!.bridge}
}

test('the fuse cuts the span and the escort can repair it without a second material cost',()=>{
  const {j,advance,bridge}=start(true)
  j.crossing.act()
  advance(50)
  assert.equal(j.walking.breaches.length,0)
  advance(9)
  assert.equal(j.walking.breaches[0].y,bridge)
  j.crossing.act()
  assert.equal(j.road.event?.kind,'mend')
  advance(40)
  j.crossing.act()
  advance(70)
  assert.equal(j.walking.breaches.length,0)
})

test('a lone traveller can source timber by actually bashing a tree',()=>{
  const {j,h,g,bridge,advance}=start()
  const lever={x:MID.x+BANK+40,y:bridge}
  Object.assign(h,lever)
  j.crossing.act()
  advance(60)
  j.crossing.act()
  assert.equal(j.road.event?.kind,'wood')
  const tree=landmarks().find(p=>p.kind==='tree'&&obstaclesNear(p,100).length===1)!
  Object.assign(h,{x:tree.x-55,y:tree.y,dir:0})
  g.input(0,{...neutral(),aim:0,press:Button.bash})
  advance(24)
  assert.equal(j.road.timber,true)
  assert(!landmarks().includes(tree))
  Object.assign(h,lever)
  j.crossing.act()
  assert.equal(j.road.timber,false)
  advance(110)
  assert.equal(j.walking.breaches.length,0)
})

test('the fallen pine carries the hero but a soldier cannot step onto it',()=>{
  const {j,h,g,b}=start(true)
  const y=j.road.log!
  Object.assign(h,{x:MID.x-BANK-10,y})
  const soldier=b.units(0).find(p=>p.hp)!
  Object.assign(soldier,{x:MID.x-BANK+10,y})
  b.constrain(soldier,0)
  assert.equal(soldier.x,MID.x-BANK)
  for(let i=0;i<64;i++){
    g.input(0,{...neutral(),dx:1})
    g.advance()
  }
  assert(h.x>MID.x+BANK)
})

test('a real delivery feeds one wounded party, then the stall waits for trade',()=>{
  const {b,j,h,bridge,advance}=start()
  advance(330)
  const s=j.road.stops.find(p=>p.y===bridge)!
  assert(s.meal)
  const p=wayside(bridge)
  Object.assign(h,p,{hp:245})
  assert(j.join(p,'shield'))
  const guard=b.units(0).find(u=>u.hp&&u.kind==='shield')!
  guard.hp=12
  advance(25)
  assert(h.hp>=395)
  assert(guard.hp>30)
  assert(!s.meal)
  advance(30)
  assert(h.hp<435)
})
