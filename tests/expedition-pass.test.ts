import assert from 'node:assert/strict'
import test from 'node:test'
import { guestOrder } from '../src/game/adventureOrders'
import { advanceConvoys } from '../src/game/convoy'
import { advanceRoad } from '../src/game/mountainRoad'
import { Battle } from '../src/game/battle'
import { CampaignSave } from '../src/game/campaignSave'
import { defaultPlan, type Scenario } from '../src/game/content'
import { Button, dist2, neutral, SIDES, type Kingdoms, type Side } from '../src/game/model'
import { passOrder, type PassOrder } from '../src/game/mountainPass'
import { makePassTroop, passTargets, SITES } from '../src/game/passBattle'
import { below, watches } from '../src/game/foundry'
import { pack, unpackExpedition } from '../src/game/wire'
import { passCard } from '../src/view/passCards'
import { withEscorts } from './fieldParty'

function room(kingdoms?:Kingdoms){
  const scenario:Scenario={seed:351,growth:true,adventure:true,opening:true,expedition:true,kingdoms,
    plans:[defaultPlan(),defaultPlan()],look:981,otherLook:756}
  const g=new Battle(40,1,scenario,true),b=g.basin!,j=b.journey!,towns=b.frontier!.towns
  const save=new CampaignSave(g,scenario)
  withEscorts(g)
  const step=(n=6)=>{for(let i=0;i<n;i++)g.advance()}
  step()
  const town=towns[1],capital=kingdoms?towns[12]:town
  function found(seat:Side){
    g.asCaptain(seat,()=>{
      const place=seat?town:capital
      Object.assign(g.heroes[0],{x:place.x,y:place.y})
      if(!kingdoms)j.win(place)
      assert.ok(j.found(-1))
      j.founded=true
    })
    step()
  }
  found(kingdoms?1:0)
  const pass=(seat:Side)=>g.asCaptain(seat,()=>j.pass!)
  const order=(seat:Side,order:PassOrder)=>g.asCaptain(seat,()=>passOrder(b,order))
  const frame=(seat:Side)=>g.asCaptain(seat,()=>unpackExpedition(pack(g)))
  const enter=(seat:Side,choice:'all'|'field'|'friends'='all')=>{
    const s=pass(seat)
    Object.assign(g.captain(seat),s.gate)
    assert.ok(order(seat,s.forge?'visit':'prepare'))
    assert.ok(order(seat,choice))
    assert.ok(s.expedition)
    return s.expedition
  }
  // A single surviving guardsman lands the last hit using the live combat
  // loop. No artificial outcome or entitlement is inserted into the journal.
  const finish=(seat:Side)=>{
    const p=pass(seat).expedition!
    Object.assign(p.hero,{x:SITES.boss.x-68,y:SITES.boss.y})
    Object.assign(p.boss,{active:true,hp:1,open:120})
    const u=makePassTroop({kind:'warrior',slot:1023,hp:150,max:150},{x:p.boss.x-23,y:p.boss.y})
    u.local=true
    p.troops.push(u)
    step(1)
    assert.equal(u.kills,1)
    assert.equal(p.outcome,'won')
  }
  const market=(seat:Side)=>{
    const p=enter(seat,'friends')
    assert.ok(p.peace)
    assert.ok(order(seat,'market'))
  }
  return {g,b,j,pass,town,capital,step,order,frame,found,enter,finish,market,save}
}

