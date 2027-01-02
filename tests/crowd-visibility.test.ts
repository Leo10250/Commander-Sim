import assert from 'node:assert/strict'
import test from 'node:test'
import { TILT } from '../src/game/model'
import { allyOpacity, deadSilhouette } from '../src/view/crowdVisibility'

const hero={x:100,y:200,hp:90,dir:0}
const at=(dx:number,dy=0)=>({x:hero.x+dx,y:hero.y+dy})

test('only ranks crossing the hero or the next swing yield, with a gradual edge',()=>{
  const alpha=allyOpacity(hero)
  const across=[0,10,20,30,36].map(x=>alpha(at(-x)))
  assert.ok(across[0]>.15 && across[0]<.3)
  assert.ok(across.slice(1).every((a,i)=>a>across[i]))
  assert.equal(alpha(at(-36)),1)
  assert.equal(alpha(at(50,42)),1)
  assert.equal(alpha(at(110)),1)
  assert.ok(alpha(at(60))<.5)
  const turn=allyOpacity({...hero,dir:Math.PI})
  assert.ok(turn(at(-60))<.5)
  assert.equal(turn(at(60)),1)
})

test('projected aim follows north, south and diagonal strikes and accounts for flying units',()=>{
  for(const dir of [-Math.PI/2,Math.PI/2,Math.PI/4,-3*Math.PI/4]){
    const alpha=allyOpacity({...hero,dir})
    assert.ok(alpha(at(62*Math.cos(dir),62*Math.sin(dir)))<.5)
    assert.equal(alpha(at(-62*Math.cos(dir),-62*Math.sin(dir))),1)
  }
  const alpha=allyOpacity(hero)
  assert.equal(alpha(at(0,65)),1)
  assert.ok(alpha(at(0,65),undefined,11,30,65*TILT)<.3)
})

test('an allied bone giant or wyrm can cover the player from outside normal infantry range',()=>{
  const alpha=allyOpacity(hero)
  assert.equal(alpha(at(-60,82)),1)
  assert.ok(alpha(at(-60,82),undefined,...deadSilhouette.dragon)<.5)
  assert.ok(alpha(at(-16,80),undefined,...deadSilhouette.giant)<.5)
  assert.ok(alpha(at(0),undefined,...deadSilhouette.ghoul)<.4)
  assert.equal(alpha(at(-200,80),undefined,...deadSilhouette.dragon),1)
})

test('co-op soldiers yield for either player, opposing kingdoms and enemies stay visible',()=>{
  const shared=allyOpacity(hero)
  for(const seat of [0,1] as const){
    const war=allyOpacity(hero,seat)
    assert.ok(shared(at(0),seat)<.3)
    assert.equal(war(at(0),seat),1)
    assert.ok(war(at(0),seat?0:1)<.3)
    assert.equal(war(at(0),seat,...deadSilhouette.dragon),1)
  }
  assert.equal(shared(at(0),'enemy'),1)
  assert.equal(allyOpacity({...hero,hp:0})(at(0)),1)
})
