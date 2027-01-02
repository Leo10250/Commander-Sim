import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { CampaignSave } from '../src/game/campaignSave'
import { defaultPlan, type Scenario } from '../src/game/content'
import { dist2 } from '../src/game/model'
import { watchPlan } from '../src/game/rivalry'
import { watchSuccessor } from '../src/game/rivalRelief'
import { deployTrial } from '../src/game/warTrial'

function attack(moment:1|5|'depleted'){
  const config:Scenario={growth:true,adventure:true,opening:true,plans:[defaultPlan(),defaultPlan()],seed:351}
  const g=new Battle(40,1,config,true)
  const save=new CampaignSave(g,config,'rurik')
  deployTrial(g,'rurik')
  const b=g.basin!,j=b.journey!,v=j.conquest!.rival!,a=v.initiative!,cart=v.convoys![0]
  assert.ok(j.banners!.order({action:'raid',wagon:cart.id,standing:false,bend:'crossing'}))
  const step=(ticks:number)=>{for(let i=0;i<ticks;i++){g.advance(true);g.fx.length=0}}
  if(moment==='depleted'){
    // Strike at the same tactical moment even when the road approach
    // changes. Rurik must still be fighting when he loses half the watch.
    for(let i=0;i<14*60;i++){
      const guard=a.active.find(r=>r.side===1)
      if(guard&&guard.left<guard.sent*.5)break
      step(1)
    }
  }else step(60*moment)
  const r=a.active.find(r=>r.side===1)!,q=b.teams[1].squads[r.group-1]!,roster=b.units(1)
  const leader=roster[r.slot]
  assert.equal(r.name,'Rurik')
  assert.equal(r.lesson,'picket')
  const fall=()=>{g.fallen(Object.assign(leader,{hp:0}));step(12)}
  return {a,b,j,r,q,leader,roster,cart,save,fall}
}

test('a veteran takes the watch to the wagon without inheriting Rurik’s personal feud',async()=>{
  const {a,b,r,q,leader,roster,cart,save,fall}=attack(5)
  assert.ok(b.survey[0].live(leader))
  const veterans=r.ranks.filter(m=>roster[m.slot].merit||(roster[m.slot].actionAt??-1)>=r.ordered)
  fall()
  assert.equal(r.name,'Edda')
  assert.ok(veterans.some(m=>m.slot===r.slot&&m.serial===r.serial))
  assert.ok(r.slot!==leader.slot&&r.phase!=='return')
  assert.equal(q.captain,r.slot)
  assert.equal(q.ordered,r.ordered)
  assert.equal(roster[r.slot].group,r.group)
  assert.ok(dist2(q,cart)<20**2)
  assert.equal(a.officer!.slot,r.slot)
  assert.equal(r.lesson,undefined)
  assert.equal(r.raider,undefined)
  assert.equal(a.experience!.at(-1)?.name,'Rurik')
  assert.equal(a.experience!.at(-1)?.result,'fell')
  assert.equal(watchPlan(a,{...cart,id:cart.id+1}),undefined)
  const seen=a.history.filter(e=>e.event==='succession')
  assert.equal(seen.length,1)
  assert.equal(seen[0].name,'Edda')
  assert.deepEqual(seen[0].handoff,{from:'Rurik',decision:'press'})
  assert.equal(seen[0].left,0)
  assert.equal(seen[0].foes,undefined)
  const {save:loaded}=await CampaignSave.read(await save.write({intel:{},feed:{}}))
  const next=loaded.battle.basin!
  assert.deepEqual(next.journey!.conquest!.rival!.initiative,a)
  assert.equal(next.teams[1].squads[r.group-1]!.captain,r.slot)
})

test('a depleted watch withdraws under the successor with its original postings',()=>{
  const {a,b,r,q,fall,leader}=attack('depleted')
  assert.ok(leader.hp>0)
  assert.equal(r.phase,'battle')
  assert.ok(r.left<r.sent*.5)
  fall()
  assert.equal(r.phase,'return')
  assert.equal(q.captain,r.slot)
  assert.deepEqual(a.history.find(e=>e.event==='succession')?.handoff,{from:'Rurik',decision:'withdraw'})
  assert.equal(dist2(q,b.frontier!.towns[r.home]),0)
  assert.equal(a.watch![r.slot].serial,r.serial)
})

test('an unseen handoff gives the player no knowledge of the replacement',()=>{
  const {a,b,r,q,roster,leader,fall,j}=attack(1)
  const veteran=r.ranks.map(m=>roster[m.slot]).find(u=>u!==leader&&dist2(u,leader)<150**2&&u.kind!=='healer')!
  veteran.merit+=4
  assert.ok(!b.survey[0].live(veteran)&&!b.survey[0].live(leader))
  fall()
  assert.equal(q.captain,veteran.slot)
  assert.equal(r.seen,undefined)
  assert.equal(r.lastSeen,undefined)
  assert.ok(!a.history.some(e=>e.side))
  assert.ok(!j.reports.some(e=>e.kind==='initiative'&&e.side))
})

test('a rank posted elsewhere or a fresh soldier in a veteran’s slot cannot inherit the watch',()=>{
  const {a,b,r,roster,leader}=attack(1)
  const [away,fresh]=r.ranks.map(m=>roster[m.slot]).filter(u=>u!==leader)
  away.merit=fresh.merit=10
  away.group=0
  fresh.serial++
  leader.hp=0
  assert.equal(watchSuccessor(b,a,r),undefined)
})
