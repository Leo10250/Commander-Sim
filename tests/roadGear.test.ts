import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { strikePower } from '../src/game/skillRules'
import { weapons, type Blade } from '../src/game/treasures'
import { maxHealth, maxStamina } from '../src/game/vitals'
import { description } from '../src/view/treasureText'

function encounter(opening=true) {
  const g = new Battle(40,1,{
    seed:351, growth:true, adventure:true, opening:opening||undefined, plans:[defaultPlan(),defaultPlan()],
  },true)
  const b=g.basin!, h=g.heroes[0], gear=b.journey!.treasures
  const enemy=(distance:number,angle=0)=>b.wild.roamer('chief',{
    x:h.x+Math.cos(h.dir+angle)*distance, y:h.y+Math.sin(h.dir+angle)*distance,
  },3000)
  return {g,b,h,gear,enemy}
}

test('A find adds magic to the regular stance without doubling a single-target hit',()=>{
  const {g,b,h,gear,enemy}=encounter()
  const target=enemy(26)
  for(const blade of Object.keys(weapons) as Blade[]){
    gear.award(blade,h)
    for(const move of ['light','heavy'] as const){
      const physical=strikePower(h,move,b.teams[0],g.tick,true)
      const hp=target.hp
      b.interactStrike(h,move,physical)
      const bonus=hp-target.hp-physical
      assert.ok(bonus>0 && bonus<=physical/4,`${blade} ${move} dealt ${physical} + ${bonus}`)
      assert.ok(description(blade,h).includes('+'+bonus))
    }
  }
})

test('Holding Winterglass catches the flank while a tap fires straight',()=>{
  const {h,gear,enemy}=encounter()
  const front=enemy(150), flank=enemy(150,.24)
  gear.award('glacier',h)
  gear.strike('light')
  assert.equal(front.max-front.hp,4)
  assert.equal(flank.hp,flank.max)
  gear.strike('heavy')
  assert.equal(front.max-front.hp,12)
  assert.equal(flank.max-flank.hp,8)
})

test('Red Harvest rewards a charged swing into a crowd and Phoenix respects the current health cap',()=>{
  const {h,gear,enemy}=encounter()
  for(let i=0;i<6;i++)enemy(70,i)
  gear.award('harvest',h)
  h.hp=100
  gear.strike('light')
  assert.equal(h.hp,100)
  gear.strike('heavy')
  assert.equal(h.hp,100+Math.round(maxHealth(h)*.03))
  gear.award('phoenix',h)
  assert.equal(gear.struck(999),0)
  assert.equal(h.hp,maxHealth(h)/4)
  assert.match(description('phoenix',h),/25%/)
  assert.equal(gear.struck(999),999)
})

test('Mooncap leaves the first bloom in place through a second dash',()=>{
  const {g,h,gear}=encounter()
  gear.award('mooncap',h)
  h.hp=maxHealth(h)-1
  gear.dodge()
  const first=gear.view.spores
  assert.ok(first)
  g.tick+=24
  gear.dodge()
  assert.equal(gear.view.spores,first)
  g.tick+=24
  gear.advance()
  assert.equal(h.hp,maxHealth(h))
  assert.equal(gear.view.spores,undefined)
})

test('Jade Moth restores stamina above 100 after promotion and never exceeds the new cap',()=>{
  const {g,h,gear,enemy}=encounter()
  enemy(30)
  gear.award('moth',h)
  h.growth=2
  h.stamina=100
  gear.advance()
  assert.equal(h.stamina,110)
  h.stamina=maxStamina(h)-1
  g.tick+=96
  gear.advance()
  assert.equal(h.stamina,maxStamina(h))
})

test('Adventure trials keep the original Winterglass fan and Phoenix return',()=>{
  const {h,gear,enemy}=encounter(false)
  const flank=enemy(150,.24)
  gear.award('glacier',h)
  gear.strike('light')
  assert.equal(flank.max-flank.hp,45)
  gear.award('phoenix',h)
  assert.equal(gear.struck(999),0)
  assert.equal(h.hp,240)
  assert.match(description('phoenix',h),/240/)
})
