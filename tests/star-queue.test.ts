import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { starOrder, type StarOrder } from '../src/game/starAge'
import { nextWork, projects } from '../src/game/starWorks'
import { deployTrial } from '../src/game/warTrial'

test('reorder, remove and requeue before resuming, then keep live work locked', () => {
  const game = new Battle(40,1,{
    seed:351, growth:true, opening:true, adventure:true, staged:true, plans:[defaultPlan(),defaultPlan()],
  },true)
  const step = deployTrial(game,'starAge',undefined,{street:true,auto:false,consent:false,construction:true})
  assert.ok(typeof step==='function')
  const b=game.basin!, v=b.starAge!, w=v.works!, stock=w.kit
  const order=(...orders:StarOrder[])=>orders.forEach(o=>starOrder(b,o))
  assert.equal(w.auto,false)
  order('build:wall','build:academy','build:tower','build:farm')
  order('move:wall:2','move:farm:1')
  assert.deepEqual(w.queue,['academy','farm','tower','wall'])
  order('cancel:academy','build:academy')
  assert.deepEqual(w.queue,['farm','tower','wall','academy'])
  order('move:barracks:0','move:tower:-1','move:wall:4','move:farm:1.5')
  assert.deepEqual(w.queue,['farm','tower','wall','academy'])
  order('works:auto','move:wall:0')
  assert.equal(nextWork(v),'wall')
  order('works:manual')
  assert.equal(nextWork(v),'wall')
  assert.equal(w.kit,stock)
  assert.ok(!w.current)
  game.advance(true)
  step()
  order('cancel:wall','move:wall:0','build:wall','move:academy:0')
  assert.equal(v.works?.current?.kind,'wall')
  assert.equal(w.kit,stock-projects.wall.cost)
  assert.deepEqual(w.queue,['academy','farm','tower'])
})