test('A guest can cross alone, pause on a local map, then return with the same surviving soldiers',()=>{
  const {g,b,pass,step,order,frame,enter}=room()
  const message=(order:unknown)=>guestOrder({type:'pass',round:g.round,order},g)
  assert.ok(message('prepare')&&message({forge:1})&&message({watch:'intercept'}))
  assert.ok(message({shipment:'runa',protection:'ride'}))
  assert.ok(message({shipment:'ivar',protection:{slot:3,serial:4}}))
  for(const op of ['defend','toGate',null,{forge:-1},{forge:1,captain:0},
    {shipment:'runa',protection:{slot:1,serial:-1}},{shipment:'runa',protection:{slot:1,serial:2,captain:0}}])
    assert.equal(message(op),false)
  assert.notEqual(pass(0),pass(1))
  const p=enter(1)
  const roster=pass(1).lineup!
  assert.ok(roster.length)
  assert.ok(roster.every(r=>b.units(0)[r.slot].captain===1&&b.units(0)[r.slot].away))
  assert.ok(b.units(0).every(u=>u.captain!==0||!u.away))
  assert.equal(pass(0).expedition,undefined)
  const before=g.tick,at={x:p.hero.x,y:p.hero.y}
  g.asCaptain(1,()=>g.input(0,{...neutral(),dx:1}))
  step(12)
  assert.equal(g.tick,before+12)
  assert.equal(p.tick,12)
  assert.ok(dist2(at,p.hero)>0)
  assert.ok(order(1,'route'))
  assert.equal(frame(1).basin!.journey!.pass!.panel,'route')
  assert.equal(frame(0).basin!.journey!.pass!.panel,undefined)
  step(6)
  assert.equal(g.tick,before+18)
  assert.ok(order(1,'resume'))
  assert.ok(order(1,'withdraw'))
  assert.ok(order(1,'return'))
  assert.equal(pass(1).log?.returned,roster.length)
  assert.equal(pass(1).log?.outcome,'retreat')
  assert.ok(roster.every(r=>!b.units(0)[r.slot].away&&!b.units(0)[r.slot].captive))
  assert.ok(order(1,'finish'))
})

