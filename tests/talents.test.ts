import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { guestOrder } from '../src/game/adventureOrders'
import { dashCost, learn, pointsLeft, protection, talentRank, validBuild, type Learn } from '../src/game/talents'
import { pack, unpackExpedition } from '../src/game/wire'

test('Independent builds, unique defeat credit, validated and replay-safe guest purchases',()=>{
  const game=new Battle(40,1,{
    seed:351,growth:true,adventure:true,opening:true,expedition:true,
    plans:[defaultPlan(),defaultPlan()],
  },true)
  const hero=game.heroes[0],guest=game.partner!,ledger=game.basin!.deeds!
  const order:Learn={type:'talent',round:game.round,branch:'wind',from:0}
  assert.equal(guestOrder(order,game),false)
  for(const seat of [0,1] as const)game.asCaptain(seat,()=>{
    for(let pass=0;pass<2;pass++){
      for(let i=0;i<4;i++)ledger.vanquish('mob',i)
      for(let i=0;i<3;i++)ledger.achieve('quest',i)
    }
  })
  assert.deepEqual([hero.battleMarks,guest.battleMarks,pointsLeft(hero),pointsLeft(guest)],[4,4,2,2])
  assert.ok(guestOrder(order,game))
  for(const bad of [{branch:'constructor'},{round:10},{from:1},{level:3}])assert.ok(!guestOrder({...order,...bad},game))
  assert.ok(learn(guest,order))
  assert.ok(!guestOrder({...order},game))
  assert.ok(!learn(guest,order))
  assert.ok(learn(guest,{...order,from:guest.talents!}))
  assert.ok(!learn(guest,{...order,from:guest.talents!}))
  assert.ok(learn(hero,{...order,branch:'guard'}))
  assert.equal(protection(hero),.82)
  assert.equal(dashCost(guest),15)
  assert.equal(dashCost({...guest,back:2}),25)
  const frame=unpackExpedition(pack(game))
  assert.equal(talentRank(frame.partner!,'wind'),2)
  assert.equal(talentRank(frame.heroes[0],'guard'),1)
  for(const bad of [1.5,-1,625,4])assert.ok(!validBuild({talents:bad,growth:2}))
  guest.talents=4
  assert.throws(()=>unpackExpedition(pack(game)))
})
