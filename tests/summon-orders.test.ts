import assert from 'node:assert/strict'
import test from 'node:test'
import { withEscorts } from './fieldParty'
import { Battle } from '../src/game/battle'
import { guestOrder } from '../src/game/adventureOrders'
import { rosterSize } from '../src/game/bannerRules'
import { callTarget } from '../src/game/breach'
import { followContact, sendFieldOrder } from '../src/game/fieldCommand'
import { fieldDead } from '../src/game/fieldRoles'
import { FLIGHT_SPEED } from '../src/game/dragonRider'
import { BANK, CROSSINGS } from '../src/game/atlas'
import { isWater } from '../src/game/map'
import { besideRider } from '../src/game/mountedOrders'
import { defaultPlan } from '../src/game/content'
import { CAMPS, MID, dist2, homeSign, type Side, type Vec } from '../src/game/model'
import { inside, layout, portal } from '../src/game/rampart'
import { pack, unpackExpedition, unpackSolo } from '../src/game/wire'

function campaign(mode:'solo'|'expedition'|'peace'='expedition'){
  const g=new Battle(40,1,{seed:351,growth:true,adventure:true,opening:true,expedition:mode==='solo'?undefined:true,
    plans:[defaultPlan(),defaultPlan()],kingdoms:mode==='peace'?mode:undefined},true)
  if(g.partner)withEscorts(g)
  const b=g.basin!,j=b.journey!,dead=j.unliving,army=j.banners!
  b.creatures=[]
  const step=(n:number)=>{for(let i=0;i<n;i++){g.tick+=2;dead.advance()}}
  const move=(id:Side,p:Vec,dx=0)=>Object.assign(g.captain(id),{x:p.x+dx,y:p.y})
  const raise=(id:Side)=>g.asCaptain(id,()=>{
    const h=g.captain(id)
    dead.crown.take(h)
    if(dead.crown.path==='sealed')assert.ok(dead.rite(false,'throne',undefined,undefined,true))
    dead.remember(h,'shield')
    assert.ok(dead.rite(false,'crown'))
    return dead.view.allies.at(-1)!
  })
  return {g,b,j,dead,army,step,move,raise}
}

test('before the first town, a crown recruit can return to camp and rejoin without setting town policy',()=>{
  const {g,j,army,step,move,raise}=campaign('solo')
  const view=()=>unpackSolo(pack(g)).basin!.journey!.banners
  assert.equal(view(),undefined)
  assert.equal(army.order({action:'home'}),false)
  const h=move(0,j.home,760),unit=raise(0)
  assert.deepEqual(view()!.posts,[])
  assert.equal(view()!.mode,undefined)
  assert.equal(army.order({action:'home',town:-1}),false)
  assert.ok(army.order({action:'home'}))
  assert.deepEqual(view()!.summons,{count:1,home:true,returning:1})
  step(360)
  assert.ok(dist2(unit,j.home)<160**2)
  assert.ok(army.order({action:'call'}))
  step(360)
  assert.ok(dist2(unit,h)<160**2)
  assert.equal(army.mode,'party')
  unit.hp=0
  assert.equal(view(),undefined)
  j.seat=1
  j.opening!.result='saved'
  assert.equal(army.mode,'lead')
})

test('binding the root bell gives only its captain orders before either kingdom holds a post',()=>{
  const {g,b,dead,army,move}=campaign('peace')
  const bell=dead.view.bells[0]
  delete dead.view.anchor
  delete dead.view.king
  move(1,bell)
  g.asCaptain(1,()=>{
    assert.ok(dead.rite(false,bell.id,undefined,true))
    assert.ok(army.order({action:'home'}))
    assert.deepEqual(army.summonPost(),b.realms!.returnPoint())
    assert.equal(army.view!.summons!.count,3)
    assert.ok(army.order({action:'call'}))
    assert.equal(army.summonPost(),undefined)
  })
  assert.equal(army.view,undefined)
  assert.equal(army.order({action:'home'}),false)
  for(const m of dead.view.allies)if(m.undead.role!=='caller')m.hp=0
  g.asCaptain(1,()=>assert.equal(army.view,undefined))
})

