import assert from 'node:assert/strict'
import test from 'node:test'
import { guestOrder } from '../src/game/adventureOrders'
import { advanceConvoys } from '../src/game/convoy'
import { advanceRoad } from '../src/game/mountainRoad'
import { Battle } from '../src/game/battle'
import { CampaignSave, canSave } from '../src/game/campaignSave'
import { defaultPlan, type Scenario } from '../src/game/content'
import { dist2, type Kingdoms, type Side } from '../src/game/model'
import { passOrder, type PassOrder } from '../src/game/mountainPass'
import { pack, unpackExpedition } from '../src/game/wire'
import { gateActions } from '../src/view/passDefense'

function room(kingdoms?:Kingdoms){
  const scenario:Scenario={seed:351,growth:true,adventure:true,opening:true,expedition:true,kingdoms,
    plans:[defaultPlan(),defaultPlan()]}
  const g=new Battle(40,1,scenario,true),b=g.basin!,j=b.journey!,towns=b.frontier!.towns
  const step=(n=6)=>{for(let i=0;i<n;i++)g.advance()}
  step()
  const town=towns[1]
  const id=kingdoms?1:0
  g.asCaptain(id,()=>{
    Object.assign(g.heroes[0],{x:town.x,y:town.y})
    if(!kingdoms)j.win(town)
    assert.ok(j.found(-1))
    j.founded=true
  })
  step()
  const s=g.asCaptain(id,()=>j.pass!)
  assert.ok(s)
  const order=(seat:Side,order:PassOrder)=>g.asCaptain(seat,()=>passOrder(b,order))
  const frame=(seat:Side)=>g.asCaptain(seat,()=>unpackExpedition(pack(g)))
  const guards=()=>b.creatures.filter(m=>s.defense?.guards.includes(m.id))
  const defeat=(seat:Side)=>g.asCaptain(seat,()=>{
    for(const m of guards())b.wild.damage(m,5000,0,true,true)
  })
  return {g,b,j,s,town,scenario,step,order,frame,guards,defeat}
}

test('guest starts a live two-wave battle, both captains contribute, one forge and a real wagon survive rejoin',async()=>{
  const {g,b,j,s,town,scenario,step,order,frame,guards,defeat}=room()
  const host=g.captain(0),guest=g.captain(1)
  const message=(order:unknown)=>guestOrder({type:'pass',round:g.round,order},g)
  assert.ok(message('defend')&&message({forge:town.id}))
  assert.ok(message({shipment:'runa',protection:'ride'}))
  assert.ok(message({shipment:'ivar',protection:{slot:3,serial:4}}))
  assert.ok(!message({shipment:'runa',protection:{slot:1,serial:-1}}))
  assert.ok(!message({shipment:'runa',protection:{slot:1,serial:2,captain:0}}))
  assert.ok(!message({shipment:'prepare',protection:'ride'}))
  for(const op of ['prepare','field','return','market',null,{forge:-1},{forge:town.id,captain:0}])
    assert.equal(message(op),false)
  assert.equal(order(1,'defend'),false)
  Object.assign(guest,s.gate)
  assert.ok(gateActions(frame(1)).some(a=>a.message?.type==='pass'&&a.message.order==='defend'))
  assert.equal(order(1,'prepare'),false)
  assert.ok(order(1,'defend'))
  assert.equal(order(1,'defend'),false)
  assert.equal(order(1,{forge:town.id}),false)
  assert.equal(guards().length,8)
  const before=g.tick
  step(12)
  assert.equal(g.tick,before+12)
  assert.equal(s.panel,undefined)
  assert.equal(s.expedition,undefined)
  assert.equal(frame(0).basin!.journey!.pass!.defense!.wave,1)
  defeat(1)
  step()
  assert.ok(guards().some(m=>m.kind==='chief'&&m.hp))
  assert.equal(frame(1).basin!.journey!.pass!.defense!.wave,2)
  const soldier=b.units(0).find(u=>u.captain===0&&u.hp)!
  g.asCaptain(1,()=>b.wild.damage(guards()[0],12,0,false,false,soldier))
  assert.equal(s.defense!.contributors,3)
  defeat(1)
  step()
  assert.equal(s.log?.outcome,'won')
  assert.equal(s.charged,true)
  g.withPartner(()=>{s.charged=false})
  assert.equal(s.charged,true)
  assert.equal(frame(1).basin!.journey!.pass!.charged,false)
  assert.equal(order(0,{forge:town.id}),false)
  assert.equal(order(1,{forge:3}),false)
  const stationary={x:host.x,y:host.y}
  assert.ok(order(1,{forge:town.id}))
  assert.equal(order(1,{forge:town.id}),false)
  assert.ok(gateActions(frame(1)).some(a=>a.message?.type==='pass'&&a.message.order==='runa'))
  assert.equal(order(1,{shipment:'runa',protection:{slot:soldier.slot,serial:soldier.serial}}),false)
  assert.ok(order(1,{shipment:'runa',protection:'ride'}))
  assert.equal(s.road!.convoy!.owner,1)
  assert.equal(s.road!.convoy!.ride,true)
  assert.equal(order(1,'ivar'),false)
  assert.ok(order(1,'toForge'))
  assert.equal(order(1,'toForge'),false)
  assert.ok(dist2(guest,s.forge!)<145**2)
  assert.ok(order(1,'toGate'))
  assert.equal(dist2(host,stationary),0)
  const r=s.road!
  r.phase='home'
  r.progress=r.length-1
  step(1)
  assert.equal(r.deliveries,1)
  assert.equal(r.guest,'Runa')
  assert.equal(frame(1).basin!.journey!.pass!.road!.settled,r.settled)
  assert.ok(town.life!.residents.some(p=>p.name==='Runa'))
  assert.equal(j.pass,s)
  assert.equal(canSave(scenario),false)
  await assert.rejects(new CampaignSave(g,scenario).write({intel:{},feed:{}}))
})

