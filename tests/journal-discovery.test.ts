import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { CELL, COLS, sight, tuskerReport } from '../src/game/vision'
import { pack, unpackSolo } from '../src/game/wire'
import { councilTown, townName } from '../src/view/frontierText'
import { siteName } from '../src/view/insight'
import { councilHint, tales, TrailTracker } from '../src/view/trails'

function opening(){
  const g=new Battle(40,1,{seed:351,growth:true,adventure:true,opening:true,plans:[defaultPlan(),defaultPlan()]},true)
  for(let i=0;i<6;i++)g.advance()
  const f=unpackSolo(pack(g)),v=f.basin!,j=v.journey!,r=v.frontier!.rescue!,o=j.opening!
  const tracker=new TrailTracker()
  const lead=()=>{
    tracker.update(f)
    return tracker.tracked!
  }
  return {f,j,r,o,tracker,lead,towns:v.frontier!.towns}
}

test('A council lead tracks the actual deed, then returns to the square. Schools alone do not qualify.',()=>{
  const {f,j,o,towns,tracker,lead}=opening()
  const fort=towns.find(t=>t.orcs)!
  j.pledged=[0,1]
  towns[0].owner=towns[1].owner=0
  j.seat=o.town=0
  o.result='saved'
  j.schools=['healer']
  j.envoy={x:towns[1].x,y:towns[1].y,arrived:false,from:1}
  j.founding!.progress=.35
  j.founding!.fort=fort.id
  assert.match(lead().hint,/35%/)
  assert.match(lead().story,/Free Towns/)
  j.envoy.arrived=true
  tracker.follow(f,'deed/orcHunter')
  assert.equal(lead().place,fort)
  assert.equal(tracker.pages(f).filter(e=>e.kind==='deed').length,1)
  j.founding!.deeds.orcHunter={town:fort.id,at:80}
  assert.equal(lead().place,towns[0])
  assert.match(lead().story,/Iron Clans/)
  assert.doesNotMatch(lead().story,/Orchard Crown/)
  j.founding!.blocked='danger'
  assert.ok(lead().urgent)
  assert.equal(lead().action,'council')
})

test('A missed wagon offers a solo route, then points at the available pledge',()=>{
  const {j,r,lead,towns}=opening()
  r.phase='missed'
  assert.equal(lead().place,towns[0])
  const town=j.prospects.find(id=>id!==0)!
  j.offers=[town]
  assert.equal(lead().place,towns[town])
  assert.equal(lead().action,'pledge')
})

test('An unsigned offer is optional. A raid interrupts an escort, then the signed cart and pinned shrine resume in order',()=>{
  const {f,j,r,o,tracker,lead,towns}=opening()
  r.phase='company'
  j.escort=true
  const cart=j.wealth!.princes.merchants.find(w=>w.hiring)!
  cart.wait=0
  const sites=j.forgotten!.shrines
  sites[0].seen=sites[1].seen=true
  j.discoveries=['gods']
  assert.equal(lead().place,towns[0])
  const pages=tracker.pages(f)
  assert.equal(pages.find(p=>p.kind==='escort')?.action,'barter:escort:'+cart.id)
  const shrine=pages.find(p=>p.kind==='gods')!
  tracker.select(shrine)
  assert.equal(lead().target,shrine.target)
  delete cart.hiring
  cart.contract=f.tick
  assert.equal(lead().place,cart)
  cart.ambushed=true
  assert.equal(lead().urgent,true)
  delete cart.ambushed
  assert.ok(!lead().urgent)
  j.seat=o.town=0
  o.raid={x:500,y:700,at:f.tick,from:2,to:0,progress:.3,count:4,fighting:false}
  assert.equal(lead().urgent,true)
  assert.equal(lead().place,towns[0])
  assert.match(lead().hint,/from the frontier/)
  sight(f,0)[Math.floor(o.raid.y/CELL)*COLS+Math.floor(o.raid.x/CELL)]=2
  assert.equal(lead().place,o.raid)
  const origin=towns[o.raid.from]
  sight(f,0)[Math.floor(origin.y/CELL)*COLS+Math.floor(origin.x/CELL)]=1
  assert.ok(lead().hint.includes(townName(towns[2])))
  o.raid.fighting=true
  assert.equal(lead().place,towns[0])
  delete o.raid
  o.result='saved'
  assert.equal(lead().place,cart)
  delete cart.contract
  j.discoveries.unshift('dragon')
  assert.equal(lead().target,shrine.target)
  const earned=sites.find(s=>'shrine/'+s.kind===shrine.target)!
  earned.earned=f.tick
  assert.notEqual(tracker.pages(f).find(p=>p.kind==='gods')!.target,shrine.target)
  assert.equal(lead().kind,'kingdom')
})

