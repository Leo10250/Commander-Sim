import assert from 'node:assert/strict'
import test from 'node:test'
import { guestOrder } from '../src/game/adventureOrders'
import { Battle } from '../src/game/battle'
import { CampaignSave } from '../src/game/campaignSave'
import { defaultPlan,type Scenario } from '../src/game/content'
import { advanceConvoys,convoyOfficers,finishConvoy,startConvoy } from '../src/game/convoy'
import { ESCORT_SHARE,escortPercent,recordEscort } from '../src/game/escortPay'
import type { FrontierWagon } from '../src/game/frontier'
import { placeWagon,roadLength } from '../src/game/kingsRoad'
import { passOrder } from '../src/game/mountainPass'
import { advanceRoad,homeCart } from '../src/game/mountainRoad'
import { updateSquads } from '../src/game/squads'
import { FieldIntel,visibility } from '../src/game/vision'
import { deployTrial } from '../src/game/warTrial'
import { pack,unpackExpedition,unpackSolo } from '../src/game/wire'
import { notice } from '../src/view/roadReports'
import { escortOffer } from '../src/view/convoyText'
import { say } from '../src/i18n'

function world(){
  const scenario:Scenario={growth:true,adventure:true,opening:true,seed:351,plans:[defaultPlan(),defaultPlan()]}
  const g=new Battle(40,1,scenario,true),save=new CampaignSave(g,scenario,'frontier')
  deployTrial(g,'frontier')
  const b=g.basin!,j=b.journey!,f=b.frontier!,road=j.pass!.road!
  const house=j.guilds.receive(f.towns[1],'wolf')
  house.established=1
  house.made=2
  delete j.wealth.stores[1].stock.steel
  const source=j.wealth.stores[0].stock
  source.steel=4
  const mara=convoyOfficers(b).find(c=>c.name==='Mara')!
  const step=()=>{g.tick+=6;advanceConvoys(b)}
  const attack=()=>{
    g.tick=Math.ceil(g.tick/30)*30
    advanceConvoys(b)
    const troops=b.units(1).filter(u=>u.hp&&u.group===2)
    assert.ok(troops.length>=2)
    assert.equal(b.teams[1].squads[1]?.left,troops.length)
    return troops
  }
  return {g,b,j,f,road,source,mara,save,step,attack}
}

test('A stale officer cannot spend goods. The named party travels, fights and returns after delivery',async()=>{
  const {g,b,j,f,mara,source,attack,step,save}=world()
  assert.ok(mara)
  assert.equal(f.request(0,1,'steel',b,{slot:mara.slot,serial:mara.serial+1}),false)
  assert.equal(source.steel,4)
  assert.ok(f.request(0,1,'steel',b,mara))
  assert.equal(source.steel,3)
  const cart=f.wagons.find(w=>w.requested)!
  const guard=b.teams[0].squads[0]!
  assert.equal(guard.captain,mara.slot)
  assert.equal(guard.start,mara.count)
  const before=b.units(1).filter(u=>u.hp).length
  const enemies=attack()
  assert.equal(b.units(1).filter(u=>u.hp).length,before)
  assert.equal(cart.convoy?.raid?.start,enemies.length)
  assert.ok(cart.convoy?.paused)
  placeWagon(cart,roadLength(0,1)!/2)
  const guards=b.units(0).filter(u=>u.group===1)
  assert.equal(guards.length,mara.count)
  for(const u of [...guards,...enemies])Object.assign(u,{x:cart.x,y:cart.y})
  updateSquads(b,0)
  for(let i=0;i<35;i++)step()
  assert.ok(cart.convoy?.raid?.contact)
  assert.equal(cart.convoy?.raid?.grab,0)
  assert.equal(guard.x,cart.x)
  const data=await save.write({intel:{},feed:{}})
  for(const u of enemies)u.hp=0
  updateSquads(b,1)
  step()
  assert.ok(cart.convoy?.raid?.ended)
  assert.ok(j.reports.some(e=>e.kind==='convoy'&&e.state==='saved'))
  placeWagon(cart,Infinity)
  f.advance(b)
  assert.equal(j.wealth.stores[1].stock.steel,1)
  assert.equal(guard.mission,'return')
  for(const u of guards)Object.assign(u,{x:g.heroes[0].x,y:g.heroes[0].y})
  updateSquads(b,0)
  assert.ok(guards.every(u=>!u.group))
  const loaded=(await CampaignSave.read(data)).save.battle.basin!
  const saved=loaded.frontier!.wagons.find(w=>w.requested)!.convoy!
  assert.equal(saved.id,loaded.teams[1].squads[1]?.convoy)
  assert.equal(saved.id,loaded.teams[0].squads[0]?.convoy)
  assert.equal(saved.raid?.contact,210)
})

