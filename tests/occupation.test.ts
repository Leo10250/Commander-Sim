import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { CampaignSave } from '../src/game/campaignSave'
import { beginCounter } from '../src/game/counterattack'
import { defaultPlan, machine, type Scenario } from '../src/game/content'
import { deployTrial } from '../src/game/warTrial'
import { pack, unpackSolo } from '../src/game/wire'
import { WatchTarget } from '../src/view/watchTarget'

const scenario=():Scenario=>({growth:true,adventure:true,opening:true,plans:[defaultPlan(),defaultPlan()],seed:351})
function field(g:Battle){
  const b=g.basin!,j=b.journey!,l=j.legion.view!,s=j.conquest!.rival!.siege!,army=j.banners!
  const c=l.companies![0],town=b.frontier!.towns[s.target!],site=b.sites[town.site]
  const advance=(seconds:number,until:()=>boolean)=>{
    for(let i=0;i<seconds*60&&!until();i++){
      g.advance(true)
      g.fx.length=0
      assert.equal(g.heroes[0].hurt,0,'the checkpoint should allow uninterrupted observation')
    }
    assert.ok(until())
  }
  return {g,b,j,l,s,c,site,army,advance,frame:()=>unpackSolo(pack(g))}
}

function start(){
  const config=scenario(),g=new Battle(40,1,config,true),save=new CampaignSave(g,config,'price')
  deployTrial(g,'price')
  const a=field(g),{s,army,c,advance,b,j}=a
  assert.ok(army.order({action:'siege',town:s.target!,wait:false}))
  advance(8,()=>!!j.conquest!.rival!.initiative!.officer)
  const rival=j.conquest!.rival!.initiative!.officer!
  advance(22,()=>!!s.occupation)
  const o=s.occupation!
  assert.equal(c.captain?.name,'Cedric')
  assert.equal(o.survivors,c.members.filter(m=>!machine(b.units(0)[m.slot].kind)).length)
  assert.equal(o.counter?.serial,rival.serial)
  assert.equal(o.counter?.name,'Rurik')
  assert.equal(o.counter?.phase,'muster')
  advance(15,()=>!!o.relief)
  assert.ok(b.frontier!.towns[o.home].population>=8)
  assert.equal(o.joined,0)
  assert.equal(b.buildings.find(p=>p.serial===o.fort)?.hp,0)
  return {...a,save,o}
}

test('the relief march survives a save, joins the second generation at the flag and helps hold the town',async()=>{
  const before=start()
  const column=before.o.relief!
  assert.ok(column.ranks.every(a=>!before.c.members.some(m=>m.serial===a.serial)))
  const {save}=await CampaignSave.read(await before.save.write({intel:{},feed:{}}))
  const {advance,s,frame,c,b,site,l,j}=field(save.battle),o=s.occupation!
  const watch=WatchTarget.standard(frame(),c.color)!
  watch.followRelief=true
  watch.update(frame())
  assert.equal(watch.group,column.group)
  assert.ok(column.ranks.some(a=>a.slot===watch.slot))
  advance(40,()=>!!o.repaired)
  watch.update(frame())
  assert.equal(watch.name,'Cedric')
  assert.equal(watch.group,o.group)
  assert.equal(o.joined,o.sent)
  assert.ok(o.joined>0)
  const arrival=j.reports.find(e=>e.kind==='occupation'&&e.event==='arrived')
  assert.ok(arrival?.kind==='occupation')
  assert.equal(arrival.left,o.survivors+o.joined)
  assert.ok(column.ranks.every(a=>c.members.some(m=>m.serial===a.serial&&m.generation===2)))
  assert.ok(b.buildings.find(p=>p.serial===o.fort)!.hp>0)
  advance(50,()=>o.counter?.phase==='battle')
  assert.equal(o.counter?.serial,b.units(1)[o.counter!.slot].serial)
  advance(25,()=>!!o.outcome)
  assert.equal(o.outcome,'held')
  assert.equal(site.owner,0)
  assert.equal(c.honours.at(-1)?.battle,'defense')
  assert.equal(c.honours.at(-1)?.captain,'Cedric')
  assert.ok(l.memorials?.some(m=>m.fallen.some(a=>a.name==='Noll')&&m.victory==='capture'))
  assert.notEqual(b.teams[0].squads[o.group-1]?.ordered,o.ordered)
  assert.notEqual(b.teams[1].squads[o.counter!.group-1]?.ordered,o.counter!.ordered)
})

test('recalling the Guard releases both detachments but does not cancel the rival attack',()=>{
  const {s,o,army,advance,b,site,j}=start()
  const column=o.relief!
  assert.ok(!army.order({action:'recallGuard',at:o.at-1}))
  assert.ok(army.order({action:'recallGuard',at:o.at}))
  assert.ok(!army.order({action:'recallGuard',at:o.at}))
  assert.notEqual(b.teams[0].squads[column.group-1]?.ordered,column.ordered)
  assert.notEqual(b.teams[0].squads[o.group-1]?.ordered,o.ordered)
  assert.equal(o.counter?.phase,'muster')
  advance(100,()=>o.counter?.phase==='battle')
  assert.ok(j.reports.some(e=>e.kind==='occupation'&&e.event==='attack'&&e.town===o.town))
  advance(100,()=>!!s.occupation?.outcome)
  assert.equal(o.joined,0)
  // Other troops can win this fight after the formal garrison leaves.
  assert.ok(o.outcome==='held'||o.outcome==='lost')
  assert.equal(site.owner,o.outcome==='lost'?1:0)
})

test('an intercepted column cannot heal, rebuild or add phantom members to the roll',()=>{
  const {g,b,o,c,advance}=start()
  const before=c.joined
  for(const m of o.relief!.ranks){
    const u=b.units(0)[m.slot]
    assert.equal(u.serial,m.serial)
    g.fallen(Object.assign(u,{hp:0}))
  }
  advance(2,()=>!!o.cut)
  assert.equal(o.delivered,undefined)
  assert.equal(o.work,0)
  assert.equal(o.joined,0)
  assert.equal(c.joined,before)
})

test('a rival without provisions cannot requisition a counterattack',()=>{
  const g=new Battle(40,1,scenario(),true)
  deployTrial(g,'price')
  const {b,j,s,advance}=field(g),v=j.conquest!.rival!
  advance(8,()=>!!v.initiative!.officer)
  const groups=b.units(1).map(u=>u.group)
  v.food=0
  assert.equal(beginCounter(b,v,s.target!),undefined)
  assert.deepEqual(b.units(1).map(u=>u.group),groups)
})
