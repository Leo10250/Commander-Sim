import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { CampaignSave } from '../src/game/campaignSave'
import { defaultPlan, TYPES, type Scenario } from '../src/game/content'
import { advanceConvoys } from '../src/game/convoy'
import { estate } from '../src/game/estates'
import { trips } from '../src/game/kingsRoad'
import { contain, isWater } from '../src/game/map'
import { planMission, previewMission, verifyMission } from '../src/game/mission'
import { dist2, type Side, type Vec } from '../src/game/model'
import { advanceRoad, homeCart, mountainRoad, startRoad } from '../src/game/mountainRoad'
import { MOUNTAIN_SOURCE } from '../src/game/wealth'
import { atSeal } from '../src/game/roadStorm'
import { sendSquad } from '../src/game/squads'
import { stormStops } from '../src/game/stormRules'
import { pack, unpackExpedition } from '../src/game/wire'
import { withEscorts } from './fieldParty'

type Mode='solo'|'shared'|'peace'|'war'
function world(mode:Mode='solo',seed=351){
  const scenario:Scenario={seed,growth:true,adventure:true,opening:true,look:981,otherLook:756,
    plans:[defaultPlan(),defaultPlan()],expedition:mode==='solo'?undefined:true,
    kingdoms:mode==='peace'||mode==='war'?mode:undefined}
  const g=new Battle(40,1,scenario,true),b=g.basin!,f=b.frontier!,j=b.journey!
  const save=new CampaignSave(g,scenario)
  const step=(n:number)=>{for(let i=0;i<n;i++)g.advance(true)}
  const move=(seat:Side,p:Vec)=>Object.assign(g.captain(seat),{x:p.x,y:p.y,invuln:999})
  const stones=(seat:Side)=>g.asCaptain(seat,()=>estate(b).pack.storm??0)
  const news=(seat:Side)=>g.asCaptain(seat,()=>j.reports.filter(r=>r.kind==='roadStorm'))
  const start=(warning=1)=>{
    b.wild.schedule('storm',warning)
    const e=b.event!
    assert.ok(e?.storm?.length)
    return e
  }
  return {g,b,j,f,save,step,move,stones,news,start}
}

test('A campaign never announces an empty road. Every published seal lies on the named, passable trade link',()=>{
  for(const seed of [351,352,353,1967,31297]){
    const {b,f,start}=world('solo',seed)
    const e=start(12)
    assert.equal(e.storm!.length,e.points.length)
    e.points.forEach((p,i)=>{
      const r=e.storm![i],cart=f.wagons.find(w=>w.from===r.from&&w.to===r.town)
      assert.ok(cart&&cart.kind==='trade'&&cart.load)
      assert.equal(isWater(p,false),false)
      const q={...p}
      contain(q,b,0)
      assert.ok(dist2(p,q)<1)
      assert.ok(r.path.some((a,index)=>{
        if(!index)return false
        const c=r.path[index-1]
        return Math.abs(Math.sqrt(dist2(a,c))-Math.sqrt(dist2(a,p))-Math.sqrt(dist2(p,c)))<.001
      }))
    })
  }
  const {b,f}=world()
  f.wagons.length=0
  b.wild.schedule('storm',1)
  assert.equal(b.event,null)
})

test('A warning permits travel. Only affected carts wait. A saved half-seal releases one road once, the other expires',async()=>{
  const {g,b,f,step,start,move,save}=world()
  const e=start(),[a,c]=e.storm!
  const on=(from:number,to:number)=>f.wagons.find(w=>w.from===from&&w.to===to)!
  const one=on(a.from,a.town),two=on(c.from,c.town)
  const before=trips.get(one)!.at
  step(30)
  assert.ok(trips.get(one)!.at>before&&!one.storm)
  step(36)
  assert.ok(e.active&&one.storm&&two.storm)
  assert.ok(stormStops(b.event,a.town,a.from))
  const at=trips.get(one)!.at
  const free=f.wagons.find(w=>w.kind==='trade'&&!w.storm&&trips.get(w)!.line.length-trips.get(w)!.at>400)!
  const moving=trips.get(free)!.at
  move(0,e.points[0])
  step(120)
  assert.ok(trips.get(free)!.at>moving)
  assert.equal(trips.get(one)!.at,at)
  assert.ok(Math.abs(e.hold![0]-.5)<.001)
  assert.equal(e.storm![0].worked[0],60)
  const {save:resumed}=await CampaignSave.read(await save.write({intel:{},feed:{}}))
  const next=resumed.battle,game=next.basin!,j=game.journey!
  const advance=(n:number)=>{for(let i=0;i<n;i++)next.advance(true)}
  assert.deepEqual(game.event,e)
  const restored=game.frontier!.wagons.find(w=>w.from===one.from&&w.to===one.to)!
  assert.equal(trips.get(restored)?.at,at)
  advance(126)
  assert.equal(game.event!.remaining,1)
  assert.ok(!restored.storm&&trips.get(restored)!.at>at)
  assert.ok(stormStops(game.event,c.from,c.town))
  assert.equal(estate(game).pack.storm,1)
  game.event!.left=.2
  advance(24)
  assert.equal(game.event,null)
  assert.ok(game.frontier!.wagons.every(w=>!w.storm))
  assert.equal(estate(game).pack.storm,1)
  const records=j.reports.filter(r=>r.kind==='roadStorm')
  assert.equal(records.length,2)
  assert.equal(records[0].reward,-1)
  assert.ok(records[1].expired)
  assert.equal(records[1].reward,undefined)
  game.wild.schedule('merchant',1)
  assert.equal(next.tick>g.tick,true)
  assert.equal(next.basin!.event!.name,'merchant')
})

