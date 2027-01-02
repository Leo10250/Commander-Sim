import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { CampaignSave, canSave } from '../src/game/campaignSave'
import { defaultPlan, type Scenario } from '../src/game/content'
import { deployTrial } from '../src/game/warTrial'
import { pack, unpackSolo } from '../src/game/wire'

const scenario=(seed=351):Scenario=>({seed,plans:[defaultPlan(),defaultPlan()],growth:true,opening:true,adventure:true})
const client={intel:{sites:[{x:1}]},feed:{entries:Array.from({length:36},(_,id)=>({id})),teachers:new Set([7,8])}}
function advance(g:Battle,ticks:number){
  for(let n=0;n<ticks;n++){g.advance(true);g.fx.length=0}
}

test('A kingdom resumes at the exact tick, including the active pursuit, reports, traffic, orders and both pupils',async()=>{
  const s=scenario(),g=new Battle(40,2,s,true)
  const save=new CampaignSave(g,s,'apprentices')
  deployTrial(g,'apprentices')
  advance(g,80)
  g.basin!.journey!.civilization.court.horn()
  assert.ok(g.basin!.journey!.civilization.court.view.pursuit)
  const tick=g.tick
  const bytes=await save.write(client)
  const snapshot=unpackSolo(pack(g))
  advance(g,128)
  const expected=unpackSolo(pack(g))
  const restored=await CampaignSave.read(bytes)
  const next=restored.save.battle
  assert.equal(next.tick,tick)
  assert.equal(restored.save.trial,'apprentices')
  assert.deepEqual(restored.client,client)
  assert.deepEqual(unpackSolo(pack(next)),snapshot)
  advance(next,128)
  assert.deepEqual(unpackSolo(pack(next)),expected)
  const b=next.basin!,f=b.frontier!,j=b.journey!,yard=j.stewards![0]
  assert.ok(yard.line)
  const students=f.towns[1].life!
  const house=students.projects[0]
  assert.equal(house.line?.heir,students.residents.find(r=>r.name==='Bram'))
  assert.equal(yard.line.heir,f.towns[0].life!.residents.find(r=>r.name==='Pippa'))
  // Finish the two lessons through the ordinary service clocks. This
  // exercises the object-keyed offices and the callbacks bound at dawn.
  for(let i=0;i<1240;i++){
    next.tick+=6-next.tick%6
    j.stewardService!.advance()
    for(const town of f.settlements)town.advance()
  }
  assert.ok(yard.line.inherited&&house.line?.inherited)
  assert.ok(j.banners!.order({action:'captain',town:0,slot:-1}))
  const again=(await CampaignSave.read(await restored.save.write(client))).save.battle
  assert.equal(again.basin!.journey!.stewards![0].slot,undefined)
  assert.deepEqual(again.basin!.frontier!.towns.map(t=>t.life),f.towns.map(t=>t.life))
  assert.equal(students.history.filter(e=>e.event==='inherited').length,1)
})

test('Fresh worlds retain the seed. Broken snapshots and staged battle labs are rejected',async()=>{
  const s=scenario(3419480362),g=new Battle(40,1,s,true)
  const save=new CampaignSave(g,s)
  advance(g,45)
  const bytes=await save.write(client)
  const {save:loaded}=await CampaignSave.read(bytes)
  assert.equal(loaded.trial,undefined)
  assert.deepEqual(unpackSolo(pack(loaded.battle)),unpackSolo(pack(g)))
  assert.equal(canSave(s,'ford'),false)
  assert.equal(canSave({...s,staged:true}),false)
  await assert.rejects(CampaignSave.read(bytes.slice(0,bytes.byteLength-12)))
})

test('Mid-construction projects retain their cause and graduate while the captain stays recalled',async()=>{
  const s=scenario(),g=new Battle(40,1,s,true)
  const save=new CampaignSave(g,s,'settlements')
  deployTrial(g,'settlements')
  const {frontier:f,journey:j}=g.basin!
  const red=f!.towns[0],watch=red.life!.projects[0]
  const c=f!.view.fellowship!.find(v=>v.name==='Mara')!
  assert.ok(j!.banners!.order({action:'captain',town:0,slot:c.index}))
  assert.ok(j!.banners!.order({action:'captain',town:0,slot:-1}))
  const restored=(await CampaignSave.read(await save.write(client))).save.battle
  const b=restored.basin!,p=b.frontier!.towns[0].life!.projects[0]
  assert.deepEqual(p,watch)
  assert.equal(p.done,undefined)
  for(let i=0;i<380;i++){
    restored.tick+=60-restored.tick%60
    b.frontier!.settlements[0].advance()
  }
  assert.ok(p.done&&p.line?.inherited)
  assert.equal(p.line.mentor,watch.lead.name)
  assert.equal(b.journey!.stewards![0].slot,undefined)
  assert.deepEqual(p.reason,watch.reason)
})