test('A wagon waits for a marching squad, then departs if the route stays blocked',()=>{
  const {b,f,mara,step}=world()
  assert.ok(f.request(0,1,'steel',b,mara))
  const cart=f.wagons.find(w=>w.requested)!
  const c=cart.convoy!,q=b.teams[0].squads[0]!
  Object.assign(q.center,{x:cart.x,y:cart.y})
  step()
  assert.equal(c.wait,undefined)
  assert.ok(!c.paused)
  q.center.x-=140
  step()
  assert.ok(c.paused)
  q.center.x+=80
  step()
  assert.ok(!c.paused)
  q.center.x-=180
  for(let i=0;i<60;i++)step()
  assert.ok(c.paused)
  step()
  assert.ok(!c.paused,'an unreachable escort must not freeze the trade route')
})

test('The rider has to reach the wagon and hold off real raiders. Victory prevents another sortie',()=>{
  const {b,g,f,attack,step}=world()
  assert.ok(f.request(0,1,'steel',b,'ride'))
  const cart=f.wagons.find(w=>w.requested)!
  assert.ok(cart.convoy?.ride)
  const attackers=attack()
  assert.ok(cart.convoy?.paused)
  placeWagon(cart,roadLength(0,1)!/2)
  const at={x:cart.x,y:cart.y}
  Object.assign(g.heroes[0],at)
  for(const u of attackers)Object.assign(u,at)
  for(let i=0;i<100;i++)step()
  assert.equal(cart.convoy?.raid?.ended,true)
  assert.equal(cart.convoy?.paused,false)
  assert.equal(b.teams[1].squads[1]?.mission,'return')
  g.camps[1]=0
  delete cart.convoy!.raid
  delete f.nextRaid
  for(const u of attackers)Object.assign(u,{x:g.heroes[1].x,y:g.heroes[1].y})
  updateSquads(b,1)
  assert.equal(b.teams[1].squads[1],null)
  for(let i=0;i<6;i++)step()
  assert.equal(cart.convoy?.raid,undefined)
})

test('Losing one ancient forge load awards no steel, settlement, coins or completed trip',()=>{
  const {g,b,j,road,step,attack}=world()
  assert.ok(passOrder(b,'visit')&&passOrder(b,'field')&&passOrder(b,'market')&&passOrder(b,'runa'))
  assert.ok(passOrder(b,'market')&&passOrder(b,'return'))
  const coins=j.wealth.crown.coins
  const enemies=attack()
  road.phase='home'
  road.progress=road.length*.47
  const place=homeCart(road)!
  for(const u of enemies)Object.assign(u,{x:place.x,y:place.y})
  for(const u of b.units(0))if(u.hp)Object.assign(u,{x:g.heroes[0].x,y:g.heroes[0].y})
  for(let i=0;i<30;i++)step()
  assert.equal(road.phase,'rest')
  assert.equal(road.deliveries+road.trips,0)
  assert.equal(road.settled,undefined)
  assert.equal(road.guest,'Runa')
  assert.equal(j.wealth.crown.coins,coins)
  assert.equal(j.wealth.stores[road.town].stock.steel,undefined)
  assert.ok(j.reports.some(e=>e.kind==='convoy'&&e.state==='lost'&&e.amount===1&&e.cargo==='steel'))
  assert.equal(b.teams[1].squads[1]?.mission,'return')
})

