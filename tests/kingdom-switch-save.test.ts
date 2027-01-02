import assert from 'node:assert/strict'
import test, { type TestContext } from 'node:test'
import { gunzipSync, gzipSync } from 'node:zlib'
import { CampaignSession, type Backup } from '../src/campaignSession'
import { CampaignStore, type SaveInfo } from '../src/campaignStore'
import { Battle } from '../src/game/battle'
import { CampaignSave } from '../src/game/campaignSave'
import { defaultPlan, type Scenario } from '../src/game/content'
import type { Frame, Kingdoms } from '../src/game/model'
import type { Control } from '../src/game/runner'
import { pack, unpackExpedition } from '../src/game/wire'

const memory={intel:{},feed:{}}
function room(kingdoms:Kingdoms,borderlands?:true){
  const s:Scenario={seed:351,growth:true,adventure:true,opening:true,expedition:true,kingdoms,borderlands,
    plans:[defaultPlan(),defaultPlan()],look:981,otherLook:756}
  const g=new Battle(40,1,s,true),save=new CampaignSave(g,s)
  for(let i=0;i<6;i++)g.advance(true)
  const b=g.basin!,j=b.journey!
  for(const id of [0,1] as const)g.asCaptain(id,()=>{
    const {x,y}=b.frontier!.towns[id?1:12]
    Object.assign(g.heroes[0],{x,y})
    assert.ok(j.found(-1))
    j.opening!.estate!.pack.timber=3+id
  })
  return save
}

for(const initial of ['peace','war'] as const)for(const borderlands of [undefined,true] as const)
  test('a '+initial+' opening keeps its roster and both crowns when diplomacy changes · v'+(borderlands?4:3),async()=>{
    const original=room(initial,borderlands)
    // Start in a fresh worker from an existing, unchanged campaign.
    const first=await original.write(memory,'expedition')
    const {save}=await CampaignSave.read(first,false,'expedition')
    const mode=initial==='peace'?'war':'peace'
    const expanded=save.battle.basin!.teams[0].muster!.expanded
    assert.equal(save.scenario.kingdoms,initial)
    assert.ok(save.battle.setKingdoms(mode))
    const bytes=await save.write(memory,'expedition')
    const resumed=(await CampaignSave.read(bytes,false,'expedition')).save
    const g=resumed.battle,b=g.basin!
    assert.equal(resumed.scenario.kingdoms,mode)
    assert.equal(g.kingdoms,mode)
    assert.equal(b.borderlands,borderlands)
    g.release(0)
    g.releasePartner()
    g.advance(true)
    for(const id of [0,1] as const)g.asCaptain(id,()=>{
      const town=id?1:12
      const view=unpackExpedition(pack(g)).basin!
      assert.equal(view.journey!.realms!.mode,mode)
      assert.equal(view.journey!.realms!.captain,id)
      assert.equal(view.teams[0].muster!.expanded,expanded)
      assert.equal(b.realms!.owner(b.frontier!.towns[town]),id)
      assert.equal(b.journey!.opening!.estate!.pack.timber,3+id)
    })
    assert.ok(g.setKingdoms(initial))
    const again=await CampaignSave.read(await resumed.write(memory,'expedition'),false,'expedition')
    assert.equal(again.save.scenario.kingdoms,initial)
    assert.equal(again.save.battle.kingdoms,initial)
    // Neither the opening rule nor a shared banner may override a later save.
    const file=JSON.parse(gunzipSync(new Uint8Array(bytes)).toString())
    for(const kingdoms of [initial,undefined]){
      file.scenario.kingdoms=kingdoms
      await assert.rejects(CampaignSave.read(new Uint8Array(gzipSync(JSON.stringify(file))).buffer,false,'expedition'))
    }
  })

function install(t:TestContext,key:string,value:unknown){
  const old=Object.getOwnPropertyDescriptor(globalThis,key)
  Object.defineProperty(globalThis,key,{value,configurable:true})
  t.after(()=>{
    if(old)Object.defineProperty(globalThis,key,old)
    else Reflect.deleteProperty(globalThis,key)
  })
}

test('a same-tick switch during compression keeps the title, backup and both seats on the captured rule',async t=>{
  const save=room('peace',true),g=save.battle,stale=unpackExpedition(pack(g))
  let slot:Backup={data:await save.write(memory,'expedition'),info:{
    id:'two-crowns',tick:g.tick,manual:true,era:0,towns:1,savedAt:1,expedition:'peace'}}
  t.mock.method(CampaignStore.prototype,'latest',async()=>slot.info)
  t.mock.method(CampaignStore.prototype,'read',async()=>structuredClone(slot))
  t.mock.method(CampaignStore.prototype,'write',async(info:SaveInfo,data:ArrayBuffer)=>{slot={info,data}})

  // Run the real paused worker against an in-memory message channel.
  // No lobby, second tab or advance of the simulation clock is needed.
  const host:Frame[]=[],guest:Frame[]=[]
  let worker:EventTarget
  const scope={
    onmessage(_msg:MessageEvent<Control>){throw new Error('Missing runner')},
    postMessage(data:unknown){
      if(data instanceof ArrayBuffer)host.push(unpackExpedition(data))
      else if(data&&typeof data==='object'&&'type' in data&&data.type==='guestFrame'&&'data' in data&&data.data instanceof ArrayBuffer)
        guest.push(unpackExpedition(data.data))
      worker.dispatchEvent(new MessageEvent('message',{data}))
    },
  }
  install(t,'self',scope)
  install(t,'window',{setTimeout})
  install(t,'Worker',class extends EventTarget{
    constructor(){super();worker=this}
    terminate(){}
    postMessage(data:Control){scope.onmessage(new MessageEvent('message',{data}))}
  })
  const timer=t.mock.method(globalThis,'setInterval',()=>0)
  try{await import('../src/game/runner')}finally{timer.mock.restore()}
  const session=new CampaignSession('expedition')
  await session.check()
  const resumed=await session.open()
  assert.ok(resumed)
  session.start(true,resumed)
  const change=(mode:Kingdoms)=>{
    const command:Control={type:'setKingdoms',mode,round:g.round}
    session.noteCommand(command)
    resumed.worker.postMessage(command)
    for(const frames of [host,guest])assert.equal(frames.at(-1)?.basin?.journey?.realms?.mode,mode)
  }
  const check=async(mode:Kingdoms)=>{
    const backup=await session.backup()
    assert.ok(backup)
    assert.equal(backup.info.tick,stale.tick)
    assert.equal(backup.info.expedition,mode)
    assert.equal(session.info?.expedition,mode)
    const copy=await CampaignSave.read(backup.data,false,'expedition')
    assert.equal(copy.save.scenario.kingdoms,mode)
    assert.equal(copy.save.battle.kingdoms,mode)
  }
  change('war')
  const pending=session.save(resumed.worker,stale,undefined,memory,true)
  change('peace')
  assert.ok(await pending)
  assert.ok(session.needsSave(stale.tick))
  await check('war')
  assert.ok(await session.save(resumed.worker,host[0],undefined,memory,false))
  assert.equal(session.needsSave(stale.tick),false)
  await check('peace')
})
