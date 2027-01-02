import test from 'node:test'
import assert from 'node:assert/strict'
import { gunzipSync, gzipSync } from 'node:zlib'
import { Battle } from '../src/game/battle'
import { CampaignSave } from '../src/game/campaignSave'
import { defaultPlan, type Scenario } from '../src/game/content'
import { JournalHistory, limits } from '../src/game/journalHistory'
import { createPass, damage } from '../src/game/passBattle'
import { advanceRivalEconomy } from '../src/game/rivalEconomy'
import { pack } from '../src/game/wire'

function world(expedition?:true){
  const s:Scenario={seed:4248142895,growth:true,adventure:true,opening:true,borderlands:true,
    expedition,look:981,otherLook:756,plans:[defaultPlan(),defaultPlan()]}
  const g=new Battle(40,1,s,true)
  return {s,g,j:g.basin!.journey!}
}
function advance(g:Battle,ticks:number){
  for(let i=0;i<ticks;i++){g.advance(true);g.fx.length=0}
}

test('observing and exporting never change the same-seed simulation, RNG or wire frame',()=>{
  const run=(record:boolean)=>{
    const {s,g}=world()
    const log=record?new CampaignSave(g,s).diagnostics:undefined
    advance(g,89)
    log?.exportLog()
    g.basin!.fight.strike(g.heroes[0],'light',50)
    advance(g,71)
    if(log)assert.ok(log.exportLog().combat.some(e=>e.kind==='strike'))
    return Buffer.from(pack(g))
  }
  assert.equal(run(true).equals(run(false)),true)
})

test('the shared host counts one report per source and separates the two captain rosters across a save',async()=>{
  const {s,g,j}=world(true)
  const save=new CampaignSave(g,s)
  g.asCaptain(1,()=>{
    j.join(g.heroes[0],'shield')
    j.report({kind:'gear',items:['fox'],stored:true})
  })
  advance(g,60)
  j.join(g.heroes[0],'archer')
  for(let i=0;i<200;i++)j.report({kind:'muster',state:'trained',town:1,count:4,flag:false})
  j.report({kind:'front',town:1,state:'incoming',foe:'orc'})
  const d=save.diagnostics.exportLog()
  assert.equal(d.scope,'shared')
  assert.equal(d.counts.muster,200)
  assert.equal(d.events.find(e=>e.kind==='gear')?.seat,2)
  assert.equal(d.events.find(e=>e.kind==='front')?.foe,'orc')
  assert.deepEqual(d.current.players.map(p=>p.rosterIn),[1,1])
  const bytes=await save.write({intel:{},feed:{}},'expedition')
  const next=(await CampaignSave.read(bytes,false,'expedition')).save
  assert.deepEqual(next.diagnostics.exportLog(),d)
  advance(next.battle,60)
  assert.deepEqual(next.diagnostics.exportLog().current.players.map(p=>p.rosterIn),[1,1])
})

test('old saves begin at load, and optional history cannot import names, arbitrary fields or future rows',async()=>{
  const {s,g}=world()
  const save=new CampaignSave(g,s)
  advance(g,76)
  const file=JSON.parse(gunzipSync(new Uint8Array(await save.write({intel:{},feed:{}}))).toString())
  const read=async()=> (await CampaignSave.read(Uint8Array.from(gzipSync(JSON.stringify(file))).buffer)).save.diagnostics.exportLog()
  delete file.diagnostics
  assert.equal((await read()).startTick,76)
  file.diagnostics={version:1,startTick:0,events:[null,{tick:70,kind:'order',order:'PRIVATE',name:'PRIVATE'},
    {tick:77,kind:'front'}],counts:{PRIVATE:1},samples:[{tick:2,world:{kind:'world'},players:[false]}]}
  const result=await read()
  assert.deepEqual(result.events,[{kind:'order',tick:70}])
  assert.ok(!JSON.stringify(result).includes('PRIVATE'))
})

test('empty rival drafts, attack stages, pass damage and peace are independently traceable',()=>{
  const {s,g,j}=world()
  const log=new CampaignSave(g,s).diagnostics
  j.founded=true
  j.beginCampaign()
  advanceRivalEconomy(g.basin!,true)
  const v=j.conquest!.rival!
  g.exposed[1]=true
  for(const t of g.basin!.frontier!.towns)if(t.owner===1)t.population=8
  g.tick=v.next
  advanceRivalEconomy(g.basin!,true)
  log.mobilization('exposed')
  j.conquest!.invasion={town:1,count:24,start:24,stage:'march',since:g.tick,ready:0}
  log.step()
  j.conquest!.invasion.stage='battle'
  g.tick+=60
  log.step()
  const p=createPass({hp:300,max:300,stamina:80,cap:80,weapon:'sword'},[{slot:1,kind:'shield',hp:100,max:100}])
  j.pass={gate:{x:0,y:0},revealed:1,expedition:p}
  log.step()
  p.boss.open=1
  damage(p,p.hero,p.boss,40)
  damage(p,p.troops[0],p.boss,15)
  j.peaceAt=g.tick
  const d=log.exportLog()
  assert.equal(d.blocked.exposed,1)
  assert.equal(d.events.find(e=>e.kind==='draft')?.count,0)
  assert.deepEqual(d.events.filter(e=>e.kind==='invasion').map(e=>e.state),['march','battle'])
  assert.equal(d.current.players[0].personalDamage,40)
  assert.equal(d.current.players[0].troopDamage,15)
  assert.equal(d.current.world?.peaceAt,g.tick)
  assert.equal(d.samples.length,2)
})

test('a long campaign preserves the opening, counts and milestones independently of combat spam',()=>{
  const h=new JournalHistory(0)
  for(let i=0;i<1100;i++)h.sample({tick:i*3600,players:[{kind:'player',tick:i*3600,seat:1}]})
  for(let i=0;i<1500;i++){
    h.report({id:i,at:i,kind:'promotion',rank:2,source:'battle',gain:2},1)
    h.add('combat',{kind:'strike',tick:i})
    h.add('events',{kind:'order',tick:i})
  }
  const d=h.log
  assert.equal(d.samples[0].tick,0)
  assert.ok(d.samples.length<=limits.samples&&d.intervalTicks>3600)
  assert.equal(d.milestones[0].tick,0)
  assert.equal(d.milestones.at(-1)?.tick,1499)
  assert.equal(d.counts.promotion,1500)
  for(const k of ['events','milestones','combat'] as const)assert.equal(d[k].length+d.dropped[k],1500)
})