test('Escort orders follow the cargo through separation, attack, theft and recovery',()=>{
  const {f,j,lead}=opening()
  const cart=j.wealth!.princes.merchants.find(w=>w.hiring)!
  delete cart.hiring
  cart.contract=f.tick
  cart.unguarded=true
  assert.equal(lead().mark,'Catch up!')
  cart.ambushed=true
  assert.equal(lead().mark,'Defend Miko!')
  const thief={id:98765,kind:'raider' as const,x:cart.x+120,y:cart.y,hp:10,max:10,dir:0,hit:0,mark:0}
  delete cart.good
  cart.thief=thief.id
  assert.equal(lead().mark,'Cargo stolen!')
  assert.equal(lead().place,cart)
  f.basin!.creatures.push(thief)
  assert.equal(lead().place,thief)
  assert.equal(lead().mark,'Stop thief!')
  delete cart.thief
  delete cart.ambushed
  cart.unguarded=false
  cart.good='fruit'
  assert.equal(lead().mark,'Escort Miko')
  assert.equal(lead().place,cart)
  assert.ok(!lead().urgent)
})

test('A lost first town keeps the reclaim goal even if another town has become the seat',()=>{
  const {o,j,towns,lead}=opening()
  o.town=0
  j.seat=1
  o.result='lost'
  const retake=lead()
  assert.equal(retake.place,towns[0])
  assert.equal(retake.action,'pledge')
})

test('A side trip past another settlement keeps the original pledge until that offer is unavailable',()=>{
  const {f,j,towns,o,tracker,lead}=opening()
  j.seat=o.town=0
  o.result='saved'
  j.pledged=[0]
  j.prospects=j.offers=[1,3]
  j.discoveries=['dragon']
  const approach=(id:number)=>Object.assign(f.heroes[0],{x:towns[id].x,y:towns[id].y})
  approach(1)
  assert.equal(lead().place,towns[1])
  tracker.select(tracker.pages(f).find(p=>p.kind==='dragon')!)
  approach(3)
  assert.equal(lead().kind,'dragon')
  j.dragon.stage='carried'
  assert.equal(lead().place,towns[1])
  assert.equal(lead().place,towns[1])
  j.prospects=j.offers=[3]
  assert.equal(lead().place,towns[3])
})

test('Only personal encounters fill the journal and the road to the throne keeps its first slot', () => {
  const g = new Battle(40, 1, {
    seed: 351, growth: true, adventure: true, plans: [defaultPlan(), defaultPlan()],
  }, true)
  const h = g.heroes[0], b = g.basin!, j = b.journey!
  const visit = (p: {x:number; y:number}) => {
    Object.assign(h, { x:p.x, y:p.y })
    for (let i=0; i<6; i++) g.advance()
    return unpackSolo(pack(g))
  }
  const start = visit(j.regalia.rivalPosition!)
  assert.deepEqual(tales(start).map(t=>t.kind), ['kingdom'])
  assert.equal(tuskerReport(start.basin!), undefined)

  const drums = visit(b.frontier!.horde!.view.drumsAt!)
  assert.deepEqual(tales(drums).map(t=>t.kind), ['kingdom','drum'])
  const king = visit(j.regalia)
  assert.deepEqual(tales(king).map(t=>t.kind), ['kingdom','drum','blades'])
  const nest = visit(j.dragon.nest)
  assert.deepEqual(tales(nest).map(t=>t.kind), ['kingdom','drum','blades','dragon'])
  assert.equal(nest.basin!.journey!.dragon.stage, 'carried')

  const discoveredAt = j.discoveredAt
  h.hp = 0
  const dropped = visit(h)
  const routes = tales(dropped)
  assert.deepEqual(routes.map(t=>t.kind), ['kingdom','drum','blades','dragon'])
  assert.equal(j.discoveredAt, discoveredAt)
  assert.deepEqual(routes[3].place, dropped.basin!.journey!.dragon.egg)
})

test('An east-bank coronation names the same town on the map and in the journal, even from afar', () => {
  const g = new Battle(40, 1, {
    seed: 351, growth: true, adventure: true, plans: [defaultPlan(), defaultPlan()],
  }, true)
  const b = g.basin!, j = b.journey!
  const forge = b.frontier!.towns.find(p => p.site === 5)!
  b.land.occupy(0, 0)
  b.land.occupy(forge.site, 0)
  j.seat = forge.id
  j.schools.push('wolfRider')
  for (let i=0; i<6; i++) g.advance()
  const f = unpackSolo(pack(g)), v = f.basin!
  assert.equal(v.journey!.town, -1)
  assert.equal(councilTown(v)?.id, forge.id)
  assert.equal(siteName(v, forge.site), townName(forge))
  assert.equal(tales(f)[0].mark, siteName(v, forge.site))
  assert.notEqual(siteName(v, 4), siteName(v, 5))
  assert.ok(councilHint(f))
  delete v.journey!.envoy
  assert.equal(councilTown(v), undefined)
  assert.equal(councilHint(f), undefined)
})