test('raised troops stand down, ignore field orders at home and can rejoin even without regular garrisons',()=>{
  const {g,b,j,dead,army,step,move,raise}=campaign()
  j.founded=true
  b.land.add(0,-1,'gate',layout(-1,0)!.edges[0],true)
  b.navigation.refresh()
  const home=CAMPS[0],h=move(0,home,800)
  const unit=raise(0)
  const bell=dead.parish.bell(h,-1)
  bell.state='bound'
  const caller=dead.spawn('caller',h,bell.id,true)
  assert.ok(army.order({action:'home'}))
  assert.deepEqual(army.view!.summons,{count:1,home:true,returning:1})
  assert.ok(dist2(unit,home)>700**2)
  step(360)
  assert.equal(army.view!.summons!.returning,0)
  assert.ok(dist2(unit,home)<160**2)
  move(0,home,1060)
  g.commandArmy(h,'follow')
  step(70)
  assert.ok(dist2(unit,home)<160**2)
  assert.ok(army.order({action:'call'}))
  step(400)
  assert.ok(dist2(unit,h)<160**2)
  assert.ok(dist2(caller,bell)<10**2)
  assert.equal(army.tactics.issue({tactic:'hold',whole:true,slots:[]}),'tactic')
  const hold=h.post!
  move(0,home,460)
  step(160)
  assert.ok(dist2(unit,hold)<160**2)
  assert.equal(army.tactics.issue({tactic:'follow',whole:true,slots:[]}),'tactic')
  step(300)
  assert.ok(dist2(unit,h)<160**2)
  assert.ok(army.order({action:'home'}))
  assert.ok(army.order({action:'rally',point:hold}))
  step(300)
  assert.ok(dist2(unit,hold)<160**2)
  assert.ok(dist2(caller,bell)<10**2)
})

test('a guest can send their own dead to their capital and call them back independently',()=>{
  const {g,b,j,army,step,move,raise}=campaign('peace')
  const town=b.frontier!.towns[12]
  move(1,town)
  g.asCaptain(1,()=>assert.ok(j.found(-1)))
  const h=move(1,town,-590)
  b.constrain(h,0)
  move(0,h)
  const host=raise(0),guest=raise(1)
  g.asCaptain(1,()=>{
    assert.ok(army.order({action:'home'}))
    assert.deepEqual(unpackExpedition(pack(g)).basin!.journey!.banners!.summons,{count:1,home:true,returning:1})
  })
  assert.deepEqual(army.view!.summons,{count:1,home:false,returning:0})
  step(290)
  assert.ok(dist2(host,h)<160**2)
  assert.ok(dist2(guest,town)<160**2)
  g.asCaptain(1,()=>assert.ok(army.order({action:'all'})))
  step(300)
  assert.ok(dist2(guest,h)<160**2)
})

test('a solo undead detachment obeys Charge, Hold and Follow without redirecting its captain',()=>{
  const {g,army,dead,step,move,raise}=campaign('solo')
  const h=move(0,{x:MID.x-1850,y:CROSSINGS[3]+215})
  const m=raise(0),other=dead.spawn('ghoul',h,0,true)
  g.commandArmy(h,'hold')
  const order=(tactic:'charge'|'hold'|'follow')=>army.tactics.issue({whole:false,tactic,slots:[],summons:[m.id]})
  assert.equal(order('charge'),'tactic')
  step(145)
  assert.ok((m.x-h.x)*homeSign(0)>240)
  assert.ok(dist2(other,h)<175**2)
  assert.equal(order('hold'),'tactic')
  const at={x:h.x,y:h.y}
  h.y+=620
  step(180)
  assert.ok(dist2(m,at)<175**2)
  assert.equal(order('follow'),'tactic')
  step(375)
  assert.ok(dist2(m,h)<175**2)
  assert.equal(h.order,'hold')
  assert.ok(dist2(other,at)<175**2)
  assert.equal(army.tactics.issue({whole:true,tactic:'follow',slots:[]}),'tactic')
  assert.equal(m.undead.command,undefined)
})

