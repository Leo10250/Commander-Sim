import assert from 'node:assert/strict'
import test from 'node:test'
import { gzipSync, gunzipSync } from 'node:zlib'
import { guestOrder } from '../src/game/adventureOrders'
import { Battle } from '../src/game/battle'
import { CampaignSave, canSave } from '../src/game/campaignSave'
import { migrateIronConvoys } from '../src/game/campaignV1'
import { defaultPlan, type Scenario } from '../src/game/content'
import { sendFieldOrder } from '../src/game/fieldCommand'
import type { Kingdoms } from '../src/game/model'
import { peopleOrder, peopleView } from '../src/game/people'
import { adults } from '../src/game/peopleRules'
import { deployTrial } from '../src/game/warTrial'
import { pack, unpackExpedition } from '../src/game/wire'

const client={intel:{},feed:{}}
function newRoom(kingdoms?:Kingdoms){
  const s:Scenario={seed:351,growth:true,adventure:true,opening:true,expedition:true,kingdoms,
    plans:[defaultPlan(),defaultPlan()],look:981,otherLook:756}
  const g=new Battle(40,3,s,true)
  return {s,g,save:new CampaignSave(g,s)}
}
function advance(g:Battle,ticks:number){
  for(let i=0;i<ticks;i++){g.advance(true);g.fx.length=0}
}
function views(g:Battle){
  return [unpackExpedition(pack(g)),g.withPartner(()=>unpackExpedition(pack(g)))]
}

for(const mode of [undefined,'peace','war'] as const){
  test((mode??'shared')+' · a new host worker keeps both sovereigns, private packs and the same live world',async()=>{
    const {s,g,save}=newRoom(mode)
    assert.ok(canSave(s,undefined,'expedition'))
    const b=g.basin!,j=b.journey!,town=b.frontier!.towns[1]
    advance(g,6)
    g.asCaptain(1,()=>{
      Object.assign(g.heroes[0],{x:town.x,y:town.y})
      if(!mode)j.win(town)
      assert.ok(j.found(-1))
      j.opening!.estate!.pack.steel=7
      b.deeds!.achieve('quest','guest')
      g.commandArmy(g.heroes[0],'hold')
    })
    j.opening!.estate!.pack.timber=3
    advance(g,42)
    const bytes=await save.write(client,'expedition')
    const before=views(g)
    advance(g,60)
    const after=views(g)
    const restored=await CampaignSave.read(bytes,false,'expedition')
    const next=restored.save.battle,n=next.basin!,journey=n.journey!
    assert.equal(next.round,3)
    assert.equal(next.actingCaptain,undefined)
    assert.equal(next.captain(0),next.heroes[0])
    assert.equal(next.captain(1),next.partner)
    assert.equal(next.kingdoms,mode)
    assert.equal(n.realms?.owner(n.frontier!.towns[1]),mode?1:undefined)
    const host=journey.opening!.estate!,guest=next.withPartner(()=>journey.opening!.estate!)
    assert.deepEqual(host.pack,{timber:3})
    assert.deepEqual(guest.pack,{steel:7})
    assert.notEqual(host.pack,guest.pack)
    assert.equal(host.rocks,guest.rocks)
    assert.equal(host.farms===guest.farms,!mode)
    // Site occupancy/pressure is a transient survey rebuilt on the next
    // flag step. Personal state is available on both first frames.
    for(const [seat,view] of views(next).entries()){
      assert.deepEqual(view.heroes,before[seat].heroes)
      assert.deepEqual(view.basin!.journey!.opening,before[seat].basin!.journey!.opening)
      assert.deepEqual(view.basin!.journey!.realms,before[seat].basin!.journey!.realms)
    }
    advance(next,60)
    assert.deepEqual(views(next),after)
    const repeat=await CampaignSave.read(await restored.save.write(client,'expedition'),false,'expedition')
    assert.equal(repeat.save.battle.tick,g.tick)
  })
}

test('two co-rulers can resume the same squad number on different roads, then recall just one',async()=>{
  const {g,save}=newRoom()
  const b=g.basin!,j=b.journey!,town=b.frontier!.towns[1]
  advance(g,6)
  const slots=([0,1] as const).map(seat=>g.asCaptain(seat,()=>{
    assert.ok(j.join(town,'shield'))
    return b.units(0).find(u=>u.hp&&u.captain===seat)!.slot
  }))
  const guard={mission:'guard' as const,x:town.x-500,y:town.y,post:-1,site:-1}
  for(const seat of [0,1] as const)g.asCaptain(seat,()=>{
    assert.equal(sendFieldOrder(b,0,slots,{...guard,x:guard.x+seat*1000}),1)
  })
  const {save:restored}=await CampaignSave.read(await save.write(client,'expedition'),false,'expedition')
  const next=restored.battle,n=next.basin!
  const [host,guest]=slots.map(slot=>n.units(0)[slot])
  assert.equal(host.group,1)
  assert.equal(guest.group,1)
  const posted=n.squadsFor(host)[0]
  assert.equal(posted?.x,guard.x)
  assert.equal(n.squadsFor(guest)[0]?.x,guard.x+1000)
  next.asCaptain(1,()=>{
    assert.equal(n.squadsFor(guest),n.teams[0].squads)
    assert.equal(n.squadsFor(host)[0],posted)
    sendFieldOrder(n,0,slots,{...guard,mission:'return'})
  })
  assert.equal(guest.group,0)
  assert.equal(n.squadsFor(guest)[0],null)
  assert.equal(host.group,1)
  assert.equal(n.squadsFor(host)[0],posted)
})

