import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { CampaignSave } from '../src/game/campaignSave'
import { defaultPlan, type Scenario } from '../src/game/content'
import { CAMPS } from '../src/game/model'
import { pack, unpackExpedition, unpackSolo } from '../src/game/wire'

const world=(extra:Partial<Scenario>={})=>{
  const scenario:Scenario={plans:[defaultPlan(),defaultPlan()],seed:351,growth:true,adventure:true,opening:true,...extra}
  const g=new Battle(40,1,scenario,true)
  return {g,scenario,b:g.basin!,j:g.basin!.journey!}
}
function finish(g:Battle){
  for(let i=0;i<6;i++)g.advance()
  g.exposed[1]=true
  g.campHit(1,90000,CAMPS[1])
  g.advance()
  assert.equal(g.camps[1],0)
  assert.equal(g.outcome,null)
  const at=g.tick
  for(let i=0;i<100;i++)g.advance()
  assert.equal(g.tick,at+100)
  assert.equal(g.basin!.journey!.peaceAt,at)
  assert.equal(g.heroes[1].hp,0)
  assert.equal(g.army.reserves[1],0)
}

test('Victory keeps the world and only the defeated government disbands. Save and resume after victory.',async()=>{
  const {g,b,scenario}=world()
  const save=new CampaignSave(g,scenario)
  b.sites[0].owner=1
  b.sites[2].owner=0
  const {x,y}=b.sites[0]
  finish(g)
  assert.equal(b.sites[0].owner,-1)
  assert.deepEqual([b.sites[0].x,b.sites[0].y],[x,y])
  assert.equal(b.sites[2].owner,0)
  assert.equal(b.buildings.some(p=>p.owner===1 && p.hp>0),false)
  const copy=(await CampaignSave.read(await save.write({intel:{},feed:{}}))).save.battle
  for(let i=0;i<180;i++)copy.advance()
  assert.equal(copy.outcome,null)
  const f=unpackSolo(pack(copy))
  assert.equal(f.basin!.journey!.reports!.filter(e=>e.kind==='victory').length,1)
  assert.equal(f.count[1],0)
  assert.equal(f.basin!.journey!.peaceAt,g.basin!.journey!.peaceAt)
})

for(const kingdoms of [undefined,'peace','war'] as const)test('Both controllers still play after defeating the AI · '+(kingdoms??'shared'),()=>{
  const {g}=world({expedition:true,kingdoms})
  finish(g)
  for(const id of [0,1] as const)g.asCaptain(id,()=>{
    const frame=unpackExpedition(pack(g))
    assert.equal(frame.outcome,null)
    assert.equal(frame.basin!.journey!.reports!.filter(e=>e.kind==='victory').length,1)
    assert.ok(frame.partner?.hp)
    assert.equal(frame.basin!.journey!.realms?.mode,kingdoms)
  })
})

test('Campaign defeat and regular PvP still have an ending',()=>{
  const {g}=world()
  g.camps[0]=0
  g.advance()
  assert.equal(g.outcome,1)
  const duel=new Battle(40,1,{plans:[defaultPlan(),defaultPlan()],seed:351,growth:true})
  duel.camps[1]=0
  duel.advance()
  assert.equal(duel.outcome,0)
})