for(const mode of ['expedition','peace'] as const)test(mode+' map selection and guest orders only move the summoner’s own dead',()=>{
  const {g,j,b,dead,army,step,move,raise}=campaign(mode)
  const h=move(1,{x:MID.x-1450,y:CROSSINGS[3]+215})
  move(0,h)
  const guest=raise(1),host=raise(0),foe=dead.spawn('ghoul',j.home,0)
  const bell=dead.parish.bell(h,-1)
  bell.state='bound'
  const caller=g.asCaptain(1,()=>dead.spawn('caller',h,bell.id,true))
  const goal={mission:'guard' as const,site:-1,post:-1,x:h.x+690,y:h.y}
  const foreign=[caller.id,host.id,foe.id]
  assert.deepEqual(fieldDead(unpackExpedition(pack(g))).map(m=>m.id),[host.id])
  const command=(summons:unknown)=>guestOrder({type:'field',round:g.round,order:{slots:[],goal,summons}},g)
  assert.ok(command([guest.id]))
  for(const bad of [null,{},[-1],[1.2],['3']])assert.ok(!command(bad))
  g.asCaptain(1,()=>{
    const f=unpackExpedition(pack(g))
    f.visiting=true
    assert.deepEqual(fieldDead(f).map(m=>m.id),[guest.id])
    assert.equal(army.tactics.issue({tactic:'charge',whole:false,slots:[],summons:foreign}),'empty')
    assert.equal(sendFieldOrder(b,0,[],goal,foreign),'empty')
    const size=rosterSize(army.view!)
    assert.equal(sendFieldOrder(b,0,[],goal,[guest.id,...foreign]),0)
    assert.equal(army.view!.summons!.deployed,1)
    assert.equal(rosterSize(army.view!),size)
    assert.ok(!b.teams[0].squads.some(Boolean))
    const view=fieldDead({...unpackExpedition(pack(g)),visiting:true})
    assert.deepEqual(view[0].undead.command,{order:'hold',post:{x:goal.x,y:goal.y}})
  })
  for(const m of [host,caller,foe])assert.equal(m.undead.command,undefined)
  step(375)
  assert.ok(dist2(guest,goal)<175**2)
  assert.ok(dist2(host,h)<175**2)
  assert.ok(dist2(caller,bell)<20**2)
  g.asCaptain(1,()=>{
    assert.ok(army.order({action:'home'}))
    assert.equal(guest.undead.command,undefined)
    assert.deepEqual(fieldDead({...unpackExpedition(pack(g)),visiting:true}),[])
    assert.equal(sendFieldOrder(b,0,[],goal,[guest.id]),'empty')
    assert.ok(army.order({action:'call'}))
  })
  step(375)
  assert.ok(dist2(guest,h)<175**2)
})

test('the flying guest outpaces their undead, who wait at the bank and cross at a bridge',()=>{
  const {g,j,b,army,step,move,raise}=campaign('peace')
  const wing=j.roost.view
  move(1,wing.egg)
  j.roost.advance()
  wing.heat=1
  j.roost.advance()
  wing.growth=1
  j.roost.advance()
  const y=CROSSINGS[3]+215,h=move(1,{x:MID.x-1850,y}),m=raise(1)
  g.asCaptain(1,()=>{
    j.roost.rider.toggle()
    assert.ok(j.dragon.mounted)
    assert.equal(army.tactics.issue({whole:false,tactic:'follow',slots:[],summons:[m.id]}),'tactic')
  })
  h.moving=true
  const start={x:m.x,y:m.y}
  for(let i=0;i<120;i++){h.x+=FLIGHT_SPEED/30;step(1)}
  assert.ok(!besideRider(m,h,b.freeze))
  assert.ok(dist2(start,m)<(4*100)**2,'a raised shield cannot match flight speed')
  h.moving=false
  h.x=MID.x+5
  step(825)
  assert.ok(m.x<MID.x&&!isWater(m,b.freeze)&&dist2(m,h)<225**2)
  h.x=MID.x+BANK+85
  assert.equal(g.asCaptain(1,()=>army.view!.summons!.count),1)
  let bridge=false
  for(let i=0;i<470;i++){
    step(1)
    if(Math.abs(m.x-MID.x)<BANK-4)bridge=true
    assert.ok(!isWater(m,b.freeze))
  }
  assert.ok(bridge&&besideRider(m,h,b.freeze)&&m.x>MID.x)
})

