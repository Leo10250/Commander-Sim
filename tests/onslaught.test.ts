import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { startOnslaught } from '../src/game/onslaught'
import { affected, flight } from '../src/game/skirmish'
import { pack, unpackSolo } from '../src/game/wire'
import { escapeCue } from '../src/view/attackCue'
import { focusStrength, prepareOnslaught } from '../src/view/battleGuide'

test('Twin Banners keeps overlapping attacks, wards and both armies in play', () => {
  const game = new Battle(40, 1, {
    seed:351, growth:true, adventure:true, opening:true, staged:true, plans:[defaultPlan(),defaultPlan()],
  }, true)
  const b=game.basin!, step=startOnslaught(b)
  function advanceTo(tick:number) {
    while(game.tick<tick){
      game.advance(true)
      step()
    }
  }
  for(const side of [0,1] as const)assert.equal(b.units(side).filter(u=>u.hp).length,100)
  const start=unpackSolo(pack(game))
  prepareOnslaught(start)
  assert.equal(start.basin!.onslaught?.mode,'auto')
  assert.equal(start.basin!.onslaught?.threats,1)
  assert.equal(start.basin!.onslaught?.focus,false)
  advanceTo(62)
  const frame=unpackSolo(pack(game)), v=frame.basin!
  prepareOnslaught(frame,start)
  assert.equal(v.onslaught?.focus,true)
  assert.equal(focusStrength(frame),1)
  assert.ok(v.zones.some(z=>z.kind==='ward'&&z.owner===0))
  assert.ok(v.zones.some(z=>z.owner===0&&z.kind!=='ward'&&!flight(z.kind)))
  const onHero=v.zones.filter(z=>z.owner===1&&z.kind!=='ward'&&!flight(z.kind)&&affected(z,frame.heroes[0]))
  assert.ok(onHero.length>=2)
  assert.equal(v.onslaught?.threats,onHero.length)
  const first=onHero.sort((a,b)=>a.left-b.left)[0]
  assert.equal(escapeCue(frame,0)?.zone,first)
  // Swapping while frozen must neither advance the countdown nor change
  // which roll is suggested. Once we move clear the shade eases off.
  b.onslaught!.frozen=true
  b.onslaught!.mode='simple'
  const simple=unpackSolo(pack(game))
  prepareOnslaught(simple,frame)
  assert.equal(simple.basin!.onslaught?.focus,false)
  assert.deepEqual(simple.basin!.onslaught?.landing,v.onslaught?.landing)
  assert.equal(escapeCue(simple,0)?.left,first.left)
  b.onslaught!.mode='auto'
  b.onslaught!.frozen=false
  const clear=unpackSolo(pack(game))
  clear.basin!.zones=[]
  clear.tick+=22
  prepareOnslaught(clear,simple)
  assert.equal(clear.basin!.onslaught?.landing,undefined)
  assert.equal(focusStrength(clear),.5)
  const after=unpackSolo(pack(game))
  after.tick+=30
  after.basin!.zones=[]
  prepareOnslaught(after,clear)
  assert.equal(after.basin!.onslaught?.focus,false)
  v.zones.reverse()
  assert.equal(escapeCue(frame,0)?.zone,first)
  advanceTo(340)
  for(const side of [0,1] as const){
    assert.ok(b.record[side].losses>0)
    assert.ok(b.teams[side].muster!.paid>0)
  }
})

test('one enemy strike and one ground warning trigger Focus, allies and wards do not',()=>{
  const game=new Battle(40,1,{
    seed:351,growth:true,adventure:true,opening:true,staged:true,plans:[defaultPlan(),defaultPlan()],
  },true)
  startOnslaught(game.basin!)
  const f=unpackSolo(pack(game)),h=f.heroes[0],v=f.basin!
  const dive=v.zones.find(z=>z.kind==='dive'&&z.owner===1)!
  v.zones=[dive,{...dive,owner:0},{...dive,kind:'ward'},{...dive,kind:'arrow'}]
  prepareOnslaught(f)
  assert.equal(v.onslaught?.threats,1)
  assert.equal(v.onslaught?.focus,false)
  Object.assign(f.heroes[1],{x:h.x-30,y:h.y,dir:0,act:'heavy',time:0})
  prepareOnslaught(f)
  assert.equal(v.onslaught?.threats,2)
  assert.equal(v.onslaught?.focus,true)
  h.act='stagger'
  prepareOnslaught(f)
  assert.equal(v.onslaught?.landing,undefined)
})
