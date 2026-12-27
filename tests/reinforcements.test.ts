import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Battle } from '../src/game/battle'
import { CAMPS, CAMP_HP, HERO_HP, RETURN_TIME, SIDES, SOLDIER_HP, WAVE_PERIOD,
  neutral, reserveSize, waveLimit, type Side } from '../src/game/model'
import { pack, unpack } from '../src/game/wire'

function advance(g:Battle, ticks:number) {
  for (let i=0;i<ticks;i++) g.advance()
}
function hold(g:Battle) {
  for (const s of SIDES) g.input(s,{...neutral(),order:'hold'})
}
function casualties(g:Battle, s:Side, n:number=g.size) {
  for (const u of g.army.troops[s].filter(u=>u.hp).slice(0,n)) {
    u.hp = 0
    g.fallen(u)
  }
}
const waveTicks = WAVE_PERIOD*60

for (const n of [40,100,250] as const) {
  test(n+' soldiers have a finite reserve and capped waves, reflected on both clients',()=>{
    const g=new Battle(n)
    hold(g)
    assert.deepEqual(g.army.reserves,[n/2,n/2])
    const cap=waveLimit(n)
    for (const s of SIDES) casualties(g,s)
    advance(g,waveTicks-1)
    const before=unpack(pack(g))
    assert.deepEqual(before.count,[0,0])
    assert.deepEqual(before.reserves,[n/2,n/2])
    assert(before.wave.every(t=>t>0 && t<.05))
    g.advance()
    const frame=unpack(pack(g))
    assert.deepEqual(frame.count,[cap,cap])
    assert.deepEqual(frame.wave,[WAVE_PERIOD,WAVE_PERIOD])
    assert.deepEqual(frame.reserves,[n/2-cap,n/2-cap])
    advance(g,3*waveTicks)
    const last=unpack(pack(g))
    assert.deepEqual(last.count,[n/2,n/2])
    assert.deepEqual(last.wave,[0,0])
    assert.deepEqual(last.reserves,[0,0])
    for (const s of SIDES) casualties(g,s)
    advance(g,waveTicks+60)
    assert.deepEqual(g.summary().count,[0,0])
    assert.equal(g.outcome,null)
  })
}
test('a recent casualty misses the current wave and full ranks spend nothing',()=>{
  const g=new Battle(40)
  hold(g)
  advance(g,waveTicks+60)
  assert.deepEqual(g.army.wave,[0,0])
  casualties(g,0,1)
  advance(g,waveTicks-60)
  casualties(g,0,1)
  advance(g,60)
  assert.deepEqual(g.summary().count,[39,40])
  assert.deepEqual(g.army.reserves,[19,20])
  assert.deepEqual(g.army.wave,[WAVE_PERIOD,0])
  advance(g,waveTicks)
  assert.deepEqual(g.summary().count,[40,40])
  assert.deepEqual(g.army.reserves,[18,20])
  assert.deepEqual(g.army.wave,[0,0])
})
test('an empty army waits at camp for the commander and cannot lose by elimination',()=>{
  const g=new Battle(40), h=g.heroes[0]
  hold(g)
  casualties(g,0)
  g.army.reserves[0]=0
  h.hp=0
  g.advance()
  assert.equal(h.back,RETURN_TIME)
  assert.equal(h.act,'dead')
  assert.equal(h.slot,-1)
  assert.equal(g.outcome,null)
  g.input(0,{...neutral(),dx:1,auto:true})
  advance(g,RETURN_TIME*60-1)
  const f=unpack(pack(g))
  assert.equal(f.heroes[0].act,'dead')
  assert.equal(h.hp,0)
  assert.equal(h.x,CAMPS[0].x)
  assert.equal(h.y,CAMPS[0].y)
  assert.equal(h.downs,1)
  assert.equal(f.count[0],0)
  assert.equal(f.outcome,null)
  g.advance()
  assert.equal(h.hp,HERO_HP)
  assert.equal(h.back,0)
  assert.equal(g.summary().count[0],0)
  assert.equal(g.outcome,null)
})
test('the last possessed soldier dying preserves the original return timer',()=>{
  const g=new Battle(40), h=g.heroes[1]
  hold(g)
  casualties(g,1,39)
  g.army.reserves[1]=0
  h.hp=0
  g.advance()
  assert.equal(g.summary().count[1],1)
  assert.equal(h.hp,SOLDIER_HP)
  advance(g,7*60-1)
  h.hp=0
  g.advance()
  assert.equal(h.act,'dead')
  assert.equal(h.slot,-1)
  assert.equal(Math.round(h.back),RETURN_TIME-7)
  assert.equal(g.army.reserves[1],0)
  assert.equal(g.summary().count[1],0)
  assert.equal(g.outcome,null)
  advance(g,(RETURN_TIME-7)*60)
  assert.equal(h.hp,HERO_HP)
  assert.equal(h.downs,1)
  assert.equal(g.summary().count[1],0)
})
test('a wave during the wait gives one real soldier to the player until the commander returns',()=>{
  const g=new Battle(40), h=g.heroes[0]
  hold(g)
  casualties(g,0)
  h.hp=0
  advance(g,waveTicks-1)
  assert.equal(h.act,'dead')
  assert.equal(g.outcome,null)
  assert.equal(g.exposed[0],true)
  g.advance()
  assert(h.slot>=0)
  assert.equal(h.hp,SOLDIER_HP)
  assert.equal(g.exposed[0],false)
  assert.equal(g.summary().count[0],waveLimit(40))
  assert.equal(g.army.reserves[0],reserveSize(40)-waveLimit(40))
  assert.equal(g.army.troops[0].filter(u=>u.hp).length,waveLimit(40)-1)
  advance(g,RETURN_TIME*60+1-waveTicks)
  assert.equal(h.slot,-1)
  assert.equal(h.hp,HERO_HP)
  assert.equal(h.downs,1)
  assert.equal(g.summary().count[0],waveLimit(40))
})
test('when both armies run dry a commander can end the battle only by destroying the camp',()=>{
  const g=new Battle(40)
  for (const s of SIDES) { casualties(g,s); g.army.reserves[s]=0 }
  g.heroes[1].hp=0
  advance(g,2)
  assert.equal(g.outcome,null)
  assert.deepEqual(g.exposed,[true,true])
  assert.deepEqual(g.camps,[CAMP_HP,CAMP_HP])
  Object.assign(g.heroes[0],{x:CAMPS[1].x-92,y:CAMPS[1].y})
  g.input(0,{...neutral(),auto:true,aim:0})
  advance(g,60)
  assert(g.camps[1]<CAMP_HP && g.camps[1]>0)
  assert.equal(g.outcome,null)
  advance(g,60*25)
  assert.equal(g.camps[1],0)
  assert.equal(g.outcome,0)
})
test('100 vs 100 charging armies can break the stalemate without commander input',()=>{
  const g=new Battle(100)
  for (let i=0;i<60*240 && g.outcome===null;i++) {
    g.advance()
    g.fx.length=0
  }
  assert.equal(Math.min(...g.camps),0)
  assert.notEqual(g.outcome,null)
})
