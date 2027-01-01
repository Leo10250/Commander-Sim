import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { CampaignSave } from '../src/game/campaignSave'
import { defaultPlan, type Scenario } from '../src/game/content'
import { SIDES } from '../src/game/model'
import { paidSlot } from '../src/game/muster'
import { pack, unpackExpedition, unpackSolo } from '../src/game/wire'

const scenario = (): Scenario => ({
  seed:351, growth:true, adventure:true, opening:true, plans:[defaultPlan(),defaultPlan()],
})

test('new campaigns field 270 first lives without displacing the 30 trained veterans from era III',async()=>{
  const s=scenario(), g=new Battle(40,1,s,true), save=new CampaignSave(g,s)
  const b=g.basin!, j=b.journey!, h=g.heroes[0], team=b.teams[0], m=team.muster!
  assert.deepEqual([0,1,2,3].map(era=>{ team.era=era; return b.fieldLimit(0) }),[40,80,150,270])
  team.era=2
  b.land.add(0,-1,'training',{x:500,y:650},true)
  assert.equal(b.fieldLimit(0),180)
  while(m.entered<150)assert(j.join(h,'shield'))
  for(let i=270;i<300;i++){
    assert(paidSlot(i,m.entered,30,m))
    b.arrive(b.units(0)[i],0,h)
    m.paid++
  }
  assert(!paidSlot(269,m.entered,30,m))
  const names=b.units(0).slice(270).map(u=>u.serial)
  team.era=3
  team.cap=b.fieldLimit(0)
  assert.equal(team.cap,300)
  while(m.entered<270)assert(j.join(h,'shield'))
  assert(!j.join(h,'shield'))
  assert.equal(new Set(b.units(0).map(u=>u.serial)).size,300)
  const restored=(await CampaignSave.read(await save.write({intel:{},feed:{}}))).save.battle
  assert.deepEqual(restored.basin!.units(0).slice(270).map(u=>u.serial),names)
  assert.equal(unpackSolo(pack(restored)).armies[0].filter(u=>u.hp).length,300)
})

test('old campaigns keep their original training boundary and all their paid lives',async()=>{
  const s=scenario(), g=new Battle(40,1,s,true), save=new CampaignSave(g,s)
  const b=g.basin!, team=b.teams[0], m=team.muster!
  delete m.expanded
  team.era=3
  b.arrive(b.units(0)[250],0,g.heroes[0])
  m.paid=1
  const restored=(await CampaignSave.read(await save.write({intel:{},feed:{}}))).save.battle
  assert.equal(restored.basin!.fieldLimit(0),250)
  assert(unpackSolo(pack(restored)).armies[0][250].hp)
})

for(const kingdoms of [undefined,'peace','war'] as const)test('both captains receive the complete '+(kingdoms??'shared')+' roster',()=>{
  const g=new Battle(40,1,{...scenario(),expedition:true,kingdoms},true)
  const b=g.basin!, j=b.journey!, perSeat=kingdoms==='war'?125:135
  assert.equal(b.teams[0].muster!.entered,0)
  for(const seat of SIDES)g.asCaptain(seat,()=>{
    assert.deepEqual(unpackExpedition(pack(g)).basin!.journey!.company,[])
    b.teams[0].era=3
    for(let i=0;i<perSeat;i++)assert(j.join(g.heroes[0],'shield'))
    if(kingdoms)assert(!j.join(g.heroes[0],'shield'))
  })
  for(const seat of SIDES)g.asCaptain(seat,()=>{
    const f=unpackExpedition(pack(g))
    assert.equal(f.basin!.journey!.company!.length,perSeat)
    assert.equal(f.armies[0].filter(u=>u.hp).length,2*perSeat)
    assert(!j.join(g.heroes[0],'shield'))
  })
})
