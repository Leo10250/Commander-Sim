import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { CampaignSave } from '../src/game/campaignSave'
import { defaultPlan, kindIndex, type Scenario } from '../src/game/content'
import { advanceEnemyCompanies } from '../src/game/enemyCompanies'
import { traditions } from '../src/game/founding'
import { watchKey } from '../src/game/initiativeTypes'
import { answerDecision, decisionView, requestPledge } from '../src/game/sharedDecision'
import { pack, unpackExpedition } from '../src/game/wire'
import { deployTrial } from '../src/game/warTrial'

const setup=():Scenario=>({seed:351,growth:true,adventure:true,opening:true,borderlands:true,plans:[defaultPlan(),defaultPlan()]})

// Skip the walk to coronation and trigger a real orc raid. No trial, merits,
// prearranged officers, damage, kills, or company orders in these two battles.
function frontier(size=18){
  const config=setup(),g=new Battle(40,1,config,true),save=new CampaignSave(g,config)
  const b=g.basin!,j=b.journey!,w=b.frontier!,t=w.towns[1],port=w.towns[0],row=b.units(0)
  for(let i=0;i<6;i++)g.advance()
  b.land.occupy(t.site,0)
  t.owner=port.owner=0
  Object.assign(b.wilderness[port.wild],{guards:0,owner:0,at:g.tick,progress:1})
  Object.assign(j,{founded:true,foundedAt:g.tick,seat:1,escort:true})
  b.raiseCamp(0)
  b.teams[0].available=true
  g.army.reserves[0]=20
  j.beginCampaign()
  b.navigation.refresh()
  if(size>20)b.teams[0].era=2
  Object.assign(g.heroes[0],{x:t.x+80,y:t.y})
  const roles=['shield','archer','warrior'] as const
  for(let i=0;i<size;i++){
    const u=row[b.teams[0].muster!.entered]
    assert.ok(j.join({x:t.x+i%4*17,y:t.y+i*4},roles[i%3]))
    j.legion.enlist(u,t)
    j.banners!.post(u,t.id)
  }
  b.survey[0].refresh(b,0)
  w.horde!.retaliate(b,t)
  const until=(s:number)=>{
    while(g.tick<s*60&&g.outcome===null){g.advance(true);g.fx.length=0}
    assert.equal(g.tick,s*60)
  }
  return {g,b,j,t,save,until}
}

test('town guards earn colours, relieve a second town and leave a real name behind',async()=>{
  const {j,t,save,until}=frontier()
  until(34)
  const l=j.legion.view!,company=l.companies![0],post=j.banners!.commandPosts.find(p=>p.town===t.id)!
  assert.ok(company.members.length>=6)
  assert.ok(company.honours.some(h=>h.battle==='defense'&&h.town===t.id))
  assert.equal(post.captainSlot,undefined)
  assert.equal(post.watchOfficer?.name,l.name)
  const strength=post.stationed,leader=l.name
  j.unliving.moon(10,0)
  until(36)
  const a=j.conquest!.rival!.initiative!,r=a.active.find(r=>!r.side)!
  assert.equal(r.name,leader)
  assert.ok(r.sent>=4&&r.sent<=strength/2&&strength-r.sent>=post.guards)
  assert.equal(new Set(r.ranks.map(u=>u.serial)).size,r.sent)
  const restored=await CampaignSave.read(await save.write({intel:{},feed:{}}))
  const other=restored.save.battle.basin!.journey!,orders=other.conquest!.rival!.initiative!
  assert.deepEqual(orders.active.find(q=>!q.side)?.ranks,r.ranks)
  assert.ok(other.banners!.order({action:'stance',town:t.id,order:'hold'}))
  assert.ok(orders.history.some(h=>h.name===leader&&h.event==='recalled'))
  until(68)
  assert.ok(a.history.some(h=>h.name===leader&&h.event==='fallen'))
  assert.ok(l.memorials?.some(m=>m.fallen.some(f=>f.name===leader)))
  assert.ok(l.story.some(e=>e.name===leader&&e.kind==='stolen'))
})

test('a captain can leave the watch for an independent siege without a general call-up',()=>{
  const {j,t,until}=frontier()
  until(34)
  const army=j.banners!,post=()=>army.commandPosts.find(p=>p.town===t.id)!
  const before=post(),offer=before.calls![0],order={action:'callCompany',town:t.id,serial:offer.serial,count:offer.slots.length} as const
  assert.equal(order.count,11)
  assert.ok(army.order({action:'garrison',town:t.id,count:'less'}))
  assert.equal(army.order(order),false,'stale order would take a different number of soldiers')
  assert.equal(post().stationed,before.stationed)
  const now=post().calls![0]
  assert.equal(now.slots.length,12)
  assert.ok(army.order({...order,count:now.slots.length}))
  assert.equal(army.all,false)
  assert.equal(post().stationed,post().guards)
  until(36)
  const siege=j.conquest!.rival!.siege!
  assert.ok(army.order({action:'siege',town:siege.towns[0],wait:false}))
  assert.equal(siege.active?.name,offer.name)
  assert.equal(siege.active?.sent,12)
})

