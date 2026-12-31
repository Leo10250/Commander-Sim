import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { CampaignSave } from '../src/game/campaignSave'
import { defaultPlan,type Scenario } from '../src/game/content'
import { dist2,neutral } from '../src/game/model'
import { passOrder } from '../src/game/mountainPass'
import { damage,passAction,passTargets,type PassBattle } from '../src/game/passBattle'
import { SITES } from '../src/game/passRegion'
import { TRAILS } from '../src/game/passExplore'
import { hostCount } from '../src/game/skadi'
import { HOST } from '../src/game/passSiege'
import { deployTrial } from '../src/game/warTrial'

function enter(trial:'frosthaven'|'skadi'){
  const scenario:Scenario={growth:true,adventure:true,opening:true,plans:[defaultPlan(),defaultPlan()],seed:351}
  const g=new Battle(40,1,scenario,true)
  const save=new CampaignSave(g,scenario,trial)
  deployTrial(g,trial)
  const b=g.basin!
  assert.ok(passOrder(b,'prepare')&&passOrder(b,'field'))
  g.advance(true)
  return {g,b,save,p:b.journey!.pass!.expedition!}
}

function secure(g:Battle,p:PassBattle,site:'outpost'|'pen'|'village'|'line'){
  Object.assign(p.hero,SITES[site])
  for(const f of p.foes)if(f.site===site)damage(p,p.hero,f,f.max)
  assert.equal(passAction(p),site)
  g.inputs[0]={...neutral(),interact:true}
  g.advance(true)
  g.inputs[0]=neutral()
}

const host=(p:PassBattle)=>p.foes.filter(f=>f.site==='gate')

test('Lighting the beacon sends real gate troops to the bridge and their march continues after loading',async()=>{
  const {g,p,save}=enter('frosthaven')
  assert.equal(p.outpost,false)
  assert.equal(p.siege?.command?.force?.order,undefined)
  const guards=host(p)
  assert.equal(guards.length,HOST+1)
  assert.ok(!guards.some(f=>f.detached))
  secure(g,p,'outpost')
  assert.equal(p.siege?.command?.force?.order,'bridge')
  const column=guards.filter(f=>f.detached)
  assert.ok(column.length>0&&column.length<HOST)
  const targets=passTargets(p)
  assert.ok(column.every(f=>!f.marshal&&targets.includes(f)))
  assert.ok(guards.every(f=>f.detached||!targets.includes(f)))
  const lead=column[0],start=dist2(lead,SITES.bridge)
  for(let i=0;i<45;i++)g.advance()
  assert.ok(dist2(lead,SITES.bridge)<start)

  const {save:resumed}=await CampaignSave.read(await save.write({intel:{},feed:{}}))
  const q=resumed.battle.basin!.journey!.pass!.expedition!
  assert.deepEqual(q.siege?.command,p.siege?.command)
  const saved=host(q).filter(f=>f.detached)
  assert.deepEqual(saved,column)
  for(let i=0;i<15;i++)resumed.battle.advance()
  assert.ok(dist2(saved[0],SITES.bridge)<dist2(lead,SITES.bridge))
  assert.equal(host(q).length,HOST+1)
})

test('A valley casualty stays dead at the citadel and an intercepted supply train denies Skadi her first volley',()=>{
  const {g,b,p}=enter('skadi')
  assert.ok(p.troops.some(t=>t.name==='Mara')&&p.troops.some(t=>t.name==='Aldric'))
  assert.equal(p.siege?.command?.force?.order,'bridge')
  const scout=host(p).find(f=>f.detached)
  assert.ok(scout)
  damage(p,p.hero,scout,scout.max)
  secure(g,p,'pen')
  secure(g,p,'village')
  assert.ok(p.village)
  const train=p.siege!.command?.train
  assert.ok(train&&train.phase==='moving'&&passTargets(p).includes(train))
  damage(p,p.hero,train,train.max)
  g.advance(true)
  assert.equal(train.hp,0)
  assert.ok(!passTargets(p).includes(train))
  assert.ok(passOrder(b,'tova')&&passOrder(b,'assault'))
  secure(g,p,'line')
  const guards=host(p)
  assert.equal(guards.filter(f=>f.marshal&&f.hp).length,1)
  assert.equal(guards.filter(f=>!f.marshal&&f.hp).length,HOST-1)
  assert.equal(scout.hp,0)
  const horn=p.tick
  assert.equal(p.siege!.started,horn)
  for(let i=0;i<145;i++)g.advance()
  assert.equal(p.tick,horn+145)
  assert.ok(!p.siege!.fallen)
  assert.ok(!p.warnings.some(w=>w.source==='gate'))
})

