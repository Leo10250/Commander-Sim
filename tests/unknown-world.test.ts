import assert from 'node:assert/strict'
import { test } from 'node:test'
import { field } from './fixture'
import { wildPlaces } from '../src/game/wilderness'
import { watchfires } from '../src/game/beacons'
import { FieldIntel, visibility } from '../src/game/vision'
import { CAMPS, SIDES } from '../src/game/model'
import { packSeats, unpack } from '../src/game/wire'

test('Distant seats, patrols and map memory survive reconnect without sharing explored land',()=>{
  const {b,game,hero,rival}=field()
  const obs=new FieldIntel()
  const snap=()=> {
    const frames=packSeats(game).map(p=>unpack(p))
    for(const s of SIDES){
      assert(frames[s].basin!.teams[s].explored)
      assert(!frames[s].basin!.teams[1-s].explored)
    }
    obs.project(frames[0],0)
    return frames[0]
  }
  const start=snap()
  assert.equal(visibility(start,0,CAMPS[1]),0)
  assert.equal(start.heroes[1].hp,0)
  assert(start.armies[1].every(u=>!u.hp))
  Object.assign(hero,CAMPS[1])
  b.survey[0].refresh(b,0)
  const contact=snap()
  assert.equal(visibility(contact,0,CAMPS[1]),2)
  assert.equal(contact.heroes[1].hp,rival.hp)
  assert.equal(b.teams[0].sightedAt,0)
  Object.assign(hero,CAMPS[0])
  b.survey[0].refresh(b,0)
  const after=snap()
  assert.equal(visibility(after,0,CAMPS[1]),1)
  assert.equal(after.heroes[1].hp,0)
  assert.notEqual(after.heroes[1].x,rival.x)
})

test('A raider camp stays charted after a scout leaves, without leaking a later rival claim',()=>{
  const {game,b,hero}=field()
  const intel=new FieldIntel(), places=wildPlaces(), id=places.findIndex(p=>p.kind==='camp')
  const snapshot=()=>{
    const f=unpack(packSeats(game)[0])
    intel.project(f,0)
    return f
  }
  const p=places[id]
  assert.equal(visibility(snapshot(),0,p),0)
  hero.x=p.x
  hero.y=p.y
  b.survey[0].refresh(b,0)
  const contact=snapshot()
  assert.equal(visibility(contact,0,p),2)
  assert.equal(contact.basin!.wilderness![id].guards,4)
  Object.assign(hero,CAMPS[0])
  b.survey[0].refresh(b,0)
  Object.assign(b.wilderness[id],{guards:0,owner:1,progress:1,trained:4})
  const stale=snapshot()
  assert.equal(visibility(stale,0,p),1)
  assert.equal(stale.basin!.wilderness![id].owner,-1)
  hero.x=p.x
  hero.y=p.y
  b.survey[0].refresh(b,0)
  assert.equal(snapshot().basin!.wilderness![id].owner,1)
})

test('Watchfires grant persistent vision independently to each visitor, with one credit per fire',()=>{
  const {b,game,hero,rival,blue,red}=field()
  const fire=watchfires()[0]
  for(const [i,actor] of [hero,rival].entries()){
    const s=i===0?0:1
    const team=s?red:blue
    Object.assign(actor,fire)
    b.survey[s].refresh(b,s)
    assert.equal((team.fires??0)&1,1)
    const score=team.points
    assert(score>=6)
    if(!s)assert(!red.fires)
    Object.assign(actor,CAMPS[s])
    b.survey[s].refresh(b,s)
    assert.equal(team.points,score)
    assert.equal(visibility(unpack(packSeats(game)[s]),s,fire),2)
  }
})

test('First survey rewards only the explorer and cannot be farmed',()=>{
  const {hero,b,blue,red}=field()
  const town=b.sites[0]
  hero.x=town.x
  hero.y=town.y
  b.survey[0].refresh(b,0)
  assert((blue.surveyed??0)&1)
  assert(!red.surveyed)
  const score=blue.points
  assert(score>=8)
  Object.assign(hero,CAMPS[0])
  b.survey[0].refresh(b,0)
  hero.x=town.x
  hero.y=town.y
  b.survey[0].refresh(b,0)
  assert.equal(blue.points,score)
})