for(const kingdoms of ['peace','war'] as const)test(kingdoms+' keeps guest shipment ownership and sight separate',()=>{
  const g=new Battle(40,1,{growth:true,adventure:true,opening:true,seed:351,plans:[defaultPlan(),defaultPlan()],
    expedition:true,kingdoms},true)
  const b=g.basin!,j=b.journey!,f=b.frontier!
  for(let i=0;i<6;i++)g.advance(true)
  const m={type:'shipment',round:1,from:1,town:12,cargo:'steel'}
  assert.ok(guestOrder({...m,protection:{slot:1,serial:2}},g))
  for(const protection of [null,'thief',{slot:-1,serial:1},{slot:2,serial:4,guards:[2]}])
    assert.equal(guestOrder({...m,protection},g),false)
  const to=f.towns[12]
  Object.assign(g.captain(1),{x:to.x,y:to.y})
  g.asCaptain(1,()=>{
    assert.ok(j.found(-1))
    const house=j.guilds.receive(to,'wolf')
    house.established=1;house.made=2
    delete j.wealth.stores[to.id].stock.steel
    j.wealth.stores[1].stock.steel=4
    assert.ok(f.request(1,12,'steel',b,'ride'))
  })
  const wagon=f.wagons.find(w=>w.requested)!
  placeWagon(wagon,roadLength(1,12)!/2)
  const frame=unpackExpedition(pack(g))
  assert.notEqual(visibility(frame,0,wagon),2)
  new FieldIntel().project(frame,0)
  assert.ok(!frame.basin!.frontier!.wagons.some(w=>w.requested))
  assert.equal(g.asCaptain(1,()=>visibility(unpackExpedition(pack(g)),0,wagon)),2)
  assert.equal(j.nations.arrive(wagon,to,true),true)
  assert.equal(j.wealth.stores[to.id].stock.steel,1)
  assert.ok(!j.reports.some(e=>e.kind==='shipment'))
  assert.ok(g.asCaptain(1,()=>j.reports.some(e=>e.kind==='shipment'&&e.state==='delivered')))
})


test('In a shared kingdom the host can cover a guest shipment even after the guest leaves',()=>{
  const g=new Battle(40,1,{growth:true,adventure:true,opening:true,seed:351,plans:[defaultPlan(),defaultPlan()],
    expedition:true},true)
  const b=g.basin!,j=b.journey!,f=b.frontier!
  for(let i=0;i<6;i++)g.advance(true)
  j.founded=true
  const cart:FrontierWagon={from:0,to:1,x:0,y:0,dir:0,kind:'trade',requested:true,requestedBy:1,load:1,cargo:'steel'}
  placeWagon(cart,roadLength(0,1)!/2)
  const c=g.asCaptain(1,()=>startConvoy(b,{from:0,town:1,cargo:'steel'},cart,{}))
  cart.convoy=c
  f.wagons.push(cart)
  g.tick=30
  advanceConvoys(b)
  assert.ok(c.raid)
  const at={x:cart.x,y:cart.y},away={x:cart.x+650,y:cart.y}
  for(const u of b.units(1))if(u.group===2)Object.assign(u,at)
  for(const u of b.units(0))if(u.hp)Object.assign(u,away)
  Object.assign(g.captain(1),away)
  Object.assign(g.captain(0),at)
  for(let i=0;i<35;i++){
    g.tick+=6
    advanceConvoys(b)
  }
  assert.equal(c.raid.contact,210)
  assert.equal(c.raid.grab,0)
  Object.assign(g.captain(0),away)
  for(let i=0;i<30;i++){
    g.tick+=6
    advanceConvoys(b)
  }
  assert.ok(c.lost)
  f.advance(b)
  assert.ok(!f.wagons.includes(cart))
  assert.equal(cart.load,0)
  assert.equal(j.reports.filter(e=>e.kind==='convoy'&&e.state==='lost').length,1)
})

test('Personal escort fee is additional to trade income and paid once after delivery, even across a save',async()=>{
  const {b,f,g,j,save,step}=world()
  f.nextRaid=g.tick+60000
  assert.ok(f.request(0,1,'steel',b,'ride'))
  const cart=f.wagons.find(w=>w.requested)!
  const end=roadLength(0,1)!
  for(let d=0;d<end/2;d+=10){
    placeWagon(cart,d)
    Object.assign(g.captain(0),{x:cart.x,y:cart.y})
    step()
  }
  const data=await save.write({intel:{},feed:{}})
  const restored=(await CampaignSave.read(data)).save.battle
  const field=restored.basin!,towns=field.frontier!,kingdom=field.journey!
  const freight=towns.wagons.find(w=>w.requested)!,order=freight.convoy!
  assert.ok(order.escort!.guarded>=end*.48)
  for(let d=end/2;d<end;d+=10){
    placeWagon(freight,d)
    Object.assign(restored.captain(0),{x:freight.x,y:freight.y})
    restored.tick+=6
    advanceConvoys(field)
  }
  placeWagon(freight,end)
  const before=kingdom.wealth.crown.coins
  assert.equal(before,j.wealth.crown.coins)
  towns.advance(field)
  assert.equal(kingdom.wealth.crown.coins,before+1+2)
  finishConvoy(field,order,true,towns.towns[1])
  assert.equal(kingdom.wealth.crown.coins,before+3)
  const receipts=kingdom.reports.filter(e=>e.kind==='convoy'&&e.state==='paid'&&e.coins===2)
  assert.equal(receipts.length,1)
  assert.match(escortOffer(),/75%/)
  const banner=notice(unpackSolo(pack(restored)),receipts[0])
  assert.ok(banner.title.includes(say('+2 coins','+2 金币')))
  assert.ok(banner.detail.includes('100%'))
})

