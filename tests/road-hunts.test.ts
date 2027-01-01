import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { CampaignSave } from '../src/game/campaignSave'
import { defaultPlan, type Scenario } from '../src/game/content'
import { CAMPS, MID, dist2 } from '../src/game/model'
import { hunting, huntingRoads } from '../src/game/roadHunts'
import { huntingFrom, wildPlaces, WILD_ID } from '../src/game/wilderness'
import { pack, unpackExpedition } from '../src/game/wire'

function journey(seed=4248142895,change:Partial<Scenario>={}){
  const s:Scenario={seed,growth:true,opening:true,adventure:true,borderlands:true,
    plans:[defaultPlan(),defaultPlan()],...change}
  const g=new Battle(40,1,s,true),b=g.basin!,places=wildPlaces()
  const routes=[...huntingRoads(b,places).values()]
  return {g,b,s,places,routes,first:routes.find(r=>r.opening)!}
}

function advance(g:Battle,ticks:number){
  for(let n=0;n<ticks;n++){g.advance();g.fx.length=0}
}

test('hunts use the same seeded roads in solo, shared and separate kingdoms, without moving settlements',()=>{
  for(const seed of [4248142895,19,351,1701,9109]){
    const {places,routes,b}=journey(seed)
    assert.ok(routes.some(r=>r.dragon)&&routes.some(r=>!r.dragon))
    for(const r of routes){
      assert.equal(places[r.place].x<MID.x,r.goal.x<MID.x)
      assert.ok(CAMPS.every(c=>dist2(c,r.goal)>=640**2))
      assert.ok(b.frontier!.towns.every(t=>dist2(t,r.goal)>=500**2))
      assert.ok(routes.every(o=>r===o||dist2(r.goal,o.goal)>=1000**2))
      if(r.opening)assert.equal(r.dragon,false)
    }
    for(const kingdoms of [undefined,'peace','war'] as const){
      const other=journey(seed,{expedition:true,kingdoms})
      assert.deepEqual(other.routes,routes)
      assert.deepEqual(other.places,places)
    }
  }
  assert.equal(journey(351,{borderlands:undefined}).routes.length,0)
  assert.equal(journey(351,{staged:true}).routes.length,0)
})

test('taking a town from the other seat does not send a pack into an active escort',()=>{
  const {b,g,places,first:r}=journey(4248142895,{expedition:true})
  g.tick=r.first
  b.frontier!.towns[0].owner=0
  const rescue=b.frontier!.view.rescue!
  for(const phase of ['ambush','escort'] as const){
    rescue.phase=phase
    assert.equal(hunting(r,b,places[r.place]),false)
  }
  rescue.phase='company'
  assert.equal(hunting(r,b,places[r.place]),true)
})

test('a real wolf pack leaves two sentries, hunts the road, remembers casualties and answers a recall',()=>{
  const {b,g,places,first:r}=journey()
  const home=places[r.place],hero=g.heroes[0],den=b.wilderness[r.place]
  const wolves=()=>b.wild.militia(r.place)
  g.tick=r.first
  assert.equal(hunting(r,b,home),false,'the scripted rescue is still in progress')
  b.frontier!.view.rescue!.phase='missed'
  assert.equal(hunting(r,b,home),true)
  advance(g,60*14)
  const scouts=wolves().filter(m=>huntingFrom(m,places)===r.place)
  assert.equal(scouts.length,3)
  assert.ok(scouts.every(m=>dist2(m,r.goal)<180**2))
  assert.equal(wolves().filter(m=>dist2(m,home)<130**2).length,2)
  assert.equal(den.guards,5)
  b.wild.damage(scouts[0],5000,0,false,true)
  b.wild.damage(scouts[1],10,0,false,true)
  const injured=scouts[1].hp
  assert.equal(den.guards,4)
  Object.assign(hero,r.goal)
  const hp=hero.hp
  advance(g,180)
  assert.ok(hero.hp<hp,'wolves must hit a player on the road, not just walk past')
  Object.assign(hero,{x:home.x,y:home.y})
  hero.invuln=100
  assert.equal(hunting(r,b,home),false)
  advance(g,60*5)
  assert.ok(wolves().every(m=>dist2(m,home)<390**2))
  assert.equal(wolves().length,4)
  assert.ok(wolves().includes(scouts[1])&&scouts[1].hp<=injured)
  // Other combatants can kill more wolves at the den. Check the next
  // departure with the ruler back outside the recall radius.
  Object.assign(hero,{x:CAMPS[0].x,y:CAMPS[0].y})
  advance(g,r.period)
  assert.ok(den.guards<=4)
  assert.equal(den.guards,wolves().length)
  assert.ok(!wolves().some(m=>m.id===scouts[0].id),'a new trip cannot respawn a dead wolf')
})

test('one shared hunt follows a guest, survives a mid-road save, and keeps its identity on the wire',async()=>{
  const {g,s,b,first:r}=journey(4248142895,{expedition:true,look:981,otherLook:756})
  const save=new CampaignSave(g,s)
  b.frontier!.view.rescue!.phase='missed'
  g.tick=r.first
  advance(g,480)
  const id=WILD_ID+r.place*5+2
  const before=b.creatures.find(m=>m.id===id)!
  assert.ok(huntingFrom(before,wildPlaces())===r.place)
  Object.assign(g.captain(1),r.goal)
  const guest=unpackExpedition(pack(g,1))
  assert.equal(guest.basin!.creatures.filter(m=>m.id===id).length,1)
  const bytes=await save.write({intel:{},feed:{}},'expedition')
  const positions=(g:Battle)=>g.basin!.wild.militia(r.place).map(m=>[m.id,m.x,m.y,m.hp])
  const initial=positions(g)
  advance(g,300)
  const expected=positions(g)
  const next=(await CampaignSave.read(bytes,false,'expedition')).save
  assert.deepEqual(positions(next.battle),initial)
  advance(next.battle,300)
  assert.deepEqual(positions(next.battle),expected)
  assert.ok(next.battle.captain(1).hp<g.captain(0).hp)
  const [host,partner]=next.diagnostics.exportLog().current.players
  assert.equal(host.wolfHuntSeconds,0)
  assert.ok(Number(partner.wolfHuntSeconds)>0)
})

test('a drake reaches a distant trade road while its matriarch stays at the crater',()=>{
  const {b,g,routes,places}=journey()
  const r=routes.find(r=>places[r.place].kind==='caldera'&&r.place===12)!
  const home=places[r.place]
  assert.ok(dist2(r.goal,home)>2000**2)
  g.tick=r.first
  advance(g,60*24)
  const wings=b.wild.militia(r.place)
  assert.ok(wings.some(m=>m.id%5===0&&dist2(m,home)<200**2))
  assert.ok(wings.some(m=>m.id%5===1&&dist2(m,r.goal)<220**2))
  assert.equal(b.wilderness[r.place].guards,3)
  advance(g,r.first+r.period-g.tick-60)
  assert.ok(b.wild.militia(r.place).some(m=>m.id%5===1&&dist2(m,home)<200**2))
})