for(const mode of ['shared','peace','war'] as const)test(mode+' · guest and host can each help, time never doubles, rewards respect ownership',()=>{
  const {g,b,start,step,move,news,stones}=world(mode)
  const e=start(),p=e.points[0]
  step(60)
  move(1,p)
  step(72)
  assert.equal(e.storm![0].worked[1],36)
  const remote=g.asCaptain(1,()=>unpackExpedition(pack(g)))
  assert.deepEqual(remote.basin!.event!.points,e.points)
  move(0,p)
  step(60)
  assert.ok(Math.abs(e.hold![0]-.55)<.001)
  assert.deepEqual(e.storm![0].worked,[30,66])
  move(0,{x:p.x+340,y:p.y})
  step(112)
  assert.equal(e.remaining,1)
  assert.equal(stones(1),1)
  assert.equal(stones(0),mode==='shared'?0:1)
  assert.equal(news(0).length,1)
  assert.equal(news(1).length,1)
  assert.equal(g.seatId,0)
  assert.equal(b.event,e)
})

test('A brief visit gives no personal credit. Full stores put the reward in the contributor’s pack',()=>{
  const {g,b,j,f,start,step,move,news,stones}=world('peace')
  const t=f.towns[1]
  g.asCaptain(1,()=>{
    b.land.occupy(t.site,0)
    b.realms!.occupiedSite(t.site,1)
    t.owner=0
    j.seat=t.id
    j.wealth.stores[t.id].stock.storm=9
  })
  const e=start(),p=e.points[0]
  step(60)
  move(0,p)
  step(44)
  move(0,{x:p.x+350,y:p.y})
  move(1,p)
  step(202)
  assert.equal(stones(0),0)
  assert.equal(stones(1),1)
  assert.equal(news(0)[0].reward,undefined)
  assert.equal(news(1)[0].reward,-1)
  assert.equal(j.wealth.stores[t.id].stock.storm,9)
})

test('A real ground dispatch can seal a public marker and return. Captive, airborne and absent units never count',()=>{
  const {g,b,start,step,news}=world('shared')
  withEscorts(g)
  const e=start(),p=e.points[0],h=g.captain(1)
  const u=b.units(0).find(u=>u.captain===1&&u.hp&&!TYPES[u.kind].air)!
  assert.ok(u)
  const kind=u.kind
  Object.assign(u,p,{away:true})
  assert.equal(atSeal(b,p,1),false)
  delete u.away
  u.captive=true
  assert.equal(atSeal(b,p,1),false)
  delete u.captive
  u.kind='scout'
  assert.equal(atSeal(b,p,1),false)
  u.kind=kind
  assert.equal(atSeal(b,p,1),true)
  Object.assign(h,p,{away:true})
  u.x+=160
  assert.equal(atSeal(b,p,1),false)
  h.x+=260
  delete h.away
  const order=g.asCaptain(1,()=>{
    const plan=planMission(b,0,p)
    assert.equal(plan.goal.mission,'guard')
    assert.ok(plan.ground&&!plan.blocked)
    sendSquad(b,h,plan.order,0)
    assert.equal(b.teams[0].squads[plan.id-1]?.seal,e.serial)
    return plan.order
  })
  step(60*9)
  assert.equal(news(1)[0]?.captain,1)
  assert.equal(e.remaining,1)
  g.asCaptain(1,()=>{
    const squad=b.teams[0].squads[order.slot!-1]
    assert.ok(!squad||squad.mission==='return')
    assert.equal(verifyMission(b,0,order),undefined)
  })
})

