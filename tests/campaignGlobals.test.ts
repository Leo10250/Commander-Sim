import assert from 'node:assert/strict'
import test from 'node:test'
import { iceFord, setIceFord } from '../src/game/atlas'
import { Battle } from '../src/game/battle'
import { CampaignSave } from '../src/game/campaignSave'
import { defaultPlan, type Scenario } from '../src/game/content'
import { calls } from '../src/game/hunt'
import { fell, landmarks } from '../src/game/landscape'

test('A save during a storm preserves the strike, terrain, targets and next road encounter roll', async()=>{
  const scenario:Scenario={seed:351,growth:true,opening:true,adventure:true,plans:[defaultPlan(),defaultPlan()]}
  const g=new Battle(40,1,scenario,true),save=new CampaignSave(g,scenario)
  const h=g.heroes[0],b=g.basin!,gods=b.journey!.gods
  const altar=gods.view.shrines.find(a=>a.kind==='storm')!
  Object.assign(h,{x:altar.x-138,y:altar.y})
  gods.act()
  for(let i=0;i<60;i++)g.advance()
  assert.ok(gods.view.signs.some(q=>q.kind==='thunder'&&g.tick<q.at+q.wind))
  const tree=landmarks().find(t=>t.kind==='tree')!
  assert.ok(fell(tree.id))
  setIceFord(3500)
  const alpha=b.creatures.find(m=>m.divinity==='storm')!
  calls.set(alpha,{at:g.tick,alpha,quarry:h,bearing:0})
  const roll=b.frontier!.roadsfolk!['roll']
  roll()
  const data=await save.write({intel:{},feed:{}})
  const next=roll()
  for(let i=0;i<75;i++)g.advance()
  const bolts=gods.view.signs.filter(q=>q.kind==='bolt')
  assert.ok(bolts.length)

  const {save:{battle:loaded}}=await CampaignSave.read(data)
  const world=loaded.basin!,guardian=world.creatures.find(m=>m.divinity==='storm')!
  assert.equal(calls.get(guardian)?.quarry,loaded.heroes[0])
  assert.equal(iceFord,3500)
  assert.ok(!landmarks().some(t=>t.id===tree.id))
  assert.equal(world.frontier!.roadsfolk!['roll'](),next)
  for(let i=0;i<75;i++)loaded.advance()
  assert.deepEqual(world.journey!.gods.view.signs.filter(q=>q.kind==='bolt'),bolts)
  assert.equal(loaded.heroes[0].hp,h.hp)
})
