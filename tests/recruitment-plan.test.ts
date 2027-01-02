import assert from 'node:assert/strict'
import test from 'node:test'
import { guestOrder } from '../src/game/adventureOrders'
import { Battle } from '../src/game/battle'
import { CampaignSave } from '../src/game/campaignSave'
import { defaultPlan, type Scenario } from '../src/game/content'
import type { Side } from '../src/game/model'
import { equippedGoals, planRecruitment, type RecruitGoal } from '../src/game/recruitmentPlan'
import { pack, unpackExpedition, unpackSolo } from '../src/game/wire'

function campaign(mode:'solo'|'shared'|'peace'|'war'){
  const s:Scenario={seed:351,growth:true,adventure:true,opening:true,plans:[defaultPlan(),defaultPlan()],
    ...(mode==='solo'?{}:{expedition:true,look:981,otherLook:756}),
    kingdoms:mode==='peace'||mode==='war'?mode:undefined}
  const g=new Battle(40,1,s,true),save=new CampaignSave(g,s)
  const b=g.basin!,j=b.journey!,banners=j.banners!,drill=banners.drill
  const claim=(culture:'forge'|'orchard',seat:Side=0)=>{
    const t=b.frontier!.towns.find(t=>t.culture===culture&&t.site>=0&&t.owner!==0)!
    b.sites[t.site].owner=t.owner=0
    t.orcs=t.danger=false
    t.population=36
    t.rank=4
    b.realms?.occupiedSite(t.site,seat)
    g.asCaptain(seat,()=>{j.founded=true;j.guilds.open(t)})
    banners.refresh()
    return t
  }
  const step=(seconds=38)=>{
    for(let i=0;i<seconds*10;i++){
      g.tick+=6
      drill.advance()
      if(b.realms)g.asCaptain(1,()=>drill.advance())
    }
    banners.refresh()
  }
  const order=(goals:RecruitGoal[],id:Side=0)=>g.asCaptain(id,()=>banners.order({action:'recruitment',goals}))
  const frame=(id:Side=0)=>g.asCaptain(id,()=>(g.partner?unpackExpedition(pack(g)):unpackSolo(pack(g))).basin!.journey!.banners!.recruitment!)
  return {g,b,j,save,step,order,frame,claim,drill}
}

test('Solo · existing bodies, losses, local specialties and the original workshop survive a change of goals',async()=>{
  const {b,j,claim,step,order,frame,save}=campaign('solo')
  const t=claim('forge'),q=j.guilds.house(t.id)!
  const original=q.unit
  assert.ok(!order([{role:'archer',count:2}]))
  assert.ok(!order([{role:'thunder',count:2}]))
  j.guilds.observed().push('thunder','ironwolf')
  q.made=2
  const stock=j.nations.view.stores[t.id].stock
  stock.storm=1
  assert.ok(order([{role:'thunder',count:2},{role:'ironwolf',count:1}]))
  assert.deepEqual(planRecruitment(frame()).get(t.id)?.map(a=>a.role),['ironwolf','thunder',undefined])
  step()
  const bodies=()=>b.units(0).filter(u=>u.hp&&j.guilds.member(u)?.kind==='thunder')
  assert.equal(bodies().length,1)
  assert.equal(frame().companies[0].serving.ironwolf,1)
  assert.equal(q.unit,original)
  assert.equal(stock.storm??0,0)
  stock.storm=4
  step()
  assert.equal(bodies().length,2)
  assert.equal(stock.storm,3)
  const [old,lost]=bodies()
  old.group=1
  step()
  assert.equal(bodies().length,2)
  lost.hp=0
  step()
  assert.equal(bodies().length,2)
  assert.ok(bodies().includes(old))
  old.group=0
  assert.equal(stock.storm,2)
  assert.ok(order([{role:'thunder',count:1}]))
  step()
  assert.equal(bodies().length,2)
  assert.equal(stock.storm,2)
  const loaded=(await CampaignSave.read(await save.write({intel:{},feed:{}}))).save.battle
  assert.deepEqual(loaded.basin!.journey!.banners!.drill.snapshot().companies[0].goals,[{role:'thunder',count:1}])
  assert.ok(order([]))
  assert.deepEqual(frame().companies[0].goals,[])
})

test('Another workshop takes over during a siege and a recovered town cannot double fill the same vacancy',()=>{
  const {j,claim,step,order,frame}=campaign('solo')
  const a=claim('forge'),b=claim('orchard')
  j.guilds.observed().push('mercy')
  assert.ok(order([{role:'mercy',count:1}]))
  a.danger=true
  assert.equal(planRecruitment(frame()).get(b.id)?.[0].role,'mercy')
  step()
  assert.equal(j.guilds.house(a.id)?.made,0)
  assert.equal(j.guilds.house(b.id)?.made,1)
  a.danger=false
  step()
  assert.equal(frame().companies[0].serving.mercy,1)
  assert.equal(a.population,33)
  assert.equal(b.population,30)
})

