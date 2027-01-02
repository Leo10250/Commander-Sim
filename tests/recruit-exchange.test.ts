import assert from 'node:assert/strict'
import test from 'node:test'
import { attemptFieldAction } from '../src/game/actionFeedback'
import { guestOrder } from '../src/game/adventureOrders'
import { Battle } from '../src/game/battle'
import { CampaignSave } from '../src/game/campaignSave'
import { defaultPlan, TYPES, type Scenario } from '../src/game/content'
import { rushHands, rushTarget, type RushSite } from '../src/game/goldrush'
import { replaceTarget } from '../src/game/recruitExchange'
import { pack, unpackExpedition, unpackSolo } from '../src/game/wire'
import { withEscorts } from './fieldParty'

function field(kind:RushSite['kind']='giant',mode?:'peace'|'war'|'shared'){
  const scenario:Scenario={seed:351,growth:true,adventure:true,opening:true,
    expedition:mode?true:undefined,kingdoms:mode==='shared'?undefined:mode,plans:[defaultPlan(),defaultPlan()]}
  const g=new Battle(40,1,scenario,true),b=g.basin!,j=b.journey!,rush=j.nations.rush,h=g.heroes[0]
  const save=mode?undefined:new CampaignSave(g,scenario)
  const site:RushSite={id:91,x:h.x,y:h.y,at:0,kind,stage:2,claimed:true,known:true,stock:3,cut:3,sold:0,changed:0}
  rush.view.sites.push(site)
  const fill=()=>{while(j.join(site,'archer'))continue}
  const frame=()=>mode?unpackExpedition(pack(g)):unpackSolo(pack(g))
  return {g,b,h,j,rush,site,save,fill,frame,units:b.units(0)}
}
const barter=(target:string)=>({type:'barter' as const,round:1,target,intent:target})

for(const kind of ['giant','dragon','wreck'] as const){
  test('A full company chooses one soldier for the '+kind+' camp, once, without a casualty',()=>{
    const {g,b,j,site,fill,frame,units}=field(kind)
    assert.equal(frame().basin!.journey!.replacements,undefined)
    fill()
    const team=b.teams[0],muster={...team.muster!},reserves=g.army.reserves[0],ground=team.ground
    for(const u of units)if(u.hp)u.merit=2
    units[8].merit=0
    units[7].merit=units[4].merit=1
    const list=frame().basin!.journey!.replacements!
    assert.deepEqual(list.map(v=>v.slot),[8,4,7])
    const pick=list[1],target=replaceTarget(site.id,pick),role=rushHands[kind]
    const soldier=units[pick.slot],before=units.map(u=>u.serial)
    // A plain hire or an inconsistent confirmation never chooses for the player.
    j.nations.act(rushTarget(site))
    assert.equal(attemptFieldAction(b,{...barter(target),intent:rushTarget(site)}),'changed')
    assert.equal(site.hired,undefined)
    assert.deepEqual(units.map(u=>u.serial),before)
    assert.equal(attemptFieldAction(b,barter(target)),undefined)
    assert.equal(site.hired,g.tick)
    assert.equal(soldier.kind,role)
    assert.equal(soldier.hp,TYPES[role].hp)
    assert.equal(soldier.merit,0)
    assert.deepEqual(units.filter((u,i)=>u.serial!==before[i]).map(u=>u.slot),[pick.slot])
    assert.ok(!before.includes(soldier.serial))
    assert.deepEqual(team.muster,muster)
    assert.equal(g.army.reserves[0],reserves)
    assert.equal(team.ground,ground-Number(kind==='dragon'))
    assert.equal(b.record[0].losses,0)
    const result=frame().basin!.journey!
    assert.equal(result.replacements,undefined)
    const report=result.reports!.at(-1)
    assert.ok(report?.kind==='specialist'&&report.role===role&&report.replaced===pick.kind)
    j.nations.act(target)
    assert.equal(j.reports.filter(q=>q.kind==='specialist').length,1)
  })
}

