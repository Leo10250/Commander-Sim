import { test } from 'node:test'
import assert from 'node:assert/strict'
import { field } from './fixture'
import { Button, DASH } from '../src/game/model'
import { RANKS, SKILLS } from '../src/game/skillRules'
import { packSeats, unpack } from '../src/game/wire'

test('landing slash hits once on both seats, with a larger whirlwind at IV', () => {
  for (const rank of [0,1,2,3]) {
    const { game,b,hero,right,input,tick }=field()
    if(rank) b.earn(hero,RANKS[rank-1])
    const [near,far]=right
    Object.assign(near,{x:hero.x+DASH,y:hero.y+36,stun:2})
    Object.assign(far,{x:hero.x+DASH,y:hero.y+78,stun:2})
    const hp=[near.hp,far.hp]
    input({dx:1,press:Button.dash})
    tick(10)
    assert.deepEqual([near.hp,far.hp],hp)
    game.advance(false)
    const landed=[near.hp,far.hp]
    assert.equal(near.hp<hp[0],rank>=1)
    assert.equal(far.hp<hp[1],rank>=3)
    for(const buf of packSeats(game)) {
      const f=unpack(buf)
      const cuts=f.fx.filter(e=>e.kind==='cleave')
      assert.equal(cuts.length,rank?1:0)
      if(rank) assert.equal(cuts[0].amount,rank===3?SKILLS.whirlwindReach:SKILLS.slashReach)
      assert.equal(f.heroes[0].echoUntil!==undefined,rank>=2)
    }
    tick(2)
    assert.deepEqual([near.hp,far.hp],landed)
  }
})

test('a double dash only spends once and the free window expires on death or timeout', () => {
  for (const mode of ['tap','wait','death']) {
    const { game,b,hero,input,tick }=field()
    b.earn(hero,RANKS[1])
    input({dx:1,press:Button.dash})
    tick(12)
    assert.ok(hero.echoUntil)
    if(mode==='tap') {
      hero.stamina=0
      input({dx:-1,press:Button.dash})
      tick()
      assert.equal(hero.act,'dash')
      assert.ok(hero.time<.02)
    } else if(mode==='death') {
      hero.hp=0
      tick()
      assert.ok(hero.back)
    } else tick(SKILLS.echoTicks)
    assert.equal(hero.echoUntil,undefined)
    for (const buf of packSeats(game)) assert.equal(unpack(buf).heroes[0].echoUntil,undefined)
  }
})
