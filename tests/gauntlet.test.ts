import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { choosePattern, rounds, startGauntlet } from '../src/game/gauntlet'
import { Button, HERO_HP, neutral } from '../src/game/model'
import { pack, unpackSolo } from '../src/game/wire'
import { escapeCue } from '../src/view/attackCue'

function arena(mixed=false) {
  const game = new Battle(40, 1, {
    seed:351, growth:true, adventure:true, opening:true, staged:true, plans:[defaultPlan(), defaultPlan()],
  }, true)
  const basin = game.basin!
  const next = startGauntlet(basin,mixed)
  return {
    game, state:basin.gauntlet!, frame:()=>unpackSolo(pack(game)),
    advance(ticks:number) {
      for(let i=0;i<ticks;i++){
        game.advance(true)
        next()
      }
    },
  }
}

test('mixed practice keeps blue shots safe and lets the player roll into protection and healing', () => {
  const {game,state,frame,advance}=arena(true)
  const h=game.heroes[0],b=game.basin!
  function roll(dx:number,dy:number){
    game.input(0,{...neutral(),dx,dy,press:Button.dash})
    advance(1)
    game.input(0,neutral())
    advance(25)
  }
  advance(86)
  assert.equal(frame().basin!.gauntlet!.support!.attack,'volley')
  assert.match(escapeCue(frame(),0)!.name,/tank|战车/i)
  roll(0,-1)
  assert.ok(b.fight.ward(0,h))
  assert.equal(escapeCue(frame(),0),undefined)
  advance(64)
  assert.equal(state.result,0)
  assert.equal(h.hp,HERO_HP)
  choosePattern(state,1)
  advance(1)
  assert.equal(state.support!.gift,'grove')
  assert.equal(h.hp,HERO_HP-165)
  roll(1,0)
  advance(143)
  assert.ok(state.support!.healed>=110)
  assert.equal(h.hp,HERO_HP-165+state.support!.healed)
  assert.equal(state.result,0)
})

test('a rally in round three lets one light swing hit both practice knights',()=>{
  const {game,state,advance}=arena(true)
  const b=game.basin!
  choosePattern(state,{index:rounds.indexOf('troll')})
  advance(185)
  assert.equal(state.support!.gift,'horn')
  const [,lead,extra]=b.units(1)
  const before=[lead.hp,extra.hp]
  game.input(0,{...neutral(),press:Button.horn})
  advance(1)
  assert.ok(b.teams[0].rallyStrike!>game.tick)
  game.input(0,{...neutral(),press:Button.attack})
  advance(1)
  game.input(0,neutral())
  advance(14)
  assert.equal(b.teams[0].rallyStrike,undefined)
  assert.ok(game.heroes[0].buff>0)
  assert.ok(lead.hp<before[0]&&extra.hp<before[1])
})

test('the tank times out on a sidestep, then repeat lets the same charge connect', () => {
  const {game, state, frame, advance} = arena()
  choosePattern(state,'loop')
  advance(72)
  assert.equal(frame().basin!.gauntlet!.loop,true)
  assert.match(escapeCue(frame(),0)!.name,/tank|战车/i)
  game.input(0,{...neutral(),dy:-1,press:Button.dash})
  advance(1)
  game.input(0,neutral())
  advance(45)
  assert.equal(state.result,0)
  assert.equal(game.heroes[0].hp,HERO_HP)
  assert.equal(escapeCue(frame(),0),undefined)
  advance(185)
  assert.equal(state.pattern,'tank')
  assert.ok(state.result!>0)
  assert.equal(state.result,HERO_HP-game.heroes[0].hp)
})

test('queued changes wait for impact and a second attack takes over the countdown', () => {
  const {game, state, frame, advance} = arena()
  choosePattern(state,-1)
  choosePattern(state,-1)
  assert.equal(state.jump,rounds.indexOf('crossfire'))
  choosePattern(state,{index:rounds.indexOf('dragonfire')})
  advance(108)
  assert.equal(state.pattern,'tank')
  advance(76)
  assert.equal(state.pattern,'dragonfire')
  assert.equal(game.heroes[0].hp,HERO_HP)
  const f=frame()
  f.basin!.zones.reverse()
  assert.match(escapeCue(f,0)!.name,/dive|俯冲/i)
  advance(50)
  const beam=escapeCue(frame(),0)!
  assert.match(beam.name,/beam|光束/i)
  assert.ok(beam.left>0&&beam.left<beam.total)
  advance(47)
  const fire=escapeCue(frame(),0)!
  assert.match(fire.name,/fire|火焰/i)
  assert.equal(fire.total,0)
})
