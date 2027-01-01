import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { CampaignSave } from '../src/game/campaignSave'
import { defaultPlan, type Scenario } from '../src/game/content'
import { advanceEnemyCompanies, companyPriority } from '../src/game/enemyCompanies'
import { launchConvoy } from '../src/game/ironConvoy'
import { deployTrial } from '../src/game/warTrial'
import { pack, unpackSolo } from '../src/game/wire'

function field(g:Battle){
  const b=g.basin!,j=b.journey!,v=j.conquest!.rival!,s=v.siege!
  const advance=(seconds:number,until:()=>boolean)=>{
    for(let i=0;i<seconds*60&&!until();i++){g.advance(true);g.fx.length=0}
    assert.ok(until(),String(until))
  }
  return {g,b,j,v,s,advance,frame:()=>unpackSolo(pack(g)).basin!.journey!}
}

function start(){
  const config:Scenario={growth:true,adventure:true,opening:true,plans:[defaultPlan(),defaultPlan()],seed:351}
  const g=new Battle(40,1,config,true),save=new CampaignSave(g,config,'stags')
  deployTrial(g,'stags')
  const a=field(g)
  assert.ok(a.j.banners!.order({action:'siege',town:a.s.target!,wait:false}))
  a.advance(8,()=>!!a.v.companies?.[0].captain)
  return {...a,save,watch:a.j.enemyCompanies![0],file:a.v.companies![0]}
}

test('the Black Stags return after a save with the same veterans, a new captain and new recruits',async()=>{
  const a=start()
  assert.equal(a.file.captain!.name,'Rurik')
  assert.equal(a.watch.lieutenant!.name,'Edda')
  const original=new Set(a.watch.members.map(u=>u.serial)),heir=a.watch.lieutenant!.serial
  a.advance(20,()=>!!a.s.occupation)
  assert.equal(a.file.feud?.victim,'Noll')
  assert.equal(a.file.feud?.town,a.s.target)
  assert.equal(a.file.captain?.serial,heir)
  assert.equal(a.s.occupation!.counter?.serial,heir)
  assert.equal(a.s.occupation!.name,'Cedric')
  assert.deepEqual(a.watch.line.map(c=>c.name),['Rurik','Edda'])
  assert.equal(a.file.returned,undefined,'an uninterrupted handoff is not a rematch')
  const survivors=a.watch.members.map(m=>m.serial)
  assert.ok(survivors.length>1&&survivors.every(id=>original.has(id)))
  a.advance(35,()=>a.watch.members.some(u=>u.generation===2))
  const {save}=await CampaignSave.read(await a.save.write({intel:{},feed:{}}))
  const {v,j,s,advance,frame}=field(save.battle),o=s.occupation!,c=j.enemyCompanies![0],f=v.companies![0]
  const view=frame()
  assert.ok(!('enemyCompanies' in view))
  assert.deepEqual(view.conquest!.rival!.companies![0].visible,[])
  assert.equal(f.returned,undefined)
  assert.ok(c.members.some(u=>!original.has(u.serial)&&!u.served))
  advance(90,()=>!!f.returned)
  assert.equal(f.history.find(e=>e.event==='returned')?.name,'Edda')
  assert.ok(f.visible.some(m=>m.captain&&m.serial===heir))
  advance(32,()=>!!o.outcome)
  assert.ok(f.veterans>0)
  assert.ok(f.recognized!.every(id=>survivors.includes(id)))
  assert.equal(f.history.filter(e=>e.event==='returned').length,1)
  assert.deepEqual(c.battles.map(e=>e.town),[s.target,s.target])
  assert.equal(c.battles[1].won,o.outcome==='lost')
})

test('a replacement life never inherits the uniform and a hidden succession stays unreported',()=>{
  const {b,v,watch,file}=start(),captain=watch.captain!,next=watch.lieutenant!
  const u=b.units(1)[captain.slot]
  b.survey[0].live=()=>false
  u.serial+=10000
  advanceEnemyCompanies(b,v)
  assert.equal(companyPriority(b,0)(u),0)
  assert.equal(watch.captain?.serial,next.serial)
  assert.equal(file.captain?.name,'Rurik')
  assert.deepEqual(file.visible,[])
  assert.equal(file.losses,0)
  b.survey[0].live=p=>p===b.units(1)[next.slot]
  advanceEnemyCompanies(b,v)
  assert.equal(file.captain?.name,'Edda')
  assert.equal(file.history.at(-1)?.event,'inherited')
  assert.equal(file.visible.length,1)
})

test('a nearby standard is not blamed when an unrelated strike kills the captain',()=>{
  const {b,j,file,watch}=start(),noll=b.units(0)[j.legion.view!.companies![0].captain!.slot]
  assert.ok(b.fight.hurt(noll,99999,{x:noll.x+30,y:noll.y}))
  assert.ok(j.legion.view!.memorials!.some(m=>m.fallen.some(f=>f.name==='Noll')))
  assert.equal(file.feud,undefined)
  assert.equal(watch.feud,undefined)
})

test('ordinary watch, invasion and convoy orders form distinct companies without revealing hidden results',()=>{
  const config:Scenario={growth:true,adventure:true,opening:true,plans:[defaultPlan(),defaultPlan()],seed:351}
  const g=new Battle(40,1,config,true)
  deployTrial(g,'stags')
  const {b,v,j}=field(g),war=j.conquest!,source=v.sources.find(s=>s.iron)!
  // Use the populated towns and existing third squad, remove the trial
  // rules, then give the levy a regular convoy and invasion to fill.
  delete v.trial
  delete v.siege
  v.convoys=[]
  const from=b.frontier!.towns[source.town],to=b.frontier!.towns.find(t=>t.owner===1&&t!==from)!
  // Westforge starts with only the Stags on site. Post an idle levy
  // beside the wagon so it can hire escorts without stripping the watch.
  for(const u of b.units(1).filter(u=>u.hp&&!u.group&&!u.guard&&!v.initiative!.watch![u.slot]).slice(0,16)){
    Object.assign(u,{x:from.x,y:from.y})
  }
  const wagon=launchConvoy(b,v,source,[from,to],to.id)
  assert.ok(wagon.guards>=4)
  war.invasion={town:to.id,stage:'muster',since:g.tick,ready:g.tick+600,start:0,count:12}
  b.survey[0].live=()=>false
  advanceEnemyCompanies(b,v)
  const companies=j.enemyCompanies!,roster=b.units(1)
  assert.deepEqual(companies.map(c=>c.color),[0,1,2])
  assert.ok(companies[1].members.every(m=>roster[m.slot].group===3))
  assert.ok(companies[2].members.every(m=>roster[m.slot].group===wagon.group))
  const ids=companies.flatMap(c=>c.members.map(m=>m.serial))
  assert.equal(new Set(ids).size,ids.length)
  assert.equal(v.companies,undefined)
  b.survey[0].live=()=>true
  advanceEnemyCompanies(b,v)
  const files=war.rival!.companies!
  assert.equal(files.length,3)
  wagon.state='captured'
  advanceEnemyCompanies(b,v)
  assert.equal(files[2].history.at(-1)?.event,'lost')
  b.survey[0].live=()=>false
  war.invasion.since+=60
  war.invasion.stage='repelled'
  advanceEnemyCompanies(b,v)
  assert.equal(companies[1].battles[0].won,false)
  assert.equal(files[1].history.at(-1)?.event,'sighted')
})