test('after an earned defence a larger watch can raise two distinct companies',()=>{
  const {g,b,j,until}=frontier(25)
  until(34)
  const [first,second]=j.legion.view!.companies!
  assert.ok(first.victories&&first.members.length>=12)
  assert.ok(second.members.length>=6)
  assert.ok(second.members.every(v=>!first.members.some(u=>u.serial===v.serial)))
  const officer=second.captain!
  g.fallen(Object.assign(b.units(0)[officer.slot],{hp:0}))
  assert.ok(j.unliving.view.graves.some(grave=>grave.name===officer.name))
})

test('co-ruling garrisons at the same town earn their own banners and take separate orders',()=>{
  const g=new Battle(40,1,{...setup(),expedition:true},true),b=g.basin!,j=b.journey!
  deployTrial(g,'council')
  assert.ok(requestPledge(b,j.seat,kindIndex[traditions(j.founding!)[0]]))
  assert.ok(g.withPartner(()=>answerDecision(b,decisionView(b)!.id,true)))
  do{g.advance()}while(g.tick%60)
  const t=b.frontier!.towns[j.seat],seats=[0,1] as const
  const first=b.teams[0].muster!.entered
  for(const seat of seats)g.asCaptain(seat,()=>{
    const start=b.teams[0].muster!.entered
    for(let i=0;i<8;i++){
      assert.ok(j.join(t,'shield'))
      const u=b.units(0)[start+i]
      j.legion.enlist(u,t)
      j.banners!.post(u,t.id)
      if(!i)u.actionAt=u.struckAt=g.tick
    }
  })
  g.army.refreshRoster(b)
  for(const seat of seats)g.asCaptain(seat,()=>{
    j.legion.advance()
    assert.equal(j.legion.view?.captain,undefined)
    for(const u of b.units(0).slice(first))if(u.hp&&u.captain===seat)u.actionAt=u.struckAt=g.tick
    j.legion.advance()
    j.banners!.refresh()
    const watch=j.banners!.commandPosts.find(p=>p.town===t.id)?.watchOfficer
    assert.ok(watch)
    assert.equal(b.units(0)[watch.slot].captain,seat)
    assert.equal(j.legion.view?.captain,watch.slot)
    assert.ok(j.banners!.order({action:'stance',town:t.id,order:seat?'hold':'initiative'}))
  })
  for(const seat of seats)g.asCaptain(seat,()=>{
    const order=seat?'hold':'initiative'
    assert.equal(j.conquest!.rival!.initiative!.orders[watchKey(b,t.id)],order)
    const frame=unpackExpedition(pack(g)).basin!.journey!
    assert.equal(frame.conquest!.rival!.initiative!.orders[t.id],order)
    assert.equal(frame.banners!.posts.find(p=>p.town===t.id)?.watchOfficer?.slot,frame.standard!.captain)
    assert.ok(frame.service!.some(row=>row[0]===frame.standard!.captain&&row[8]))
    const call=frame.banners!.posts.find(p=>p.town===t.id)!.calls![0]
    const request={action:'callCompany',town:t.id,serial:call.serial,count:call.slots.length} as const
    assert.ok(request.count)
    assert.equal(g.withPartner(()=>j.banners!.order(request)),false)
    assert.ok(j.banners!.order(request))
    assert.ok(call.slots.every(i=>b.units(0)[i].captain===seat&&!j.banners!.stationed(b.units(0)[i])))
  })
})

test('a real frontier patrol is identified on sight and recognized only after losing contact',()=>{
  const {g,b,j,until}=frontier(0)
  until(1)
  const v=j.conquest!.rival!,{x,y}=b.frontier!.towns.find(t=>t.owner===1)!
  const ranks=b.units(1).filter(u=>u.hp&&!u.group).slice(0,6)
  for(const u of ranks)u.group=1
  b.teams[1].squads[0]={x,y,mission:'guard',site:-1,post:-1,left:6,start:6,center:{x,y},state:'march',ordered:g.tick,changed:g.tick}
  const observe=(visible:boolean)=>{
    b.survey[0].live=()=>visible
    advanceEnemyCompanies(b,v)
    return v.companies?.find(c=>c.color===1)
  }
  assert.equal(observe(false),undefined)
  assert.ok(j.enemyCompanies?.some(c=>c.color===1))
  const file=observe(true)!
  assert.equal(file.history.at(-1)?.event,'sighted')
  for(let i=0;i<2;i++){
    observe(false)
    g.tick+=31*60
    observe(true)
  }
  assert.equal(file.history.filter(e=>e.event==='recognized').length,1)
  assert.equal(file.feud,undefined)
})