test('a single expedition call and stand-down replace orders only on that captain’s posted troops and summons',()=>{
  const {g,j,b,army,raise}=campaign()
  j.founded=true
  const host=raise(0),guest=raise(1)
  const h=g.captain(1),goal={mission:'guard' as const,post:-1,site:-1,x:h.x+520,y:h.y}
  assert.equal(sendFieldOrder(b,0,[],goal,[host.id]),0)
  g.asCaptain(1,()=>{
    for(let i=0;i<9;i++)assert.ok(j.join(h,'shield'))
    const [scout,...posted]=b.units(0).filter(u=>u.hp&&u.captain===1)
    for(const u of posted)army.post(u,-1)
    assert.ok(army.order({action:'call'}))
    const ready=posted.filter(u=>!army.stationed(u))
    assert.ok(ready.length>=2&&ready.length<posted.length)
    const separate=()=> {
      assert.equal(sendFieldOrder(b,0,[ready[0].slot],goal,[guest.id]),1)
      assert.equal(army.tactics.issue({slots:[ready[1].slot],whole:false,tactic:'hold'}),'tactic')
    }
    separate()
    assert.equal(sendFieldOrder(b,0,[scout.slot],{...goal,y:goal.y+220}),2)
    assert.ok(army.order({action:'call'}))
    assert.ok(ready.every(u=>!u.group&&!army.tactics.directive(u)&&!army.stationed(u)))
    assert.equal(guest.undead.command,undefined)
    assert.equal(army.view!.homeSlots!.length,posted.length-ready.length)
    separate()
    assert.ok(army.order({action:'home'}))
    assert.ok(posted.every(u=>!u.group&&!army.tactics.directive(u)&&army.stationed(u)))
    assert.ok(army.view!.summons!.home)
    assert.equal(guest.undead.command,undefined)
    assert.equal(scout.group,2)
  })
  assert.equal(host.undead.command?.order,'hold')
})

test('a close escort joins its captain’s attack while a detached guard stays at its post',()=>{
  const {b,dead,step,army,move}=campaign('solo')
  const h=move(0,{x:MID.x-1300,y:CROSSINGS[3]+215})
  const escort=dead.spawn('ghoul',h,0,true),guard=dead.spawn('ghoul',h,0,true)
  assert.equal(army.tactics.issue({slots:[],summons:[guard.id],whole:false,tactic:'hold'}),'tactic')
  const foe=b.wild.roamer('guard',{x:h.x+290,y:h.y},500)
  callTarget(b,h,foe)
  step(42)
  assert.ok(escort.x>h.x+75)
  assert.ok(dist2(guard,h)<175**2)
})

test('an undead escort uses the open gate and only attacks the adjacent wall when called',()=>{
  const {g,b,dead,step,move}=campaign('solo')
  for(const u of b.units(1))u.hp=0
  Object.assign(g.heroes[1],{x:3200,y:3200})
  b.buildings.length=0
  const ring=layout(-1,1)!,gate=b.land.add(1,-1,'gate',ring.edges[0],true)
  const wall=b.buildings.find(p=>p.span===1)!
  gate.hp=0
  b.navigation.refresh()
  move(0,portal(ring.edges[0],1,118))
  b.survey[0].refresh(b,0)
  const escort=dead.spawn('ghoul',portal(ring.edges[1],-1,32),0,true)
  step(160)
  assert.equal(wall.hp,wall.max)
  assert.ok(inside(ring,escort))
  Object.assign(escort,portal(ring.edges[1],-1,32))
  callTarget(b,g.heroes[0],wall)
  step(30)
  assert.ok(wall.hp<wall.max)
})

test('mixed orders track a visible target together and stop at its last seen position',()=>{
  const {g,b,step,move,raise}=campaign()
  const h=move(0,{x:MID.x-1300,y:CROSSINGS[3]+215})
  const m=raise(0),foe=b.wild.roamer('guard',{x:h.x+280,y:h.y},500)
  b.survey[0].refresh(b,0)
  const goal={mission:'attack' as const,site:-1,post:-1,x:foe.x,y:foe.y}
  assert.equal(sendFieldOrder(b,0,[0],goal,[m.id]),1)
  const q=b.teams[0].squads[0]!
  assert.equal(q.left,1)
  const post=m.undead.command!.post!
  foe.y+=46
  step(1)
  followContact(b,0,q)
  assert.deepEqual(post,{x:q.x,y:foe.y})
  assert.equal(q.y,foe.y)
  foe.x=MID.x+1200
  step(1)
  followContact(b,0,q)
  assert.equal(post.x,goal.x)
  assert.equal(q.x,goal.x)
  assert.equal(sendFieldOrder(b,0,[0],{...goal,mission:'return'},[m.id]),0)
  assert.equal(m.undead.command!.order,'follow')
  assert.equal(g.heroes[0].order,'follow')
})