test('A shared expedition ticks enemies once and lets either hero claim one shared forge and real passenger',()=>{
  const {g,pass,step,order,frame,enter,finish,market,town}=room()
  const first=enter(0,'friends')
  step(11)
  const second=enter(1)
  assert.equal(first.boss,second.boss)
  assert.equal(first.tick,second.tick)
  const foe=first.foes[0]
  foe.cooldown=90
  const start=first.tick
  assert.ok(order(1,'route'))
  step(4)
  assert.equal(first.tick,start+4)
  assert.equal(second.tick,start+4)
  assert.equal(foe.cooldown,86)
  assert.equal(frame(0).basin!.journey!.pass!.expedition!.companion!.rival,false)
  assert.equal(first.companion?.hero,second.hero)
  assert.equal(passTargets(first).includes(second.hero),false)
  assert.ok(order(1,'resume'))
  finish(1)
  assert.equal(first.outcome,'won')
  for(const seat of SIDES){
    assert.ok(order(seat,'return'))
    assert.ok(pass(seat).charged)
    assert.equal(pass(seat).tradeOnly,undefined)
  }
  assert.ok(order(1,{forge:town.id}))
  assert.equal(order(0,{forge:town.id}),false)
  assert.equal(pass(0).panel,'home','The other ruler still has a return report to read')
  assert.equal(pass(0).forge!.town,town.id)
  const home=frame(0)
  const report=passCard(home,home.basin!.journey!.pass!)
  assert.match(report,/now holds the ancient forge|已建成远古锻炉/)
  assert.match(report,/data-pass="finish"/)
  assert.doesNotMatch(report,/data-pass="forge\//)
  assert.ok(order(0,'finish'))
  assert.equal(pass(0).panel,undefined)
  assert.equal(pass(0).road,pass(1).road)
  market(1)
  assert.ok(order(1,{shipment:'runa',protection:'ride'}))
  const r=pass(1).road!
  assert.equal(r.convoy!.owner,1)
  assert.equal(r.convoy!.ride,true)
  assert.equal(pass(1).expedition,undefined)
  r.phase='home'
  r.progress=r.length-1
  step(1)
  assert.equal(r.deliveries,1)
  assert.equal(frame(0).basin!.journey!.pass!.road!.settled,r.settled)
  assert.equal(town.life!.residents.filter(p=>p.name==='Runa').length,1)
  assert.equal(g.seatId,0)
})

test('One hero can go below, both can meet in the same foundry, and each can ascend independently',()=>{
  const {pass,order,enter,step}=room()
  const parties=[enter(0),enter(1)]
  const descend=(seat:Side)=>{
    const p=parties[seat]
    p.village=true
    p.siege!.mine=true
    Object.assign(p.hero,SITES.mine)
    const captain=watches(p)[0].leader.slot
    assert.ok(order(seat,'descent'))
    assert.ok(order(seat,{captain}))
    return below(pass(seat))!
  }
  const a=descend(0)
  step(3)
  assert.equal(parties[1].companion?.hero,undefined)
  const d=descend(1)
  assert.equal(a.boss,d.boss)
  const tick=a.tick
  step(6)
  assert.equal(a.tick,tick+6)
  assert.equal(d.tick,tick+6)
  assert.equal(d.companion?.hero,a.hero)
  assert.ok(order(0,'withdraw')&&order(0,'ascend'))
  step()
  assert.equal(below(pass(0)),undefined)
  assert.equal(below(pass(1)),d)
  assert.equal(d.companion,undefined)
  assert.equal(parties[0].companion?.hero,undefined)
  assert.ok(order(1,'withdraw')&&order(1,'ascend'))
  step()
  assert.equal(parties[0].companion?.hero,parties[1].hero)
})

test('The bell rings once and village volunteers defend the pass when their first commander leaves',()=>{
  const {order,enter,step}=room()
  const a=enter(0),b=enter(1)
  for(const p of [a,b]){
    p.village=true
    Object.assign(p.hero,SITES.village)
    assert.ok(order(p===a?0:1,'tova'))
  }
  assert.ok(order(1,'sally'))
  assert.equal(order(0,'sally'),false)
  step(3)
  assert.ok(a.sally&&a.sally===b.sally)
  assert.ok(order(0,'ram'))
  const militia=a.troops.filter(u=>u.local)
  assert.equal(militia.length,24)
  assert.ok(order(0,'withdraw')&&order(0,'return'))
  step()
  assert.deepEqual(b.troops.filter(u=>u.local),militia)
})

test('The ram follows its commander instead of alternating directions with the two players',()=>{
  const {pass,enter,step}=room()
  const first=pass(1)
  first.foothold={ruins:true,works:{mine:true,ridge:false,plan:'ram',built:'ram'}}
  const owner=enter(1),visitor=enter(0)
  const engine=owner.siege!.engine!
  assert.ok(owner.troops.some(u=>u.local))
  assert.equal(visitor.siege!.engine,engine)
  const start=engine.x
  Object.assign(owner.hero,{x:start+500,y:engine.y})
  Object.assign(visitor.hero,{x:start-500,y:engine.y})
  step(10)
  assert.ok(engine.x>start+25)
})

for(const mode of ['peace','war'] as const)test(mode+' · an arriving soldier cannot attack on spawn and swords obey the current treaty',()=>{
  const {g,found,step,enter}=room(mode)
  found(0)
  const a=enter(0),b=enter(1)
  assert.ok(dist2(a.hero,b.hero)>=(mode==='war'?600:65)**2)
  step(2)
  assert.equal(a.hero.hp,a.hero.max)
  Object.assign(b.hero,{x:a.hero.x-45,y:a.hero.y,dir:0})
  const start=a.hero.hp
  g.asCaptain(1,()=>g.input(0,{...neutral(),aim:0,press:Button.attack}))
  step(15)
  assert.equal(a.hero.hp<start,mode==='war')
})

for(const mode of ['peace','war'] as const)test(mode+' · only the final blow earns the heart, both realms can trade',()=>{
  const {pass,found,step,enter,finish,town,capital,order}=room(mode)
  found(0)
  const host=enter(0),guest=enter(1)
  step(1)
  assert.equal(host.companion?.rival,mode==='war')
  assert.equal(passTargets(host).includes(guest.hero),mode==='war')
  assert.equal(passTargets(guest).includes(host.hero),mode==='war')
  assert.equal(host.boss,guest.boss)
  finish(1)
  assert.equal(host.outcome,'won')
  assert.equal(pass(0).tradeOnly,true)
  assert.equal(pass(1).tradeOnly,undefined)
  assert.ok(order(0,'return')&&order(1,'return'))
  assert.equal(pass(0).charged,undefined)
  assert.ok(pass(1).charged)
  assert.ok(order(0,{forge:capital.id})&&order(1,{forge:town.id}))
  assert.equal(pass(0).forge!.trained,0)
  assert.equal(capital.life!.residents.some(r=>r.name==='Tova'),false)
  assert.equal(pass(0).road!.town,capital.id)
  assert.equal(pass(1).road!.town,town.id)
})

test('A later kingdom inherits an open mountain road, without another Forgemaster to defeat',()=>{
  const {pass,found,enter,finish,order,capital,g}=room('peace')
  enter(1);finish(1)
  assert.ok(order(1,'return'))
  found(0)
  const s=pass(0)
  assert.ok(s.tradeOnly)
  Object.assign(g.captain(0),s.gate)
  assert.ok(order(0,'prepare'))
  assert.equal(s.panel,'home')
  assert.ok(order(0,{forge:capital.id}))
  assert.ok(s.road)
})

for(const mode of [undefined,'peace'] as const)test((mode??'shared')+' · a saved mountain still has one battlefield and two independent explorers',async()=>{
  const {pass,step,order,enter,found,save}=room(mode)
  if(mode)found(0)
  const first=enter(0),second=enter(1)
  first.village=second.village=true
  first.siege!.mine=true
  Object.assign(first.hero,SITES.mine)
  assert.ok(order(0,'descent')&&order(0,{captain:watches(first)[0].leader.slot}))
  step()
  const tick=first.tick,depth=below(pass(0))!
  const bytes=await save.write({intel:{},feed:{}},'expedition')
  const next=(await CampaignSave.read(bytes,false,'expedition')).save.battle
  const b=next.basin!,j=b.journey!,host=j.pass!,guest=next.withPartner(()=>j.pass!)
  assert.notEqual(host,guest)
  assert.equal(host.expedition!.boss,guest.expedition!.boss)
  assert.equal(host.expedition!.foes,guest.expedition!.foes)
  assert.notEqual(host.expedition!.hero,guest.expedition!.hero)
  assert.equal(host.expedition!.companion!.hero,guest.expedition!.hero)
  assert.equal(guest.expedition!.companion!.hero,undefined)
  assert.equal(below(host)!.tick,depth.tick)
  assert.equal(below(guest),undefined)
  assert.ok(host.lineup!.every(u=>b.units(0)[u.slot].away))
  next.advance()
  assert.equal(below(host)!.tick,depth.tick+1)
  assert.equal(guest.expedition!.tick,tick+1)
  assert.equal(host.expedition!.tick,tick+1)
  assert.ok(passOrder(b,'withdraw')&&passOrder(b,'ascend'))
  next.advance()
  assert.equal(guest.expedition!.companion!.hero,host.expedition!.hero)
})

test('two live roads reserve each passenger once and release stale invitations without blocking trade',()=>{
  const {g,b,pass,town,capital,found,enter,finish,market,order,frame}=room('peace')
  found(0)
  const local=pass(0),s=pass(1),guest=g.captain(1)
  enter(0);enter(1);finish(0)
  assert.ok(order(0,'return')&&order(1,'return'))
  assert.ok(order(0,{forge:capital.id}))
  assert.ok(order(1,{forge:town.id}))
  market(0);market(1)
  assert.ok(order(0,{shipment:'runa',protection:'none'}))
  assert.equal(order(1,{shipment:'runa',protection:'ride'}),false)
  assert.equal(frame(1).basin!.journey!.pass!.road!.reserved,'Runa')
  assert.ok(order(1,{shipment:'ivar',protection:'ride'}))
  const road=s.road!,convoy=road.convoy!
  assert.equal(convoy.owner,1)
  road.phase='home'
  road.progress=0
  Object.assign(guest,{x:town.x,y:town.y})
  advanceConvoys(b)
  assert.ok(convoy.paused)
  const wait=convoy.wait
  road.stopped='danger'
  advanceConvoys(b)
  assert.equal(road.convoy,convoy)
  assert.equal(convoy.wait,wait)
  delete road.stopped
  Object.assign(guest,s.gate)
  advanceConvoys(b)
  assert.equal(convoy.wait,undefined)
  assert.equal(convoy.paused,false)
  assert.ok(b.frontier!.settlements[capital.id].welcomeHighlander('Ivar'))
  road.progress=road.length-1
  g.asCaptain(1,()=>advanceRoad(b,road))
  assert.equal(road.deliveries,1)
  assert.equal(road.guest,undefined)
  assert.equal(road.settled,undefined)
  road.phase='rest'
  market(1)
  assert.equal(order(1,'ivar'),false)
  assert.equal(order(1,'runa'),false)
  local.road!.stopped='occupied'
  advanceConvoys(b)
  assert.equal(local.road!.convoy,undefined)
})
