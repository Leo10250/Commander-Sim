import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { CampaignSave } from '../src/game/campaignSave'
import { advanceSiege } from '../src/game/captainSiege'
import { defaultPlan, type Scenario } from '../src/game/content'
import { sendFieldOrder } from '../src/game/fieldCommand'
import { fieldForce } from '../src/game/fieldRoles'
import { dist2, neutral } from '../src/game/model'
import { deployTrial } from '../src/game/warTrial'
import { pack, unpackSolo } from '../src/game/wire'

const scenario=():Scenario=>({growth:true,adventure:true,opening:true,plans:[defaultPlan(),defaultPlan()],seed:351})

function start(trial:'standard'|'diversion'='diversion'){
  const config=scenario(),g=new Battle(40,1,config,true)
  const save=new CampaignSave(g,config,trial)
  deployTrial(g,trial)
  return {save,...field(g)}
}

test('Cedric recovers Noll’s banner after loading during the handoff and leads the original troops to victory',async()=>{
  const {g,b,s,order,advance,save}=start('standard')
  const officer=s.lieutenant!
  assert.equal(officer.name,'Cedric')
  assert.equal(officer.role,'shield')
  assert.equal(s.name,'Noll')
  assert.ok(order())
  const d=s.active!
  assert.ok(d.ranks.some(m=>m.slot===officer.slot&&m.serial===officer.serial))
  advance(36)
  g.input(0,{...neutral(),dy:1,aim:Math.PI/2})
  advance(90)
  g.input(0,{...neutral(),order:'charge',aim:Math.PI/2,held:1})
  advance(114*6)
  g.input(0,{...neutral(),order:'follow',aim:-Math.PI/3,held:1})
  advance(14*60,()=>d.handoff!==undefined)
  assert.equal(s.last!.event,'rally')
  assert.ok(b.journey!.legion.view!.fallen)
  assert.equal(b.units(0)[d.slot].hp,0)
  const {save:loaded}=await CampaignSave.read(await save.write({intel:{},feed:{}}))
  const after=field(loaded.battle),siege=after.s.active!,banner=after.j.legion.view!
  assert.deepEqual(siege,d)
  const q=after.b.teams[0].squads[d.group-1]!
  after.advance(216,()=>!!siege.predecessor)
  assert.equal(banner.captain,officer.slot)
  assert.equal(siege.serial,officer.serial)
  assert.equal(banner.name,'Cedric')
  assert.equal(siege.predecessor,'Noll')
  assert.deepEqual(banner.previous,['Noll'])
  assert.equal(q.captain,officer.slot)
  assert.equal(q.ordered,d.ordered)
  assert.deepEqual(siege.ranks,d.ranks)
  assert.ok(after.j.legion.knows(after.b.units(0)[officer.slot],'mountain'))
  assert.ok(banner.story.some(e=>e.kind==='heir'&&e.mentor==='Noll'&&e.name==='Cedric'&&e.town===siege.town))
  after.advance(12*60,()=>!after.s.active)
  assert.equal(after.s.last!.name,'Cedric')
  assert.equal(after.s.last!.event,'taken')
  assert.equal(after.site.owner,0)
  assert.equal(after.source.held,false)
  assert.ok(after.j.reports.every(e=>e.kind!=='captainSiege'||e.event!=='fallen'))
})

test('a recalled detachment or a replacement in the lieutenant slot cannot inherit a siege',()=>{
  for(const recall of [true,false]){
    const {g,b,s,order,advance,army}=start('standard')
    assert.ok(order(false))
    const d=s.active!,deputy=d.lieutenant!
    g.fallen(Object.assign(b.units(0)[d.slot],{hp:0}))
    advance(18,()=>d.handoff!==undefined)
    if(recall)assert.ok(army.order({action:'recallSiege'}))
    else b.units(0)[deputy.slot].serial++
    advance(165)
    assert.equal(s.active,undefined)
    assert.equal(s.last!.event,recall?'recalled':'fallen')
    assert.ok(!b.journey!.legion.view!.story.some(e=>e.mentor))
    assert.equal(b.teams[0].squads[d.group-1],null)
  }
})

