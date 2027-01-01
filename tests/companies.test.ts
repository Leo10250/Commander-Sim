import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { CampaignSave } from '../src/game/campaignSave'
import { companyOf, companyVictory } from '../src/game/companies'
import { defaultPlan, type Scenario } from '../src/game/content'
import { fieldForce } from '../src/game/fieldRoles'
import { deployTrial } from '../src/game/warTrial'
import { pack, unpackSolo } from '../src/game/wire'

function start(mode:'brothers'|'westforge'='brothers'){
  const config:Scenario={growth:true,adventure:true,opening:true,plans:[defaultPlan(),defaultPlan()],seed:351}
  const g=new Battle(40,1,config,true)
  const save=new CampaignSave(g,config,mode)
  deployTrial(g,mode)
  return {save,...field(g)}
}

function field(g:Battle){
  const b=g.basin!,j=b.journey!,v=j.conquest!.rival!,army=j.banners!,units=b.units(0)
  function step(ticks:number,stop=()=>false){
    for(let i=0;i<ticks&&!stop();i++){g.advance(true);g.fx.length=0}
  }
  return {g,b,j,v,army,units,step}
}

test('sending the Guard leaves the Hunters available and retains the original company across a saved handoff',async()=>{
  const {g,j,v,army,save,step}=start()
  const siege=v.siege!,[guard,hunters]=j.legion.view!.companies!
  assert.equal(siege.lieutenant?.name,'Cedric')
  assert.deepEqual(hunters.lineage.map(t=>t.name),['Rowan','Iris'])
  assert.equal(guard.members.length,26)
  const before=guard.members.map(m=>m.serial)
  assert.ok(army.order({action:'siege',town:siege.target!,wait:false}))
  const frame=unpackSolo(pack(g))
  const available=fieldForce(frame)
  assert.ok(hunters.members.every(m=>available.includes(m.slot)))
  assert.ok(guard.members.every(m=>!available.includes(m.slot)))
  assert.equal(frame.basin!.journey!.standard!.companies![0].color,guard.color)
  step(20*60,()=>siege.active?.handoff!==undefined)
  assert.equal(siege.last?.event,'rally')
  const {save:loaded}=await CampaignSave.read(await save.write({intel:{},feed:{}}))
  const after=field(loaded.battle),l=after.j.legion.view!
  const [company,other]=l.companies!
  assert.deepEqual(company,guard)
  after.step(10*60,()=>!after.v.siege!.active)
  assert.equal(after.v.siege!.last?.event,'taken')
  assert.equal(company.color,guard.color)
  assert.equal(company.captain?.name,'Cedric')
  assert.deepEqual(company.lineage.map(t=>t.name),['Noll','Cedric'])
  assert.ok(company.members.every(m=>before.includes(m.serial)&&m.generation===1))
  assert.equal(company.members.length+company.lost,26)
  assert.equal(company.victories,2)
  assert.equal(company.honours.at(-1)?.battle,'capture')
  assert.notEqual(company.honours.at(-1)?.captain,'Noll')
  assert.deepEqual(other,hunters)
  const {save:home}=await CampaignSave.read(await loaded.write({intel:{},feed:{}}))
  assert.deepEqual(home.battle.basin!.journey!.legion.view!.companies,l.companies)
})

test('the Hunters pass their own colours to a nearby survivor without borrowing a Guard or a recycled slot',()=>{
  const {g,j,units,step}=start()
  const l=j.legion.view!,[guard,hunters]=l.companies!
  const [iris,veteran,replacement]=hunters.members.map(m=>units[m.slot])
  const veteranName=hunters.members[1].name
  assert.ok(veteranName)
  assert.equal(j.legion.deputy([iris]),undefined)
  veteran.merit=20
  replacement.merit=50
  replacement.serial++
  g.fallen(Object.assign(iris,{hp:0}))
  assert.ok(hunters.fallen)
  step(160)
  assert.equal(hunters.captain?.slot,veteran.slot)
  assert.equal(hunters.captain?.name,veteranName)
  assert.equal(hunters.lineage.length,3)
  assert.equal(hunters.victories,1)
  assert.ok(j.legion.knows(veteran,'sky'))
  assert.equal(companyOf(l,replacement),undefined)
  assert.equal(guard.captain?.name,'Noll')
  assert.equal(l.captain,guard.captain?.slot)
  assert.equal(j.reports.filter(e=>e.kind==='company'&&e.event==='inherited').length,1)
})

test('campaign companies grow from veterans and a local victory, then accept a new life from home',()=>{
  const {b,j,v,units,step}=start('westforge')
  // Use the existing large field army without its trial exemption.
  v.trial=false
  const leader=units[7]
  j.legion.feat(leader,'giant')
  const l=j.legion.view!
  step(60)
  assert.ok(!l.companies?.length)
  units[9].merit=8
  step(60)
  const first=l.companies![0]
  assert.ok(first.primary)
  const veteran=units.find(u=>u.hp&&u.slot>15&&u.kind==='archer'&&!companyOf(l,u))!
  veteran.merit=7
  step(60)
  assert.equal(l.companies!.length,1)
  companyVictory(b,'convoy',0,leader)
  step(60)
  const next=l.companies![1]
  assert.equal(next.captain?.slot,veteran.slot)
  assert.notEqual(first.color,next.color)
  assert.equal(next.victories,0)
  assert.equal(j.legion.deputy([veteran]),undefined)
  const recruit=units.find(u=>u.hp&&u.slot>15&&!companyOf(l,u)&&u.kind==='shield')!
  const fallen=units[first.members.at(-1)!.slot]
  const size=first.members.length,losses=first.lost
  b.game.fallen(Object.assign(fallen,{hp:0}))
  j.legion.enlist(recruit,b.frontier!.towns[first.home])
  Object.assign(recruit,{x:leader.x,y:leader.y})
  step(60)
  assert.equal(companyOf(l,recruit),first)
  assert.equal(first.members.length,size)
  assert.equal(first.lost,losses+1)
  assert.equal(first.joined,first.members.length+first.lost)
  assert.ok(j.legion.knows(recruit,first.drill))
})