test('The ferry turns the same riders south, and a battered column can withdraw without replacements',()=>{
  const {g,b,p}=enter('skadi')
  const riders=host(p).filter(f=>f.detached)
  const command=p.siege!.command!
  Object.assign(p.hero,TRAILS.ferry)
  assert.ok(passOrder(b,'meet')&&passOrder(b,'accept'))
  g.advance(true)
  assert.equal(command.force?.order,'ferry')
  assert.deepEqual(command.force?.goal,TRAILS.landing)
  assert.deepEqual(host(p).filter(f=>f.detached),riders)
  for(let i=0;i<65;i++)g.advance()
  for(const f of riders.slice(4))damage(p,p.hero,f,f.hp)
  g.advance()
  assert.equal(command.force?.order,'recall')
  for(let i=0;i<120&&command.force;i++)g.advance()
  assert.equal(command.force,undefined)
  assert.deepEqual(hostCount(p),{alive:112,away:0})
  assert.ok(riders.slice(0,4).every(f=>!passTargets(p).includes(f)))
})

test('A threatened mine pulls the escort away. A delivered wagon restores volleys and the ridge limits them',()=>{
  const {g,p}=enter('skadi')
  secure(g,p,'pen')
  secure(g,p,'village')
  const s=p.siege!,c=s.command!,t=c.train!
  Object.assign(p.hero,{x:SITES.mine.x-540,y:SITES.mine.y})
  g.advance()
  assert.equal(c.force?.order,'mine')
  Object.assign(p.hero,SITES.village)
  g.advance()
  assert.equal(c.force?.order,'guard')
  Object.assign(t,{x:SITES.gate.x,y:SITES.gate.y+2,next:t.route.length-1})
  g.advance()
  assert.equal(t.phase,'delivered')
  assert.ok(!passTargets(p).includes(t))
  secure(g,p,'line')
  p.tick=s.started!+144
  g.advance()
  assert.equal(p.warnings.filter(w=>w.source==='gate').length,3)
  s.ridge=true
  p.tick+=434
  g.advance()
  assert.equal(p.warnings.filter(w=>w.source==='gate').length,1)
})

test('The bell draws 22 actual defenders, and the reserve targets the ram then withdraws to a damaged gate',()=>{
  const {g,b,p}=enter('skadi')
  secure(g,p,'pen')
  secure(g,p,'village')
  const s=p.siege!,c=s.command!
  assert.ok(passOrder(b,'tova')&&passOrder(b,'sally'))
  const wave=p.foes.filter(f=>f.sortie)
  assert.equal(wave.length,22)
  assert.ok(wave.every(f=>f.site==='gate'&&f.detached))
  for(const f of wave)damage(p,p.hero,f,f.hp)
  g.advance(true)
  assert.ok(p.sally?.won)
  assert.ok(passOrder(b,'tova')&&passOrder(b,'ram'))
  Object.assign(p.hero,SITES.mine)
  for(const f of p.foes)if(f.site==='mine')damage(p,p.hero,f,f.hp)
  g.inputs[0]={...neutral(),interact:true}
  g.advance(true)
  const ram=s.engine!
  assert.equal(ram.kind,'ram')
  const shield=host(p).find(f=>f.kind==='shield'&&f.hp)!
  Object.assign(ram,{x:shield.x,y:shield.y+20})
  secure(g,p,'line')
  assert.equal(c.valleyLosses,22)
  assert.equal(c.tactic,'ram')
  assert.ok(ram.hp<ram.max)
  s.gate.hp=s.gate.max*.35
  g.advance()
  assert.equal(c.tactic,'rally')
  damage(p,p.hero,s.gate,s.gate.max)
  g.advance()
  assert.equal(c.tactic,'breach')
})

test('An expedition saved before regional orders finishes with its original gate reserve',async()=>{
  const {p,save}=enter('frosthaven')
  delete p.siege!.command
  p.foes=p.foes.filter(f=>f.site!=='gate')
  const {save:resumed}=await CampaignSave.read(await save.write({intel:{},feed:{}}))
  const g=resumed.battle,b=g.basin!,q=b.journey!.pass!.expedition!
  secure(g,q,'outpost')
  assert.equal(host(q).length,0)
  secure(g,q,'pen')
  secure(g,q,'village')
  assert.equal(host(q).length,HOST+1)
  assert.equal(q.siege?.command,undefined)
  assert.ok(passOrder(b,'tova')&&passOrder(b,'assault'))
  secure(g,q,'line')
  for(let i=0;i<145;i++)g.advance()
  assert.equal(q.warnings.filter(w=>w.source==='gate').length,3)
})
