import assert from 'node:assert/strict'
import test from 'node:test'
import { breathFan, diveLanding } from '../src/game/skirmish'
import { followThrough } from '../src/game/specialists'
import { pack, unpack } from '../src/game/wire'
import { divingFigures } from '../src/view/fieldPose'
import { field } from './fixture'

test('A drake leaves fire where its three streams land, even if it turns after launch', () => {
  const {b,left} = field()
  const u = left[0]
  b.train(u,'fireDrake')
  Object.assign(u,{x:950,y:770})
  assert.ok(b.fight.warn('shell',0,u,{x:950,y:880},55,1/30,15,u))
  const points = breathFan(b.zones.at(-1)!)
  u.dir = Math.PI
  b.fight.update()
  assert.equal(new Set(points.map(p=>p.x)).size,3)
  assert.deepEqual(b.zones.filter(z=>z.kind==='fire').map(z=>({x:z.tx,y:z.ty,radius:z.radius})),points)
})

test('A rider pierces the rank behind its target, skipping a closer soldier off the lance line', () => {
  const {b,game,left,right} = field()
  const u=left[0], [first,flank,second]=right
  b.train(u,'scout')
  Object.assign(u,{x:910,y:870})
  Object.assign(first,{x:950,y:870})
  Object.assign(flank,{x:955,y:890})
  Object.assign(second,{x:989,y:872})
  game.army.refreshRoster(b)
  const hp=second.hp, side=flank.hp
  followThrough(b,u,first,20)
  assert.ok(second.hp<hp)
  assert.equal(flank.hp,side)
})

test('A braked dive lands its sprite and health bar together without moving the simulation', () => {
  const {b,game,left}=field()
  const u=left[0]
  b.train(u,'dragon')
  Object.assign(u,{x:950,y:870})
  assert.ok(b.fight.warn('dive',0,u,{x:1150,y:870},50,1,24,u))
  const f=unpack(pack(game))
  const z=f.basin!.zones.find(q=>q.kind==='dive')!
  z.left=0
  z.brake=true
  const at=divingFigures(f).armies[0][u.slot]
  assert.equal(at.x,diveLanding(z).x)
  assert.equal(at.y,z.y)
  assert.equal(f.armies[0][u.slot].x,z.x)
})
