import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { CampaignSave } from '../src/game/campaignSave'
import { defaultPlan, type Scenario } from '../src/game/content'
import { dist2, neutral } from '../src/game/model'
import { advanceTide } from '../src/game/tide'
import { deployTrial } from '../src/game/warTrial'
import { pack, unpackSolo } from '../src/game/wire'

function scene(g:Battle){
  const b=g.basin!,j=b.journey!,v=j.conquest!.rival!,army=j.banners!,t=v.tide!
  const [west,south]=t.towns.map(id=>b.frontier!.towns[id]),base=b.frontier!.towns[t.base]
  const step=(ticks:number,until=()=>false)=>{
    for(let i=0;i<ticks&&!until();i++){g.advance(true);g.fx.length=0}
  }
  const order=(town:number)=>army.order({action:'tide',town})
  return {g,b,j,v,t,army,west,south,base,order,step}
}
function start(){
  const cfg:Scenario={growth:true,adventure:true,opening:true,plans:[defaultPlan(),defaultPlan()],seed:351}
  const g=new Battle(40,1,cfg,true),save=new CampaignSave(g,cfg,'tide')
  deployTrial(g,'tide')
  return {...scene(g),save}
}

test('survivors rally physically, pay for a local levy and keep their orders across a save',async()=>{
  const a=start()
  const {j,t,base,west,order,step,army,b}=a
  assert.equal(t.captain,'Bryn')
  assert.equal(t.support,'Iris')
  assert.equal(t.guards[0],16)
  const ranks=j.recovery!.column.ranks,initial=t.veterans
  assert.ok(initial>0&&initial<ranks.length)
  assert.ok(order(west.id))
  const support=t.detachment!
  army.tactics.issue({tactic:'follow',whole:true,slots:b.units(0).map(u=>u.slot)})
  // The town also has migration. Isolate the draft tick itself.
  step(a.v.next-a.g.tick-1)
  const population=base.population
  step(1)
  assert.ok(t.veterans>initial)
  assert.ok(t.recruits>0)
  assert.equal(population-base.population,t.recruits)
  assert.ok(support.ranks.every(m=>b.units(0)[m.slot].group===support.group))
  const frame=unpackSolo(pack(a.g))
  assert.ok(!('recovery' in frame.basin!.journey!))
  const {save}=await CampaignSave.read(await a.save.write({intel:{},feed:{}}))
  const s=scene(save.battle)
  assert.equal(s.t.post,west.id)
  assert.deepEqual(s.j.recovery!.column.ranks,ranks)
  const food=s.v.food
  assert.ok(s.order(s.south.id))
  assert.equal(s.t.detachment?.ordered,support.ordered)
  s.step(18*60,()=>s.t.phase==='march')
  assert.equal(s.t.target,s.west.id)
  assert.equal(s.j.conquest!.invasion?.counter,true)
  assert.equal(s.v.food,food-s.t.cost)
  assert.equal(s.t.count,s.t.veterans+s.t.recruits)
  const marchers=s.b.units(1).filter(u=>u.hp&&u.group===3)
  assert.equal(marchers.length,s.t.count)
  assert.ok(marchers.every(u=>dist2(u,s.base)<450**2))
  assert.ok(s.order(-1))
  assert.equal(s.t.detachment,undefined)
  assert.equal(s.v.food,food-s.t.cost)
})

test('abandoning Sunder draws the counterattack south, then survivors can regroup at Westforge',()=>{
  const {g,j,b,t,order,west,south,step,army}=start()
  assert.ok(order(west.id))
  const h=g.heroes[0]
  for(let i=0;i<60&&t.phase==='rally';i++){
    const aim=Math.atan2(west.y-h.y,west.x-h.x),moving=dist2(h,west)>190**2
    g.input(0,{...neutral(),dx:moving?Math.cos(aim):0,dy:moving?Math.sin(aim):0,aim,held:moving?0:1})
    step(30)
  }
  assert.equal(t.scouts[1],0)
  assert.equal(t.target,south.id)
  assert.equal(south.owner,0,'the scouts only observed the approach')
  step(35*60,()=>t.ended!==undefined)
  assert.equal(t.phase,'retaken')
  assert.equal(b.wilderness[south.wild].owner,1)
  assert.equal(west.owner,0)
  assert.equal(j.recovery,undefined)
  assert.equal(army.order({action:'tide',town:south.id,regroup:true}),false)
  assert.ok(army.order({action:'tide',town:west.id,regroup:true}))
  assert.deepEqual(army.rally,{x:west.x,y:west.y})
  assert.equal(army.order({action:'tide',town:west.id,regroup:true}),false)
})

test('a supply shortfall delays the march and losing the rally town cancels it without charging food',()=>{
  const {g,j,b,v,t,base,order,south,step}=start()
  assert.ok(order(south.id))
  j.recovery!.ready=6
  v.food=0
  step(12)
  assert.equal(t.phase,'rally')
  assert.equal(t.blocked,'food')
  assert.equal(j.conquest?.invasion,undefined)
  b.land.occupy(base.site,0)
  base.owner=0
  step(12)
  assert.equal(t.phase,'broken')
  assert.equal(t.blocked,'base')
  assert.equal(v.food,0)
  assert.equal(j.recovery,undefined)
  assert.equal(b.teams[1].squads[2],null)
  assert.equal(t.detachment,undefined)
  assert.equal(g.outcome,null)
})

test('campaign recovery needs two recent lost flags and cannot repeat the same defeat',()=>{
  const {g,j,v,t,b,step}=start()
  const losses=v.sources.filter(s=>t.towns.includes(s.town))
  assert.equal(losses.length,2)
  assert.ok(losses.every(s=>!s.held&&s.lostAt!==undefined))
  // Use the real checkpoint losses after releasing its one staged rally.
  const base=b.frontier!.towns[t.base]
  base.owner=0
  advanceTide(b,v)
  assert.equal(j.recovery,undefined)
  base.owner=1
  delete v.trial
  g.tick=Math.ceil(g.tick/60)*60
  advanceTide(b,v)
  assert.equal(j.recovery,undefined)
  delete v.tide
  losses[0].lostAt=g.tick-181*60
  advanceTide(b,v)
  assert.equal(j.recovery,undefined)
  losses[0].lostAt=g.tick
  advanceTide(b,v)
  step(6)
  assert.ok(j.recovery)
  assert.equal(j.conquest!.rival!.tide!.phase,'rally')
})
