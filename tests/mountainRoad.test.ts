import assert from 'node:assert/strict'
import test from 'node:test'
import type { Basin } from '../src/game/basin'
import { Battle } from '../src/game/battle'
import { CampaignSave } from '../src/game/campaignSave'
import { defaultPlan,type Scenario } from '../src/game/content'
import { passOrder } from '../src/game/mountainPass'
import { advanceRoad,homeCart,mountainCart,mountainRoad,type MountainRoad } from '../src/game/mountainRoad'
import { trunk } from '../src/game/kingsRoad'
import { MID } from '../src/game/model'
import { deployTrial } from '../src/game/warTrial'
import { MOUNTAIN_SOURCE,stock } from '../src/game/wealth'

function start(trial:'frontier'|'pass'='frontier'){
  const scenario:Scenario={growth:true,adventure:true,opening:true,plans:[defaultPlan(),defaultPlan()],seed:351}
  const g=new Battle(40,1,scenario,true)
  const save=new CampaignSave(g,scenario,trial)
  deployTrial(g,trial)
  const b=g.basin!
  return {g,b,save,s:b.journey!.pass!}
}

// Follow the actual cart between stops without simulating unrelated overworld battles.
function rideTo(b:Basin,phase:MountainRoad['phase']){
  const r=b.journey!.pass!.road!
  for(let i=0;i<300*60&&r.phase!==phase;i++){
    b.game.tick++
    advanceRoad(b,r)
  }
  assert.equal(r.phase,phase)
}

test('A gate visit resumes with one moving cart and keeps the original victory on repeat visits',async()=>{
  const {g,b,s,save}=start()
  assert.equal(s.log?.outcome,'won')
  assert.ok(s.log.veteran&&s.road?.veteran)
  assert.equal(s.road.leader,s.log.veteran.name)
  assert.equal(s.road.town,s.forge!.town)
  Object.assign(g.heroes[0],s.gate)
  assert.equal(passOrder(b,'prepare'),false)
  assert.ok(passOrder(b,'visit')&&passOrder(b,'all'))
  const p=s.expedition!
  assert.ok(p.troops.length&&p.village&&!p.siege&&!p.foes.length)
  assert.equal(passOrder(b,'tova'),false)
  assert.ok(passOrder(b,'market')&&passOrder(b,'runa'))
  for(let i=0;i<10;i++)g.advance(true)
  assert.equal(s.road.phase,'toGate')
  assert.ok(s.road.progress>0&&mountainCart(s.road)&&!homeCart(s.road))

  const {save:resumed}=await CampaignSave.read(await save.write({intel:{},feed:{}}))
  const game=resumed.battle,world=game.basin!,j=world.journey!,pass=j.pass!,road=pass.road!
  assert.equal(pass.expedition!.peace,road)
  assert.deepEqual(road,s.road)
  assert.equal(road.guest,'Runa')
  game.advance(true)
  assert.ok(road.progress>s.road.progress)
  const progress=road.progress
  assert.ok(passOrder(world,'withdraw')&&passOrder(world,'return'))
  assert.ok(!pass.panel&&!pass.expedition)
  game.advance(true)
  assert.ok(road.progress>progress)

  const town=world.frontier!.towns[road.town],life=town.life!,store=j.wealth.stores[town.id]
  const population=town.population,trade=life.trade,steel=stock(store,'steel'),fruit=stock(store,'fruit')
  rideTo(world,'home')
  assert.ok(homeCart(road)&&!mountainCart(road))
  assert.ok(!life.residents.some(r=>r.name==='Runa'))
  rideTo(world,'return')
  assert.equal(road.deliveries,1)
  assert.equal(road.cargo,'fruit')
  assert.equal(stock(store,'fruit'),fruit-1)
  assert.equal(stock(store,'steel'),steel+1)
  assert.equal(store.last?.from,MOUNTAIN_SOURCE)
  assert.equal(road.settled,game.tick)
  assert.equal(town.population,population+1)
  rideTo(world,'rest')
  assert.equal(road.trips,1)
  assert.equal(road.marketGood,'fruit')
  assert.equal(road.event?.report.event,'market')
  assert.ok(passOrder(world,'visit')&&passOrder(world,'friends')&&passOrder(world,'market'))
  assert.equal(passOrder(world,'ivar'),false)
  assert.ok(passOrder(world,'return'))
  assert.equal(passOrder(world,{forge:0}),false)
  assert.deepEqual(pass.forge,s.forge)
  assert.deepEqual(pass.log,s.log)
  assert.equal(j.legion.view!.story.filter(e=>e.kind==='rise').length,1)
  assert.equal(life.residents.filter(r=>r.name==='Tova').length,1)
  assert.equal(life.residents.find(r=>r.name==='Tova')?.from,MOUNTAIN_SOURCE)
  rideTo(world,'toGate')
  rideTo(world,'rest')
  assert.equal(road.trips,2)
  assert.equal(road.event?.report.event,'houses')
  assert.equal(road.deliveries,2)
  assert.equal(life.trade,trade+2)
  assert.equal(town.population,population+1)
  assert.deepEqual(life.residents.filter(r=>r.highland).map(r=>r.name),['Runa'])
})

