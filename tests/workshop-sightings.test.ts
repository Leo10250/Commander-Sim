import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { CampaignSave } from '../src/game/campaignSave'
import { defaultPlan, type Scenario } from '../src/game/content'
import { arms, type Hybrid } from '../src/game/diaspora'
import { volunteer } from '../src/game/frontierRule'
import type { Side, Vec } from '../src/game/model'
import { pack, unpackExpedition, unpackSolo } from '../src/game/wire'
import { hireTarget, trainingTarget } from '../src/game/workshop'
import { kinName } from '../src/view/kinNames'
import { notice } from '../src/view/roadReports'
import { compareTraining, trainingComparison } from '../src/view/workshopTraining'

function world(mode?:'war'|'peace'|'shared',seed=351,borderlands?:true){
  const s:Scenario={seed,borderlands,growth:true,adventure:true,opening:true,plans:[defaultPlan(),defaultPlan()],
    expedition:mode?true:undefined,kingdoms:mode&&mode!=='shared'?mode:undefined,look:981,otherLook:756}
  const g=new Battle(40,1,s,true),save=new CampaignSave(g,s)
  const b=g.basin!,j=b.journey!,guilds=j.guilds
  const tick=()=>{g.tick+=12;guilds.advance()}
  const move=(p:Vec,id:Side=0)=>{
    Object.assign(g.captain(id),{x:p.x,y:p.y})
    b.survey[0].refresh(b,0)
    tick()
  }
  const visit=(role:Hybrid,id:Side=0)=>{
    let body=guilds.view.members.find(k=>k.kind===role&&guilds.body(k))
    while(!body&&g.tick<970){
      tick()
      body=guilds.view.members.find(k=>k.kind===role&&guilds.body(k))
    }
    assert.ok(body,role+' has no living specialist')
    move(guilds.body(body)!,id)
  }
  const frame=(seat:Side=0)=>g.asCaptain(seat,()=>mode?unpackExpedition(pack(g)):unpackSolo(pack(g)))
  return {g,b,j,guilds,save,visit,move,tick,frame}
}

test('Specialties have living garrisons and each sighting is only recorded once.',()=>{
  for(const [seed,borderlands] of [[351,undefined],[12,true],[199,true],[2400,true]] as const){
    const {b,j,guilds,visit,tick}=world(undefined,seed,borderlands)
    tick()
    for(const role of Object.keys(arms) as Hybrid[]){
      const k=guilds.view.members.find(k=>k.kind===role&&guilds.body(k))
      assert.ok(k,role+' missing in seed '+seed)
      if(k.resident)assert.ok(j.stand.defenders(k.town).includes(k.resident))
      else assert.ok(b.creatures.some(m=>m.id===k.guard&&m.hp))
      visit(role)
      assert.ok(guilds.observed().includes(role))
      visit(role)
    }
    assert.equal(j.reports.filter(e=>e.kind==='sighting').length,12)
    assert.equal(j.followers,0)
  }
})

test('An empty post cannot reveal its specialty after the guard falls.',()=>{
  const {guilds,move,tick}=world()
  tick()
  const knight=guilds.view.members.find(k=>k.kind==='ironwolf')!
  const body=guilds.body(knight)!
  body.hp=0
  move(body)
  assert.ok(!guilds.observed().includes('ironwolf'))
  assert.ok(!guilds.view.members.includes(knight))
})

test('Seeing a living enemy specialist counts. Fog, a distant hero and a fallen hero do not.',()=>{
  const {g,b,j,guilds,tick,move,frame}=world()
  const rival=guilds.view.members.find(k=>k.guard!==undefined)!
  const p=guilds.body(rival)!,h=g.heroes[0],hp=h.hp
  assert.ok(!b.survey[0].live(p))
  Object.assign(h,{x:p.x,y:p.y})
  tick()
  assert.ok(!guilds.observed().includes(rival.kind))
  b.survey[0].refresh(b,0)
  h.x+=660
  tick()
  assert.ok(!guilds.observed().includes(rival.kind))
  h.x=p.x
  h.hp=0
  tick()
  assert.ok(!guilds.observed().includes(rival.kind))
  h.hp=hp
  move(p)
  const sight=j.reports.find(e=>e.kind==='sighting'&&e.role===rival.kind)
  assert.ok(sight)
  assert.ok(notice(frame(),sight).title.includes(kinName(rival.kind)))
})