test('A rider earns the fee for the mountain road home leg only',()=>{
  const {b,g,j,f,road}=world()
  f.nextRaid=g.tick+60000
  assert.ok(passOrder(b,'visit')&&passOrder(b,'field')&&passOrder(b,'market'))
  assert.ok(passOrder(b,{shipment:'trade',protection:'ride'}))
  const before=j.wealth.crown.coins
  road.phase='home'
  // A cliff can keep the rider 225 units from the mountain gate. The
  // wagon may set out, but this distance does not count as guarding it.
  const gate=homeCart(road)!
  Object.assign(g.heroes[0],{x:gate.x+225,y:gate.y})
  advanceConvoys(b)
  assert.equal(road.convoy?.wait,undefined)
  assert.equal(road.convoy?.escort?.beside,false)
  for(let i=0;i<4000&&!road.deliveries;i++){
    const here=homeCart(road)!
    Object.assign(g.heroes[0],{x:here.x,y:here.y})
    if(++g.tick%6===0)advanceConvoys(b)
    advanceRoad(b,road)
  }
  assert.equal(road.deliveries,1)
  assert.equal(j.wealth.crown.coins,before+2)
  assert.ok(j.reports.some(e=>e.kind==='convoy'&&e.state==='paid'&&e.coins===2))
  assert.equal(road.convoy,undefined)
})

test('Only the ordering rider can earn the fee. Waiting, losing cargo and returning never pay',()=>{
  const g=new Battle(40,1,{growth:true,adventure:true,opening:true,seed:351,plans:[defaultPlan(),defaultPlan()],
    expedition:true,kingdoms:'peace'},true)
  const b=g.basin!,j=b.journey!,f=b.frontier!
  for(let i=0;i<6;i++)g.advance(true)
  const coins=()=>g.asCaptain(1,()=>j.nations.crown.view.coins)
  const host=j.nations.crown.view.coins,guest=coins()
  const travel=(mode:'stay'|'abandon'|'lost'|'turn'|'late'|'guard')=>{
    const cart:FrontierWagon={from:0,to:1,x:0,y:0,dir:0,kind:'trade',requested:true,requestedBy:1,load:1,cargo:'steel'}
    placeWagon(cart,0)
    const order=g.asCaptain(1,()=>startConvoy(b,{from:0,town:1,cargo:'steel'},cart,{ride:true}))
    cart.convoy=order
    f.wagons.push(cart)
    const end=roadLength(0,1)!
    for(let d=0;d<=end;d+=10){
      placeWagon(cart,d)
      const beside=mode==='stay'?d<100||d>end-100:mode==='abandon'?d<end-100:true
      Object.assign(g.captain(0),{x:cart.x,y:cart.y})
      Object.assign(g.captain(1),{x:cart.x+(beside?0:500),y:cart.y})
      if(mode==='late'&&!d){
        g.captain(1).x+=500
        for(let k=0;k<300;k++){g.tick+=6;advanceConvoys(b)}
      }
      g.tick+=6
      advanceConvoys(b)
    }
    if(mode==='lost')order.lost=true
    finishConvoy(b,order,mode!=='turn',f.towns[1])
    finishConvoy(b,order,true,f.towns[1])
    f.wagons.pop()
  }
  for(const reason of ['stay','abandon','lost','turn','late'] as const){
    travel(reason)
    assert.equal(coins(),guest,reason)
  }
  travel('guard')
  assert.equal(coins(),guest+2)
  assert.equal(j.nations.crown.view.coins,host)
  assert.ok(!j.reports.some(e=>e.kind==='convoy'&&e.state==='paid'))
  assert.ok(g.asCaptain(1,()=>j.reports.some(e=>e.kind==='convoy'&&e.state==='paid'&&e.coins===2)))
})

test('Escort coverage measures distance, ignores time stopped and rejects jumps',()=>{
  const log={x:0,y:0,guarded:0,distance:0,beside:true}
  for(let i=0;i<300;i++)recordEscort(log,{x:0,y:0},true)
  assert.equal(escortPercent(log),0)
  for(let i=1;i<=4;i++)recordEscort(log,{x:20*i,y:0},i<=3)
  assert.equal(escortPercent(log),ESCORT_SHARE)
  recordEscort(log,{x:80,y:0},true)
  recordEscort(log,{x:400,y:0},true)
  assert.equal(escortPercent(log),15)
})
