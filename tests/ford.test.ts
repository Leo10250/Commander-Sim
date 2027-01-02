import test from 'node:test'
import assert from 'node:assert/strict'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { MARSHAL_CHARGE } from '../src/game/fordMarshal'
import { FORD_ARMY, FORD_DEPART, FORD_GENERAL, FORD_HOLD, FORD_RESERVE, FORD_TIME } from '../src/game/fordRules'
import { MID, SIDES, dist2, neutral } from '../src/game/model'
import { deployTrial } from '../src/game/warTrial'
import { pack, unpackSolo } from '../src/game/wire'

function setup(){
  const g=new Battle(40,1,{seed:351,growth:true,plans:[defaultPlan(),defaultPlan()]},true)
  deployTrial(g,'ford')
  const b=g.basin!
  return {g,b,ford:b.kingsford!,v:b.ford!,hero:g.heroes[0]}
}

test('Kingsford deploys two real 120-soldier formations. The player can move first and Voss charges on cue',()=>{
  const {g,b,hero}=setup()
  const f=unpackSolo(pack(g))
  assert.deepEqual(f.basin!.ford!.field,[120,120])
  for(const s of SIDES){
    assert.equal(f.armies[s].filter(u=>u.hp).length,120)
    assert.equal(g.heroes[s].order,'hold')
  }
  const blue=b.units(0)[7],red=b.units(1)[7],left=blue.x,right=red.x
  g.tick=MARSHAL_CHARGE-2
  g.input(0,{...neutral(),order:'charge'})
  g.advance()
  assert.equal(hero.order,'charge')
  assert.equal(g.heroes[1].order,'hold')
  g.advance()
  assert.equal(g.heroes[1].order,'charge')
  assert.ok(blue.x>left && red.x<right)
  g.input(0,{...neutral(),order:'hold'})
  g.advance()
  assert.deepEqual(hero.post,{x:hero.x,y:hero.y})
})

test('Equal pressure pauses scoring. A fallen commander contributes only the soldier they take over',()=>{
  const {g,b,v,hero,ford}=setup()
  Object.assign(hero,MID)
  for(const u of b.units(1).slice(0,FORD_GENERAL))Object.assign(u,MID)
  ford.settle()
  assert.deepEqual(v.pressure,[FORD_GENERAL,FORD_GENERAL])
  assert.equal(v.control,-1)
  assert.deepEqual(v.score,[0,0])
  hero.hp=0
  g.advance()
  assert.ok(hero.slot>=0)
  Object.assign(hero,MID)
  ford.settle()
  assert.equal(v.general[0],false)
  assert.equal(v.pressure[0],1)
  assert.equal(v.field[0],FORD_ARMY)
  assert.equal(v.control,1)
  assert.ok(v.score[1]>0)
})

test('Each forge sends one finite column from its own population, first Voss then the player',()=>{
  const {g,b,v}=setup()
  assert.deepEqual(FORD_DEPART,[21,16])
  for(const s of [1,0] as const){
    const r=v.reserves[s],town=b.frontier!.towns[r.town],population=town.population
    g.tick=FORD_DEPART[s]*60-2
    g.advance()
    assert.equal(r.sent,false)
    assert.equal(v.field[s],FORD_ARMY)
    g.advance()
    assert.ok(r.sent && !r.arrived)
    assert.equal(town.population,population-FORD_RESERVE)
    assert.equal(v.field[s],FORD_ARMY+FORD_RESERVE)
    const relief=b.units(s).slice(FORD_ARMY).filter(u=>u.hp)
    assert.equal(relief.length,FORD_RESERVE)
    assert.ok(relief.every(u=>dist2(u,town)<240**2))
    g.advance()
    g.advance()
    assert.equal(town.population,population-FORD_RESERVE)
  }
})

test('Holding the ford wins with both camps intact. A tied deadline yields a draw',()=>{
  const {g,v,hero,ford}=setup()
  const camps=[...g.camps]
  Object.assign(hero,MID)
  // Sample a fixed occupation directly, leaving combat out of this clock check.
  for(let i=1;i<FORD_HOLD*60;i++)ford.settle()
  assert.equal(g.outcome,null)
  g.advance()
  assert.equal(g.outcome,0)
  assert.equal(v.cause,'hold')
  assert.deepEqual(g.camps,camps)
  const tie=setup()
  tie.g.tick=FORD_TIME*60-1
  tie.g.advance()
  assert.equal(tie.g.outcome,'draw')
  assert.equal(tie.v.cause,'time')
})