test('Only healthy, idle, ordinary followers at the camp may leave',()=>{
  const {b,j,rush,fill,units,h}=field()
  fill()
  for(const u of units)if(u.hp)u.merit=4
  assert.equal(rush.replacements?.length,0)
  const u=units[6]
  u.merit=0
  const pick=rush.replacements![0]
  assert.equal(pick.slot,u.slot)
  const blocked=()=>{
    assert.deepEqual(rush.replacements,[])
    assert.equal(rush.act(replaceTarget(91,pick)),false)
    assert.equal(u.serial,pick.serial)
  }
  for(const change of [{hp:0},{hp:u.hp-1},{hurt:.2},{swing:.1},{stun:.4},{actionAt:0},{struckAt:0},
    {recovering:true},{captive:true},{group:1},{guard:true},{duty:h},{x:h.x+500},{merit:4},
    {kind:'giant',hp:TYPES.giant.hp},{kind:'healer',hp:TYPES.healer.hp}]){
    const old={...u,captive:u.captive}
    Object.assign(u,change)
    blocked()
    Object.assign(u,old)
  }
  b.zones.push({owner:0,source:u.slot,kind:'arrow',x:u.x,y:u.y,tx:h.x,ty:h.y,left:.2,total:.4,radius:12})
  blocked()
  b.zones.pop()
  const t=b.teams[0]
  t.captain=u.slot
  blocked()
  t.captain=-1
  b.frontier!.view.comrades![u.slot]='Aldric'
  blocked()
  delete b.frontier!.view.comrades![u.slot]
  j.relics.entrust(u,'Rook',j.relics.view.plate)
  blocked()
  j.relics.acquired('phoenix',u)
  assert.equal(rush.replacements?.length,1)
  j.founded=true
  j.banners!.post(u,-1)
  blocked()
})

test('A changed soldier, camp, reward, or new vacancy cancels the exact offer',()=>{
  const {b,j,h,site,rush,units,fill}=field()
  fill()
  const pick=rush.replacements![0],u=units[pick.slot],target=replaceTarget(site.id,pick)
  for(const confirm of [replaceTarget(92,pick),replaceTarget(91,{...pick,serial:pick.serial+1}),
    replaceTarget(91,{...pick,kind:'shield'}),replaceTarget(91,{...pick,slot:7,serial:8}),target+':1']){
    assert.equal(rush.act(confirm),false)
  }
  u.merit++
  assert.equal(rush.act(target),false)
  u.merit--
  site.kind='wreck'
  assert.equal(rush.act(target),false)
  site.kind='giant'
  site.stage=1
  assert.equal(rush.replacements,undefined)
  assert.equal(rush.act(target),false)
  site.stage=2
  site.claimed=false
  assert.equal(rush.replacements,undefined)
  j.nations.act(target)
  assert.equal(site.claimed,false)
  site.claimed=true
  h.x+=137
  assert.equal(rush.replacements,undefined)
  assert.equal(rush.act(target),false)
  h.x=site.x
  b.teams[0].era=1
  assert.equal(rush.replacements,undefined)
  assert.equal(rush.act(target),false)
  assert.equal(u.serial,pick.serial)
  assert.equal(site.hired,undefined)
  assert.ok(rush.act(rushTarget(site)))
  assert.equal(u.serial,pick.serial)
  assert.equal(units.filter(v=>v.hp&&v.kind==='giant').length,1)
})

test('Forming a shield wall protects even a soldier who has not swung yet',()=>{
  const {b,j,h,site,rush,fill,units}=field()
  fill()
  b.train(units[0],'shield')
  b.train(units[1],'shield')
  const pick=rush.replacements![0]
  assert.equal(pick.slot,0)
  h.order='follow'
  h.act='block'
  j.iron.advance()
  assert.ok(j.iron.engaged(units[0]))
  assert.equal(rush.act(replaceTarget(site.id,pick)),false)
  assert.equal(units[0].serial,pick.serial)
})

for(const mode of ['shared','peace','war'] as const){
  test('Only the confirming captain sees or spends their exchange in '+mode,()=>{
    const {b,j,g,rush,site,units,fill,frame}=field('giant',mode)
    Object.assign(g.partner!,{x:site.x,y:site.y})
    if(mode==='shared')withEscorts(g)
    fill()
    if(b.realms)g.asCaptain(1,fill)
    const ours=frame().basin!.journey!.replacements!
    assert.ok(ours.length&&ours.every(c=>units[c.slot].captain===0))
    const host=barter(replaceTarget(site.id,ours[0]))
    assert.equal(guestOrder(host,g),false)
    const theirs=g.asCaptain(1,()=>frame().basin!.journey!.replacements!)
    assert.ok(theirs.length&&theirs.every(c=>units[c.slot].captain===1))
    const guest=barter(replaceTarget(site.id,theirs[0]))
    assert.ok(guestOrder(guest,g))
    assert.equal(guestOrder({...guest,intent:host.intent},g),false)
    assert.equal(guestOrder(barter(guest.target+':0'),g),false)
    assert.equal(guestOrder(barter(replaceTarget(site.id,{...theirs[0],slot:301})),g),false)
    assert.equal(guestOrder(barter(replaceTarget(site.id,{...theirs[0],serial:ours[0].serial})),g),false)
    assert.equal(rush.act(guest.target),false)
    g.asCaptain(1,()=>{
      assert.equal(rush.act(host.target),false)
      if(b.realms){
        site.captain=0
        assert.equal(rush.replacements,undefined)
        assert.equal(rush.act(guest.target),false)
        site.captain=1
      }
      assert.equal(attemptFieldAction(b,guest),undefined)
      assert.equal(frame().basin!.journey!.reports!.at(-1)?.kind,'specialist')
    })
    assert.equal(units[theirs[0].slot].captain,1)
    assert.equal(units[theirs[0].slot].kind,'giant')
    assert.equal(guestOrder(guest,g),false)
    assert.equal(units[ours[0].slot].serial,ours[0].serial)
    assert.equal(rush.act(host.target),false)
    assert.equal(frame().basin!.journey!.replacements,undefined)
    assert.ok(!j.reports.some(e=>e.kind==='specialist'))
  })
}