test('a guest keeps an allied request overnight and pays from their own pack only once',async()=>{
  const {g,save}=newRoom('peace')
  const b=g.basin!,j=b.journey!,town=b.frontier!.towns[1]
  b.creatures=[]
  Object.assign(g.heroes[0],{x:town.x,y:town.y})
  assert.ok(j.found(-1))
  const person=adults(town,[]).find(r=>r.role==='local'&&r.craft==='forge')!.id
  j.wealth.stores[town.id].stock={fruit:3,steel:1,timber:3}
  j.opening!.estate!.pack.steel=4
  const hostCoins=j.wealth.crown.coins
  g.asCaptain(1,()=>{
    Object.assign(g.heroes[0],{x:town.x,y:town.y})
    j.opening!.estate!.pack.steel=2
    assert.ok(peopleOrder(b,{action:'accept',person,good:'steel',offer:'ally',serial:0}))
  })
  const {save:restored}=await CampaignSave.read(await save.write(client,'expedition'),false,'expedition')
  const next=restored.battle,n=next.basin!,world=n.journey!
  next.asCaptain(1,()=>{
    const q=peopleView(n)!.family!.requests[0],coins=world.wealth.crown.coins
    assert.equal(q.offer,'ally')
    assert.equal(peopleOrder(n,{action:'submit',person,offer:'forge',serial:1}),false)
    assert.ok(peopleOrder(n,{action:'submit',person,offer:'ally',serial:1}))
    assert.equal(peopleOrder(n,{action:'submit',person,offer:'ally',serial:1}),false)
    assert.equal(world.wealth.crown.coins,coins+q.coins)
    assert.equal(world.opening!.estate!.pack.steel,1)
  })
  assert.equal(world.wealth.crown.coins,hostCoins)
  assert.equal(world.opening!.estate!.pack.steel,4)
  assert.equal(world.wealth.stores[town.id].stock.steel,2)
  assert.equal(n.frontier!.towns[town.id].life!.backing,undefined)
  assert.equal(peopleView(n)!.family,undefined)
})

test('neither a guest command, a solo import nor a changed agreement can open the two-player slot',async()=>{
  const {s,g,save}=newRoom('peace')
  assert.equal(canSave(s),false)
  assert.equal(canSave(s,'settlements','expedition'),false)
  assert.equal(canSave({...s,otherLook:-1},undefined,'expedition'),false)
  for(const type of ['saveCampaign','loadCampaign','start'])assert.ok(!guestOrder({type,round:3},g))
  await assert.rejects(save.write(client))
  await assert.rejects(g.asCaptain(1,()=>save.write(client,'expedition')))
  const bytes=await save.write(client,'expedition')
  await assert.rejects(CampaignSave.read(bytes))
  await assert.rejects(CampaignSave.read(bytes,true))
  await assert.rejects(CampaignSave.read(bytes,true,'expedition'))
  const file=JSON.parse(gunzipSync(new Uint8Array(bytes)).toString())
  file.scenario.kingdoms='war'
  await assert.rejects(CampaignSave.read(new Uint8Array(gzipSync(JSON.stringify(file))).buffer,false,'expedition'))
  const solo={...s,expedition:undefined,kingdoms:undefined}
  const single=new CampaignSave(new Battle(40,3,solo,true),solo)
  await assert.rejects(single.write(client,'expedition'))
  await assert.rejects(CampaignSave.read(await single.write(client),false,'expedition'))
})

test('local 9.x iron reports and guard assignments migrate without changing a merchant escort',()=>{
  const s:Scenario={seed:351,growth:true,adventure:true,opening:true,plans:[defaultPlan(),defaultPlan()]}
  const g=new Battle(40,1,s,true)
  deployTrial(g,'convoy')
  const b=g.basin!,j=b.journey!,cart=j.conquest!.rival!.convoys![0]
  const guard=b.teams[1].squads[cart.group-1]!
  guard.convoy=cart.id
  delete guard.ironConvoy
  const iron={kind:'convoy',event:'sighted',iron:3,denied:3}
  const merchant={kind:'convoy',state:'ride',cargo:'steel'}
  Object.assign(j,{reports:[iron,merchant]})
  migrateIronConvoys(g)
  assert.equal(iron.kind,'ironConvoy')
  assert.equal(merchant.kind,'convoy')
  assert.equal(guard.ironConvoy,cart.id)
  assert.equal(guard.convoy,undefined)
})
