import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan, kindIndex } from '../src/game/content'
import { traditions } from '../src/game/founding'
import { canBuild, choices, hasCamp } from '../src/game/map'
import { kingdomFlag } from '../src/view/playerColors'
import { hasRuinedFort } from '../src/view/frontierText'
import type { Kingdoms, Side } from '../src/game/model'
import { wildPlaces } from '../src/game/wilderness'
import { pack, unpackExpedition } from '../src/game/wire'

function world(kingdoms: Kingdoms) {
  const g = new Battle(40, 1, {
    seed:351, growth:true, adventure:true, opening:true, expedition:true, kingdoms,
    plans:[defaultPlan(),defaultPlan()],
  }, true)
  const b = g.basin!, j = b.journey!, r = b.realms!, towns = b.frontier!.towns
  function tick(n: number) { for (let i=0; i<n; i++) g.advance() }
  function move(id: Side, town: number, troops=false) {
    const {x,y} = towns[town]
    Object.assign(g.captain(id), {x,y})
    if (troops) for (const u of b.units(0))
      if (u.hp && u.captain === id) Object.assign(u,{x,y})
  }
  function claim(id: Side, town: number) {
    move(id,town)
    return g.asCaptain(id, () => j.town === town && j.found(-1))
  }
  function found(id: Side) {
    const [first, second] = id ? [12,3] : [1,13]
    const t = towns[second]
    if (t.wild >= 0) b.wilderness[t.wild].guards = 0
    b.creatures = b.creatures.filter(m => Math.hypot(m.x-t.x,m.y-t.y)>350)
    assert.ok(claim(id,first))
    assert.ok(claim(id,second))
    move(id,first)
    g.asCaptain(id, () => {
      assert.equal(j.seat,first)
      assert.ok(j.found(kindIndex[traditions(j.founding!)[0]],{shape:id,pattern:1,emblem:5-id}))
    })
  }
  const frame = (id: Side) => g.asCaptain(id, () => unpackExpedition(pack(g)))
  tick(6)
  return {g,b,j,r,towns,tick,move,claim,found,frame}
}

for (const mode of ['peace','war'] as const) for (const seat of [0,1] as const)
  test(`${mode} · the first pledged town replaces the ruined fort only on captain ${seat+1}'s map`, () => {
    const {claim, frame, towns} = world(mode)
    const before = frame(seat).basin!.journey!
    assert.ok(hasRuinedFort(before))
    assert.ok(claim(seat,1))
    const town = towns[1], j = frame(seat).basin!.journey!
    assert.equal(j.founded,false)
    assert.equal(j.seat,town.id)
    assert.deepEqual(j.home,{x:town.x,y:town.y})
    assert.equal(hasRuinedFort(j),false)
    assert.ok(hasRuinedFort(frame(seat ? 0 : 1).basin!.journey!))
  })

test('the guest can found first, earn a private charter and advance while the rival AI stays active', () => {
  const {g,b,j,r,found,frame,tick} = world('peace')
  found(1)
  assert.equal(j.founded,false)
  assert.equal(j.seat,-1)
  assert.deepEqual(j.pledged,[])
  assert.equal(b.teams[0].horn,0)
  assert.equal(r.team(1).horn,100)
  // Founding a private capital enables construction there, without creating
  // an extra shared base, health bar or collision at the original campsite.
  assert.equal(canBuild(frame(1).basin!,0),true)
  assert.equal(hasCamp(b,0),false)
  for (const seat of [0,1] as const) {
    assert.equal(hasCamp(frame(seat).basin!,0),false)
    assert.equal(hasCamp(frame(seat).basin!,1),true)
  }
  const ai = g.heroes[1]
  tick(12)
  assert.equal(j.wealth.crown.coins,0)
  assert.ok(frame(1).basin!.journey!.wealth!.crown.coins >= 6)
  found(0)
  assert.notEqual(r.team(0),r.team(1))
  assert.equal(g.heroes[1],ai)
  assert.ok(ai.hp && b.units(1).some(u=>u.hp))
  assert.ok(!b.exposed(0))
  const host = frame(0).basin!, guest = frame(1).basin!
  for(const j of [host.journey,guest.journey]){
    assert.deepEqual(kingdomFlag(j,0),{shape:0,pattern:1,emblem:5})
    assert.deepEqual(kingdomFlag(j,1),{shape:1,pattern:1,emblem:4})
  }
  assert.deepEqual(host.journey!.pledged,[1,13])
  assert.deepEqual(guest.journey!.pledged,[3,12])
  assert.deepEqual(guest.journey!.realms!.otherTowns,[1,13])
  assert.notEqual(host.journey!.heart!.coronation!.kind,guest.journey!.heart!.coronation!.kind)
  for (const view of [b,host]) {
    assert.ok(!choices(view,0).some(p=>p.action==='tower' && p.target===b.frontier!.towns[12].site))
  }
})

