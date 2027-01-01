import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { advanceCities, cityEnemy, cityRelation, diplomacy, provokeCity, validCityOrder, type CityOrder } from '../src/game/cityStates'
import { defaultPlan, type Dispatch, type Scenario } from '../src/game/content'
import { CAMPS, type Side } from '../src/game/model'
import { withEscorts } from './fieldParty'

function opening(mode:'solo'|'shared'|'peace'|'war'='shared'){
  const scene:Scenario={seed:351,adventure:true,growth:true,opening:true,borderlands:true,
    expedition:mode==='solo'?undefined:true,kingdoms:mode==='peace'||mode==='war'?mode:undefined,
    plans:[defaultPlan(),defaultPlan()],look:981,otherLook:756}
  const g=new Battle(40,1,scene,true),b=g.basin!,j=b.journey!,towns=b.frontier!.towns
  const t=towns.find(t=>t.city?.kind==='harbor')!,u=towns.find(t=>t.city?.kind==='citadel')!
  const r=cityRelation(t,0)!
  const quote=(action:CityOrder['action'],price=0,revision=r.revision)=>({town:t.id,action,price,revision})
  assert.deepEqual([t.id,u.id,towns.length],[15,16,17])
  assert.equal(b.units(0).filter(u=>u.hp).length,0)
  return {b,g,j,t,u,r,quote}
}

for(const mode of ['solo','shared','peace','war'] as const)
test(mode+' · both independent cities require discovery and cannot be pledged or taken on contact',()=>{
  const {b,g,j,t,u,r,quote}=opening(mode)
  assert.ok(!r.known&&!cityRelation(u,0)!.known)
  assert.ok(diplomacy(b,quote('declare')))
  assert.equal(r.state,'neutral')
  Object.assign(g.heroes[0],{x:t.x,y:t.y})
  for(let i=0;i<45;i++){
    g.tick+=6
    advanceCities(b)
    b.wild.advance()
  }
  assert.ok(r.known&&!cityRelation(u,0)!.known)
  assert.equal(t.owner,-1)
  assert.ok(!j.offers.includes(t.id))
  if(b.realms)assert.ok(!cityRelation(t,1)!.known&&!b.realms.canClaim(t))
  assert.ok(diplomacy(b,quote('declare')))
  assert.equal(r.state,'neutral')
  j.founded=true
  assert.ok(diplomacy(b,quote('declare')))
  assert.ok(cityEnemy(b,t.id,0))
  assert.equal(cityEnemy(b,t.id,1),!b.realms)
  assert.ok(!cityEnemy(b,u.id,0))
})

test('A shared claim uses one treasury. A late quote cannot overdraw it, switch to war, or pay twice',()=>{
  const {b,g,j,t,r,quote}=opening()
  const purse=j.nations.crown.view
  purse.coins=7
  assert.ok(provokeCity(b,t.id,1))
  const pay=quote('pay',8),refuse=quote('refuse')
  assert.ok(diplomacy(b,pay))
  assert.equal(purse.coins,7)
  assert.equal(r.state,'claim')
  purse.coins=18
  assert.ok(diplomacy(b,quote('pay',0)))
  assert.equal(purse.coins,18)
  assert.ok(g.asCaptain(1,()=>diplomacy(b,pay)))
  assert.equal(purse.coins,10)
  assert.ok(diplomacy(b,pay))
  assert.ok(diplomacy(b,refuse))
  assert.equal(purse.coins,10)
  assert.equal(r.state,'neutral')
  assert.ok(provokeCity(b,t.id,0))
  assert.equal(r.state,'war')
  assert.ok(cityEnemy(b,t.id,1))
  assert.equal(r.price,16)
  const truce=quote('truce',16)
  assert.ok(diplomacy(b,truce))
  assert.equal(r.state,'war')
  purse.coins=18
  assert.ok(g.asCaptain(1,()=>diplomacy(b,truce)))
  assert.equal(purse.coins,2)
  assert.equal(r.state,'neutral')
})

test('Expiry wins over a late payment and a raid after the cooldown begins a new dispute',()=>{
  const {b,g,j,t,r,quote}=opening()
  j.nations.crown.view.coins=30
  assert.ok(provokeCity(b,t.id,0))
  const pay=quote('pay',8)
  g.tick=r.until
  assert.ok(diplomacy(b,pay))
  assert.equal(j.nations.crown.view.coins,30)
  advanceCities(b)
  assert.equal(r.state,'war')
  assert.ok(diplomacy(b,quote('truce',16)))
  g.tick=120*60
  assert.ok(provokeCity(b,t.id,1))
  assert.equal(r.state,'claim')
  for(const bad of [{town:-1},{town:17},{price:NaN},{price:-1},{revision:1.5},{action:'accept'},{actor:1}])
    assert.ok(!validCityOrder({...pay,...bad} as CityOrder,17))
})

test('A returning defender interrupts a free city takeover even if the same army stays at its flag',()=>{
  const {b,g,j,t,r,quote}=opening('solo')
  r.known=true
  j.founded=true
  g.tick=120
  assert.ok(diplomacy(b,quote('declare')))
  Object.assign(g.heroes[0],{x:t.x,y:t.y})
  const flag=b.wilderness[t.wild],city=t.city!
  const advance=(n=1)=>{for(let i=0;i<n;i++){g.tick+=6;b.wild.advance()}}
  city.guards=0
  advance(39)
  assert.ok(flag.progress>.95&&flag.owner===-1)
  city.guards=1
  advance()
  assert.deepEqual([flag.claim,flag.progress],[-1,0])
  city.guards=0
  advance(39)
  assert.equal(t.owner,-1)
  advance()
  assert.equal(t.owner,0)
  assert.equal(city.watch,undefined)
})

for(const mode of ['shared','peace','war'] as const)
test(mode+' · two simultaneous squad 1 raids notify their own commander even across a seat switch',()=>{
  const {g,b}=opening(mode)
  withEscorts(g)
  const raids=([0,1] as const).map(id=>g.asCaptain(id,()=>{
    const target=b.land.add(1,-1,'training',{x:CAMPS[1].x+id*36,y:CAMPS[1].y+260},true)
    const {x,y}=target,post=b.buildings.indexOf(target)
    const q:Dispatch={x,y,mission:'raid',site:-1,post,postSerial:target.serial,
      left:1,start:1,center:{x,y},state:'combat',ordered:0,changed:0}
    b.teams[0].squads[0]=q
    const u=b.units(0).find(a=>a.hp&&a.captain===id)!
    u.group=1
    return {target,u}
  }))
  const news=(id:Side)=>g.asCaptain(id,()=>b.teams[0].squadNews)
  const hit=(id:Side)=>b.land.hit(raids[id].target,99999,0,raids[id].u)
  hit(1)
  assert.equal(news(1)?.event,'raided')
  assert.equal(news(0),null)
  const first=news(1)
  g.tick+=9
  g.asCaptain(1,()=>hit(0))
  assert.equal(news(0)?.at,g.tick)
  assert.equal(news(1),first)
})
