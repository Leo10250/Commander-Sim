import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { guestOrder } from '../src/game/adventureOrders'
import { rushHands, rushPrizes, rushTarget, type RushSite } from '../src/game/goldrush'
import { baseLimit } from '../src/game/muster'
import { pack, unpackSolo, unpackExpedition } from '../src/game/wire'
import { hireTarget } from '../src/game/workshop'
import { compareTraining } from '../src/view/workshopTraining'
import { fieldActions } from '../src/view/fieldActions'
import { RoadFeed } from '../src/view/roadFeed'
import { t } from '../src/i18n'

function field(coop=false){
  const g=new Battle(40,1,{seed:351,growth:true,adventure:true,opening:true,
    ...(coop?{expedition:true,kingdoms:'peace' as const}:{}),plans:[defaultPlan(),defaultPlan()]},true)
  const b=g.basin!, j=b.journey!, h=g.heroes[0]
  const frame=()=>coop?unpackExpedition(pack(g)):unpackSolo(pack(g))
  const camp=(kind:RushSite['kind'])=>{
    const site:RushSite={x:g.heroes[0].x,y:g.heroes[0].y,id:91,at:0,kind,stage:2,
      claimed:true,known:true,stock:3,cut:3,sold:0,changed:0}
    j.nations.rush.view.sites.push(site)
    return site
  }
  return {g,b,j,h,frame,camp}
}

test('A full horn preserves a duplicate mine reward without preventing recruitment',()=>{
  const {b,j,frame,camp}=field(), site=camp('dragon')
  site.claimed=false
  j.hoard.found.push(rushPrizes[site.kind])
  const offer=()=>fieldActions(frame()).find(a=>a.id===rushTarget(site))!
  b.teams[0].horn=37
  assert.match(offer().detail!,/37% → 100%/)
  assert.match(offer().context!,/one reward|这次奖励/)
  assert.doesNotMatch(offer().context!,/graves|遗骸/)
  b.teams[0].horn=100
  assert.equal(offer(),undefined)
  assert.equal(j.nations.rush.act(rushTarget(site)),false)
  assert.equal(site.claimed,false)
  assert.ok(fieldActions(frame()).some(a=>a.id===rushTarget(site,true)))
  assert.ok(j.nations.rush.act(rushTarget(site,true)))
  assert.equal(site.claimed,false)
  assert.equal(offer(),undefined)
  b.teams[0].horn=72
  assert.match(offer().detail!,/72% → 100%/)
  assert.ok(j.nations.rush.act(rushTarget(site)))
  assert.equal(site.claimed,true)
  assert.equal(b.teams[0].horn,100)
})

for(const kind of ['dragon','giant','wreck'] as const){
  test('F hires one '+kind+' specialist and reports it before ambient news',()=>{
    const {g,b,j,frame,camp}=field()
    const site=camp(kind), role=rushHands[kind]
    const offer=fieldActions(frame()).find(a=>a.id===rushTarget(site))!
    assert.ok(offer.label.includes(t(role))&&offer.detail)
    assert.ok(offer.message?.type==='barter'&&offer.message.target===offer.id)
    j.report({kind:'crown'})
    j.nations.act(offer.message.target)
    assert.equal(site.hired,g.tick)
    assert.equal(b.units(0).filter(u=>u.hp&&u.kind===role).length,1)
    const result=new RoadFeed().update(g.round,g.tick,frame().basin!.journey!.reports!,false)
    assert.ok(result?.kind==='specialist'&&result.role===role)
    assert.ok(!fieldActions(frame()).some(a=>a.id===offer.id))
    j.nations.act(offer.message.target)
    assert.equal(b.units(0).filter(u=>u.hp&&u.kind===role).length,1)
    const expired=j.reports.at(-1)
    assert.ok(expired?.kind==='changed'&&expired.hireIssue==='camp')
  })
}

test('Expired and full camp offers never spend the next reward',()=>{
  const {b,h,j,frame,camp}=field(), site=camp('dragon')
  const target=rushTarget(site)
  site.claimed=false
  j.nations.act(target)
  assert.equal(site.claimed,false)
  site.claimed=true
  const team=b.teams[0]
  for(let i=team.muster!.entered;i<baseLimit(team.era);i++)assert.ok(j.join(h,'archer'))
  const full=fieldActions(frame()).find(a=>a.id===target)!
  assert.ok(full.detail&&full.context&&!full.message)
  j.nations.act(target)
  const failure=j.reports.at(-1)
  assert.ok(failure?.kind==='changed'&&failure.hireIssue==='roster')
  assert.equal(site.hired,undefined)
})

test('A guest gets the camp recruit, a private receipt and their own replacement slot',()=>{
  const {g,b,j,frame,camp}=field(true)
  g.asCaptain(1,()=>{
    const site=camp('giant')
    site.captain=1
    const offer=fieldActions(frame()).find(a=>a.id===rushTarget(site))!
    assert.ok(offer.message?.type==='barter'&&guestOrder(offer.message,g))
    assert.equal(guestOrder({...offer.message,target:'other'},g),false)
    j.nations.act(offer.message.target)
    assert.ok(b.units(0).some(u=>u.hp&&u.kind==='giant'&&u.captain===1))
    assert.ok(frame().basin!.journey!.reports!.some(e=>e.kind==='specialist'))
    const r=b.realms!
    while(r.population()<r.limit)assert.ok(j.join(site,'archer'))
    assert.equal(r.view().canRecruit,false)
    const fallen=b.units(0).find(u=>u.kind==='archer'&&u.captain===1)!
    fallen.hp=0
    fallen.vacantUntil=g.tick+1
    assert.equal(r.view().canRecruit,false)
    g.tick++
    assert.equal(r.view().canRecruit,true)
  })
  assert.ok(!frame().basin!.journey!.reports!.some(e=>e.kind==='specialist'))
})

test('A nearby town opens recruitment once, and a lost supply blocks a stale hire',()=>{
  const {b,j,h,frame}=field(), town=b.frontier!.towns.find(t=>t.site===4)!
  b.land.occupy(town.site,0)
  town.owner=0
  Object.assign(h,{x:town.x,y:town.y})
  const q=j.guilds.open(town)!
  q.unit='mercy'
  j.guilds.view.observed=['mercy']
  q.made=2
  j.nations.view.stores[town.id].stock.fruit=1
  const snapshot=frame()
  const nearby=fieldActions(snapshot).filter(a=>a.town===town.id)
  assert.equal(nearby.length,1)
  assert.equal(nearby[0].id,'stock')
  assert.match(nearby[0].detail!,/Moonfruit|月果/)
  const target=hireTarget(q,0)
  assert.equal(compareTraining(snapshot,town,q)[0].action?.id,target)
  delete j.nations.view.stores[town.id].stock.fruit
  j.guilds.act(false,target)
  const result=j.reports.at(-1)
  assert.ok(result?.kind==='changed'&&result.hireIssue==='supplies')
  assert.equal(q.made,2)
  assert.equal(q.call,undefined)
})
