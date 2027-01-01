import assert from 'node:assert/strict'
import test from 'node:test'
import { gzipSync, gunzipSync } from 'node:zlib'
import { CROSSINGS } from '../src/game/atlas'
import { Battle } from '../src/game/battle'
import type { Graph } from '../src/game/campaignGraph'
import { CampaignSave, canSave } from '../src/game/campaignSave'
import { defaultPlan, type Scenario } from '../src/game/content'
import { fell, landmarks } from '../src/game/landscape'
import { FIELD, MID } from '../src/game/model'
import { pack, unpackExpedition, unpackSolo } from '../src/game/wire'

const memory={intel:{},feed:{}}
const scenario=(borderlands?:true):Scenario=>({
  seed:351,growth:true,adventure:true,opening:true,plans:[defaultPlan(),defaultPlan()],borderlands,
})
const decode=(bytes:ArrayBuffer)=>JSON.parse(gunzipSync(new Uint8Array(bytes)).toString())
const encode=(payload:unknown)=>new Uint8Array(gzipSync(JSON.stringify(payload))).buffer
const survey=(g:Battle)=>({
  size:[FIELD.width,FIELD.height],river:[MID.x,MID.y,...CROSSINGS],
  towns:g.basin!.frontier!.towns.map(t=>[t.id,t.x,t.y]),
  trees:landmarks().filter(t=>t.kind==='tree').map(t=>[t.id,t.x,t.y]),
})

test('the same seed can alternate between original and expanded saves without moving towns or trees',async()=>{
  const start=async(borderlands?:true)=>{
    const s=scenario(borderlands),g=new Battle(40,1,s,true),save=new CampaignSave(g,s)
    for(let i=0;i<12;i++)g.advance(true)
    const tree=landmarks().find(t=>t.kind==='tree')!
    assert.ok(fell(tree.id))
    return {bytes:await save.write(memory),world:survey(g),borderlands}
  }
  const old=await start(),large=await start(true)
  assert.deepEqual(old.world.size,[8600,7600])
  assert.deepEqual(large.world.size,[10240,9216])
  // Seed 351 in the released v2 format (d86b7d6). A round trip using
  // only today's code would miss incompatible changes to both ends.
  const graph:Graph=decode(old.bytes).graph
  assert.equal(graph.anchors,5311)
  const row=(id:number)=>graph.rows.find(([anchor])=>anchor===id)![2]
  assert.deepEqual([row(74).length,row(75).length],[18288,18288]) // Army spatial indices
  assert.deepEqual([row(101)[1],row(102)[1]],[1020,1020]) // Structure and creature bins
  for(const file of [old,large,old,large]){
    const {save,client}=await CampaignSave.read(file.bytes,true)
    const game=save.battle
    assert.equal(save.scenario.borderlands,file.borderlands)
    assert.equal(game.basin!.borderlands,file.borderlands)
    assert.equal(unpackSolo(pack(game)).basin!.borderlands,file.borderlands)
    assert.deepEqual(survey(game),file.world)
    game.advance(true)
    file.bytes=await save.write(client)
    assert.equal(decode(file.bytes).version,file.borderlands?4:2)
  }
})

test('a resumed expedition keeps its guest beyond the old map edge',async()=>{
  const s:Scenario={...scenario(true),expedition:true,kingdoms:'peace',look:981,otherLook:756}
  const game=new Battle(40,1,s,true),save=new CampaignSave(game,s)
  const position={x:9400,y:8400}
  Object.assign(game.partner!,position)
  const bytes=await save.write(memory,'expedition')
  new Battle(40,1,scenario(),true)
  const resumed=(await CampaignSave.read(bytes,false,'expedition')).save.battle
  assert.equal(resumed.basin!.borderlands,true)
  const guest=resumed.withPartner(()=>unpackExpedition(pack(resumed)))
  assert.equal(guest.basin!.borderlands,true)
  assert.equal(guest.heroes[0].x,position.x)
  assert.equal(guest.heroes[0].y,position.y)
  assert.equal(guest.basin!.journey!.realms!.captain,1)
})

test('invalid map markers, legacy headers and contradictory map data cannot silently resize a save',async()=>{
  const s=scenario(true)
  assert.equal(canSave(s,'settlements'),false)
  const save=new CampaignSave(new Battle(40,1,s,true),s)
  const file=decode(await save.write(memory))
  for(const borderlands of [false,undefined,1,'true']){
    await assert.rejects(CampaignSave.read(encode({...file,scenario:{...s,borderlands}}),true))
  }
  for(const version of [1,2,3])await assert.rejects(CampaignSave.read(encode({...file,version}),true))
  const basin=file.graph.rows.find((row:unknown[][])=>row[2].includes('worldSeed'))
  const index=basin[2].indexOf('borderlands')
  assert.ok(index>=0)
  basin[2][index+1]=false
  await assert.rejects(CampaignSave.read(encode(file),true))
  await assert.rejects(CampaignSave.read(encode(file)))
})