test('a badly depleted force gets a fighting retreat under Cedric, not a fresh set of soldiers',()=>{
  const {g,b,s,order,advance,site}=start('standard')
  assert.ok(order(false))
  const d=s.active!,ranks=d.ranks.filter(m=>m.slot!==d.lieutenant!.slot)
  for(const m of ranks.slice(0,19))g.fallen(Object.assign(b.units(0)[m.slot],{hp:0}))
  advance(216,()=>!!d.predecessor)
  assert.equal(d.name,'Cedric')
  assert.equal(d.decision,'withdraw')
  assert.equal(d.left,7)
  advance(13*60,()=>!s.active)
  assert.equal(s.last!.event,'withdraw')
  assert.equal(s.last!.predecessor,'Noll')
  assert.equal(site.owner,1)
})

function field(g:Battle){
  const b=g.basin!,j=b.journey!,v=j.conquest!.rival!,s=v.siege!,army=j.banners!
  const west=b.frontier!.towns[s.target!],site=b.sites[west.site]
  const source=v.sources.find(m=>m.town===west.id)!
  const relief=()=>v.initiative!.active.find(r=>r.side===1&&r.home===west.id)
  const order=(wait=true)=>army.order({action:'siege',town:west.id,wait})
  const advance=(ticks:number,done?:()=>boolean)=>{
    for(let i=0;i<ticks&&!done?.();i++){g.advance(true);g.fx.length=0}
    if(done)assert.ok(done(),JSON.stringify({tick:g.tick,siege:s.last,relief:relief()?.phase,owner:site.owner}))
  }
  return {g,b,j,v,s,army,west,site,source,relief,order,advance}
}

test('Noll waits for a sighting at Sunder, then takes Westforge and cuts its supply after a save',async()=>{
  const {g,b,s,west,source,relief,order,advance,save}=start()
  assert.ok(source.held&&source.secure&&source.iron&&source.people)
  assert.ok(order())
  const d=s.active!
  assert.equal(d.name,'Noll')
  g.input(0,{...neutral(),dy:1,aim:Math.PI/2})
  advance(90)
  g.input(0,{...neutral(),order:'charge',aim:Math.PI/2})
  // The real column has left the forge. Nobody on our side has seen it.
  advance(9*60,()=>{
    const r=relief()
    return !!r&&dist2(r.point,west)>800**2
  })
  const r=relief()!
  assert.equal(r.name,'Rurik')
  assert.equal(r.town,s.diversion)
  assert.equal(r.seen,undefined)
  assert.equal(d.phase,'waiting')
  assert.ok(r.ranks.every(m=>b.units(1)[m.slot].group===r.group))
  advance(12*60,()=>d.phase==='march')
  assert.ok(r.lastSeen&&dist2(r.lastSeen,west)>800**2)
  assert.equal(d.rival,r.name)
  assert.equal(d.diversion,s.diversion)
  const q=b.teams[0].squads[d.group-1]!
  assert.equal(q.mission,'attack')
  assert.equal(q.site,west.site)

  const {save:loaded}=await CampaignSave.read(await save.write({intel:{},feed:{}}))
  const next=field(loaded.battle)
  assert.deepEqual(next.s.active,d)
  assert.deepEqual(next.relief(),r)
  next.advance(23*60,()=>next.s.active?.phase==='capture')
  assert.equal(next.site.owner,1)
  assert.equal(next.site.raising,0)
  assert.ok(next.site.progress>0&&next.site.progress<1)
  assert.ok(d.ranks.some(m=>dist2(next.b.units(0)[m.slot],next.site)<280**2))
  next.advance(12*60,()=>!next.s.active)
  const result=next.s.last!
  assert.equal(result.event,'taken')
  assert.equal(result.rival,'Rurik')
  assert.equal(result.defender,undefined)
  assert.ok(!result.assisted&&dist2(next.g.heroes[0],next.site)>1000**2)
  assert.equal(next.site.owner,0)
  assert.equal(next.west.owner,0)
  assert.ok(!next.source.held&&!next.source.secure)
  assert.equal(next.source.people,0)
  assert.ok(next.j.reports.some(e=>e.kind==='rivalSupply'&&e.town===west.id&&!e.held))
  const survivors=d.ranks.filter(m=>{
    const u=next.b.units(0)[m.slot]
    return u.hp&&u.serial===m.serial
  })
  assert.equal(result.left,survivors.length)
  assert.ok(survivors.length>0&&survivors.every(m=>!next.b.units(0)[m.slot].group))
})

