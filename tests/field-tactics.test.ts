import test from 'node:test'
import assert from 'node:assert/strict'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { sendFieldOrder } from '../src/game/fieldCommand'
import { fieldForce, fieldRole, type FieldRole } from '../src/game/fieldRoles'
import { CAMPS, type Order } from '../src/game/model'
import { deployTrial } from '../src/game/warTrial'
import { pack, unpackSolo } from '../src/game/wire'

function siege(){
  const g=new Battle(40,1,{seed:351,growth:true,adventure:true,opening:true,staged:true,plans:[defaultPlan(),defaultPlan()]},true)
  deployTrial(g,'assault')
  const b=g.basin!,army=b.journey!.banners!,troops=b.units(0),hero=g.heroes[0]
  const frame=()=>unpackSolo(pack(g))
  const force=(role?:FieldRole)=>fieldForce(frame()).filter(i=>!role||fieldRole(troops[i].kind)===role)
  const order=(tactic:Order,role?:FieldRole)=>assert.equal(army.tactics.issue({slots:force(role),whole:!role,tactic}),'tactic')
  return {g,b,army,troops,hero,frame,force,order}
}

test('Infantry and cavalry can charge while the bows hold and support follows a moving commander',()=>{
  const {b,army,troops,hero,force,order,frame}=siege()
  const bows=force('ranged'),horse=force('cavalry'),support=force('support')
  assert.ok(bows.length&&horse.length&&support.length)
  order('hold','ranged')
  const station={...army.target(troops[bows[0]])}
  const old=hero.x
  order('charge','cavalry')
  order('follow','support')
  order('charge','infantry')
  order('hold','siege')
  hero.x+=190
  assert.deepEqual(army.target(troops[bows[0]]),station)
  assert.ok(army.target(troops[support[0]])!.x>old+100)
  assert.ok(horse.every(i=>army.tactics.charges(troops[i])&&!army.target(troops[i])))
  assert.equal(hero.order,'hold')
  assert.ok(!b.teams[0].squads.some(Boolean))
  const view=frame()
  assert.equal(view.basin!.journey!.stances![horse[0]],'charge')
  order('follow')
  assert.equal(hero.order,'follow')
  assert.equal(army.tactics.view,undefined)
  assert.ok(army.homeSlots.length>0)
})

test('All field troops includes an earlier flank. One command reunites them without taking the watch',()=>{
  const {b,army,troops,force,order}=siege()
  const watch=[...army.homeSlots],all=force(),cavalry=force('cavalry')
  assert.ok(all.length>=100&&watch.length>25)
  assert.equal(sendFieldOrder(b,0,cavalry,{...CAMPS[0],site:-1,post:-1,mission:'guard'}),1)
  army.refresh()
  assert.deepEqual(force(),all)
  assert.equal(sendFieldOrder(b,0,force(),{...CAMPS[1],site:-1,post:-1,mission:'attack'}),1)
  army.refresh()
  assert.deepEqual(army.homeSlots,watch)
  assert.ok(watch.every(i=>!troops[i].group))
  assert.ok(all.every(i=>troops[i].group===1))
  assert.equal(b.teams[0].squads.filter(Boolean).length,1)
  assert.equal(b.teams[0].squads[0]!.left,all.length)
  assert.equal(army.available,0)
  order('hold','ranged')
  assert.equal(b.teams[0].squads[0]!.left,all.length-force('ranged').length)
  order('follow')
  assert.ok(!b.teams[0].squads.some(Boolean))
  assert.deepEqual(force(),all)
  assert.deepEqual(army.homeSlots,watch)
})

test('Soldiers in a dispatched assault still answer Send army home and return to their towns',()=>{
  const {b,army,hero,force,troops}=siege()
  const summoned=force().filter(i=>army.posted(troops[i]))
  assert.ok(summoned.length>=100)
  sendFieldOrder(b,0,force(),{...CAMPS[1],site:-1,post:-1,mission:'attack'})
  army.refresh()
  assert.ok(army.active)
  army.order({action:'home'})
  assert.ok(summoned.every(i=>!troops[i].group && army.homeSlots.includes(i) && army.target(troops[i])))
  assert.ok(army.posts.every(p=>p.returning?.count))
  assert.ok(force().length>0&&force().length<10)
  assert.ok(force().every(i=>!troops[i].group))
  assert.equal(hero.order,'follow')
  assert.equal(army.active,false)
})
