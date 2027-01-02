import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { linkRoad } from '../src/game/kingsRoad'
import { dist2 } from '../src/game/model'
import { advanceRoad, roadRoute, startRoad } from '../src/game/starRoads'
import { containStreet, fromStreet, toStreet } from '../src/game/starStreet'
import { deployTrial } from '../src/game/warTrial'

function setup(){
  const game=new Battle(40,1,{
    seed:351,growth:true,opening:true,adventure:true,staged:true,plans:[defaultPlan(),defaultPlan()],
  },true)
  deployTrial(game,'starAge',undefined,{
    street:true,auto:false,consent:false,construction:true,defense:true,network:true,
  })
  const b=game.basin!,v=b.starAge!,w=v.works!,towns=b.frontier!.towns
  const red=b.journey!.seat,ash=towns.find(t=>t.site===0)!.id,forge=towns.find(t=>t.site===4)!.id
  const h=game.heroes[0]
  Object.assign(h,fromStreet(v,{x:900,y:110}))
  return {game,b,v,w,towns,red,ash,forge,h}
}

test('surveys both directions through Ashwick and the actual west gate, without moving legacy routes',()=>{
  const {b,v,w,towns,red,ash,forge}=setup()
  v.wallProgress=1
  w.done.push('wall','barracks','farm','shrine','academy','tower')
  v.towerAt=0
  const original=structuredClone(linkRoad(red,ash))
  const path=roadRoute(b,v,red,forge)
  assert.notDeepEqual(roadRoute(b,v,red,ash),original)
  assert.deepEqual(linkRoad(red,ash),original)
  assert.deepEqual([...path].reverse(),roadRoute(b,v,forge,red))
  assert.equal(path.filter(p=>dist2(p,towns[ash])<1).length,1)
  assert.equal(startRoad(b,v,red,red),undefined)
  assert.equal(startRoad(b,v,red,999),undefined)
  for(const [a,z] of [[red,forge],[forge,red],[red,ash],[ash,red],[ash,forge],[forge,ash]]){
    // The order owner adds its cargo to a copy before publishing it.
    const trip={...startRoad(b,v,a,z)!}
    const through=a!==ash && z!==ash
    assert.equal(trip.via,through?ash:undefined)
    assert.equal(dist2(trip,towns[a]),0)
    const ticks=trip.remaining
    assert.ok(ticks>=(through?25:12)*60&&ticks<=(through?30:18)*60)
    let gate=false,transfer=false
    for(let tick=0;tick<ticks;tick++){
      const prev={...trip}
      assert.equal(advanceRoad(b,v,trip),tick===ticks-1)
      assert.ok(trip.at>prev.at && dist2(prev,trip)<3**2)
      const feet={x:trip.x,y:trip.y}
      containStreet(v,feet)
      assert.ok(dist2(feet,trip)<.001,'the road should never clip a wall or building')
      const local=toStreet(v,trip)
      if(Math.abs(local.x-184)<1 && Math.abs(local.y-350)<1)gate=true
      if(dist2(trip,towns[ash])<3**2)transfer=true
    }
    assert.equal(gate,a===red || z===red)
    assert.ok(transfer)
    assert.equal(trip.remaining,0)
    assert.equal(trip.at,trip.length)
    assert.ok(dist2(trip,towns[z])<.001)
    assert.equal(advanceRoad(b,v,trip),true)
  }
})

test('travellers wait before the besieged entrance, in either direction, and resume when it clears',()=>{
  const {b,v,w,red,ash,h}=setup()
  v.wallProgress=1
  const d=w.defense!
  for(const [a,z] of [[red,ash],[ash,red]]){
    const trip=startRoad(b,v,a,z)!
    const p=fromStreet(v,{x:165,y:350})
    const raider=b.journey!.unliving.spawn('giant',p,red)
    Object.assign(raider,p)
    d.front='west'
    w.raiders=[raider.id]
    for(let i=0;i<1200&&trip.status!=='waiting';i++)advanceRoad(b,v,trip)
    assert.equal(trip.status,'waiting')
    const prev=trip.at,position={...trip}
    Object.assign(h,{x:trip.x,y:trip.y})
    for(let i=0;i<22;i++)assert.equal(advanceRoad(b,v,trip),false)
    assert.equal(trip.at,prev,'even an escort cannot drive into the giant')
    assert.equal(toStreet(v,trip).x>184,a===red)
    assert.ok(dist2(position,trip)>30**2,'the wagon pulls out of the invaders’ path')
    const feet={x:trip.x,y:trip.y}
    containStreet(v,feet)
    assert.ok(dist2(feet,trip)<.001)
    const overdue={...trip,waited:45*60}
    advanceRoad(b,v,overdue)
    assert.ok(overdue.at>prev,'a stale raider ID cannot block the trip indefinitely')
    b.wild.retireRoamer(raider)
    const parked={...trip}
    advanceRoad(b,v,trip)
    assert.equal(trip.status,'escort')
    assert.ok(trip.at>prev)
    assert.ok(dist2(trip,parked)<5**2,'resuming does not snap the wagon to the centre')
    for(let i=0;i<20;i++)advanceRoad(b,v,trip)
    assert.equal(trip.shoulder,0)
  }
})

test('a distant siege never closes this road, local threats slow it and a living escort speeds it up',()=>{
  const {b,v,w,red,ash,h}=setup()
  const trip=startRoad(b,v,red,ash)!
  const gate=fromStreet(v,{x:715,y:350})
  const giant=b.journey!.unliving.spawn('giant',gate,red)
  w.raiders=[giant.id]
  advanceRoad(b,v,trip)
  assert.equal(trip.status,'road')
  const stride=trip.at
  const wolf=b.wild.roamer('wolf',trip,130)
  Object.assign(wolf,{x:trip.x,y:trip.y})
  advanceRoad(b,v,trip)
  assert.equal(trip.status,'danger')
  assert.ok(trip.at>stride && trip.at<2*stride)
  Object.assign(h,{x:trip.x,y:trip.y})
  const before=trip.at
  advanceRoad(b,v,trip)
  assert.equal(trip.status,'escort')
  assert.ok(trip.at-before>stride)
  h.hp=0
  advanceRoad(b,v,trip)
  assert.equal(trip.status,'danger')
  for(let i=0;i<1300&&trip.remaining;i++)advanceRoad(b,v,trip)
  assert.equal(trip.remaining,0)
})
