import test from 'node:test'
import assert from 'node:assert/strict'
import {Battle} from '../src/game/battle'
import {defaultPlan} from '../src/game/content'
import {sendFieldOrder} from '../src/game/fieldCommand'
import {deployTrial} from '../src/game/warTrial'

function detached(){
  const battle=new Battle(40,1,{seed:351,growth:true,adventure:true,plans:[defaultPlan(),defaultPlan()]},true)
  deployTrial(battle,'bequest')
  const b=battle.basin!,j=b.journey!,h=battle.heroes[0]
  const [rowan,shield,watch]=b.units(0)
  j.relics.exchange('glacier',rowan.serial)
  assert.equal(j.relic.bow.holder,'captain')
  const post={x:rowan.x,y:rowan.y,site:-1,post:-1,mission:'guard' as const}
  const slots=[rowan.slot,shield.slot,watch.slot]
  assert.equal(sendFieldOrder(b,0,slots,post),1)
  h.x-=800
  return {battle,b,j,h,rowan,shield,watch,post,slots}
}

test('An entrusted officer braces the detached company against a real volley without retargeting the post',()=>{
  const {battle,b,rowan,shield,post}=detached()
  const hp=shield.hp
  b.fight.warn('volley',-1,{x:post.x+350,y:post.y},post,185,.48,17)
  for(let i=0;i<36;i++)battle.advance()
  assert.equal(rowan.stands,1)
  assert.equal(shield.hp,hp)
  assert.ok(shield.inspiredUntil!>battle.tick)
  const q=b.teams[0].squads[0]!
  assert.deepEqual([q.x,q.y,q.mission],[post.x,post.y,post.mission])
})

test('Recall cancels new officer decisions immediately',()=>{
  const {b,j,rowan,shield,post,slots}=detached()
  b.fight.warn('volley',-1,{x:post.x+350,y:post.y},post,185,.48,17)
  sendFieldOrder(b,0,slots,{...post,mission:'return'})
  j.officer.advance()
  assert.equal(rowan.stands,0)
  assert.equal(shield.group,0)
  assert.equal(b.teams[0].squads[0],null)
})

test('An officer learns a rescue drill by spending a hospital dose. The last stretcher dose stays in reserve',()=>{
  const {b,j,rowan,shield,post}=detached()
  const town=b.frontier!.towns[1]
  town.owner=0
  const home=j.civilization.build(town,'healer',false,2,undefined,post)
  j.wealth.stores[town.id].stock.fruit=2
  j.civilization.gardens.advance([home])
  const ward=j.heart.gardens.gardens.find(a=>a.town===town.id)!
  shield.hp=1
  ward.doses=1
  j.officer.advance()
  assert.equal(ward.doses,1)
  assert.equal(shield.hp,1)
  ward.doses=2
  j.officer.advance()
  assert.equal(ward.doses,1)
  assert.ok(shield.hp>1)
  assert.ok(j.legion.knows(rowan,'root'))
  assert.equal(rowan.rescues,1)
})
