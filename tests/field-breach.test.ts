import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { sendFieldOrder } from '../src/game/fieldCommand'
import { CAMPS, dist2 } from '../src/game/model'
import { inside, layout, portal } from '../src/game/rampart'

// Isolate the column's own target choices. No defenders or siege splash
// damage can hide the difference between an attack and an incidental hit.
function approach(site=-1, edge=1){
  const g=new Battle(40,1,{seed:351,growth:true,adventure:true,opening:true,
    plans:[defaultPlan(),defaultPlan()]},true)
  const b=g.basin!,h=g.heroes[0],ring=layout(site,1)!
  for(const u of b.units(1))u.hp=0
  Object.assign(g.heroes[1],{x:3200,y:3200})
  b.creatures=[]
  b.buildings.length=0
  if(site>=0)b.sites[site].owner=1
  const gate=b.land.add(1,site,'gate',ring.edges[0],true)
  const wall=b.buildings.find(p=>p.span===1)!
  const side=ring.edges[edge],at=portal(side,-1,22)
  for(let i=-2;i<=2;i++)
    assert.ok(b.journey!.join({x:at.x+i*24*side.dx,y:at.y+i*24*side.dy},'shield'))
  const column=b.units(0).filter(u=>u.hp),slots=column.map(u=>u.slot)
  // Keep the pathfinding probes alive under automatic town fire.
  if(site>=0)for(const u of column)u.hp=2000
  b.teams[0].sightedAt=0
  g.army.refreshRoster(b)
  b.survey[0].refresh(b,0)
  const attack=(chosen=slots)=>sendFieldOrder(b,0,chosen,{...CAMPS[1],mission:'attack',site:-1,post:-1})
  const tick=(n:number)=>{for(let i=0;i<n;i++){g.advance();g.fx.length=0}}
  return {g,b,h,ring,gate,wall,column,slots,attack,tick}
}

test('A camp attack leaves intact wall sections alone and enters a side opening',()=>{
  const {gate,wall,ring,column,attack,tick}=approach()
  gate.hp=0
  assert.equal(attack(),1)
  tick(180)
  assert.equal(wall.hp,wall.max)
  assert.ok(column.every(u=>inside(ring,u)))
})

test('The assault goes through a freshly broken gate without a second order',()=>{
  const {gate,wall,ring,column,attack,tick}=approach()
  gate.hp=35
  attack()
  tick(210)
  assert.equal(gate.hp,0)
  assert.equal(wall.hp,wall.max)
  assert.ok(column.every(u=>inside(ring,u)))
})

test('A separate charge and a camp attack both use the breach while the hero keeps Follow',()=>{
  const {b,h,gate,wall,ring,column,slots,attack,tick}=approach()
  gate.hp=0
  assert.equal(b.journey!.banners!.tactics.issue({slots:slots.slice(0,3),tactic:'charge',whole:false}),'tactic')
  attack(slots.slice(3))
  tick(240)
  assert.equal(h.order,'follow')
  assert.equal(wall.hp,wall.max)
  assert.ok(column.every(u=>inside(ring,u)))
})

test('An explicit order to break a particular section is honored despite the nearby opening',()=>{
  const {b,gate,wall,slots,tick}=approach()
  gate.hp=0
  wall.hp=8
  sendFieldOrder(b,0,slots,{x:wall.x,y:wall.y,mission:'siege',site:-1,post:b.buildings.indexOf(wall)})
  tick(30)
  assert.equal(wall.hp,0)
  assert.equal(b.teams[0].squads[0]?.mission,'guard')
})

test('A camp-bound column passes another walled town without besieging it',()=>{
  const {b,gate,column,attack,tick}=approach(1,0)
  const start=dist2(column[0],CAMPS[1])
  b.land.add(1,-1,'gate',layout(-1,1)!.edges[0],true)
  attack()
  tick(240)
  assert.equal(gate.hp,gate.max)
  assert.ok(b.buildings.filter(p=>p.site===1&&p.span!==undefined).every(p=>p.hp===p.max))
  assert.ok(dist2(column[0],CAMPS[1])<start*.65)
})

test('Ordering an attack on the town itself uses its own breach',()=>{
  const {b,ring,gate,wall,column,slots,tick}=approach(1)
  gate.hp=0
  sendFieldOrder(b,0,slots,{...ring.center,mission:'attack',site:1,post:-1})
  tick(200)
  assert.equal(wall.hp,wall.max)
  assert.ok(column.every(u=>inside(ring,u)))
})