test('The first workshop only offers clues. Stale hires and automatic levies cannot bypass discovery.',()=>{
  const {b,j,guilds,visit,frame}=world()
  const t=b.frontier!.towns.find(t=>t.site===4)!
  b.land.occupy(t.site,0)
  t.owner=0
  const q=guilds.open(t)!,store=j.wealth.stores[t.id]
  q.made=2
  store.stock={steel:2,scrap:2}
  const plans=compareTraining(frame(),t,q)
  assert.equal(plans.length,12)
  assert.ok(plans.every(p=>p.locked&&!p.action&&!p.need))
  const clue=plans.find(p=>p.training==='ironwing')!
  assert.match(clue.description,/garrisons|据点/)
  assert.ok(!trainingComparison(plans[0],clue).includes(kinName('ironwing')))
  const before=j.followers
  guilds.act(false,hireTarget(q,0))
  guilds.act(false,trainingTarget(q,'ironwing'))
  assert.equal(j.followers,before)
  assert.equal(q.unit,'ironwolf')
  assert.equal(q.call,undefined)
  assert.equal(q.made,2)
  assert.ok(j.reports.filter(e=>e.kind==='changed'&&e.hireIssue==='unseen').length>=2)
  const levy=volunteer(b,t,0,true)!
  t.recruits=8
  delete q.idle
  assert.equal(guilds.enlist(levy,t),undefined)
  assert.equal(guilds.enlist(levy,t,true),undefined)
  assert.deepEqual(store.stock,{steel:2,scrap:2})
  visit('ironwing')
  guilds.act(false,trainingTarget(q,'ironwing'))
  assert.equal(q.unit,'ironwing')
  assert.equal(guilds.enlist(levy,t)?.kind,'ironwing')
  assert.equal(store.stock.scrap,1)
  assert.equal(q.made,3)
})

test('New and old specialists remain undead across a switch without losing their own honors or consuming extra slots',()=>{
  const {b,g,j,guilds,visit,frame}=world()
  const t=b.frontier!.towns.find(t=>t.site===4)!
  b.land.occupy(t.site,0)
  t.owner=0
  const q=guilds.open(t)!
  visit('ironwolf')
  visit('mercy')
  guilds.act(false,hireTarget(q,0))
  const first=b.units(0)[0],old=guilds.member(first)!
  old.honors=2
  const ranks=j.unliving.ranks()
  j.unliving.crown.take(g.heroes[0])
  assert.ok(j.unliving.rite(false,'throne'))
  assert.ok(j.unliving.converted(first))
  const medic=compareTraining(frame(),t,q).find(p=>p.training==='mercy')!
  assert.match(medic.info,/Undying|不死军团/)
  assert.match(medic.description,/free army slot|空余兵额/)
  guilds.act(false,trainingTarget(q,'mercy'))
  assert.equal(guilds.member(first)?.honors,2)
  assert.equal(guilds.member(first)?.kind,'ironwolf')
  assert.equal(j.unliving.ranks().used,ranks.used)
  g.tick=q.call!
  guilds.act(false,hireTarget(q,0))
  const second=b.units(0)[1]
  assert.equal(guilds.member(second)?.kind,'mercy')
  assert.ok(j.unliving.converted(second))
  assert.equal(j.unliving.ranks().used,ranks.used+1)
})

for(const mode of ['shared','war','peace'] as const)test(mode+' stores only the appropriate captain’s sightings across a save and reconnect',async()=>{
  const {b,guilds,visit,frame,save}=world(mode)
  visit('mercy',1)
  const seen=(id:Side)=>frame(id).basin!.journey!.diaspora!.observed!
  assert.ok(seen(1).includes('mercy'))
  assert.equal(seen(0).includes('mercy'),mode==='shared')
  assert.equal(b.journey!.reports.some(e=>e.kind==='sighting'&&e.role==='mercy'),mode==='shared')
  visit('glass',0)
  assert.equal(seen(1).includes('glass'),mode==='shared')
  const result=await CampaignSave.read(await save.write({intel:{},feed:{}},'expedition'),false,'expedition')
  const restored=result.save.battle.basin!.journey!.guilds
  for(const id of [0,1] as const)assert.deepEqual(restored.observed(id),guilds.observed(id))
})
