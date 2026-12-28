import assert from 'node:assert/strict'
import { test } from 'node:test'
import { field } from './fixture'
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