test('first finder keeps the chest, rewards and own muster count in both projections', () => {
  const {g,b,j,r,frame} = world('peace')
  for(const id of [0,1] as const)assert.equal(frame(id).count[0],0)
  const chest = wildPlaces().find((p,i)=>p.kind==='cache' && j.treasures.cache(i).length)!
  j.treasures.open(chest,g.captain(1))
  j.treasures.open(chest,g.captain(0))
  assert.deepEqual(j.hoard.found,[])
  assert.ok(frame(1).basin!.journey!.hoard.found.length)
  const initial = r.team(0).points
  g.withPartner(() => {
    assert.ok(j.join(g.heroes[0],'archer'))
    b.award(0,'capture',50)
  })
  assert.equal(r.team(0).points,initial)
  assert.ok(r.team(1).points > initial)
  for (const id of [0,1] as const) {
    const f = frame(id)
    const recruits=id===1?1:0
    assert.equal(f.count[0],recruits)
    assert.equal(f.basin!.teams[0].muster!.entered,recruits)
    assert.equal(f.basin!.journey!.company!.length,recruits)
  }
})

test('allies cannot take an empty town or spend its stores and its graduates join the owner', () => {
  const {g,j,r,claim,move,frame} = world('peace')
  assert.ok(claim(1,12))
  move(1,13,true)
  assert.ok(!claim(0,12))
  assert.ok(!j.opening!.build('tower',12))
  // Run the settlement clock alone. On this seed an invasion interrupts
  // training just before graduation and can also kill field recruits.
  const drill=(seconds:number)=>{
    for(let i=0;i<seconds*10;i++){g.tick+=6;j.banners!.advance()}
  }
  drill(15)
  assert.deepEqual(j.pledged,[])
  assert.equal(r.population(),0)
  const post=()=>frame(1).basin!.journey!.banners!.posts.find(p=>p.town===12)!
  assert.equal(post().stationed,0)
  assert.equal(post().seconds,3)
  drill(3)
  assert.equal(post().stationed,1)
  assert.equal(g.basin!.units(0)[post().slots[0]].captain,1)
  assert.equal(frame(1).count[0],2)
  g.withPartner(() => assert.deepEqual(j.pledged,[12]))
})

test('war requires clearing both ruler and garrison, then transfers the project and physical stock once', () => {
  const {g,j,r,b,claim,move,tick,towns,frame} = world('war')
  const refuge = frame(0).basin!.journey!.home
  assert.ok(claim(0,1))
  const stock = j.wealth.stores[1], project = j.opening!
  assert.ok(project.build('tower',1))
  const tower = project.project!
  assert.ok(!claim(1,1))
  move(0,12)
  assert.ok(!claim(1,1))
  move(0,12,true)
  assert.ok(claim(1,1))
  assert.equal(r.owner(towns[1]),1)
  assert.equal(project.works.length,0)
  assert.equal(j.seat,-1)
  assert.deepEqual(frame(0).basin!.journey!.home,refuge)
  assert.ok(hasRuinedFort(frame(0).basin!.journey!))
  assert.equal(hasRuinedFort(frame(1).basin!.journey!),false)
  assert.ok(!claim(1,1))
  assert.ok(!project.build('barracks',1))
  tick(420)
  g.withPartner(() => {
    assert.equal(j.wealth.stores[1],stock)
    assert.equal(j.opening!.town,1)
    assert.equal(j.opening!.project,tower)
    assert.ok(tower.done < g.tick && !tower.paused)
    assert.ok(b.units(0).some(u=>u.hp && u.captain===1))
  })
})

test('losing the last capital keeps its former ruler in play with a safe fallback', () => {
  const {g,b,j,r,claim,found,move,tick,frame} = world('war')
  found(0)
  found(1)
  move(0,12,true)
  assert.ok(claim(1,1))
  assert.equal(j.seat,13)
  assert.ok(claim(1,13))
  tick(120)
  assert.equal(j.seat,-1)
  assert.equal(g.outcome,null)
  assert.equal(j.founded,true)
  assert.equal(hasRuinedFort(frame(0).basin!.journey!),false)
  assert.ok(Number.isFinite(r.returnPoint().x))
  assert.deepEqual(frame(0).basin!.journey!.pledged,[])
  assert.deepEqual(frame(1).basin!.journey!.pledged,[1,3,12,13])
  assert.ok(b.units(0).some(u=>u.hp && r.mine(u)))
})

test('a guest army can retake AI territory before the host has founded, even if the host is closer', () => {
  const {b,j,r,towns,move,found,tick} = world('peace')
  found(1)
  const t = towns[1]
  b.land.occupy(t.site,1)
  move(0,t.id)
  const guest = b.units(0).find(u => u.hp && u.captain===1)!
  // Keep one unit on the flag throughout the normal occupation timer.
  for (let i=0; i<62; i++) {
    Object.assign(guest,{x:t.x,y:t.y})
    tick(6)
  }
  assert.equal(r.owner(t),1)
  assert.deepEqual(j.pledged,[])
  assert.equal(r.team(1).captures,3)
})