test('an immediate assault meets the watch and the captain leads the survivors out before reporting',()=>{
  const {b,s,j,source,site,order,advance}=start()
  assert.ok(order(false))
  assert.equal(s.active?.phase,'march')
  const d=s.active!,captain=b.units(0)[d.slot]
  advance(12*60,()=>d.phase==='retreat')
  assert.ok(j.reports.some(e=>e.kind==='captainSiege'&&e.event==='retreat'))
  assert.equal(captain.group,d.group)
  assert.ok(dist2(captain,site)<350**2)
  advance(14*60,()=>!s.active)
  assert.equal(s.last?.event,'withdraw')
  assert.equal(s.last?.defender,'Rurik')
  assert.ok(dist2(captain,site)>700**2)
  assert.equal(captain.group,0)
  const alive=()=>d.ranks.filter(m=>b.units(0)[m.slot].serial===m.serial&&b.units(0)[m.slot].hp).length
  assert.equal(s.last!.left,alive())
  advance(10*60)
  assert.ok(captain.hp&&captain.serial===d.serial)
  assert.equal(s.last!.left,alive())
  assert.equal(site.owner,1)
  assert.ok(source.held)
})

test('the waiting soldiers stay separate from whole-army orders until explicitly sent or recalled',()=>{
  const {g,b,s,army,order,advance}=start()
  const staged=s.staged!
  const separate=()=>{
    const main=new Set(fieldForce(unpackSolo(pack(g))))
    assert.ok(main.size>0&&staged.ranks.every(m=>!main.has(m.slot)))
    for(const {slot,serial} of staged.ranks){
      const u=b.units(0)[slot]
      assert.equal(u.serial,serial)
      assert.equal(u.group,staged.group)
      assert.ok(!army.homeSlots.includes(slot)&&!u.duty)
    }
  }
  separate()
  assert.ok(order())
  assert.equal(order(),false)
  assert.equal(s.active!.sent,staged.ranks.length)
  // A stale selection may include the detachment even after it was split.
  for(const tactic of ['hold','follow','charge'] as const){
    assert.equal(army.tactics.issue({tactic,whole:true,slots:b.units(0).map(u=>u.slot)}),'tactic')
    separate()
  }
  assert.ok(order(false))
  assert.equal(s.active?.phase,'march')
  assert.equal(order(false),false)
  advance(35)
  const units=staged.ranks.map(m=>b.units(0)[m.slot])
  const positions=units.map(({x,y})=>({x,y}))
  assert.ok(army.order({action:'recallSiege'}))
  assert.equal(s.last?.event,'recalled')
  assert.ok(units.every((u,i)=>!u.group&&dist2(u,positions[i])===0))
  assert.equal(army.order({action:'recallSiege'}),false)
})

test('a newer map order takes priority over a planned siege',()=>{
  const {b,v,s,order}=start()
  assert.ok(order())
  const slots=s.active!.ranks.map(m=>m.slot)
  const hold={mission:'guard' as const,x:2150,y:4300,site:-1,post:-1}
  const group=sendFieldOrder(b,0,slots,hold)
  assert.ok(typeof group==='number'&&group>0)
  advanceSiege(b,v)
  assert.equal(s.last?.event,'overridden')
  assert.equal(s.active,undefined)
  assert.equal(b.teams[0].squads[group-1]!.x,hold.x)
  assert.ok(slots.every(slot=>b.units(0)[slot].group===group))
})

test('a captain in a normal campaign can lead a raid or a siege while posted and held soldiers stay behind',()=>{
  const g=new Battle(40,1,scenario(),true)
  deployTrial(g,'captains')
  const b=g.basin!,j=b.journey!,army=j.banners!,v=j.conquest!.rival!,cart=v.convoys![0]
  const held=b.units(0)[v.stagedRaid!.ranks[1].slot]
  assert.ok(army.order({action:'recallRaid'}))
  delete v.trial
  delete v.captainTrial
  delete v.raidTrial
  army.tactics.holdAt(held,held)
  const watch=new Set(army.homeSlots)
  advanceSiege(b,v)
  const siege=()=>army.order({action:'siege',town:cart.from,wait:true})
  const raid=()=>army.order({action:'raid',wagon:cart.id,standing:false})
  assert.ok(siege())
  const d=v.siege!.active!
  assert.ok(d.ranks.every(m=>m.slot!==held.slot&&!watch.has(m.slot)))
  assert.equal(raid(),false)
  assert.ok(army.order({action:'recallSiege'}))
  assert.equal(army.tactics.directive(held),'hold')
  assert.ok(raid())
  assert.equal(siege(),false)
})
