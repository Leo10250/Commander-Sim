import test from 'node:test'
import assert from 'node:assert/strict'
import { Street, workSeconds } from '../src/game/street'
import { bridge, canWalk, homes, inside, plot, river, stall } from '../src/game/streetMap'
import { behindCover, streetDepth } from '../src/view/streetDepth'

test('a house and a market use the same feet for sorting and partial roof cutaways',()=>{
  for(const {x,y,w} of [stall,...homes,plot]){
    const front={x:x-12,y:y+5}, edge={x,y}, side={x:x+w+30,y:y-35}
    const patrol={x:x-17,y:y-31}, visitor={x:x+12,y:y-39}
    const feet=[front,edge,patrol,side,visitor,{x,y:y-120}]
    const cover=streetDepth(y,true)
    assert.ok(streetDepth(front.y)>cover && streetDepth(edge.y)>cover)
    assert.ok(streetDepth(patrol.y)<cover && streetDepth(visitor.y)<cover)
    assert.deepEqual(behindCover(feet,x,y,w,80),[patrol,visitor])
    assert.deepEqual(behindCover([front,edge,side],x,y,w,80),[])
  }
})

function advance(s:Street,seconds:number,x=0,y=0){
  for(let i=0;i<Math.round(seconds*60);i++)s.step(1/60,x,y)
}

test('the hall stops direct walking, but the party can take the alley and cross the bridge',()=>{
  const s=new Street()
  advance(s,1,0,-1)
  const hall=homes[0]
  assert.ok(s.hero.y>=hall.y+5&&s.hero.y<hall.y+7)
  for(const [x,y] of [[488,244],[851,351],[465,357]]){
    s.go({x,y})
    for(let i=0;i<480;i++){
      s.step(1/60)
      for(const a of [s.hero,...s.guards]){
        assert.ok(canWalk(a.x,a.y,false))
        const {left,right}=river(a.y)
        if(a.x>left&&a.x<right)assert.ok(Math.abs(a.y-bridge.y)<=bridge.halfWidth-6)
      }
    }
    assert.ok(Math.hypot(s.hero.x-x,s.hero.y-y)<1)
    for(const a of s.guards)assert.ok(Math.hypot(a.x-x,a.y-y)<108)
  }
})

test('a tower keeps the player out of its foundation and cannot fire until the archer arrives',()=>{
  const s=new Street()
  s.go({x:plot.x,y:plot.y-12})
  advance(s,3)
  assert.ok(inside(s.hero.x,s.hero.y,plot))
  assert.equal(s.build(),false)
  advance(s,.5,0,1)
  assert.ok(s.build())
  assert.equal(s.build(),false)
  advance(s,.5,0,-1)
  assert.ok(s.hero.y>=plot.y+5)
  const seen=new Set<number>()
  for(let i=30;i<workSeconds*60-1;i++){
    s.step(1/60)
    seen.add(s.phase)
    assert.equal(s.shots.length,0)
    assert.equal(s.fighting,false)
  }
  assert.deepEqual([...seen],[0,1,2,3,4])
  advance(s,.1)
  assert.equal(s.phase,5)
  assert.equal(s.wave,1)
  let arrows=false
  for(let i=0;i<900;i++){
    s.step(1/60)
    for(const shot of s.shots){
      assert.deepEqual(shot.origin,s.archer)
      arrows=true
    }
  }
  assert.ok(arrows)
  assert.equal(s.kills,4)
  assert.equal(s.fighting,false)
  s.raid()
  advance(s,14)
  assert.equal(s.kills,8)
})

test('hold position leaves the six guards behind until the next follow order',()=>{
  const s=new Street()
  const before=s.guards.map(a=>a.x)
  s.formation()
  advance(s,2,1,0)
  assert.deepEqual(s.guards.map(a=>a.x),before)
  s.formation()
  advance(s,4)
  assert.ok(s.guards.every(a=>a.x>540))
})