test('A shared captain with no recruits cannot dismiss a partner’s soldiers when the roster fills',()=>{
  const {g,site,fill,frame,rush}=field('giant','shared')
  Object.assign(g.partner!,{x:site.x,y:site.y})
  fill()
  const candidate=frame().basin!.journey!.replacements![0]
  const target=replaceTarget(site.id,candidate)
  assert.equal(guestOrder(barter(target),g),false)
  g.asCaptain(1,()=>{
    assert.deepEqual(frame().basin!.journey!.replacements,[])
    assert.equal(rush.act(target),false)
  })
  assert.equal(site.hired,undefined)
})

test('An expedition frame rejects another captain’s candidate or an oversized list',()=>{
  const {g,fill}=field('giant','shared')
  withEscorts(g)
  fill()
  const summary=g.summary(),j=summary.basin!.journey!,list=j.replacements!
  assert.ok(j.partnerCompany!.length)
  j.replacements=[{...list[0],slot:j.partnerCompany![0]}]
  assert.throws(()=>unpackExpedition(pack(g,0,summary)),/Bad world frame/)
  j.replacements=[...list,list[0]]
  assert.throws(()=>unpackExpedition(pack(g,0,summary)),/Bad world frame/)
})

test('A recovered paid slot in one kingdom cancels dismissal and takes a normal hire',()=>{
  const {g,b,site,rush,units,fill}=field('dragon','peace')
  fill()
  const pick=rush.replacements![0],other=units[rush.replacements![1].slot]
  other.hp=0
  other.vacantUntil=g.tick
  assert.equal(b.realms!.canRecruit,true)
  assert.equal(rush.act(replaceTarget(site.id,pick)),false)
  assert.equal(site.hired,undefined)
  assert.ok(rush.act(rushTarget(site)))
  assert.equal(other.kind,'fireDrake')
  assert.equal(units[pick.slot].serial,pick.serial)
})

test('Saving and returning retains the new life and prevents a second hire',async()=>{
  const {g,site,rush,save,fill,units}=field()
  fill()
  const pick=rush.replacements![0],target=replaceTarget(site.id,pick)
  assert.ok(rush.act(target))
  const {save:restored}=await CampaignSave.read(await save!.write({intel:{},feed:{}}))
  const b=restored.battle.basin!,next=b.journey!.nations.rush
  assert.equal(b.units(0)[pick.slot].serial,units[pick.slot].serial)
  assert.equal(b.units(0)[pick.slot].kind,'giant')
  assert.equal(next.view.sites.find(s=>s.id===site.id)?.hired,g.tick)
  assert.equal(next.act(target),false)
})

for(const mode of [undefined,'shared'] as const){
  test((mode??'solo')+' · completing a building protects the top regular before the next honor tally',()=>{
    const {g,b,site,rush,fill,units,frame}=field('giant',mode)
    fill()
    const [worker,other]=units
    // Only two ordinary troops remain eligible at this full camp.
    for(const u of units.slice(2))if(u.hp)b.train(u,'healer')
    const [offer,alternate]=rush.replacements!
    assert.equal(offer.slot,worker.slot)
    assert.equal(alternate.slot,other.slot)
    const post=b.land.add(0,-1,'barracks',worker)
    post.progress=1-Number.EPSILON
    g.advance()
    g.advance()
    assert.equal(post.progress,1)
    assert.equal(worker.duty,undefined)
    assert.equal(worker.merit,1)
    assert.equal(b.teams[0].captain,-1)
    const current=replaceTarget(site.id,{...offer,merit:worker.merit})
    assert.deepEqual(frame().basin!.journey!.replacements!.map(c=>c.slot),[other.slot])
    assert.equal(rush.act(current),false)
    assert.ok(rush.act(replaceTarget(site.id,alternate)))
    assert.equal(other.kind,'giant')
    assert.equal(worker.serial,offer.serial)
    assert.equal(worker.merit,1)
  })
}
