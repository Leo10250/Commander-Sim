import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { CampaignSave } from '../src/game/campaignSave'
import { defaultPlan, type Scenario } from '../src/game/content'
import { sendFieldOrder } from '../src/game/fieldCommand'
import { fieldForce } from '../src/game/fieldRoles'
import { neutral } from '../src/game/model'
import { proposeOffensive, type OffensiveOrder } from '../src/game/offensive'
import { deployTrial } from '../src/game/warTrial'
import { pack, unpackSolo } from '../src/game/wire'

function scene(g:Battle){
  const b=g.basin!,j=b.journey!,v=j.conquest!.rival!,army=j.banners!,o=v.offensive!
  const main=b.frontier!.towns[o.main],hero=g.heroes[0]
  const order=(plan:OffensiveOrder['plan'])=>army.order({action:'offensive',main:o.main,flank:o.flank,plan})
  const step=(ticks:number,until=()=>false)=>{
    for(let i=0;i<ticks&&!until();i++){g.advance(true);g.fx.length=0}
  }
  return {g,b,j,v,o,army,order,step,main,hero,view:()=>unpackSolo(pack(g))}
}
function start(){
  const config:Scenario={growth:true,adventure:true,opening:true,plans:[defaultPlan(),defaultPlan()],seed:351}
  const g=new Battle(40,1,config,true),save=new CampaignSave(g,config,'offensive')
  deployTrial(g,'offensive')
  return {...scene(g),save}
}

test('a saved offensive keeps both captains separate from main orders and lets Iris change course',async()=>{
  const a=start()
  assert.ok(a.o.mainCount>=100)
  assert.equal(a.o.lead,'Noll')
  assert.equal(a.o.support,'Iris')
  assert.ok(a.order('screen'))
  a.step(60)
  assert.equal(a.j.operation!.reserve,undefined,'the rival has no eyes on the advance yet')
  const {save}=await CampaignSave.read(await a.save.write({intel:{},feed:{}}))
  const {o,j,v,b,order,step,view,army}=scene(save.battle)
  const wing=j.operation!.wing,siege=v.siege!.active!,units=b.units(0)
  assert.equal(o.plan,'screen')
  const f=view(),slots=fieldForce(f)
  assert.ok(!('operation' in f.basin!.journey!))
  assert.ok(slots.length>=100)
  for(const column of [wing,siege])assert.ok(column.ranks.every(m=>!slots.includes(m.slot)))
  army.tactics.issue({tactic:'charge',whole:true,slots:units.map(u=>u.slot)})
  step(6)
  for(const column of [wing,siege])assert.ok(column.ranks.every(m=>units[m.slot].group===column.group))
  assert.ok(order('reinforce'))
  assert.equal(o.screening,false)
  assert.equal(j.operation!.wing.ordered,wing.ordered)
  assert.equal(v.siege!.active?.ordered,siege.ordered)
  assert.ok(order('cancel'))
  assert.equal(o.result,'cancelled')
  assert.equal(v.siege!.active,undefined)
  assert.ok([...wing.ranks,...siege.ranks].every(m=>!units[m.slot].group))
})

test('two attacks draw one paid reserve to the first exposed front and give the screen a physical fight',()=>{
  const {v,b,j,o,hero,main,order,step,g,army}=start()
  const ranks=b.units(1).filter(u=>u.hp&&u.group===1).map(u=>u.serial),food=v.food
  assert.equal(ranks.length,30)
  assert.ok(order('screen'))
  const aim=Math.atan2(main.y-hero.y,main.x-hero.x)
  g.input(0,{...neutral(),dx:Math.cos(aim),dy:Math.sin(aim),aim})
  step(5*60,()=>!!j.operation?.reserve)
  const r=j.operation!.reserve!
  assert.equal(r.town,main.id)
  assert.deepEqual(r.ranks.map(m=>m.serial),ranks)
  assert.equal(v.food,food-Math.ceil(ranks.length/8))
  assert.equal(o.relief,undefined,'no report through fog')
  g.input(0,neutral())
  army.tactics.issue({tactic:'charge',whole:true,slots:b.units(0).map(u=>u.slot)})
  step(17*60,()=>o.relief==='blocked')
  assert.equal(o.relief,'blocked')
  assert.ok(o.engagedSeconds)
  assert.equal(o.interceptedBy,'Iris')
  assert.equal(o.reliefTown,main.id)
  assert.ok(v.siege!.active)
  assert.ok(order('cancel'))
  step(12)
  assert.equal(b.teams[1].squads[r.group-1]?.ordered,r.ordered,'calling off the attack cannot recall enemy soldiers')
  // Ordinary campaigns can close the debrief while the rival is still marching.
  delete o.trial
  assert.ok(order('cancel'))
  step(60)
  assert.equal(v.offensive,undefined)
  assert.equal(j.operation?.reserve?.ordered,r.ordered)
  assert.equal(b.teams[1].squads[r.group-1]?.ordered,r.ordered)
})

test('waiting at the main front draws relief north and a direct map order overrides only its recipients',()=>{
  const {b,j,o,order,step,v,hero}=start()
  assert.ok(order('screen'))
  const d=j.operation!.wing
  // Let Noll expose the north first. An earlier direct order back to
  // the hero takes Iris through Sunder and alerts the southern garrison.
  step(20*60,()=>!!j.operation?.reserve)
  assert.equal(j.operation!.reserve!.town,o.flank)
  const id=sendFieldOrder(b,0,d.ranks.map(m=>m.slot),{x:hero.x,y:hero.y,mission:'guard',site:-1,post:-1})
  assert.equal(id,d.group)
  step(12)
  assert.equal(o.wing,'overridden')
  assert.equal(order('reinforce'),false)
  assert.ok(v.siege?.active)
  assert.ok(order('cancel'))
  assert.equal(b.teams[0].squads[d.group-1]?.x,hero.x)
})

test('ordinary campaigns require two known rival flags, two free squads and eligible companies',()=>{
  const {b,v,j,army}=start()
  delete v.trial
  delete v.siege!.trial
  delete v.siege!.brothers
  const flags=v.sources.filter(t=>t.held)
  for(const f of flags)f.known=f.town===v.siege!.target
  proposeOffensive(b,v)
  assert.equal(v.offensive,undefined)
  for(const f of flags)f.known=true
  proposeOffensive(b,v)
  const o=j.conquest!.rival!.offensive!
  const send=()=>army.order({action:'offensive',main:o.main,flank:o.flank,plan:'reinforce'})
  const squads=b.teams[0].squads
  const occupied=b.teams[1].squads[0]!
  for(let i=1;i<squads.length;i++)squads[i]=occupied
  assert.equal(send(),false)
  assert.equal(v.siege!.active,undefined)
  squads.fill(null)
  assert.ok(send())
  assert.equal(o.phase,'active')
})
