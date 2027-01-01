import assert from 'node:assert/strict'
import test from 'node:test'
import { TYPES } from '../src/game/content'
import { treat } from '../src/game/specialists'
import { field } from './fixture'

test('4 and 10 merit grant bounded bonuses to attacks, healing and defense on either side',()=>{
  const {b,left,right}=field()
  for(const side of [0,1] as const){
    const [soldier,patient]=side?right:left
    const enemy=(side?left:right)[2]
    for(const [merit,power,incoming] of [[0,1,40],[3,1,40],[4,1.1,38],[9,1.1,38],[10,1.2,36],[999,1.2,36]]){
      b.train(soldier,'warrior')
      Object.assign(soldier,{merit,hp:TYPES.warrior.hp})
      assert.equal(b.arms.attack(soldier),power)
      b.fight.hurt(soldier,40,enemy)
      assert.equal(TYPES.warrior.hp-soldier.hp,incoming)
      b.train(soldier,'healer')
      patient.hp=1
      assert.equal(treat(b,soldier,patient),Math.round(TYPES.healer.damage*power))
    }
  }
})

test('retraining keeps merit, a major cannot use it and replacement starts fresh',()=>{
  const {b,left,hero}=field(),u=left[0]
  u.merit=10
  b.train(u,'dragon')
  assert.equal(b.arms.attack(u),1)
  assert.equal(b.fight.defend(u,40,hero),40)
  b.train(u,'archer')
  assert.equal(b.arms.attack(u),1.2)
  b.arrive(u,u.slot,hero)
  assert.equal(b.arms.attack(u),1)
})
