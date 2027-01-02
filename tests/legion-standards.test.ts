import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { SIDES, type Kingdoms, type Side } from '../src/game/model'
import { pack,unpackExpedition } from '../src/game/wire'
import { fieldStandards } from '../src/view/legionStandards'
import { withEscorts } from './fieldParty'

function regiments(kingdoms?:Kingdoms) {
  const g=withEscorts(new Battle(40,1,{seed:351,growth:true,adventure:true,opening:true,expedition:true,kingdoms,
    plans:[defaultPlan(),defaultPlan()]},true))
  const b=g.basin!,j=b.journey!,host=g.captain(0),guest=g.captain(1)
  const point={x:host.x+120,y:host.y}
  const guards=SIDES.map(id=>g.asCaptain(id,()=>{
    const company=b.units(0).filter(u=>u.hp&&u.captain===id)
    for(const u of company)Object.assign(u,point)
    const guard=company[0]
    j.legion.feat(guard,'rush')
    return guard
  }))
  const frame=(id:Side)=>g.asCaptain(id,()=>unpackExpedition(pack(g)))
  const drop=()=>guards.forEach(u=>g.fallen(Object.assign(u,{hp:0})))
  const step=()=>{for(let i=0;i<12;i++)g.advance()}
  return {host,guest,point,guards,frame,drop,step}
}

for(const carrier of SIDES)test('shared banners keep their owners when both fall and P'+(carrier+1)+' carries both',()=>{
  const {host,guest,point,guards,frame,drop,step}=regiments()
  for(const id of SIDES){
    const f=frame(id),{own,peer}=fieldStandards(f)
    assert.equal(own?.bearer,f.armies[0][guards[id].slot])
    assert.equal(peer?.bearer,f.armies[0][guards[1-id].slot])
  }
  drop()
  for(const id of SIDES){
    const {own,peer}=fieldStandards(frame(id))
    assert.ok(own?.legion.fallen&&peer?.legion.fallen)
    assert.equal(own.bearer,own.legion.fallen)
    assert.equal(peer.bearer,peer.legion.fallen)
    assert.notEqual(!!own.mirror,!!peer.mirror)
  }
  host.x=point.x-370
  guest.x=point.x+370
  Object.assign(carrier?guest:host,point)
  step()
  for(const id of SIDES){
    const f=frame(id),{own,peer}=fieldStandards(f)
    assert.ok(own?.legion.carried&&peer?.legion.carried)
    assert.equal(own.seat,id)
    assert.equal(peer.seat,1-id)
    const hero=carrier===id?f.heroes[0]:f.partner
    assert.equal(own.bearer,hero)
    assert.equal(peer.bearer,hero)
    assert.equal(!!own.mirror,id===1)
    assert.equal(!!peer.mirror,id===0)
  }
})

for(const mode of ['peace','war'] as const)test(mode+' never leaks an independent kingdom’s second standard',()=>{
  const {frame,drop}=regiments(mode)
  drop()
  for(const id of SIDES){
    const {own,peer}=fieldStandards(frame(id))
    assert.ok(own?.legion.fallen)
    assert.equal(own.seat,id)
    assert.equal(peer,undefined)
  }
})
