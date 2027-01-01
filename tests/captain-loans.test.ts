import assert from 'node:assert/strict'
import test from 'node:test'
import { guestOrder } from '../src/game/adventureOrders'
import { Battle } from '../src/game/battle'
import { CampaignSave } from '../src/game/campaignSave'
import { defaultPlan, type Scenario } from '../src/game/content'
import { pieces } from '../src/game/relics'
import { pack, unpackSolo } from '../src/game/wire'

function campaign(options:Partial<Scenario>={}){
  const s:Scenario={seed:351,growth:true,opening:true,adventure:true,plans:[defaultPlan(),defaultPlan()],...options}
  const g=new Battle(40,1,s,true)
  const b=g.basin!,j=b.journey!,h=g.heroes[0]
  const captain=b.units(0).find(u=>u.hp&&!u.captain)??b.units(0)[0]
  const prepare=()=>{
    if(!captain.hp)assert.ok(j.join(h,'warrior'))
    Object.assign(captain,{merit:10,x:h.x+33,y:h.y})
  }
  return {g,b,j,h,captain,prepare,s}
}

for(const id of ['conduit','caldera','harvest','vortex','vein'] as const){
  test('an entrusted '+id+' performs its own heavy strike and stops upon return',()=>{
    const {g,b,j,h,captain:u,prepare}=campaign()
    prepare()
    u.hp=20
    assert.ok(j.treasures.award(id,h))
    j.relics.exchange(id,u.serial,'lend')
    assert.equal(j.hoard.worn.weapon,undefined)
    assert.ok(j.relics.away(id))
    assert.equal(j.treasures.award(id,h),false)
    j.treasures.equip('weapon',id)
    assert.equal(j.hoard.worn.weapon,undefined)
    const target=b.wild.roamer('raider',{x:u.x+65,y:u.y},300)
    const second=b.wild.roamer('raider',{x:u.x+101,y:u.y},300)
    const x=target.x
    g.tick=24
    j.relics.advance()
    assert.equal(j.hoard.casts[0]?.id,id)
    assert.ok(target.hp<300)
    if(id==='conduit')assert.ok(second.hp<300)
    if(id==='harvest')assert.ok(u.hp>20)
    if(id==='vortex')assert.ok(target.x<x)
    if(id==='caldera'||id==='vein')assert.ok(target.x>x)
    j.relics.exchange(id,u.serial,'recover')
    assert.equal(j.hoard.worn.weapon,id)
    assert.deepEqual(j.hoard.found,[id])
    g.tick+=126
    j.relics.advance()
    assert.equal(j.hoard.casts.length,1)
  })
}

test('no remote loans, duplicate orders, overlapping weapons or inheritance by replacement',()=>{
  const {b,g,j,h,captain:u,prepare}=campaign()
  prepare()
  j.treasures.award('sunfall',h)
  j.treasures.award('harvest',h)
  const lend=()=>j.relics.exchange('harvest',u.serial,'lend')
  u.merit=9
  lend()
  assert.equal(j.relic.loans,undefined)
  u.merit=10
  const x=u.x
  u.x+=600
  lend()
  assert.equal(j.relic.loans,undefined)
  u.x=x
  lend()
  lend()
  j.relics.exchange('sunfall',u.serial,'lend')
  const r=pieces(j.relic).find(q=>q.id==='harvest')!
  assert.equal(r.holder,'captain')
  assert.equal(j.relic.sword.holder,'you')
  u.x+=600
  j.relics.exchange('harvest',u.serial,'recover')
  assert.equal(r.holder,'captain')
  u.x=x
  const serial=u.serial
  g.fallen(Object.assign(u,{hp:0}))
  b.arrive(u,u.slot,h)
  assert.notEqual(u.serial,serial)
  j.relics.advance()
  assert.equal(r.holder,'ground')
  assert.equal(r.serial,undefined)
  assert.ok(j.relics.use())
  assert.ok(!j.relics.use())
  assert.equal(j.hoard.worn.weapon,'harvest')
  assert.equal(j.hoard.found.filter(k=>k==='harvest').length,1)
})

test('a loan survives loading, as does the ability to lend previously collected equipment',async()=>{
  const {s,g,j,h,captain:u,prepare}=campaign()
  const save=new CampaignSave(g,s)
  prepare()
  j.treasures.award('conduit',h)
  const client={intel:{},feed:{}}
  const loaded=(await CampaignSave.read(await save.write(client))).save
  const old=loaded.battle.basin!.journey!
  assert.equal(old.relic.loans,undefined)
  old.relics.exchange('conduit',u.serial,'lend')
  const next=(await CampaignSave.read(await loaded.write(client))).save.battle
  const restored=next.basin!.journey!
  assert.deepEqual(unpackSolo(pack(next)),unpackSolo(pack(loaded.battle)))
  assert.ok(restored.relics.away('conduit'))
  restored.relics.exchange('conduit',u.serial,'recover')
  assert.equal(restored.hoard.worn.weapon,'conduit')
  assert.equal(restored.relic.loans?.[0].holder,'you')
})

for(const kingdoms of [undefined,'peace','war'] as const){
  test('guest gear stays with its owner in '+(kingdoms??'a shared kingdom'),()=>{
    const {g,b,j,h,captain:host,prepare}=campaign({expedition:true,kingdoms})
    prepare()
    const guest=g.captain(1)
    assert.ok(g.asCaptain(1,()=>j.join(guest,'archer')))
    const u=b.units(0).find(q=>q.hp&&q.captain===1)!
    Object.assign(u,{merit:10,x:guest.x+25,y:guest.y})
    j.treasures.award('vortex',guest)
    j.treasures.award('vein',h)
    const order={type:'bestow',round:g.round,id:'vortex',serial:u.serial,action:'lend'}
    assert.ok(guestOrder(order,g))
    for(const id of ['vein','__proto__','fox','ghost',null])assert.equal(guestOrder({...order,id},g),false)
    assert.equal(guestOrder({...order,action:'bad'},g),false)
    assert.equal(guestOrder({...order,serial:host.serial},g),false)
    assert.equal(guestOrder({...order,action:'recover'},g),false)
    Object.assign(h,{x:guest.x+60,y:guest.y,invuln:0})
    Object.assign(host,{x:guest.x+40,y:guest.y})
    g.withPartner(()=>j.relics.exchange('vortex',host.serial,'lend'))
    assert.equal(j.relic.loans,undefined)
    g.withPartner(()=>j.relics.exchange('vortex',u.serial,'lend'))
    assert.ok(j.relics.away('vortex'))
    assert.equal(guestOrder(order,g),false)
    assert.equal(guestOrder({...order,action:'recover'},g),true)
    j.relics.exchange('vortex',u.serial,'recover')
    assert.ok(j.relics.away('vortex'))
    const hp=h.hp
    g.tick=24
    j.relics.advance()
    assert.equal(h.hp<hp,kingdoms==='war')
    g.fallen(Object.assign(u,{hp:0}))
    assert.equal(j.relics.use(),false)
    assert.equal(g.withPartner(()=>j.relics.use()),true)
    assert.equal(j.hoard.worn.weapon,'vein')
    assert.equal(j.treasures.forSeat(1).worn.weapon,'vortex')
  })
}