test('A trade-only wagon waits for safe passage, sells excess steel and can bring Ivar on its next trip',()=>{
  const {b,s}=start()
  const road=s.road!,town=b.frontier!.towns[road.town],n=b.journey!.nations,store=n.view.stores[town.id]
  const population=town.population,coins=n.crown.view.coins
  store.stock.steel=9
  store.stock.fruit=1
  assert.ok(passOrder(b,'visit')&&passOrder(b,'friends')&&passOrder(b,'market')&&passOrder(b,'trade'))
  assert.ok(passOrder(b,'market')&&passOrder(b,'return'))
  rideTo(b,'home')
  advanceRoad(b,road)
  const location=homeCart(road)
  town.danger=true
  advanceRoad(b,road)
  assert.equal(road.stopped,'danger')
  assert.equal(road.event?.report.event,'blocked')
  town.danger=false
  town.owner=1
  advanceRoad(b,road)
  assert.equal(road.stopped,'occupied')
  town.owner=0
  n.crown.order('embargo',town.id)
  advanceRoad(b,road)
  assert.equal(road.stopped,'closed')
  assert.deepEqual(homeCart(road,1),location)
  assert.equal(road.deliveries,0)
  n.crown.order('embargo',town.id)
  advanceRoad(b,road)
  assert.equal(road.stopped,undefined)
  assert.equal(road.event?.report.event,'resumed')
  assert.notDeepEqual(homeCart(road),location)
  rideTo(b,'rest')
  assert.equal(n.crown.view.coins,coins+1)
  assert.equal(stock(store,'steel'),9)
  assert.equal(stock(store,'fruit'),1)
  assert.equal(road.settled,undefined)
  assert.equal(town.population,population)
  assert.ok(passOrder(b,'visit')&&passOrder(b,'friends')&&passOrder(b,'market')&&passOrder(b,'ivar'))
  rideTo(b,'return')
  assert.equal(road.deliveries,2)
  assert.equal(town.population,population+1)
  assert.equal(town.life!.residents.find(r=>r.name==='Ivar')?.craft,'harvest')
})

test('A far-bank forge uses the kingdom bridge and the surveyed bypass after a breach',()=>{
  const {b,s}=start()
  const crossing=trunk()!
  const town=b.frontier!.towns[crossing.from]
  b.sites[town.site].owner=town.owner=0
  town.orcs=town.danger=false
  s.forge!.town=crossing.from
  const road=mountainRoad(b,s)
  const uses=(y:number)=>road.path.some(p=>p.x===MID.x&&p.y===y)
  assert.ok(uses(crossing.bridge))
  s.road=road
  road.phase='toGate'
  b.journey!.walking.breaches.push({y:crossing.bridge,at:0,until:60*48})
  rideTo(b,'home')
  assert.ok(!uses(crossing.bridge))
  assert.ok(uses(crossing.alternate))
})

test('A saved forge predating the road opens a peaceful route even without a veteran or a lake rescue',async()=>{
  const {b,s,save}=start('pass')
  assert.ok(passOrder(b,'prepare')&&passOrder(b,'friends'))
  s.expedition!.village=true
  s.expedition!.outcome='won'
  assert.ok(passOrder(b,'return')&&passOrder(b,{forge:1}))
  assert.ok(!s.log?.veteran&&!s.book?.used.lake)
  delete b.frontier!.towns[1].life!.residents.find(r=>r.name==='Tova')!.from
  delete s.road
  const {save:resumed}=await CampaignSave.read(await save.write({intel:{},feed:{}}))
  const game=resumed.battle,world=game.basin!,pass=world.journey!.pass!
  for(let i=0;i<6;i++)game.advance(true)
  assert.deepEqual(pass.forge,s.forge)
  assert.equal(pass.road?.leader,'Liv')
  assert.equal(world.frontier!.towns[1].life!.residents.find(r=>r.name==='Tova')?.from,MOUNTAIN_SOURCE)
  assert.equal(pass.road.phase,'waiting')
  assert.ok(passOrder(world,'visit')&&passOrder(world,'field'))
  assert.equal(pass.expedition!.peace,pass.road)
  assert.equal(pass.expedition!.foes.length,0)
})