test('An earlier local class and the camp leave the last place for a capable town',()=>{
  const {b,g,j,claim,step,order,frame,drill}=campaign('solo')
  const early=claim('forge'),late=claim('orchard')
  late.rank=3
  const m=b.teams[0].muster!
  for(let i=0;i<39;i++)b.enlist(b.units(0)[m.entered++],early)
  assert.equal(j.unliving.vacancies(),1)
  const desired=(frame().companies[0].serving.archer??0)+1
  assert.ok(order([{role:'archer',count:desired}]))
  assert.equal(drill.reservedPlaces(),1)
  g.tick=3601
  m.opened=1
  b.muster!.settle(0)
  assert.equal(m.entered,39)
  step(38)
  assert.equal(early.population,36)
  step(2)
  assert.equal(late.population,35)
  assert.equal(frame().companies[0].serving.archer,desired)
  assert.equal(m.entered,40)
  step(40)
  assert.equal(m.entered,40)
})

test('Both captains see the same workshop stock and cannot spend the last item twice',()=>{
  const {claim,order,frame,step,j}=campaign('shared')
  const t=claim('forge'),q=j.guilds.house(t.id)!
  j.guilds.observed().push('thunder')
  q.made=2
  const stock=j.nations.view.stores[t.id].stock
  stock.storm=1
  for(const seat of [0,1] as const)assert.ok(order([{role:'thunder',count:1}],seat))
  assert.equal(equippedGoals(frame(0)).thunder,1)
  assert.equal(equippedGoals(frame(1)).thunder,undefined)
  assert.equal(stock.storm,1)
  step()
  assert.equal(stock.storm??0,0)
  assert.deepEqual(frame().companies.map(c=>c.serving.thunder),[1,undefined])
  stock.storm=1
  step()
  assert.deepEqual(frame().companies.map(c=>c.serving.thunder),[1,1])
})

test('Shared · simultaneous classes alternate across towns, both views and a resumed save keep the right orders',async()=>{
  const {g,b,j,claim,step,frame,order,save}=campaign('shared')
  for(const post of [claim('forge'),claim('orchard')]){
    Object.assign(j.nations.view.stores[post.id].stock,{storm:2,fruit:2})
  }
  j.guilds.observed().push('mercy','thunder')
  const a:RecruitGoal[]=[{role:'mercy',count:4}],z:RecruitGoal[]=[{role:'thunder',count:4}]
  assert.ok(order(a))
  assert.ok(order(z,1))
  const plan=frame(1)
  assert.equal(plan.seat,1)
  assert.deepEqual(plan.companies.map(c=>c.goals),[a,z])
  assert.deepEqual([...planRecruitment(plan).values()].flat().map(x=>x.seat),[0,1,0,1,0,1])
  step()
  const lives=b.units(0).filter(u=>u.hp)
  assert.equal(lives.length,6)
  for(const u of lives)assert.equal(j.guilds.member(u)?.kind,u.captain?'thunder':'mercy')
  assert.equal(frame(0).companies[1].serving.thunder,3)
  assert.equal(frame(1).companies[0].serving.mercy,3)
  const bytes=await save.write({intel:{},feed:{}},'expedition')
  const loaded=(await CampaignSave.read(bytes,false,'expedition')).save.battle
  assert.deepEqual(loaded.withPartner(()=>loaded.basin!.journey!.banners!.drill.snapshot().companies),frame(1).companies)
  assert.ok(order([],1))
  assert.deepEqual(frame().companies.map(c=>c.goals),[a,[]])
  const command=(goals:unknown,extra={})=>guestOrder({round:g.round,type:'field',order:{banners:{action:'recruitment',goals,...extra}}},g)
  assert.ok(command(z))
  for(const values of [null,{},[...a,...a],[{role:'hero',count:1}],[{role:'knight',count:1.5}],[{role:'knight',count:301}]])
    assert.ok(!command(values))
  assert.ok(!command(z,{seat:0}))
})

for(const mode of ['peace','war'] as const)test(mode+' · separate kingdoms never borrow soldiers, discoveries or workshops',()=>{
  const {b,j,claim,frame,order,step}=campaign(mode)
  const a=claim('forge'),z=claim('orchard',1)
  j.guilds.observed(0).push('thunder')
  j.guilds.observed(1).push('mercy')
  assert.ok(!order([{role:'thunder',count:2}],1))
  assert.ok(!order([{role:'knight',count:2}],1))
  assert.ok(order([{role:'thunder',count:2}]))
  assert.ok(order([{role:'mercy',count:2}],1))
  step()
  for(const id of [0,1] as const){
    const v=frame(id)
    assert.deepEqual(v.posts.map(p=>p.town),[id?z.id:a.id])
    assert.equal(v.companies.length,1)
    const c=v.companies[0]
    assert.equal(c.seat,id)
    assert.equal(c.serving[id?'mercy':'thunder'],2)
    assert.equal(c.serving[id?'thunder':'mercy'],undefined)
    for(const u of b.units(0).filter(u=>u.hp&&u.captain===id&&j.guilds.member(u)))
      assert.equal(j.guilds.member(u)?.town,id?z.id:a.id)
  }
})
