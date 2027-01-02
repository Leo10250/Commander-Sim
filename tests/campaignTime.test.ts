import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { Calendar, localEncounter } from '../src/game/calendar'
import { dayNumber, dayPhase, growSettlement, settledProsperity, townSeconds, warSeason } from '../src/game/campaignTime'
import { defaultPlan } from '../src/game/content'
import { initialMuster, musterDue, prepareBatch } from '../src/game/muster'
import { deployTrial } from '../src/game/warTrial'
import { pack, unpackSolo } from '../src/game/wire'

function campaign() {
  return new Battle(40, 1, {
    seed:351, growth:true, adventure:true, opening:true, plans:[defaultPlan(),defaultPlan()],
  }, true)
}

test('Ashwick starts as a village and a trade windfall cannot skip its time at peace', () => {
  const b = campaign().basin!
  assert.ok(b.journey!.memory)
  const t = b.frontier!.towns[1]
  assert.equal(t.rank,1)
  assert.equal(townSeconds(t),480)
  t.danger = false
  let tick = 0
  const step = (n:number) => {
    for(let i=0;i<n;i++)growSettlement(t,tick+=60,1)
  }
  step(479)
  assert.equal(t.prosperity,460)
  assert.equal(t.rank,1)
  assert.equal(settledProsperity(t),134)
  t.danger = true
  step(75)
  assert.equal(townSeconds(t),1)
  t.danger = false
  step(1)
  assert.equal(t.rank,2)
  assert.equal(settledProsperity(t),135)
  assert.equal(townSeconds(t),720)
  step(719)
  assert.equal(t.rank,2)
  step(1)
  assert.equal(t.rank,3)
  assert.equal(townSeconds(t),1200)
})

test('An eight-minute day has four phases, with fewer arrivals and slower work overnight', () => {
  assert.deepEqual([0,120,240,360,480].map(s=>dayPhase(s*60)),[0,1,2,3,0])
  assert.equal(dayNumber(480*60),2)
  const dawn = {...campaign().basin!.frontier!.towns[1],danger:false,population:8,prosperity:50}
  const night = {...dawn}
  for(let i=1;i<=50;i++){
    growSettlement(dawn,i*60,0)
    growSettlement(night,(360+i)*60,0)
  }
  assert.deepEqual([dawn.population,night.population],[10,9])
  assert.deepEqual([dawn.prosperity,night.prosperity],[53,51])
})

test('Refugees settle before they establish a quarter. The same busy crossing takes several days to mature',()=>{
  const g=campaign(),b=g.basin!,ash=b.frontier!.towns[1]
  ash.danger=false
  ash.settling={from:0,culture:'raider',seconds:0}
  for(let s=1;s<120;s++)growSettlement(ash,s*60,0)
  assert.equal(ash.quarter,undefined)
  growSettlement(ash,120*60,0)
  assert.equal(ash.quarter,'raider')
  const prince=b.journey!.nations.princes, wagon=b.frontier!.wagons[0]
  for(let i=0;i<12;i++)prince.market(100,wagon)
  const city=prince.view.city!
  assert.equal(city.rank,1)
  g.tick+=12*3600
  prince.market(100,wagon)
  prince.market(100,wagon)
  assert.equal(city.rank,2)
  g.tick+=8*3600
  prince.market(100,wagon)
  assert.equal(city.rank,3)
  g.tick+=12*3600
  prince.market(100,wagon)
  assert.equal(city.rank,4)
})

test('The rank change reaches the player and the walls together, once', () => {
  const g=campaign()
  deployTrial(g,'ashwick')
  const t=g.basin!.frontier!.towns[1]
  t.safeSeconds=478
  t.prosperity=400
  const next=()=>{
    do {g.advance()} while(g.tick%60 && g.outcome===null)
    return unpackSolo(pack(g)).basin!
  }
  const village=next()
  assert.equal(village.frontier!.towns[1].rank,1)
  assert.equal(village.sites[t.site].prosperity,134)
  const town=next()
  assert.equal(town.frontier!.towns[1].rank,2)
  assert.equal(town.sites[t.site].prosperity,135)
  const reports=next().journey!.reports!.filter(q=>q.kind==='townGrowth')
  assert.equal(reports.length,1)
  assert.equal(reports[0].town,t.id)
  assert.equal(reports[0].rank,2)
})

test('A rich rival waits for the founding and both kingdoms must spend time in each era', () => {
  const g = campaign(), b = g.basin!
  for(const team of b.teams)team.points=500
  const eras=()=>b.teams.map(t=>t.era)
  g.tick=8*3600
  g.advance()
  g.advance()
  assert.deepEqual(eras(),[0,0])
  b.journey!.founded=true
  g.advance()
  g.advance()
  assert.deepEqual(eras(),[1,1])
  g.tick+=12*3600-4
  g.advance()
  g.advance()
  assert.deepEqual(eras(),[1,1])
  g.advance()
  g.advance()
  assert.deepEqual(eras(),[2,2])
  g.advance()
  assert.deepEqual(eras(),[2,2])
  g.tick+=20*3600
  g.advance()
  g.advance()
  assert.deepEqual(eras(),[3,3])
})

test('War waits until Day 3 and gives a newly founded kingdom at least one day',()=>{
  const minute=3600
  assert.equal(warSeason(16*minute-1,0),false)
  assert.equal(warSeason(16*minute,0),true)
  assert.equal(warSeason(18*minute,14*minute),false)
  assert.equal(warSeason(22*minute,14*minute),true)
})

test('Camp levies muster two per minute and the campaign calendar respects the current era', () => {
  const m = initialMuster()
  assert.equal(prepareBatch(m,0,1,true),false)
  assert.equal(musterDue(m,1,true),60)
  assert.equal(prepareBatch(m,0,1801,true),false)
  assert.equal(prepareBatch(m,0,3601,true),true)
  assert.equal(m.staged,2)
  const calendar = new Calendar(()=>0.5)
  assert.equal(calendar.due(90,false,true,0),undefined)
  const first=calendar.due(110,false,true,0)!
  assert.ok(localEncounter(first.name))
  const region=calendar.due(305,false,true,0)!
  assert.equal(localEncounter(region.name),false)
  assert.equal(region.stage,0)
  assert.equal(localEncounter(calendar.due(550,false,true,1)!.name),true)
  assert.equal(calendar.due(730,false,true,1)!.stage,1)
})
