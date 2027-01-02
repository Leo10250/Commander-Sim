import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { CampaignSave } from '../src/game/campaignSave'
import { defaultPlan, machine, type Scenario } from '../src/game/content'
import { memorialId, memorialSite, rankName, remember, townMemorials } from '../src/game/memorial'
import { neutral } from '../src/game/model'
import { deployTrial } from '../src/game/warTrial'
import { pack, unpackSolo } from '../src/game/wire'

function start(){
  const scenario:Scenario={growth:true,adventure:true,opening:true,plans:[defaultPlan(),defaultPlan()],seed:351}
  const g=new Battle(40,1,scenario,true)
  const save=new CampaignSave(g,scenario,'remembrance')
  deployTrial(g,'remembrance')
  return {save,...field(g)}
}

function field(g:Battle){
  const b=g.basin!,j=b.journey!,l=j.legion.view!,s=j.conquest!.rival!.siege!,army=j.banners!
  const [guard,hunters]=l.companies!,units=b.units(0),ash=b.frontier!.towns[guard.home]
  const step=(frames:number,until=()=>false)=>{
    for(let i=0;i<frames&&!until();i++){g.advance(true);g.fx.length=0}
  }
  return {g,b,j,l,s,army,guard,hunters,units,ash,step}
}

test('the siege sends the actual roll home, survives a mid-battle save and remembers an ordinary soldier',async()=>{
  const {l,s,army,guard,units,step,save}=start()
  const original=guard.members.filter(m=>!machine(units[m.slot].kind))
  assert.equal(original.length,23)
  assert.ok(army.order({action:'siege',town:s.target!,wait:false}))
  step(18*60,()=>s.active?.handoff!==undefined)
  assert.equal(s.last?.event,'rally')
  assert.equal(townMemorials(l,guard.home).length,0)
  const {save:resumed}=await CampaignSave.read(await save.write({intel:{},feed:{}}))
  const a=field(resumed.battle)
  a.step(6*60,()=>!!townMemorials(a.l,a.ash.id).length)
  const [stone]=townMemorials(a.l,a.ash.id)
  assert.equal(stone.fallen[0].name,'Noll')
  assert.equal(stone.successor,'Cedric')
  assert.equal(stone.victory,'capture')
  assert.equal(stone.town,s.target)
  assert.ok(a.ash.life!.residents.some(r=>r.name===stone.witness?.name))
  assert.equal(townMemorials(a.l,a.hunters.home).length,0)
  const dead=original.filter(m=>!a.guard.members.some(r=>r.serial===m.serial))
  assert.deepEqual(new Set(stone.fallen.map(r=>r.serial)),new Set(dead.map(m=>m.serial)))
  assert.deepEqual(new Set(stone.fallen.map(r=>r.name)),new Set(dead.map(m=>m.name)))
  assert.equal(stone.survivors+dead.length,original.length)
  const friend=stone.fallen.find(r=>!r.captain)!
  assert.equal(friend.name,rankName(friend.serial))
  const key=memorialId(stone)
  assert.equal(remember(a.b,key,friend.serial),false)
  a.g.input(0,{...neutral(),dy:-1,aim:-Math.PI/2})
  a.step(7*60,()=>remember(a.b,key,friend.serial))
  a.g.input(0,neutral())
  assert.equal(stone.honored,friend.serial)
  assert.equal(remember(a.b,key,stone.fallen[0].serial),false)
  assert.equal(a.j.reports.filter(r=>r.kind==='memorial'&&r.event==='remembered').length,1)
  const {save:again}=await CampaignSave.read(await resumed.write({intel:{},feed:{}}))
  const frame=unpackSolo(pack(again.battle))
  assert.deepEqual(townMemorials(frame.basin!.journey!.standard,a.ash.id),[stone])
})

test('safe return, a destroyed ram and a rescued soldier do not create graves',()=>{
  const {b,l,j,guard,units,step,g}=start()
  const ram=guard.members.map(m=>units[m.slot]).find(u=>u.kind==='ram')!
  g.fallen(Object.assign(ram,{hp:0}))
  assert.equal(l.memorials?.length??0,0)
  const u=units[guard.members[1].slot]
  g.fallen(Object.assign(u,{hp:0}))
  assert.equal(l.memorials?.length,1)
  u.hp=50
  j.legion.enlist(u,b.frontier!.towns[guard.home])
  step(420)
  assert.equal(townMemorials(l,guard.home).length,0)
  assert.equal(j.reports.some(r=>r.kind==='memorial'),false)
})

test('different home towns remember their own field casualties, unaffected by another life in a reused slot',()=>{
  const {b,l,hunters,guard,g,units,j,step,ash}=start()
  const a=units[guard.members[2].slot],h=units[hunters.members[3].slot],serial=h.serial
  g.fallen(Object.assign(a,{hp:0}))
  g.fallen(Object.assign(h,{hp:0}))
  h.serial++
  h.hp=15
  j.legion.enlist(h,b.frontier!.towns[hunters.home])
  step(390)
  const [stone]=townMemorials(l,hunters.home)
  assert.equal(stone.fallen.length,1)
  assert.equal(stone.fallen[0].serial,serial)
  assert.equal(stone.fallen[0].captain,false)
  const [other]=townMemorials(l,ash.id)
  assert.equal(other.fallen.length,1)
  assert.equal(other.fallen[0].serial,a.serial)
  assert.ok(!other.fallen.some(r=>r.name==='Noll'))
  Object.assign(g.heroes[0],memorialSite(ash))
  assert.equal(remember(b,memorialId(other),serial),false)
  assert.equal(remember(b,memorialId(other),a.serial),true)
  assert.equal(stone.visited,undefined)
})