test('The shared overview never promises a seal dispatch using the other player’s troops',()=>{
  const {g,b,j,start}=world('shared')
  const e=start(),p=e.points[0]
  assert.ok(g.asCaptain(0,()=>j.join({x:p.x+120,y:p.y},'shield')))
  const review=()=>g.asCaptain(1,()=>{
    const frame=unpackExpedition(pack(g))
    return previewMission(frame,0,p)
  })
  assert.equal(review().blocked,'empty')
  g.asCaptain(1,()=>{
    assert.equal(planMission(b,0,p).blocked,'empty')
    assert.ok(j.join({x:p.x-320,y:p.y},'archer'))
  })
  const plan=review()
  assert.equal(plan.blocked,undefined)
  assert.deepEqual(plan.units.map(u=>u.kind),['archer'])
  g.asCaptain(1,()=>{
    sendSquad(b,g.heroes[0],plan.order,0)
    assert.equal(b.teams[0].squads[0]?.seal,e.serial)
  })
  const host=b.units(0).find(u=>u.hp&&!u.captain)!
  const guest=b.units(0).find(u=>u.hp&&u.captain===1)!
  assert.ok(!host.group)
  assert.equal(guest.group,1)
})

test('Frosthaven trade keeps the same passenger, escort and cargo through a storm and unloads only once',()=>{
  const {b,j,f,start,step,move}=world('shared')
  step(6)
  const town=f.towns[1]
  move(0,town)
  j.win(town)
  assert.ok(j.found(-1))
  j.founded=true
  step(6)
  const s=j.pass!
  s.forge={x:town.x,y:town.y,town:town.id,trained:0,built:0}
  const road=s.road=mountainRoad(b,s)
  assert.ok(startRoad(b,road,'Runa','ride'))
  const escort=road.convoy!
  road.phase='home'
  f.wagons.length=0
  const e=start()
  assert.equal(e.storm![0].from,MOUNTAIN_SOURCE)
  assert.equal(e.storm![0].town,town.id)
  const total=e.points.length
  step(66)
  assert.ok(e.active&&road.storm)
  const pos=homeCart(road)!,distance=road.progress,wait=escort.wait
  step(120)
  assert.equal(road.progress,distance)
  assert.deepEqual(homeCart(road,5),pos)
  assert.equal(road.convoy,escort)
  assert.equal(escort.wait,wait)
  assert.equal(road.deliveries,0)
  assert.equal(road.guest,'Runa')
  move(0,e.points[0])
  step(240)
  assert.equal(e.remaining,total-1)
  assert.equal(stormStops(e,MOUNTAIN_SOURCE,town.id),false)
  move(0,homeCart(road)!)
  advanceConvoys(b)
  assert.ok(!escort.paused)
  advanceRoad(b,road)
  assert.ok(!road.storm&&road.progress>distance)
  road.progress=road.length-1
  advanceRoad(b,road)
  advanceRoad(b,road)
  assert.equal(road.deliveries,1)
  assert.equal(road.convoy,undefined)
  assert.equal(town.life!.residents.filter(r=>r.name==='Runa').length,1)
})

test('A named merchant on an escort contract waits on the same route and keeps the same load and contract',()=>{
  const {b,j,f,start,step,move}=world()
  step(138)
  f.wagons.length=0
  const guild=j.nations.princes
  const w=guild.view.merchants.find(w=>w.good&&w.load&&!w.wait&&!w.hiring&&!w.stopped)!
  assert.ok(w)
  move(0,w)
  assert.ok(guild.sign(w.id,w.to,w.good))
  const e=start()
  assert.equal(e.storm![0].from,w.from)
  assert.equal(e.storm![0].town,w.to)
  const before=trips.get(w)!.at
  step(66)
  assert.ok(e.active&&w.storm)
  const at=trips.get(w)!.at,contract=w.contract,good=w.good,purse=w.purse
  assert.ok(at>before)
  step(144)
  assert.equal(trips.get(w)!.at,at)
  assert.equal(w.contract,contract)
  assert.equal(w.good,good)
  assert.equal(w.purse,purse)
  e.left=.1
  step(18)
  assert.equal(b.event,null)
  assert.ok(!w.storm&&trips.get(w)!.at>at)
  assert.equal(w.contract,contract)
})