for(const mode of ['peace','war'] as const)test(mode+' · sovereign gate, army credit, forge and trade follow the guest',()=>{
  const {g,j,s,town,step,order,guards,defeat,frame}=room(mode)
  const guest=g.captain(1),host=g.captain(0)
  Object.assign(guest,s.gate)
  Object.assign(host,s.gate)
  assert.equal(j.pass,undefined)
  assert.equal(order(0,'defend'),false)
  assert.ok(order(1,'defend'))
  assert.ok(guards().length)
  defeat(0)
  step()
  assert.equal(s.log,undefined)
  assert.ok(order(1,'defend'))
  defeat(1)
  step()
  defeat(1)
  step()
  assert.equal(order(0,{forge:town.id}),false)
  assert.ok(order(1,{forge:town.id}))
  assert.ok(order(1,'trade'))
  step(1)
  assert.ok(s.road!.progress>0)
  assert.equal(frame(0).basin!.journey!.pass,undefined)
  assert.equal(frame(1).basin!.journey!.pass!.forge!.town,town.id)
})

test('two live roads reserve each passenger once and release stale invitations without blocking trade',()=>{
  const {g,b,j,s,town,step,order,frame}=room('peace')
  const host=g.captain(0),guest=g.captain(1),capital=b.frontier!.towns[12]
  Object.assign(host,{x:capital.x,y:capital.y})
  assert.ok(j.found(-1))
  j.founded=true
  step()
  const local=j.pass!
  Object.assign(host,local.gate)
  Object.assign(guest,s.gate)
  assert.ok(order(0,'defend')&&order(1,'defend'))
  for(let wave=1;wave<=2;wave++){
    for(const id of [0,1] as const)g.asCaptain(id,()=>{
      const d=j.pass!.defense!
      assert.equal(d.wave,wave)
      for(const m of b.creatures)if(d.guards.includes(m.id))b.wild.damage(m,5000,0,false,true)
    })
    step()
  }
  assert.ok(order(0,{forge:capital.id}))
  assert.ok(order(1,{forge:town.id}))
  assert.ok(order(0,{shipment:'runa',protection:'none'}))
  assert.equal(order(1,{shipment:'runa',protection:'ride'}),false)
  assert.ok(!gateActions(frame(1)).some(a=>a.message?.type==='pass'&&a.message.order==='runa'))
  assert.ok(order(1,{shipment:'ivar',protection:'ride'}))
  const road=s.road!,convoy=road.convoy!
  assert.equal(convoy.owner,1)
  road.phase='home'
  road.progress=0
  Object.assign(guest,{x:town.x,y:town.y})
  advanceConvoys(b)
  assert.ok(convoy.paused)
  const wait=convoy.wait
  road.stopped='danger'
  advanceConvoys(b)
  assert.equal(road.convoy,convoy)
  assert.equal(convoy.wait,wait)
  delete road.stopped
  Object.assign(guest,s.gate)
  advanceConvoys(b)
  assert.equal(convoy.wait,undefined)
  assert.equal(convoy.paused,false)
  // Another settlement took in the passenger before this wagon unloaded.
  assert.ok(b.frontier!.settlements[capital.id].welcomeHighlander('Ivar'))
  road.progress=road.length-1
  g.asCaptain(1,()=>advanceRoad(b,road))
  assert.equal(road.deliveries,1)
  assert.equal(road.guest,undefined)
  assert.equal(road.settled,undefined)
  road.phase='rest'
  assert.equal(order(1,'ivar'),false)
  assert.equal(order(1,'runa'),false)
  local.road!.stopped='occupied'
  advanceConvoys(b)
  assert.equal(local.road!.convoy,undefined)
})
